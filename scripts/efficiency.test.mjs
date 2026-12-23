import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calculateDPS} from '../web/dps.js'
import {stats,evaluate,equivalent,localIncreases} from '../web/efficiency.js'
import {messages} from '../web/locales/en/efficiency-engine.js'

const basic={attack:true,spell:false,localInc:0,localSpeedInc:0,localCritInc:0,
 input:{base:{phys:[100,100]},rate:1,crit:0},mods:[],conditions:[]}
const withInput=input=>({...basic,input:{...basic.input,...input}})
const eq=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-6,JSON.stringify({actual:a,expected:b}))
const option=(m,key,value=1,max)=>evaluate(m,{key,value,max})

test('weapon 10% vs 1–3 crosses at 20 average physical damage for a plain weapon',()=>{
 for(const dmg of [10,20,50,100]){
  const m=withInput({base:{phys:[dmg,dmg]}})
  const pct=option(m,'localPhys',10),flat=option(m,'localFlat',1,3)
  eq(pct.delta,dmg*.1)
  eq(flat.delta,2)
  eq(flat.pct,2*100/dmg)
  eq(equivalent(m,flat.total,'localPhys'),2*100/dmg)
  eq(equivalent(m,pct.total,'localFlat'),dmg*.1)
 }
})

test('local increases operate only on displayed weapon damage, never a second copy of all affixes',()=>{
 const m={...withInput({base:{phys:['160','240']},conversion:{lightning:80}}),localInc:'100',mods:[{added:{phys:[10,30]},lightning:50}]}
 const prev=structuredClone(m)
 eq(option(m,'localPhys',10).base,220*1.4)
 eq(option(m,'localPhys',10).delta,10*1.4)
 eq(option(m,'localFlat',1,3).delta,4*1.4)
 eq(option(m,'physFlat',1,3).delta,2*1.4)
 eq(option(m,'physInc',10).delta,220*.2*.1)
 eq(option(m,'lightningInc',10).delta,220*.8*.1)
 eq(option(m,'elemental',10).delta,220*.8*.1)
 eq(equivalent(m,option(m,'localPhys',10).total,'physFlat'),10)
 assert.deepEqual(m,prev)
})

test('speed, critical bonus and critical chance use local, global and flat modifiers independently',()=>{
 const m={...withInput({rate:2,crit:10}),localSpeedInc:25,localCritInc:100,
  mods:[{critInc:100,critFlat:5,speed:50,critBonus:50,critBonusInc:20}]}
 const total=(rate,crit,bonus)=>100*rate*(1+crit*bonus)
 eq(option(m,'speed').base,total(3,.3,1.8))
 eq(option(m,'speed',25).total,total(3.5,.3,1.8))
 eq(option(m,'localSpeed',25).total,total(3.6,.3,1.8))
 eq(option(m,'localCrit',20).total,total(3,.32,1.8))
 eq(option(m,'critInc',20).total,total(3,.33,1.8))
 eq(option(m,'critFlat').total,total(3,.32,1.8))
 eq(option(m,'critBonus',10).total,total(3,.3,1.6*1.2))
 eq(option(m,'critBonusInc',10).total,total(3,.3,1.5*1.3))
 eq(option({...m,mods:[{blocked:['crit']}]},'critInc',10).delta,0)
})

test('equivalence solves against armour, resistances, chances and cooldown caps',()=>{
 const m=withInput({armour:1200,base:{phys:[10,120]},crit:12,accuracy:96,cooldown:.8})
 const desired=option(m,'physFlat',5,20).total
 const amount=equivalent(m,desired,'localPhys')
 assert.ok(amount>0)
 eq(option(m,'localPhys',amount).total,desired)
 assert.equal(equivalent(m,desired,'localPhys',amount/2),null)
 eq(equivalent(m,option(m,'accuracy',10).total,'accuracy'),4)
 eq(equivalent(m,option(m,'speed',55).total,'speed'),25)
 assert.equal(equivalent(m,option(m,'speed',55).total+.01,'speed'),null)
 const fire=withInput({conversion:{fire:100},res:{fire:10},pen:{fire:3}})
 eq(option(fire,'physInc',100).delta,0)
 eq(option(fire,'firePen',20).delta,7)
 eq(equivalent(fire,100,'firePen'),7)
 assert.equal(equivalent(fire,101,'firePen'),null)
 assert.equal(equivalent(fire,100,'physInc'),null)
 assert.equal(equivalent(fire,90,'inc'),null)
 eq(equivalent(fire,93,'inc'),0)
})

test('status, additive and multiplicative modifiers reuse DPS check including caps and damage blocks',()=>{
 const m={...withInput({poisonChance:25,poisonCap:5,inc:100}),mods:[{inc:100,more:[100]}]}
 eq(option(m,'inc',10).total,620*1.2)
 eq(option(m,'more',10).total,660*1.2)
 eq(option(m,'poisonChance',25).total,600*1.4)
 eq(option(m,'poisonMagnitude',50).total,600*1.3)
 eq(option({...m,mods:[{blocked:['poison']}]},'poisonChance').delta,0)
 const s={...withInput({base:{fire:[80,120]},igniteChance:20,igniteCap:5}),attack:false,spell:true}
 eq(option(s,'igniteMagnitude',10).total,122)
 // Six attempts can exceed the five-stack cap when all six ignite.
 eq(option(s,'speed',20).total,120+20*(1.2-.2**6))
 assert.ok(option(s,'fireFlat').error)
 assert.ok(option(s,'accuracy').error)
 assert.ok(option(s,'localPhys').error)
 assert.equal(equivalent(s,140,'fireFlat'),null)
})

test('Frenzy limit is discrete and may lower sustained output if supply is scarce',()=>{
 const m={...withInput({charges:4,baseCap:3,gainRate:4,modelCharges:true,active:{'frenzy-used':true,'frenzy-per':true}}),
  conditions:[{id:'frenzy-used',more:100},{id:'frenzy-per',perCharge:true,more:60}]}
 const prev=structuredClone(m)
 const full=option(m,'chargeCap')
 eq(full.base,560);eq(full.total,680)
 eq(equivalent(m,full.total,'chargeCap'),1)
 assert.equal(equivalent(m,600,'chargeCap'),null)
 assert.ok(option(m,'chargeCap',.5).error)
 assert.ok(option(basic,'chargeCap').error)
 assert.ok(option({...m,input:{...m.input,gainRate:2}},'chargeCap').delta<0)
 eq(option({...m,input:{...m.input,charges:3}},'chargeCap').delta,0)
 assert.deepEqual(m,prev)
})

test('validation distinguishes an unknown effect or baseline from a capped zero or undefined percentage',()=>{
 const incomplete={...basic,localInc:undefined,localCritInc:'',localSpeedInc:-100}
 for(const key of ['localFlat','localPhys','localSpeed','localCrit','bogus','constructor','__proto__']){
  const res=option(incomplete,key)
  assert.ok(res.error)
  assert.equal(res.total,null)
  assert.equal(res.delta,null)
  assert.equal(res.pct,null)
 }
 for(const val of ['',null,NaN,Infinity,false,-1,[],1e10])assert.ok(option(basic,'inc',val).error)
 assert.ok(option(basic,'physFlat',8,3).error)
 assert.ok(option(withInput({fixedRate:1}),'speed').error)
 assert.ok(option(withInput({shield:true}),'localPhys').error)
 assert.ok(option(withInput({conversion:{fire:100,cold:100}}),'inc').error)
 assert.ok(option({...basic,skill:{unreviewed:true}},'inc').error)
 assert.equal(option({...basic,error:'not ready'},'inc').error,'not ready')
 const zero=option(withInput({accuracy:0}),'accuracy',1)
 eq(zero.base,0);eq(zero.delta,1);assert.equal(zero.pct,null)
})

test('weapon parser distinguishes actual local pools from missing, conditional or ambiguous data',()=>{
 const bow=['아이템 종류: 활','희귀도: 희귀','연습 무기','--------','물리 피해: 100-200','치명타 명중 확률: 6%','초당 공격 횟수: 1.5'].join('\n')
 assert.deepEqual(localIncreases(bow),{localInc:0,localSpeedInc:0,localCritInc:0})
 const mods='\n--------\n물리 피해 100% 증가\n물리 피해 15% 증가 (룬)\n공격 속도 20% 증가\n치명타 확률 25% 증가'
 assert.deepEqual(localIncreases(bow+mods),{localInc:115,localSpeedInc:20,localCritInc:25})
 const en=['Item Class: Bows','Physical Damage: 100-200 (augmented)','Critical Strike Chance: 7.2% (augmented)','Attacks per Second: 1.25','--------','Adds 4 to 10 Physical Damage','20% increased Physical Damage','5% reduced Attack Speed','24.5% increased Critical Hit Chance'].join('\r\n')
 assert.deepEqual(localIncreases(en),{localInc:20,localSpeedInc:-5,localCritInc:24.5})
 assert.equal(localIncreases(en+'\nQuality: +20%').localInc,undefined)
 assert.equal(localIncreases(bow+'\n퀄리티: +10%').localInc,undefined)
 assert.equal(localIncreases(bow+'\n물리 피해 (12—24)% 증가').localInc,undefined)
 assert.equal(localIncreases(bow+'\n공격 속도 20% 증폭').localSpeedInc,undefined)
 assert.equal(localIncreases(en+'\n20% increased Attack Speed while moving').localSpeedInc,undefined)
 assert.equal(localIncreases(bow+'\n치명타 확률 +2%').localCritInc,undefined)
 for(const bad of [null,'','물리 피해 20% 증가',bow+'\n미확인',bow+'\n'+bow,bow.replace('활','반지'),bow.replace('100-200','250-105'),bow.split('\n').slice(0,-1).join('\n')]){
  assert.deepEqual(localIncreases(bad),{})
 }
})

test('all options have a translation and preserve an unmodified baseline',()=>{
 const m={...withInput({charges:2,modelCharges:true,active:{'frenzy-per':true}}),conditions:[{id:'frenzy-per',more:60,perCharge:true}]}
 const expected=calculateDPS(m.input,m.mods,m.conditions).total
 for(const [key,stat] of Object.entries(stats)){
  assert.ok(messages[stat.label],key)
  const result=option(m,key,0)
  eq(result.total,expected)
  eq(result.delta,0)
 }
})

test('the conversion result reproduces the target with mitigation and mixed damage types',()=>{
 const m=withInput({base:{phys:[10,70],fire:[40,90],chaos:[3,15]},armour:1200,
  conversion:{lightning:25,cold:15},crit:10,accuracy:80,rate:1.2,poisonChance:20,igniteChance:25,bleedChance:10,
  res:{lightning:20,cold:30,fire:40,chaos:50}})
 for(const key of Object.keys(stats)){
  if(key==='chargeCap')continue
  const target=option(m,key,2.5)
  assert.ok(target.delta>0,key)
  const v=equivalent(m,target.total,key)
  assert.ok(v>0,key)
  eq(option(m,key,v).total,target.total)
 }
})
