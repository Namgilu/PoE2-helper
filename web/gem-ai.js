import {language,localDate} from './locale.js'
import {roles} from './guide.js'
import {ascTitle} from './ascendancy.js'
import {nodeName,nodeStats} from './tree.js'

const providers={openai:'OpenAI',gemini:'Google Gemini',claude:'Anthropic Claude',ollama:'Ollama'}
// Translate complete source lines only. Changed wording stays visible in English.
function explainLine(s){
 const rules=[
  [/^Fires (\d+) Arrows$/,'화살 $1개 발사'],
  [/^Chains (\d+) times per Frenzy Charge Consumed$/,'소모한 격분 충전 하나당 $1회 연쇄'],
  [/^(\d+)% more Damage per Frenzy Charge Consumed$/,'소모한 격분 충전 하나당 피해 $1% 증폭'],
  [/^(\d+)% more Damage if a Frenzy Charge was Consumed$/,'격분 충전을 소모했다면 피해 $1% 증폭']
 ]
 for(const [pattern,label] of rules)if(pattern.test(s))return s.replace(pattern,label)
 return ''
}
export function factsPanel(x,e){
 if(!x.facts?.length)return ''
 return `<details class="gem-facts"><summary>세부 효과와 원문 · RePoE</summary>
 <ul>${x.facts.map(line=>{
  const label=explainLine(line)
  return `<li>${label?'<span class="ko-detail">'+e(label)+'<br></span>':''}${e(line)}</li>`
 }).join('')}</ul></details>`
}

export function makeGemAI({$,e,html,icon,api,box,options,modal,save,go,render,toast,dbLink,state,setProvider,focus}){
 let identity='',result,controller,timer,progress='',problem='',open=false
 const key=()=>JSON.stringify([language(),state().catalogID,state().skill.id,state().profile.role,state().profile.analysis])
 const available=p=>p.provider==='ollama'||!!state().sessionKeys[p.provider]?.trim()
 function stop(){
  clearTimeout(timer);controller?.abort();controller=null;progress=''
 }
 function cancel(){
  stop();problem='';paint()
 }
 function goals(branch){
  const {demo}=state()
  const report=demo?.report||result?.record?.report
  if(!report||!demo&&identity!==key())return
  return {base:report.passives.map(p=>p.id),asc:(report.ascendancies||[]).filter(p=>p.id.startsWith(branch+'/')).map(p=>p.id.split('/')[1])}
 }
 function mount(){
  if(state().demo){paintExample(state().demo);return}
  if(identity!==key())select(false)
  else paint()
 }
 // Mount and patch changes only inspect local records. Network requests are
 // scheduled by explicit skill / class selection or the Analyze button.
 function select(user=true){
  const p=state().profile.analysis
  const same=key()===identity
  if(same&&(progress||result?.record))return
  stop();identity=key();result=null;problem='';open=state().page!=='tree'
  if(!p){paint();return}
  if(user&&p.auto&&available(p)){
   progress='선택한 젬 확인 중…';paint()
   timer=setTimeout(()=>request('run'),380)
  }else request('inspect')
 }
 async function request(action){
  stop()
  const {profile,skill,catalogID,sessionKeys}=state(),p=profile.analysis
  const ask=action==='run'||action==='refresh'
  if(action==='refresh')open=true
  if(ask&&!available(p)){settings();return}
  const current=controller=new AbortController()
  problem=''
  progress=action==='inspect'?'저장된 결과 확인 중…':action==='remove'?'저장본 삭제 중…':'저장된 결과 확인 및 조건 분석 중…'
  paint()
  try{
   const body={language:language(),action,skill:skill.id,role:profile.role,catalog:catalogID,provider:p.provider,model:p.model}
   if(ask&&p.provider!=='ollama')body.key=sessionKeys[p.provider].trim()
   const value=await (await api('gem-analysis',body,current.signal)).json()
   if(current.signal.aborted||key()!==identity)return
   result=value
   if(action==='remove')toast('이 젬과 직업, 모델의 분석을 삭제했습니다.')
   if(ask&&value.record)open=true
  }catch(err){
   if(!current.signal.aborted)problem=err.message
  }finally{
   if(controller===current){controller=null;progress='';paint()}
  }
 }
 function settings(){
  const {profile,skill,sessionKeys,modelChoice,models}=state()
  const p=profile.analysis
  box('젬 분석 설정',`<form id="gemSetup">
   <div class="two"><label>AI 제공사<select id="gemProvider">${options(providers,p?.provider||modelChoice)}</select></label>
   <label>모델 ID<input required id="gemModel" maxlength="150" autocomplete="off" placeholder="사용할 모델 ID"></label></div>
   <label id="gemKeyLabel">API 키<input id="gemKey" type="password" maxlength="2048" autocomplete="off" placeholder="창을 닫으면 지워집니다"></label>
   <label class="gem-check"><input id="gemAuto" type="checkbox" ${p?.auto?'checked':''}> 젬이나 직업 선택 시 저장된 분석이 없으면 자동으로 요청</label>
   <p class="note" id="gemPrivacy"></p>
   <p class="note">선택한 젬의 설명과 효과, 직업, 관련 패시브·전직·보조 젬·연계 스킬·고유 장비 후보만 보냅니다. 장비 비교 내용과 게임 계정은 보내지 않습니다.</p>
   <p class="note">분석 결과와 설정은 이 기기에 저장됩니다. 키는 AI 질문과 공유하며 현재 창의 메모리에만 보관됩니다. 같은 자료와 설정이면 저장본을 먼저 사용합니다.</p>
   <p class="loss" role="alert" id="gemProblem"></p>
   <button class="primary full" id="gemStart" type="submit">${icon('ai')} 저장하고 ${e(skill.name)} 분석</button>
   <div class="footrow"><button class="muted" type="submit" id="gemSave">설정만 저장</button><button class="subtle" type="button" id="gemForget">모든 키 지우기</button></div></form>`)
  function fill(){
   const provider=$('#gemProvider').value,local=provider==='ollama'
   $('#gemModel').value=p?.provider===provider?p.model:sessionKeys[provider]?models[provider]:''
   $('#gemKey').value=sessionKeys[provider]||''
   $('#gemKeyLabel').hidden=local
   $('#gemProblem').textContent=''
   $('#gemPrivacy').textContent=local?'이 기기에서 실행 중인 Ollama에 연결합니다. 설치된 로컬 모델 ID를 입력하세요. 클라우드 모델은 자료를 외부로 전송할 수 있습니다.':
    providers[provider]+'에 분석 요청을 보낼 때마다 API 요금이 발생할 수 있습니다. 계정에서 사용할 수 있는 모델 ID를 입력하세요.'
  }
  fill()
  $('#gemProvider').onchange=fill
  $('#gemForget').onclick=()=>{
   for(const name of Object.keys(sessionKeys))delete sessionKeys[name]
   $('#gemKey').value='';cancel()
   $('#gemProblem').textContent='이 창에 보관한 모든 키를 지웠습니다.'
  }
  $('#gemSetup').onsubmit=ev=>{
   ev.preventDefault()
   const provider=$('#gemProvider').value,model=$('#gemModel').value.trim(),secret=$('#gemKey').value.trim()
   const run=ev.submitter?.id==='gemStart'
   if(!/^[a-zA-Z0-9_.:/@+-]{1,150}$/.test(model)||secret&&model===secret){
    $('#gemProblem').textContent='모델 ID를 확인하세요. 키는 API 키 칸에만 입력하세요.';return
   }
   if(run&&!secret&&provider!=='ollama'){
    $('#gemProblem').textContent='현재 젬을 분석하려면 API 키를 입력하세요.';return
   }
   if(provider!=='ollama')sessionKeys[provider]=secret
   setProvider(provider,model)
   profile.analysis={provider,model,auto:$('#gemAuto').checked}
   save();modal.close()
   stop();identity=key();result=null;problem='';open=true
   if(!$('#gemAnalysis'))go('home')
   request(run?'run':'inspect')
   if(!run)toast('젬 분석 설정을 저장했습니다.')
  }
 }

 function recommendations(report,lesson){
  const {graph,data}=lesson||state()
  function pick(row,asc){
   const [branch,id]=asc?row.id.split('/'):['',row.id]
   const a=data.ascendancies[branch],n=(asc?a:graph).nodes[id]
   const label=asc?ascTitle(a):'일반 · 시작점에서 '+graph.dist[id]+'점'
   return `<button class="gem-pick" data-gem-node="${e(row.id)}">
    <span><small>${e(label)}</small><b>${e(nodeName(n))} ${icon('right',15)}</b><span>${e(row.reason)}</span>
     <em>${e(nodeStats(n).join(' · '))}</em></span></button>`
  }
  const group=(field,label)=>html(report[field]||[],row=>{
   const item=(lesson||result).evidence[field].find(c=>c.id===row.id)
   return `<button class="gem-extra" data-detail="${e(row.id)}"><small>${label}</small><b>${e(item.name)} ${icon('right',14)}</b>${e(row.reason)}</button>`
  })
  return `<div class="gem-findings">
   ${html([['trigger','발동 순서'],['effect','특수 효과'],['caution','주의할 점']],([field,label])=>`<div><b>${label}</b><p>${e(report[field])}</p></div>`)}
   </div><div class="gem-title"><h3>추천 패시브</h3>${lesson?'<span class="note">노드를 누르면 트리에서 위치와 효과를 볼 수 있어요.</span>':`<button class="muted" id="gemApply">${icon('tree',16)} 추천 우선 배분하기</button>`}</div>
   <div class="gem-picks">${html(report.passives,p=>pick(p,false))}</div><div class="gem-picks">${html(report.ascendancies||[],p=>pick(p,true))}</div>
   <div class="gem-more">${group('related','연계 스킬')}${group('supports','보조 젬')}${group('uniques','고유 장비')}</div>
   ${lesson?'':'<p class="note">노드를 누르면 연결 경로가 열립니다. 전직은 선택한 분기의 추천만 배분에 사용합니다. AI의 해석과 추천은 틀릴 수 있어요. 젬 설명과 실제 조건을 확인하세요.</p>'}`
 }
 function paintExample(lesson){
  const host=$('#volleyAnalysis')
  const {report,skill}=lesson
  $('#goalOption').hidden=false
  host.innerHTML=`<section class="gem-analysis volley">
   <div class="gem-head"><div><h2>${icon('gem',19)} AI 없이 연습하기</h2>
   <p>90레벨 예시 · 일반 89점 + 추가 24점 · 전직 8점</p></div>
   <div class="gem-buttons"><button id="volleyToggle" class="subtle" aria-expanded="${lesson.open}">${lesson.open?'분석 접기':'분석 펼치기'} ${icon('down',15)}</button>
   <button id="volleyApply" class="primary">${icon('tree',18)} 90레벨 트리에 적용</button></div></div>
   ${lesson.open?`${recommendations(report,lesson)}
    <div class="gem-evidence"><details><summary>나선 사격 공세 · 분석 근거 확인</summary>
    <p>${e(skill.desc)}</p>${factsPanel(skill,e)}${dbLink(skill,'젬 원문')}</details></div>`:
    `<div class="volley-links">${html([...report.passives,...report.ascendancies],row=>{
      const [first,last]=row.id.split('/')
      const node=last?lesson.data.ascendancies[first].nodes[last]:lesson.graph.nodes[first]
      return `<button data-gem-node="${e(row.id)}">${last?'전직 · ':''}${e(nodeName(node))} ${icon('right',13)}</button>`
    })}</div>`}
  </section>`
  $('#volleyToggle').onclick=()=>{lesson.open=!lesson.open;paintExample(lesson)}
  for(const btn of host.querySelectorAll('[data-gem-node]')){
   btn.onclick=()=>{
    const [first,last]=btn.dataset.gemNode.split('/')
    lesson.open=false
    lesson.tree.focus(last?first:'',last||first)
    render()
    $('.tree-grid').scrollIntoView({block:'nearest'})
   }
  }
  $('#volleyApply').onclick=()=>{
   const form=$('#buildForm')
   if($('#searchBuild').disabled)return
   form.reset()
   $('#buildLevel').value=90
   $('#bonusPoints').value=24
   $('#buildAsc').value='Ranger1'
   $('#ascPoints').value=8
   $('#buildWeapon').value='활'
   $('#critical').value=5
   $('#existing').value=0
   $('#useGoals').checked=true
   if($('#useOffline'))$('#useOffline').checked=false
   $('#buildLevel').dispatchEvent(new Event('input',{bubbles:true}))
   $('.build-search').open=true
   form.requestSubmit()
  }
 }
 function paint(){
  const host=$('#gemAnalysis')
  if(!host||identity!==key())return
  const {profile,skill,page}=state(),p=profile.analysis,record=result?.record
  if($('#goalOption')){
   $('#goalOption').hidden=!record
   if(!record)$('#useGoals').checked=false
  }
  const needsKey=p&&!available(p)
  const name=p?providers[p.provider]+' · '+p.model+' · '+(p.auto?'자동 분석':'수동 분석'):''
  const status=record?(result.saved?(result.reused?'저장본 재사용':'기기에 저장됨')+' · '+localDate(record.created):'저장 실패 · 현재 창에서만 표시'):
   needsKey?'새 분석에는 API 키가 필요합니다. 저장본은 키 없이 볼 수 있어요.':p?'사용할 수 있는 저장본이 없습니다.':'젬의 특수 효과와 발동 조건을 분석해 패시브를 추천합니다. 저장한 분석은 다음에도 사용할 수 있어요.'
  const show=record&&open
  host.innerHTML=`<section class="gem-analysis">
  <div class="gem-head"><div><h2>${icon('ai',19)} 젬 AI 분석 ${p?`<small>${e(roles[profile.role])} · ${e(name)}</small>`:''}</h2>
  <p role="status">${e(progress||status)}</p></div>
  <div class="gem-buttons">
  ${page==='home'?'':`<button class="muted volley-start" data-do="volley">${icon('gem',16)} 나선 사격 공세 예시 <small>AI 없이</small></button>`}
  ${progress?'<button class="subtle" id="gemStop">중단</button>':`
   ${record?`<button id="gemExpand" class="muted" aria-expanded="${!!show}">${show?'결과 접기':'추천 보기'} ${icon('down',14)}</button>`:''}
   ${p&&!needsKey?`<button class="${record?'subtle':'ask'}" id="gemRun">${record?'다시 분석':'지금 분석'}</button>`:''}`}
  <button class="${p?'subtle':'ask'}" data-do="gemSettings">${!p?'AI 분석 설정':needsKey?'키 입력 · 설정':'분석 설정'}</button>
  </div></div>
  ${problem?`<p class="loss" role="alert">${e(problem)}${record?' 기존 분석을 유지했습니다.':''}</p>`:''}
  ${show?`${recommendations(record.report)}
   <div class="gem-evidence"><details><summary>${e(skill.name)} · 분석 근거 확인</summary><p>${e(skill.desc)}</p>${factsPanel(skill,e)}${dbLink(skill,'젬 원문')}</details>
   ${result.saved&&!progress?'<button class="subtle" id="gemRemove">저장본 삭제</button>':''}</div>`:''}
  </section>`
  if($('#gemStop'))$('#gemStop').onclick=cancel
  if($('#gemRun'))$('#gemRun').onclick=()=>request(record?'refresh':'run')
  if($('#gemExpand'))$('#gemExpand').onclick=()=>{open=!open;paint()}
  if($('#gemRemove'))$('#gemRemove').onclick=()=>{
   box('분석 저장본 삭제',`<p>${e(skill.name)} · ${e(roles[profile.role])} · ${e(p.model)}의 저장본을 삭제할까요? 다시 분석하면 API 요금이 발생할 수 있습니다.</p>
    <div class="footrow"><button class="muted" data-do="close">취소</button><button class="ask" id="gemConfirm">삭제</button></div>`)
   $('#gemConfirm').onclick=()=>{modal.close();request('remove')}
  }
  for(const btn of host.querySelectorAll('[data-gem-node]')){
   btn.onclick=()=>{
    const parts=btn.dataset.gemNode.split('/')
    open=false;focus(parts.length===2?parts[0]:'',parts.at(-1))
    $('.tree-grid')?.scrollIntoView({block:'nearest'})
   }
  }
  if($('#gemApply'))$('#gemApply').onclick=()=>{
   open=false
   if(page!=='tree')go('tree')
   else paint()
   $('.build-search').open=true
   $('#useGoals').checked=true
   $('#buildProgress').textContent='레벨, 추가 포인트, 전직을 확인하고 배분 계산을 누르세요.'
   $('.build-search').scrollIntoView({block:'center'})
   $('#buildLevel').focus({preventScroll:true})
  }
 }
 return {mount,select,settings,goals,cancel}
}
