import {test} from 'node:test'
import assert from 'node:assert/strict'
import {axesFor,curve} from '../web/efficiency-chart.js'

const base={input:{base:{phys:[10,70]},rate:1,crit:0},attack:true,localInc:0,mods:[],conditions:[]}
const withInput=patch=>({...base,input:{...base.input,...patch}})
const a={key:'localPhys',value:10},b={key:'localFlat',value:1,max:3}
const eq=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-5,x+' != '+y)

test('axes preserve baseline distributions, other elements, and non-weapon damage',()=>{
 const model={...base,input:{...base.input,base:{phys:['20','60'],fire:[5,16]},accuracy:'90',inc:'-20'},mods:[{added:{phys:[20,30]}}]}
 const prior=structuredClone(model)
 const axes=axesFor(model)
 assert.equal(axes.accuracy.hi,100)
 eq(axes.inc.lo,-20)
 eq(axes.phys.current,40)
 const at=axes.phys.at(10)
 assert.deepEqual(at.input.base,{phys:[5,15],fire:[5,16]})
 assert.deepEqual(at.mods,model.mods)
 const local=axes.localInc.at(100)
 eq(local.localInc,100)
 assert.deepEqual(local.input.base,{phys:[40,120],fire:[5,16]})
 assert.deepEqual(local.mods,model.mods)
 eq(axes.accuracy.at(95).input.accuracy,95)
 assert.deepEqual(model,prior)
})

test('the A/B crossover on displayed weapon damage is 20 without increases and 80 with +100%',()=>{
 for(const localInc of [0,100]){
  const model={...withInput({base:{phys:[30,90]},conversion:{lightning:80},res:{lightning:40}}),localInc}
  const prior=structuredClone(model)
  const c=curve(axesFor(model).phys,a,b)
  assert.equal(c.points.length,41)
  const threshold=localInc===0?20:80
  assert.equal(c.crossings.length,1)
  eq(c.crossings[0],threshold)
  assert.ok(c.at(threshold-1).diff<0)
  assert.ok(c.at(threshold+1).diff>0)
  eq(c.at(threshold).a,2*(1+localInc/100)*(.2+.8*.6))
  eq(c.at(threshold).diff,0)
  assert.deepEqual(model,prior)
 }
})

test('axis for existing local damage scales weapon totals but preserves raw base damage',()=>{
 // At 40 underlying damage option A is worth 4; B adds 2 times the local multiplier.
 const graph=curve(axesFor(base).localInc,a,b)
 eq(graph.at(0).a,4)
 eq(graph.at(200).a,4)
 eq(graph.at(200).b,6)
 eq(graph.crossings[0],100)
})

test('armour changes the crossover based on minimum and maximum, not just average damage',()=>{
 const c=curve(axesFor(withInput({armour:1000})).phys,a,b)
 assert.equal(c.crossings.length,1)
 const [cross]=c.crossings
 assert.ok(cross>19&&cross<20)
 eq(c.at(cross).diff,0)
 assert.ok(c.at(cross-.01).a<c.at(cross-.01).b)
 assert.ok(c.at(cross+.01).a>c.at(cross+.01).b)
})

test('axes honour applicability, invalid comparisons are withheld, plateaus do not create fake crossings',()=>{
 assert.deepEqual(axesFor({}),{})
 const spell=axesFor({...base,attack:false,spell:true})
 for(const key of ['accuracy','phys','localInc'])assert.ok(!spell[key])
 assert.ok(!axesFor({...base,shield:true}).phys)
 assert.ok(!axesFor(withInput({fixedRate:3})).speedInc)
 assert.ok(!axesFor({...base,localInc:undefined}).localInc)
 assert.equal(curve(axesFor(base).phys,a,{...b,max:0}),null)
 assert.equal(curve(axesFor({...base,error:'invalid'}).phys,a,b),null)
 const tied=curve(axesFor(base).inc,a,a)
 assert.ok(tied.tied)
 assert.deepEqual(tied.crossings,[])
 const chances=curve(axesFor(base).accuracy,{key:'accuracy',value:2},{key:'accuracy',value:4})
 assert.deepEqual(chances.crossings,[])
 assert.ok(!chances.tied)
 eq(chances.at(99).diff,0)
 eq(chances.at(100).a,0)
})

test('Frenzy supply axis exposes scarce-supply downsides and a threshold without inventing a measured supply rate',()=>{
 const model={...withInput({charges:4,baseCap:3,gainRate:'',modelCharges:true,active:{'frenzy-used':true,'frenzy-per':true}}),
  conditions:[{id:'frenzy-used',more:100},{id:'frenzy-per',more:60,perCharge:true}]}
 const axis=axesFor(model).gainRate
 assert.equal(axis.current,null)
 assert.ok(!axesFor(base).gainRate)
 const c=curve(axis,{key:'chargeCap',value:1},{key:'inc',value:1})
 assert.ok(c.at(2).a<0)
 assert.ok(c.at(4).a>0)
 assert.equal(c.crossings.length,1)
 assert.ok(c.crossings[0]>3&&c.crossings[0]<4)
 eq(c.at(c.crossings[0]).diff,0)
})
