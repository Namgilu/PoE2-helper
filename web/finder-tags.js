import {graphFor} from './guide.js'
import {gemLevelAt} from './gem-planner.js'
import {ascGraph} from './ascendancy.js'
import {allow} from './optimizer.js'
import {profileFor} from './skill-rules.js'

export const tagLabels=Object.freeze({
 bleed:'출혈',poison:'중독',ignite:'점화',shock:'감전',freeze:'동결',stun:'기절',
 frenzy:'격분 충전',power:'권능 충전',endurance:'인내 충전',crit:'치명타',
 attack:'공격',spell:'주문',melee:'근접',projectile:'투사체',area:'효과 범위',slam:'강타',
 minion:'소환수',totem:'토템',trap:'덫',grenade:'유탄',
 physical:'물리',fire:'화염',cold:'냉기',lightning:'번개',chaos:'카오스',dot:'지속 피해'
})

// These are preferences for sorting. Any class can see every compatible gem.
const preferred={
 Warrior:['철퇴','검','창'],Huntress:['창','활','검'],Ranger:['활','창','석궁'],
 Mercenary:['석궁','활'],Sorceress:['원소','비술'],Witch:['비술','원소'],
 Monk:['육척봉','원소'],Shadow:['단검 및 덫','비술','활'],Duelist:['검','창','철퇴'],Druid:['원시','철퇴','원소']
}
export const weaponsForRole=role=>Object.hasOwn(preferred,role)?[...preferred[role]]:[]
export function recommendedRole(skill,weapon=skill.groups[0]){
 return Object.keys(preferred).find(role=>preferred[role][0]===weapon)||'Warrior'
}
const bleedConditions={
 Rapid_Assault:'마지막 찌르기 또는 창날 폭발로 출혈을 유발합니다.',
 Perforate:'최후 타격으로 출혈을 유발합니다.',
 Blade_Plunge:'핏빛 태세에서 사용해야 폭발이 출혈을 유발합니다.',
 Cyclone:'핏빛 태세의 피의 파장으로 출혈을 유발합니다.',
 Bloodied_Blade:'흘려보내기나 격분 충전을 소모해 피 폭발로 출혈을 유발합니다.',
 Gladiators_Prowess:'흘려보내기나 격분 충전을 소모해 피 폭발로 출혈을 유발합니다.'
}
const ailments={
 ignite:['화염',/\b(?:Ignites?|Ignited)\b/i,/(?:more Ignite|Ignite inflicted|Ignites? (?:all |any )?(?:enemies|targets))/i,'화염 명중 피해와 점화 확률을 확인하세요.'],
 shock:['번개',/\bShock\b/i,/chance to Shock|Magnitude of Shock inflicted/i,'번개 명중 피해와 감전 확률을 확인하세요.'],
 freeze:['냉기',/\bFreeze\b/i,/more Freeze Buildup/i,'냉기 명중으로 동결 축적이 필요합니다.']
}
const profiles=new WeakMap()
function study(skill){
 if(profiles.has(skill))return profiles.get(skill)
 const p=profileFor(skill,skill.groups[0])
 const lines=[...(skill.staticLines||[]),...(skill.facts||[])].map(s=>s.split(' · ').at(-1))
 const facts=lines.join('\n')
 const has=t=>skill.tags.includes(t)
 const hits=!!(skill.damage?.weapon||skill.damage?.base)&&!['함성','버프','소환수','저주','메타','이동 전용'].some(has)
 const converted=Object.values(skill.damage?.conversion||{}).reduce((a,b)=>a+b,0)
 const physical=hits&&converted<100&&(has('물리')||has('공격')&&!!skill.damage.weapon&&!['화염','냉기','번개','카오스'].some(has))
 const blocked=pattern=>lines.some(line=>/cannot|never|does not inflict/i.test(line)&&pattern.test(line))
 const matches=new Map()
 const add=(key,note='',conditional=false,weight=1)=>matches.set(key,{note,conditional,weight})
 for(const [key,label] of Object.entries(tagLabels))if(has(label))add(key)
 if(physical&&!has('물리'))add('physical','물리 피해가 있는 무기를 사용하세요.',true,0)
 if(!blocked(/\bBleed(?:ing)?\b|ailments/i)){
  if(/\bInflicts? Bleeding\b/i.test(facts)){
   const note=bleedConditions[skill.id]
   add('bleed',note||'젬에 출혈 유발 효과가 있습니다.',!!note,4)
  }else if(physical&&has('공격')&&!/출혈을 소모/.test(skill.desc)){
   add('bleed','물리 명중 피해와 출혈 유발 확률을 따로 확보하세요.',true,0)
  }
 }
 if(!blocked(/\bPoison\b|ailments/i)){
  if(/\b(?:chance to Poison on Hit|Poisons targets|Inflicts? (?:Necrotic )?Poison|applying Poison on Hit)\b/i.test(facts)){
   add('poison','젬에 중독 유발 효과가 있습니다.',false,4)
  }else if(physical||hits&&has('카오스')){
   add('poison','물리 또는 카오스 명중 피해와 중독 확률을 확보하세요.',true,0)
  }
 }
 for(const [key,[element,word,positive,note]] of Object.entries(ailments)){
  if(blocked(word)||blocked(/ailments/i))continue
  if(positive.test(facts)||key==='ignite'&&/점화합니다/.test(skill.desc))add(key,'젬의 상태 이상 관련 효과를 확인하세요.',false,4)
  else if(hits&&has(element))add(key,note,true,0)
 }
 if(/more Stun Buildup/i.test(facts)&&!blocked(/\bStun\b/i))add('stun','기절 축적을 높이는 효과가 있습니다.',false,4)
 for(const key of ['frenzy','power','endurance']){
  const label=tagLabels[key]
  if(p.consumes.includes(label))add(key,'충전을 소모하는 효과가 있어 수급 수단이 필요합니다.',true,4)
  else if(p.generates.includes(label))add(key,'충전 획득 조건을 확인하세요.',false,4)
 }
 if(!blocked(/critical/i)){
  if(p.keys.has('치명타'))add('crit','젬의 치명타 관련 효과를 확인하세요.',false,4)
  else if(hits&&(skill.damage.weapon||skill.damage.crit>0))add('crit','치명타 확률과 치명타 피해 보너스를 함께 확인하세요.',true,0)
 }
 if(p.keys.has('지속 피해'))add('dot','젬에 지속 피해 관련 효과가 있습니다.',false,4)
 else for(const key of ['bleed','poison','ignite']){
  const effect=matches.get(key)
  if(effect?.weight===4){matches.set('dot',effect);break}
 }
 profiles.set(skill,matches)
 return matches
}

export function matchTags(data,{tags=[],role='',level=90}={}){
 const matched=[...new Set(tags)]
 if(matched.some(key=>!Object.hasOwn(tagLabels,key))||role&&!Object.hasOwn(preferred,role))return []
 const favorites=weaponsForRole(role),result=[]
 for(const skill of data.skills){
  if(skill.unreviewed||!skill.groups.length)continue
  const effects=study(skill)
  if(!matched.every(key=>effects.has(key)))continue
  const weapon=favorites.find(w=>skill.groups.includes(w))||skill.groups[0]
  const rank=favorites.indexOf(weapon)
  const reasons=matched.map(key=>effects.get(key))
  const evidence=[...new Set(reasons.map(r=>r.note).filter(Boolean))]
  if(!evidence.length&&matched.length)evidence.push('선택한 태그가 젬에 표시됩니다.')
  const conditional=reasons.some(r=>r.conditional)
  const score=100+(rank<0?0:[23,10,5][rank])+reasons.reduce((n,r)=>n+3*r.weight,0)
   -(conditional?2:0)-(gemLevelAt[skill.tier]>level?40:0)
  result.push({skill,weapon,role:role||recommendedRole(skill,weapon),conditional,evidence,matched,score})
 }
 return result.sort((a,b)=>b.score-a.score||a.skill.tier-b.skill.tier||a.skill.id.localeCompare(b.skill.id))
}

// Opt in to positive effects. A node name or a defensive immunity mentioning
// a condition is not evidence that the node can scale it.
const statPatterns={
 bleed:/Bleeding you inflict deals damage .* faster|increased (?:Magnitude of Bleeding|Bleeding Duration)|increased (?:Attack )?Damage against Bleeding Enemies/i,
 poison:/increased (?:Magnitude of Poison|Poison Duration)|Poisons you inflict deal Damage .* faster|Double the number of your Poisons/i,
 ignite:/increased (?:Ignite (?:Magnitude|Duration)|chance to Ignite|Magnitude of Ignite)/i,
 shock:/increased (?:chance to Shock|Magnitude of Shock|Shock Duration)/i,
 freeze:/increased Freeze (?:Buildup|Duration)/i,stun:/increased Stun Buildup|more Damage against Heavy Stunned Enemies/i,
 frenzy:/\bFrenzy Charges?\b/i,power:/\bPower Charges?\b/i,endurance:/\bEndurance Charges?\b/i,
 crit:/increased Critical (?:Hit Chance|Damage Bonus)|Inevitable Critical Hits/i,
 attack:/increased Attack (?:Damage|Speed|Physical Damage|Area Damage)/i,
 spell:/increased (?:Spell (?:Damage|Area Damage)|Cast Speed)/i,melee:/increased Melee (?:Damage|Physical Damage|Attack Speed|Strike Range)/i,
 projectile:/increased Projectile (?:Damage|Speed)|Skills fire an additional Projectile/i,
 area:/increased (?:(?:Attack|Spell) )?Area (?:Damage|of Effect)/i,
 slam:/Slam Skills?.*(?:Aftershock|Ancestrally Boosted)|increased Slam Damage/i,
 minion:/Minions? (?:have|deal) .*increased (?:Damage|Attack|Cast|maximum Life)/i,
 totem:/Totems? (?:have|deal) .*increased|increased (?:Totem (?:Damage|Placement)|Damage with Totems)|maximum number of Summoned Totems/i,
 trap:/Traps? (?:have|deal) .*increased|increased (?:Trap (?:Damage|Throwing Speed)|Damage with Traps)|to Level of all Trap Skills|to Trap Limit|Throw Traps have \+\d+ Cooldown Use/i,
 grenade:/Grenade Skills (?:Fire an additional Projectile|have \+\d+ Cooldown Use)|increased Grenade Damage|increased Cooldown Recovery Rate for Grenade Skills/i,
 dot:/increased (?:\w+ )?Damage over Time|Damaging Ailments deal damage .* faster|increased (?:Magnitude|Duration) of Damaging Ailments/i,
 ...Object.fromEntries(['physical','fire','cold','lightning','chaos'].map(k=>[k,new RegExp('increased (?:Attack |Spell |Melee )?'+k+' Damage','i')]))
}
const weaponNames={활:/\b(?:Bows?|Arrows?)\b/i,철퇴:/\bMaces?\b/i,창:/\bSpears?\b/i,검:/\bSwords?\b|Sand Disks|Readied|Buried Blade/i,석궁:/\bCrossbows?\b/i,육척봉:/\bQuartersta(?:ff|ves)\b/i,'단검 및 덫':/\bDaggers?\b/i}
const requiredTags={
 attack:/\bAttacks?\b/i,spell:/\bSpells?\b|Cast Speed/i,melee:/\bMelee\b/i,projectile:/\bProjectiles?\b/i,
 minion:/\bMinions?\b/i,totem:/\bTotems?\b/i,trap:/\bTraps?\b/i,grenade:/\bGrenades?\b/i,slam:/\bSlams?\b/i
}
function compatible(line,effects,weapon,skill){
 if(/on you\b|against you|damage taken|you take|immune|cannot|reduced|lose |instead of|remove |less |resistance|you are hit|you have consumed Bleeding/i.test(line))return false
 if(/Allies in your Presence|Herald Skills|Invocation Spells|Echoed Spells|Ambushing Skills/i.test(line))return false
 if(/Warcry Skills/i.test(line)&&!skill.tags.includes('함성'))return false
 if(/Fragment Skills/i.test(line)&&!skill.tags.includes('파편'))return false
 if(/Triggered Spells/i.test(line)&&!skill.tags.includes('발동'))return false
 if(/Ballistas/i.test(line)&&!skill.id.includes('Ballista'))return false
 if(/Shapeshift/i.test(line)&&!skill.tags.includes('형태 변환'))return false
 if(/One Handed|Dual Wielding|Equipped Shield/i.test(line)&&['활','육척봉','석궁','원시'].includes(weapon))return false
 if(/Two Handed Melee/i.test(line)&&!['철퇴','육척봉','검'].includes(weapon))return false
 if(/Skills that have consumed|Benefits from consuming|Skills that consume/i.test(line)){
  for(const key of ['frenzy','power','endurance'])if(statPatterns[key].test(line)&&!effects.get(key)?.conditional)return false
 }
 for(const [w,re] of Object.entries(weaponNames))if(w!==weapon&&re.test(line))return false
 for(const [tag,re] of Object.entries(requiredTags))if(!effects.has(tag)&&re.test(line))return false
 if(effects.has('minion')&&!requiredTags.minion.test(line))return false
 if(effects.has('totem')&&/you use yourself/i.test(line))return false
 if(/Damaging Ailments/i.test(line)&&!['bleed','poison','ignite'].some(k=>effects.get(k)?.weight===4))return false
 return true
}

const pools=new WeakMap()
function pool(data,key,graphFn,asc=false){
 if(!pools.has(data))pools.set(data,new Map())
 const cache=pools.get(data)
 if(!cache.has(key)){
  const g=graphFn(),result=[]
  const approved=n=>!n.unreviewed&&allow(n)
  for(const id of Object.keys(g.dist)){
   const node=g.nodes[id]
   if(node.kind!=='notable'||!node.stats.length||!approved(node))continue
   if(!g.path(id).slice(1).every(k=>approved(g.nodes[k])))continue
   const lines=node.stats.map(line=>({line,keys:Object.keys(statPatterns).filter(k=>statPatterns[k].test(line))})).filter(item=>item.keys.length)
   if(lines.length)result.push({id,node,asc,dist:g.dist[id],lines})
  }
  cache.set(key,result)
 }
 return cache.get(key)
}
const priority=new Set(['bleed','poison','ignite','shock','freeze','stun','frenzy','power','endurance','dot'])
export function tagPassives(data,{role,tags=[],skill,weapon=skill?.groups[0],branch=''}={}){
 if(!skill||skill.unreviewed||!skill.groups.includes(weapon)||!Object.hasOwn(data.roles,role)||!tags.length)return []
 const effects=study(skill)
 // An item may suggest extra tags beyond the player's search filters.
 // Only use those backed by this gem, independently for each node.
 tags=[...new Set(tags)].filter(k=>effects.has(k))
 if(!tags.length)return []
 const entries=pool(data,role,()=>graphFor(data,role))
 const asc=data.ascendancies?.[branch]
 const additional=asc?.role===role?pool(data,branch,()=>ascGraph(asc),true):[]
 const result=[]
 for(const {id,node,asc,dist,lines} of [...entries,...additional]){
  const found=lines.filter(({keys,line})=>keys.some(k=>tags.includes(k))&&compatible(line,effects,weapon,skill))
  if(!found.length)continue
  const matched=tags.filter(k=>found.some(f=>f.keys.includes(k)))
  const key=matched.find(k=>priority.has(k))||matched[0]
  const evidence=found.find(f=>f.keys.includes(key)).line
  const setup=/\b(?:if|when|against|while|per|with Critical Hits|Opening Blows)\b/i.test(evidence)
  const score=(priority.has(key)?200:0)+matched.length*30-dist-(setup?12:0)
  result.push({id,node,asc,matched,evidence,score})
 }
 return result.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))
}
