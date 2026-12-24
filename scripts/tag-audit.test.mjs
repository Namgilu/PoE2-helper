import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {auditFinderTags} from '../web/tag-audit.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))

test('every skill tag in the bundled catalogue is represented in the finder',()=>{
 const result=auditFinderTags(data)
 assert.deepEqual(result.missing,[])
 assert.equal(result.total,new Set(data.skills.flatMap(s=>s.tags)).size)
 assert.equal(result.covered,result.total)
})

test('a new gem and a changed gem count even before review, once per affected skill',()=>{
 const original={id:'example',tags:['공격','물리']}
 const changed={...original,unreviewed:true,tags:[...original.tags,'새 태그','새 태그']}
 const added={id:'new',unreviewed:true,tags:['새 태그','신규']}
 const result=auditFinderTags({skills:[changed,added]})
 assert.equal(result.total,4)
 assert.equal(result.covered,2)
 assert.deepEqual(result.missing,['새 태그','신규'])
 assert.deepEqual(result.gaps.get('새 태그'),[changed,added])
 assert.deepEqual(result.gaps.get('신규'),[added])
 assert.deepEqual(auditFinderTags({skills:[original]}).missing,[])
})

test('exact skill labels only, without inferring coverage from mechanics or unrelated gems',()=>{
 const result=auditFinderTags({
  skills:[{id:'one',tags:['집중 유지','집중유지','격노','__proto__']}],
  supports:[{tags:['보조 전용']}],spirits:[{tags:['정신력 전용']}]
 })
 assert.equal(result.covered,1)
 assert.deepEqual(result.missing,['__proto__','격노','집중유지'])
})
