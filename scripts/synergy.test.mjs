import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {analyzeSkill} from '../web/skill-rules.js'
import {planGems} from '../web/gem-planner.js'
import {auditSynergy,inherentEffects} from '../web/synergy.js'
import {calculateDPS} from '../web/dps.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const byId=id=>data.skills.find(s=>s.id===id)
const detail=a=>a.checks.map(c=>c.detail).join(' ')
const warnings=a=>a.warnings.join(' ')
function audit(id,options={}){
 const skill=byId(id)
 const {weapon=skill.groups[0],gemLevel=20,scenario='map'}=options
 const analysis=analyzeSkill(data,skill,'Ranger','Ranger1',{weapon,focus:scenario==='boss'?'boss':'balanced'})
 const plan=planGems(data,skill,{level:90,gemLevel,weapon,spirit:100,focus:scenario,...options})
 return auditSynergy({data,skill,analysis,plan,scenario,gemLevel,weapon})
}

test('all active gems audit both scenarios at entry level and level 20 with attributable, opt-in effects',()=>{
 for(const skill of data.skills){
  for(const [scenario,gemLevel] of [['boss',skill.tier],['map',20]]){
   const a=audit(skill.id,{scenario,gemLevel})
   assert.ok(a.checks.length&&a.notes.length,skill.id)
   assert.match(a.notes[0],scenario==='boss'?/단독 보스/:/지도 사냥/)
   assert.ok(a.notes[0].includes(gemLevel+'레벨'),skill.id)
   for(const c of a.checks){
    assert.ok(c.name&&c.detail&&c.evidence&&['ok','warning','unknown'].includes(c.status),skill.id)
    assert.doesNotMatch(c.detail,/undefined|NaN/,skill.id)
   }
   assert.equal(a.conditions.length,new Set(a.conditions.map(c=>c.id)).size)
   for(const c of a.conditions){
    assert.ok(c.name&&c.detail&&typeof c.perCharge==='boolean'&&c.more>0&&!c.enabled,skill.id)
    assert.match(c.source,/more damage/i,skill.id)
    assert.doesNotMatch(c.source,/as though|more rapidly/i,skill.id)
    if(gemLevel!==20)assert.doesNotMatch(c.source,/젬 20레벨 예시/,skill.id)
   }
  }
 }
})

test('Spiral Volley uses two independent damage lines, no automatic generator, no multiplying by arrows or chains',()=>{
 const a=audit('Spiral_Volley',{scenario:'boss',spiritIds:['Combat_Frenzy'],supportIds:['Perpetual_Charge','Heft','Chain_II']})
 assert.deepEqual(a.conditions.map(c=>[c.id,c.more,c.perCharge]),[['frenzy-per',60,true],['frenzy-used',100,false]])
 assert.match(warnings(a),/첫 충전 획득 수단/)
 assert.match(warnings(a),/감전만으로/)
 assert.match(detail(a),/저격수의 징표/)
 assert.match(detail(a),/한 대상에는 한 번만/)
 assert.match(detail(a),/6.1초/)
 assert.match(detail(audit('Spiral_Volley')), /하나당 2회 연쇄/)
 assert.match(detail(audit('Spiral_Volley',{gemLevel:13})),/마나 소모 31/)
})

test('Toxic Domain checks the actual projectile hit, one pustule per enemy and poison accumulation',()=>{
 const a=audit('Toxic_Domain')
 assert.deepEqual(a.conditions.map(c=>[c.id,c.more]),[['pustule-max',300]])
 assert.match(detail(a),/투사체 공격을 명중/)
 assert.match(detail(a),/한 마리당 동시에 한 개/)
 assert.match(detail(a),/중독 적용만으로 최대치/)
 assert.match(detail(a),/비용이 25%/)
 assert.match(detail(a),/독 폭발 화살/)
 assert.match(a.conditions[0].detail,/부착한 공격이나 중독 자체에는 적용하지 않습니다/)
})

test('resource, state, hit-window and spirit link checks use selected rows only',()=>{
 const blocked=audit('Spark',{supportIds:['Elemental_Focus'],spiritIds:['Siphon_Elements']})
 assert.match(warnings(blocked),/원소 상태 이상이 막힌/)
 assert.match(detail(blocked),/1초에 최대 한 번/)
 assert.doesNotMatch(warnings(audit('Spark',{supportIds:[],spiritIds:[]})),/원소 상태 이상이 막힌/)
 assert.match(warnings(audit('Spiral_Volley',{spirit:0,spiritIds:['Projected_Mirage']})),/정신력이 .*부족/)
 assert.match(warnings(audit('Spiral_Volley',{spiritIds:['Projected_Mirage']})),/신기루가 .*충전을 소모하지 못/)
 assert.match(detail(audit('Tempest_Bell')),/연계 4회/)
 assert.match(detail(audit('Tempest_Bell')),/0.3초/)
 assert.match(detail(audit('Rain_of_Arrows')),/0.12초/)
 assert.match(detail(audit('High_Velocity_Rounds')),/완전히 파괴/)
 assert.match(detail(audit('Flicker_Strike')),/사용하는 동안에는 해당 충전/)
 const spell=audit('Spell_Totem')
 assert.equal(spell.conditions[0].max,3)
 assert.match(spell.conditions[0].detail,/권능 충전 개수만/)
 assert.deepEqual(audit('Falling_Thunder').conditions.map(c=>c.id),['power-per','power-used'])
})

test('pseudo-damage, kill-only chains, time and level restrictions do not become unconditional scalars',()=>{
 for(const id of ['Frost_Bomb','Artillery_Ballista','Bone_Cage','Stormcaller_Arrow','Incendiary_Shot','Lightning_Conduit'])assert.deepEqual(audit(id).conditions,[],id)
 assert.equal(audit('Glacial_Cascade',{gemLevel:20}).conditions[0].more,345)
 assert.deepEqual(audit('Glacial_Cascade',{gemLevel:19}).conditions,[])
 assert.deepEqual(audit('Contagion',{scenario:'boss'}).conditions,[])
 assert.equal(audit('Contagion',{scenario:'map'}).conditions[0].more,300)
 assert.equal(audit('Arc').conditions[0].more,100)
 assert.equal(audit('Hexblast').conditions[0].more,200)
})

test('missing, stale or incompatible records cannot activate stale effects',()=>{
 const original=byId('Spiral_Volley')
 for(const opts of [{weapon:'검'},{gemLevel:12},{gemLevel:21}])assert.deepEqual(audit(original.id,opts).conditions,[])
 const change={...data,skills:data.skills.map(s=>s===original?{...s,unreviewed:true,desc:'변경됨'}:s)}
 assert.deepEqual(auditSynergy({data:change,skill:original,gemLevel:20}).conditions,[])
 assert.deepEqual(auditSynergy({data,skill:'missing'}).conditions,[])
 const fake=auditSynergy({data,skill:original,gemLevel:20,plan:{supports:[{id:'Freeze',selected:true}]}})
 assert.match(warnings(fake),/추천 연결 목록/)
 const changed={...original,facts:[...original.facts,'80% more Damage per Frenzy Charge Consumed']}
 const conflict=auditSynergy({data:{...data,skills:[changed]},skill:changed,gemLevel:20})
 assert.deepEqual(conflict.conditions.map(c=>c.id),['frenzy-used'])
})

test('detonation requires the actual tag and infusion routes require the right remnant',()=>{
 const gas=audit('Gas_Arrow')
 const detonator=gas.checks.find(row=>row.name==='기폭 장치 태그')
 assert.ok(detonator.detail.includes(byId('Detonating_Arrow').name))
 const spark=audit('Spark')
 assert.ok(spark.checks.find(row=>row.name==='냉기 주입 수급').detail.includes(byId('Frost_Bomb').name))
 const arc=audit('Arc')
 assert.ok(arc.checks.find(row=>row.name==='번개 주입 수급').detail.includes(byId('Orb_of_Storms').name))
 assert.equal(audit('Toxic_Domain').conditions[0].component,'농포 기폭')
})

test('spirit trigger interval follows the selected spirit level, independent of main gem level',()=>{
 const plan={spirits:[{id:'Combat_Frenzy',selected:true,level:8}]}
 const a=auditSynergy({data,skill:byId('Spiral_Volley'),gemLevel:20,plan})
 const row=a.checks.find(c=>c.name.includes('전투 격분'))
 assert.match(row.detail,/7\.3초/)
 assert.match(row.evidence,/젬 8레벨/)
 assert.doesNotMatch(row.evidence,/6\.1 seconds|20레벨 예시/)
})

test('only the current hit grants intrinsic ailments, never the explosion or final strike of another effect',()=>{
 const mods=id=>inherentEffects(byId(id),20)
 const toxic=mods('Toxic_Domain')
 assert.deepEqual(toxic.ailments,{poison:{chance:100}})
 assert.match(toxic.applied[0],/농포 폭발/)
 for(const id of ['Toxic_Growth','Vipers_Bite','Perforate','Rapid_Assault','Cobra_Lash','Spiral_Volley']){
  assert.deepEqual(mods(id).ailments,{},id)
 }
 assert.deepEqual(mods('Rake').ailments,{bleed:{chance:100}})
 assert.deepEqual(mods('Viper_Strike').ailments,{poison:{chance:100,magnitudeMore:[120]}})
 assert.deepEqual(mods('Explosive_Shot').blocked,['ignite'])
 assert.deepEqual(mods('Haemorrhage').blocked,['bleed'])
 assert.deepEqual(mods('Molten_Blast').ailments.ignite.durationMore,[100])
 assert.deepEqual(mods('Flame_Breath').ailments.ignite.magnitudeMore,[-60])
 assert.deepEqual(mods('Incendiary_Shot').ailments,{})
 const base={rate:1,base:{phys:[100,100]}}
 assert.equal(calculateDPS(base,[toxic]).total,120)
 assert.equal(calculateDPS(base,[toxic,{blocked:['poison']}]).total,100)
 assert.equal(calculateDPS({...base,bleedChance:100},[mods('Haemorrhage')]).total,100)
 assert.equal(calculateDPS({...base,base:{fire:[100,100]},igniteChance:100},[mods('Explosive_Shot')]).total,100)
})

test('intrinsic effects skip changed, below-tier, wrong-component and unavailable data',()=>{
 const gem=byId('Toxic_Domain')
 for(const [s,lv] of [[gem,gem.tier-1],[gem,21],[{...gem,unreviewed:true},20],[{...gem,damage:{}},20],
  [{...gem,damage:{...gem.damage,component:'영역 생성'}},20]]){
  const mods=inherentEffects(s,lv)
  assert.deepEqual(mods.applied,[])
  assert.ok(mods.skipped.length)
 }
 for(const skill of data.skills){
  const m=inherentEffects(skill,skill.tier)
  assert.ok(m.applied.every(a=>!a.includes('20레벨 예시')),skill.id)
 }
})
