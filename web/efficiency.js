import {calculateDPS,changePct} from './dps.js'

// Input is the same pre-conversion baseline used by DPS verification. Every
// option is an independent addition to that build, never a second copy of an
// affix that is already included in a weapon's displayed values.
const percent=label=>({label,unit:'%'})
const points=label=>({label,unit:'pp'})
const flat=label=>({label,unit:'flat',attackOnly:true})
const local=label=>({...percent(label),attackOnly:true,local:true})
export const stats={
 localPhys:local('무기 자체 물리 피해 증가'),
 localFlat:{...flat('무기 자체 물리 피해 추가'),local:true},
 localSpeed:local('무기 자체 공격 속도 증가'),
 localCrit:local('무기 자체 치명타 확률 증가'),
 physFlat:flat('공격 시 물리 피해 추가'),
 fireFlat:flat('공격 시 화염 피해 추가'),
 coldFlat:flat('공격 시 냉기 피해 추가'),
 lightningFlat:flat('공격 시 번개 피해 추가'),
 chaosFlat:flat('공격 시 카오스 피해 추가'),
 physInc:percent('물리 피해 증가 (전환 후)'),
 fireInc:percent('화염 피해 증가'),
 coldInc:percent('냉기 피해 증가'),
 lightningInc:percent('번개 피해 증가'),
 chaosInc:percent('카오스 피해 증가'),
 elemental:percent('원소 피해 증가'),
 inc:percent('전체 피해 증가'),
 more:percent('전체 피해 증폭'),
 speed:percent('공격·시전 속도 증가'),
 critFlat:points('기본 치명타 확률 추가'),
 critInc:percent('치명타 확률 증가'),
 critBonus:points('치명타 피해 보너스 추가'),
 critBonusInc:percent('치명타 피해 보너스 증가'),
 accuracy:{...points('실제 명중률 추가'),attackOnly:true},
 firePen:points('화염 저항 관통'),
 coldPen:points('냉기 저항 관통'),
 lightningPen:points('번개 저항 관통'),
 chaosPen:points('카오스 저항 관통'),
 poisonChance:points('중독 유발 확률 추가'),
 igniteChance:points('점화 유발 확률 추가'),
 bleedChance:points('출혈 유발 확률 추가'),
 poisonMagnitude:percent('중독 강도 증가'),
 igniteMagnitude:percent('점화 강도 증가'),
 bleedMagnitude:percent('출혈 강도 증가'),
 chargeCap:{label:'격분 충전 최대치',unit:'flat',integer:true,attackOnly:true}
}

const failed=(error,base=null)=>({base,total:null,delta:null,pct:null,error})
const validNumber=v=>Number.isFinite(v)||typeof v==='string'&&v.trim()!==''&&Number.isFinite(+v)
const localStat={localPhys:'localInc',localFlat:'localInc',localCrit:'localCritInc',localSpeed:'localSpeedInc'}
function check(model,key){
 const def=stats[key],x=model.input
 if(def.attackOnly&&!model.attack)return '무기 공격에 적용되는 옵션입니다.'
 if(def.local){
  if(model.shield||x.shield||model.skill?.damage?.shield)return '방패 기반 스킬은 무기 자체 옵션 계산을 보류합니다.'
  const current=model[localStat[key]]
  if(!validNumber(current)||+current<=-100||+current>10000)return '무기 자체의 기존 증가율을 확인하세요.'
  if(key==='localPhys'&&!(x.base?.phys?.[1]>0))return '무기에 표시된 물리 피해가 필요합니다.'
  if(key==='localCrit'&&!validNumber(x.crit))return '무기에 표시된 치명타 확률이 필요합니다.'
 }
 if((key==='speed'||key==='localSpeed')&&x.fixedRate>0)return '실측 발동 횟수가 고정되어 속도 변화를 계산할 수 없습니다.'
 if(key==='chargeCap'&&(!x.modelCharges||!(x.charges>0)||
    !model.conditions?.some(c=>['frenzy-used','frenzy-per'].includes(c.id)&&x.active?.[c.id]))){
  return '발동 조건에서 격분 충전 소모와 충전 수급 계산을 켜세요.'
 }
}

// Only scale the displayed weapon field by its *relative* change. This leaves
// added damage from jewellery, passives, etc. out of weapon-local scaling.
function apply(model,key,v,hi=v){
 const {input:x,mods=[],conditions=[]}=model
 const using=patch=>calculateDPS({...x,...patch},mods,conditions)
 const adding=mod=>calculateDPS(x,[...mods,mod],conditions)
 if(key==='localPhys'){
  const factor=1+v/(100+Number(model.localInc))
  return using({base:{...x.base,phys:x.base.phys.map(n=>n*factor)}})
 }
 if(key==='localFlat'){
  const factor=1+model.localInc/100
  return adding({added:{phys:[v*factor,hi*factor]}})
 }
 if(key==='localSpeed')return using({rate:x.rate*(1+v/(100+Number(model.localSpeedInc)))})
 if(key==='localCrit')return using({crit:x.crit*(1+v/(100+Number(model.localCritInc)))})
 if(key==='accuracy')return using({accuracy:(validNumber(x.accuracy)?+x.accuracy:100)+v})
 if(key==='more')return adding({more:[v]})
 if(key==='chargeCap')return adding({chargeEffect:{max:v}})
 if(key.endsWith('Pen'))return adding({pen:{[key.slice(0,-3)]:v}})
 if(/^(phys|fire|cold|lightning|chaos)Inc$/.test(key))return adding({[key.slice(0,-3)]:v})
 if(stats[key].unit==='flat')return adding({added:{[key.slice(0,-4)]:[v,hi]}})
 const ailment=key.match(/^(poison|ignite|bleed)(Chance|Magnitude)$/)
 if(ailment)return adding({ailments:{[ailment[1]]:{[ailment[2].toLowerCase()]:v}}})
 return adding({[key]:v})
}

function baseline(model,key){
 if(!model?.input||model.error||model.skill?.unreviewed)return failed(model?.error||'먼저 DPS 검증에서 기준 피해를 확인하세요.')
 if(typeof key!=='string'||!Object.hasOwn(stats,key))return failed('지원하지 않는 옵션입니다.')
 const result=calculateDPS(model.input,model.mods,model.conditions)
 if(result.error)return failed(result.error)
 const error=check(model,key)
 return error?failed(error,result.total):{base:result.total}
}

export function evaluate(model,option={}){
 const {key,value,max=value}=option||{}
 const start=baseline(model,key)
 if(start.error)return start
 const {base}=start
 const isRange=stats[key].unit==='flat'&&!stats[key].integer
 if(!validNumber(value)||+value<0||+value>100000||
    (isRange&&(!validNumber(max)||+max<+value||+max>100000))||
    (stats[key].integer&&(!Number.isInteger(+value)||+value>99)))return failed('옵션의 수치와 최소·최대 범위를 확인하세요.',base)
 const next=apply(model,key,+value,isRange?+max:+value)
 if(next.error)return failed(next.error,base)
 const total=next.total
 return {base,total,delta:total-base,pct:changePct(base,total)}
}

// Find an amount that reproduces a DPS target by recalculating the actual
// build. A 1-unit ratio alone would miss caps, armour, uptime and DoT stacks.
// Ranged damage is compared using equal additions to minimum and maximum.
export function equivalent(model,targetTotal,key,limit=10000){
 if(!Number.isFinite(targetTotal)||!Number.isFinite(limit)||limit<0)return null
 const {base,error}=baseline(model,key)
 if(error||targetTotal<base)return null
 if(targetTotal===base)return 0
 const tolerance=Number.EPSILON*targetTotal*32
 const acceptable=Math.max(tolerance,(targetTotal-base)*1e-8)
 const at=v=>apply(model,key,v).total
 // A larger cap can lower uptime. Never interpolate discrete charge counts.
 if(stats[key].integer){
  for(let n=1;n<=Math.min(99,limit,+model.input.charges);n++){
   if(Math.abs(at(n)-targetTotal)<=tolerance)return n
  }
  return null
 }
 const cap=Math.min(limit,100000)
 let low=0,high=Math.min(1,cap)
 if(!high)return null
 let result=at(high)
 // Most additions are locally linear. Verify a linear estimate in the
 // full simulation, and check for a plateau before accepting the shortcut.
 if(result>base){
  const guess=high*(targetTotal-base)/(result-base)
  if(guess>0&&guess<=cap&&Math.abs(at(guess)-targetTotal)<=acceptable
   &&at(guess*1.001)>targetTotal+tolerance)return guess
 }
 // Only speed can trade uncharged attacks against charged uptime or hit
 // different cooldown caps. Bracket it progressively instead of extrapolating.
 if(result<targetTotal-tolerance&&key!=='speed'&&key!=='localSpeed'){
  low=high;high=cap;result=at(high)
 }
 while(result<targetTotal-tolerance){
  if(high>=cap)return null
  low=high
  high=Math.min(high*2,cap)
  result=at(high)
 }
 // Lower bound rather than any point on a capped plateau.
 for(let i=0;i<54;i++){
  const mid=(low+high)/2
  if(mid===low||mid===high)break
  if(at(mid)<targetTotal-tolerance)low=mid
  else high=mid
 }
 const actual=at(high)
 return Math.abs(actual-targetTotal)<=acceptable?high:null
}

const weaponClass=/^(?:아이템\s*(?:종류|유형|분류|클래스)|item class)\s*:\s*(?:활|석궁|쇠뇌|창|육척봉|단검|덫|부적|(?:한손 |양손 )?(?:검|철퇴)|bows?|crossbows?|spears?|quarterstaff|quarterstaves|daggers?|traps?|talismans?|(?:one|two)[ -]hand(?:ed)? (?:maces?|swords?))$/
const marker=/\s*\((?:augmented|강화됨?|증강됨?|implicit|crafted|enchant|rune|고정|제작|고정 속성|각인|룬)\)$/
const localPatterns=[
 ['localInc',/물리 피해|physical damage|퀄리티|quality/,/^물리 피해 ([\d.]+)% (증가|감소)$/, /^([\d.]+)% (increased|reduced) physical damage$/],
 ['localSpeedInc',/공격 속도|attack speed/,/^공격 속도 ([\d.]+)% (증가|감소)$/, /^([\d.]+)% (increased|reduced) attack speed$/],
 ['localCritInc',/치명타 (?:명중 )?확률|critical (?:hit|strike) chance/,/^치명타 (?:명중 )?확률 ([\d.]+)% (증가|감소)$/, /^([\d.]+)% (increased|reduced) critical (?:hit|strike) chance$/]
]

// Read only the local increased / reduced pools. Tooltip values already
// include them. Ambiguous quality, conditional rolls or an augmented header
// without a corresponding affix require a manual value, never an assumed 0.
export function localIncreases(text){
 if(typeof text!=='string'||text.length>24000||/[\u0000-\u0008\u202a-\u202e\u2066-\u2069]|\d{10}/.test(text))return {}
 const lines=text.toLowerCase().split(/\r?\n/).map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean)
 if(!weaponClass.test(lines[0])||lines.slice(1).some(s=>/^(?:아이템\s*(?:종류|유형|분류|클래스)|item class)\s*:|^(?:미확인|unidentified)$/.test(s)))return {}
 const clean=lines.map(s=>s.replace(marker,''))
 const physical=/^(물리 피해|physical damage)\s*:/
 const speed=/^(초당 공격 횟수|attacks per second)\s*:/
 const crit=/^(치명타 (?:명중 )?확률|critical (?:hit|strike) chance)\s*:/
 const one=re=>clean.filter(s=>re.test(s)).length===1
 if(!one(speed)||!one(crit)||!one(physical))return {}
 const field=re=>clean.find(s=>re.test(s)).replace(re,'').trim()
 const dmg=field(physical).match(/^(\d+)\s*[-~–—]\s*(\d+)$/)
 const rate=field(speed).match(/^(\d+(?:\.\d+)?)$/)
 const chance=field(crit).match(/^(\d+(?:\.\d+)?)%$/)
 if(!dmg||+dmg[1]>+dmg[2]||!rate||+rate[1]<=0||!chance||+chance[1]>100)return {}
 const result={}
 const headers={localInc:physical,localSpeedInc:speed,localCritInc:crit}
 for(const [key,topic,ko,en] of localPatterns){
  const head=headers[key]
  let valid=true,found=false,sum=0
  for(const s of clean){
   if(head.test(s)||!topic.test(s))continue
   if(/^(?:퀄리티|quality)\s*:\s*\+?0%$/.test(s))continue
   if(/^물리 피해 \d+\s*[-~–—]\s*\d+ 추가$|^adds \d+ (?:to|[-~–—]) \d+ physical damage$/.test(s)){
    found=true
    continue
   }
   const m=s.match(ko)||s.match(en)
   if(!m||!/^\d+(?:\.\d+)?$/.test(m[1])){valid=false;break}
   sum+=+m[1]*(/^(감소|reduced)$/.test(m[2])?-1:1)
   found=true
  }
  if(!found&&marker.test(lines.find(s=>head.test(s))))valid=false
  if(valid&&sum>-100&&sum<=10000)result[key]=sum
 }
 return result
}
