import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gearSlots,gearPlan,readGear,diagnoseGear,compareGear,uniquePreview} from '../web/gear-plan.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const build=(id='Spiral_Volley',overrides={})=>({
 data,skill:data.skills.find(x=>x.id===id),role:'Ranger',focus:'balanced',level:90,...overrides
})
const context=build()
const slots=gearPlan(context)
const boots=slots.find(s=>s.group==='장화')
const a='아이템 종류: 장화\n희귀도: 희귀\n현재\n--------\n아이템 레벨: 72\n--------\n이동 속도 15% 증가\n생명력 최대치 +90\n민첩 +20\n화염 저항 +32%'
const b='Item Class: Boots\nRarity: Rare\nCandidate\n--------\nRequirements:\nLevel: 55\nDex: 75\n--------\nItem Level: 77\n--------\n30% increased Movement Speed\n+110 to maximum Life\n+25% to Cold Resistance'

test('all active gem families recommend only genuine ordinary affixes and relevant published uniques',()=>{
 const ids=new Set(data.items.filter(i=>i.type&&!i.partial&&!i.unreviewed).map(i=>i.id))
 for(const skill of data.skills)for(const weapon of skill.groups){
  const plan=gearPlan({...context,skill,weapon})
  assert.ok(plan.length>=9)
  assert.equal(new Set(plan.map(x=>x.id)).size,plan.length)
  for(const slot of plan){
   const prefix=skill.id+' '+weapon+' '+slot.title
   assert.ok(slot.rows.length>0,prefix)
   assert.ok(slot.required.length>0,prefix)
   const recommendations=[...slot.required,...slot.optional]
   assert.equal(new Set(recommendations.map(x=>x.family)).size,recommendations.length,prefix)
   for(const m of recommendations){
    assert.ok(slot.rows.some(row=>row.text===m.text&&row.level===m.level&&row.kind===m.kind&&row.family===m.family),prefix)
    assert.ok(m.kind===1||m.kind===2)
   }
   for(const u of slot.uniques){
    assert.ok(ids.has(u.item.id)&&u.item.group===slot.group,prefix)
    assert.ok(u.item.stats.includes(u.line)&&u.reason&&u.caution,prefix)
   }
  }
 }
})

test('Spiral Volley uses frenzy charge bonuses only with a generator; inspect low-level and boss alternatives',()=>{
 const [bow,quiver]=slots
 assert.equal(bow.group,'활')
 assert.equal(quiver.group,'화살통')
 const charge=bow.required.find(x=>x.family==='AdditionalChargeChance')
 assert.match(charge.reason,/충전을 처음 얻을 수단/)
 assert.ok(boots.uniques.some(x=>x.item.id==='Darkray_Vectors'))
 assert.ok(slots.find(x=>x.group==='갑옷').uniques.some(x=>x.item.id==='Briskwrap'))
 assert.ok(slots.filter(s=>s.group==='반지').every(s=>!s.uniques.some(x=>x.item.id==='Snakepit')))
 const boss=gearPlan({...context,focus:'boss'},{limits:{main:10}})
 assert.ok(boss.find(x=>x.group==='갑옷').uniques.every(x=>!x.line.includes('시신')))
 assert.ok([...boss[0].required,...boss[0].optional].every(x=>x.level<=10))
 const low=gearPlan({...context,level:1})
 for(const s of low)for(const x of s.uniques)assert.equal(x.locked,x.lv>1)
})

test('Toxic Domain uses poison from its triggered subskill and avoids a permanent self-curse',()=>{
 const plan=gearPlan(build('Toxic_Domain'))
 assert.ok(plan[0].required.some(m=>m.family==='AilmentEffect'&&m.reason.includes('중독')))
 assert.ok(plan.find(s=>s.group==='장갑').uniques.some(u=>u.line.includes('중독')))
 assert.ok(plan.find(s=>s.group==='허리띠').uniques.every(u=>u.item.id!=='Cowards_Legacy'))
})

test('weapon variants and defences use their correct source pools',()=>{
 assert.equal(gearSlots(build('Skeletal_Sniper'))[0].group,'셉터')
 assert.equal(gearSlots(build('Shield_Charge'))[0].group,'한손 철퇴')
 assert.equal(gearSlots(build('Shield_Charge'))[1].group,'거대 방패')
 assert.equal(gearSlots(build('Spark'),{main:'지팡이'}).length,9)
 const caster=gearPlan(build('Spark'),{장갑:'int'})
 assert.equal(caster[0].group,'마법봉')
 assert.ok(caster[0].required.some(x=>x.text.includes('주문 피해')))
 assert.ok(caster.find(x=>x.id==='장갑').rows===data.affixes.장갑_int)
 const unknown={...data,affixes:undefined}
 assert.equal(gearPlan({...context,data:unknown})[0].required.length,0)
})

test('comparison accounts for removed attribute and resistance rolls without claiming full combat simulation',()=>{
 const stats={민첩:82,화염:80,target화염:75,냉기:52,target냉기:75,생명력:1300,target생명력:1500}
 const diff=compareGear(context,boots,a,b,stats)
 assert.equal(diff.b.ilvl,77)
 assert.equal(diff.b.req.민첩,75)
 assert.ok(diff.warnings.some(t=>t.includes('민첩 13 부족')))
 assert.ok(diff.warnings.some(t=>t.includes('화염 목표까지 27%p')))
 assert.ok(diff.warnings.some(t=>t.includes('생명력 목표까지 180')))
 assert.equal(diff.changes.find(x=>x.name==='이동 속도').delta,15)
 assert.equal(compareGear(context,boots,a,'아이템 종류: 반지\n화염 저항 +40%').both,false)
 assert.equal(compareGear(context,boots,a,b+'\nUnidentified').both,false)
 const req=readGear('요구 사항: 레벨 35, 68 민첩\n민첩 +12\n모든 능력치 +10\n모든 원소 저항 +12%\n화염 및 번개 저항 +10%')
 assert.equal(req.req.민첩,68)
 assert.equal(req.values[10],22)
 assert.equal(req.values[2],22)
 assert.equal(req.values[3],12)
 assert.equal(req.values[4],22)
})
test('manual targets prioritize gaps and ignore incomplete fields',()=>{
 assert.deepEqual(diagnoseGear({화염:'',target화염:75,생명력:941}),[])
 assert.equal(diagnoseGear({지능:67,target지능:70},{지능:98})[0].gap,31)
 const plan=gearPlan(context,{},{화염:51,target화염:75,민첩:67,target민첩:70})
 assert.ok(plan.filter(x=>x.group==='반지').every(slot=>slot.required.some(x=>x.family==='FireResistance')))
})
test('unique preview keeps roll bounds, checks level and does not turn per-charge speed into a fixed roll',()=>{
 const darkray=data.items.find(x=>x.id==='Darkray_Vectors')
 const view=uniquePreview({...context,level:2},boots,darkray,a,{힘:4})
 assert.equal(view.reason,'')
 assert.ok(view.warnings.some(t=>t.includes('요구 레벨 16')))
 assert.ok(view.warnings.some(t=>t.includes('힘 10 부족')))
 const lightning=view.changes.find(x=>x.name==='번개 저항')
 assert.equal(lightning.deltaMin,20)
 assert.equal(lightning.deltaMax,30)
 assert.equal(view.changes.find(x=>x.name==='이동 속도').deltaMax,-15)
 const ring=slots.find(s=>s.group==='반지')
 const ventor=data.items.find(x=>x.id==='Ventors_Gamble')
 const rolls=uniquePreview(context,ring,ventor,'아이템 종류: 반지\n화염 저항 +20%')
 const fire=rolls.changes.find(x=>x.name==='화염 저항')
 assert.equal(fire.deltaMin,-60)
 assert.equal(fire.deltaMax,20)
 assert.equal(rolls.changes.find(x=>x.name==='생명력 최대치').max,80)
 assert.ok(uniquePreview(context,ring,darkray,a).reason)
 assert.ok(uniquePreview(context,boots,{...darkray,unreviewed:true},a).reason)
})
