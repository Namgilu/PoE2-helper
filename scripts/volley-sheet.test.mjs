import test from 'node:test'
import assert from 'node:assert/strict'
import {volleyHypotheses,compareHits,compareRuns} from '../web/volley-sheet.js'

const conditions=[{id:'frenzy-used',more:100},{id:'frenzy-per',perCharge:true,more:60}]
const hypothesis=volleyHypotheses(conditions)
const sample={hit0:'80 120',hit1:'300  340',hit3:'550\n570'}
test('volley sheet uses the current reviewed charge effects once per hit',()=>{
 const rows=compareHits(sample,hypothesis)
 assert.deepEqual(rows.map(r=>r.mean),[100,320,560])
 assert.deepEqual(rows.map(r=>r.ratio),[1,3.2,5.6])
 assert.ok(rows.every(r=>r.count===2&&r.gap===0))
 const changed=volleyHypotheses([conditions[0],{...conditions[1],more:50}])
 assert.deepEqual(changed.ratios,[1,3,5])
 const higher=compareHits({...sample,hit1:'352'},hypothesis)[1]
 assert.ok(Math.abs(higher.gap-10)<1e-7)
})
test('unverified charge effects do not invalidate measured data or invent a gap',()=>{
 for(const partial of [[],conditions.slice(1),[conditions[0],{...conditions[1],more:NaN}]]){
  const h=volleyHypotheses(partial)
  assert.equal(h,null)
  const row=compareHits(sample,h)[2]
  assert.equal(row.ratio,5.6)
  assert.equal(row.gap,undefined)
 }
})
test('empty and malformed baselines withhold ratios without discarding other averages',()=>{
 for(const hit0 of ['','0','-4','100 NaN','1,234','3e3','0x10','   ']){
  const rows=compareHits({...sample,hit0},hypothesis)
  assert.equal(rows[0].invalid,!!hit0.trim())
  assert.equal(rows[2].mean,560)
  assert.ok(rows.every(r=>!Number.isFinite(r.ratio)&&!Number.isFinite(r.gap)))
 }
})
test('multiple fights use total time and report signed errors in the calculator convention',()=>{
 const runs=[{damage:'1000',time:'5'},{damage:'1500',time:'15'}]
 const result=compareRuns({estimate:'150',runs})
 assert.deepEqual(result.rows.map(r=>r.dps),[200,100])
 assert.equal(result.actual,125)
 assert.equal(result.difference,25)
 assert.equal(result.error,20)
 assert.equal(compareRuns({estimate:'100',runs}).error,-20)
 assert.equal(compareRuns({estimate:'0',runs}).error,-100)
})
test('ignore empty fights, identify excluded rows, withhold error on zero or invalid values',()=>{
 const runs=[{damage:'',time:''},{damage:'5',time:'0'},{damage:'0',time:'2.5'},{damage:'-1',time:'3'},{damage:'4',time:''}]
 const result=compareRuns({estimate:'0',runs})
 assert.equal(result.count,1)
 assert.equal(result.excluded,3)
 assert.equal(result.duration,2.5)
 assert.equal(result.actual,0)
 assert.equal(result.error,undefined)
 const bad=compareRuns({estimate:'1,000',runs:[{damage:'10',time:'.5'}]})
 assert.equal(bad.actual,20)
 assert.equal(bad.badEstimate,true)
 assert.equal(bad.error,undefined)
 assert.ok(!Number.isFinite(compareRuns({estimate:'',runs:[]}).actual))
})
