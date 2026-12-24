import {rawTagLabels,tagCategories} from './finder-tags.js'

// Compare the original skill labels, including new or changed gems that are
// still awaiting review. A support, spirit gem or inferred mechanic does not
// establish that a raw skill tag is searchable.
export function auditFinderTags(data){
 const visible=new Set(tagCategories.flatMap(group=>group.keys))
 const registered=new Set(Object.entries(rawTagLabels).filter(([key])=>visible.has(key)).map(([,label])=>label))
 const seen=new Set(),gaps=new Map()
 for(const skill of data.skills){
  for(const label of new Set(skill.tags)){
   seen.add(label)
   if(registered.has(label))continue
   if(!gaps.has(label))gaps.set(label,[])
   gaps.get(label).push(skill)
  }
 }
 const missing=[...gaps.keys()].sort()
 return {total:seen.size,covered:seen.size-missing.length,missing,gaps}
}
