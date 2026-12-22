import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {roles,graphFor,targets,steps,equipment,parseItem,physicalDPS,starterIds} from '../web/guide.js'
const raw=readFileSync(new URL('../web/data/catalog.json',import.meta.url))
const data=JSON.parse(raw)
const meta=JSON.parse(readFileSync(new URL('snapshot.json',import.meta.url)))
test('catalog integrity and references',()=>{
 assert.equal(createHash('sha256').update(raw).digest('hex'),meta.catalog)
 const ids=new Set()
 for(const x of [...data.skills,...data.supports,...data.items]){
  assert.match(x.id,/^[A-Za-z0-9_%.:-]+$/)
  assert.ok(!ids.has(x.id),x.id)
  assert.ok(x.name&&x.en)
  ids.add(x.id)
 }
 for(const id of starterIds)assert.ok(data.skills.some(x=>x.id===id))
 for(const s of data.skills){
  assert.ok(s.desc&&s.tags.length&&s.groups.length)
  for(const id of s.supports)assert.ok(data.supports.some(x=>x.id===id))
  for(const [label,body,linked] of steps(s)){
   assert.ok(label&&body)
   if(linked)assert.ok(data.skills.some(x=>x.id===linked))
  }
  const gear=equipment(s,data.items)
  assert.ok(gear.base?.group===gear.kind,s.name)
  if(gear.caution)assert.ok(gear.unique?.type,s.name)
 }
 const arrow=data.skills.find(s=>s.id==='Lightning_Arrow')
 assert.equal(arrow.costs['마나 소모'][19],40)
 assert.ok(arrow.supports.includes('Lightning_Attunement'))
 assert.ok(data.items.find(i=>i.id==='Quill_Rain').stats.includes('공격 피해 40% 감폭'))
})
test('recommendations use connected paths for every skill, class, and concern',()=>{
 for(const role of Object.keys(roles)){
  const g=graphFor(data,role)
  assert.equal(Object.keys(g.dist).length,Object.keys(g.nodes).length-5)
  for(const s of data.skills){
   for(const mode of ['damage','survival','mana']){
    const picks=targets(s,g,mode)
    assert.equal(new Set(picks.map(x=>x.id)).size,3)
    for(const {id,reason} of picks){
     assert.ok(g.nodes[id].ko&&reason)
     if(mode==='survival')assert.equal(reason,'방어')
     if(mode==='mana')assert.equal(reason,'마나')
     const path=g.path(id)
     assert.equal(path[0],g.start)
     assert.equal(path.at(-1),id)
     for(let i=1;i<path.length;i++){
      assert.ok(g.edges[path[i-1]].has(path[i]))
      assert.ok(!['start','key'].includes(g.nodes[path[i]].kind))
     }
    }
   }
  }
 }
 assert.equal(graphFor(data,'Ranger').dist['50795'],9)
 assert.notDeepEqual(graphFor(data,'Witch').nodes['4739'].stats,graphFor(data,'Sorceress').nodes['4739'].stats)
})
test('explicit Korean and English modifiers, unknowns and physical DPS',()=>{
 assert.deepEqual(parseItem('생명력 최대치 +42\r\n냉기 저항 +12%\n모든 원소 저항 +8%\n이동 속도 10% 증가').values,{0:42,2:8,3:20,4:8,6:10})
 assert.deepEqual(parseItem('+18 to maximum Life\n+14% to all Elemental Resistances\n-4% to Cold Resistance\n10% reduced Attack Speed').values,{0:18,2:14,3:10,4:14,7:-10})
 assert.deepEqual(parseItem('생명력 최대치 +(20—30)\n화염 저항 +12% (조건)\n소환수 공격 속도 11% 증가\n아이템 레벨: 20').values,{})
 assert.equal(physicalDPS('물리 피해: 16-32\n초당 공격 횟수: 1.20\n공격 속도 5% 증가'),28.8)
 assert.equal(physicalDPS('Physical Damage: 15-35 (augmented)\r\nAttacks per Second: 1.2'),30)
 assert.equal(physicalDPS('공격 속도 6% 증가'),null)
})

