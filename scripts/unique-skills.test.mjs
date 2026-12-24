import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {uniqueSkillLinks} from '../web/unique-skills.js'
import {gearPlan} from '../web/gear-plan.js'
import {messages} from '../web/locales/en/unique-skills.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const items=data.items.filter(x=>x.type)
const links=id=>uniqueSkillLinks(data,items.find(x=>x.id===id))
const has=(row,id)=>row.skills.some(s=>s.id===id)
const one=(group,line,flags={})=>uniqueSkillLinks(data,{group,stats:[line],...flags})[0]

test('Impale on hit respects weapons, Frozen targets, critical hits and Cannot Impale',()=>{
 const dagger=links('Belmunds_Bane').find(r=>r.line.includes('꿰뚫기 5회'))
 const frozen=links('Winters_Bite').find(r=>r.line.includes('동결된 적'))
 for(const row of [dagger,frozen]){
  assert.equal(row.kind,'conditional')
  assert.ok(has(row,'Ethereal_Knives')&&has(row,'Whirling_Blades'))
  assert.ok(!has(row,'Blade_Vortex')&&!has(row,'Cluster_Trap')&&!has(row,'Bonestorm'))
  assert.ok(row.skills.every(s=>s.groups.includes('단검 및 덫')&&s.damage?.weapon?.length))
 }
 assert.match(frozen.reason,/동결된 적.*냉기 피해/)
 assert.match(messages[frozen.reason],/Frozen.*Cold damage/)
 const crit=links('Dreadfist').find(r=>r.line.includes('꿰뚫음'))
 assert.match(crit.reason,/치명타/)
 assert.ok(has(crit,'Bonestorm')&&has(crit,'Whirling_Blades'))
 assert.ok(!has(crit,'Blade_Vortex')&&!has(crit,'Lightning_Rod')&&!has(crit,'Spark'))
})

test('Armour Break distinguishes weapon hits from critical hits with attacks or spells',()=>{
 const sword=links('Elysium').find(r=>r.line.includes('명중 시 방어구'))
 const mace=links('Sculpted_Suffering').find(r=>r.line.includes('이 무기 명중'))
 const crit=links('The_Honoured_Dead').find(r=>r.line.includes('치명타 명중 시'))
 for(const row of [sword,mace,crit])assert.equal(row.kind,'conditional')
 assert.ok(has(sword,'Perforate')&&!has(sword,'Armour_Breaker')&&!has(sword,'Spark'))
 assert.ok(has(mace,'Armour_Breaker')&&!has(mace,'Perforate')&&!has(mace,'Spark'))
 assert.match(crit.reason,/치명타/)
 assert.ok(has(crit,'Armour_Breaker')&&has(crit,'Spark')&&!has(crit,'Raise_Zombie'))
 const skill=data.skills.find(s=>s.id==='Bonestorm')
 for(const line of [crit.line,'치명타 명중이 1회 꿰뚫음']){
  const skills=[{...skill,staticLines:['Cannot deal Critical Hits']}]
  assert.deepEqual(uniqueSkillLinks({skills},{group:'장갑',stats:[line]})[0].skills,[])
 }
})

test('incidental Impale or Armour Break references do not imply infliction',()=>{
 for(const id of ['Penance','Ironbound','The_Celestial_Brace','Pledge_of_Absolution','Empires_Grasp','Brutus_Lead_Sprinkler']){
  const rows=links(id).filter(r=>/꿰뚫|방어구.*파괴|파괴.*방어구/.test(r.line))
  assert.ok(rows.length>0&&rows.every(r=>!r.skills.length),id)
 }
 assert.equal(one('장갑','치명타 명중이 1회 관통함').kind,'unknown')
 assert.equal(one('장갑','피격 시 플레이어의 방어구 200 파괴').kind,'unknown')
})

test('bow modifiers distinguish poison, marks, repeats and rain effects',()=>{
 const poison=links('Murkshaft').find(l=>l.line.includes('중독의 강도'))
 assert.ok(has(poison,'Toxic_Domain')&&has(poison,'Gas_Arrow')&&!has(poison,'Lightning_Arrow'))
 const lion=links('Lioneyes_Glare')
 const mark=lion.find(l=>l.line.includes('징표 스킬'))
 const repeat=lion.find(l=>l.line.includes('반복 횟수'))
 assert.ok(has(mark,'Snipers_Mark')&&!has(mark,'Lightning_Arrow'))
 assert.ok(has(repeat,'Lightning_Arrow')&&!has(repeat,'Spiral_Volley'))
 const rain=links('Fairgraves_Curse').find(l=>l.line.includes('활 비 스킬'))
 assert.ok(has(rain,'Rain_of_Arrows')&&!has(rain,'Spiral_Volley'))
})

test('an ammunition lock overrides offensive modifiers but leaves grenades available',()=>{
 const rows=links('Redemption')
 const locked=rows.find(l=>l.line.includes('탄약 장전'))
 assert.ok(locked.downside&&has(locked,'Rapid_Shot')&&!has(locked,'Explosive_Grenade'))
 assert.ok(rows.every(l=>l===locked||!has(l,'Rapid_Shot')))
 const grenades=rows.find(l=>l.line.includes('유탄 스킬의 재사용'))
 assert.ok(has(grenades,'Explosive_Grenade')&&grenades.skills.every(s=>s.tags.includes('유탄')))
 const candidates=id=>gearPlan({data,skill:data.skills.find(s=>s.id===id),level:90,role:'Mercenary',weapon:'석궁',focus:'damage'})[0].uniques
 assert.ok(candidates('Rapid_Shot').every(u=>u.item.id!=='Redemption'))
 assert.ok(candidates('Explosive_Grenade').some(u=>u.item.id==='Redemption'))
})

test('Quill Rain separates the speed benefit, arrow travel, and attack damage penalty',()=>{
 const [speed,dex,arrows,penalty]=links('Quill_Rain')
 assert.deepEqual([speed.kind,dex.kind,arrows.kind,penalty.kind],['direct','general','conditional','direct'])
 assert.equal(speed.downside,false)
 assert.equal(penalty.downside,true)
 for(const row of [speed,arrows,penalty]){
  for(const id of ['Lightning_Arrow','Spiral_Volley'])assert.ok(has(row,id))
  for(const id of ['Spark','Snipers_Mark','Barrage','Ice-Tipped_Arrows','Lightning_Spear','Rapid_Shot'])assert.ok(!has(row,id))
  assert.ok(row.skills.every(s=>s.tags.includes('공격')&&s.groups.includes('활')))
 }
})

test('quivers and bows respect projectile restrictions',()=>{
 assert.ok(has(links('Widowhail')[0],'Spiral_Volley'))
 assert.equal(links('Widowhail')[0].kind,'conditional')
 const pierce=links('Drillneck')[0]
 assert.ok(has(pierce,'Spiral_Volley'))
 assert.ok(!has(pierce,'Electrocuting_Arrow'))
 assert.ok(!has(pierce,'Spark'))
 assert.ok(!has(links('Deaths_Harp')[0],'Escape_Shot'))
 assert.ok(!has(links('Ironbound')[0],'Lightning_Arrow'))
 assert.ok(!has(one('양손 철퇴','공격 속도 10% 증가'),'Supercharged_Slam'))
})

test('spell, minion, and skill-level conditions must all match',()=>{
 const cold=links('The_Whispering_Ice').find(l=>l.line.includes('냉기 주문 스킬 레벨'))
 assert.ok(has(cold,'Ice_Nova'))
 assert.ok(!has(cold,'Spark')&&!has(cold,'Ice_Shot'))
 assert.equal(cold.kind,'conditional')
 const damage=one('마법봉','주문 피해 20% 증폭')
 assert.ok(has(damage,'Spark')&&!has(damage,'Barrage')&&!has(damage,'Raise_Zombie'))
 const minions=one('셉터','소환수가 주는 피해 10% 증가')
 assert.ok(has(minions,'Raise_Zombie')&&!has(minions,'Bone_Offering')&&!has(minions,'Spark'))
 assert.ok(has(links('Bonemeld').find(l=>l.line.includes('스킬 레벨')),'Raise_Zombie'))
})

test('charges identify consumers, never generators or unrelated movement speed',()=>{
 const boots=links('Darkray_Vectors')
 const cap=boots.find(l=>l.line.includes('충전 최대치'))
 assert.equal(cap.kind,'conditional')
 assert.ok(has(cap,'Spiral_Volley')&&!has(cap,'Snipers_Mark')&&!has(cap,'Flicker_Strike'))
 assert.equal(boots.find(l=>l.line.includes('이동 속도')).skills.length,0)
 assert.ok(has(one('장화','권능 충전 최대치 +1'),'Flicker_Strike'))
 assert.equal(one('장화','물약 충전 최대치 +1').kind,'unknown')
})

test('all visible lines retain source order and original gem objects, with review and translation safeguards',()=>{
 const original=JSON.stringify(data)
 const active=new Set(data.skills)
 for(const item of items){
  const rows=uniqueSkillLinks(data,item)
  assert.deepEqual(rows.map(r=>r.line),item.stats.filter(t=>!t.includes('(Hidden)')))
  for(const r of rows){
   assert.ok(messages[r.reason],r.reason)
   assert.equal(typeof r.downside,'boolean')
   assert.equal(r.skills.length>0,['direct','conditional'].includes(r.kind))
   assert.ok(r.skills.every(s=>active.has(s)))
   if(item.partial)assert.notEqual(r.kind,'direct')
  }
 }
 assert.equal(JSON.stringify(data),original)
 const stale=one('활','공격 속도 10% 증가',{unreviewed:true})
 assert.equal(stale.kind,'unknown')
 assert.ok(messages[stale.reason])
 assert.equal(one('활','적에게 명중당하면 공격 속도 10% 증가').kind,'unknown')
 assert.equal(one('장갑','공격 속도 10% 감소').downside,true)
})

test('explicit restrictions exclude skills that cannot inflict the ailment',()=>{
 for(const [line,eligible,excluded] of [
  ['감전 확률 10% 증가','Lightning_Arrow','Shockchain_Arrow'],
  ['점화 강도 10% 증가','Fireball','Explosive_Shot'],
  ['동결 축적 10% 증가','Ice_Nova','Frost_Darts'],
  ['명중 시 10%의 확률로 출혈 유발','Spiral_Volley','Haemorrhage']
 ]){
  const effect=one('장갑',line)
  assert.equal(effect.kind,'conditional')
  assert.ok(has(effect,eligible),eligible)
  assert.ok(!has(effect,excluded),excluded)
 }
})

test('leech, extra damage and melee reach retain their own restrictions',()=>{
 const leech=one('활','물리 공격 피해의 8%를 생명력으로 흡수')
 assert.ok(has(leech,'Spiral_Volley')&&!has(leech,'Spark'))
 assert.ok(leech.skills.every(s=>s.groups.includes('활')&&!Object.values(s.damage.conversion||{}).includes(100)))
 const extra=links('Blackgleam').find(l=>l.line.startsWith('공격이 피해의'))
 assert.ok(has(extra,'Lightning_Arrow')&&!has(extra,'Spark'))
 const reach=one('한손 철퇴','이 무기 사용 시 근접 타격 범위 20% 증가')
 assert.ok(has(reach,'Boneshatter')&&!has(reach,'Leap_Slam'))
})

test('granted skills and character stats do not imply that an active gem is needed',()=>{
 for(const line of ['1초마다 생명력 15 재생','호신부 슬롯 2개 보유','플레이어에게 적용되는 출혈 지속시간 20% 감소','능력치 요구사항 10% 감소','호신부 충전 소모량 20% 감소','스킬 부여: 레벨 10 전기불꽃']){
  const row=one('장갑',line)
  assert.equal(row.kind,'general',line)
  assert.equal(row.downside,false,line)
  assert.deepEqual(row.skills,[])
 }
 assert.match(one('장갑','스킬 부여: 전기불꽃').reason,/부여/)
})
