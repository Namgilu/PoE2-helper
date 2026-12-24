// Read-only projection of a proposed character. All stat lines, gems and nodes
// come from the active catalogue. Ordering is a relevance hint, never a DPS gain.
import {branches,ascTitle} from './ascendancy.js'
import {analyzeSkill} from './skill-rules.js'
import {gearPlan} from './gear-plan.js'
import {planGems,incompatibleSupports} from './gem-planner.js'
import {tagLabels,tagPassives,tagSupportIds,matchTags} from './finder-tags.js'
import {lockedSlot,conflictsWithLock} from './finder-lock.js'
import {uniqueSkillLinks} from './unique-skills.js'

// Apply these patterns only to recognised, positive skill links or gearPlan
// candidates. Matching arbitrary text would confuse self-bleed with infliction.
const patterns={
 electrocute:/전기 처형/,chill:/냉각/,daze:/혼미/,blind:/실명/,pin:/고정(?:시|된| 유발| 축적)/,
 'necrotic-poison':/괴사성 중독/,exposure:/노출/,aftershock:/여진/,infusion:/주입/,rage:/격노/,
 'life-leech':/생명력(?:으로)? 흡수/,'mana-leech':/마나(?:로)? 흡수/,
 chain:/연쇄/,pierce:/대상을 관통|투사체가 .*관통|관통한 횟수/,fork:/갈라짐|갈래/,
 curse:/저주/,mark:/징표/,block:/막기 확률/,warcry:/함성/,ammo:/탄약|재장전/,
 trigger:/발동/,shapeshift:/형태 변환/,channel:/집중 유지/,strike:/근접 타격/,duration:/스킬 효과 지속시간/,
 bleed:/출혈/,poison:/중독/,ignite:/점화|인화성/,shock:/감전/,freeze:/동결/,stun:/기절 축적/,
 impale:/꿰뚫기|꿰뚫음|꿰뚫습니다/,
 'armour-break':/방어구(?:를|가|도)? (?:완전히 |[\d()—–-]+ )?파괴|파괴(?:된|되는) 방어구/,
 frenzy:/격분 충전/,power:/권능 충전/,endurance:/인내 충전/,crit:/치명타/,
 attack:/공격/,spell:/주문|시전 속도/,melee:/근접/,projectile:/투사체|화살/,area:/효과 범위/,
 slam:/강타|여진/,minion:/소환수|동료/,totem:/토템/,trap:/덫/,grenade:/유탄/,
 physical:/물리 피해|물리 (?:스킬|주문)/,fire:/화염 피해|화염 (?:스킬|주문)/,
 cold:/냉기 피해|냉기 (?:스킬|주문)/,lightning:/번개 피해|번개 (?:스킬|주문)/,
 chaos:/카오스 피해|카오스 (?:스킬|주문)/,dot:/지속 피해/
}
const specific=new Set(['bleed','ignite','poison','shock','freeze','impale','armour-break','frenzy','power','endurance','stun','crit','dot',
 'electrocute','chill','daze','blind','pin','necrotic-poison','exposure','aftershock','infusion','rage','life-leech','mana-leech','chain','pierce','fork'])
const keys=Object.keys(patterns)
const matches=(line,terms)=>terms.filter(k=>patterns[k]?.test(line))
const distinct=values=>[...new Set(values)]
const irrelevant=/플레이어에게 적용되는|명중당하면|받는 피해|저항|기절 한계치|피해 감소|감폭|불가|없음/
const opposed={
 stun:/cannot (?:cause Stun Buildup|Stun)/i,electrocute:/cannot (?:Electrocute|inflict Elemental Ailments)/i,
 chill:/cannot (?:Chill|inflict Elemental Ailments)/i,aftershock:/cannot cause .*Aftershock/i,
 pierce:/cannot Pierce/i,chain:/cannot Chain/i,fork:/cannot Fork/i,
 bleed:/cannot inflict Bleeding/i,poison:/cannot (?:inflict )?Poison/i,
 impale:/cannot (?:inflict )?Impale/i,'armour-break':/cannot Break Armour/i,
 ignite:/cannot (?:Ignite|inflict Elemental Ailments)/i,shock:/cannot (?:Shock|inflict Elemental Ailments)/i,
 freeze:/cannot (?:cause Freeze|inflict Elemental Ailments)/i,crit:/cannot deal Critical Hits/i,
 projectile:/deal no Projectile damage/i,melee:/deal no Melee damage/i,
 frenzy:/cannot consume Charges/i,power:/cannot consume Charges/i,endurance:/cannot consume Charges/i
}
// A triggered subskill can have its own restriction (e.g. Fiery Explosion).
// Only apply restrictions on the supported skill itself.
const prevents=(gem,key)=>opposed[key]&&gem?.facts?.some(f=>/\bSupported Skills\b/i.test(f)&&opposed[key].test(f))

function supportsFor(ctx,terms,score,required){
 const {data,skill}=ctx
 const catalog=new Map(data.supports.map(g=>[g.id,g]))
 if(!ctx.lockedUnique&&!ctx.tags.length){
  const plan=planGems(data,skill,{...ctx,supportIds:undefined,analysis:undefined})
  return plan.supports.filter(s=>s.selected).map(s=>catalog.get(s.id))
 }
 const allowed=(skill.supports||[]).filter(id=>{
  // Impale prevents extraction. Impaling Blade I has the name but lacks
  // the Impale effect found in the higher tiers.
  if(required.has('Impale')&&id==='Excision')return false
  if(terms.includes('impale')&&id==='Impaling_Blade_I')return false
  return !terms.some(k=>prevents(catalog.get(id),k))
 })
 const count=Math.max(0,Math.min(5,Math.floor(ctx.slots??3)))
 if(!count)return []
 const source={...skill,supports:allowed}
 const options={...ctx,supportIds:undefined,analysis:undefined}
 const plan=planGems(data,source,{...options,slots:5})
 // An enabling support can fall outside the planner's usual first five.
 // Let the same planner recheck the new order, including manual-only gems.
 const rerank=required.size>0||terms.includes('impale')||terms.includes('armour-break')
 const ranked=plan.supports.filter(s=>s.selected||rerank).map(s=>{
  const matched=matches(s.desc,terms)
  if(s.family==='Perpetual_Charge'||s.family==='Charge_Profusion')
   matched.push(...terms.filter(k=>['frenzy','power','endurance'].includes(k)))
  const direct=s.family==='Armour_Demolisher'&&matched.includes('armour-break')
  return {id:s.id,required:required.has(s.id),priority:score(distinct(matched))+Number(direct)}
 })
 ranked.sort((a,b)=>Number(b.required)-Number(a.required)||b.priority-a.priority)
 if(!rerank)return ranked.slice(0,count).map(r=>catalog.get(r.id))
 const preferred=planGems(data,source,{...options,slots:count,analysis:{finder:{supports:ranked}}})
 return preferred.supports.filter(s=>s.selected).map(s=>catalog.get(s.id))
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
 block:'IncreasedShieldBlockPercentage','life-leech':'LifeLeech','mana-leech':'ManaLeech',
 curse:'CurseEffectiveness',infusion:'ElementalInfusion',rage:'MaximumRage',aftershock:'AftershockChance',pierce:'ChanceToPierce',
 'armour-break':'ArmourBreak',
 stun:'StunDamageIncrease',ignite:'IgniteChanceIncrease',shock:'ShockChanceIncrease',
 freeze:'FreezeDamageIncrease',slam:'AftershockChance',grenade:'GrenadeCooldownUse',
 frenzy:'AdditionalChargeChance',power:'AdditionalChargeChance',endurance:'AdditionalChargeChance',
 crit:'CriticalStrikeChanceIncrease',projectile:'ProjectileSpeed'
}

function gearOptions(ctx,open,terms,score){
 const {skill,weapon}=ctx
 const rows=[],families=new Set(terms.map(k=>extraFamilies[k]))
 const preferPhysical=terms.includes('bleed')||terms.includes('impale')&&skill.facts?.some(line=>/Impales(?: \d+ times)? on Hit/i.test(line))
 if(terms.some(k=>['bleed','poison','ignite'].includes(k)))families.add('AilmentEffect')
 if(terms.includes('crit')&&skill.tags.includes('주문'))families.add('SpellCriticalStrikeChanceIncrease')
 if(terms.includes('projectile')&&weapon==='활'&&skill.tags.includes('공격'))families.add('AdditionalArrows')
 for(const slot of open){
  const group=slot.group
  const best=new Map()
  for(const m of [...slot.required,...slot.optional,...slot.rows]){
   if(!m.score&&!families.has(m.family))continue
   if(m.family==='CriticalStrikeChanceIncrease'&&!skill.tags.includes('공격'))continue
   if(['LifeLeech','ManaLeech'].includes(m.family)&&(!skill.damage?.weapon||!skill.tags.includes('공격')||
     Object.values(skill.damage.conversion||{}).reduce((a,b)=>a+b,0)>=100))continue
   if(m.family==='AftershockChance'&&skill.tags.some(t=>['소환수','토템'].includes(t)))continue
   const matched=irrelevant.test(m.text)?[]:matches(m.text,terms)
   if(m.family==='AilmentEffect')matched.push(...terms.filter(k=>['bleed','poison','ignite'].includes(k)))
   if(!matched.length&&!m.score)continue
   const physical=preferPhysical&&['LocalPhysicalDamagePercent','PhysicalDamage'].includes(m.family)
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
 // A two-handed default must not hide a compatible one-handed mace. The
 // planner narrows main-hand choices when the player pins a shield.
 const groups=new Set(open.flatMap(s=>s.id==='main'?s.choices:[s.group]))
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
   if(link.grants&&terms.includes(link.grants)&&!matched.includes(link.grants))matched.push(link.grants)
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
 const empty={branches:choices,tags,derived:[],lockedItem:null,lockLines:[],supports:[],passives:[],affixes:[],uniques:[],conditions:[],details:[]}
 if(!skill||skill.unreviewed||!Object.hasOwn(data.roles,role))return empty
 const branch=choices.some(a=>a.id===options.branch)?options.branch:''
 const ctx={...options,data,skill,role,branch,weapon,level,focus,lockedUnique,tags}
 const analysis=analyzeSkill(data,skill,role,branch,{weapon,focus})
 const slots=gearPlan(ctx)
 const lockedItem=slots.find(s=>s.lockedItem)?.lockedItem||null
 const lockLines=lockedItem?uniqueSkillLinks({skills:[skill]},lockedItem).filter(l=>l.skills.length):[]
 const gearBySkill=new Map([[skill.id,lockLines]])
 const search=tags=>matchTags({skills:[skill],supports:data.supports},{tags,role,level,gearBySkill})[0]
 const result=search(tags)
 const derived=distinct(lockLines.filter(l=>!l.downside).flatMap(l=>l.grants?[l.grants]:matches(l.line,keys)))
  .filter(k=>!tags.includes(k)&&search([k]))
 const targets=[...tags,...derived]
 const mechanics=analysis.mechanics.flatMap(text=>matches(text,keys).filter(k=>specific.has(k)))
 const terms=distinct([...targets,...mechanics])
 const needs=targets.map(key=>({key,ids:tagSupportIds(data,skill,key,lockLines)})).filter(r=>r.ids.length)
 const required=new Set(needs.flatMap(r=>r.ids))
 // A support can spend another skill's Armour Break while disabling
 // breaking on this one. Don't show on-hit break gear as a synergy.
 const enablingGems=required.size?data.supports.filter(s=>required.has(s.id)):[]
 const gearTerms=terms.filter(k=>!enablingGems.some(s=>prevents(s,k)))
 const score=matched=>matched.reduce((sum,k)=>sum+(tags.includes(k)?400:derived.includes(k)?200:100)*(specific.has(k)?2:1),0)
 const open=slots.filter(slot=>!slot.lockedItem)
 const supports=supportsFor(ctx,terms,score,required)
 // A search shows candidates for every requested tag. Highlight when the
 // planner cannot actually equip all of their enabling supports together.
 const warnings=[]
 if(needs.some(({key,ids},i)=>needs.slice(i+1).some(other=>ids.every(a=>other.ids.every(b=>incompatibleSupports(a,b))))||
   targets.some(k=>k!==key&&ids.every(id=>prevents(enablingGems.find(s=>s.id===id),k)))))
  warnings.push('선택한 효과에 필요한 보조 젬이 서로 충돌하거나 다른 효과를 막습니다. 태그를 하나씩 비교해 보세요.')
 if(needs.some(({ids})=>!supports.some(s=>ids.includes(s.id))))
  warnings.push('필요한 보조 젬 중 자동 추천에 없는 젬이 있습니다. 보조 홈, 등급과 수동 연결 조건을 확인하세요.')
 return {...empty,derived,lockedItem,lockLines,conditions:result?.evidence||[],details:result?.details||[],
  warnings,supports,passives:goals({...ctx,lockLines},analysis,targets,score),
  affixes:gearOptions(ctx,open,gearTerms,score),uniques:uniqueOptions(ctx,open,gearTerms,score,lockedItem)}
}
