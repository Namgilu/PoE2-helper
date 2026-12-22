import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {planGems} from '../web/gem-planner.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const skill=id=>data.skills.find(x=>x.id===id)
const preset={spirit:60,level:90,gemLevel:20,slots:3}
const calculate=(id,opts={})=>planGems(data,skill(id),{...preset,...opts})
const selected=xs=>xs.filter(x=>x.selected)
const ids=xs=>selected(xs).map(x=>x.id)

test('published spirit records and support costs are separate from primary skills',()=>{
 assert.equal(data.spirits.length,60)
 assert.equal(data.meta.totals.spirits,data.spirits.length)
 assert.equal(data.supports.filter(s=>s.costs?.['정신력 점유']).length,26)
 const all=[...data.skills,...data.spirits,...data.items,...data.supports]
 assert.equal(new Set(all.map(x=>x.id)).size,all.length)
 for(const g of data.spirits){
  const table=g.costs['정신력 점유']
  assert.equal(table.length,20)
  assert.ok(table.every(n=>Number.isInteger(n)&&n>0))
  assert.ok(g.supports.every(id=>data.supports.some(s=>s.id===id)))
 }
})

test('all active skills return bounded recommendations constrained by catalog links, slots and unreserved spirit',()=>{
 const original=JSON.stringify(data)
 for(const s of data.skills){
  for(const opts of [preset,{...preset,focus:'boss',slots:1,spirit:185,reserved:30,extraReservation:5},{...preset,focus:'survival',level:10,gemLevel:4,spirit:30}]){
   const plan=planGems(data,s,opts)
   const picks=selected(plan.supports)
   assert.equal(new Set(picks.map(r=>r.family)).size,picks.length,s.id)
   assert.ok(picks.length<=opts.slots)
   assert.ok(plan.supports.every(g=>s.supports.includes(g.id)))
   assert.equal(new Set(plan.supports.map(g=>g.id)).size,plan.supports.length)
   assert.ok(selected(plan.spirits).every(g=>g.minLevel<=opts.level&&g.cost>0&&g.eligible))
   assert.equal(plan.remaining,opts.spirit-plan.used)
   assert.equal(plan.used,plan.baseCost+plan.supportCost+plan.spiritCost+(opts.reserved||0)+(opts.extraReservation||0))
   if(plan.remaining<0)assert.ok(plan.baseCost+(opts.reserved||0)+(opts.extraReservation||0)>opts.spirit)
  }
 }
 assert.equal(JSON.stringify(data),original)
})

test('Spiral Volley requires trigger conditions, supports can reserve extra Spirit, competition is explicit',()=>{
 const plan=calculate('Spiral_Volley')
 assert.deepEqual(ids(plan.spirits),['Combat_Frenzy','Wind_Dancer'])
 assert.ok(ids(plan.supports).includes('Perpetual_Charge'))
 assert.ok(plan.warnings.some(s=>/전기 처형.*고정/.test(s)))
 assert.equal(plan.remaining,0)
 const linked=calculate('Spiral_Volley',{spiritIds:ids(plan.spirits),spiritSupports:{Combat_Frenzy:['Vitality_I','Vitality_II','Chain_I']}})
 assert.equal(linked.supportCost,20)
 assert.equal(linked.remaining,-20)
 assert.deepEqual(ids(linked.spirits.find(s=>s.id==='Combat_Frenzy').supports),['Vitality_I'])
 assert.ok(linked.warnings.some(s=>s.includes('같은 계열')))
 assert.ok(linked.warnings.some(s=>s.includes('20 부족')))
 const low=calculate('Spiral_Volley',{level:25,spirit:30})
 assert.equal(low.spirits.find(x=>x.id==='Combat_Frenzy').eligible,false)
 assert.equal(low.spirits.find(x=>x.id==='Wind_Dancer').eligible,true)
 assert.equal(calculate('Spiral_Volley',{level:26,spirit:30}).spirits[0].id,'Combat_Frenzy')
 assert.equal(calculate('Spiral_Volley',{spirit:29}).used,0)
})

test('player can clear all choices, while levels, summon counts and socketed curses alter the estimate',()=>{
 const manual=calculate('Spiral_Volley',{supportIds:[],spiritIds:[],reserved:15,extraReservation:5})
 assert.equal(manual.used,20)
 assert.deepEqual(ids(manual.supports),[])
 assert.deepEqual(ids(manual.spirits),[])
 const curse=calculate('Spiral_Volley',{spirit:160,spiritIds:['Blasphemy'],curseCount:2})
 assert.equal(curse.spiritCost,120)
 const minions=calculate('Skeletal_Sniper',{minionCount:3,spirit:170,spiritIds:[]})
 assert.equal(minions.baseCost,3*skill('Skeletal_Sniper').costs['정신력 점유'][19])
 assert.ok(calculate('Skeletal_Sniper',{gemLevel:1,minionCount:3}).baseCost>minions.baseCost)
 const blocked=calculate('Spiral_Volley',{supportIds:['Brutality_I','Brutality_II','Heft'],slots:1})
 assert.deepEqual(ids(blocked.supports),['Brutality_I'])
 assert.ok(blocked.warnings.length>=2)
})

test('changed records, no recommended links, elemental blockers and focus-specific restrictions',()=>{
 const changed={...data,spirits:data.spirits.map(s=>s.id==='Combat_Frenzy'?{...s,unreviewed:true}:s)}
 assert.ok(!ids(planGems(changed,skill('Spiral_Volley'),preset).spirits).includes('Combat_Frenzy'))
 const fresh=planGems(data,{...skill('Spiral_Volley'),unreviewed:true},preset)
 assert.equal(fresh.used,0)
 assert.deepEqual(ids(fresh.supports),[])
 assert.equal(calculate('Bind_Spectre').supports.length,0)
 assert.ok(calculate('Detonate').warnings.some(x=>x.includes('비어')))
 const normal=calculate('Lightning_Arrow')
 assert.ok(ids(normal.spirits).includes('Herald_of_Thunder'))
 const noShock=calculate('Lightning_Arrow',{supportIds:['Electrocute']})
 assert.ok(!ids(noShock.spirits).includes('Herald_of_Thunder'))
 const boss=calculate('Spiral_Volley',{focus:'boss'})
 assert.ok(!ids(boss.supports).includes('Chain_II'))
 assert.ok(ids(boss.spirits).includes('Attrition'))
 assert.deepEqual(ids(calculate('Spiral_Volley',{focus:'damage'}).spirits),['Combat_Frenzy','War_Banner'])
 assert.deepEqual(ids(calculate('Spiral_Volley',{spirit:30,focus:'survival'}).spirits),['Wind_Dancer'])
})
