import {graphFor} from './guide.js'
import {gemLevelAt} from './gem-planner.js'
import {ascGraph} from './ascendancy.js'
import {allow} from './optimizer.js'
import {profileFor} from './skill-rules.js'
import {addEffects} from './finder-effects.js'

// Only these names are expected in the skill gem's tags field. Keep them
// distinct from inferred build mechanics when checking a new catalogue.
export const rawTagLabels=Object.freeze({
 attack:'공격',spell:'주문',melee:'근접',projectile:'투사체',area:'효과 범위',slam:'강타',
 minion:'소환수',totem:'토템',trap:'덫',grenade:'유탄',
 physical:'물리',fire:'화염',cold:'냉기',lightning:'번개',chaos:'카오스',
 duration:'지속시간',repeatable:'반복 가능',strike:'타격',sustained:'지속형',channel:'집중 유지',
 trigger:'발동',payoff:'청산',buff:'버프',sword:'검',conditional:'조건부',shapeshift:'형태 변환',
 ammo:'탄약',nova:'폭발',travel:'이동 전용',wind:'바람',detonator:'기폭 장치',warcry:'함성',
 hazard:'위해 요소',persistent:'유지형',undead:'언데드',remnant:'잔류물',meta:'메타',chain:'연쇄',
 staged:'단계',mark:'징표',plant:'식물',curse:'저주',wyvern:'와이번',werewolf:'늑대인간',bear:'곰',
 storm:'폭풍',bone:'뼈',merging:'합쳐짐',fragment:'파편',block:'막기',orb:'보주',companion:'반려수'
})

export const tagLabels=Object.freeze({
 bleed:'출혈',poison:'중독',ignite:'점화',shock:'감전',freeze:'동결',stun:'기절',
 impale:'꿰뚫기','armour-break':'방어구 파괴',
 frenzy:'격분 충전',power:'권능 충전',endurance:'인내 충전',crit:'치명타',
 dot:'지속 피해',electrocute:'전기 처형',pin:'고정',chill:'냉각',daze:'혼미',blind:'실명',
 'necrotic-poison':'괴사성 중독',exposure:'원소 노출',aftershock:'여진',pierce:'투사체 관통',
 fork:'갈래',rage:'격노',infusion:'원소 주입','life-leech':'생명력 흡수','mana-leech':'마나 흡수',
 ...rawTagLabels
})

export const tagCategories=[
 {id:'status',label:'상태 이상과 약화',keys:['bleed','poison','necrotic-poison','ignite','shock','electrocute','chill','freeze','stun','pin','daze','blind','impale','armour-break','exposure']},
 {id:'damage',label:'피해 유형',keys:['physical','fire','cold','lightning','chaos','dot','crit']},
 {id:'combat',label:'공격과 주문',keys:['attack','spell','melee','strike','slam','aftershock','sword','area','nova','channel','travel','warcry']},
 {id:'projectiles',label:'투사체와 탄약',keys:['projectile','chain','pierce','fork','ammo','grenade','fragment','merging']},
 {id:'resources',label:'충전과 생존',keys:['frenzy','power','endurance','rage','infusion','remnant','block','life-leech','mana-leech']},
 {id:'allies',label:'소환과 변신',keys:['minion','companion','undead','totem','shapeshift','bear','werewolf','wyvern']},
 {id:'activation',label:'발동과 지속',keys:['trigger','conditional','payoff','repeatable','staged','duration','sustained','persistent','buff','mark','curse','meta']},
 {id:'objects',label:'덫과 특수 효과',keys:['trap','detonator','hazard','orb','wind','storm','plant','bone']}
]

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
// A support link by itself is not evidence. Check the effect on the reviewed
// version too (e.g. Impaling Blade I does not actually Impale).
const supportRules=[
 ['impale',/^Impale$/, /Supported Skills Impale on Hit/i,'꿰뚫기 보조를 직접 연결하면 명중 시 꿰뚫습니다. 이 공격으로는 꿰뚫기를 추출할 수 없습니다.'],
 ['impale',/^Impaling_Blade_(II|III)$/, /Impales(?: \d+ times)? on Hit/i,'꿰뚫는 칼날 보조(II 이상)를 연결하고 전방의 적을 타격하면 주기적으로 솟는 검이 꿰뚫습니다.'],
 ['impale',/^Crystalline_Shards$/, /Ice Crystals .* Impale on Hit/i,'결정체 파편 보조를 연결하면 얼음 결정의 폭발이 꿰뚫습니다. 이 스킬로는 추출할 수 없습니다.'],
 ['impale',/^Excision$/, /extract \d+ additional Impale on Hit/i,'적출 보조를 연결하면 이미 걸린 꿰뚫기를 명중 시 추가로 추출합니다.','extract'],
 ['armour-break',/^Corrosion$/, /Poison .* Breaks Armour/i,'부식 보조를 연결하고 중독을 유발하면 중독 피해에 따라 방어구를 파괴합니다.'],
 ['armour-break',/^Breaking_Pin$/, /Pinned .* Hits .* Break [\d,]+ Armour/i,'궁지 탈출 보조를 연결하고 적을 고정하면 그 적에게 명중할 때 방어구를 파괴합니다.'],
 ['armour-break',/^Brittle_Armour$/, /Frozen by Supported Skills Break Armour/i,'깨지기 쉬운 방어구 보조를 연결하고 적을 동결시킨 뒤 물리 피해로 명중하면 방어구를 파괴합니다.'],
 ['armour-break',/^Mark_for_Death_(I|II)$/, /Marked .* increased Armour Break/i,'죽음의 징표 보조를 연결하면 징표가 찍힌 적이 받는 방어구 파괴가 증가합니다. 별도의 파괴 수단이 필요합니다.','benefit'],
 ['armour-break',/^Exploit_Weakness$/, /Consume Enemy Fully Broken Armour/i,'약점 이용 보조는 완전히 파괴된 방어구를 소모해 피해를 높입니다. 이 스킬로는 방어구를 파괴할 수 없습니다.','benefit'],
 ['armour-break',/^Battershout$/, /Consume Fully Broken Armour .*Trigger Battershout/i,'구타하는 고함 보조는 완전히 파괴된 방어구를 소모해 폭발을 일으킵니다. 이 함성으로는 방어구를 파괴할 수 없습니다.','benefit']
]
const catalogs=new WeakMap()
function catalogFor(supports){
 if(!catalogs.has(supports)){
  const links=new Map(),reviewed=new Map()
  for(const s of supports)if(!s.unreviewed&&!s.partial){
   reviewed.set(s.id,s)
   for(const [key,id,effect,note,mode] of supportRules){
    if(!id.test(s.id)||!s.facts?.some(line=>effect.test(line)))continue
    if(!mode&&s.facts.some(line=>/^Supported Skills cannot (?:Impale|Break Armour)\b/i.test(line)))continue
    links.set(s.id,{key,note,mode})
   }
  }
  catalogs.set(supports,{links,reviewed,profiles:new WeakMap()})
 }
 return catalogs.get(supports)
}
const noSupports=[]
function study(skill,data){
 const {links,reviewed,profiles}=catalogFor(data.supports||noSupports)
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
 const add=(key,note='',conditional=false,weight=1,mode)=>matches.set(key,{note,conditional,weight,mode})
 for(const [key,label] of Object.entries(rawTagLabels))if(has(label))add(key)
 const cannotImpale=/\b(?:cannot|never) (?:inflict )?Impale\b/i.test(facts)
 const cannotBreak=/\b(?:cannot|never) Break Armour\b/i.test(facts)
 if(!cannotImpale&&/^Impales?(?: \d+ times)? on Hit\b/im.test(facts))
  add('impale','이 스킬은 명중 시 꿰뚫기를 유발합니다.',false,10)
 else if(/Extracts an additional Impale on Hit/i.test(facts))
  add('impale','명중 시 이미 걸린 꿰뚫기를 추가로 추출합니다.',true,4,'extract')
 else if(/Hits one Impaled target .* to create a blade/i.test(facts))
  add('impale','이미 걸린 꿰뚫기를 추출해 칼날을 만듭니다. 직접 꿰뚫을 수 없습니다.',true,4,'extract')
 else if(/Impale on targets Hit is Electrified/i.test(skill.descEn))
  add('impale','이미 걸린 꿰뚫기에 전기를 부여합니다. 추출할 때 추가 번개 피해를 주고 전기 처형을 유발합니다.',true,4,'benefit')
 if(!cannotBreak&&/^Hits Break (?:[\d,]+ )?Armour\b/im.test(facts))
  add('armour-break','이 스킬은 명중 시 적의 방어구를 파괴합니다.',false,10)
 else if(!cannotBreak&&/Ignite inflicted also Breaks Armour/i.test(facts))
  add('armour-break','점화를 유발하면 점화 피해에 따라 방어구를 파괴합니다.',true,7)
 else if(!cannotBreak&&/Empowered Attacks Break [\d,]+ Armour on Hit/i.test(facts))
  add('armour-break','함성으로 강화한 공격이 명중하면 방어구를 파괴합니다.',true,7)
 else if(/Consumes Fully Broken Armour .* more Stun buildup/i.test(facts))
  add('armour-break','완전히 파괴된 방어구를 소모해 기절 축적을 높입니다.',true,4,'benefit')
 else if(/Inflicts Sundered Armour on hitting Fully Armour Broken/i.test(facts))
  add('armour-break','방어구가 완전히 파괴된 적을 명중시키면 적이 받는 물리 피해가 증가합니다.',true,4,'benefit')
 else if(/applies Riven Armour to enemies with Fully Broken Armour/i.test(facts))
  add('armour-break','방어구가 완전히 파괴된 적에게 갈라진 방어구를 부여해 후속 명중이 추가 피해를 줍니다.',true,4,'benefit')
 for(const id of skill.supports||[]){
  const rule=links.get(id)
  if(!rule)continue
  const {key,note,mode}=rule
  if(!mode&&(key==='impale'?cannotImpale:cannotBreak))continue
  if(id==='Brittle_Armour'&&blocked(/Freeze/i))continue
  if(id==='Corrosion'&&/^Cannot (?:inflict )?Poison\b/im.test(facts))continue
  // Prefer an intrinsic effect, then an enabling support, then a payoff.
  const current=matches.get(key)
  if(!current||current.supports&&current.mode&&!mode)matches.set(key,{note,conditional:true,weight:0,supports:[id],mode})
  else if(current.supports&&current.note===note)current.supports.push(id)
 }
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
  if(key==='ignite'&&/Ignites as though dealing/i.test(facts)&&/연료/.test(skill.desc))
   add(key,'다른 스킬로 마나를 사용해 연료를 모은 뒤 불길로 점화를 유발합니다.',false,4)
  else if(key==='ignite'&&(/Ignites as though dealing/i.test(facts)||/점화를 유발합니다|점화합니다/.test(skill.desc)))
   add(key,'젬에 점화 유발 효과가 있습니다.',false,4)
  else if(positive.test(facts))add(key,'젬의 상태 이상 관련 효과를 확인하세요.',false,4)
  else if(hits&&has(element))add(key,note,true,0)
 }
 if(/more Stun Buildup/i.test(facts)&&!blocked(/\bStun\b/i))add('stun','기절 축적을 높이는 효과가 있습니다.',false,4)
 for(const key of ['frenzy','power','endurance']){
  const label=tagLabels[key]
  if(p.consumes.includes(label))add(key,'충전을 소모하는 효과가 있어 수급 수단이 필요합니다.',true,4,'benefit')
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
 // A restriction on inflicting an ailment doesn't prevent using one that
 // another skill applied. Test for an explicit payoff, never a name alone.
 const text=[skill.descEn,facts].join('\n')
 const uses=(key,note)=>add(key,note,true,2,'benefit')
 if(/Ruptures Bleeding|Bleeding Ruptured/i.test(text))
  uses('bleed','이미 출혈 중인 적을 명중시켜 출혈을 파열시킵니다. 출혈은 먼저 걸어야 합니다.')
 else if(/Consume Bleeding\b/i.test(text))
  uses('bleed','혈액상실을 겪은 적을 명중시키면 기존 출혈을 소모해 폭발을 일으킵니다.')
 if(/removes that Poison to inflict that many Necrotic Poisons/i.test(text))
  uses('poison','이미 걸린 일반 중독을 괴사성 중독으로 바꿉니다. 먼저 적을 중독시키세요.')
 if(/Consumes? (?:the )?Freeze\b|Freeze is Consumed/i.test(text))
  uses('freeze','이미 동결된 적의 동결을 소모합니다. 먼저 적을 동결시키세요.')
 if(/Consumes? (?:their )?Shock\b|Consumes Freeze, Shock/i.test(text))
  uses('shock','적에게 걸린 감전을 소모하므로 감전을 먼저 걸어야 합니다.')
 if(skill.facts?.some(line=>/^ChargedSlashPlayer · .*more chance to Shock/i.test(line))&&
    skill.facts.some(line=>/^ChargedSlashReadyStancePlayer · Cannot Shock/i.test(line)))
  add('shock','일반 베기에는 감전 확률 보너스가 있습니다. 준비 태세의 공격은 감전을 유발하지 못합니다.',true,4)
 if(/Consumes Freeze, Shock and Ignite/i.test(text))
  uses('ignite','적에게 걸린 점화를 소모하므로 점화를 먼저 걸어야 합니다.')
 else if(/Causes Secondary Explosion on hitting an Ignited/i.test(text))
  uses('ignite','점화된 적을 명중시키면 추가 폭발이 일어납니다. 먼저 적을 점화하세요.')
 if(/Primed for (?:Heavy )?Stun|Stun Primed enemies/i.test(text))
  uses('stun','적이 기절 준비 상태일 때 강력 기절을 유발합니다.')
 if(/Freeze enemies that are Primed for Freeze/i.test(text))
  uses('freeze','동결 준비 상태의 적을 동결합니다. 동결 축적은 다른 수단으로 쌓으세요.')
 if(skill.id==='Shockchain_Arrow')matches.delete('chain')
 addEffects(skill,facts,reviewed,matches)
 if(has('연쇄')&&!matches.has('chain'))add('chain')
 profiles.set(skill,matches)
 return matches
}

// Locked-item grants apply only to the verified skill for the selected slot.
// Never write them to the shared profile cache or they survive unpinning.
function effectsFor(data,skill,lines){
 const base=study(skill,data)
 if(!lines?.length)return base
 const effects=new Map(base)
 for(const {grants:key,line,kind,downside} of lines){
  if(!key||downside||!['direct','conditional'].includes(kind))continue
  const old=effects.get(key)
  if(old&&!old.supports&&old.weight!==0)continue
  effects.set(key,{note:line,kind:'gear',conditional:true,weight:3})
 }
 return effects
}
export function tagSupportIds(data,skill,tag,lines){
 return [...(effectsFor(data,skill,lines).get(tag)?.supports||[])]
}

export function matchTags(data,{tags=[],role='',level=90,gearBySkill}={}){
 const matched=[...new Set(tags)]
 if(matched.some(key=>!Object.hasOwn(tagLabels,key))||role&&!Object.hasOwn(preferred,role))return []
 const favorites=weaponsForRole(role),result=[]
 for(const skill of data.skills){
  if(skill.unreviewed||!skill.groups.length)continue
  const effects=effectsFor(data,skill,gearBySkill?.get(skill.id))
  if(!matched.every(key=>effects.has(key)))continue
  const weapon=favorites.find(w=>skill.groups.includes(w))||skill.groups[0]
  const rank=favorites.indexOf(weapon)
  const reasons=matched.map(key=>effects.get(key))
  const details=reasons.map(({kind,note,conditional,supports,mode},i)=>({
   key:matched[i],note,kind:kind||(supports?.length?'support':mode?'benefit':conditional?'conditional':'direct')
  }))
  const evidence=[...new Set(reasons.map(r=>r.note).filter(Boolean))]
  if(!evidence.length&&matched.length)evidence.push('선택한 태그가 젬에 표시됩니다.')
  const conditional=reasons.some(r=>r.conditional)
  const score=100+(rank<0?0:[23,10,5][rank])+reasons.reduce((n,r)=>n+3*r.weight,0)
   -(conditional?2:0)-(gemLevelAt[skill.tier]>level?40:0)
  result.push({skill,weapon,role:role||recommendedRole(skill,weapon),conditional,evidence,details,matched,score})
 }
 return result.sort((a,b)=>b.score-a.score||a.skill.tier-b.skill.tier||a.skill.id.localeCompare(b.skill.id))
}

// Opt in to positive effects. A node name or a defensive immunity mentioning
// a condition is not evidence that the node can scale it.
const statPatterns={
 electrocute:/increased (?:Electrocute Buildup|Electrocution Duration)|Damage against Electrocuted Enemies/i,
 pin:/increased Pin (?:Duration|Buildup)|increased Critical Damage Bonus for each Enemy you've Pinned/i,
 chill:/increased (?:Chill and Freeze Duration on Enemies|Magnitude of Chill)|increased Elemental Damage if you've Chilled/i,
 daze:/increased (?:Daze Duration|Magnitude of Daze|Damage against Dazed Enemies)/i,
 blind:/increased (?:Blind Effect|Damage with Hits against Blinded Enemies)/i,
 'necrotic-poison':/Wither on Hit .*per Necrotic Poison|Recover .*against enemies affected by Necrotic Poison/i,
 exposure:/increased Exposure Effect|increased (?:duration of|chance to inflict) Ailments against Enemies with Exposure/i,
 aftershock:/chance for (?:Mace )?Slam Skills .*to cause an Aftershock/i,
 pierce:/chance (?:for Projectiles )?to Pierce (?:an Enemy|Enemies)/i,
 fork:/Projectiles have .*chance (?:to Fork|for an additional Projectile when Forking)/i,
 chain:/chance for Lightning Skills to Chain|Projectiles have .*chance to Chain/i,
 rage:/to Maximum Rage|Every Rage also grants|Gain \d+ Rage when Hit by an Enemy/i,
 infusion:/chance to gain a random Elemental Infusion|increased Spell Damage if you have consumed an Elemental Infusion/i,
 'life-leech':/increased amount of Life Leeched|Leech Life \d+% faster|increased Damage while Leeching Life/i,
 'mana-leech':/increased amount of Mana Leeched|Leech Mana \d+% faster/i,
 warcry:/increased (?:Warcry Speed|Warcry Cooldown Recovery Rate|Damage with Warcries)/i,
 channel:/Channelling Skills deal .*increased Damage|increased Mana Cost Efficiency of Channelling/i,
 strike:/^Strikes deal Splash Damage|to Melee Strike Range/i,
 curse:/increased Area of Effect of Curses|increased Effect of your Curses/i,
 mark:/increased Mana Cost Efficiency of Marks|Culling Strike against Enemies you Mark/i,
 companion:/Companions have .*increased (?:Area of Effect|Movement Speed)/i,
 shapeshift:/increased Skill Speed while Shapeshifted/i,
 trigger:/Triggered Spells deal .*increased Spell Damage/i,
 block:/increased Block chance|to maximum Block chance/i,
 ammo:/increased Crossbow Reload speed|chance when you Reload a Crossbow to be immediate/i,
 duration:/increased Skill Effect Duration$/i,
 remnant:/chance to create an additional Remnant|Remnants can be collected from/i,
 hazard:/increased (?:Life|Mana) Regeneration rate per Hazard Triggered/i,
 plant:/increased Skill Effect Duration for Plant Skills/i,orb:/Orb Skills have \+\d+ to Limit/i,
 bleed:/Bleeding you inflict deals damage .* faster|increased (?:Magnitude of Bleeding|Bleeding Duration)|increased (?:Attack )?Damage against Bleeding Enemies/i,
 poison:/increased (?:Magnitude of Poison|Poison Duration)|Poisons you inflict deal Damage .* faster|Double the number of your Poisons/i,
 ignite:/increased (?:Ignite (?:Magnitude|Duration)|chance to Ignite|Magnitude of Ignite)/i,
 shock:/increased (?:chance to Shock|Magnitude of Shock|Shock Duration)/i,
 freeze:/increased Freeze (?:Buildup|Duration)/i,stun:/increased Stun Buildup|more Damage against Heavy Stunned Enemies/i,
 impale:/increased (?:Impale Magnitude|Magnitude of Impales)|apply \+\d+ Maximum Impales|chance to extract an additional Impale|Hits with Empowered Attacks Impale/i,
 'armour-break':/Break \d+% increased Armour|increased (?:Armour Break Duration|effect of Fully Broken Armour)|increased Critical Damage Bonus against Enemies with Fully Broken Armour|Projectiles Pierce enemies with Fully Broken Armour|Break Enemy Armour to below 0|Break Armour equal to \d+% of Hit Damage dealt/i,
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
 if(/Lightning Skills/i.test(line)&&!effects.has('lightning'))return false
 if(/Plant Skills/i.test(line)&&!effects.has('plant'))return false
 if(/with One Handed Weapons/i.test(line)&&['활','육척봉','석궁','원시'].includes(weapon))return false
 if(/with Two Handed Weapons/i.test(line)&&['창','단검 및 덫'].includes(weapon))return false
 if(statPatterns.impale.test(line)){
  const effect=effects.get('impale')
  // Extraction can benefit an existing Impale, but does not inflict one.
  if(/extract an additional Impale/i.test(line)){
   if(effect?.mode!=='extract')return false
  }else if(effect?.mode)return false
  if(/per Necrotic Poison/i.test(line)&&!skill.facts?.some(s=>/\b(?:inflict|inflicts) (?:that many )?Necrotic Poisons?/i.test(s)))return false
  if(/you have extracted/i.test(line)&&effect?.supports?.some(id=>['Impale','Crystalline_Shards'].includes(id)))return false
 }
 if(effects.get('armour-break')?.mode==='benefit'&&/Break \d+% increased Armour|Break Enemy Armour to below 0|Break Armour equal to/i.test(line))return false
 if(/Ballistas/i.test(line)&&!skill.id.includes('Ballista'))return false
 if(/Shapeshift/i.test(line)&&!skill.tags.includes('형태 변환'))return false
 if(/One Handed|Dual Wielding|Equipped Shield/i.test(line)&&['활','육척봉','석궁','원시'].includes(weapon))return false
 if(/Two Handed Melee/i.test(line)&&!['철퇴','육척봉','검'].includes(weapon))return false
 if(/Skills that have consumed|Benefits from consuming|Skills that consume/i.test(line)){
  for(const key of ['frenzy','power','endurance'])if(statPatterns[key].test(line)&&!effects.get(key)?.conditional)return false
 }
 for(const [w,re] of Object.entries(weaponNames))if(w!==weapon&&re.test(line))return false
 for(const [tag,re] of Object.entries(requiredTags))if(!effects.has(tag)&&re.test(line))return false
 if(effects.has('minion')&&!requiredTags.minion.test(line)&&!(effects.has('companion')&&/Companions/i.test(line)))return false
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
const priority=new Set(tagCategories.filter(c=>['status','resources'].includes(c.id)).flatMap(c=>c.keys)
 .concat(['dot','aftershock','chain','pierce','fork']))
export function tagPassives(data,{role,tags=[],skill,weapon=skill?.groups[0],branch='',lockLines}={}){
 if(!skill||skill.unreviewed||!skill.groups.includes(weapon)||!Object.hasOwn(data.roles,role)||!tags.length)return []
 const effects=effectsFor(data,skill,lockLines)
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
