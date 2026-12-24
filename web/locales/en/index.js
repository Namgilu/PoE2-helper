import {roles} from '../../guide.js'
import {nodeName,nodeStats} from '../../tree.js'
import {ascTitle} from '../../ascendancy.js'
import * as ai from './ai.js'
import * as core from './core.js'
import * as skills from './skills.js'
import * as gear from './gear.js'
import * as dps from './dps.js'
import * as tree from './tree.js'
import * as uniques from './uniques.js'
import * as uniqueSkills from './unique-skills.js'
import * as finder from './finder.js'
import * as finderAffixes from './finder-affixes.js'
import * as finderTags from './finder-tags.js'
import * as tagAudit from './tag-audit.js'
import * as finderLock from './finder-lock.js'
import * as efficiency from './efficiency.js'
import * as engine from './efficiency-engine.js'
import * as itemEfficiency from './efficiency-item.js'
import * as slotEfficiency from './efficiency-slots.js'
import equipment from './items.js'

const hangul=/[가-힣]/
const modules=[core,ai,skills,gear,dps,tree,uniques,uniqueSkills,efficiency,engine,itemEfficiency,slotEfficiency,finder,finderTags,finderLock,finderAffixes,tagAudit]
const substitutions=modules.flatMap(part=>part.patterns||[])
const labels=new Map(modules.flatMap(part=>Object.entries(part.messages)).reverse())
const escapeRegexp=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')

export function createPack(data){
 const entries=new Map()
 const terms=new Map(),sentences=new Map(Object.entries(equipment))
 function add(map,source,value){
  if(source&&value&&source!==value&&hangul.test(source))map.set(source,value)
 }
 function passive(n){
  if(!n?.en)return
  if(n.kind!=='start')add(terms,nodeName(n),n.en)
  const stats=nodeStats(n)
  // Multi-line passive descriptions can list effects in a different order.
  // Keep the exact equipment translation when the same text occurs in both.
  if(stats.length===n.stats.length)stats.forEach((s,i)=>{
   if(!Object.hasOwn(equipment,s))add(sentences,s,n.stats[i])
  })
  for(const o of n.choices||[])passive(o)
 }
 for(const n of Object.values(data.nodes))passive(n)
 for(const role of Object.values(data.roles))for(const n of Object.values(role.changes||{}))passive(n)
 for(const cls of Object.values(data.ascendancies)){
  add(terms,ascTitle(cls),cls.en)
  for(const n of Object.values(cls.nodes))passive(n)
 }
 for(const x of [...data.items,...data.supports,...data.spirits,...data.skills]){
  entries.set(x.id,x)
  add(terms,x.name,x.en)
  add(sentences,x.desc,x.descEn)
  if(x.desc&&!x.descEn)sentences.set(x.desc,'Korean source (English description unavailable) · '+x.desc)
  if(x.descEn){
   const ko=x.desc.split(/(?<=\.)\s+/),en=x.descEn.split(/(?<=\.)\s+/)
   if(ko.length===en.length)ko.forEach((line,i)=>add(sentences,line,en[i]))
  }
 }
 for(const [en,ko] of Object.entries(roles))add(terms,ko,en)
 for(const [ko,en] of Object.entries(core.terms))add(terms,ko,en)
 const names=new RegExp('(?<![가-힣])(?:'+[...terms.keys()].sort((a,b)=>b.length-a.length).map(escapeRegexp).join('|')+')(?![가-힣])','gu')
 const exact=s=>labels.get(s)??sentences.get(s)??terms.get(s)
 const memo=new Map()
 function resolve(s){
  const known=exact(s)
  if(known)return known
  if(s.includes('. ')){
   const parts=s.split(/(?<=\.)\s+/).map(exact)
   if(parts.every(Boolean))return parts.join(' ')
  }
  let value=s.split(/( · |\n)/).map(p=>sentences.get(p)??p).join('')
  for(const [rule,replacement] of substitutions){
   value=value.replace(rule,replacement)
   if(!hangul.test(value))return value
  }
  if(exact(value))return exact(value)
  // Preserve separators used by cards containing multiple modifiers or tags.
  value=value.split(/(\s+·\s+|\s+\/\s+|\n|, )/).map(p=>exact(p)??p).join('')
  return value.replace(names,word=>terms.get(word))
 }
 function translate(raw,id){
  if(typeof raw!=='string'||!hangul.test(raw))return raw
  const key=raw.trim()
  const x=entries.get(id)
  if(x&&key===x.name)return raw.replace(key,()=>x.en)
  if(x?.descEn&&key===x.desc)return raw.replace(key,()=>x.descEn)
  if(!memo.has(key)){
   if(memo.size>=12000)memo.clear()
   memo.set(key,resolve(key))
  }
  return raw.replace(key,()=>memo.get(key))
 }
 return {translate,examples:core.examples}
}
