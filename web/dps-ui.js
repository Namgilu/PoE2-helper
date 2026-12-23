import {language,localize,localizeExamples} from './locale.js'
import {mountVolleySheet} from './volley-sheet.js'
import {chargeMods} from './charge-mods.js'
import {inherentEffects} from './synergy.js'
import {calculateDPS,channels,ailmentTypes,measure,changePct} from './dps.js'
import {damageData} from './damage-data.js'
import {nodeMods,gemMods,itemStats} from './dps-mods.js'
import {nodeName} from './tree.js'
import {gearDraft} from './gear-ui.js'
import {localIncreases} from './efficiency.js'
import {mountEfficiency} from './efficiency-ui.js'

const entries=Object.entries
const types=Object.keys(channels)
const keyed=fn=>Object.fromEntries(types.map(k=>[k,fn(k)]))
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(14)).toLocaleString(language(),{maximumFractionDigits:2}):'—'
const signed=x=>Number.isFinite(x)?(x>0?'+':'')+fmt(x):'—'
const pc=x=>Number.isFinite(x)?signed(x)+'%':'비교 불가'
const unique=xs=>[...new Set(xs.filter(Boolean))]
const compact=(xs,e)=>unique(xs).map(str=>`<p>${e(str)}</p>`).join('')
const status={ok:'확인',warning:'주의',unknown:'확인 필요'}
const samples=['아이템 종류: 활\n희귀도: 일반\n연습 무기 A\n--------\n물리 피해: 100-200\n치명타 명중 확률: 5%\n초당 공격 횟수: 1.5','아이템 종류: 활\n희귀도: 일반\n연습 무기 B\n--------\n물리 피해: 125-220\n치명타 명중 확률: 7%\n초당 공격 횟수: 1.6']
export function synergyPanel(audit,e){
 const row=c=>`<article class="syn-row ${c.status}"><div><b>${e(c.name)}</b><em>${status[c.status]||status.unknown}</em></div>
  <p>${e(c.detail)}</p>${c.evidence?`<details><summary>판정 근거</summary><small>${e([c.evidence].flat().join(' · '))}</small></details>`:''}</article>`
 const list=audit.checks
 return list.slice(0,3).map(row).join('')+(list.length>3?`<details class="lab-how"><summary>추가 점검 ${list.length-3}건</summary>${list.slice(3).map(row).join('')}</details>`:'')+compact(audit.notes||[],e)
}
function passiveRows({graph,data,b,analysis,route,skill}){
 const list=[]
 for(const asc of [false,true]){
  const g=asc?data.ascendancies[b.branch]:graph
  if(!g)continue
  const ids=route?(asc?route.extra:route.normal):[]
  const suggested=(asc?analysis.ascendancies:analysis.passives).map(v=>String(v.id))
  for(const id of unique([...ids,...suggested])){
   const node=g.nodes[id]
   if(!node)continue
   list.push({id,asc,allocated:ids.includes(id),name:nodeName(node),node,mods:nodeMods(node,skill,b.weapon)})
  }
 }
 return list
}
function buildBase(info){
 const x={...info,rate:info.rate??'',crit:info.crit??'',base:undefined,accuracy:100,critBonus:100,uptime:100,
  charges:1,hits:1,speed:info.speed??100,effectiveness:info.effectiveness??'',cooldown:info.cooldown??0}
 for(const k of types){
  x[k+'Min']=info.base?.[k]?.[0]??0
  x[k+'Max']=info.base?.[k]?.[1]??0
  x[k+'Convert']=info.conversion?.[k]??0
 }
 return x
}

export function makeDpsPanel(){
 const session=new Map()
 const worksheets=new Map()
 let catalog
 return function mount(host,ctx,preview=null){
  const {skill,data,profile,b,scenario,plan,audit,route,graph,icon,e,toast,heading}=ctx
  const boss=scenario==='boss',level=b.gemLevel
  const info=damageData(skill,level)
  const attack=skill.tags.includes('공격'),spell=skill.tags.includes('주문')&&!attack
  const projectileLimit=skill.id==='Spiral_Volley',toxic=skill.id==='Toxic_Domain'
  const unsupported=skill.unreviewed||!['attack','spell'].includes(info.kind)
  const conditional=audit.conditions
  const charges=conditional.some(c=>c.perCharge||/^(power|frenzy)-used$/.test(c.id))
  if(catalog!==data){session.clear();worksheets.clear();catalog=data}
  const key=[skill.id,profile.role,b.weapon,scenario].join(':')
  const fresh=()=>({...buildBase(info),level,includeGems:true,includeTree:true,itemA:'',itemB:'',example:false,measureType:'total',history:[],view:'base'})
  if(!preview&&!session.has(key)){
   if(session.size>=32)session.delete(session.keys().next().value)
   session.set(key,fresh())
  }
  // One-shot equipment comparisons reuse the current model without changing
  // either item, worksheet or active tab. Never cache the copied candidate.
  const x=preview?{...(session.get(key)||fresh()),...preview}:session.get(key)
  const weaponHeader=()=>[x.itemA,x.physMin,x.physMax,x.rate,x.crit].join('\n')
  if(level!==x.level){
   const change=buildBase(info)
   if(attack)for(const k of types){delete change[k+'Min'];delete change[k+'Max']}
   if(attack){delete change.rate;delete change.crit}
   for(const name of ['charges','uptime','hits','accuracy','critBonus'])delete change[name]
   Object.assign(x,change,{level,componentOK:false})
  }
  const $=q=>host.querySelector(q)
  const all=q=>[...host.querySelectorAll(q)]
  const field=(id,label,def=0,max=100000,min=0,step='any')=>{
   x[id]??=def
   return `<label>${label}<input data-dps="${id}" id="dps-${id}" type="number" min="${min}" max="${max}" step="${step}" value="${e(x[id])}" placeholder="${def===''?'직접 입력':'0'}"></label>`
  }
  const check=(id,title)=>`<label class="dps-check"><input type="checkbox" data-dps="${e(id)}" ${x[id]?'checked':''}>${title}</label>`
  const lines=xs=>compact(xs,e)
  const selected=plan.supports.filter(v=>v.selected)
  const buffs=plan.spirits.filter(v=>v.selected)
  const hasBuff=id=>buffs.some(v=>v.id===id)
  const passiveData=passiveRows(ctx)
  if(preview?.snapshot||ctx.efficiency){
   const snapshot=(practice=false)=>{
    const {model,a}=calculate(null,practice)
    const inferred=practice?{localInc:0,localSpeedInc:0,localCritInc:0}:x.itemA.trim()?localIncreases(x.itemA):{}
    const overrides=!preview?.replaceWeapon&&x.local?.source===weaponHeader()?x.local.values:{}
    return {...model,...inferred,...(practice?{}:overrides),attack,spell,skill,weapon:b.weapon,
     itemA:practice?'':x.itemA,shield:!!info.shield,example:x.example||practice,error:x.invalidFields?'DPS 검증의 입력 범위를 확인하세요.':a.error}
   }
   if(preview)return snapshot()
   x.efficiency??={}
   if(x.local?.source!==weaponHeader())delete x.local
   return mountEfficiency(host,{...ctx,info,x,model:snapshot(),snapshot,
    setLocal:values=>{x.local={source:weaponHeader(),values}},
    openDps:pane=>{x.view=pane;ctx.showDps()}})
  }
  if(preview){
   if(!attack||x.invalidFields||unsupported||info.shield||toxic)return null
   const {a,other,items}=calculate()
   if(!items.every(i=>i.isWeapon&&i.rate>0&&i.crit!=null&&!i.incompatible)||a.error||!other||other.error||!(a.total>0)||!Number.isFinite(other.total))return null
   return {delta:other.total-a.total,line:'예상 스킬 DPS '+fmt(a.total)+' → '+fmt(other.total)+' ('+pc(changePct(a.total,other.total))+') · 일부 반영'}
  }
  const tabs={base:'기본 수치',conditions:'발동 조건',enemy:'적·상태 이상',gear:'장비 교체',passives:'패시브별 효과',test:'실측 비교'}
  const pane=(name,contents)=>`<section data-dps-pane="${name}" class="dps-pane">${contents}</section>`
  const grid=s=>`<div class="dps-grid">${s}</div>`
  const exampleButton=attack&&!unsupported&&!info.shield?'<button class="muted" data-cmd="example">연습 무기 A·B 채우기</button>':''
  const percentage=(id,label,def=0)=>field(id,label,def,100)
  host.innerHTML=`<section class="panel dps-lab">
   <div class="footrow"><div><h2>${icon('bolt',21)} ${e(skill.name)} · 단일 대상 DPS</h2><small>젬 ${level}레벨 · ${e(b.weapon)} · 평균 초당 피해 추정</small></div>
    <div class="dps-switches"><label>주력 젬 레벨<select id="dpsLevel">${Array.from({length:20},(_,i)=>i+1).filter(lv=>lv>=skill.tier||lv===level).map(lv=>`<option ${lv===level?'selected':''}>${lv}</option>`).join('')}</select></label>
   <div class="dps-scenarios">${['map','boss'].map(k=>`<button data-scenario="${k}" aria-pressed="${scenario===k}">${k==='boss'?'보스전':'일반 사냥'}</button>`).join('')}</div>
   </div></div>
   <p class="note">${boss?'처치에 의존하는 연계를 제외합니다. 보스의 저항과 공격 기회를 입력하세요.':'일반 사냥도 적 한 명을 기준으로 비교합니다. 주변 적이나 연쇄 횟수는 곱하지 않습니다.'} 젬 선택과 목표는 전투별로 저장됩니다. 수치·장비 원문·실측 기록은 이 창에만 남습니다.</p>
   <div id="dpsOverview" aria-live="polite"></div>
   <div class="dps-switches">${check('includeGems','선택한 젬 반영')}${route?check('includeTree',`현재 배분 ${route.normal.length} + ${route.extra.length}개 반영`):'<button class="subtle" data-cmd="route">패시브 배분하기 →</button>'}${exampleButton}${projectileLimit?'<button class="muted" id="openVolleySheet">나선 사격 공세 실측 기록표</button>':''}<button class="subtle" data-cmd="reset">이 전투의 수치 초기화</button></div>
   <div class="dps-tabs">${entries(tabs).map(([id,title])=>`<button data-dps-tab="${id}">${title}</button>`).join('')}</div>
   ${pane('base',`<div class="footrow"><h3>${attack?'무기 표기 피해':'스킬 자체 피해'} · 보정 전</h3><button data-cmd="defaults" class="subtle">기본 수치 복원</button></div>
    <p class="note">${e(info.source||'수치 자료 확인 필요')} · ${attack?'무기 상단 피해를 입력하거나 장비 교체 탭에 붙여넣으세요.':'기본 주문의 레벨별 피해를 사용합니다.'} 이미 패시브와 장비가 반영된 합계는 중복 입력하지 마세요.</p>
    ${lines(info.notes||[])}
    ${unsupported?'':`<div class="dps-types">${entries(channels).map(([k,label])=>`<div><h3>${label}</h3>${field(k+'Min','최소 피해')}${field(k+'Max','최대 피해')}${field(k+'Inc','증가 %',0,10000,-100)}${k==='phys'?'':percentage(k+'Convert','물리 전환 %')}</div>`).join('')}</div>
    ${grid(field('effectiveness',attack?'공격 피해 배율 %':'기본 피해 배율 %',attack?'':100,10000,0.01)+field('rate',attack?'무기 초당 공격':'기본 초당 시전','',100,0.001)+field('speed','스킬 속도 배율 %',100,1000,0.01)+percentage('accuracy','실제 명중률 %',100)+percentage('crit','기본 치명타 %','')+field('critInc','치명타 확률 증가 %',0,10000,-100)+field('critBonus','치명타 추가 피해 %',100,10000)+field('inc','그 외 피해 증가 %',0,10000,-100)+field('more','그 외 피해 증폭 %',0,10000,-100)+field('speedInc','그 외 속도 증가 %',0,10000,-100)+field('cooldown','재사용 대기 초',0,3600)+field('hits','대상당 명중 기회',1,projectileLimit||toxic?1:500,.001)+field('fixedRate',toxic?'초당 농포 폭발 횟수':'실측 초당 발동 횟수','',1000))}
    <p class="note">초당 발동 횟수를 입력하면 재사용·속도 계산을 대체합니다. ${toxic?'한 적에 농포 한 개가 붙으며, 폭발 사이의 실제 평균 간격을 초당 횟수로 환산하세요.':'채널링·재장전·다단 타격은 실제 빈도를 확인하세요.'}</p>`}`)}

   ${pane('conditions',`<h3>조건부 증폭 · 직접 가능한 조건만 체크하세요</h3>
    <p class="note">선택한 조건이 동시에 성립하는 타격 비율을 입력합니다. 전투에 따라 달라지는 최대치를 항상 적용하지 마세요.</p>
    ${conditional.some(c=>c.component&&!toxic)?check('componentOK','기본 수치를 해당 하위 효과의 값으로 직접 수정했습니다'):''}
    ${conditional.map(c=>`<div class="dps-effect">${check('gate-'+c.id,e(c.name)+' · '+(c.perCharge?'충전당 ':'')+signed(c.more)+'%')}<small>${e(c.detail)}</small><small>${e(c.source)}</small></div>`).join('')||'<p>이 젬의 기본 타격에 직접 곱할 수 있는 조건이 확인되지 않았습니다.</p>'}
    ${grid((charges?field('charges','회당 소모 충전',1,99,0,1)+field('gainRate','초당 충전 획득량','',9999):'')+percentage('uptime','조건 충족 타격 %',100)+field('customGate','직접 지정 증폭 %',0,5000,-100))}
    ${charges?'<small>획득량을 비워 두면 수급 제한은 계산하지 않습니다. 실제 전투에서 충전 한도와 충전 소모 시 보존·추가 획득 효과를 확인하세요.</small>':''}
    ${projectileLimit?`<div class="dps-effect">${check('modelCharges','격분 수급·보존·소모 효과를 확률로 추정')}<small>위에서 소모 조건을 선택하고, 추가 효과를 적용하기 전의 초당 획득량과 충전 한도를 입력하세요. 두 배 효과는 충전당 보너스에만 적용한다고 가정합니다. 1회 소모 보너스는 고정합니다. 충전 만료·초과 손실과 대기 시간은 제외합니다.</small>
    <div class="dps-switches">${field('baseCap','기본 충전 한도',3,99,0,1)}${check('recent','충전을 소모하는 타격 직전 8초 안에도 소모함')}</div><div id="chargePreview"></div></div>`:''}
    <h3>정신력 젬 효과</h3><p>${buffs.map(g=>e(g.name)).join(' · ')||'선택한 정신력 젬이 없습니다.'}</p>
    <div class="dps-switches">
    ${hasBuff('Charge_Regulation')?check('power','권능 충전 보유')+check('frenzy','격분 충전 보유'):''}
    ${hasBuff('War_Banner')?check('banner','전쟁 깃발 범위 안'):''}
    ${hasBuff('Elemental_Conflux')?`<label>활성 원소<select data-dps="conflux">${entries({'':'미적용',fire:'화염',cold:'냉기',lightning:'번개'}).map(([k,v])=>`<option value="${k}" ${x.conflux===k?'selected':''}>${v}</option>`).join('')}</select></label>`:''}
    ${hasBuff('Archmage')?field('maxMana','최대 마나'):''}${hasBuff('Attrition')?field('presence','희귀·고유 적 근접 시간(초)'):''}
    </div><small>정신력 옵션은 활성 상태를 가정하고 두 경우에 공통으로 반영합니다. 계산되지 않은 옵션은 아래 근거에서 확인하세요.</small>
    <div id="gemImpact"></div><h3>시너지 점검</h3>${synergyPanel(audit,e)}`)}
   ${pane('enemy',`<h3>대상 설정</h3><p class="note">저항과 방어도는 대상마다 다릅니다. 기본값은 방어가 없는 비교용 대상입니다.</p>
    ${grid(field('armour','방어도',0,10000000)+entries(channels).slice(1).map(([k,v])=>field(k+'Res',v+' 저항 %',0,100,-200)+field(k+'Pen',v+' 관통 %',0,100)).join(''))}
    <h3>피해를 주는 상태 이상</h3><p class="note">수동 추가 확률의 기본값은 0%입니다. 주력·보조 젬과 노드에서 계산된 추가 확률은 제외하고 입력하세요. 점화는 가연성 등을 반영한 유효 확률을 사용하세요.</p>
    ${entries(ailmentTypes).map(([k,t])=>`<h3>${t.label}</h3>${grid(percentage(k+'Chance','유발 확률 %')+field(k+'Duration','지속 초',t.duration,3600)+field(k+'Cap','기본 중첩 한도',1,99,1,1)+field(k+'Base','초당 기본 비율 %',t.base,10000)+field(k+'Magnitude','강도 증가 %',0,5000,-100))}`).join('')}
    ${check('moving','출혈 대상이 이동 중이거나 출혈이 가중됨')}<div id="dpsAilments"></div>`)}
   ${pane('gear',`<div class="footrow"><h3>같은 부위의 장비 교체</h3><button class="muted" data-cmd="import">장비 추천·진단 입력 가져오기</button></div>
    <p class="note">양쪽 장비 설명을 각각 붙여넣으세요. 공격 무기를 넣으면 해당 쪽의 무기 피해와 기본 속도·치명타를 우선합니다. 방어구 등은 공통 기본 수치에 옵션을 합산합니다. 바꾸는 부위는 기본 수치에서 제외하세요.</p>
    <div class="two">${['itemA','itemB'].map((k,i)=>`<label>${i?'교체 후보 B':'현재 장비 A'}<textarea data-dps="${k}" maxlength="12000" rows="8" spellcheck="false" placeholder="직접 붙여넣기">${e(x[k])}</textarea></label>`).join('')}</div>
    <div class="dps-switches"><button class="muted" data-cmd="swap">A와 B 바꾸기</button><button class="subtle" data-cmd="clear">장비 입력 지우기</button></div><div id="dpsGear"></div>`)}
   ${pane('passives',`<div class="footrow"><h3>${route?'현재 배분 · '+e(route.label):'추천 노드 하나씩 비교'}</h3><button class="muted" data-cmd="route">배분 설정 열기</button></div>
    <p>${route?'이미 배분한 지점은 해당 효과를 뺀 상태에서 더했을 때의 변화입니다.':'배분 전에는 추천 지점만 한 개씩 추가해 봅니다. 전체 경로는 패시브 배분에서 적용하세요.'} 미배분 지점은 현재 수치에 직접 더합니다. 연결 비용과 주변 노드는 고정합니다.</p>
    <div id="dpsRoutes"></div><label>노드 이름·효과 검색<input type="search" data-dps="filter" value="${e(x.filter||'')}" placeholder="예) 공격 속도"></label>
    <div id="dpsNodes"></div>`)}
   ${pane('test',`${projectileLimit?'<section id="volleySheet" aria-label="나선 사격 공세 실측 기록표"></section>':''}<h3>게임에서 확인한 수치와 비교</h3>
    <p>같은 장비와 조건에서 같은 종류의 값을 비교하세요. 짧은 전투, 피해 면역 구간이나 다른 피해원이 섞이면 오차가 커집니다.</p>
    ${grid(`<label>비교 항목<select data-dps="measureType">${entries({total:'초당 총 피해',timed:'피해량과 경과 시간',direct:'명중 피해 DPS',mean:'명중 1회 평균',uses:'초당 사용 횟수'}).map(([k,v])=>`<option value="${k}" ${x.measureType===k?'selected':''}>${v}</option>`).join('')}</select></label>`+field('measured','게임 수치 또는 피해량','',1e15,.0001)+field('seconds','경과 시간(초)','',86400,.0001))}
    <div id="dpsMeasured"></div><button class="muted" data-cmd="store">비교 결과 기록</button><div id="dpsHistory"></div>
    <small>오차율은 (예상 − 실측) ÷ 실측입니다. 실측값은 수식을 변경하거나 외부로 전송하지 않습니다. 기록은 전투별 최근 10건이 이 창에서 유지됩니다.</small>`)}
   <details class="dps-explain"><summary>계산 근거 · 적용한 효과와 제외한 항목</summary><div id="dpsSources"></div></details>
   <details class="dps-explain"><summary>계산 방식과 한계</summary>
    <p>평균 명중 피해에 초당 사용 횟수, 대상당 명중 기회와 명중률을 곱합니다. 피해 유형 전환 뒤 해당 유형의 증가를 더하고 증폭은 각각 곱합니다. 물리 명중은 피해 범위의 12개 표본에 방어도 ÷ (방어도 + 10 × 피해)를 적용하며 감소율은 최대 90%로 가정합니다. 적 저항 관통은 직접 명중에만 적용하며 기본적으로 0%까지만 낮춥니다.</p>
    <p>상태 이상은 방어 적용 전 평균 명중, 유효 유발 확률과 지속시간으로 추정합니다. 일정한 타격 간격과 독립 시행을 가정한 평균 유지 중첩입니다. 여러 강도 중 최강 효과가 남는 경우, 전투 시작 및 종료, 추가 폭발, 연쇄, 재장전과 특수 변환은 실제와 다를 수 있습니다. 조건부 효과는 미충족·충족 상태의 평균을 섞어 추정합니다.</p>
    <p>게임 패치가 자료보다 앞서거나 공개 수치가 불완전할 수 있습니다. 새 패치의 수치와 적용 범위를 게임에서 확인하세요.</p>
   </details>
  </section>`


  function table(cols,body){
   return `<div class="dps-table"><table><thead><tr>${cols.map(v=>`<th>${v}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`
  }
  const coverage=mods=>!mods.applied.length?'수치 미산정':mods.skipped.length?'일부 반영':'인식한 효과 반영'
  const delta=(a,b)=>`<span class="${b>a?'gain':b<a?'loss':''}">${pc(changePct(a,b))}</span>`
  function enablePane(id){
   x.view=id
   for(const tab of all('[data-dps-tab]'))tab.setAttribute('aria-pressed',String(id===tab.dataset.dpsTab))
   for(const pane of all('[data-dps-pane]'))pane.hidden=pane.dataset.dpsPane!==id
  }
  let updateSheet
  if(projectileLimit){
   const sheetKey=key+':'+level
   if(!worksheets.has(sheetKey))worksheets.set(sheetKey,{})
   const root=$('#volleySheet')
   updateSheet=mountVolleySheet(root,worksheets.get(sheetKey),{conditions:conditional,level,boss,build:data.meta.build,e})
   $('#openVolleySheet').onclick=()=>{
    enablePane('test')
    root.scrollIntoView({block:'start'})
   }
  }
  let lastRecord
  function calculate(inputError,practice=false){
   const opts={power:x.power,frenzy:x.frenzy,banner:x.banner,conflux:x.conflux,maxMana:+x.maxMana,presence:+x.presence}
   const charged=projectileLimit&&x.modelCharges&&conditional.some(c=>x['gate-'+c.id])&&+x.charges>0
   function withCharge(record,mods){
    if(!charged)return mods
    const effect=chargeMods(record,skill,level,{recent:x.recent})
    if(!effect.applied.length)return mods
    return {...mods,chargeEffect:effect,applied:[...mods.applied,...effect.applied],
     skipped:mods.skipped.filter(v=>!/Frenzy Charge|격분 충전|Benefits from consuming|still count as consuming/.test(v))}
   }
   const nodes=passiveData.map(v=>({...v,mods:withCharge(v.node,v.mods)}))
   const supports=selected.map(g=>({name:g.name,mods:withCharge(g,gemMods(g,skill,b.weapon,level))}))
   const spirits=buffs.map(g=>({name:g.name,mods:gemMods(g.source||g,skill,b.weapon,g.level,opts)}))
   const primary=x.componentOK&&!toxic&&conditional.some(c=>c.component&&x['gate-'+c.id])?{applied:[],skipped:['하위 효과로 전환하여 최초 타격 고유 효과를 제외했습니다.']}:inherentEffects(skill,level)
   const allGems=x.includeGems?[...supports,...(plan.remaining>=0?spirits:[])]:[]
   const activeNodes=route&&x.includeTree?nodes.filter(r=>r.allocated):[]
   const common=[primary,...allGems.map(g=>g.mods)]
   const appliedNodes=activeNodes.map(r=>r.mods)
   const conditions=[...conditional,{id:'custom',more:+x.customGate}]
   const shared={...x,res:keyed(k=>x[k+'Res']),pen:keyed(k=>x[k+'Pen']),increases:keyed(k=>x[k+'Inc']),conversion:keyed(k=>x[k+'Convert']),
    active:Object.fromEntries(conditions.map(c=>[c.id,c.id==='custom'||!!x['gate-'+c.id]]))}
   const items=[itemStats(practice?'':x.itemA,skill),itemStats(x.itemB,skill)]
   if(spell)for(const {mods} of items)if(mods.added){delete mods.added;mods.skipped.push('주문 추가 피해 배율을 확인할 수 없어 장비의 고정 추가 피해는 제외했습니다.')}
   const unavailable=unsupported?'이 젬은 별도 피해원이나 발동 구조가 필요합니다. 직접 명중 DPS 계산을 보류합니다.':
    level<skill.tier?'주력 젬의 최소 등급 이상으로 젬 레벨을 올리세요.':
    inputError?'입력 범위를 확인하세요 · '+inputError.parentElement.textContent.trim():
    info.requiresRate&&!(+x.fixedRate>0)?'일반 속도만으로 타격 간격을 정할 수 없습니다. 실제 초당 발동 횟수를 입력하세요.':
    toxic&&!(+x.fixedRate>0)?'기본 수치에서 초당 농포 폭발 횟수를 입력하세요. 예를 들어 5초마다 한 번이면 0.2입니다.':
    conditional.some(c=>c.component&&!toxic&&x['gate-'+c.id])&&!x.componentOK?'해당 하위 효과의 기본 피해를 직접 입력하고 발동 조건에서 확인하세요.':''
   let model
   function run(idx,passives=appliedNodes,gems=common){
    if(unavailable)return {error:unavailable}
    const item=items[idx]
    const weapon=attack&&item.isWeapon
    if(idx&&attack&&x.itemA.trim()&&items[0].isWeapon!==item.isWeapon)return {error:'같은 부위의 장비를 선택하세요. 무기와 다른 부위는 서로 직접 비교할 수 없습니다.'}
    if(weapon&&item.mods.skipped.some(t=>t.includes('원소 종류를 구분')))return {error:'장비 설명의 ‘원소 피해’를 화염·냉기·번개로 구분해 입력하세요. 예시 형식은 “화염 피해: 12-24”입니다.'}
    if(weapon&&(info.shield||item.incompatible))return {error:'스킬 계열과 맞는 무기인지 확인하세요. 방패 공격은 방패 수치를 직접 입력하세요.'}
    if((idx?x.itemB:x.itemA).trim()&&!item.mods.applied.length)return {error:'이 장비에서 적용 가능한 수치를 읽지 못했습니다. 옵션과 표기 형식을 확인하세요.'}
    const input={...shared,base:weapon?item.base:keyed(k=>[x[k+'Min'],x[k+'Max']]),rate:weapon?item.rate:x.rate,crit:weapon?item.crit:x.crit}
    if(practice)Object.assign(input,{base:{phys:[10,20]},rate:1.5,crit:5})
    if(weapon&&!Object.keys(item.base).length)return {error:'무기 상단에 표시된 피해 범위와 유형을 확인하세요.'}
    if(!(input.effectiveness>0))return {error:'기본 수치에서 스킬 피해 배율을 직접 확인해 주세요.'}
    if(!(input.fixedRate>0||input.rate>0))return {error:'초당 공격·시전 또는 발동 횟수가 필요합니다.'}
    if(input.crit==null||input.crit==='')return {error:'기본 치명타 확률을 입력하세요. 치명타를 제외하려면 0을 입력하세요.'}
    const mods=[...gems,...passives,item.mods]
    if(!idx&&!model)model={input,mods,conditions}
    return calculateDPS(input,mods,conditions)
   }
   const a=run(0),other=!preview?.snapshot&&!ctx.efficiency&&x.itemB.trim()?run(1):null
   return {a,model,other,nodes,items,primary,charged,allGems,activeNodes,common,appliedNodes,run,withCharge}
  }
  function renderResults(){
   const inputError=all('[data-dps][type=number]').find(f=>!f.closest('[data-dps-pane="test"]')&&!f.validity.valid)
   x.invalidFields=!!inputError
   const {a,other,nodes,items,primary,charged,allGems,activeNodes,common,appliedNodes,run,withCharge}=calculate(inputError)
   updateSheet?.(a.error?null:a.total,x.example)
   if($('#chargePreview'))$('#chargePreview').innerHTML=x.modelCharges?(a.charges>0?`<p>소모 ${a.charges}개 · 한도 ${a.limit}개 · 소모 보존 ${fmt(a.saved*100)}% · 충전당 효과 두 배 ${fmt(a.doubled*100)}% · ${a.supply==null?'수급 제한 없음':'예상 수급 초당 '+fmt(a.supply)+'개'}</p>`:'<small>격분 소모 조건과 기본 피해를 먼저 확인하세요.</small>'):''
   const warnings=unique([charged?'격분 충전 획득·보존·두 배 확률을 적용한 기대값입니다.':'',...(audit.warnings||[]),...(plan.warnings||[]),plan.remaining<0?'정신력 초과로 정신력 젬 효과는 계산에서 제외했습니다.':'',
    ...(!x.includeGems||plan.remaining<0?[]:buffs.flatMap(g=>g.supports.filter(v=>v.selected).map(v=>g.name+'에 연결한 '+v.name+'의 간접 효과는 제외했습니다.'))),
    ...info.notes||[],x.fixedRate>0?'입력한 발동 횟수가 속도와 재사용 시간 계산을 대체합니다.':'',
    x.example?'연습 무기의 임의 수치입니다. 실제 장비를 넣어 다시 비교하세요.':'',
    info.kind==='manual'?'공개 자료에 수치가 부족해 직접 입력한 값을 사용합니다.':''])
   const applied=[],skipped=[]
   for(const {name,mods} of [{name:skill.name,mods:primary},...allGems,...activeNodes,{name:'장비 A',mods:items[0].mods},...(other?[{name:'장비 B',mods:items[1].mods}]:[])]){
    applied.push(...mods.applied.map(line=>name+' · '+line))
    skipped.push(...mods.skipped.map(line=>name+' · '+line))
   }
   const review=!!(warnings.length||skipped.length||audit.checks.some(r=>r.status!=='ok'))
   const confidence=a.error?'계산 보류':x.example?'연습 수치':review?'일부 반영':'기본 명중 추정'
   const metric=(label,value,note)=>`<div><small>${label}</small><strong>${value}</strong><small>${note}</small></div>`
   const color={phys:'#c4d0db',fire:'#f69978',cold:'#85d8f2',lightning:'#eac267',chaos:'#bb9fef',dot:'#7ce4ce'}
   const series=a.error?[]:[...entries(a.channels),['dot',a.total-a.direct]].filter(([,v])=>v>1e-8)
   let offset=0
   $('#dpsOverview').innerHTML=`<div class="dps-metrics">
    ${metric('예상 DPS · 현재 A',`<span id="dpsTotal">${fmt(a.total)}</span>`,confidence)}
    ${metric('조건 미충족',fmt(a.off?.total),'추가 조건 제외')}
    ${metric('조건 충족',fmt(a.on?.total),a.error?'—':'유효 비율 '+fmt(a.uptime*100)+'%')}
    ${metric('교체 후보 B',fmt(other?.total),other&&!other.error&&!a.error?delta(a.total,other.total):'장비 교체에서 입력')}</div>
    ${a.error?`<p class="dps-note" role="status">${e(a.error)}${attack&&!unsupported&&!info.shield?' 연습 무기로 먼저 확인할 수도 있습니다.':''}</p>`:`<div class="dps-key">${series.map(([k,v])=>`<small>${channels[k]||'상태 이상'} ${fmt(v)} · ${fmt(v*100/a.total)}%</small>`).join('')}</div>
    <svg width="100%" height="7" viewBox="0 0 100 1" preserveAspectRatio="none" class="dps-bars" aria-hidden="true">${series.map(([k,v])=>{const start=offset;offset+=v*100/a.total;return `<rect x="${start}" width="${offset-start}" height="1" fill="${color[k]}"/>`}).join('')}</svg>
    <p class="note">평균 명중 ${fmt(a.mean)} · 초당 사용 ${fmt(a.uses)}회 · 초당 명중 ${fmt(a.frequency)}회 · 치명타 ${fmt(a.crit*100)}% · ${x.example?'연습용 예시 · ':''}인식 ${applied.length}개 · 제외 ${skipped.length}개</p>
    ${a.sustainable<+x.uptime/100?`<p class="dps-note">충전 수급이 부족해 적용 비율을 ${fmt(a.sustainable*100)}%로 제한했습니다.</p>`:''}`}
    ${other?.error?`<p class="dps-note">교체 후보 B · ${e(other.error)}</p>`:''}
    ${plan.remaining<0?'<p class="dps-note">정신력이 부족합니다. 정신력 젬의 수치 효과를 제외했습니다.</p>':''}`
   $('#dpsSources').innerHTML=`<h3>${confidence} · ${e(info.source)}</h3><p>신뢰도는 자료와 적용 범위에 따라 구분합니다. 실제 적중률이나 정확도를 검증한 비율은 아닙니다.</p>${lines(warnings)}
    <details><summary>적용한 수치 · ${applied.length}개</summary>${lines(applied)}</details>
    <details><summary>조건·방어 등 제외한 효과 · ${skipped.length}개</summary>${lines(skipped)}</details>`
   $('#gemImpact').innerHTML=allGems.length?table(['젬','수치 반영 범위','추가 시 변화'],allGems.map(({name,mods})=>{
    const other=mods.applied.length&&!a.error?run(0,appliedNodes,common.filter(m=>m!==mods)):null
    return `<tr><td>${e(name)}</td><td>${coverage(mods)}</td><td>${other&&!other.error?delta(other.total,a.total):'미산정'}</td></tr>`
   }).join('')):''
   $('#dpsGear').innerHTML=(other&&!a.error&&!other.error?table(['비교 항목','현재 A','후보 B','변화'],entries({mean:'평균 명중',uses:'초당 사용',direct:'직접 명중 DPS',total:'총 DPS'}).map(([k,v])=>`<tr><td>${v}</td><td>${fmt(a[k])}</td><td>${fmt(other[k])}</td><td>${delta(a[k],other[k])}</td></tr>`).join('')):'')+
    items.map((it,i)=>`<h3>장비 ${i?'B':'A'} · ${coverage(it.mods)} · 인식 ${it.mods.applied.length}개</h3>${lines(it.mods.applied)}${lines(it.mods.skipped)}`).join('')
   $('#dpsAilments').innerHTML=a.error?'':table(['효과','확률','지속','평균 중첩','DPS'],a.ailments.map(row=>`<tr><td>${ailmentTypes[row.k].label}</td><td>${fmt(row.p*100)}%</td><td>${fmt(row.duration)}초</td><td>${fmt(row.stacks)} / ${row.cap}</td><td>${fmt(row.dps)}</td></tr>`).join(''))

   if(x.view==='passives'){
    $('#dpsRoutes').innerHTML=!route||a.error||!x.includeTree?'':table(['연결된 경로','일반 지점','예상 DPS','현재와 비교'],route.candidates.map((c,i)=>{
     const effects=c.ids.map(id=>withCharge(graph.nodes[id],nodeMods(graph.nodes[id],skill,b.weapon)))
     const value=run(0,[...effects,...activeNodes.filter(n=>n.asc).map(n=>n.mods)]).total
     return `<tr class="${i===route.index?'dps-current':''}"><td>${e(c.label)}${i===route.index?' · 현재':`<button class="subtle" data-pick-route="${i}">이 경로 적용</button>`}</td><td>${c.ids.length}</td><td>${fmt(value)}</td><td>${delta(a.total,value)}</td></tr>`
    }).join(''))
    for(const el of all('[data-pick-route]'))el.onclick=()=>{
     if(!route.choose(+el.dataset.pickRoute)){toast('배분 조건이 바뀌었습니다. 다시 계산하세요.');return}
     ctx.refresh()
     toast('선택한 경로를 길잡이 트리에 반영했습니다.')
    }
    const query=String(x.filter||'').toLowerCase().replace(/\s/g,'')
    const hits=nodes.filter(v=>[v.name,...v.mods.applied,...v.mods.skipped].join(' ').toLowerCase().replace(/\s/g,'').includes(query))
    $('#dpsNodes').innerHTML=a.error?lines([a.error]):table(['지점','근거 및 제외 효과','DPS 변화량','상승률'],hits.map(row=>{
     const included=activeNodes.includes(row)
     const applied=row.mods.applied.length>0
     const alternative=applied?run(0,included?appliedNodes.filter(m=>m!==row.mods):[...appliedNodes,row.mods]).total:null
     const before=included?alternative:a.total,after=included?a.total:alternative
     return {row,included,diff:applied?after-before:null,pct:applied?changePct(before,after):null}
    }).sort((u,v)=>(v.pct??-Infinity)-(u.pct??-Infinity)).map(({row,included,diff,pct})=>`<tr data-dps-node="${e(row.id)}"><td>${e(row.name)}<small>${row.asc?'전직':'일반'} · ${included?'배분됨':'추가 가정'} · ${coverage(row.mods)}</small></td>
     <td>${lines(row.mods.applied)}${row.mods.skipped.length?`<details><summary>제외 ${row.mods.skipped.length}건</summary>${lines(row.mods.skipped)}</details>`:''}</td>
     <td>${signed(diff)}</td><td class="${pct>0?'gain':pct<0?'loss':''}">${diff==null?'미산정':pc(pct)}</td></tr>`).join('')||'<tr><td colspan="4">일치하는 노드가 없습니다.</td></tr>')
   }
   const timed=x.measureType==='timed'
   $('#dps-seconds').closest('label').hidden=!timed
   const actual=timed?(+x.seconds>0?+x.measured/+x.seconds:0):+x.measured
   const estimate=a[timed?'total':x.measureType]
   const m=$('#dps-measured').validity.valid&&(!timed||$('#dps-seconds').validity.valid)?measure(estimate,actual):null
   const term=$('[data-dps="measureType"]').selectedOptions[0].textContent
   lastRecord=m?{term,actual,estimate,percent:m.percent,level,example:x.example}:null
   $('#dpsMeasured').innerHTML=m?`<p>예상 ${fmt(estimate)} · 실측 ${fmt(actual)} · 차이 ${signed(m.difference)} · <strong>오차율 ${pc(m.percent)}</strong></p>`:'<p>예상값을 계산한 뒤 양수인 실제 수치를 입력하세요.</p>'
   $('[data-cmd="store"]').disabled=!m
   $('#dpsHistory').innerHTML=x.history.length?table(['기록','예상','실측','오차율'],x.history.map(r=>`<tr><td>${e(r.term)} · 젬 ${r.level}레벨 ${r.example?' · 예시':''}</td><td>${fmt(r.estimate)}</td><td>${fmt(r.actual)}</td><td>${pc(r.percent)}</td></tr>`).join('')):''
  }
  for(const input of all('[data-dps]')){
   input.oninput=()=>{
    const id=input.dataset.dps
    x[id]=input.type==='checkbox'?input.checked:input.value
    if(id==='itemA'||id==='itemB')x.example=/(?:연습 무기|Practice Weapon) [AB]/.test(x.itemA+x.itemB)
    renderResults()
   }
  }
  $('#dpsLevel').onchange=ev=>ctx.setLevel(+ev.target.value)
  for(const btn of all('[data-scenario]'))btn.onclick=()=>ctx.switchScenario(btn.dataset.scenario)
  for(const btn of all('[data-dps-tab]'))btn.onclick=()=>{enablePane(btn.dataset.dpsTab);renderResults()}
  for(const btn of all('[data-cmd]'))btn.onclick=()=>{
   switch(btn.dataset.cmd){
    case 'example':
     ;[x.itemA,x.itemB]=localizeExamples('dps',samples).map(text=>text.replace('종류: 활','종류: '+b.weapon).replace('{weapon}',localize(b.weapon)))
     x.example=true
     if(toxic&&!(+x.fixedRate>0))x.fixedRate=1/15
     break
    case 'defaults':Object.assign(x,buildBase(info),{componentOK:false});break
    case 'reset':session.delete(key);break
    case 'route':ctx.openPassives();return
    case 'store':if(lastRecord){x.history.unshift(lastRecord);x.history.length=Math.min(10,x.history.length);renderResults()}return
    case 'import':{
     const draft=gearDraft()
     if(!draft.current&&!draft.candidate){toast('장비 추천·진단에서 먼저 비교할 장비를 붙여넣으세요.');return}
     x.itemA=draft.current;x.itemB=draft.candidate;x.example=false
     toast(draft.slot+' 비교 내용을 가져왔습니다.');break
    }
    case 'clear':x.itemA=x.itemB='';x.example=false;break
    case 'swap':[x.itemA,x.itemB]=[x.itemB,x.itemA];break
   }
   mount(host,ctx)
  }
  enablePane(x.view)
  renderResults()
 }
}
