import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {previewBuild} from '../web/finder-preview.js'
import {matchTags} from '../web/finder-tags.js'
import {finderAnalysis} from '../web/finder-plan.js'
import {planGems} from '../web/gem-planner.js'
import {analyzeSkill} from '../web/skill-rules.js'
import {makeBuildGuide,buildSettings} from '../web/build-guide.js'
import {graphFor} from '../web/guide.js'
import {createPack} from '../web/locales/en/index.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const setup=(id,overrides={})=>{
 const skill=data.skills.find(x=>x.id===id)
 return {skill,role:'Warrior',weapon:skill.groups[0],level:90,gemLevel:20,slots:3,tags:[],focus:'balanced',...overrides}
}
const selected=plan=>plan.supports.filter(s=>s.selected).map(s=>s.id)
const ids=rows=>rows.map(x=>x.id)

test('combined tag previews disclose support conflicts and do not equip a conflicting pair',()=>{
 const pack=createPack(data)
 for(const [id,tags] of [['Flash_Grenade',['pin','stun']],['Eye_of_Winter',['fork','pierce']]]){
  const p=previewBuild(data,setup(id,{tags}))
  assert.match(p.warnings.join(' '),/충돌/)
  assert.ok(p.warnings.every(line=>!/[가-힣]/.test(pack.translate(line))))
  assert.ok(!p.supports.some(s=>s.id==='Pin'))
  assert.ok(!p.supports.some(s=>s.id==='Fork')||!p.supports.some(s=>s.id.startsWith('Pierce_')))
 }
 for(const [id,key] of [['Electrocution_Trap','electrocute'],['Earthquake','aftershock'],['Bone_Cage','pin']]){
  const p=previewBuild(data,setup(id,{tags:[key]}))
  assert.ok(p.passives.some(r=>r.matched.includes(key)),id)
 }
 for(const m of Object.values(data.affixes).flat()){
  if(['LifeLeech','ManaLeech','MaximumRage','IncreasedShieldBlockPercentage','CurseEffectiveness','ElementalInfusion','ChanceToPierce'].includes(m.family))
   assert.doesNotMatch(pack.translate(m.text),/[가-힣]/)
 }
})

test('a Warrior can preview bleeding and melee together with real outgoing modifiers',()=>{
 const opts=setup('Earthquake',{tags:['bleed','melee','bleed']})
 const p=previewBuild(data,opts)
 assert.deepEqual(p.tags,['bleed','melee'])
 assert.ok(p.branches.length&&p.branches.every(b=>data.ascendancies[b.id].role==='Warrior'))
 for(const key of p.tags)assert.ok(p.passives.some(r=>r.matched.includes(key)))
 assert.ok(p.uniques.some(r=>r.item.id==='The_Empty_Roar'&&r.matched.includes('bleed')))
 assert.ok(p.uniques.some(r=>r.item.id==='Venopuncture'&&r.line.includes('출혈의 강도')))
 assert.ok(!p.uniques.some(r=>r.matched.includes('bleed')&&/명중당하면|플레이어에게/.test(r.line)))
 assert.ok(p.affixes.some(r=>r.matched.includes('melee')))
 assert.ok(previewBuild(data,{...opts,level:1}).uniques.every(r=>r.lv<=1))
})

test('Armour Break prioritises outgoing options and compatible maces, excluding self-break and partial data',()=>{
 const opts=setup('Armour_Breaker',{tags:['armour-break','melee']})
 const p=previewBuild(data,opts)
 assert.ok(p.passives.some(r=>r.matched.includes('armour-break')))
 assert.equal(p.supports[0].id,'Armour_Demolisher_II')
 const affix=p.affixes.find(r=>r.family==='ArmourBreak')
 assert.ok(affix?.matched.includes('armour-break'))
 assert.ok(data.affixes[affix.group].some(m=>m.text===affix.text))
 assert.match(createPack(data).translate(affix.text),/^Break .*% increased Armour$/)
 assert.ok(p.uniques.some(r=>r.item.id==='Sculpted_Suffering'&&r.matched.includes('armour-break')))
 assert.ok(!p.uniques.some(r=>r.item.partial||r.matched.includes('armour-break')&&/플레이어의 방어구|플레이어에 대한 명중|않음/.test(r.line)))
 const pinned=previewBuild(data,{...opts,tags:[],lockedUnique:'Sculpted_Suffering'})
 assert.ok(pinned.derived.includes('armour-break'))
 assert.ok(![...pinned.affixes,...pinned.uniques].some(r=>r.group.includes('철퇴')))
})

test('Impale prioritises weapon hits and critical hits without confusing Pierce or enabling a manual-only support',()=>{
 const opts=setup('Ethereal_Knives',{tags:['impale'],role:'Shadow'})
 const p=previewBuild(data,opts)
 assert.ok(p.passives.some(r=>r.matched.includes('impale')))
 assert.ok(p.uniques.some(r=>r.item.id==='Belmunds_Bane'&&r.matched.includes('impale')))
 assert.ok(p.uniques.some(r=>r.item.id==='Dreadfist'&&r.matched.includes('impale')))
 assert.ok(!p.uniques.some(r=>r.matched.includes('impale')&&!r.line.includes('꿰뚫')))
 assert.ok(!p.supports.some(s=>s.id==='Impale'))
 assert.ok(previewBuild(data,{...opts,tags:[],lockedUnique:'Belmunds_Bane'}).derived.includes('impale'))
})

test('tag-enabling supports take the first socket when eligible and are rechecked when applying the build',()=>{
 for(const [id,tag,support] of [
  ['Glacial_Bolt','impale','Crystalline_Shards'],['Skewer','impale','Impaling_Blade_III'],
  ['Permafrost_Bolts','armour-break','Brittle_Armour'],['Gas_Arrow','armour-break','Corrosion']
 ]){
  const opts=setup(id,{tags:[tag],slots:1})
  const p=previewBuild(data,opts)
  assert.deepEqual(ids(p.supports),[support],id)
  const plan=overrides=>planGems(data,opts.skill,{...opts,analysis:{finder:p},...overrides})
  assert.deepEqual(selected(plan({})),[support],id)
  assert.deepEqual(selected(plan({supportIds:[]})),[],id)
  assert.deepEqual(previewBuild(data,{...opts,slots:0}).supports,[],id)
 }
 const opts=setup('Skewer',{tags:['impale'],slots:1,supportTier:3})
 assert.deepEqual(ids(previewBuild(data,opts).supports),['Impaling_Blade_II'])
 assert.ok(!previewBuild(data,{...opts,level:1}).supports.some(g=>g.id.startsWith('Impaling_Blade')))
 const both=previewBuild(data,setup('Freezing_Trap',{tags:['impale','armour-break'],slots:2}))
 assert.deepEqual(ids(both.supports),['Brittle_Armour','Excision'])
})

test('support conditions exclude conflicting extraction and Armour Break recommendations',()=>{
 const preview=(id,tag,opts)=>previewBuild(data,setup(id,{tags:[tag],slots:5,...opts}))
 const impale=preview('Nightmare','impale')
 assert.ok(!impale.supports.some(g=>['Impale','Excision'].includes(g.id)))
 const low=preview('Haemorrhage','impale',{supportTier:1})
 assert.ok(!low.supports.some(g=>g.id==='Impaling_Blade_I'))
 assert.ok(!preview('Ferocious_Roar','armour-break').supports.some(g=>g.id==='Battershout'))
 const consume=preview('Perfect_Strike','armour-break')
 assert.ok(![...consume.affixes,...consume.uniques].some(g=>g.matched.includes('armour-break')))
})

test('pinned bow excludes replacements, exposes its penalty and preserves charge goals',()=>{
 const p=previewBuild(data,setup('Spiral_Volley',{role:'Ranger',branch:'Ranger1',lockedUnique:'Quill_Rain'}))
 assert.equal(p.lockedItem.id,'Quill_Rain')
 assert.ok(p.lockLines.some(l=>l.downside&&l.line.includes('40%')))
 assert.ok(p.derived.includes('projectile'))
 assert.ok(p.passives.some(x=>x.asc&&data.ascendancies.Ranger1.nodes[x.id]))
 assert.ok(p.passives.some(x=>x.node.stats.some(s=>s.includes('Frenzy Charge'))))
 assert.ok(p.supports.some(g=>g.id==='Perpetual_Charge'))
 assert.ok(p.affixes.some(x=>x.group==='화살통'))
 assert.ok(![...p.uniques,...p.affixes].some(x=>x.group==='활'))
})

test('a pinned charge item changes real passive goals and leaves its slot untouched',()=>{
 const opts=setup('Spiral_Volley',{role:'Ranger',branch:'Ranger1',lockedUnique:'Darkray_Vectors',tags:['projectile']})
 const {skill,role,level,weapon,branch,tags,lockedUnique}=opts
 const analysis=finderAnalysis(data,{role,level,build:opts,finderTags:tags,lockedUnique},skill,branch,weapon,analyzeSkill(data,skill,role,branch,{weapon}))
 const p=analysis.finder
 assert.ok(p.derived.includes('frenzy'))
 assert.ok(analysis.passives.some(r=>p.passives.some(x=>r.id===x.id&&x.matched.includes('frenzy'))))
 assert.ok(p.affixes.some(r=>r.text.includes('격분 충전')))
 assert.ok(![...p.affixes,...p.uniques].some(r=>r.group==='장화'))
 assert.deepEqual(selected(planGems(data,skill,{...opts,analysis})),ids(p.supports))
})

test('guide refreshes cached passive goals when filters change and restores only compatible weapons',()=>{
 const {skill,role,level,weapon}=setup('Earthquake')
 const graph=graphFor(data,role)
 const profile={role,level,build:buildSettings(data,{role},skill,{weapon})}
 const guide=makeBuildGuide({state:()=>({data,skill,profile,graph})})
 const initial=guide.goals('',weapon)
 profile.finderTags=['bleed']
 const filtered=guide.goals('',weapon)
 assert.notDeepEqual(filtered.base,initial.base)
 assert.ok(filtered.base.some(id=>graph.nodes[id].stats.some(line=>/Bleeding/.test(line))))
 profile.finderTags=[]
 assert.deepEqual(guide.goals('',weapon),initial)
 const totem=setup('Shockwave_Totem').skill
 assert.equal(buildSettings(data,{role,lockedUnique:'Amor_Mandragora'},totem,{weapon:'철퇴'}).weapon,'원시')
})

test('support preference never overrides constraints or an explicit manual choice',()=>{
 const opts=setup('Rake',{tags:['bleed']})
 const p=previewBuild(data,opts)
 assert.ok(p.affixes.some(m=>m.family==='AilmentEffect'&&m.matched.includes('bleed')))
 assert.ok(p.supports.length>0&&p.supports.every(g=>data.supports.includes(g)))
 assert.ok(!p.supports.some(g=>g.id==='Haemocrystals'))
 const plan=overrides=>planGems(data,opts.skill,{...opts,analysis:{finder:p},...overrides})
 assert.deepEqual(selected(plan({})),ids(p.supports))
 assert.deepEqual(selected(plan({supportIds:[]})),[])
 assert.deepEqual(selected(plan({supportIds:['Rapid_Attacks_II']})),['Rapid_Attacks_II'])
 assert.deepEqual(selected(plan({slots:0})),[])
 assert.ok(plan({level:1}).supports.every(s=>!s.selected||s.minItemLevel<=1))
 const invalid=['Unknown','Brutality_I','Haemocrystals','Perpetual_Charge'].map(id=>({id,auto:true}))
 assert.deepEqual(selected(plan({analysis:{finder:{supports:invalid}}})),[])
})

test('plain gem previews agree with the planner and never fabricate catalogue data',()=>{
 const before=JSON.stringify(data)
 for(const {skill,role,weapon} of matchTags(data,{})){
  const opts={skill,role,weapon,level:71,gemLevel:17,slots:2,spirit:70,focus:'boss'}
  const p=previewBuild(data,opts)
  assert.deepEqual(ids(p.supports),selected(planGems(data,skill,opts)),skill.id)
  assert.ok(p.passives.every(row=>row.node&&!row.asc),skill.id)
  assert.ok(p.uniques.every(({item,line})=>data.items.includes(item)&&!item.partial&&!item.unreviewed&&
   item.stats.includes(line)&&!line.includes('(Hidden)')),skill.id)
 }
 assert.equal(JSON.stringify(data),before)
})
