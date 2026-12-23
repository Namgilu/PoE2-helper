import {localize,language,localizeExamples} from './locale.js'
import {assessItem,pinnableItem} from './quick-assess.js'
import {quickEquipment} from './gear-ui.js'
import {readGear} from './gear-plan.js'
import {roles} from './guide.js'
import {ascTitle} from './ascendancy.js'
import {renderItemEfficiency,topItemImpact} from './efficiency-item.js'

const $=selector=>document.querySelector(selector)
const example=[
 '아이템 종류: 장화\n희귀도: 희귀\n연습용 장화 A\n--------\n아이템 레벨: 72\n--------\n이동 속도 15% 증가\n생명력 최대치 +90\n민첩 +20\n화염 저항 +32%',
 '아이템 종류: 장화\n희귀도: 희귀\n연습용 장화 B\n--------\n요구 사항: 레벨 55, 75 민첩\n--------\n아이템 레벨: 77\n--------\n이동 속도 30% 증가\n생명력 최대치 +110\n냉기 저항 +25%'
]
const bad={title:'장비를 확인할 수 없습니다',body:'식별한 장비 하나의 설명 전체를 다시 복사하세요.',tone:'warn'}
const clip=(s,n)=>Array.from(String(s)).slice(0,n).join('')
const focuses={balanced:'균형',damage:'피해 우선',survival:'생존 우선',boss:'보스전'}

export function makeQuickGear({api,box,e,icon,toast,compareWeapons,getEfficiencyModel,openEfficiency,state}){
 const mac=window.webkit?.messageHandlers?.quickGear
 const windows=!mac&&$('meta[name=platform]')?.content==='windows'
 const shortcut=()=>key==='combo'?(mac?'⌥ ⇧ G':'Alt + Shift + G'):key
 let key='combo',enabled=false,busy=false,notice='',controller,last
 const pinned=new Map()
 function sync(){
  const button=$('#quickLaunch')
  if(button){
   button.classList.toggle('is-on',enabled)
   button.title=enabled?'빠른 감정 켜짐 · '+shortcut():'장비 빠른 감정'
  }
  if(!$('#quickSheet'))return
  const toggle=$('#quickGearToggle')
  if(toggle){
   toggle.disabled=busy
   toggle.setAttribute('aria-pressed',String(enabled))
   toggle.textContent=busy?'연결 중…':enabled?'단축키 끄기':'단축키 켜기'
   $('#quickKey').disabled=busy||enabled
   $('#quickKey').value=key
   $('#quickState').textContent=enabled?'켜짐':'꺼짐'
   $('#quickState').classList.toggle('is-on',enabled)
   $('#quickKeyHint').textContent=shortcut()
  }
  $('#quickNotice').textContent=notice
 }
 function status(on,message=''){
  enabled=on
  busy=false
  notice=message.trim()
  sync()
  if(!$('#quickSheet')&&message)toast(message)
 }
 function draw(){
  if(!$('#quickResult'))return
  const el=$('#quickResult')
  el.hidden=!last
  if(!last){el.replaceChildren();return}
  el.dataset.tone=last.tone
  el.innerHTML=`<div class="footrow"><small>${e(last.caption)}</small><button id="quickForget" class="subtle">결과 지우기</button></div>
   <h3>${e(last.title)}</h3>${last.body.split('\n').map(line=>`<p>${e(line)}</p>`).join('')}<div id="quickEfficiency"></div>`
  renderItemEfficiency($('#quickEfficiency'),last.efficiency,{e,openEfficiency})
  $('#quickForget').onclick=()=>{last=null;draw()}
 }
 function buildLabel({profile,data,skill}){
  const branch=data.ascendancies[profile.build.branch]
  return [skill.name,branch?ascTitle(branch):roles[profile.role],'Lv. '+profile.level,profile.build.weapon,focuses[profile.build.focus]].join(' · ')
 }
 function context(){
  const {profile,data,skill,clipboard}=state()
  const source=quickEquipment(profile.lockedUnique&&data.items.find(i=>i.id===profile.lockedUnique))
  return {profile,data,skill,compareWeapons,getEfficiencyModel,status:source.status,settings:source.settings,currentForSlot:group=>{
   if(pinned.has(group))return pinned.get(group).text
   const raw=source.currentForSlot(group)
   if(raw)return raw
   const pasted=clipboard[0]
   return pasted&&!pasted.includes('연습용 활 A')&&!pasted.includes('Practice Bow A')&&readGear(pasted).group===group?pasted:''
  }}
 }
 function evaluate(text,source='단축키',practice=false){
  const ctx=context()
  if(practice){
   ctx.compareWeapons=null
   ctx.getEfficiencyModel=null
   ctx.profile={...ctx.profile,level:90,lockedUnique:''}
   ctx.currentForSlot=()=>localizeExamples('boots',example)[0]
   ctx.status={화염:80,target화염:75,민첩:82}
   ctx.settings={}
  }
  let result
  try {result=assessItem(text,ctx)}catch{result=null}
  const record=result?{
   title:clip(result.verdict+' · '+result.title,95),
   body:result.lines.slice(0,4).map(line=>clip(line,110)).join('\n'),
   tone:result.tone
  }:bad
  last={...record,caption:source+' · '+buildLabel(ctx),efficiency:result?.efficiency}
  draw()
  const lines=record.body.split('\n').map(line=>clip(localize(line),110))
  const impact=topItemImpact(last.efficiency)
  if(impact&&Array.from(lines[0]+' · '+impact).length<=110)lines[0]+=' · '+impact
  return {...record,title:clip(localize(record.title),95),body:lines.join('\n')}
 }
 // No raw item history. Native callbacks only receive the formatted verdict.
 window.quickGearEvaluate=text=>evaluate(text)
 window.addEventListener('quickgear-status',ev=>{
  if(mac)status(!!ev.detail?.enabled,String(ev.detail?.message||''))
 })
 async function connectWindows(){
  const connection=new AbortController()
  controller=connection
  try{
   const response=await api('quick-gear/start',{enable:true,key},connection.signal)
   const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
   let pending=''
   for(;;){
    const {value,done}=await reader.read()
    if(controller!==connection)return
    if(done)break
    pending+=value
    const lines=pending.split('\n')
    pending=lines.pop()
    for(const line of lines){
     if(!line)continue
     const packet=JSON.parse(line)
     if(packet.ready)status(true,'')
     if(packet.id&&enabled){
      const info=evaluate(packet.text)
      api('quick-gear/result',{id:packet.id,language:language(),...info},connection.signal).catch(()=>{
       if(controller===connection)status(true,'결과 창을 표시하지 못했습니다. 여기에서 판단 내용을 확인하세요.')
      })
     }
    }
   }
   if(controller===connection)status(false,'단축키 연결이 종료됐습니다.')
  }catch(err){
   if(controller===connection)status(false,err.message||'단축키를 등록하지 못했습니다. 다른 키를 선택하세요.')
  }finally{
   connection.abort()
   if(controller===connection)controller=null
  }
 }
 function stop(){
  if(mac&&(enabled||busy))mac.postMessage('disable')
  const active=controller
  controller=null
  active?.abort()
  status(false)
 }
 window.addEventListener('pagehide',stop)
 function toggle(event){
  if(!event.isTrusted||busy)return
  if(enabled){stop();return}
  busy=true;notice='';sync()
  if(mac)mac.postMessage(key==='combo'?'enable':'enable-'+key)
  else if(windows)connectWindows()
 }
 function drawPinned(){
  const node=$('#quickRegistered')
  if(!node)return
  node.innerHTML=[...pinned].map(([group,item])=>`<button class="muted" data-unpin="${e(group)}" title="비교 기준에서 제거">${e(group)} · ${e(item.title)} ${icon('close',14)}</button>`).join('')
  for(const button of node.querySelectorAll('[data-unpin]'))button.onclick=()=>{
   pinned.delete(button.dataset.unpin)
   drawPinned()
   $('#quickInputInfo').textContent='이 부위의 빠른 감정용 기준을 지웠습니다.'
  }
 }
 function open(){
  const current=state()
  box('장비 빠른 감정',`<div id="quickSheet">
    <div class="qg-build">${icon('gem',20)} <b>${e(buildLabel(current))}</b></div>
    ${current.demo?'<p class="note">연습용 트리와 별개로 빌드 가이드에 설정한 캐릭터를 사용합니다.</p>':''}
    ${mac||windows?`<section class="qg-mode">
    <div class="footrow"><h3>게임 중 감정 <small id="quickState"></small></h3>
     <button class="primary" id="quickGearToggle"></button></div>
    ${windows?'<p>PoE2 창이 앞에 있을 때 아이템 위에서 <kbd>Ctrl + C</kbd>를 직접 누르세요. 복사한 장비를 한 번 읽고 작은 창에 결과를 표시합니다.</p>':''}
    <label class="qg-key">복사 후 감정 키<select id="quickKey"><option value="combo">${mac?'⌥ ⇧ G':'Alt + Shift + G'}</option><option>F9</option><option>F10</option></select></label>
    <p>${windows?'게임 창을 인식하지 못하면 ':''}단축키를 켠 뒤 장비를 직접 복사하고 <kbd id="quickKeyHint"></kbd>를 누르세요. ${mac?'키보드 설정에 따라 F9·F10에 Fn 키가 필요합니다.':''}</p>
    <small>선택한 키는 다른 앱에서도 작동합니다. 키를 바꾸려면 먼저 끄세요. 창을 닫거나 새로고침하면 해제됩니다.</small>
    <details class="qg-practice"><summary>게임 없이 단축키 시험하기</summary>
     <p>단축키를 먼저 켜세요. 아래 장비 설명을 클릭한 뒤 <kbd>${mac?'⌘ C':'Ctrl + C'}</kbd>로 직접 복사하고 선택한 감정 키를 누르세요. 이전에 읽은 값은 새로 복사해야 합니다.</p>
     <textarea rows="4" id="quickSample" aria-label="연습용 활 설명" readonly>아이템 종류: 활
희귀도: 희귀
연습용 활 B
--------
물리 피해: 16-32
치명타 명중 확률: 5%
초당 공격 횟수: 1.20
--------
정확도 +25</textarea>
    </details>
    </section>`:'<p class="note">실행 파일에서 단축키를 켤 수 있습니다. 지금은 아래에 직접 붙여넣어 감정할 수 있습니다.</p>'}
    <p id="quickNotice" role="status"></p>
    <p class="note">게임에 키를 보내지 않습니다. 단축키를 직접 누르면 클립보드 텍스트를 한 번만 읽습니다. 장비 설명은 AI나 외부 서버로 보내지 않습니다.</p>
    <section id="quickResult" aria-live="polite" hidden></section>
    <div class="footrow qg-manual"><h3>직접 입력</h3><button class="subtle" id="quickTry">장화 교체 예시 ${icon('right',16)}</button></div>
    <label for="quickText" class="note">아이템 종류와 희귀도가 있는 설명 전체를 붙여넣으세요.</label>
    <textarea id="quickText" rows="3" maxlength="12000" spellcheck="false" autocomplete="off" placeholder="아이템 종류, 희귀도, 이름, 옵션…"></textarea>
    <div class="qg-controls"><button id="quickCheck" class="primary">이 장비 감정</button><button id="quickPin" class="muted">현재 장비로 등록</button><button id="quickClear" class="subtle">입력 지우기</button></div>
    <div id="quickInputInfo" role="status"></div>
    <div id="quickRegistered"></div>
    <small>같은 종류의 장비 한 개를 이 창의 비교 기준으로 등록할 수 있습니다. 등록한 장비가 없으면 ‘장비 추천·진단’ 또는 ‘장비 비교’에서 입력한 현재 장비를 사용합니다.</small>
    <small>인식한 옵션에 따른 추정입니다. 거래 시세와 실제 장착 가능 여부는 직접 확인하세요.</small>
   </div>`,true)
  sync();draw();drawPinned()
  if($('#quickGearToggle')){
   $('#quickSample').onclick=event=>event.target.select()
   $('#quickGearToggle').onclick=toggle
   $('#quickSample').value=localizeExamples('quickSample',$('#quickSample').value)
   $('#quickKey').onchange=event=>{key=event.target.value;sync()}
  }
  const field=$('#quickText'),info=$('#quickInputInfo')
  field.oninput=()=>{info.textContent=''}
  $('#quickTry').onclick=()=>{
   evaluate(localizeExamples('boots',example)[1],'연습용 장화 A → B · 예시',true)
   info.textContent='장화 예시에서는 민첩 82, 화염 저항 80%, 목표 75%를 가정합니다. 내 장비 설정은 유지됩니다.'
   $('#quickResult').scrollIntoView({block:'nearest'})
  }
  $('#quickClear').onclick=()=>{field.value='';info.textContent='';field.focus()}
  $('#quickCheck').onclick=()=>{
   evaluate(field.value,'직접 입력')
   $('#quickResult').scrollIntoView({block:'nearest'})
  }
  $('#quickPin').onclick=()=>{
   const ctx=context()
   const item=pinnableItem(field.value,ctx.data.items)
   if(!item){
    info.textContent='식별한 실제 장비의 설명 전체를 넣어 주세요. 연습 예시는 등록할 수 없습니다.'
    return
   }
   pinned.set(item.group,item)
   field.value=''
   info.textContent=item.group+' 비교 기준을 등록했습니다. 아래 장비 이름을 누르면 등록이 해제됩니다.'
   drawPinned()
  }
 }
 return {open,stop}
}
