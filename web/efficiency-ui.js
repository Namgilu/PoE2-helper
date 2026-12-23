import {language} from './locale.js'
import {calculateDPS} from './dps.js'
import {stats,evaluate,equivalent,localIncreases} from './efficiency.js'
import {mountSlots} from './efficiency-slots.js'
import {renderCurve} from './efficiency-chart.js'

const fmt=n=>Number.isFinite(n)?(Math.abs(n)>0&&Math.abs(n)<.001?n.toPrecision(2):n.toLocaleString(language(),{maximumFractionDigits:3})):'—'
const signed=n=>(n>0?'+':'')+fmt(n)
const pct=n=>Number.isFinite(n)?signed(n)+'%':'—'
const unit=key=>({'%':'%',pp:'%p',flat:''})[stats[key].unit]
const range=key=>stats[key].unit==='flat'&&!stats[key].integer
const localFields={localInc:'기존 물리 피해 증가 %',localSpeedInc:'기존 공격 속도 증가 %',localCritInc:'기존 치명타 확률 증가 %'}
const defaults=local=>local?
 [{key:'localPhys',value:10},{key:'localFlat',value:1,max:3}]:
 [{key:'inc',value:10},{key:'speed',value:5}]

export function mountEfficiency(host,ctx){
 const {x,model,info,e,icon,b,skill,openDps,snapshot,setLocal,pendingOption}=ctx
 const $=q=>host.querySelector(q)
 const all=q=>[...host.querySelectorAll(q)]
 const state=x.efficiency
 const weapon=model.attack&&!info.shield
 const canPractice=weapon&&info.kind==='attack'&&!info.requiresRate&&skill.id!=='Toxic_Domain'&&!skill.unreviewed
 // The demo never writes to the DPS session or leaks into other equipment estimates.
 const empty=canPractice&&!x.invalidFields&&!x.itemA.trim()&&!x.rate&&
  !['phys','cold','fire','lightning','chaos'].some(k=>+x[k+'Max']>0||+x[k+'Min']>0)
 const practice=empty&&!!model.error
 const initial=practice?snapshot(true):model
 const local=weapon&&Number.isFinite(initial.localInc)&&initial.input?.base?.phys?.[1]>0
 const keys=Object.keys(stats).filter(key=>(!stats[key].attackOnly||model.attack)&&(!stats[key].local||weapon)&&
  (key!=='chargeCap'||skill.id==='Spiral_Volley'))
 const options=(key)=>keys.map(k=>`<option value="${k}" ${k===key?'selected':''}>${e(stats[k].label)}</option>`).join('')
 state.pair??=defaults(local)
 if(pendingOption&&keys.includes(pendingOption.key))state.pair[1]={...pendingOption}
 state.slots??={}
 state.graph??={}
 let active=initial
 const inferred=localIncreases(x.itemA)
 const baseLabel=practice?'연습 무기':model.example?'DPS 검증 · 연습 수치':'DPS 검증 · 현재 A'
 const counts=initial.mods?.reduce((a,m)=>a+(m.skipped?.length||0),0)||0
 host.innerHTML=`<div class="ef-root">
  <section class="ef-header panel">
   <div class="ef-context">
    <div><h2>${icon('chart',22)} 옵션 효율 분석</h2>
     <div class="ef-identity"><strong data-entry="${e(skill.id)}">${e(skill.name)}</strong><span>젬 ${b.gemLevel}레벨</span>
      <span>${ctx.scenario==='boss'?'보스전':'일반 사냥'}</span></div>
    </div>
    <div class="ef-base"><div><small>${baseLabel}</small><b id="efBase"></b></div>
     <button class="muted" id="efGear">${icon('sword',16)} 장비 A 입력</button>
     <button class="subtle" id="efDps">DPS 설정 ${icon('right',14)}</button></div>
   </div>
   ${practice?'<p class="ef-caution">연습 예시입니다. 물리 피해 10~20, 초당 공격 1.5회, 치명타 확률 5%인 가상 무기를 사용합니다. 실제 장비는 장비 A에 입력하세요.</p>':
     model.example?'<p class="ef-caution">연습 수치가 포함된 예시입니다.</p>':''}
   <p class="ef-caution" id="efProblem" role="status" hidden></p>
   ${!initial.error&&weapon&&!practice?`<details class="ef-locals" ${!Number.isFinite(initial.localInc)?'open':''}><summary>무기 상단에 이미 반영된 증가율</summary>
    <p class="note">무기 자체 옵션의 합계만 입력하세요. 직접 확인한 값이 없으면 비워 두세요. 기존 증가가 없다고 확인한 경우에만 0을 입력합니다.</p>
    <div>${Object.entries(localFields).map(([k,label])=>`<label>${label}<input data-local="${k}" type="number" min="-99.99" max="10000" step="any" value="${e(x.local?.values[k]??'')}" placeholder="${inferred[k]??'확인 필요'}"></label>`).join('')}</div>
   </details>`:''}
   ${!initial.error?`<details class="ef-assumptions"><summary>계산 기준과 제외 항목</summary>
    <p>현재 A에 각 옵션을 하나씩 더해 단일 대상 DPS를 다시 계산합니다. 전체 교체 효과나 실제 인게임 측정값과 다를 수 있습니다.</p>
    ${weapon?'<p>계산 시 무기 상단에 표시된 피해와 속도, 치명타 확률을 우선합니다.</p>':''}
    <p><span>선택한 젬 반영</span> · <b>${x.includeGems?'켜짐':'꺼짐'}</b>　<span>패시브 배분 반영</span> · <b>${ctx.route&&x.includeTree?'켜짐':'꺼짐'}</b>　<span>제외된 줄</span> · ${counts}</p>
    ${(info.notes||[]).map(n=>`<p>${e(n)}</p>`).join('')}
    ${counts?'<p>제외된 옵션과 발동 조건은 DPS 검증에서 확인하세요.</p>':''}
    ${ctx.plan.remaining<0?'<p>정신력이 부족합니다. 정신력 젬의 수치 효과는 계산에서 제외했습니다.</p>':''}
   </details>`:''}
  </section>
  <div class="ef-grid" id="efCompare">
   <section class="panel">
    <div class="footrow"><h2>${icon('compare',20)} 옵션 A/B 비교</h2><button class="subtle" id="efReset">옵션 초기화</button></div>
    <div class="ef-editors" id="efEditors"></div>
    <div id="efVerdict" aria-live="polite"></div>
   </section>
   <section class="panel ef-chart">
    <h2>${icon('chart',20)} 효율 변화와 손익분기점</h2>
    <small>슬라이더로 기준을 바꿔 두 옵션의 추가 DPS를 비교하세요. 빌드에는 저장되지 않습니다.</small>
    <div id="efCurve"></div>
   </section>
  </div>
  <section class="panel" id="efWeights">
   <div class="footrow"><h2>${icon('list',20)} 능력치 1단위 가치와 환산</h2>
    <button id="efAll" class="muted" aria-pressed="${!!state.all}">모든 옵션 보기</button></div>
   <p class="note">각 능력치를 1씩 올렸을 때의 변화입니다. 환산 열은 옵션 A와 같은 DPS를 내는 수치입니다. 추가 피해는 최솟값과 최댓값을 함께 올립니다.</p>
   <div id="efTable"></div>
   <small>환산값은 현재 빌드 기준의 근삿값입니다. 상한이나 발동 조건 때문에 같은 효과를 낼 수 없는 경우 —로 표시합니다.</small>
   ${model.attack?'<small>민첩과 정확도 수치는 명중률로 직접 환산하지 않습니다. 실제 명중률을 입력해 비교하세요.</small>':''}
  </section>
  <section class="panel" id="efSlots"></section>
 </div>`
 $('#efDps').onclick=()=>openDps('base')
 $('#efGear').onclick=()=>openDps('gear')
 function editor(i){
  const option=state.pair[i],letter=i?'B':'A'
  if(range(option.key))option.max??=option.value
  const {key,value,max}=option
  const input=(field,val,name)=>`<label>${name}<input type="number" data-ef-amount="${field}" id="ef${letter}${field}" min="0" max="${stats[key].integer?99:100000}" step="${stats[key].integer?1:'any'}" value="${e(val)}" required></label>`
  return `<div class="ef-editor ef-${letter.toLowerCase()}">
   <div class="ef-row"><b>${letter}</b><select id="ef${letter}" data-ef-option="${i}" aria-label="옵션 ${letter}">${options(key)}</select></div>
   <div class="ef-amount">${range(key)?input('value',value,'최소')+input('max',max,'최대'):input('value',value,'추가 수치')+`<span>${unit(key)}</span>`}</div>
   <div class="ef-output" id="efResult${letter}"></div>
  </div>`
 }
 function editors(){
  $('#efEditors').innerHTML=editor(0)+editor(1)
  all('.ef-editor').forEach((el,i)=>{
   el.querySelector('select').onchange=ev=>{
    const key=ev.target.value
    state.pair[i]={key,value:range(key)||stats[key].integer?1:10,...(range(key)?{max:3}:{})}
    editors();draw()
    all('[data-ef-option]')[i].focus({preventScroll:true})
   }
   for(const field of el.querySelectorAll('input'))field.oninput=()=>{
    state.pair[i][field.dataset.efAmount]=field.validity.valid?field.value:''
    draw()
   }
  })
 }
 function replace(i,option){
  if(!keys.includes(option.key))return
  state.pair[i]={...option}
  editors();draw()
  $('#efCompare').scrollIntoView({block:'nearest'})
  all('[data-ef-option]')[i].focus({preventScroll:true})
 }
 function weights(a){
  const rows=keys.map(key=>({key,...evaluate(active,{key,value:1})}))
   .sort((u,v)=>(v.delta??-Infinity)-(u.delta??-Infinity))
  const visible=state.all?rows:rows.filter(r=>!r.error&&Math.abs(r.delta)>1e-9).slice(0,10)
  $('#efTable').innerHTML=visible.length?`<table><thead><tr><th>옵션</th><th>1단위당 DPS</th><th>변화율</th><th>A와 같은 효과</th><th>비교</th></tr></thead>
   <tbody>${visible.map(r=>{
    const k=r.key
    const amount=!r.error&&a.delta>1e-9?equivalent(active,a.total,k):null
    return `<tr data-weight="${k}"><td>${e(stats[k].label)} <small>+1${unit(k)}</small></td>
     ${r.error?`<td colspan="3"><small>${e(r.error)}</small></td>`:
     `<td class="${r.delta>0?'gain':r.delta<0?'loss':''}">${signed(r.delta)}</td><td>${pct(r.pct)}</td>
      <td>${amount==null?'—':`<button class="ef-same" data-equal="${k}" data-value="${e(amount)}" title="환산값을 B에 넣기">≈ ${fmt(amount)}${unit(k)}</button>`}</td>`}
     <td><span class="ef-pick">${[0,1].map(i=>`<button data-unit="${k}" data-side="${i}" title="1단위로 비교" ${r.error?'disabled':''}>${i?'B':'A'}</button>`).join('')}</span></td></tr>`
   }).join('')}</tbody></table>`:'<p class="note">현재 조건에서 변화가 없습니다. 모든 옵션 보기를 눌러 계산 조건을 확인하세요.</p>'
 }
 function draw(){
  const [a,b]=state.pair.map(opt=>evaluate(active,opt))
  for(const [id,r] of [['A',a],['B',b]]){
   $('#efResult'+id).innerHTML=r.error?`<small>${e(r.error)}</small>`:
    `<strong>${fmt(r.total)} <em>DPS</em></strong><span>${signed(r.delta)} · ${pct(r.pct)}</span>`
  }
  const valid=!a.error&&!b.error
  const diff=valid?a.total-b.total:0
  const tied=Math.abs(diff)<1e-7*Math.max(1,a.base)
  const outcome=!valid?'비교 보류':tied?'두 옵션의 예상 DPS가 같습니다.':Math.max(a.delta,b.delta)<=0?'두 옵션 모두 DPS를 높이지 않습니다.':diff>0?'A 우세':'B 우세'
  const physical=['localFlat','localPhys'].every(k=>state.pair.some(o=>o.key===k))
  $('#efVerdict').innerHTML=`<div class="ef-summary"><b>${outcome}</b>${valid&&!tied?`<span><span>예상 차이</span>　${fmt(Math.abs(diff))} DPS</span>`:''}</div>
   <small>${!valid?'입력값과 기존 증가율을 확인하세요.':physical?'무기 자체의 추가 피해에는 기존 물리 피해 증가율이 적용됩니다. 증가 옵션은 같은 무기의 기존 증가율에 더합니다.':'두 옵션은 같은 기준에 각각 적용됩니다. 피해 전환과 상한, 발동 빈도에 따라 결과가 달라집니다.'}</small>`
  renderCurve($('#efCurve'),{model:active,a:state.pair[0],b:state.pair[1],state:state.graph,e,fmt,signed})
  weights(a)
 }
 function render(){
  const result=active.error||!active.input?{error:active.error||'먼저 DPS 검증에서 기준 피해를 확인하세요.'}:calculateDPS(active.input,active.mods,active.conditions)
  $('#efBase').textContent=fmt(result.total)+' DPS'
  $('#efProblem').textContent=result.error||''
  $('#efProblem').hidden=!result.error
  $('#efCompare').hidden=$('#efWeights').hidden=!!result.error
  if(!result.error)draw()
  mountSlots($('#efSlots'),{...ctx,model:active,slotState:state.slots,onPick:opt=>replace(1,opt)})
 }
 $('#efReset').onclick=()=>{
  state.pair=defaults(weapon&&Number.isFinite(active.localInc)&&active.input?.base?.phys?.[1]>0)
  state.graph={};editors();draw()
 }
 $('#efAll').onclick=()=>{
  state.all=!state.all;$('#efAll').setAttribute('aria-pressed',String(state.all));weights(evaluate(active,state.pair[0]))
 }
 $('#efTable').onclick=ev=>{
  const btn=ev.target.closest('button')
  if(!btn)return
  const {unit:key,side,equal,value}=btn.dataset
  if(key)replace(+side,{key,value:1})
  if(equal)replace(1,{key:equal,value:+Number(value).toPrecision(9)})
 }
 for(const field of all('[data-local]'))field.oninput=()=>{
  const values={}
  for(const f of all('[data-local]'))if(f.value!==''||f.validity.badInput)values[f.dataset.local]=f.validity.valid?+f.value:null
  setLocal(values);active=snapshot();state.graph={}
  render()
 }
 editors()
 render()
}
