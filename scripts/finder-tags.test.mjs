import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tagLabels,matchTags,weaponsForRole,recommendedRole,tagPassives} from '../web/finder-tags.js'
import {messages} from '../web/locales/en/finder-tags.js'
import {graphFor} from '../web/guide.js'
import {ascGraph} from '../web/ascendancy.js'
import {allow} from '../web/optimizer.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const tags=Object.keys(tagLabels)
const rows=(tags,role='')=>matchTags(data,{tags,role,level:90})
const find=(tags,id,role='')=>rows(tags,role).find(r=>r.skill.id===id)
assert.equal(rows([]).length,data.skills.filter(s=>!s.unreviewed).length)
assert.deepEqual(rows(['bleed','missing']),[])
assert.deepEqual(rows(['attack','spell','minion','slam']),[])
assert.deepEqual(rows(['bleed','bleed']),rows(['bleed']))
assert.equal(find(['bleed'],'Rake').conditional,false)
assert.equal(find(['bleed'],'Blade_Plunge').conditional,true)
assert.match(find(['bleed'],'Blade_Plunge').evidence.join(' '),/핏빛 태세/)
assert.equal(find(['bleed'],'Lightning_Arrow'),undefined)
for(const [key,ids] of Object.entries({
 bleed:['Haemorrhage','Bloodhounds_Mark','Blood_Hunt'],poison:['Cobra_Lash'],
 ignite:['Explosive_Shot','Elemental_Sundering'],shock:['Shockchain_Arrow','Charged_Slash','Electrocution_Trap','Elemental_Sundering'],
 freeze:['Frost_Darts','Elemental_Sundering'],stun:['Boneshatter','Wing_Blast']
}))for(const id of ids)assert.equal(find([key],id),undefined,id)
const warrior=rows(['bleed','melee'],'Warrior')
assert.equal(warrior[0].weapon,'철퇴')
assert.ok(warrior.every(r=>r.role==='Warrior'))
assert.ok(warrior.some(r=>r.weapon==='창'&&!r.conditional))
const mace=find(['bleed','melee'],'Armour_Breaker','Warrior')
assert.ok(mace.conditional)
assert.match(mace.evidence.join(' '),/출혈 유발 확률/)
const changed={...mace.skill,facts:['Inflicts Bleeding','Cannot inflict Bleeding']}
assert.deepEqual(matchTags({skills:[changed]},{tags:['bleed']}),[])
assert.deepEqual(matchTags({skills:[{...mace.skill,unreviewed:true}]},{tags:[]}),[])
assert.equal(find(['slam'],'Shockwave_Totem','Druid').weapon,'원시')
const spiral=find(['projectile','frenzy'],'Spiral_Volley','Ranger')
assert.equal(spiral.weapon,'활')
assert.match(spiral.evidence.join(' '),/충전/)
for(const [candidate,branch,key] of [[mace,'Warrior1','bleed'],[spiral,'Ranger1','frenzy']]){
 const options={...candidate,tags:candidate.matched,branch}
 const hits=tagPassives(data,options)
 assert.ok(hits[0].matched.includes(key))
 assert.ok(hits.some(row=>!row.asc))
 if(key==='frenzy')assert.ok(hits.some(row=>row.asc))
 const g=graphFor(data,candidate.role),a=ascGraph(data.ascendancies[branch])
 for(const {node,id,asc,evidence,matched} of hits){
  assert.equal(node.kind,'notable')
  assert.ok(node.stats.includes(evidence))
  assert.ok(matched.every(k=>candidate.matched.includes(k)))
  assert.doesNotMatch(evidence,/immune|cannot|remove bleeding|reduced|against you/i)
  const graph=asc?a:g
  assert.ok(graph.dist[id]>0)
  assert.ok(graph.path(id).slice(1).every(k=>allow(graph.nodes[k])&&!graph.nodes[k].unreviewed))
 }
 assert.ok(!tagPassives(data,{...options,branch:'Witch1'}).some(row=>row.asc))
}
const sets=new Map()
for(const key of tags){
 const result=rows([key])
 assert.ok(result.length,key)
 assert.ok(messages[tagLabels[key]])
 sets.set(key,new Set(result.map(r=>r.skill)))
 for(const row of result){
  assert.ok(row.skill.groups.includes(row.weapon))
  assert.equal(recommendedRole(row.skill,row.weapon),row.role)
  assert.ok(weaponsForRole(row.role).includes(row.weapon))
  assert.ok(row.evidence.length&&row.evidence.every(text=>messages[text]),row.evidence.join(' '))
 }
}
let pairs=0
for(const [i,key] of tags.entries())for(const other of tags.slice(i+1)){
 const result=rows([key,other])
 assert.deepEqual(new Set(result.map(r=>r.skill)),new Set([...sets.get(key)].filter(s=>sets.get(other).has(s))))
 pairs++
}
let candidates=0
for(const role of Object.keys(data.roles))for(const tag of tags){
 const best=rows([tag],role)[0]
 for(const [branch,asc] of Object.entries(data.ascendancies)){
  if(asc.role!==role)continue
  for(const row of tagPassives(data,{...best,tags:[tag],branch})){
   assert.ok(row.node.stats.includes(row.evidence))
   assert.ok(!row.asc||asc.nodes[row.id])
   assert.deepEqual(row.matched,[tag])
   candidates++
  }
 }
}
console.log('Finder tags passed ·',data.skills.length,'skills,',tags.length,'tags,',pairs,'pairs,',candidates,'passive checks')
