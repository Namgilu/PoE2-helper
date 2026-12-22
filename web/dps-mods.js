// Parse complete stat lines only. Scope, timing and local weapon rolls must be
// established before a number can enter the hit model.
const damage={physical:'phys',fire:'fire',cold:'cold',lightning:'lightning',chaos:'chaos',elemental:'elemental'}
const koType={물리:'physical',화염:'fire',냉기:'cold',번개:'lightning',카오스:'chaos',원소:'elemental'}
const elements=['fire','cold','lightning']
const afflict={poison:'poison',bleeding:'bleed',bleed:'bleed',ignite:'ignite'}
const weapons={활:'bows',석궁:'crossbows',쇠뇌:'crossbows',검:'swords',철퇴:'maces',창:'spears',육척봉:'quarterstaves',단검:'daggers',원시:'talismans',부적:'talismans','한손 철퇴':'maces','양손 철퇴':'maces','한손 검':'swords','양손 검':'swords'}
const effects=()=>({applied:[],skipped:[]})
const add=(obj,key,n)=>{obj[key]=(obj[key]||0)+Number(n)}
const append=(obj,key,val)=>{(obj[key]??=[]).push(val)}
const norm=s=>s.trim().toLowerCase().replace(/\s+/g,' ').replace(/[.]$/,'')
const dirs={increased:1,reduced:-1,more:1,less:-1}
const korean={증가:'increased',감소:'reduced',증폭:'more',감폭:'less'}
function scope(skill,weapon){
 const tags=new Set(skill?.tags||[])
 const has=k=>tags.has(k)
 const attack=has('공격'),spell=has('주문'),melee=has('근접'),projectile=has('투사체')
 const scopes={attack,spell,projectile:projectile&&!melee,melee:melee&&!projectile,area:has('효과 범위'),trap:has('덫'),totem:has('토템'),grenade:has('유탄'),hazard:has('위해 요소')}
 const w=weapon||skill?.groups?.[0]
 const type=w==='단검 및 덫'?(has('덫')?'traps':'daggers'):weapons[w]
 return {has,...scopes,scopes,type,two:['bows','crossbows','quarterstaves','talismans'].includes(type)||/^양손 /.test(w),one:/^한손 /.test(w)||['spears','daggers'].includes(type)}
}
function familyMatches(s,c){
 if(s==='two handed weapons')return c.attack&&c.two
 if(s==='one handed weapons')return c.attack&&c.one
 if(s==='two handed melee weapons')return c.attack&&c.two&&c.melee
 if(s==='plant skills')return c.has('식물')
 if(s==='lightning skills')return c.has('번개')
 if(s==='channeled skills'||s==='channelling skills')return c.has('집중 유지')
 return c.attack&&s===c.type
}
function addAilment(o,key,stat,n,multi=false){
 const target=((o.ailments??={})[key]??={})
 if(multi)append(target,stat+'More',n)
 else add(target,stat,n)
 return true
}
function typed(label,c){
 const parts=label.replace(/ with hits?$/,'').replace(/ hits? damage$/,' damage').replace(/^hit damage$/,'damage').split(' ')
 if(parts.pop()!=='damage')return null
 let types=[]
 for(const part of parts){
  if(part==='and')continue
  if(damage[part])types.push(damage[part])
  else if(!c.scopes[part])return null
 }
 return types.length?types:['inc']
}
function record(o,line,c){
 let s=norm(line),m
 if((m=s.match(/^(spells|attacks) (gain .+)$/))){
  if(m[1]==='spells'?!c.spell:!c.attack)return false
  s=m[2]
 }
 if((m=s.match(/^supported (spell skills?|attack skills?|skills?|attacks?|spells?) (.+)$/))){
  if(m[1].startsWith('attack')&&!c.attack||m[1].startsWith('spell')&&!c.spell)return false
  s=m[2].replace(/^(deal|have) /,'')
 }
 if((m=s.match(/^channelling skills deal (.+)$/))){
  if(!c.has('집중 유지'))return false
  s=m[1]
 }
 if((m=s.match(/^(.+) with (bows|crossbows|spears|daggers|swords|maces|quarterstaves|talismans|(?:one|two) handed (?:melee )?weapons|plant skills|lightning skills)$/))){
  if(!familyMatches(m[2],c))return false
  s=m[1]
 }
 if((m=s.match(/^(.+ damage) with attacks$/))){
  if(!c.attack)return false
  s=m[1]
 }
 if(/^(?:accuracy rating is doubled )?(?:never|cannot) deal critical hits$/.test(s)){
  append(o,'blocked','crit');return true
 }
 if((m=s.match(/^cannot (?:inflict )?(poison|bleeding|ignite|elemental ailments|freeze, shock or ignite)$/))){
  append(o,'blocked',afflict[m[1]]||'ignite');return true
 }
 if((m=s.match(/^(?:deal )?no (.+ damage)$/))){
  const ts=typed(m[1],c)
  if(!ts)return false
  for(const t of ts)for(const k of t==='elemental'?elements:[t==='inc'?'all':t])append(o,'blocked',k)
  return true
 }
 if((m=s.match(/^a cooldown of (\d+(?:\.\d+)?) seconds?$/))){
  o.cooldown=Math.max(o.cooldown||0,+m[1]);return true
 }
 if((m=s.match(/^(?:damage )?penetrates? (\d+(?:\.\d+)?)% (?:of enemy )?(elemental|fire|cold|lightning|chaos) resistances?$/))){
  for(const k of m[2]==='elemental'?elements:[m[2]])add(o.pen??={},k,m[1])
  return true
 }
 if((m=s.match(/^gain (\d+(?:\.\d+)?)% of damage as extra (physical|fire|cold|lightning|chaos) damage$/))){
  add(o.extra??={},damage[m[2]],m[1]);return true
 }
 if((m=s.match(/^\+(\d+(?:\.\d+)?)% to (?:global )?critical (hit chance|strike chance|damage bonus)$/))){
  add(o,m[2]==='damage bonus'?'critBonus':'critFlat',m[1]);return true
 }
 if((m=s.match(/^(\d+)% chance to (?:inflict )?(poison|ignite|bleed|bleeding) on hit$/))){
  return addAilment(o,afflict[m[2]],'chance',m[1])
 }
 if((m=s.match(/^targets can be affected by \+(\d+) poisons(?: from supported skills)? at the same time$/))){
  return addAilment(o,'poison','stacks',m[1])
 }
 m=s.match(/^(\d+(?:\.\d+)?)% (increased|reduced|more|less) (.+)$/)
 if(!m)return false
 const n=+m[1]*dirs[m[2]],multi=/more|less/.test(m[2])
 const mod=m[3].replace(/^global /,'')
 const put=(key,moreKey)=>{if(multi){if(!moreKey)return false;append(o,moreKey,n)}else add(o,key,n);return true}
 if(mod==='maximum physical hit damage'&&multi){append(o,'maxPhysMore',n);return true}
 if(mod==='skill speed'||mod==='attack and cast speed'||mod==='attack speed'&&c.attack||mod==='cast speed'&&c.spell)return put('speed','speedMore')
 if((m=mod.match(/^(?:(attack|spell) )?critical (?:hit|strike) chance$/))){
  return (!m[1]||c.scopes[m[1]])&&put('critInc','critMore')
 }
 if(mod==='critical damage bonus'||mod==='critical spell damage bonus'&&c.spell||mod==='critical damage bonus for attack damage'&&c.attack)return put('critBonusInc')
 if((m=mod.match(/^(poison|bleeding|ignite) (duration|magnitude)(?: on enemies)?$/)))return addAilment(o,afflict[m[1]],m[2],n,multi)
 if((m=mod.match(/^magnitude of (poison|bleeding|ignite)(?: you inflict| inflicted with supported skills)?$/)))return addAilment(o,afflict[m[1]],'magnitude',n,multi)
 if(mod==='magnitude of damaging ailments you inflict'){
  for(const k of ['poison','bleed','ignite'])addAilment(o,k,'magnitude',n,multi)
  return true
 }
 const types=typed(mod,c)
 if(!types)return false
 for(const key of types){
  if(!multi)add(o,key,n)
  else if(key==='inc')append(o,'more',n)
  else append(o.moreByType??={},key,n)
 }
 return true
}

function classify(o,line,original,c){
 if(record(o,line,c))o.applied.push(original)
 else o.skipped.push('조건·대상 또는 계산 범위 확인 필요 · '+original)
}
export function nodeMods(node,skill,weapon){
 const o=effects(),c=scope(skill,weapon)
 // The localized strings may have a different order than the stat table.
 // Prefer English evidence when two Korean lines have the same values.
 const key=t=>(t.match(/[-+]?\d+(?:\.\d+)?%?/g)||[]).sort().join('|')
 for(const line of node?.stats||[]){
  if(node.unreviewed){o.skipped.push('패치 후 재확인 필요 · '+line);continue}
  const matches=(node.ko||[]).filter(t=>key(t)===key(line))
  const label=matches.length===1?matches[0]:matches.find(t=>translate(norm(t))===norm(line))
  classify(o,line,label||line,c)
 }
 return o
}
// Only apply a stance/buff for the explicitly selected scenario. Never infer
// charge uptime from a skill consuming charges or from reservation alone.
function spiritLine(id,line,c,opts){
 let m
 switch(id){
  case 'War_Banner':
   if(!opts.banner||!c.attack)return ''
   return line.replace(/^(?:War Banner · )?Aura grants /i,'')
  case 'Charge_Regulation':
   if(opts.power&&/ while you have a Power Charge$/i.test(line))return line.replace(/ while you have a Power Charge$/i,'')
   if(opts.frenzy&&/ while you have a Frenzy Charge$/i.test(line))return line.replace(/ while you have a Frenzy Charge$/i,'')
   return ''
  case 'Elemental_Conflux':
   if(!elements.includes(opts.conflux))return ''
   m=line.match(/^Buff grants (\d+(?:\.\d+)?)% more damage with the affected Element$/i)
   return m?m[1]+'% more '+opts.conflux+' damage':''
  case 'Archmage':
   m=line.match(/^Non-Channelling Spells Gain (\d+(?:\.\d+)?)% of Damage as extra Lightning damage for each (\d+) maximum Mana you have$/i)
   if(!m||!c.spell||c.has('집중 유지')||!(+m[2]>0&&+opts.maxMana>=+m[2]&&Number.isFinite(+opts.maxMana)))return ''
   return 'gain '+(+m[1]*Math.floor(+opts.maxMana/+m[2]))+'% of damage as extra lightning damage'
  case 'Attrition':
   m=line.match(/^You deal (\d+)% more Hit damage to Rare and Unique enemies for every (\d+) seconds? they have ever been in your Presence, up to (\d+)%$/i)
   if(!m||!(+m[2]>0&&+opts.presence>=+m[2]&&Number.isFinite(+opts.presence)))return ''
   return Math.min(+m[3],+m[1]*Math.floor(+opts.presence/+m[2]))+'% more hit damage'
  default:return line
 }
}
export function gemMods(gem,skill,weapon,gemLevel,opts={}){
 const o=effects(),c=scope(skill,weapon)
 if(gem?.unreviewed){o.skipped.push('패치 후 젬 효과 재확인 필요');return o}
 const hasTable=Array.isArray(gem?.staticLines)||Array.isArray(gem?.modLines)
 const rows=hasTable?[...(gem.staticLines||[]),...(gem.modLines?.[gemLevel-1]||[])]:[...(gem?.facts||[])]
 if(gem?.id==='War_Banner'&&!rows.some(t=>/Aura grants /i.test(t))){
  rows.push(...(gem.facts||[]).filter(t=>/^War Banner · Aura grants /i.test(t)))
 }
 if(rows.some(t=>/^Supported Skills (?:become usable after|require .+ to use)/i.test(t))){
  o.skipped.push(...rows.map(t=>'이동·연계 등 사용 조건을 자동으로 확인할 수 없습니다 · '+t))
  return o
 }
 for(const original of new Set(rows)){
  const clean=original.replace(/^젬 20레벨 예시 · /, '')
  if(clean!==original&&+gemLevel!==20||clean.includes(' · ')&&gem.id!=='War_Banner'){
   o.skipped.push('다른 레벨 또는 별도 스킬 효과 · '+original);continue
  }
  const line=spiritLine(gem.id,clean,c,opts)
  if(!line)o.skipped.push('발동 조건·적용 범위 확인 필요 · '+original)
  else classify(o,line,original===line?line:original+' → '+line,c)
 }
 if(gem?.modLines?.length&&!gem.modLines[gemLevel-1])o.skipped.push('선택 레벨의 수치 자료 없음')
 if(!o.skipped.length&&!o.applied.length)o.skipped.push('직접 적용할 수치 자료 없음')
 return o
}


const qualifiers={
 '피해':'damage','명중 피해':'hit damage','공격 피해':'attack damage','주문 피해':'spell damage','투사체 피해':'projectile damage',
 '근접 피해':'melee damage','범위 피해':'area damage','효과 범위 피해':'area damage','활 스킬로 주는 피해':'damage with bows',
 '공격 스킬의 원소 피해':'elemental damage with attacks','공격 시 원소 피해':'elemental damage with attacks',
 '공격 속도':'attack speed','시전 속도':'cast speed','스킬 속도':'skill speed','공격 및 시전 속도':'attack and cast speed',
 '치명타 명중 확률':'critical hit chance','치명타 확률':'critical hit chance','공격 치명타 명중 확률':'attack critical hit chance','주문 치명타 명중 확률':'spell critical hit chance',
 '치명타 피해 보너스':'critical damage bonus','주문 치명타 피해 보너스':'critical spell damage bonus','공격 피해의 치명타 피해 보너스':'critical damage bonus for attack damage',
 '플레이어가 유발하는 피해를 주는 상태 이상의 강도':'magnitude of damaging ailments you inflict',
 '플레이어가 유발하는 중독의 강도':'magnitude of poison you inflict','중독 지속시간':'poison duration','점화 지속시간':'ignite duration','출혈 지속시간':'bleeding duration'
}
function translate(s){
 let m=s.match(/^(.+?) (\d+(?:\.\d+)?)% (증가|감소|증폭|감폭)$/)
 if(m){
  const kind=m[1].replace(/^(물리|화염|냉기|번개|카오스|원소) 피해$/,(_,t)=>koType[t]+' damage')
  return m[2]+'% '+korean[m[3]]+' '+(qualifiers[kind]||kind)
 }
 if((m=s.match(/^(치명타 (?:명중 )?확률|치명타 피해 보너스) \+(\d+(?:\.\d+)?)%$/)))return '+'+m[2]+'% to '+qualifiers[m[1]]
 if((m=s.match(/^피해의 (\d+(?:\.\d+)?)%를 추가 (물리|화염|냉기|번개|카오스) 피해로 획득$/)))return 'gain '+m[1]+'% of damage as extra '+koType[m[2]]+' damage'
 if((m=s.match(/^피해가 (?:적의 )?(화염|냉기|번개|카오스|원소) 저항(?:의)? (\d+)% 관통$/)))return 'damage penetrates '+m[2]+'% '+koType[m[1]]+' resistance'
 if((m=s.match(/^명중 시 (\d+)%의 확률로 (중독|출혈|점화) 유발$/)))return m[1]+'% chance to '+({중독:'poison',출혈:'bleed',점화:'ignite'})[m[2]]+' on hit'
 if(s==='대상이 동시에 영향을 받을 수 있는 플레이어의 중독 효과 개수 +1')return 'targets can be affected by +1 poisons at the same time'
 if(s==='치명타 명중 불가'||s==='치명타를 가할 수 없음')return 'cannot deal critical hits'
 return s
}
const weaponNames=/^(?:bows?|crossbows?|quartersta(?:ff|ves)|wands?|sceptres?|sta(?:ff|ves)|daggers?|talismans?|spears?|traps?|(?:one|two)[ -]hand(?:ed)? (?:swords?|maces?)|활|쇠뇌|석궁|육척봉|마법봉|셉터|지팡이|(?:한손 |양손 )?(?:검|철퇴)|단검|창|덫|부적)$/
const localWeapon=/^(?:(?:\d+(?:\.\d+)?)% (?:increased|reduced|more|less) (?:physical damage|attack speed|critical (?:strike|hit) chance)|\+\d+(?:\.\d+)?% to critical (?:hit|strike) chance)$/
function addedDamage(s){
 let m=s.match(/^(?:(공격|주문) 시 )?(물리|화염|냉기|번개|카오스) 피해 (\d+)\s*[-~—–]\s*(\d+) 추가$/)
 if(m)return [m[1]==='공격'?'attack':m[1]==='주문'?'spell':'',damage[koType[m[2]]],+m[3],+m[4]]
 m=s.match(/^adds (\d+)\s*(?:to|[-~—–])\s*(\d+) (physical|fire|cold|lightning|chaos) damage(?: to (attack|spell)s)?$/)
 if(m)return [m[4]||'',damage[m[3]],+m[1],+m[2]]
 return null
}
const skipInfo=/^(?:아이템 (?:종류|유형|희귀도|레벨)|등급|희귀도|요구 ?사항|요구 ?조건|레벨|item class|item level|rarity|requirements?|requires|level|str|dex|int|힘|민첩|지능|홈|sockets|퀄리티|quality)\s*:/
export function itemStats(text,skill){
 const lines=String(text||'').slice(0,24000).split(/\r?\n/).map(l=>l.trim()).filter(Boolean)
 const c=scope(skill),o=effects(),base={}
 const r={base,isWeapon:false,mods:o}
 const rows=lines.map(l=>norm(l).replace(/\s*\((?:augmented|implicit|crafted|enchant|rune|강화|강화됨|증강|증강됨|고정|제작|고정 속성|각인|룬)\)$/,''))
 const itemType=rows.find(s=>/^(?:아이템 종류|아이템 유형|item class)\s*:/.test(s))?.split(':')[1]?.trim()
 r.isWeapon=weaponNames.test(itemType||'')||rows.some(s=>/^(?:attacks per second|초당 공격 횟수|physical damage|물리 피해)\s*:/.test(s))
 if(c.attack&&skill.groups?.length===1&&weaponNames.test(itemType||'')){
  const expected=({활:/^(?:활|bows?)$/,석궁:/^(?:쇠뇌|석궁|crossbows?)$/,창:/^(?:창|spears?)$/,육척봉:/^(?:육척봉|quartersta(?:ff|ves))$/})[skill.groups[0]]
  if(expected&&!expected.test(itemType)){
   r.incompatible=true
   o.skipped.push('선택 스킬의 무기 계열과 일치하지 않습니다 · '+itemType)
   return r
  }
 }
 if(rows.some(s=>/^(?:미확인|확인 불가|unidentified)$/.test(s))){
  o.skipped.push('미확인 장비는 계산에서 제외합니다.');return r
 }
 for(const [i,s] of rows.entries()){
  if(skipInfo.test(s)||/^-+$/.test(s))continue
  const line=lines[i]
  if(/\d{12}/.test(s)){o.skipped.push('수치 범위 확인 필요 · '+line);continue}
  let m
  if((m=s.match(/^(physical|fire|cold|lightning|chaos|물리|화염|냉기|번개|카오스) (?:damage|피해)\s*:\s*(\d+)\s*[-~—–]\s*(\d+)$/))){
   const key=damage[koType[m[1]]||m[1]]
   if(+m[2]>+m[3]||base[key]||!r.isWeapon)o.skipped.push('무기 피해 범위 확인 필요 · '+line)
   else {base[key]=[+m[2],+m[3]];o.applied.push(line)}
   continue
  }
  if((m=s.match(/^(attacks per second|초당 공격 횟수|critical (?:strike|hit) chance|치명타 (?:명중 )?확률)\s*:\s*(\d+(?:\.\d+)?)(%?)$/))){
   const key=/^attacks|^초당/.test(m[1])?'rate':'crit'
   if(!r.isWeapon||r[key]!=null||key==='crit'&&(!m[3]||+m[2]>100)||key==='rate'&&(m[3]||!+m[2]))o.skipped.push('무기 표기 확인 필요 · '+line)
   else {r[key]=+m[2];o.applied.push(line)}
   continue
  }
  if(/^(?:elemental damage|원소 피해)\s*:/.test(s)){
   o.skipped.push('원소 종류를 구분할 수 없습니다. 각 원소 피해를 직접 입력하세요 · '+line);continue
  }
  const value=translate(s)
  const flat=addedDamage(s)
  if(r.isWeapon&&(localWeapon.test(value)||flat&&!flat[0])){
   o.skipped.push('무기 상단 수치와 중복 방지 · '+line);continue
  }
  if(flat){
   const [scope,key,min,max]=flat
   if(!c.scopes[scope]||min>max)o.skipped.push('추가 피해의 대상·범위 확인 필요 · '+line)
   else{
    const pair=((o.added??={})[key]??=[0,0])
    pair[0]+=min;pair[1]+=max;o.applied.push(line)
   }
   continue
  }
  if(/[0-9%]|불가|않|없|never|cannot|deal no /.test(s))classify(o,value,line,c)
 }
 return r
}
