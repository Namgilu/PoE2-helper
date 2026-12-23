import {compareGear,gearPlan,gearSlots,readGear,statNames,diagnoseGear} from './gear-plan.js'
import {conflictsWithLock} from './finder-lock.js'
import {itemStats} from './dps-mods.js'
import {itemEfficiency} from './efficiency-item.js'
import {signed} from './planner.js'

// Do not echo arbitrary pasted text. Only a recognized equipment header,
// short item title, known catalog labels and parsed numeric values can escape.
const classHeader=/^(?:아이템\s*(?:종류|유형|분류|클래스)|item class)\s*:\s*(.+)$/i
const rarityHeader=/^(?:아이템\s*희귀도|희귀도|등급|rarity)\s*:\s*(일반|마법|희귀|고유|normal|magic|rare|unique)$/i
const separator=/^-{4,}$/
const safeName=/^[\p{L}\p{M}\d][\p{L}\p{M}\d ',’·.()\-]{0,69}$/u
const shields=['거대 방패','타지','문양 방패','버클러']
const aliases={bow:'활',crossbow:'쇠뇌',ring:'반지',amulet:'목걸이',belt:'허리띠',quiver:'화살통',helmet:'투구',wand:'마법봉',staff:'지팡이',sceptre:'셉터',scepters:'셉터',spear:'창',dagger:'단검',quarterstaff:'육척봉',focus:'집중구','body armour':'갑옷','body armors':'갑옷',신발:'장화','몸통 방어구':'갑옷'}
const focuses={survival:'생존 우선',boss:'보스전',damage:'피해 우선',balanced:'균형'}
const attr=['힘','민첩','지능']
const defense=['생명력 최대치','화염 저항','냉기 저항','번개 저항','카오스 저항','이동 속도']
const finite=x=>x!=null&&x!==''&&Number.isFinite(+x)
const eq=(x,y)=>x?.toLowerCase()===y?.toLowerCase()

function parseCopy(raw,items){
 if(typeof raw!=='string'||raw.length>12000||/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]|\d{10}/.test(raw))return null
 const rows=raw.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 if(!rows.length||rows.some(s=>s.length>600))return null
 const type=rows[0].match(classHeader)?.[1]?.toLowerCase()
 const r=rows[type?1:0]?.match(rarityHeader)?.[1]?.toLowerCase()
 const sep=rows.findIndex(s=>separator.test(s))
 if(!r||sep<0||sep===rows.length-1||rows.slice(type?2:1).some(t=>classHeader.test(t)||rarityHeader.test(t)))return null
 const names=rows.slice(type?2:1,sep)
 if(!names.length||names.length>2||names.some(t=>!safeName.test(t)))return null
 const rarity=({normal:'일반',magic:'마법',rare:'희귀',unique:'고유'})[r]||r
 const bases=items.filter(x=>!x.type&&(eq(x.name,names.at(-1))||eq(x.en,names.at(-1))))
 const unique=rarity==='고유'?items.find(x=>x.type&&(eq(x.name,names[0])||eq(x.en,names[0]))):null
 const inferred=unique?.group||(bases.length===1?bases[0].group:null)
 // A generic shield type cannot distinguish the four possible shield groups.
 const key=type?.replace(/^(one|two)[ -]handed /,'$1 hand ')
 const group=!key?inferred:/^(방패|shields?)$/.test(key)?shields.includes(inferred)?inferred:null:
  Object.hasOwn(aliases,key)?aliases[key]:readGear('Item Class: '+key).group
 if(!group||!items.some(x=>x.group===group)||unique&&unique.group!==group||bases.length&&!bases.some(x=>x.group===group))return null
 const body=rows.slice(sep+1).flatMap(line=>{
  const res=line.match(/^([+-]\d+)% to (Fire|Cold|Lightning|Chaos) and (Fire|Cold|Lightning|Chaos) Resistances$/i)
  if(res&&!eq(res[2],res[3]))return [res[2],res[3]].map(x=>res[1]+'% to '+x+' Resistance')
  return [line]
 })
 const text=['아이템 종류: '+group,'희귀도: '+rarity,...names,'--------',...body].join('\n')
 const gear=readGear(text,unique?[unique]:[])
 const title=unique?.name||(/^[가-힣]/.test(names[0])?names[0]:bases[0]?.name)||rarity+' '+group
 const locked=body.some(s=>/^(?:타락|타락함|복제본|복제됨|corrupted|mirrored)$/i.test(s))
 // Refuse partial or duplicated weapon fields instead of guessing a DPS.
 const fields=pattern=>body.filter(x=>pattern.test(x))
 const pd=fields(/^(?:물리 피해|physical damage)\s*:/i)
 const rates=fields(/^(?:초당 공격 횟수|attacks per second)\s*:/i)
 const clean=s=>s.replace(/\s*\((?:augmented|증강됨?|강화됨?)\)$/i,'')
 const malformed=pd.length>1||rates.length>1||pd.length&&rates.length&&!(gear.dps>0)
  ||pd.some(line=>!/^.+:\s*\d+\s*[-~—–]\s*\d+$/.test(clean(line)))
  ||rates.some(line=>!/^.+:\s*\d+(?:\.\d+)?$/.test(clean(line)))
 return {text,title,group,gear,rarity,unique,locked,malformed,body,names}
}

// A comparison lesson or a candidate-only sample must not replace the
// player's currently equipped item. Keep the normalized text with the caller.
export function pinnableItem(text,items){
 if(!Array.isArray(items))return null
 const copy=parseCopy(text,items)
 if(!copy||copy.gear.unknown||copy.malformed)return null
 if(copy.names.some(x=>/^(?:연습용 |연습 무기|(?:교체 )?후보(?: |$)|예시(?: |$)|practice\b|candidate\b|example\b|sample\b)/i.test(x)))return null
 if(copy.body.some(t=>/[<>]|https?:\/\//i.test(t)))return null
 const {group,title,gear,body}=copy
 const armour=body.some(t=>/^(?:방어도|회피(?: 수치)?|에너지 보호막|막기 확률|armou?r|evasion rating|energy shield|block chance)\s*:\s*\d+/i.test(t))
 const weapon=body.some(t=>/^(?:초당 공격 횟수|attacks per second)\s*:\s*\d/i.test(t))
 if(['활','쇠뇌','창','육척봉','단검','한손 검','양손 검','한손 철퇴','양손 철퇴'].includes(group)&&!weapon)return null
 if(weapon&&['장화','투구','갑옷','장갑','화살통','반지','목걸이','허리띠','집중구',...shields].includes(group))return null
 if(weapon&&!(gear.dps>0)&&!body.some(t=>/^(?:(?:화염|냉기|번개|카오스|원소) 피해|(?:fire|cold|lightning|chaos|elemental) damage)\s*:\s*\d+\s*[-~–—]\s*\d+/i.test(t)))return null
 if(!gear.matched&&!weapon&&!armour){
  const probe=itemStats(copy.text,{tags:['공격','주문']})
  if(!probe.mods.applied.some(t=>!t.includes(':')))return null
 }
 return {group,title,text:copy.text}
}

function chooseSlot(ctx,settings,group){
 const local={...settings}
 const [main]=gearSlots(ctx,local)
 if(main.choices?.includes(group))local.main=group
 if(shields.includes(group))local.off=group
 const slots=gearPlan(ctx,local,ctx.status).filter(s=>s.group===group)
 return slots.find(s=>!s.lockedItem)||slots[0]
}
function physicalLine(v,old){
 if(!(v>0))return ''
 const change=old>0?old+' → '+v+' ('+signed(v-old)+', '+signed((v-old)*100/old)+'%)':v
 return '무기 물리 DPS '+change+' · 최종 스킬 피해는 별도 계산'
}
function condition(ctx,b,mods){
 const s=b.body.filter(t=>!t.includes(':')).join('\n')
 const negative=mods.more?.find(x=>x<0)
 if(negative)return '피해 '+(-negative)+'% 감폭 옵션도 함께 확인하세요.'
 if(ctx.focus==='boss'&&/처치 시|시신 소모|on kill|when you kill|consum.*corpse/i.test(s))
  return '단독 보스전에서는 처치·시신 조건이 끊길 수 있어요.'
 if(ctx.skill.id==='Spiral_Volley'&&/격분 충전|frenzy charge/i.test(s))
  return '격분 충전의 첫 수급 수단과 소모 조건을 확인하세요.'
 if(ctx.skill.id==='Toxic_Domain'&&/중독|poison/i.test(s))
  return '영역 안에서 투사체 공격을 명중시키고 중독을 유지하세요.'
 if(b.rarity==='고유')return b.unique&&!b.unique.partial&&!b.unique.unreviewed?
  '고유 효과의 발동 조건과 불이익을 원문에서 확인하세요.':'고유 효과 자료가 불완전해 원문 확인이 필요합니다.'
 if(b.locked)return '타락·복제 상태입니다. 제작 제한을 확인하세요.'
 if(/(?:하는 동안|인 경우|마다|하나당|처치 시|while | if | per | on kill)/i.test(s))return '조건부 효과는 실제 발동할 때만 적용됩니다.'
 return ''
}
function fitLabels(ctx,b,mods,checks){
 const list=checks.filter(x=>x.found).map(x=>x.title)
 const v=b.gear.values
 if(ctx.focus==='survival')for(const id of [0,2,3,4,5,6])if(v[id]>0)list.push(statNames[id])
 if(mods.inc>0||mods.more?.some(x=>x>0))list.push(ctx.skill.tags.includes('주문')?'주문 피해':'피해 증가')
 if(mods.speed>0)list.push(ctx.skill.tags.includes('주문')?'시전 속도':'공격 속도')
 if(mods.added&&ctx.skill.tags.includes('공격'))list.push('공격 추가 피해')
 for(const [key,name] of Object.entries({phys:'물리',fire:'화염',cold:'냉기',lightning:'번개',chaos:'카오스'})){
  if(ctx.skill.tags.includes(name)&&mods[key]>0)list.push(name+' 피해')
 }
 for(const id of [0,2,3,4,5,6,12])if(v[id]>0)list.push(statNames[id])
 return [...new Set(list)].slice(0,3)
}
const showChange=x=>x.name+' '+signed(x.delta)+x.unit
const short=(lines,n=3)=>lines.slice(0,n).join(' · ')+(lines.length>n?' 외 '+(lines.length-n)+'개':'')

export function assessItem(text,{data,profile,skill,currentForSlot,compareWeapons,getEfficiencyModel,status={},settings={}}={}){
 if(!Array.isArray(data?.items)||!skill?.groups?.length||!skill.tags)return null
 const b=parseCopy(text,data.items)
 if(!b)return null
 const {title,group,gear}=b
 const build=profile?.build||{}
 const weapon=skill.groups.includes(build.weapon)?build.weapon:skill.groups[0]
 const focus=Object.hasOwn(focuses,build.focus)?build.focus:'balanced'
 const ctx={data,skill,role:profile?.role,level:+profile?.level||1,weapon,focus,status,lockedUnique:profile?.lockedUnique}
 const summary=skill.name+' · '+group+' · '+focuses[focus]
 const result=(verdict,tone,...lines)=>({title,group,verdict,tone,lines:[summary,...lines.filter(Boolean)].slice(0,4)})
 if(gear.unknown)return result('미확인 장비입니다','warn','먼저 아이템을 확인하세요.','옵션과 교체 비교를 보류했습니다.')
 if(b.malformed)return result('무기 표기 확인 필요','warn','물리 피해와 초당 공격 횟수를 읽지 못했습니다.','장비 하나의 설명을 다시 복사하세요.')
 if(skill.unreviewed)return result('패치 후 스킬 확인 필요','warn','현재 스킬이 재검토 대상입니다.','장비 효과와 조건을 직접 대조하세요.')
 const slot=chooseSlot(ctx,settings,group)
 const fixed=ctx.lockedUnique&&gearSlots(ctx,settings).find(s=>s.lockedItem)?.lockedItem
 if(slot?.lockedItem||conflictsWithLock(fixed,b.unique||{group,stats:[]}))
  return result('고정한 고유 아이템이 있어요','warn','현재 빌드에서 고정을 해제한 뒤 비교하세요.')
 if(!slot)return result('현재 장비 조합과 맞지 않아요','warn','선택한 계열은 '+weapon+'이며 주 무기는 '+gearSlots(ctx,settings)[0].group+'입니다.','젬의 무기 제한과 보조 장비 조합을 확인하세요.')
 const requirements=attr.filter(k=>gear.req[k]).map(k=>k+' '+gear.req[k])
 if(gear.req.레벨>ctx.level)return result('레벨을 올린 뒤 비교하세요','warn','요구 레벨 '+gear.req.레벨+' · 현재 '+ctx.level+'레벨',
  requirements.length?'추가 요구치 · '+short(requirements):'현재는 장착할 수 없어요.')
 const raw=currentForSlot?.(group)||''
 const old=parseCopy(raw,data.items)
 const stats=itemStats(b.text,skill)
 const readable=gear.matched||gear.dps>0||stats.mods.applied.length
 const a=readable&&old?.group===group&&!old.gear.unknown&&!old.malformed&&
  (old.gear.matched||old.gear.dps>0||itemStats(old.text,skill).mods.applied.length)?old:null
 const comparison=compareGear({...ctx,data:{items:[a?.unique,b.unique].filter(Boolean)}},slot,a?.text||'',b.text,a?status:{})
 const weaponHit=slot.id==='main'&&skill.tags.includes('공격')&&!skill.damage?.shield
 const estimate=weaponHit&&a?compareWeapons?.(a.text,b.text):null
 const phys=weaponHit?physicalLine(gear.dps,a?.gear.dps):''
 const diff=comparison.changes.filter(x=>x.name!=='무기 물리 DPS'&&!(stats.isWeapon&&x.name==='공격 속도'))
 const losses=diff.filter(x=>x.delta<0)
 const gains=diff.filter(x=>x.delta>0)
 let otherDamage=''
 if(a){
  const prior=itemStats(a.text,skill).mods
  for(const [key,name] of [['inc','피해 증가'],['critInc','치명타 확률 증가'],['critBonus','치명타 피해 보너스']]){
   const delta=(stats.mods[key]||0)-(prior[key]||0)
   if(delta)(delta>0?gains:losses).push({name,delta,unit:'%p'})
  }
  const oldMore=prior.more||[],newMore=stats.mods.more||[]
  if(oldMore.length<=1&&newMore.length<=1){
   const delta=(newMore[0]||0)-(oldMore[0]||0)
   if(delta)(delta>0?gains:losses).push({name:'피해 증폭 옵션',delta,unit:'%p'})
  }
  if(weaponHit&&/^(?:원소|화염|냉기|번개|카오스) 피해\s*:|^(?:elemental|fire|cold|lightning|chaos) damage\s*:/im.test(b.text+'\n'+a.text))
   otherDamage='물리 외 무기 피해도 따로 대조하세요.'
 }
 const deltas=Object.fromEntries(diff.map(x=>[statNames.indexOf(x.name),x.delta]))
 const issues=comparison.warnings.filter(t=>/후보 착용 전/.test(t)).map(t=>t.replace('후보 ','').split(' · ')[0])
 if(a)for(const x of diagnoseGear(status,{},deltas)){
  const id=statNames.indexOf(['화염','냉기','번개','카오스'].includes(x.name)?x.name+' 저항':x.name==='생명력'?'생명력 최대치':x.name)
  if(x.gap>0&&deltas[id]<0)issues.push('교체 후 '+x.name+' '+x.gap+x.unit+' 부족 예상')
 }
 const missing=requirements.length&&(!a||attr.some(k=>gear.req[k]&&!finite(status[k])))
 const req=missing?'요구 '+short(requirements)+' · 착용 전 보유치 확인':''
 const uniqueLoss=a?.rarity==='고유'&&(!a.unique||a.unique.id!==b.unique?.id)
 const lossText=losses.map(showChange)
 if(uniqueLoss)lossText.unshift('기존 고유 효과')
 const risk=condition(ctx,b,stats.mods)||otherDamage
 const fit=fitLabels(ctx,b,stats.mods,comparison.checks[1])
 const prior=fit.length?'유효 옵션 · '+short(fit):''
 const gain=gains.length?'표기상 상승 · '+short(gains.map(showChange)):''
 const lost=lossText.length?'교체 시 손실 · '+short(lossText):''
 const dispute=issues.length?short(issues):''
 const compareNote=a?'':raw?'현재 장비의 부위·확인 상태를 점검하세요.':'현재 장비를 등록하면 교체 차이를 비교합니다.'
 const damageDelta=estimate?.delta??(phys&&a?.gear.dps?gear.dps-a.gear.dps:0)
 const good=damageDelta>0&&focus!=='survival'||gains.some(x=>defense.includes(x.name)||x.name==='정신력'||focus!=='survival'&&
  (x.name.startsWith('피해')||skill.tags.includes('공격')&&['공격 속도','정확도'].includes(x.name)||skill.tags.includes('주문')&&x.name==='시전 속도'))
 const measured=phys||gain||prior
 let verdict='주요 옵션을 직접 확인하세요',tone='neutral'
 if(dispute){verdict='착용 조건과 부족 수치를 확인하세요';tone='warn'}
 else if(lost||damageDelta<0){verdict='교체 전 손실을 확인하세요';tone='warn'}
 else if(b.rarity==='고유'||b.locked||risk){verdict='특수 효과를 확인하고 비교하세요';tone='warn'}
 else if(a&&good&&!missing){verdict='교체 후보로 살펴보세요';tone='good'}
 else if(measured)verdict=a?'장비 옵션을 비교해 보세요':'보관 후 현재 장비와 비교하세요'
 const damage=estimate?[estimate.line,phys.split(' · ')[0]]:[phys]
 const details=[dispute,lost,...damage,risk,req,gain,prior,compareNote].filter(Boolean)
 if(!measured&&!lost)details.push('인식된 주력 옵션이 적어 판단을 보류합니다.')
 if(details.length<2)details.push('인식한 고정 옵션만 비교합니다. 조건부 효과를 대조하세요.')
 const report=result(verdict,tone,...details)
 if(getEfficiencyModel)report.efficiency=itemEfficiency(b.text,{skill,getEfficiencyModel})
 return report
}
