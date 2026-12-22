import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chargeMods} from '../web/charge-mods.js'
import {nodeMods,gemMods} from '../web/dps-mods.js'
import {calculateDPS} from '../web/dps.js'
import {auditSynergy} from '../web/synergy.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const volley=data.skills.find(x=>x.id==='Spiral_Volley')
const support=id=>data.supports.find(x=>x.id===id)
const asc=data.ascendancies.Ranger1.nodes
const mod=(row,opts)=>chargeMods(row,volley,20,opts)

test('Deadeye effects are percentages applied to the correct charge event',()=>{
 assert.equal(mod(asc[23508]).double,50)
 assert.equal(mod(asc[37336]).gain,50)
 assert.equal(mod(data.nodes[63255]).gain,20)
 assert.equal(mod(data.nodes[21537]).max,1)
 assert.equal(mod(support('Heightened_Charges')).double,25)
 assert.equal(mod(support('Perpetual_Charge')).keep,25)
 for(const node of [asc[23508],asc[37336],data.nodes[63255],data.nodes[21537]]){
  assert.equal(mod(node).charged,undefined)
  assert.equal(nodeMods(node,volley,'활').applied.length,0)
 }
 for(const id of ['Heightened_Charges','Perpetual_Charge'])assert.equal(gemMods(support(id),volley,'활',20).applied.length,0)
})
test('only a consuming skill receives the three extra elemental damage modifiers',()=>{
 for(const [id,element] of [[24344,'lightning'],[29530,'fire'],[53835,'cold']]){
  const x=mod(data.nodes[id])
  assert.deepEqual(x.charged,{extra:{[element]:15}})
  assert.equal(x.applied.length,1)
  assert.equal(nodeMods(data.nodes[id],volley,'활').applied.length,0)
 }
})
test('the previous eight seconds are opt-in and distinct from the next shot',()=>{
 const bear=data.nodes[34543]
 for(const opts of [undefined,{}, {recent:false},{recent:'false'}]){
  const x=mod(bear,opts)
  assert.equal(x.charged,undefined)
  assert.equal(x.skipped.length,2)
 }
 assert.deepEqual(mod(bear,{recent:true}).charged,{inc:25,speed:5})
 assert.deepEqual(mod(data.nodes[24753],{recent:true}).charged,{speed:12})
 assert.deepEqual(mod(data.nodes[40270],{recent:true}).charged,{inc:35})
 assert.deepEqual(mod(data.nodes[11472],{recent:true}).charged,{inc:15})
 assert.equal(mod(data.nodes[1865],{recent:true}).charged,undefined)
})
test('no effect is inferred from names, other charges, unreviewed sources or unavailable levels',()=>{
 for(const row of [data.nodes[25520],data.nodes[33979],data.nodes[1104],asc[24295],support('Quench'),
   support('Charge_Profusion_I'),support('Charge_Inhibitor'),{...asc[37336],unreviewed:true},
   {...asc[23508],stats:['50% more Damage if a Frenzy Charge was Consumed']}]){
  const x=mod(row,{recent:true})
  assert.ok(x.skipped.length)
  assert.equal(x.applied.length,0)
 }
 assert.equal(chargeMods(asc[23508],volley,12).double,undefined)
 assert.equal(chargeMods(asc[23508],volley,13).double,50)
 assert.equal(chargeMods(asc[23508],volley,21).double,undefined)
 assert.equal(chargeMods(asc[23508],{...volley,unreviewed:true},20).double,undefined)
 for(const skill of data.skills)if(skill!==volley)assert.equal(chargeMods(asc[23508],skill,20).double,undefined)
})
test('updated raw values replace old values and conflicting values remain unverified',()=>{
 const original=asc[23508].stats[0]
 const updated=original.replace('50%','45%')
 assert.equal(mod({stats:[updated]}).double,45)
 assert.equal(mod({stats:[updated,updated]}).double,45)
 assert.equal(mod({stats:[updated,original]}).double,undefined)
 assert.equal(mod({stats:[updated+' if you have a Companion']}).double,undefined)
 assert.equal(mod({stats:[original.replace('50%','110%')]}).double,undefined)
 assert.equal(mod({staticLines:[],facts:[updated]}).double,undefined)
})
test('real damage lines, selected Deadeye passives and charge preservation enter the model once',()=>{
 const {conditions}=auditSynergy({data,skill:volley,weapon:'활',scenario:'boss',gemLevel:20})
 const x={modelCharges:true,active:{'frenzy-per':true,'frenzy-used':true},base:{phys:[100,100]},rate:1,charges:5,baseCap:3,gainRate:1}
 const records=[asc[23508],asc[37336],data.nodes[21537],support('Perpetual_Charge')]
 const effects=records.map(s=>({chargeEffect:mod(s)}))
 const r=calculateDPS(x,effects,conditions)
 assert.equal(r.charges,4)
 assert.equal(r.supply,1.5)
 assert.equal(r.saved,.25)
 assert.equal(r.doubled,.5)
 assert.equal(r.uptime,.5)
 // Four charges, 60% more each or 120% each, and the independent
 // on-consumption multiplier. Extra arrows never become extra hits.
 assert.ok(Math.abs(r.on.total-(680+1160)/2)<1e-9)
 assert.ok(Math.abs(r.total-510)<1e-9)
 assert.equal(calculateDPS({...x,gainRate:0},effects,conditions).total,100)
 const extra=[...effects,{chargeEffect:mod(data.nodes[24344])}]
 const withLightning=calculateDPS(x,extra,conditions)
 assert.equal(withLightning.off.total,100)
 assert.ok(Math.abs(withLightning.on.total-920*1.15)<1e-9)
})

