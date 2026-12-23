// Read-only projection of a proposed character. All stat lines, gems and nodes
// come from the active catalogue. Ordering is a relevance hint, never a DPS gain.
import {branches,ascTitle} from './ascendancy.js'
import {analyzeSkill} from './skill-rules.js'
import {gearPlan} from './gear-plan.js'
import {planGems} from './gem-planner.js'
import {tagLabels,tagPassives,matchTags} from './finder-tags.js'
import {lockedSlot,conflictsWithLock} from './finder-lock.js'
import {uniqueSkillLinks} from './unique-skills.js'

// Apply these patterns only to recognised, positive skill links or gearPlan
// candidates. Matching arbitrary text would confuse self-bleed with infliction.
const patterns={
 bleed:/출혈/,poison:/중독/,ignite:/점화|인화성/,shock:/감전/,freeze:/동결/,stun:/기절 축적/,
 frenzy:/격분 충전/,power:/권능 충전/,endurance:/인내 충전/,crit:/치명타/,
 attack:/공격/,spell:/주문|시전 속도/,melee:/근접/,projectile:/투사체|화살/,area:/효과 범위/,
 slam:/강타|여진/,minion:/소환수|동료/,totem:/토템/,trap:/덫/,grenade:/유탄/,
 physical:/물리 피해|물리 (?:스킬|주문)/,fire:/화염 피해|화염 (?:스킬|주문)/,
 cold:/냉기 피해|냉기 (?:스킬|주문)/,lightning:/번개 피해|번개 (?:스킬|주문)/,
 chaos:/카오스 피해|카오스 (?:스킬|주문)/,dot:/지속 피해/
}
const specific=new Set(['bleed','ignite','poison','shock','freeze','frenzy','power','endurance','stun','crit','dot'])
const keys=Object.keys(patterns)
const matches=(line,terms)=>terms.filter(k=>patterns[k]?.test(line))
const distinct=values=>[...new Set(values)]
const irrelevant=/플레이어에게 적용되는|명중당하면|받는 피해|저항|기절 한계치|피해 감소|감폭|불가|없음/
const opposed={
 bleed:/cannot inflict Bleeding/i,poison:/cannot (?:inflict )?Poison/i,
 ignite:/cannot (?:Ignite|inflict Elemental Ailments)/i,shock:/cannot (?:Shock|inflict Elemental Ailments)/i,
 freeze:/cannot (?:cause Freeze|inflict Elemental Ailments)/i,crit:/cannot deal Critical Hits/i,
 projectile:/deal no Projectile damage/i,melee:/deal no Melee damage/i,
 frenzy:/cannot consume Charges/i,power:/cannot consume Charges/i,endurance:/cannot consume Charges/i
}

function supportsFor(ctx,terms,score){
 const {data,skill}=ctx
 const catalog=new Map(data.supports.map(g=>[g.id,g]))
 if(!ctx.lockedUnique&&!ctx.tags.length){
  const plan=planGems(data,skill,{...ctx,supportIds:undefined,analysis:undefined})
  return plan.supports.filter(s=>s.selected).map(s=>catalog.get(s.id))
 }
 const allowed=(skill.supports||[]).filter(id=>{
  const facts=(catalog.get(id)?.facts||[]).filter(f=>f.startsWith('Supported Skills')).join(' ')
  return !terms.some(k=>opposed[k]?.test(facts))
 })
 // Rank within a conflict-free automatic set. This preserves the planner's
 // family, tier, resource and eligibility checks even for a one-socket build.
 const count=Math.max(0,Math.min(5,Math.floor(ctx.slots??3)))
 if(!count)return []
 const plan=planGems(data,{...skill,supports:allowed},{...ctx,slots:5,supportIds:undefined,analysis:undefined})
 const ranked=plan.supports.filter(s=>s.selected).map(s=>{
  const matched=matches(s.desc,terms)
  if(s.family==='Perpetual_Charge'||s.family==='Charge_Profusion')
   matched.push(...terms.filter(k=>['frenzy','power','endurance'].includes(k)))
  return {gem:catalog.get(s.id),priority:score(distinct(matched))}
 })
 return ranked.sort((a,b)=>b.priority-a.priority).slice(0,count).map(r=>r.gem)
}

function goals(ctx,analysis,terms,score){
 const {data,role,branch}=ctx
 const hits=terms.length?tagPassives(data,{...ctx,tags:terms}):[]
 const ordered=hits.slice().sort((a,b)=>score(b.matched)-score(a.matched))
 const result=[]
 for(const asc of [false,true]){
  const seen=new Set()
  const base=(asc?analysis.ascendancies:analysis.passives).map(row=>{
   const id=String(row.id),change=data.roles[role].changes[id]
   const node=asc?data.ascendancies[branch]?.nodes[id]:change?
    {...data.nodes[id],name:null,ko:null,slug:null,...change}:data.nodes[id]
   return {...row,id,node,asc,matched:[]}
  })
  // A broad property such as attack speed on a bow should not displace
  // every skill-specific objective (e.g. Frenzy charges on Spiral Volley).
  const tagged=ordered.filter(row=>!!row.asc===asc)
  const limit=terms.some(k=>specific.has(k))?tagged.length:asc?1:2
  const pool=[...tagged.slice(0,limit),...base,...tagged.slice(limit)]
  // Prefer coverage of the combination over four copies of one modifier.
  const covered=new Set()
  for(let i=0;i<(asc?2:4);i++){
   const valid=pool.filter(row=>row.node&&!seen.has(String(row.id)))
   const pick=valid.find(row=>row.matched.some(k=>!covered.has(k)))||valid[0]
   if(!pick)break
   seen.add(String(pick.id))
   for(const k of pick.matched)covered.add(k)
   result.push({...pick,id:String(pick.id),asc})
  }
 }
 return result
}

const extraFamilies={
 stun:'StunDamageIncrease',ignite:'IgniteChanceIncrease',shock:'ShockChanceIncrease',
 freeze:'FreezeDamageIncrease',slam:'AftershockChance',grenade:'GrenadeCooldownUse',
 frenzy:'AdditionalChargeChance',power:'AdditionalChargeChance',endurance:'AdditionalChargeChance',
 crit:'CriticalStrikeChanceIncrease',projectile:'ProjectileSpeed'
}

function gearOptions(ctx,open,terms,score){
 const {skill,weapon}=ctx
 const rows=[],families=new Set(terms.map(k=>extraFamilies[k]))
 if(terms.some(k=>['bleed','poison','ignite'].includes(k)))families.add('AilmentEffect')
 if(terms.includes('crit')&&skill.tags.includes('주문'))families.add('SpellCriticalStrikeChanceIncrease')
 if(terms.includes('projectile')&&weapon==='활'&&skill.tags.includes('공격'))families.add('AdditionalArrows')
 for(const slot of open){
  const group=slot.group
  const best=new Map()
  for(const m of [...slot.required,...slot.optional,...slot.rows]){
   if(!m.score&&!families.has(m.family))continue
   if(m.family==='CriticalStrikeChanceIncrease'&&!skill.tags.includes('공격'))continue
   if(m.family==='AftershockChance'&&skill.tags.some(t=>['소환수','토템'].includes(t)))continue
   const matched=irrelevant.test(m.text)?[]:matches(m.text,terms)
   if(m.family==='AilmentEffect')matched.push(...terms.filter(k=>['bleed','poison','ignite'].includes(k)))
   if(!matched.length&&!m.score)continue
   const physical=terms.includes('bleed')&&['LocalPhysicalDamagePercent','PhysicalDamage'].includes(m.family)
   const priority=score(matched)+(m.score||85)+(physical?60:0)
   const prev=best.get(m.family)
   if(!prev||m.level>prev.level||m.level===prev.level&&priority>prev.priority)
    best.set(m.family,{...m,group,matched,priority})
  }
  rows.push(...best.values())
 }
 const seen=new Set()
 return rows.sort((a,b)=>b.priority-a.priority).filter(row=>{
  if(seen.has(row.text))return false
  seen.add(row.text)
  return true
 }).slice(0,10)
}

function uniqueOptions(ctx,open,terms,score,lockedItem){
 const {data,level,skill,weapon,lockedUnique}=ctx
 const groups=new Set(open.map(s=>s.group))
 const defaults=new Map(open.flatMap(slot=>slot.uniques.map(row=>[row.item.id,row])))
 const rows=[]
 for(const item of data.items){
  if(!item.type||item.id===lockedUnique||!groups.has(item.group)||item.partial||item.unreviewed)continue
  if(conflictsWithLock(lockedItem,item))continue
  const base=defaults.get(item.id)
  if(!base&&!item.stats.some(line=>matches(line,terms).length))continue
  const lv=Number(item.req?.match(/레벨 (\d+)/)?.[1]||0)
  if(lv>level||!lockedSlot(item,skill,weapon))continue
  const links=uniqueSkillLinks({skills:[skill]},item)
  let best=null
  for(const link of links){
   const {line,downside,kind,skills}=link
   if(downside)continue
   const fallback=base?.line===line
   if(!skills.length&&!(fallback&&kind==='general'))continue
   const matched=skills.length&&!irrelevant.test(line)?matches(line,terms):[]
   if(!matched.length&&!fallback)continue
   const priority=score(matched)+(fallback?base.score:80)+(kind==='direct'?10:0)
   if(!best||priority>best.priority)best={item,line,group:item.group,matched,kind,priority,lv}
  }
  if(best)rows.push(best)
 }
 return rows.sort((a,b)=>b.priority-a.priority||a.lv-b.lv).slice(0,10)
}

export function previewBuild(data,options){
 const {skill,role,lockedUnique='',level=90,focus='balanced',weapon=skill?.groups[0]}=options
 const choices=branches(data,role).map(([id,a])=>({id,name:ascTitle(a)}))
 const tags=distinct((options.tags||[]).filter(k=>Object.hasOwn(tagLabels,k)))
 const empty={branches:choices,tags,derived:[],lockedItem:null,lockLines:[],supports:[],passives:[],affixes:[],uniques:[]}
 if(!skill||skill.unreviewed||!Object.hasOwn(data.roles,role))return empty
 const branch=choices.some(a=>a.id===options.branch)?options.branch:''
 const ctx={...options,data,skill,role,branch,weapon,level,focus,lockedUnique,tags}
 const analysis=analyzeSkill(data,skill,role,branch,{weapon,focus})
 const slots=gearPlan(ctx)
 const lockedItem=slots.find(s=>s.lockedItem)?.lockedItem||null
 const lockLines=lockedItem?uniqueSkillLinks({skills:[skill]},lockedItem).filter(l=>l.skills.length):[]
 const derived=distinct(lockLines.filter(l=>!l.downside).flatMap(l=>matches(l.line,keys)))
  .filter(k=>!tags.includes(k)&&matchTags({skills:[skill]},{tags:[k],role,level}).length)
 const targets=[...tags,...derived]
 const mechanics=analysis.mechanics.flatMap(text=>matches(text,keys).filter(k=>specific.has(k)))
 const terms=distinct([...targets,...mechanics])
 const score=matched=>matched.reduce((sum,k)=>sum+(tags.includes(k)?400:derived.includes(k)?200:100)*(specific.has(k)?2:1),0)
 const open=slots.filter(slot=>!slot.lockedItem)
 return {...empty,derived,lockedItem,lockLines,
  supports:supportsFor(ctx,terms,score),passives:goals(ctx,analysis,targets,score),
  affixes:gearOptions(ctx,open,terms,score),uniques:uniqueOptions(ctx,open,terms,score,lockedItem)}
}
