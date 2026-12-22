import {language} from './locale.js'
import {measure} from './dps.js'

const charges=[0,1,3]
const fmt=n=>Number.isFinite(n)?n.toLocaleString(language(),{maximumFractionDigits:3}):'—'
const signed=n=>Number.isFinite(n)?(Math.abs(n)<.0005?'0':(n>0?'+':'')+fmt(n)):'—'
const percent=n=>Number.isFinite(n)?signed(n)+'%':'—'
const decimal=s=>/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s.trim())&&+s<=1e15?+s:NaN
const blankRun=()=>({damage:'',time:''})
const blankSheet=()=>({context:'',enemy:'',estimate:'',source:'',hit0:'',hit1:'',hit3:'',runs:Array.from({length:3},blankRun)})

// Use the same reviewed conditions as the calculator, even if a particular
// scenario has the gates turned off. Never assume old numbers after a patch.
export function volleyHypotheses(conditions){
 const per=conditions.find(c=>c.id==='frenzy-per'&&c.perCharge)?.more
 const used=conditions.find(c=>c.id==='frenzy-used'&&!c.perCharge)?.more
 if(![per,used].every(n=>Number.isFinite(n)&&n>=0))return null
 return {per,used,ratios:charges.map(n=>n?(1+per*n/100)*(1+used/100):1)}
}

export function compareHits(draft,hypothesis){
 let baseline
 return charges.map((k,i)=>{
  const raw=draft['hit'+k].trim()
  const hits=raw?raw.split(/\s+/).map(decimal):[]
  const invalid=hits.some(n=>!(n>0))
  const mean=invalid||!hits.length?NaN:hits.reduce((sum,n)=>sum+n,0)/hits.length
  if(!k)baseline=mean
  const ratio=mean/baseline
  const gap=hypothesis?measure(ratio,hypothesis.ratios[i])?.percent:undefined
  return {k,invalid,count:hits.length,mean,ratio,gap}
 })
}

export function compareRuns({estimate,runs}){
 const expected=decimal(estimate)
 const badEstimate=!!estimate.trim()&&!Number.isFinite(expected)
 let count=0,total=0,duration=0,excluded=0
 const rows=runs.map(({damage,time})=>{
  const amount=decimal(damage),seconds=decimal(time)
  const dps=amount/seconds
  if(seconds>0&&Number.isFinite(dps)){
   count++
   total+=amount
   duration+=seconds
   return {dps,invalid:false}
  }
  const invalid=!!(damage.trim()||time.trim())
  if(invalid)excluded++
  return {dps:NaN,invalid}
 })
 const actual=total/duration
 return {badEstimate,rows,count,total,duration,excluded,actual,difference:expected-actual,error:measure(expected,actual)?.percent}
}

export function mountVolleySheet(root,draft,{conditions,level,boss,build,e}){
 if(!draft.runs)Object.assign(draft,blankSheet())
 const $=selector=>root.querySelector(selector)
 const hypothesis=volleyHypotheses(conditions)
 const card=(k,i)=>`<article>
  <div class="footrow"><label for="hit${k}">충전 ${k}개</label><small>${hypothesis?'가설 '+fmt(hypothesis.ratios[i])+'배':'가설 보류'}</small></div>
  <textarea rows="2" id="hit${k}" aria-label="충전 ${k}개 명중 피해" aria-describedby="bad${k}" spellcheck="false" placeholder="한 발씩 피해량 입력"></textarea>
  <div id="bad${k}" class="vs-warn"></div>
  <div class="footrow"><small>성공한 명중 수</small><b id="n${k}"></b></div>
  <div class="footrow"><small>평균 피해</small><output id="mean${k}"></output></div>
  <div class="footrow"><small>실측 배율</small><output id="ratio${k}"></output></div>
  <div class="footrow"><small>가설 대비 차이</small><b id="gap${k}"></b></div>
 </article>`
 root.innerHTML=`
  <div class="footrow"><div><h2>나선 사격 공세 실측 기록표</h2>
   <small>${boss?'보스전':'일반 사냥'} · 젬 ${level}레벨 · 자료 ${e(build)}</small></div>
   <div class="vs-actions"><button id="print" class="muted" data-volley-print>인쇄 · PDF 저장</button><button id="reset" class="subtle">기록표 초기화</button></div></div>
  <div id="vsConfirm" class="vs-actions" hidden>이 기록표의 입력값을 모두 지울까요?
   <button class="muted" id="cancelReset">취소</button><button class="muted" id="confirmReset">모두 지우기</button></div>
  <p class="note vs-screen">게임에서 직접 확인한 값만 입력하세요. 이 창을 닫거나 새로고침하면 기록이 사라집니다. 보관하려면 PDF로 저장하세요.</p>
  <div class="vs-context">
   <label>실험 조건<input id="context" placeholder="패치, 무기, 보조 젬 등"></label>
   <label>대상과 환경<input id="enemy" placeholder="적 이름, 난이도, 방어도와 저항 등"></label>
  </div>
  <h3><span>01</span> 격분 충전별 명중 피해</h3>
  <p>같은 장비와 적을 유지하고 실제로 소모한 충전 수에 따라 <b>한 발의 피해</b>를 공백이나 줄바꿈으로 구분해 적으세요. 천 단위 쉼표는 빼세요.</p>
  <p class="note">치명타와 빗나감, 지속 피해는 제외하고 충전 보존·효과 두 배 옵션을 빼세요. 화살 수와 연쇄 횟수는 곱하지 않습니다.</p>
  <div id="shots">${charges.map(card).join('')}</div>
  <p class="vs-key">${hypothesis?`가설은 충전당 ${fmt(hypothesis.per)}% 증폭과 소모 시 ${fmt(hypothesis.used)}% 증폭을 곱합니다.`:'두 증폭 수치를 확인할 수 없어 가설 비교를 보류합니다.'} 실측 배율은 각 평균을 충전 0개 평균으로 나눈 값입니다. 적 방어도와 피해 편차에 따라 결과가 달라질 수 있습니다.</p>
  <h3><span>02</span> 실제 전투 DPS 비교</h3>
  <p>같은 조건으로 여러 번 측정하세요. 충전 준비와 빗나간 시간도 포함하고, 예상에 반영한 피해원만 합산하세요. 총피해나 시간을 모르면 해당 회차는 비워 두세요.</p>
  <div class="vs-actions vs-estimate">
   <label>예상 DPS<input id="estimate" inputmode="decimal" placeholder="직접 입력 또는 현재 A 가져오기"></label>
   <button class="muted" id="useEstimate">현재 A 가져오기</button><small id="currentA" class="vs-screen"></small><small id="vsSource"></small>
  </div>
  <div id="runs"></div>
  <div class="vs-actions"><button class="muted" id="add">＋ 전투 추가</button><small id="vsCount"></small></div>
  <div class="vs-warn" id="issues" role="status"></div>
  <div class="dps-metrics" aria-live="polite">
   <div><small>실측 평균 DPS</small><strong id="actual"></strong></div>
   <div><small>누적 시간(초)</small><strong id="duration"></strong></div>
   <div><small>예상 − 실측</small><strong id="diff"></strong></div>
   <div><small>오차율</small><strong id="error"></strong></div>
  </div>
  <p class="vs-key">실측 평균 DPS는 총피해 합계를 누적 시간으로 나눕니다. 오차율은 (예상 − 실측) ÷ 실측 × 100입니다. 양수면 예상이 더 높고 음수면 더 낮습니다.</p>`

 function mirror(el){
  const span=document.createElement('span')
  span.className='paper'
  el.after(span)
  const sync=()=>{span.textContent=el.value||'—'}
  el.addEventListener('input',sync)
  sync()
 }
 function addRow(run){
  const el=document.createElement('div')
  el.className='vs-run'
  el.innerHTML=`<span></span><label>총피해<input class="damage" inputmode="decimal" placeholder="피해량"></label>
   <label>전투 시간(초)<input class="time" inputmode="decimal" placeholder="초 단위"></label>
   <div><small>전투 DPS</small><output></output></div><button class="subtle">삭제</button>`
  for(const field of el.querySelectorAll('input')){
   field.value=run[field.className]
   field.oninput=()=>{run[field.className]=field.value;updateRuns()}
   mirror(field)
  }
  el.querySelector('button').onclick=()=>{
   draft.runs.splice(draft.runs.indexOf(run),1)
   el.remove()
   if(!draft.runs.length)appendRun()
   updateRuns()
  }
  $('#runs').append(el)
  return el
 }
 function appendRun(){
  const run=blankRun()
  draft.runs.push(run)
  return addRow(run)
 }
 function updateHits(){
  for(const {k,invalid,count,mean,ratio,gap} of compareHits(draft,hypothesis)){
   $('#hit'+k).setAttribute('aria-invalid',String(invalid))
   $('#bad'+k).textContent=invalid?'양수만 공백으로 구분하세요. 이 칸의 계산을 보류합니다.':''
   $('#n'+k).textContent=invalid?'—':count+'회'
   $('#mean'+k).textContent=fmt(mean)
   $('#ratio'+k).textContent=Number.isFinite(ratio)?fmt(ratio)+'배':'—'
   $('#gap'+k).textContent=percent(gap)
  }
 }
 function updateRuns(){
  const result=compareRuns(draft)
  const {count,total,duration,actual,excluded,badEstimate}=result
  $('#estimate').setAttribute('aria-invalid',String(badEstimate))
  $('#vsSource').textContent=draft.source
  const nodes=$('#runs').children
  result.rows.forEach(({invalid,dps},i)=>{
   const el=nodes[i]
   el.firstElementChild.textContent=(i+1)+'회'
   el.querySelector('button').setAttribute('aria-label',(i+1)+'회차 삭제')
   for(const input of el.querySelectorAll('input'))input.setAttribute('aria-invalid',String(invalid))
   el.querySelector('output').textContent=fmt(dps)
  })
  $('#vsCount').textContent=count+'회 반영 · 총피해 '+(count?fmt(total):'—')
  $('#issues').textContent=[badEstimate?'예상 DPS는 0 이상의 숫자로 입력하세요.':'',excluded?`${excluded}회 제외 · 총피해는 0 이상, 시간은 0보다 크게 입력하세요.`:''].filter(Boolean).join(' ')
  $('#actual').textContent=fmt(actual)
  $('#duration').textContent=count?fmt(duration):'—'
  $('#diff').textContent=signed(result.difference)
  $('#error').textContent=percent(result.error)
 }
 function restore(){
  for(const id of ['context','enemy','estimate','hit0','hit1','hit3']){
   const field=$('#'+id)
   field.value=draft[id]
   if(!field.nextElementSibling?.classList.contains('paper'))mirror(field)
   else field.nextElementSibling.textContent=field.value||'—'
   field.oninput=()=>{
    draft[id]=field.value
    if(id==='estimate'){draft.source='';updateRuns()}
    if(id.startsWith('hit'))updateHits()
   }
  }
  $('#runs').replaceChildren()
  draft.runs.forEach(addRow)
  updateHits()
  updateRuns()
 }
 $('#add').onclick=()=>{const row=appendRun();updateRuns();row.querySelector('input').focus()}
 $('#reset').onclick=()=>{$('#vsConfirm').hidden=false;$('#cancelReset').focus()}
 $('#cancelReset').onclick=()=>{$('#vsConfirm').hidden=true;$('#reset').focus()}
 $('#confirmReset').onclick=()=>{
  Object.assign(draft,blankSheet())
  restore()
  $('#cancelReset').click()
 }
 $('#print').onclick=()=>{
  const bridge=window.webkit?.messageHandlers?.printVolley
  if(bridge)bridge.postMessage('print')
  else window.print()
 }
 restore()
 return function setEstimate(value,example){
  const available=Number.isFinite(value)&&value>=0&&value<=1e15
  $('#useEstimate').disabled=!available
  $('#currentA').textContent=available?(example?'연습 무기 A · ':'현재 A · ')+fmt(value):'기본 수치 또는 장비를 입력하세요.'
  $('#useEstimate').onclick=()=>{
   if(!available)return
   const field=$('#estimate')
   field.value=String(+value.toFixed(3))
   field.dispatchEvent(new Event('input'))
   draft.source=example?'연습 무기 A에서 복사한 예시 수치':'현재 A에서 복사한 값'
   updateRuns()
  }
 }
}
