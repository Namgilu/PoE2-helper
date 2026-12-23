import {uniqueBlocksSkill,uniqueSkillLinks} from './unique-skills.js'

const weapons={활:'활',석궁:'쇠뇌',검:'한손 검',철퇴:'양손 철퇴',창:'창',육척봉:'육척봉',원시:'부적','단검 및 덫':'단검'}
const armour=new Set(['장갑','장화','갑옷','투구','목걸이','허리띠','반지'])
export const shieldGroups=['거대 방패','타지','문양 방패','버클러']
const oneHanded=new Set(['창','한손 검','한손 철퇴','마법봉','단검','셉터'])

// The planner and the finder must agree on hand occupancy. Gem families alone
// do not distinguish traps from daggers or shield skills from mace attacks.
export function mainChoices(skill,family){
 const minion=skill.tags.includes('소환수')&&!skill.tags.includes('공격')
 const shield=family==='철퇴'&&/방패/.test(skill.desc)
 const main=skill.tags.includes('덫')?'덫':shield?'한손 철퇴':weapons[family]||(minion?'셉터':'마법봉')
 return main==='마법봉'?['마법봉','지팡이']:main==='한손 검'?['한손 검','양손 검']:main==='양손 철퇴'?['양손 철퇴','한손 철퇴']:[main]
}

export function lockLayout(item,skill,weapon=skill?.groups?.[0]){
 if(!item?.type||item.unreviewed||!Array.isArray(item.stats)||!skill?.groups?.includes(weapon)||skill.unreviewed)return null
 if(!Object.hasOwn(weapons,weapon)&&!['원소','비술'].includes(weapon))return null
 if(uniqueBlocksSkill(item,skill)||
    (item.stats.includes('투사체 공격 사용 불가')&&skill.tags.includes('투사체')&&skill.tags.includes('공격'))||
    (item.stats.includes('함성 사용 불가')&&skill.tags.includes('함성')))return null
 // Avoid pairing a no-elemental-damage item with a main skill that relies
 // on it, even when a generic spell or attack line would otherwise match.
 if(item.stats.includes('주는 원소 피해 없음')&&!skill.tags.includes('소환수')&&
    skill.tags.some(t=>['번개','냉기','화염','원소'].includes(t)))return null
 const group=item.group
 if(armour.has(group))return {slot:group==='반지'?'반지1':group}
 const choices=mainChoices(skill,weapon)
 if(choices.includes(group))return {slot:'main',main:group}
 if(group==='화살통'&&weapon==='활')return {slot:'off',main:'활',off:group}
 if(group==='집중구'&&choices.includes('마법봉'))return {slot:'off',main:'마법봉',off:group}
 if(shieldGroups.includes(group)){
  if(group==='버클러'&&weapon==='철퇴'&&/방패/.test(skill.desc))return null
  const main=choices.find(m=>oneHanded.has(m))
  if(main)return {slot:'off',main,off:group}
 }
 return null
}

export function lockedSlot(item,skill,weapon){
 return lockLayout(item,skill,weapon)?.slot||''
}

// Restrictions on another slot apply in both directions, including when
// evaluating a newly copied unique against the user's already pinned piece.
export function conflictsWithLock(fixed,candidate){
 if(!fixed||!candidate)return false
 const excludes=(a,b)=>b.group==='반지'&&a.stats.includes('다른 반지 사용 불가')||
  b.group==='갑옷'&&a.stats.includes('상체 방어구 사용 불가')
 return excludes(fixed,candidate)||excludes(candidate,fixed)
}

export function lockCandidates(data,item){
 if(!item?.type||item.unreviewed||!Array.isArray(item.stats))return []
 const bySkill=new Map()
 for(const {skills,...link} of uniqueSkillLinks(data,item)){
  if(!['direct','conditional'].includes(link.kind))continue
  for(const skill of skills){
   if(!bySkill.has(skill))bySkill.set(skill,[])
   bySkill.get(skill).push(link)
  }
 }
 const uncertain=item.partial||item.stats.some(line=>line.includes('(Hidden)'))
 const matches=[],fallback=[]
 for(const skill of data.skills){
  const weapon=skill.groups.find(group=>lockedSlot(item,skill,group))
  if(!weapon)continue
  const lines=bySkill.get(skill)||[]
  const benefits=lines.filter(l=>!l.downside)
  // A penalty alone is never evidence for a recommendation. When there are
  // no supported synergies, offer equipment-compatible starting points only.
  if(!benefits.length){
   if(!lines.length)fallback.push({skill,weapon,lines,score:0,generic:true,conditional:true})
   continue
  }
  const conditional=!!uncertain||benefits.some(l=>l.kind==='conditional')
  const score=benefits.reduce((sum,l)=>sum+(l.kind==='direct'&&!uncertain?4:2),0)
  matches.push({skill,weapon,lines,score,generic:false,conditional})
 }
 const damaging=s=>Number(!!(s.damage?.weapon?.length||s.damage?.base))
 return (matches.length?matches:fallback).sort((a,b)=>b.score-a.score||
  damaging(b.skill)-damaging(a.skill)||a.skill.tier-b.skill.tier||a.skill.id.localeCompare(b.skill.id))
}
