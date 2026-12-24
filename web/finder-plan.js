// These filters belong to the character, like the primary skill. They apply
// in both combat scenarios and never act as numeric DPS inputs.
import {tagLabels,matchTags,recommendedRole} from './finder-tags.js'
import {lockedSlot,lockCandidates} from './finder-lock.js'
import {previewBuild} from './finder-preview.js'
import {roles} from './guide.js'

export const hasFilters=p=>!!(p.lockedUnique||p.finderTags?.length)
export const getLock=(data,id)=>id&&data.items.find(x=>x.type&&x.id===id)||null
const blocksTags=(item,tags)=>item?.stats.includes('원소 상태 이상 유발 불가')&&tags.some(k=>['ignite','shock','freeze','chill','electrocute'].includes(k))||
 item?.stats.includes('물리 피해 없음')&&tags.some(k=>['physical','bleed'].includes(k))
export function weaponsFor(data,profile,skill){
 const item=getLock(data,profile.lockedUnique)
 return !item?skill.groups:skill.groups.filter(group=>lockedSlot(item,skill,group))
}

export function finderRows(data,{tags=[],role='',level,lockedUnique=''}) {
 if(!lockedUnique)return matchTags(data,{tags,role,level})
 const item=getLock(data,lockedUnique)
 if(!item||item.unreviewed)return []
 if(blocksTags(item,tags))return []
 const candidates=lockCandidates(data,item)
 const gearBySkill=new Map(candidates.map(r=>[r.skill.id,r.lines]))
 const matches=matchTags({skills:candidates.map(r=>r.skill),supports:data.supports},{tags,role,level,gearBySkill})
 const allowed=new Map(matches.map(m=>[m.skill.id,m]))
 return candidates.flatMap(row=>{
  const hit=allowed.get(row.skill.id)
  if(!hit||!lockedSlot(item,row.skill,row.weapon))return []
  return [{...hit,...row,role:role||recommendedRole(row.skill,row.weapon)||hit.role,
   conditional:!!(row.conditional||hit.conditional),score:row.score+hit.score}]
 }).sort((a,b)=>Number(!!a.generic)-Number(!!b.generic)||b.score-a.score)
}

// Revalidate stored IDs against each catalog. Never silently substitute a
// different unique for a removed/changed one or accept a stale tag match.
export function reconcileFinder(data,profile,skill){
 const raw=profile.finderTags||[]
 const tags=[...new Set(raw.filter(k=>Object.hasOwn(tagLabels,k)))]
 const lock=getLock(data,profile.lockedUnique)
 const groups=weaponsFor(data,profile,skill)
 const lost=!!profile.lockedUnique&&(!lock||lock.unreviewed||skill.unreviewed||!groups.length)
 let changed=lost
 if(lost)profile.lockedUnique=''
 else if(lock)for(const b of [profile.build,profile.otherBuild]){
  if(b&&!groups.includes(b.weapon)){b.weapon=groups[0];changed=true}
 }
 const matches=tags.length&&finderRows(data,{role:profile.role,level:profile.level,tags,lockedUnique:profile.lockedUnique}).some(r=>r.skill.id===skill.id)
 profile.finderTags=matches?tags:[]
 return changed||profile.finderTags.length!==raw.length
}

export function finderAnalysis(data,profile,skill,branch,weapon,analysis){
 if(!hasFilters(profile))return analysis
 const b=profile.build
 const preview=previewBuild(data,{skill,role:profile.role,branch,weapon,level:profile.level,
  focus:b.focus,gemLevel:b.gemLevel,slots:b.slots,spirit:b.spirit,reserved:b.reserved,extraReservation:b.extraReservation,
  minionCount:b.minionCount,tags:profile.finderTags||[],lockedUnique:profile.lockedUnique||''})
 const preferred=(asc,fallback,count)=>{
  const rows=preview.passives.filter(p=>!!p.asc===asc&&p.matched?.length)
   .map(p=>({id:String(p.id),reason:profile.finderTags?.some(k=>p.matched.includes(k))?
    '선택한 태그와 관련된 패시브입니다.':'고정 아이템과 스킬의 공통 효과를 고려한 후보입니다.'}))
  const ids=new Set(rows.map(p=>p.id))
  return [...rows,...fallback.filter(p=>!ids.has(String(p.id)))].slice(0,count)
 }
 return {...analysis,finder:preview,passives:preferred(false,analysis.passives,4),ascendancies:preferred(true,analysis.ascendancies,2)}
}

export function validChoice(data,choice){
 const {skill,role,branch,weapon,tags,level,lockedUnique}=choice
 if(!skill||!Object.hasOwn(roles,role)||!Object.hasOwn(data.roles,role)||
    branch&&data.ascendancies[branch]?.role!==role||!skill.groups.includes(weapon))return false
 if(tags.some(k=>!Object.hasOwn(tagLabels,k)))return false
 return finderRows(data,{tags,level,role,lockedUnique}).some(r=>r.skill.id===skill.id&&r.skill.groups.includes(weapon)&&(!lockedUnique||r.weapon===weapon))
}
