import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lockCandidates,lockedSlot} from '../web/finder-lock.js'
import {gearPlan,gearSlots} from '../web/gear-plan.js'
import {mountGear} from '../web/gear-ui.js'
import {uniqueSkillLinks} from '../web/unique-skills.js'
import {assessItem} from '../web/quick-assess.js'
import {slotReport} from '../web/efficiency-slots.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const item=id=>data.items.find(i=>i.id===id)
const skill=id=>data.skills.find(s=>s.id===id)
const ctx=(lockedUnique,id='Spiral_Volley')=>({data,skill:skill(id),lockedUnique,level:90,role:'Ranger'})

test('the unique finder retains actual links, but gives no credit to penalties',()=>{
 const bow=item('Quill_Rain'),rows=lockCandidates(data,bow)
 for(const id of ['Spiral_Volley','Lightning_Arrow']){
  const c=rows.find(c=>c.skill.id===id)
  assert.equal(c.weapon,'활')
  assert.ok(c.lines.some(l=>l.downside&&l.line.includes('감폭')))
  assert.deepEqual(c.lines,uniqueSkillLinks(data,bow).filter(l=>l.skills.includes(c.skill)).map(({skills,...link})=>link))
  const withoutPenalty=lockCandidates(data,{...bow,stats:bow.stats.slice(0,-1)})
  assert.equal(c.score,withoutPenalty.find(r=>r.skill.id===id).score)
 }
 assert.ok(!rows.some(r=>r.skill.id==='Spark'))
 assert.ok(!lockCandidates(data,{...bow,stats:bow.stats.slice(-1)}).some(r=>r.skill.id==='Lightning_Arrow'))
 assert.ok(lockCandidates(data,item('Widowhail')).every(r=>r.conditional))
 assert.deepEqual(lockCandidates(data,{...bow,unreviewed:true}),[])
 assert.deepEqual(lockCandidates(data,{...bow,type:''}),[])
 assert.ok(lockCandidates(data,{...bow,partial:true}).every(r=>r.conditional))
 assert.ok(lockCandidates(data,{...bow,stats:['unknown']}).every(r=>r.generic&&r.score===0&&!r.lines.length))
})

test('weapon family and skill restrictions block incompatible pairings',()=>{
 assert.equal(lockedSlot(item('Quill_Rain'),skill('Barrage'),'창'),'')
 assert.equal(lockedSlot(item('Asphyxias_Wrath'),skill('Spiral_Volley')),'off')
 assert.equal(lockedSlot(item('Asphyxias_Wrath'),skill('Spark')),'')
 assert.equal(lockedSlot(item('Dionadair'),skill('Spiral_Volley')),'')
 assert.equal(lockedSlot(item('Dunkelhalt'),skill('Shield_Charge')),'')
 assert.equal(lockedSlot(item('Hoghunt'),skill('Shield_Charge')),'')
 assert.equal(lockedSlot(item('Winters_Bite'),skill('Fire_Trap')),'')
 assert.equal(lockedSlot(item('Redemption'),skill('Armour_Piercing_Rounds')),'')
 assert.equal(lockedSlot(item('Redemption'),skill('Explosive_Grenade')),'main')
 assert.equal(lockedSlot(item('Tyrannys_Grip'),skill('Lightning_Spear')),'')
 assert.equal(lockedSlot(item('The_Empty_Roar'),skill('Infernal_Cry')),'')
 assert.equal(lockedSlot(item('Screamcatcher'),skill('Spark')),'')
 assert.equal(lockedSlot(item('Splinter_of_Lorrata'),skill('Lightning_Spear')),'')
})

test('hand selection overrides are temporary, stale locks do nothing, locked slots have no alternatives',()=>{
 const settings=Object.freeze({main:'양손 철퇴',off:'버클러'})
 const c=ctx('Dionadair','Boneshatter')
 const [main,off]=gearPlan(c,settings)
 assert.equal(main.group,'한손 철퇴')
 assert.deepEqual(main.choices,['한손 철퇴'])
 assert.equal(off.group,'거대 방패')
 assert.equal(off.lockedItem,item('Dionadair'))
 for(const k of ['required','optional','rows','uniques'])assert.deepEqual(off[k],[])
 const unlocked=gearSlots({...c,lockedUnique:''},settings)
 assert.equal(unlocked[0].group,'양손 철퇴')
 assert.ok(!unlocked.some(s=>s.id==='off'))
 for(const lockedUnique of ['invalid','Quill_Rain'])assert.deepEqual(gearSlots({...c,lockedUnique},settings),unlocked)
 const wand=gearSlots(ctx('Deathrattle','Spark'),{main:'지팡이'})
 assert.equal(wand[0].group,'마법봉')
 assert.equal(wand[1].lockedItem,item('Deathrattle'))
})

test('cross-slot exclusions and duplicate suggestions respect a fixed item',()=>{
 assert.ok(!gearSlots(ctx('Thiefs_Torment')).some(s=>s.id==='반지2'))
 assert.ok(!gearSlots(ctx('The_Bringer_of_Rain')).some(s=>s.id==='갑옷'))
 const rings=gearPlan(ctx('Doedres_Damning')).filter(s=>s.group==='반지')
 assert.equal(rings.length,2)
 assert.equal(rings[0].lockedItem,item('Doedres_Damning'))
 assert.ok(!rings[1].uniques.some(u=>['Doedres_Damning','Thiefs_Torment'].includes(u.item.id)))
})

test('quick assessment and slot rankings protect fixed slots and keep a free ring available',()=>{
 const check=(lockedUnique,group='반지')=>{
  const c=ctx(lockedUnique)
  const profile={...c,build:{weapon:'활'}}
  const text='아이템 종류: '+group+'\n희귀도: 희귀\n연습용 장비\n--------\n생명력 최대치 +90'
  return assessItem(text,{data,skill:c.skill,profile})
 }
 assert.match(check('Thiefs_Torment').verdict,/고정/)
 assert.doesNotMatch(check('Doedres_Damning').verdict,/고정/)
 assert.match(check('Legionstride','장화').verdict,/고정/)
 const c=ctx('Quill_Rain')
 const report=slotReport({...c,profile:c,b:{weapon:'활'}},{})
 assert.equal(report.slot.lockedItem,item('Quill_Rain'))
 assert.deepEqual(report.ranked,[])
 assert.deepEqual(report.fallback,[])
})

test('gear opens on the fixed slot and shows the source, drawback, level and unlock action',()=>{
 for(const id of ['Quill_Rain','Thiefs_Torment']){
  let unlocked=false
  const elements={'.gear-status':{},'[data-gear-status]':{}}
  const host={querySelector:key=>elements[key]}
  mountGear(host,{...ctx(id),level:1,e:String,html:(rows,fn)=>rows.map(fn).join(''),
   options:()=>'',icon:()=>'',unlockUnique:()=>{unlocked=true}})
  assert.ok(host.innerHTML.includes('data-fixed-unique="'+id+'"'))
  assert.ok(host.innerHTML.includes('data-detail="'+id+'"'))
  assert.match(host.innerHTML,/요구 레벨/)
  assert.match(host.innerHTML,/class="gear-warn">(공격 피해 40% 감폭|다른 반지 사용 불가)/)
  assert.doesNotMatch(host.innerHTML,/data-gear-options/)
  host.onclick({target:{closest:()=>({dataset:{gaction:'unlock'}})}})
  assert.equal(unlocked,true)
 }
})

test('each bundled unique can be pinned without fabricating a skill bonus',()=>{
 for(const i of data.items.filter(v=>v.type&&!v.unreviewed)){
  const matches=lockCandidates(data,i)
  assert.ok(matches.length,i.id)
  const first=matches[0]
  const slots=gearSlots({...ctx(i.id),skill:first.skill,weapon:first.weapon})
  assert.deepEqual(slots.filter(s=>s.lockedItem).map(s=>s.lockedItem.id),[i.id])
  for(const m of matches){
   assert.ok(lockedSlot(i,m.skill,m.weapon),i.id)
   assert.equal(m.generic,!m.lines.some(l=>!l.downside))
   if(i.partial)assert.ok(m.conditional)
  }
 }
})
