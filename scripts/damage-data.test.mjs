import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {damageData} from '../web/damage-data.js'

const catalog=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const skill=id=>catalog.skills.find(x=>x.id===id)
const stat=(id,level=20)=>damageData(skill(id),level)

test('attack rows use the requested gem level and first hit only',()=>{
 assert.equal(stat('Spiral_Volley',13).effectiveness,146)
 assert.equal(stat('Spiral_Volley').effectiveness,206)
 assert.equal(stat('Lightning_Arrow',1).effectiveness,80)
 assert.equal(stat('Lightning_Arrow').effectiveness,250)
 assert.deepEqual(stat('Lightning_Arrow').conversion,{lightning:80})
 assert.equal(stat('Ice_Strike').speed,140)
 assert.equal(stat('Ice_Strike').effectiveness,187)
 assert.equal(stat('Boneshatter',1).effectiveness,100)
 assert.equal(stat('Earthshatter',13).effectiveness,100)
 assert.equal(stat('Shield_Charge').shield,true)
 assert.equal(stat('Stampede').requiresRate,true)
 assert.equal(stat('Earthrend').speed,110)
 assert.equal(stat('Charged_Slash').speed,115)
 assert.equal(stat('Nightmare').kind,'manual')
})

test('detonation, ammunition and cooldown do not inherit another effect',()=>{
 const p=stat('Toxic_Domain')
 assert.equal(p.effectiveness,138)
 assert.equal(p.cooldown,undefined)
 assert.match(p.source,/농포/)
 assert.equal(stat('Toxic_Domain',13).effectiveness,89)
 assert.equal(stat('Explosive_Grenade').cooldown,5)
 assert.equal(stat('Explosive_Shot').effectiveness,405)
 assert.equal(stat('Explosive_Shot').speed,70)
 assert.deepEqual(stat('Explosive_Shot').conversion,{fire:30})
})

test('spell base damage excludes ignite-only ranges and alternate forms',()=>{
 const spark=stat('Spark')
 assert.deepEqual(spark.base,{lightning:[11,216]})
 assert.deepEqual(stat('Spark',1).base,{lightning:[1,10]})
 assert.equal(spark.crit,9)
 assert.equal(spark.rate,1000/700)
 assert.equal(spark.effectiveness,100)
 assert.equal(stat('Fireball').crit,7)
 assert.equal(stat('Flame_Wall').kind,'manual')
 assert.equal(stat('Incinerate').kind,'manual')
})

test('do not fall back to level 20 or a changed effect',()=>{
 for(const level of [0,1,12,13.5,21,null,undefined])assert.equal(damageData(skill('Spiral_Volley'),level).effectiveness,undefined)
 assert.equal(damageData({...skill('Lightning_Arrow'),unreviewed:true},20).effectiveness,undefined)
 const broken=structuredClone(skill('Toxic_Domain'))
 delete broken.damage.domain
 assert.equal(damageData(broken,20).kind,'manual')
})

test('verify coverage and numeric ranges throughout the embedded snapshot',()=>{
 const count={attack:0,spell:0,manual:0}
 for(const gem of catalog.skills){
  count[damageData(gem,20).kind]++
  for(let lv=gem.tier;lv<=20;lv++){
   const v=damageData(gem,lv)
   if(v.kind==='attack')assert.ok(v.effectiveness>0)
   if(v.kind==='spell'){
    assert.ok(v.rate>0&&v.crit>0)
    for(const [a,b] of Object.values(v.base))assert.ok(a>=0&&b>=a)
   }
   assert.ok(Object.values(v.conversion??{}).reduce((a,b)=>a+b,0)<=100)
  }
 }
 assert.deepEqual(count,{attack:134,spell:29,manual:68})
 for(const g of [...catalog.spirits,...catalog.supports]){
  if(g.modLines)assert.equal(g.modLines.length,20)
  for(const line of [...g.staticLines??[],...g.modLines?.flat().filter(Boolean)??[]])assert.doesNotMatch(line,/[<>\[\]]/)
 }
})

