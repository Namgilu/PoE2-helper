import {equipmentInfo, uniqueFor} from './planner.js'
import {stats} from './guide.js'
import {uniqueBlocksSkill} from './unique-skills.js'
import {conflictsWithLock,lockLayout,mainChoices,shieldGroups} from './finder-lock.js'

// Character requirements and the level of an item base are separate inputs.
// Use affix data from this catalog, never a tier inferred from character level.
export const defenses={str:'방어도',dex:'회피',int:'에너지 보호막',str_dex:'방어도 + 회피',str_int:'방어도 + 보호막',dex_int:'회피 + 보호막',str_dex_int:'세 방어 혼합'}
const armor=new Set(['장갑','장화','갑옷','투구'])
const offHands={활:'화살통',마법봉:'집중구',셉터:'거대 방패',단검:'버클러',창:'버클러','한손 검':'타지','한손 철퇴':'거대 방패'}
const roles={Warrior:'str',Witch:'int',Sorceress:'int',Ranger:'dex',Huntress:'dex',Duelist:'str_dex',Monk:'dex_int',Mercenary:'str_dex',Druid:'str_int',Shadow:'dex_int'}
const elements=['화염','냉기','번개']
const attacks={물리:'PhysicalDamage',화염:'FireDamage',냉기:'ColdDamage',번개:'LightningDamage'}
export const statNames=[...stats,'힘','민첩','지능','정신력','정확도']
const attr=['힘','민첩','지능']
const statusFamily={생명력:'IncreasedLife',화염:'FireResistance',냉기:'ColdResistance',번개:'LightningResistance',카오스:'ChaosResistance',힘:'Strength',민첩:'Dexterity',지능:'Intelligence',정신력:'BaseSpirit'}
const aliases={bows:'활',crossbows:'쇠뇌',wands:'마법봉',sceptres:'셉터',staves:'지팡이',daggers:'단검',spears:'창',quarterstaves:'육척봉',traps:'덫',talismans:'부적',
 'one hand swords':'한손 검','two hand swords':'양손 검','one hand maces':'한손 철퇴','two hand maces':'양손 철퇴',
 'body armours':'갑옷',gloves:'장갑',boots:'장화',helmets:'투구',rings:'반지',amulets:'목걸이',belts:'허리띠',quivers:'화살통',bucklers:'버클러',foci:'집중구','tower shields':'거대 방패','crest shields':'문양 방패',targes:'타지',석궁:'쇠뇌'}
const num=x=>x!==''&&x!=null&&Number.isFinite(+x)
const normalize=s=>s.toLowerCase().trim().replace(/\s*\((implicit|crafted|enchant|고정|제작|고정 속성|각인)\)$/,'').replace(/\s+/g,' ')
const template=s=>normalize(s).replace(/\(\d+(?:\.\d+)?[–—-]\d+(?:\.\d+)?\)|\d+(?:\.\d+)?/g,'#').replace(/\s/g,'')

export function readGear(raw,items=[]){
 const text=raw.slice(0,12000),lines=text.split(/\r?\n/).map(normalize)
 const item=equipmentInfo(text),unique=uniqueFor(text,items)
 const group=unique?.group||aliases[item.slot?.toLowerCase()]||item.slot
 const values={...item.values},req={},seen=new Set(item.matched.map(normalize)),other=[]
 const add=(id,n)=>{values[id]=(values[id]||0)+Number(n)}
 const index=s=>({힘:9,민첩:10,지능:11,정신력:12,정확도:13,strength:9,dexterity:10,intelligence:11,spirit:12,'accuracy rating':13})[s]
 let inReq=false,ilvl
 for(const line of lines){
  if(!line||seen.has(line))continue
  if(/^-+$/.test(line)){inReq=false;continue}
  const lvl=line.match(/^(?:아이템 레벨|item level)\s*:\s*(\d+)/)
  if(lvl){ilvl=+lvl[1];continue}
  if(/^(요구\s*(?:사항|조건)|requirements?|requires)/.test(line))inReq=true
  else if(/[+-]\d/.test(line))inReq=false
  if(inReq||/^(?:힘|민첩|지능|str|dex|int|level|레벨)\s*:/.test(line)){
   for(const m of line.matchAll(/(레벨|level|힘|민첩|지능|strength|dexterity|intelligence|str|dex|int)\s*:?\s*(\d+)|(\d+)\s*(힘|민첩|지능|strength|dexterity|intelligence|str|dex|int)/g)){
    const name=m[1]||m[4]
    const key=({str:'힘',dex:'민첩',int:'지능',strength:'힘',dexterity:'민첩',intelligence:'지능',level:'레벨'})[name]||name
    req[key]=+(m[2]||m[3])
   }
   continue
  }
  let m
  if((m=line.match(/^(힘|민첩|지능|정신력|정확도)\s*([+-]\d+)$/)))add(index(m[1]),m[2])
  else if((m=line.match(/^([+-]\d+) to (strength|dexterity|intelligence|spirit|accuracy rating)$/)))add(index(m[2]),m[1])
  else if((m=line.match(/^모든 능력치\s*([+-]\d+)$/)||line.match(/^([+-]\d+) to all attributes$/)))for(const i of [9,10,11])add(i,m[1])
  else if((m=line.match(/^(화염|냉기|번개|카오스) 및 (화염|냉기|번개|카오스) 저항\s*([+-]\d+)%$/))){
   for(const el of [m[1],m[2]])add(statNames.indexOf(el+' 저항'),m[3])
  }else{
   if(/[+%~]|(?:증폭|감폭|획득|불가|추가|grants|adds|reduced)/.test(line))other.push(line)
   continue
  }
  seen.add(line)
 }
 if(unique){
  for(const m of unique.req.matchAll(/(\d+) (힘|민첩|지능)/g))req[m[2]]??=+m[1]
  req.레벨??=Number(unique.req.match(/레벨 (\d+)/)?.[1]||0)
 }
 return {group,values,req,ilvl,unique,dps:item.dps,rarity:item.rarity,other,lines,
  unknown:/^(?:미확인|확인 불가|unidentified)$/im.test(text),present:!!text.trim(),matched:seen.size}
}

export const statusStats=['화염','냉기','번개','카오스','생명력',...attr,'정신력']
const ids={화염:2,냉기:3,번개:4,카오스:5,생명력:0,힘:9,민첩:10,지능:11,정신력:12}
export function diagnoseGear(status={},requirements={},delta={}){
 return statusStats.flatMap(name=>{
  const current=status[name],goal=status['target'+name]
  const need=Math.max(num(goal)?+goal:0,requirements[name]||0)
  if(!num(current)||!num(goal)&&!num(requirements[name]))return []
  const value=+current+(delta[ids[name]]||0)
  return [{name,value,need,gap:Math.max(0,need-value),unit:[...elements,'카오스'].includes(name)?'%p':''}]
 })
}

// Read one complete stat line at a time. Don't flatten conditional text into
// guaranteed bonuses, and keep reversed rolls (e.g. "reduced") ordered.
function rollValues(line,high){
 const fixed=line.replace(/\((-?\d+)[—–](-?\d+)\)/g,(_,a,b)=>high?Math.max(+a,+b):Math.min(+a,+b))
  .replace(/^(화염|냉기|번개|카오스|모든 원소) 저항 (\d+)%$/,'$1 저항 +$2%')
 return readGear(fixed).values
}
export function uniquePreview(ctx,slot,item,current,status={}){
 const empty=reason=>({reason,changes:[],warnings:[]})
 if(!item?.type||item.partial||item.unreviewed||slot.group!==item.group||!ctx.data.items.includes(item))
  return empty('현재 자료에서 부위와 옵션을 확인할 수 없습니다.')
 const a=readGear(current,ctx.data.items)
 if(!a.present)return empty('비교할 현재 장비를 붙여넣으세요.')
 if(a.unknown||a.group&&a.group!==slot.group)return empty('현재 장비의 부위와 확인 상태를 확인하세요.')
 const warnings=[],changes=[],low={},high={}
 const req=readGear(item.name,ctx.data.items).req
 if(req.레벨>ctx.level)warnings.push('요구 레벨 '+req.레벨+' · 현재 착용 불가')
 if(!a.group)warnings.push('현재 장비의 아이템 종류를 직접 확인하세요.')
 if(a.unique&&a.unique.id!==item.id)warnings.push(a.unique.name+'의 고유 효과가 사라집니다.')
 for(const name of attr){
  if(!req[name]||!num(status[name]))continue
  const diff=req[name]-(+status[name]-(a.values[ids[name]]||0))
  if(diff>0)warnings.push('장착 전에 '+name+' '+diff+' 부족')
 }
 for(const line of item.stats){
  const lo=rollValues(line,false),hi=rollValues(line,true)
  for(const id of Object.keys(lo)){
   if(hi[id]==null)continue
   low[id]=(low[id]||0)+Math.min(lo[id],hi[id])
   high[id]=(high[id]||0)+Math.max(lo[id],hi[id])
  }
 }
 for(const [id,name] of statNames.entries()){
  if(low[id]==null&&a.values[id]==null)continue
  const from=a.values[id]||0,min=low[id]||0,max=high[id]||0
  changes.push({name,from,min,max,deltaMin:min-from,deltaMax:max-from,unit:id>=2&&id<=8?'%p':''})
  const key=statusStats.find(k=>ids[k]===id)
  if(!key||!num(status[key])||!num(status['target'+key]))continue
  const target=+status['target'+key],base=+status[key]-from
  if(base+min<target)warnings.push(key+(base+max<target?' 목표 미달 예상':' 수치에 따라 목표 미달 가능'))
 }
 if(!changes.length)return empty('단순 비교할 고정 수치가 없습니다. 상세 효과를 확인하세요.')
 return {reason:'',changes,warnings}
}
function matches(opt,piece){
 if(!piece.present||piece.unknown)return false
 const key=template(opt.text)
 const aliases={IncreasedLife:0,IncreasedMana:1,FireResistance:2,ColdResistance:3,LightningResistance:4,ChaosResistance:5,MovementVelocity:6,IncreasedAttackSpeed:7,IncreasedCastSpeed:8,Strength:9,Dexterity:10,Intelligence:11,BaseSpirit:12,IncreasedAccuracy:13}
 if(aliases[opt.family]!=null&&piece.values[aliases[opt.family]]>0&&!opt.text.includes('동료'))return true
 return piece.lines.some(line=>template(line)===key)
}

export function compareGear(ctx,slot,current,candidate,status={}){
 const a=readGear(current,ctx.data.items),b=readGear(candidate,ctx.data.items)
 const warnings=[],deltas={},changes=[]
 const wrong=[a,b].some(x=>x.group&&x.group!==slot.group)
 if(wrong)warnings.push(`선택한 부위는 ${slot.group}입니다. 두 장비의 아이템 종류를 확인하세요.`)
 if(a.unknown||b.unknown)warnings.push('미확인 장비는 확인한 뒤 비교하세요.')
 if(b.req.레벨>ctx.level)warnings.push(`후보 요구 레벨 ${b.req.레벨} · 현재 ${ctx.level}레벨`)
 const both=a.present&&b.present&&!wrong&&!a.unknown&&!b.unknown
 const check=piece=>slot.required.map(m=>({title:m.title,found:matches(m,piece)}))
 const hits=piece=>check(piece).filter(x=>x.found).length
 if(both){
  for(const [i,name] of statNames.entries()){
   if(a.values[i]==null&&b.values[i]==null)continue
   const d=(b.values[i]||0)-(a.values[i]||0)
   deltas[i]=d
   changes.push({name,from:a.values[i]||0,to:b.values[i]||0,delta:d,unit:i>=2&&i<=8?'%p':''})
  }
  if(a.dps!=null&&b.dps!=null)changes.push({name:'무기 물리 DPS',from:a.dps,to:b.dps,delta:b.dps-a.dps,unit:''})
  if(a.unique?.id!==b.unique?.id&&a.unique)warnings.push(`${a.unique.name}의 고유 효과를 잃습니다. 조건부 효과를 원문과 대조하세요.`)
  if(deltas[9]||deltas[11])warnings.push('힘과 지능에 따른 생명력·마나 변화도 게임에서 확인하세요.')
 }
 if(!wrong&&!b.unknown&&b.present)for(const name of attr){
  const need=b.req[name]
  if(!need)continue
  if(!num(status[name])){warnings.push(`후보 요구 ${name} ${need} · 보유 수치를 입력하세요.`);continue}
  // The replacement cannot enable itself with its own attribute modifiers.
  const have=+status[name]-(a.unknown?0:a.values[ids[name]]||0)
  if(have<need)warnings.push(`후보 착용 전 ${name} ${need-have} 부족 · 필요 ${need}`)
 }
 const gaps=diagnoseGear(status,{},deltas).filter(x=>x.gap>0)
 if(both)for(const x of gaps)warnings.push(`교체 후 ${x.name} 목표까지 ${x.gap}${x.unit} 부족 예상`)
 const caution=both&&(!a.group||!b.group)
 if(caution)warnings.push('장비 종류를 읽지 못했어요. 같은 부위인지 직접 확인하세요.')
 const ok=both&&[a,b].every(p=>p.matched||p.dps!=null||hits(p))
 const label=!a.present&&!b.present?'장비 입력 대기':wrong||a.unknown||b.unknown?'비교 보류':!both?'한쪽 장비만 입력됨':!ok?'비교할 수치 부족':warnings.length?'교체 전 확인':hits(b)>hits(a)?'후보에 필수 옵션이 더 많아요':hits(a)>hits(b)?'현재 장비에 필수 옵션이 더 많아요':'필수 옵션 수가 같아요'
 return {a,b,both,label,changes,warnings,checks:[check(a),check(b)]}
}

function context(ctx){
 const {skill}=ctx,t=new Set(skill.tags),family=ctx.weapon||skill.groups[0],source=skill.desc+' '+(skill.facts||[]).join(' ')
 const minion=t.has('소환수')&&!t.has('공격'),trap=t.has('덫'),spell=t.has('주문')&&!minion
 const special=/방패/.test(skill.desc)&&family==='철퇴'
 const mayAttack=t.has('공격')
 const allowed=mainChoices(skill,family)
 const mechanic=expr=>expr.test(source)
 const charges=['격분','권능','인내'].filter((type,i)=>mechanic(new RegExp(type+' 충전|'+['Frenzy','Power','Endurance'][i]+' Charge','i')))
 const ailments=['중독','점화','출혈'].filter(k=>t.has(k)||skill.desc.includes(k))
 // The poison condition of Toxic Pustule appears only in the subskill facts.
 if(!ailments.includes('중독')&&mechanic(/chance to Poison on Hit|damage from Poison|Poison damage taken/i))ailments.push('중독')
 return {t,source,minion,trap,spell,attack:mayAttack&&!special,shield:special,charges,allowed,family,
   ailments,focus:ctx.focus}
}
export function gearSlots(ctx,settings={}){
 const p=context(ctx)
 const item=ctx.lockedUnique&&ctx.data.items.find(i=>i.id===ctx.lockedUnique)
 const lock=item&&lockLayout(item,ctx.skill,p.family)
 const main=lock?.main||(p.allowed.includes(settings.main)?settings.main:p.allowed[0]),aux=lock?.off||offHands[main]
 const slots=[{id:'main',group:main,title:main,choices:lock?.main?[main]:p.allowed}]
 if(aux){
  const choices=lock?.off||['화살통','집중구'].includes(aux)?[aux]:[...shieldGroups]
  const group=choices.includes(settings.off)?settings.off:aux
  slots.push({id:'off',group,title:group,choices})
 }
 for(const group of ['투구','갑옷','장갑','장화','목걸이','반지','반지','허리띠']){
  if(lock&&group==='갑옷'&&item.stats.includes('상체 방어구 사용 불가'))continue
  const index=group==='반지'?1+slots.filter(s=>s.group==='반지').length:''
  const id=group+index
  if(lock&&id==='반지2'&&item.stats.includes('다른 반지 사용 불가'))continue
  const attrs=Object.keys(defenses).filter(k=>ctx.data.affixes?.[group+'_'+k])
  const def=armor.has(group)?attrs.includes(settings[id])?settings[id]:roles[ctx.role]||'dex':null
  slots.push({id,group,title:group+(index?' '+index:''),def,attrs})
 }
 if(lock)slots.find(slot=>slot.id===lock.slot).lockedItem=item
 return slots
}

// Give priority to the actual family of the public affix. The same family can
// have several distinct texts, for example fire-only vs all spell skill levels.
function priority(m,p,gaps,main){
 const f=m.family,t=m.text
 const choose=(score,reason)=>({score,reason})
 for(const gap of gaps){
  if(gap.gap>0&&statusFamily[gap.name]===f)return choose(140,`${gap.name} 목표까지 ${gap.gap}${gap.unit} 부족합니다.`)
 }
 if(f==='AdditionalChargeChance'&&p.charges.some(c=>t.includes(c+' 충전')))return choose(118,'충전을 처음 얻을 수단을 갖춘 뒤 추가 획득 확률을 보세요.')
 if(p.family==='활'&&!p.attack&&['IncreasedAccuracy','DamageWithWeaponTypeSkill','IncreasedAttackSpeed'].includes(f)){
  return choose(f==='DamageWithWeaponTypeSkill'?65:60,'이 효과는 징표나 버프와 연계하는 활 공격을 위해 비교하세요.')
 }
 if(f==='IncreaseSocketedGemLevel'){
  const tags=['주문','소환수','근접','투사체','덫',...elements,'물리','카오스'].filter(k=>t.includes(k))
  if(!tags.length||!tags.every(k=>p.t.has(k)))return null
  return choose(99,'해당 스킬 태그의 레벨을 올립니다. 소모 자원도 함께 확인하세요.')
 }
 const defense=p.focus==='survival'?40:0
 const attack=p.focus==='damage'||p.focus==='boss'?15:0
 const life={IncreasedLife:87,BaseLocalDefences:71,DefencesPercent:65,FireResistance:58,ColdResistance:58,LightningResistance:58,AllResistances:82,ChaosResistance:55,MovementVelocity:112,IncreasedShieldBlockPercentage:81}
 if(life[f])return choose(life[f]+defense,(f.endsWith('Resistance')||f==='AllResistances')?'현재 부족한 저항에 맞춰 선택하세요.':f==='MovementVelocity'?'위험한 공격을 피하고 위치를 바꾸기 쉬워집니다.':'주요 방어 수치와 생존 여유를 보완합니다.')
 if(p.shield&&['BaseLocalDefencesAndDefencePercent','ArmourAppliesToElementalDamage'].includes(f))return choose(89,'방패의 실제 방어 수치와 스킬 설명을 대조하세요.')
 if(p.trap&&['TrapCooldownRecoveryWeapon','TrapGlobalLimit'].includes(f))return choose(109,'덫을 다시 던지거나 동시에 유지할 수 있는 조건을 개선합니다.')
 if(p.minion){
  if(['LocalIncreasedSpiritPercent','AllDamage','MinionLife'].includes(f))return choose(f==='LocalIncreasedSpiritPercent'?106:100,'소환 유지나 동료·소환수에 직접 적용되는 표기를 우선합니다.')
  if(t.includes('동료')&&['IncreasedAttackSpeed','IncreasedCastSpeed'].includes(f))return choose(61,'소환수가 사용하는 공격 또는 주문과 일치하는지 확인하세요.')
 }
 if(p.spell){
  if(['WeaponCasterDamagePrefix','SpellDamage','SpellDamageAndMana'].includes(f))return choose((f==='SpellDamageAndMana'?76:100)+attack,'피해를 주는 주문에 유효합니다. 저주와 버프는 적용 범위를 확인하세요.')
  if(f==='IncreasedCastSpeed'&&!t.includes('동료'))return choose(86+attack,'직접 시전할 때 유용합니다. 마나 소모도 함께 비교하세요.')
  if(f==='SpellCriticalStrikeChanceIncrease')return choose(67,'치명타가 가능한 주문이라면 살펴보세요.')
 }
 if(p.attack){
  if(f==='AilmentEffect'&&p.ailments.length)return choose(108,p.ailments.join('·')+' 상태 이상을 실제로 유발할 때 비교하세요.')
  if(f==='LocalPhysicalDamagePercent'||f==='DamageWithWeaponTypeSkill')return choose(106+attack,'무기 자체의 물리 피해와 주력 스킬의 피해 방식을 확인하세요.')
  if(f==='IncreasedAttackSpeed'&&!t.includes('동료'))return choose(89+attack,'공격 빈도가 늘어납니다. 재장전·재사용 대기시간은 별도로 보세요.')
  if(f==='IncreasedAccuracy')return choose(78,'적에게 자주 빗나간다면 정확도를 보완하세요.')
  if(f==='IncreasedWeaponElementalDamagePercent'&&elements.some(k=>p.t.has(k)))return choose(95+attack,'원소 피해를 주는 공격을 강화합니다.')
  for(const [name,family] of Object.entries(attacks))if(f===family&&!t.includes('동료')){
   if(!p.t.has(name)&&name!=='물리')continue
   return choose((p.t.has(name)?102:main?92:81)+attack,'상단 무기 피해와 실제 공격에 더해지는 수치를 함께 보세요.')
  }
  if(f==='CriticalStrikeChanceIncrease'||f==='CriticalStrikeMultiplier')return choose(63,'치명타를 충분히 낼 수 있는 빌드에서 확인하세요.')
 }
 if(f==='BaseSpirit')return choose(p.minion?113:69,'정신력 점유가 부족할 때 우선합니다.')
 if(['IncreasedMana','ManaRegeneration'].includes(f))return choose(p.spell?68:48,'마나가 부족해 스킬 사용이 끊기면 보완하세요.')
 if(f==='AllAttributes'||f==='Strength'||f==='Intelligence'||f==='Dexterity')return choose(33,'장착할 장비와 젬의 요구 능력치가 부족할 때 비교하세요.')
 if(['LifeRegeneration','IncreasedEnergyShield','BeltCharmDuration','EvasionRatingPercent','IncreasedPhysicalDamageReductionRating'].includes(f))return choose(32+defense,'방어 수단에 맞는 추가 선택지입니다.')
 return null
}

function rareOptions(pool,p,gaps,limit,main){
 const available=new Map()
 for(const row of pool){
  if(limit&&row.level>limit)continue
  const pref=priority(row,p,gaps,main)
  if(!pref)continue
  const key=row.family
  const prev=available.get(key)
  if(!prev||row.level>prev.level||row.level===prev.level&&pref.score>prev.score)available.set(key,{...row,...pref})
 }
 const sorted=[...available.values()].sort((a,b)=>b.score-a.score||a.level-b.level)
 // Don't suggest filling every suffix with unrelated resistances when none
 // were entered. Treat different element rolls as alternatives.
 let resisted=false
 const out=[]
 for(const row of sorted){
  if(/^(?:Cold|Lightning|Fire)Resistance$/.test(row.family)&&row.score<140){
   if(resisted)continue
   resisted=true
  }
  const title=({AdditionalChargeChance:p.charges.join('·')+' 충전 추가 획득 확률',LifeRegeneration:'초당 생명력 재생'})[row.family]||row.text.replace(/\([0-9.—–-]+\)|\d+(?:\.\d+)?/g,'').replace(/[-+%~]/g,'').replace(/\s+/g,' ').trim()
  out.push({...row,title})
 }
 return {required:out.slice(0,2),optional:out.slice(2,6)}
}


// Scores order comparisons within a single slot. No stat is treated as an
// unconditional DPS multiplier. Display each source line and risk explicitly.
function uniqueOption(item,p,ctx,gaps){
 if(uniqueBlocksSkill(item,ctx.skill))return null
 const rules=[]
 const want=(weight,pattern,why)=>rules.push({weight,pattern,why})
 for(const name of p.charges){
  want(145,new RegExp(name+' 충전 최대치 \\+'),'충전 수급이 안정적인 경우 더 많이 모을 수 있습니다. 이 효과 자체로는 충전되지 않아요.')
  want(140,new RegExp(name+' 충전 (?:\\d+개 )?획득'),'충전을 얻을 수 있는 조건을 확인하세요. 시신·처치가 필요한 효과는 보스전에서 끊길 수 있어요.')
 }
 for(const name of p.ailments)want(132,new RegExp(name+' (?:강도|지속시간|확률)|'+name+' 유발'),name+'을 실제로 유발할 수 있는지부터 확인하세요.')
 const plus='\\+'
 for(const {name,gap} of gaps){
  if(!gap)continue
  const label=ids[name]<=5&&ids[name]>=2?name+' 저항':name==='생명력'?'생명력 최대치':name
  want(120,new RegExp('^'+label+' '+plus),name+' 부족분을 보충하는 후보입니다. 실제 값과 기존 옵션 손실도 확인하세요.')
 }
 if(p.minion){
  want(110,/소환수 (?:스킬 레벨 \+|최대 생명력|피해|공격 속도)/,'소환수에 직접 적용되는 옵션을 먼저 확인하세요.')
  want(99,/^정신력 (?:\+|.*증가)/,'다른 점유 효과를 뺀 뒤 소환에 쓸 수 있는 양을 비교하세요.')
 }else if(p.attack){
  if(p.t.has('투사체')){
   want(92,/투사체.*(?:연쇄|분할)/,'여러 적을 상대할 때 검토하세요. 투사체 수만큼 단일 대상 피해가 늘지는 않습니다.')
   want(90,/투사체.*(?:명중 피해|스킬 레벨)/,'투사체의 명중 조건과 추가 피해의 적용 대상을 확인하세요.')
   if(item.group==='활')want(89,/화살통으로 받는 보너스/,'착용할 화살통의 옵션이 좋을 때 함께 비교하세요.')
  }
  if(p.trap)want(97,/덫/,'장착한 덫과 설명의 적용 조건을 확인하세요.')
  want(83,/^공격 속도 .*증가/,'공격 빈도를 늘릴 때 초당 자원 소모도 비교하세요.')
  want(78,/^(?:공격 시 )?물리 피해 .*(?:증가|추가)/,'물리 피해를 활용하는 공격일 때 무기 상단 수치를 비교하세요.')
  if(p.t.has('근접'))want(85,/근접 (?:공격|피해|스킬).*?(\+|증가)/,'근접 공격에 적용되는 조건을 확인하세요.')
 }else if(p.spell){
  want(90,/^(?:모든 주문 스킬 레벨 \+|주문 피해 .*증|시전 속도 .*증가)/,'직접 시전하는 주문에서 검토하세요. 마나 소모와 재사용 대기시간도 확인하세요.')
  want(62,/^마나 (최대치 \+|재생 속도 .*증가)/,'마나가 부족할 때 회복과 소모를 비교하세요.')
 }
 for(const element of elements)if(p.t.has(element)){
  want(87,new RegExp('^(?:모든 '+element+' 주문 스킬 레벨 \\+|'+element+' 피해 .*증가)'),element+' 피해의 실제 비중을 확인하세요.')
 }
 const protect=p.focus==='survival'?42:0
 want(72+protect,/^이동 속도 .*증가/,'위험한 공격을 피하거나 공격 위치를 바꿀 때 도움이 됩니다.')
 want(64+protect,/^(생명력 최대치|모든 원소 저항) \+/,'생존 옵션을 비교하고 장착 전후 부족한 저항을 확인하세요.')
 want(56+protect,/^(회피|에너지 보호막 최대치|방어도) [+(]/,'주 방어 수단과 일치할 때 검토하세요.')
 want(50,/^(?:힘|민첩|지능|정확도|모든 능력치) \+/,'장비와 젬의 요구치에 부족한 능력치를 확인하세요.')
 const warning=line=>/감폭|감소|잃|않|제거|대신|없|불가|못함|소모 시|저항 -|최대치 -|받는 .*피해 .*증가|적에게 .*부여|희생|할 수 없|사용 불가능|\(-\d|저주에 걸림|낮은 생명력 상태로 간주/.test(line)
 if(item.stats.some(t=>/\(Hidden\)|\[[-\d]+\]|^(?:플레이어가 )?\S+ 저주에 걸림/.test(t)))return null
 const matches=[]
 for(const rule of rules){
  const line=item.stats.find(t=>rule.pattern.test(t)&&(!warning(t)||rule.weight===140)&&!(p.attack&&t.includes('주문'))&&!(p.focus==='boss'&&/시신|처치/.test(t)))
  if(line)matches.push({...rule,line})
 }
 if(!matches.length)return null
 matches.sort((a,b)=>b.weight-a.weight)
 const top=matches[0]
 const lv=+(item.req.match(/레벨 (\d+)/)?.[1]||0)
 const caution=item.stats.filter(line=>warning(line)&&line!==top.line)
 if(/최대치.*충전|충전 최대치/.test(top.line)&&item.stats.some(t=>t.includes('충전 하나당 이동 속도')))caution.push('충전을 소모하면 그 수에 비례하던 이동 속도도 줄어듭니다.')
 if(/\(0—/.test(top.line))caution.push('가변 수치가 0일 수도 있습니다. 실제 옵션을 확인하세요.')
 if(item.stats.some(t=>t.includes('시신 소모')))caution.unshift('시신이 부족한 보스전에서 충전 획득이 불안정합니다.')
 const fallback=['활','쇠뇌','철퇴','단검','창','검','부적','육척봉','덫'].some(k=>item.group.includes(k))?
  '현재 무기의 실제 피해 범위와 초당 공격 횟수도 비교하세요.':
  /주문/.test(top.line)?'기존 주문 레벨과 시전 속도, 마나 소모를 비교하세요.':'기존 희귀 장비의 생명력·저항 손실과 장착 조건을 비교하세요.'
 return {item,lv,locked:lv>ctx.level,score:top.weight+Math.min(6,matches.length),reason:top.why,
   line:top.line,caution:caution.slice(0,2).join(' · ')||fallback}
}

export function gearPlan(ctx,settings={},status={}){
 const p=context(ctx),gaps=diagnoseGear(status)
 const slots=gearSlots(ctx,settings)
 const fixed=slots.find(s=>s.lockedItem)?.lockedItem
 const pools=new Map()
 for(const item of ctx.data.items){
  if(!item.type||item.partial||item.unreviewed)continue
  if(item===fixed||conflictsWithLock(fixed,item))continue
  if(!pools.has(item.group))pools.set(item.group,[])
  pools.get(item.group).push(item)
 }
 return slots.map(slot=>{
  if(slot.lockedItem)return {...slot,required:[],optional:[],rows:[],uniques:[]}
  const key=slot.group+(slot.def?'_'+slot.def:'')
  const raw=ctx.data.affixes?.[key]||[]
  const ilvl=settings.limits?.[slot.id]
  const options=rareOptions(raw,p,gaps,num(ilvl)?+ilvl:0,slot.id==='main')
  const uniques=(pools.get(slot.group)||[]).map(item=>uniqueOption(item,p,ctx,gaps)).filter(Boolean)
    .sort((a,b)=>Number(a.locked)-Number(b.locked)||b.score-a.score||a.lv-b.lv)
  return {...slot,...options,uniques:uniques.slice(0,3),rows:raw}
 })
}
