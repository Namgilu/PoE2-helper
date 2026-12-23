import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {itemStats} from '../web/dps-mods.js'
import {localIncreases} from '../web/efficiency.js'
import {optionForLine,itemEfficiency,topItemImpact} from '../web/efficiency-item.js'
import {assessItem} from '../web/quick-assess.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const skill=data.skills.find(s=>s.id==='Spiral_Volley')
const profile={level:90,role:'Ranger',build:{weapon:'활',focus:'damage'}}
const bow='아이템 종류: 활\n희귀도: 희귀\n희미한 아침\n--------\n물리 피해: 30-54\n치명타 명중 확률: 0%\n초당 공격 횟수: 1.20\n--------\n공격 속도 20% 증가\n물리 피해 50% 증가\n물리 피해 1~3 추가\n공격 피해 10% 증가'
const en='Item Class: Bows\nRarity: Rare\nFaint Morning\n--------\nPhysical Damage: 30-54\nCritical Hit Chance: 0%\nAttacks per Second: 1.20\n--------\n20% increased Attack Speed\n50% increased Physical Damage\nAdds 1 to 3 Physical Damage\n10% increased Attack Damage'
const getEfficiencyModel=(itemA='')=>{
 const {base,mods,rate,crit,isWeapon}=itemStats(itemA,skill)
 return {itemA,skill,attack:true,...localIncreases(itemA),mods:[mods],input:isWeapon?{base,rate,crit}:{base:{phys:[100,100]},rate:1,crit:0}}
}
const check=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
const context={skill,getEfficiencyModel}

test('each local roll is removed from the displayed weapon before being reapplied',()=>{
 const a=itemEfficiency(bow,context)
 assert.deepEqual(a,itemEfficiency(en,context))
 assert.deepEqual(a.rows.map(r=>r.option.key),['localPhys','localSpeed','inc','localFlat'])
 // With all rolls present the mean is 42 × 1.2 × 1.10 DPS. Each counterfactual changes one term only.
 const total=42*1.2*1.1
 check(a.rows[0].delta,total-28*1.2*1.1)
 check(a.rows[1].delta,total-42*1.1)
 check(a.rows[2].delta,total-42*1.2)
 check(a.rows[3].delta,total-39*1.2*1.1)
 assert.match(topItemImpact(a),/18\.48 DPS/)
})
test('scope, spell targeting and conditional lines are checked before estimating',()=>{
 const spell=data.skills.find(s=>s.id==='Spark')
 assert.deepEqual(optionForLine('공격 시 물리 피해 1~3 추가',{skill}),{key:'physFlat',value:1,max:3})
 assert.deepEqual(optionForLine('주문 피해 20% 증폭',{skill:spell}),{key:'more',value:20})
 assert.equal(optionForLine('물리 피해 10% 증가',{skill,weapon:true}).key,'localPhys')
 assert.equal(optionForLine('물리 피해 10% 증가',{skill}).key,'physInc')
 for(const line of ['40% less Attack Damage','주문 피해 20% 증가','공격 속도 10% 증가 · 출혈','10% increased Damage while Moving','10% increased Damage\nOther line','정확도 +20'])assert.equal(optionForLine(line,{skill}),null,line)
 const report=itemEfficiency(en+'\n40% less Attack Damage\n25% increased Spell Damage',context)
 assert.deepEqual(report.excluded,['주문 피해'])
 const penalty=report.rows.at(-1)
 assert.equal(penalty.option.key,'less')
 check(penalty.pct,-40)
 check(penalty.delta,-42*1.2*1.1*.4)
})
test('unknown inputs withhold estimates and a copied accessory is never added twice',()=>{
 assert.equal(itemEfficiency(en+'\nUnidentified',context),null)
 assert.equal(itemEfficiency(en+'\n'+bow,context),null)
 const bad=itemEfficiency(en.replace('Critical Hit Chance: 0%',''),context)
 assert.equal(bad.rows.find(r=>r.option.key==='localPhys').delta,null)
 const ring='Item Class: Rings\nRarity: Rare\nRing\n--------\n10% increased Attack Damage'
 const r=itemEfficiency(ring,{skill,getEfficiencyModel:(a=ring)=>getEfficiencyModel(a)})
 check(r.rows[0].pct,10)
 assert.equal(itemEfficiency(ring,{skill,getEfficiencyModel:()=>({error:'Missing input'})}).rows[0].delta,null)
})
test('quick assessment stores only numeric modifier summaries and does not attach them to blocked items',()=>{
 const opts={...context,data,profile}
 const result=assessItem(en+'\nPrivate Memo <secret>\n20% increased Attack Damage while Moving',opts)
 assert.equal(result.efficiency.rows.length,4)
 assert.doesNotMatch(JSON.stringify(result.efficiency),/Memo|secret|Damage|Faint Morning|Item Class/)
 assert.equal(assessItem(en+'\nUnidentified',opts).efficiency,undefined)
 assert.equal(assessItem(en.replace('Bows','Crossbows'),opts).efficiency,undefined)
})
