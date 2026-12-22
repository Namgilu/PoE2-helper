import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calculateDPS as calc,changePct,expectedStacks,measure} from '../web/dps.js'
const x={base:{phys:[100,100]},rate:2}
const eq=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`)
test('additive increases, separate more, chance, speed and crit have different units',()=>{
 const r=calc({...x,accuracy:80,crit:10,inc:30},[{inc:20,more:[20,10],speed:50,critInc:100,critBonus:50}])
 eq(r.total,100*1.5*1.2*1.1*1.3*.8*3)
 eq(changePct(100,130),30)
 assert.equal(changePct(0,100),null)
 assert.deepEqual(measure(1100,1000),{difference:100,percent:10})
 assert.equal(measure(10,0),null)
})
test('conversion scales only the destination, resistance penetration stops at zero',()=>{
 const c={...x,conversion:{lightning:80},res:{lightning:40}}
 eq(calc(c,[{phys:100,elemental:50,pen:{lightning:20}}]).total,2*(40+120*.8))
 eq(calc(c,[{pen:{lightning:50}}]).total,200)
 eq(calc({...c,res:{lightning:-20}},[{pen:{lightning:50}}]).total,232)
 eq(calc(c,[{blocked:['lightning']}]).total,40)
 eq(calc({...x,crit:50,armour:1000}).total,50+200*2/3)
})
test('per-charge additive scaling and separate consumption gate, capped by supply',()=>{
 const gate=[{id:'frenzy-used',more:100},{id:'frenzy-per',perCharge:true,more:60}]
 const i={...x,charges:3,active:{'frenzy-used':true,'frenzy-per':true},gainRate:3}
 const r=calc(i,[],gate)
 eq(r.off.total,200);eq(r.on.total,1120);eq(r.total,660)
 eq(calc({...i,charges:0},[],gate).total,200)
 eq(calc({...i,uptime:20},[],gate).total,384)
})
test('DoT stacks respect duration, application probability and blocks without hit penetration',()=>{
 eq(expectedStacks(3,.5,1),.875)
 eq(expectedStacks(3,.5,2),1.375)
 eq(expectedStacks(2.5,1,5),2.5)
 eq(expectedStacks(1e6,.5,2),2)
 const i={...x,poisonChance:100,poisonCap:2,bleedChance:100,res:{chaos:50}}
 eq(calc(i,[{pen:{chaos:50}}]).total,250)
 eq(calc({...i,moving:true},[{blocked:['poison']}]).total,260)
 eq(calc({...x,base:{fire:[100,100]},igniteChance:100,res:{fire:50}},[{pen:{fire:50}}]).total,210)
})
test('invalid, partial, negative and missing inputs never masquerade as a comparison',()=>{
 assert.ok(calc({}).error)
 assert.ok(calc({...x,base:{fire:[40,10]}}).error)
 assert.ok(calc({...x,conversion:{fire:60,cold:50}}).error)
 eq(calc(x,[{cooldown:2}]).total,50)
 eq(calc(x,[{blocked:['all']}]).total,0)
})

test('optional Frenzy model caps the spend, accounts for gain, preservation and per-charge rolls',()=>{
 const c=[{id:'frenzy-per',more:60,perCharge:true},{id:'frenzy-used',more:100}]
 const i={...x,active:{'frenzy-per':true,'frenzy-used':true},charges:4,baseCap:3,gainRate:3,modelCharges:true}
 const r=calc(i,[{chargeEffect:{double:50,gain:50,keep:25,max:1,charged:{extra:{fire:15}}}}],c)
 eq(r.charges,4);eq(r.uptime,.75)
 eq(r.on.total,200*2*1.15*(1+4*.6*1.5))
 eq(r.off.total,200)
 eq(r.total,50+.75*r.on.total)
 const test=calc({...i,charges:6},[{chargeEffect:{charged:{speed:100}}}],c)
 eq(test.charges,3)
 eq(test.uses*test.uptime*3,3)
 eq(test.total,Object.values(test.channels).reduce((s,v)=>s+v,0))
 eq(calc({...i,charges:0},[],c).total,200)
 eq(calc({...i,gainRate:0},[],c).total,200)
})
