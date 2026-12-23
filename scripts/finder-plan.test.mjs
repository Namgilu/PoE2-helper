import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {finderRows,validChoice,reconcileFinder,weaponsFor,finderAnalysis,getLock,hasFilters} from '../web/finder-plan.js'
import {analyzeSkill} from '../web/skill-rules.js'
import {graphFor} from '../web/guide.js'
import {ascGraph} from '../web/ascendancy.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const skill=id=>data.skills.find(g=>g.id===id)
const bow={role:'Ranger',level:90,lockedUnique:'Quill_Rain',tags:['projectile','frenzy']}
const profile=()=>({role:bow.role,level:bow.level,lockedUnique:bow.lockedUnique,finderTags:[...bow.tags],
 build:{weapon:'활',slots:2,focus:'balanced',gemLevel:20}})

test('a pinned item narrows the intersection of all selected tags',()=>{
 const rows=finderRows(data,bow)
 assert.ok(rows.some(r=>r.skill.id==='Spiral_Volley'))
 const singles=bow.tags.map(tag=>new Set(finderRows(data,{...bow,tags:[tag]}).map(r=>r.skill.id)))
 for(const row of rows){
  assert.equal(row.role,'Ranger')
  assert.equal(row.weapon,'활')
  assert.ok(row.lines.some(line=>!line.downside))
  assert.ok(singles.every(set=>set.has(row.skill.id)))
  assert.deepEqual(row.matched,bow.tags)
 }
 assert.ok(singles.some(set=>set.size>rows.length))
 assert.deepEqual(finderRows(data,{...bow,tags:['projectile','melee']}),[])
 assert.deepEqual(finderRows(data,{...bow,lockedUnique:'removed'}),[])
})

test('only compatible class, ascendancy, skill, weapon, tags and item combinations apply',()=>{
 const choice={...bow,skill:skill('Spiral_Volley'),weapon:'활',branch:'Ranger1'}
 assert.equal(validChoice(data,choice),true)
 for(const override of [{role:'removed'},{branch:'Warrior1'},{skill:skill('Earthquake')},{weapon:'석궁'},
  {tags:['projectile','melee']},{tags:['removed']},{lockedUnique:'The_Empty_Roar'},{lockedUnique:'removed'}])
  assert.equal(validChoice(data,{...choice,...override}),false,JSON.stringify(override))
 assert.equal(validChoice(data,{...choice,lockedUnique:'',branch:'',tags:[]}),true)
})

test('catalogue changes remove obsolete pins, keep valid tags, and do not silently substitute',()=>{
 const volley=skill('Spiral_Volley')
 const p=profile()
 assert.equal(reconcileFinder(data,p,volley),false)
 const removed={...data,items:data.items.filter(i=>i.id!==p.lockedUnique)}
 assert.equal(reconcileFinder(removed,p,volley),true)
 assert.equal(getLock(removed,bow.lockedUnique),null)
 assert.equal(p.lockedUnique,'')
 assert.deepEqual(p.finderTags,bow.tags)
 assert.equal(hasFilters(p),true)
 assert.equal(reconcileFinder(removed,p,volley),false)
 const stale=profile()
 stale.finderTags=['projectile','projectile','removed']
 assert.equal(reconcileFinder(data,stale,volley),true)
 assert.deepEqual(stale.finderTags,['projectile'])
 assert.equal(stale.lockedUnique,bow.lockedUnique)
 assert.equal(reconcileFinder(data,stale,skill('Earthquake')),true)
 assert.deepEqual(stale.finderTags,[])
 assert.equal(stale.lockedUnique,'')
 assert.equal(hasFilters(stale),false)
})

test('both map and boss scenarios use only weapon families available with the pin',()=>{
 const totem=skill('Shockwave_Totem')
 const p={role:'Warrior',level:90,lockedUnique:'Amor_Mandragora',finderTags:[],
  build:{weapon:'철퇴'},otherBuild:{weapon:'철퇴'}}
 assert.deepEqual(weaponsFor(data,p,totem),['원시'])
 assert.equal(reconcileFinder(data,p,totem),true)
 assert.equal(p.build.weapon,'원시')
 assert.equal(p.otherBuild.weapon,'원시')
 assert.deepEqual(weaponsFor(data,p,skill('Spiral_Volley')),[])
 assert.deepEqual(weaponsFor(data,{},totem),totem.groups)
})

test('explicit unique exclusions apply to searches and to previously stored filters',()=>{
 for(const [lockedUnique,tag] of [['Plaguefinger','shock'],['Skysliver','bleed']]){
  const rows=finderRows(data,{level:90,lockedUnique,tags:[]})
  assert.ok(rows.length)
  assert.deepEqual(finderRows(data,{level:90,lockedUnique,tags:[tag]}),[])
  const p={...profile(),lockedUnique,finderTags:[tag]}
  assert.equal(reconcileFinder(data,p,rows[0].skill),true)
  assert.equal(p.lockedUnique,lockedUnique)
  assert.deepEqual(p.finderTags,[])
 }
})

test('analysis promotes matched reachable goals and preserves the unfiltered baseline',()=>{
 const s=skill('Earthquake'),role='Warrior',weapon='철퇴',branch='Warrior1'
 const analysis=analyzeSkill(data,s,role,branch,{weapon})
 const before=structuredClone(analysis)
 const p={role,level:90,build:{weapon,gemLevel:20,slots:1}}
 assert.equal(finderAnalysis(data,p,s,branch,weapon,analysis),analysis)
 p.finderTags=['bleed','melee']
 p.lockedUnique='The_Empty_Roar'
 const out=finderAnalysis(data,p,s,branch,weapon,analysis)
 assert.equal(out.finder.lockedItem.id,p.lockedUnique)
 assert.ok(out.finder.supports.length<=1)
 assert.equal(out.passives.length,4)
 assert.ok(out.ascendancies.length<=2)
 assert.equal(new Set(out.passives.map(x=>x.id)).size,out.passives.length)
 const base=graphFor(data,role),asc=ascGraph(data.ascendancies[branch])
 assert.ok(out.passives.every(goal=>base.dist[goal.id]>0))
 assert.ok(out.ascendancies.every(goal=>asc.dist[goal.id]>0))
 for(const tag of p.finderTags)assert.ok(out.passives.some(goal=>
  out.finder.passives.some(r=>!r.asc&&r.id===goal.id&&r.matched.includes(tag))))
 assert.notDeepEqual(out.passives,analysis.passives)
 assert.deepEqual(analysis,before)
})
