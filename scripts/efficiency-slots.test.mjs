import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {slotReport,uniqueEfficiency,fixedRoll} from '../web/efficiency-slots.js'
import {evaluate} from '../web/efficiency.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
function sample(id='Lightning_Arrow'){
 const skill=data.skills.find(s=>s.id===id)
 const attack=skill.tags.includes('공격')
 const model={skill,attack,spell:!attack,localInc:0,localCritInc:0,localSpeedInc:0,mods:[],conditions:[],
  input:{base:{phys:[100,200]},crit:5,rate:1.5,conversion:{lightning:80}}}
 return {data,skill,model,b:{weapon:skill.groups[0],focus:'damage'},profile:{role:'Ranger',level:90}}
}
test('rolls keep min and max separate and do not truncate decimal ranges',()=>{
 const text='물리 피해 (10—20)~(30—50) 추가'
 assert.equal(fixedRoll(text,'low'),'물리 피해 10~30 추가')
 assert.equal(fixedRoll(text),'물리 피해 15~40 추가')
 assert.equal(fixedRoll(text,'high'),'물리 피해 20~50 추가')
 assert.equal(fixedRoll('(0.2—0.4)%'),'0.3%')
 assert.equal(fixedRoll('(20—10)%','low'),'10%')
})

test('slots use actual available affixes, no stacking across ranks and slots',()=>{
 const c=sample()
 const before=structuredClone(c.model)
 const {ranked,slot}=slotReport(c,{})
 assert.equal(slot.group,'활')
 assert.ok(ranked.some(m=>m.option.key==='localPhys'))
 assert.ok(ranked.some(m=>m.option.key==='localFlat'))
 assert.equal(new Set(ranked.map(m=>m.family)).size,ranked.length)
 ranked.forEach((m,i)=>{
  assert.ok(slot.rows.some(affix=>affix.text===m.text&&affix.level===m.level))
  assert.equal(m.delta,evaluate(c.model,m.option).delta)
  assert.ok(m.delta>0&&(!i||m.delta<=ranked[i-1].delta))
 })
 const glove=slotReport(c,{},{slot:'장갑'}).ranked
 assert.ok(glove.some(m=>m.option.key==='physFlat'))
 assert.ok(glove.every(m=>!m.option.key.startsWith('local')))
 assert.deepEqual(c.model,before)
 c.model.localInc=undefined
 assert.ok(slotReport(c,{}).ranked.every(m=>!['localPhys','localFlat'].includes(m.option.key)))
 const spell=slotReport(sample('Spark'),{}).ranked
 assert.ok(spell.some(m=>m.option.key==='more'))
 assert.ok(spell.every(m=>!m.option.key.startsWith('local')))
})

test('item limits, defensives, main/offhand choice and missing baselines',()=>{
 const c=sample()
 const gear={settings:{limits:{반지1:1,main:24}},status:{화염:30,target화염:75}}
 const first=slotReport(c,gear,{slot:'반지1'})
 assert.ok(first.ranked.length&&first.ranked.every(x=>x.level===1))
 assert.ok(first.gaps.some(x=>x.name==='화염'&&x.gap===45))
 assert.ok(first.fallback.some(x=>x.family==='FireResistance'))
 const second=slotReport(c,gear,{slot:'반지2'})
 assert.ok(second.ranked.some(x=>x.level>1))
 const override=slotReport(c,gear,{limits:{main:'5'}})
 assert.ok(override.ranked.every(x=>x.level<=5))
 assert.equal(gear.settings.limits.main,24)
 assert.equal(slotReport(c,gear,{limits:{main:'105'}}).valid,false)
 assert.equal(slotReport(c,gear,{slot:'off'}).slot.group,'화살통')
 c.model.error='pending'
 const fallback=slotReport(c,gear,{slot:'장화'})
 assert.equal(fallback.ranked.length,0)
 assert.ok(fallback.fallback.some(x=>x.family==='MovementVelocity'))
})
test('unique preview shows benefits and penalties separately and withholds unknowns',()=>{
 const c=sample(),item=data.items.find(i=>i.id==='Quill_Rain')
 const html=uniqueEfficiency(c.model,item,s=>s)
 assert.match(html,/\+100%/)
 assert.match(html,/-40%/)
 assert.equal(uniqueEfficiency(c.model,{...item,partial:true},s=>s),'')
 assert.equal(uniqueEfficiency(sample('Spark').model,item,s=>s),'')
 c.model.input.itemA='Quill Rain'
 assert.equal(uniqueEfficiency(c.model,item,s=>s),'')
})
