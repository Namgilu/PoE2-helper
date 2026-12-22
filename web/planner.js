import {category, equipment, parseItem, physicalDPS, stats, targets} from './guide.js'

export const goals={damage:'화력',survival:'생존',mana:'마나'}
export const elements=['화염','냉기','번개']
export const round=n=>Math.round(n*100)/100
export const signed=n=>(n>0?'+':'')+round(n)
const number=v=>v!==null&&v!==''&&v!==undefined&&Number.isFinite(Number(v))
export const stages=[
 [1,15,'주력 스킬 정하기','주력 젬 하나의 발동 조건을 익혀 보세요. 첫 보조 젬을 연결한 뒤 자원이 부족하지 않은지 확인하세요.'],
 [16,31,'장비와 자원 맞추기','무기 요구 능력치와 주력 젬 소모량을 확인하세요. 자원이 부족하면 마나 경로를 우선 살펴보세요.'],
 [32,45,'보스전과 생존 점검','처치가 필요한 효과는 보스 한 명만 남으면 유지하기 어려워요. 저항과 생명력, 지속적인 자원 회복을 비교하세요.'],
 [46,53,'방어 수단 보완하기','장비의 방어도·회피·에너지 보호막 중 실제로 많이 쓰는 방어 수단을 보강하는 패시브를 고르세요.'],
 [54,60,'교체 전 손실 확인하기','새 장비의 피해가 높아도 저항이나 능력치가 부족해질 수 있어요. 기존 장비를 보관하고 두 장비를 먼저 비교하세요.'],
 [61,64,'남은 보상 정리하기','액트별 보상에서 놓친 퀘스트를 확인하고, 보스전에서 쓸 수 있는 콤보를 한 번 더 점검하세요.'],
 [65,100,'엔드게임 준비하기','전투에서 가장 자주 겪는 문제 하나를 정하고, 같은 조건에서 장비나 패시브 한 가지씩만 바꿔 보세요.']
]
// An ordered union of real shortest paths. A shared node is purchased only once.
export function progression(skill,graph,goal,level,budget){
 const stage=stages.find(([a,b])=>level>=a&&level<=b)||stages[0]
 const points=number(budget)?Math.max(0,Math.min(160,Math.floor(+budget))):Math.max(level-1,0)
 const selected=targets(skill,graph,goal)
 const order=[selected[0],targets(skill,graph,goal==='damage'?'survival':'damage')[0],...selected.slice(1),...targets(skill,graph,'mana'),...targets(skill,graph,'damage'),...targets(skill,graph,'survival')]
 const plan=[],route=[],seen=new Set([graph.start])
 for(const pick of order){
  if(!pick||seen.has(pick.id))continue
  const segment=graph.path(pick.id).filter(id=>!seen.has(id))
  if(!segment.length)continue
  segment.forEach(id=>{seen.add(id);route.push(id)})
  plan.push({...pick,segment,end:route.length,used:Math.min(segment.length,Math.max(0,points-route.length+segment.length))})
 }
 return {stage,points,plan,route,next:route[points],remaining:Math.max(0,points-route.length)}
}

export function equipmentInfo(text){
 const rarity=text.match(/^(?:희귀도|아이템 희귀도|등급|rarity)\s*:\s*(일반|마법|희귀|고유|normal|magic|rare|unique)\s*$/im)?.[1].toLowerCase()
 const slot=text.match(/^(?:아이템 종류|아이템 유형|item class)\s*:\s*([^\r\n]+)/im)?.[1].trim()
 const locked=/^(?:타락|타락함|미확인|확인 불가|복제본|복제됨|분할 불가|corrupted|unidentified|mirrored)\s*$/im.test(text)
 const name={normal:'일반',magic:'마법',rare:'희귀',unique:'고유'}[rarity]||rarity
 const requires=Number(text.match(/^(?:요구\s*사항|요구\s*조건|requires?|requirements)\s*:?\s*(?:레벨|level)\s*:?\s*(\d+)/im)?.[1]||0)
 return {...parseItem(text),rarity:name,slot,locked,requires,dps:physicalDPS(text)}
}
export function uniqueFor(text,items){
 const lines=new Set(text.split(/\r?\n/).map(x=>x.trim().toLowerCase()).filter(Boolean))
 return items.find(i=>i.type&&(lines.has(i.name.toLowerCase())||lines.has(i.en.toLowerCase())))
}
export function assess(text,current,skill,items,level){
 const b=equipmentInfo(text),a=equipmentInfo(current),type=category(skill)
 const gear=equipment(skill,items)
 const found=uniqueFor(text,items)
 const result=(label,reason,issues=[])=>({label,reason,issues,unique:found})
 if(!text.trim())return result('입력 대기','교체 후보의 설명을 붙여넣으세요.')
 if(b.locked)return result('상태 확인 우선','미확인·타락·복제 등 특수 상태입니다. 옵션과 제작 가능 여부를 게임에서 확인하세요.')
 const requires=b.requires||Number(found?.req?.match(/레벨 (\d+)/)?.[1]||0)
 if(requires>level)return result('보관 후보',`요구 레벨 ${requires}입니다. 현재 플래너의 레벨은 ${level}입니다.`)
 if(a.slot&&b.slot&&a.slot.toLowerCase()!==b.slot.toLowerCase())return result('부위 확인',`${a.slot}과 ${b.slot}의 장비 분류가 달라요. 같은 종류끼리 비교하세요.`)
 const fav=type==='주문'?8:type==='공격'?7:-1
 const useful=[0,1,2,3,4,5,6,fav]
 const gains=[],losses=[]
 for(const id of useful){
  if(id<0)continue
  const v=(b.values[id]||0)-(a.values[id]||0)
  if(v)(v>0?gains:losses).push(stats[id]+' '+signed(v)+(id>=2?'%p':''))
 }
 if(type==='공격'&&b.dps!=null&&a.dps!=null&&b.dps!==a.dps)(b.dps>a.dps?gains:losses).push('무기 물리 DPS '+signed(b.dps-a.dps))
 if(found||b.rarity==='고유')return result('고유 장비 보관 검토',found?`${found.name} · ${found.group}. 고유 효과와 불이익을 도감에서 대조하세요.`:'고유 효과는 일반 옵션 합계로 판단하기 어려워요.',losses)
 if(!b.matched.length&&b.dps===null)return result('판단 보류','인식한 고정 옵션이 없어요. 장비의 고유 효과와 나머지 문구를 직접 읽어 주세요.')
 if(!current.trim())return result(gains.length||b.dps!=null?'보관 후보':'판단 보류',`${gear.focus}부터 살펴보세요. 현재 장비를 넣으면 차이를 볼 수 있어요.`)
 if(!a.matched.length&&a.dps==null)return result('판단 보류','현재 장비에서 비교 가능한 값을 읽지 못했어요.')
 if(gains.length&&losses.length)return result('두 장비 모두 보관 검토',gains.join(' · '),losses)
 if(gains.length)return result('교체 후보',gains.join(' · '))
 if(losses.length)return result('현재 장비 유지 검토','인식된 유효 옵션 중 늘어나는 항목이 없어요.',losses)
 return result('차이 확인 필요','주요 고정 수치가 같거나 주력 스킬 관련 옵션 차이가 없어요.')
}

export function diagnose({build,skill,items,level,gear,supports}){
 const alerts=[]
 function add(name,desc,link){alerts.push({name,desc,link})}
 const issues=elements.flatMap((el,i)=>{
  const value=build['res'+i]
  return number(value)&&number(build.goal)&&+value<+build.goal?[el+' '+round(build.goal-value)+'%p']:[]
 })
 if(issues.length)add('저항 목표에 부족한 수치',issues.join(' · ')+'가 더 필요해요. 교체 전에 이 저항이 붙은 장비를 확인하세요.','survival')
 if(number(build.life)&&number(build.lifeGoal)&&+build.life<+build.lifeGoal)add('생명력 보완',`설정한 목표까지 ${round(build.lifeGoal-build.life)}이 부족해요. 장비의 생명력 최대치와 방어 수단을 확인하세요.`,'survival')
 const cost=number(build.cost)?Number(build.cost):skill.costs?.['마나 소모']?.[build.gem-1]
 const rate=number(cost)&&number(build.rate)&&build.rate>0?cost*build.rate:null
 if(rate!==null&&number(build.regen)&&rate>build.regen){
  const gap=rate-build.regen
  add('연속 사용 시 마나 부족',`초당 소모 ${round(rate)}, 재생 ${build.regen}. 초당 ${round(gap)}씩 부족합니다.${number(build.mana)?' 현재 가용 마나로 약 '+round(build.mana/gap)+'초 분량입니다.':''} 플라스크·처치 회복은 제외했어요.`,'mana')
 }
 if(number(build.mana)&&number(cost)&&cost>build.mana)add('1회 사용 비용 확인',`마나 ${cost}가 필요한데 가용 마나는 ${build.mana}입니다.`,'mana')
 const wanted=skill.costs?.['정신력 점유']?.[build.gem-1]
 if(number(wanted)&&number(build.spirit)&&wanted>build.spirit)add('기본 정신력 점유 확인',`주 효과 기준 ${wanted}이 필요해요. 게임에 표시된 실제 점유량도 대조하세요.`,'mana')
 const info=equipmentInfo(gear)
 const focus=equipment(skill,items)
 if(gear.trim()){
  const req=info.requires
  if(+req>level)add('레벨 요구 사항',`장비가 요구하는 레벨은 ${req}입니다. 플래너의 현재 레벨을 확인하세요.`,'compare')
  if(category(skill)==='주문'&&info.values[7]>0&&!info.values[8])add('공격과 주문 구분','입력 장비의 공격 속도는 일반적인 주문 시전을 빠르게 하지 않아요. 시전 속도 옵션도 살펴보세요.','compare')
  if(category(skill)==='공격'&&info.values[8]>0&&!info.values[7])add('공격 속도 확인','시전 속도와 공격 속도는 별도 옵션이에요. 공격 태그에 맞는 옵션을 확인하세요.','compare')
 }
 if(build.support){
  if(!skill.supports.includes(build.support))add('보조 젬 연결 재확인',`${supports[build.support]?.name||'선택한 젬'}은 현재 추천 목록에 없습니다. 연결이 불가능하다는 뜻은 아니므로 적용 조건을 확인하세요.`,'gem')
 }
 return {alerts,rate:rate===null?null:round(rate),cost,wanted,focus,info,estimated:!number(build.cost)}
}

const usedStats={ 'Projectile Damage':'투사체 피해','Attack Damage':'공격 피해','Attack Speed':'공격 속도','Cast Speed':'시전 속도','Spell Damage':'주문 피해','Elemental Damage':'원소 피해','Physical Damage':'물리 피해','Melee Damage':'근접 피해','Chaos Damage':'카오스 피해','Mana Regeneration Rate':'마나 재생 속도','maximum Energy Shield':'에너지 보호막 최대치','Armour':'방어도','Evasion Rating':'회피','Accuracy Rating':'정확도','Movement Speed':'이동 속도','Mana Cost Efficiency':'마나 소모 효율','maximum Life':'생명력 최대치','Damage':'피해','Skill Speed':'스킬 속도','Armour and Evasion Rating':'방어도 및 회피','Stun Buildup':'기절 축적','maximum Mana':'마나 최대치'}
export function passiveTotals(nodes){
 const values={},unknown=[]
 const add=(name,value)=>{values[name]=round((values[name]||0)+Number(value))}
 for(const n of nodes){
  for(const s of n.stats){
   let m
   if((m=s.match(/^(\d+)% (increased|reduced) (.+)$/))&&Object.hasOwn(usedStats,m[3]))add(usedStats[m[3]]+' (%)',m[1]*(m[2]==='reduced'?-1:1))
   else if((m=s.match(/^([+-]\d+)% to (Fire|Cold|Lightning|Chaos) Resistance$/)))add(({Fire:'화염',Cold:'냉기',Lightning:'번개',Chaos:'카오스'})[m[2]]+' 저항 (%)',m[1])
   else if((m=s.match(/^([+-]\d+)% to all Elemental Resistances$/)))elements.forEach(el=>add(el+' 저항 (%)',m[1]))
   else if((m=s.match(/^([+-]\d+) to (any Attribute|Strength|Dexterity|Intelligence|Evasion Rating|Accuracy Rating|maximum Life|maximum Mana)$/)))add(({'any Attribute':'자유 능력치',Strength:'힘',Dexterity:'민첩',Intelligence:'지능'})[m[2]]||usedStats[m[2]],m[1])
   else if((m=s.match(/^Minions deal (\d+)% increased Damage$/)))add('소환수 피해 (%)',m[1])
   else unknown.push(s)
  }
 }
 return {values,unknown}
}
export function simulate(graph,from,to,limit,gear){
 const ids=[from,to].map(id=>graph.path(id).slice(1,1+limit))
 const views=ids.map((xs,i)=>{
  const p=passiveTotals(xs.map(id=>graph.nodes[id]))
  const g=equipmentInfo(gear[i]||'')
  const totals={...p.values}
  for(const [id,v] of Object.entries(g.values)){
   // Local weapon attack speed already affects the displayed physical DPS.
   const label=(Number(id)===7||Number(id)===8?'장비 ':'')+stats[id]+(id>=2?' (%)':'')
   totals[label]=round((totals[label]||0)+v)
  }
  return {totals,other:p.unknown,gear:g}
 })
 const [a,b]=views.map(v=>v.totals)
 if(views.every(x=>x.gear.dps!=null)){
  a['무기 물리 DPS']=views[0].gear.dps;b['무기 물리 DPS']=views[1].gear.dps
 }
 const rows=[...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>[k,a[k]||0,b[k]||0,round((b[k]||0)-(a[k]||0))])
 return {ids,views,rows,shared:ids[0].filter(id=>ids[1].includes(id)).length}
}

export const currency={
 trans:['진화의 오브','일반을 마법으로 바꾸고 속성 1개를 붙여요.','Orb_of_Transmutation'],
 aug:['확장의 오브','마법 장비에 속성 1개를 추가해요.','Orb_of_Augmentation'],
 regal:['제왕의 오브','마법을 희귀로 바꾸며 속성 1개를 추가해요.','Regal_Orb'],
 ex:['엑잘티드 오브','희귀 장비에 무작위 속성 1개를 추가해요.','Exalted_Orb'],
 alch:['연금술의 오브','일반 장비를 무작위 속성 4개의 희귀 장비로 바꿔요.','Orb_of_Alchemy']
}
export function craftPlan({rarity,method,budget,space,locked,keep}){
 const stop=reason=>({steps:[],reason})
 if(locked||rarity==='고유')return stop('특수 상태 또는 고유 장비입니다. 이 기본 제작 순서를 적용하지 마세요.')
 if(!keep&&rarity!=='일반')return stop('기존 옵션을 유지할 이유가 없다면 다른 바탕 장비부터 살펴보세요.')
 if(rarity==='희귀'&&!space)return stop('새 옵션을 붙일 빈자리가 있는지 먼저 확인하세요.')
 const path=rarity==='일반'?(method==='fast'?['alch']:['trans','aug','regal']):rarity==='마법'?(space?['aug','regal']:['regal']):rarity==='희귀'?['ex']:[]
 if(!path.length)return stop('희귀도를 확인하세요.')
 if(!number(budget)||budget<1)return stop('지출 한도가 0개이므로 제작을 멈추세요.')
 const steps=path.slice(0,Math.floor(+budget))
 return {steps,reason:steps.length<path.length?'정한 수량에 도달하면 중단하세요. 이후 단계는 생략했습니다.':'원하는 옵션이 붙었거나 다음 오브가 아깝다면 여기서 멈추세요.'}
}

// Editorial campaign checklist for 1.0. Keep IDs stable when wording changes.
export const acts=[
 ['오검','오검 저택에서 지오너 백작과 맞설 준비를 하세요.',[
  ['beira','벌목지 · 베이라','겨울 늑대의 머리 사용 · 냉기 저항 +10%'],
  ['crow','사냥터 · 까마귀 종','무기 세트 패시브 2점'],
  ['mist','프레이쏜 · 안개 속의 왕','젬꽃 해골 사용 · 정신력 +30'],
  ['lute','오검 농지 · 우나의 류트','류트 반환 · 무기 세트 패시브 2점'],
  ['candle','오검 저택 · 양초덩어리','정수 사용 · 생명력 최대치 +20']]],
 ['바스티리','카라반에서 진행을 확인하고 드레드노트에서 자만라를 상대하세요.',[
  ['kabala','케스 · 카발라','무기 세트 패시브 2점'],
  ['relic','거신의 계곡 · 유물 제단','케스와 뼈 구덩이에서 유물 수집 · 호신부 슬롯과 선택 효과 확인'],
  ['letter','데샤르 · 마지막 편지','편지를 돌려주고 무기 세트 패시브 2점 확인'],
  ['garukhan','데샤르의 첨탑 · 가루칸의 자매들','제단 조사 · 번개 저항 +10%']]],
 ['바알','현재와 과거 지역을 구분하고 도리아니에게 향하세요.',[
  ['silver','밀림 유적 · 강력한 은빛주먹','무기 세트 패시브 2점'],
  ['venom','독액 지하 묘지 · 독액 영약','기절 한계치, 원소 상태 이상 한계치, 마나 재생 중 하나 선택'],
  ['blackjaw','지콰니의 기계실 · 검은턱','화염 핵 사용 · 화염 저항 +10%'],
  ['azak','아자크 습지대 · 이그나그두크','마석부패 두개골 사용 · 정신력 +30'],
  ['heart','아고라트 · 희생의 심장','제단에서 의식 진행 · 무기 세트 패시브 2점']]],
 ['카루이 군도','섬마다 돌아갈 수 있도록 거점을 확보한 뒤 부족의 심장부로 향하세요.',[
  ['journey','여정의 끝 · 지역 보스','무기 세트 패시브 2점'],
  ['white','화카파누 섬 · 거대한 백색의 존재','카옴과 라키아타의 방어 보상 중 선택'],
  ['yama','죽은 자의 전당 · 야마','무기 세트 패시브 2점'],
  ['tattoo','죽은 자의 전당 · 세 가지 시련','문신마다 능력치 또는 저항 선택'],
  ['navali','히네코라의 눈 · 나발리','최대 마나 5% 증가'],
  ['justice','버려진 감옥 · 정의의 여신','플라스크의 생명력 또는 마나 회복 보상 선택']]],
 ['오리아스','광장으로 가기 전 수로와 경기장에 놓친 보상이 있는지 확인하세요.',[
  ['vial','저수조 · The Cisterns','막힌 곳을 뚫고 수수께끼의 시약 사용 · 최대 생명력 5% 증가'],
  ['thrax','대투기장 · Thrax','Dear Veronica 완료 · 무기 세트 패시브 2점'],
  ['armando','쾌락의 소굴 · Armando','특화의 서 사용 · 무기 세트 패시브 2점'],
  ['blight','Blighted Crypt · 젬껍질 해골','보스를 처치하고 해골 사용 · 정신력 +40']]],
 ['악몽','오리아나의 꿈을 거쳐 마지막 전투로 향하세요.',[
  ['oriana','오리아나의 꿈 · Oriana','보스 처치 후 무기 세트 패시브 2점 확인'],
  ['beast','Nexus of Nightmare · 야수','최종 전투 후 퀘스트 보상 확인 · 지급 포인트 수는 자료마다 달라 게임에서 확인하세요.']]]
]
