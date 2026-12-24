import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tagLabels,rawTagLabels,tagCategories,matchTags,weaponsForRole,recommendedRole,tagPassives,tagSupportIds} from '../web/finder-tags.js'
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
assert.deepEqual(tagCategories.flatMap(c=>c.keys).sort(),[...tags].sort())
assert.ok(tagCategories.every(c=>messages[c.label]))
assert.equal(new Set(tags.flatMap(k=>rows([k]).map(r=>r.skill.id))).size,rows([]).length)
for(const [k,label] of Object.entries(rawTagLabels)){
 const byTag=new Set(rows([k]).map(r=>r.skill))
 for(const s of data.skills)if(!s.unreviewed&&s.tags.includes(label))assert.ok(byTag.has(s),s.id+' '+k)
}
for(const [key,id] of [['bleed','Bloodhounds_Mark'],['shock','Electrocution_Trap'],['freeze','Frost_Darts']])
 assert.equal(find([key],id),undefined,id)
for(const [key,ids] of Object.entries({
 bleed:['Haemorrhage','Blood_Hunt'],poison:['Cobra_Lash'],
 ignite:['Explosive_Shot','Elemental_Sundering'],shock:['Shockchain_Arrow','Elemental_Sundering'],
 freeze:['Elemental_Sundering','Fragmentation_Rounds'],stun:['Boneshatter','Wing_Blast']
}))for(const id of ids){
 const result=find([key],id)
 assert.equal(result?.details[0].kind,'benefit',id)
 assert.equal(result.conditional,true)
}
assert.equal(find(['ignite'],'Incinerate').details[0].kind,'direct')
assert.equal(find(['shock'],'Charged_Slash').details[0].kind,'conditional')
assert.equal(find(['chain','frenzy'],'Spiral_Volley').details[0].kind,'conditional')
assert.equal(find(['buff'],'Emergency_Reload').conditional,false)
assert.equal(find(['electrocute'],'Electrocution_Trap').details[0].kind,'direct')
assert.equal(find(['pin'],'Bone_Cage').details[0].kind,'direct')
assert.ok(find(['ammo','pierce'],'High_Velocity_Rounds'))
assert.equal(find(['impale'],'Fragmentation_Rounds'),undefined)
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
const armour='armour-break'
for(const [key,ids] of [
 ['impale',['Bonestorm','Whirling_Blades','Cluster_Trap','Ethereal_Knives']],
 [armour,['Armour_Breaker','Resonating_Shield','Armour_Piercing_Rounds']]
])for(const id of ids)assert.equal(find([key],id).conditional,false,id)
for(const id of ['Blood_Hunt','Bone_Offering','Engage','Armour_Piercing_Rounds'])
 assert.equal(find(['impale'],id),undefined,id)
assert.equal(find([armour],'Arctic_Howl'),undefined)
assert.equal(rows([armour,'melee'],'Warrior')[0].skill.id,'Armour_Breaker')
assert.equal(find(['impale','spell'],'Bonestorm').conditional,false)
for(const [key,id,condition] of [
 ['impale','Blade_Vortex',/추출.*직접 꿰뚫을 수 없습니다/],
 ['impale','Electrocution_Trap',/전기 처형/],
 ['impale','Spiral_Volley',/보조.*추출할 수 없/],
 [armour,'Molten_Blast',/점화/],[armour,'Ferocious_Roar',/강화한 공격/],
 [armour,'Leap_Slam',/소모/],[armour,'Sunder',/완전히 파괴된/],
 [armour,'Gas_Arrow',/부식.*중독/],[armour,'Perfect_Strike',/약점 이용.*파괴할 수 없/]
]){
 const r=find([key],id)
 assert.ok(r.conditional,id)
 assert.match(r.evidence.join(' '),condition)
}
assert.deepEqual(tagSupportIds(data,spiral.skill,'impale'),['Impale'])
const both=find([armour,'impale'],'High_Velocity_Rounds')
assert.equal(both.conditional,true)
assert.equal(both.evidence.length,2)
for(const [key,id,block] of [['impale','Cluster_Trap','Cannot Impale'],[armour,'Armour_Breaker','Cannot Break Armour']]){
 const s=find([key],id).skill
 const blocked={...s,facts:[...s.facts,block]}
 assert.deepEqual(matchTags({skills:[blocked],supports:data.supports},{tags:[key]}),[])
}
const impaler=find(['impale'],'Bonestorm')
const impaleNodes=tagPassives(data,{...impaler,tags:impaler.matched})
assert.ok(impaleNodes.some(n=>n.evidence.includes('Impales inflicted with Spells')))
assert.ok(!impaleNodes.some(n=>n.evidence.includes('Necrotic Poison')))
const extractor=find(['impale'],'Blade_Vortex')
const extractNodes=tagPassives(data,{...extractor,tags:extractor.matched})
assert.ok(extractNodes.length&&extractNodes.every(n=>/extract an additional Impale/i.test(n.evidence)))
const breaker=find([armour],'Armour_Breaker','Warrior')
const armourNodes=tagPassives(data,{...breaker,tags:breaker.matched,branch:'Warrior2'})
assert.ok(armourNodes.some(n=>n.asc&&n.node.en==="Anvil's Weight"))
assert.ok(armourNodes.every(n=>!/Armour Break taken/.test(n.evidence)))
const spender=find([armour],'Perfect_Strike','Warrior')
assert.ok(!tagPassives(data,{...spender,tags:[armour],branch:'Warrior2'}).some(n=>n.node.en==="Anvil's Weight"))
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
