import {test} from 'node:test'
import {volleyExample} from '../web/volley.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gemIndex} from '../web/gems.js'
import {branches,ascGraph} from '../web/ascendancy.js'
import {graphFor,roles,equipment} from '../web/guide.js'
import {hitModel,validOrder,optimize,parsePlanReply} from '../web/optimizer.js'
const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const skill=data.skills.find(x=>x.id==='Toxic_Domain')
const g=graphFor(data,'Ranger'),asc=ascGraph(data.ascendancies.Ranger1)
const config={weapon:'활',level:90,points:113,ascPoints:8,crit:5,existing:0,phys:100}

test('all gems once, shared gems under each eligible family, numeric tiers',()=>{
 const all=gemIndex(data.skills,'','활')
 const collect=index=>index.sections.flatMap(section=>section.rows.flatMap(row=>row[1].map(x=>x.id)))
 assert.equal(new Set(collect(all)).size,231)
 assert.equal(collect(all).length,231)
 assert.equal(all.names.length,10)
 const bow=gemIndex(data.skills,'석궁')
 assert.equal(bow.total,25)
 assert.deepEqual(bow.sections[0].rows.map(([tier])=>tier),[1,3,5,7,9,11,13])
 for(const name of ['활','창'])assert.ok(collect(gemIndex(data.skills,name)).includes('Barrage'))
})
test('all class branches are isolated; variants and alternate ascendancies survive',()=>{
 const ids=Object.keys(roles).flatMap(role=>branches(data,role).map(([id])=>id))
 assert.equal(ids.length,27)
 assert.equal(ids.reduce((n,id)=>n+Object.keys(data.ascendancies[id].nodes).length,0),525)
 for(const id of ids){
  const a=ascGraph(data.ascendancies[id])
  assert.equal(Object.keys(a.dist).length,Object.keys(a.nodes).length)
  for(const key of Object.keys(a.nodes)){
   assert.equal(a.path(key)[0],a.start)
   assert.ok(!g.nodes[key])
  }
 }
 assert.equal(data.ascendancies.Witch3b.nodes[2516].en,'Steward of Kulemak')
 assert.equal(data.ascendancies.Witch3.nodes[2516].en,'Price of Power')
 assert.equal(asc.nodes[42416].choices.length,2)
 for(const [choice,key] of [[19007,52449],[19993,40578],[20051,2349]]){
  const picked=ascGraph(data.ascendancies.Duelist1,{635:String(choice)})
  assert.ok(picked.dist[key])
  assert.equal(Object.keys(picked.dist).length,25)
 }
})
test('level 90 full investment, hit model assumptions and AI plan validation',async()=>{
 assert.equal(equipment(skill,data.items).kind,'활')
 const model=hitModel(skill,config)
 assert.equal(model.effects({stats:['25% increased Projectile Damage','30% increased Attack Area Damage','20% increased Damage with Bows','50% increased Chaos Damage']}).damage,50)
 assert.equal(hitModel(skill,{...config,phys:60}).effects({stats:['50% increased Chaos Damage']}).damage,20)
 const o=await optimize(g,asc,skill,config)
 assert.ok(o.count>1)
 for(const row of o.candidates){
  assert.equal(new Set(row.ids).size,113)
  assert.ok(validOrder(g,row.ids,113))
  assert.ok(row.score<=o.candidates[0].score)
 }
 assert.ok(validOrder(asc,o.extra,8,true))
 assert.equal(validOrder(g,['50795'],1),false)
 assert.equal(validOrder(g,[g.start],1),false)
 assert.equal(validOrder(g,[o.candidates[0].ids[0],o.candidates[0].ids[0]],2),false)
 assert.equal(parsePlanReply('{"plan":2,"reason":"다른 경로"}',2).index,1)
 for(const bad of ['{"plan":0,"reason":"x"}','{"plan":"1","reason":true}','{"plan":5,"reason":"x"}','not JSON']){
  assert.throws(()=>parsePlanReply(bad,2))
 }
})
test('partial campaign budget and stopping a changed calculation',async()=>{
 const f={...config,ascPoints:0,points:89}
 const o=await optimize(g,null,skill,f)
 assert.ok(validOrder(g,o.candidates[0].ids,89))
 assert.deepEqual(o.extra,[])
 assert.equal(await optimize(g,null,skill,f,()=>false),null)
})

test('Spiral Volley priorities respect connected class paths and separate Deadeye points',async()=>{
 const volley=data.skills.find(s=>s.id==='Spiral_Volley')
 const goals={base:['21537','24344','40270'],asc:['23508','37336']}
 const plan=await optimize(g,asc,volley,{...config,goals})
 assert.ok(validOrder(asc,plan.extra,8,true))
 for(const id of goals.asc)assert.ok(plan.extra.includes(id),id)
 for(const row of plan.candidates){
  assert.ok(validOrder(g,row.ids,113))
  for(const id of goals.base)assert.ok(row.ids.includes(id),id)
  assert.equal(row.score,hitModel(volley,config).score(row.damage,row.bonus))
 }
 const low=await optimize(g,null,volley,{...config,goals,level:2,points:1,ascPoints:0})
 for(const row of low.candidates){
  assert.ok(validOrder(g,row.ids,1))
  assert.ok(!goals.base.some(id=>row.ids.includes(id)))
 }
})

test('offline lesson uses verified records and stops on incompatible updates',()=>{
 const lesson=volleyExample(data)
 assert.equal(lesson.skill.id,'Spiral_Volley')
 assert.equal(lesson.profile.level,90)
 assert.deepEqual(lesson.report.passives.map(x=>x.id),['21537','24344','40270'])
 assert.deepEqual(lesson.report.ascendancies.map(x=>x.id),['Ranger1/23508','Ranger1/37336'])
 assert.equal(volleyExample({...data,skills:data.skills.filter(s=>s.id!=='Snipers_Mark')}),null)
 assert.equal(volleyExample({...data,skills:data.skills.map(s=>s.id===lesson.skill.id?{...s,facts:[]}:s)}),null)
 const changed=structuredClone(data)
 changed.ascendancies.Ranger1.nodes['23508'].stats=['Changed effect']
 assert.equal(volleyExample(changed),null)
})
