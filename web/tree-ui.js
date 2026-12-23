import {language} from './locale.js'
import {drawTree,nodeName,nodeStats} from './tree.js'
import {ascGraph,ascTitle,branches} from './ascendancy.js'
import {roles,targets} from './guide.js'
import {weaponsFor} from './finder-plan.js'
import {optimize,parsePlanReply,validOrder,allocationModel} from './optimizer.js'

const fmt=n=>Number(n.toFixed(2)).toLocaleString(language())
export function makeTree({$,e,html,icon,options,top,heading,roleSelect,dbLink,link,state,release,render,save,match,ai,toast,preset,setTarget,goals,offlineGoals,rememberBuild}){
 let active='',spec='',selections={},session=null,expanded=false,runID=0,lastData,previousBase
 const cache=new Map()
 let form={}
 function reset(){
  runID++
  active=spec='';selections={};session=null;form={};previousBase=null
  const {profile,demo}=state()
  if(!demo&&profile.build){
   const {branch,weapon,extra,ascPoints}=profile.build
   spec=branch
   form={weapon,extra,ascPoints}
  }
 }
 function base(){
  active='';previousBase=null
 }
 function prepare(settings){
  if(lastData!==state().data){cache.clear();lastData=state().data}
  reset()
  spec=settings.branch;expanded=true
  form={...settings,local:true}
  setTarget(null)
 }
 function focus(branch,id){
  if(lastData!==state().data){cache.clear();lastData=state().data;reset()}
  active=branch
  if(branch&&spec!==branch){spec=branch;form.ascPoints=8}
  previousBase=null
  if(!state().demo)session=null
  runID++
  setTarget(id)
 }
 function change(id){
  if(!active)previousBase=state().target
  spec=id||spec;active=id
  setTarget(active?null:previousBase)
  render()
 }
 function inspector(g,id){
  const n=g.nodes[id]
  const option=()=>!n.choices?'':`<div class="variants"><h3>선택 가능한 효과</h3>${html(n.choices,o=>`<article><b>${e(nodeName(o))}</b><p>${e(nodeStats(o).join(' · '))}</p></article>`)}</div>`
  const needs=(n.requires||[]).map(k=>g.nodes[k]||g.nodes[g.parents[k]]?.choices?.find(o=>o.id===k)).filter(Boolean)
  return `<p>${e(nodeStats(n).join(' · ')||(id===g.start?'이곳에서 출발합니다.':'별도 효과 설명이 없습니다.'))}</p>
   ${n.free?'<small class="gain">포인트 소모 없음</small>':''}
   ${n.kind==='option'?'<small>여러 효과 중 선택하는 지점입니다.</small>':''}
   ${n.hidden?'<small>일반 경로와 다른 특수 연결입니다. 게임에서 조건을 확인하세요.</small>':''}
   ${needs.length?`<p class="loss">해금 관련 조건 · ${e(needs.map(nodeName).join(' / '))}</p>`:''}
   ${n.ko?`<details><summary>공식 영문 효과</summary>${e(n.stats.join(' · '))}</details>`:''}
   ${option()}${n.slug?dbLink(n,'한글 상세'):''}`
 }
 function tree(){
  const {data,graph,skill,profile,demo}=state()
  const stepsOpen=$('.all-steps')?.open,stepScroll=$('.all-steps')?.scrollTop||0
  if(lastData!==data){
   cache.clear();lastData=data;reset()
   if(demo){spec='Ranger1';form={extra:24,ascPoints:8,weapon:'활',goals:goals(spec)}}
  }
  const available=branches(data,profile.role).filter(([id])=>!demo||id==='Ranger1')
  const weapons=weaponsFor(data,profile,skill)
  if(!available.some(([id])=>id===spec))active=spec=''
  const a=data.ascendancies[active],asc=a?ascGraph(a,selections):null
  const g=asc||graph,picks=asc?[]:targets(skill,graph,state().concern)
  const choice=session?.result.candidates[session.index]
  const chosen=choice&&(!asc||session.spec===active)?(asc?session.result.extra:choice.ids):null
  const suggested=Object.keys(g.dist).filter(id=>g.nodes[id].kind==='notable').sort((x,y)=>g.dist[x]-g.dist[y])
  const title=asc?ascTitle(a):roles[profile.role]
  let target=state().target
  if(!target||!(target in g.dist))target=chosen?.find(id=>g.nodes[id].kind==='notable')||(asc?suggested[0]:targets(skill,g,state().concern)[0]?.id)||g.start
  setTarget(target)
  const n=g.nodes[target],path=g.path(target)
  const nodeButton=(id,badge,number='')=>{
   const node=g.nodes[id]
   return `<button class="entry node ${id===target?'selected-node':''}" data-node="${id}"><span class="badge">${number||icon('spark',17)}</span>
    <span><b>${e(nodeName(node))}</b><small>${e(nodeStats(node).join(' · '))}</small></span><em>${e(badge)}</em>${icon('right',14)}</button>`
  }
  const variants=asc?Object.entries(g.nodes).filter(([id])=>Object.values(g.parents).includes(id)).filter(([,n])=>n.choices.some(o=>Object.values(a.nodes).some(m=>m.requires?.includes(o.id)))):[]
  const ascOptions=Object.fromEntries(available.map(([id,x])=>[id,ascTitle(x)]))
  const field=(id,name,val,max,min=0)=>`<label>${name}<input type="number" id="${id}" min="${min}" max="${max}" value="${e(val)}" required></label>`
  const calc=`<details class="build-search" ${expanded?'open':''}>
   <summary>${icon('target',19)} 전체 포인트 배분 추천 <small>${e(skill.name)} · Lv. ${profile.level}</small>${icon('down',16)}</summary>
   <form id="buildForm">
   <div class="build-grid">
   ${field('buildLevel','캐릭터 레벨',profile.level,100,1)}
   ${field('bonusPoints','추가 포인트',form.extra??0,60)}
   <label>전직<select id="buildAsc"><option value="">전직 미선택</option>${options(ascOptions,spec)}</select></label>
   ${field('ascPoints','전직 포인트',form.ascPoints??(spec?8:0),8)}
   <label>젬 계열<select id="buildWeapon">${options(Object.fromEntries(weapons.map(k=>[k,k])),form.weapon||weapons[0])}</select></label>
   </div>
   <div class="build-inputs">
   ${field('critical','치명타 확률 (%)',form.crit??5,100)}
   ${field('existing','기존 피해 증가 (%)',form.existing??0,5000)}
   ${skill.id==='Toxic_Domain'?field('physical','물리 피해 비중 (%)',form.phys??100,100):''}
   <p class="formula"></p>
   </div>
   <p class="note">레벨에서 1을 뺀 값에 실제 획득한 퀘스트 등 추가 포인트를 더합니다. 무기 세트는 하나만 계산합니다. 전직은 해금한 만큼 입력하세요.</p>
   ${demo?'':`<label class="gem-check"><input id="useOffline" type="checkbox" ${form.local!==false?'checked':''}> 젬의 발동 조건과 특수 효과에 맞는 노드 우선</label>`}
   <label id="goalOption" class="gem-check" hidden><input id="useGoals" type="checkbox" ${form.goals&&!form.local?'checked':''}> ${demo?'예시':'AI'} 추천 노드까지 연결할 수 있으면 우선 배분</label>
   <div class="build-actions"><button id="searchBuild" class="primary" type="submit">${icon('tree',17)} 배분 계산</button>
    ${!demo&&data.skills.some(s=>s.id==='Toxic_Domain')&&data.ascendancies.Ranger1?.en==='Deadeye'?'<button type="button" id="toxicExample" class="muted">90레벨 데드아이 · 활 · 맹독성 영역 예시</button>':''}
    ${session?'<button type="button" class="subtle" id="clearBuild">배분 지우기</button>':''}</div>
   <p id="buildProgress" role="status"></p></form></details>`

  function summary(){
   if(!choice)return ''
   const {result,index,reason}=session,config=result.config
   const control=`<select aria-label="배분 후보" id="candidate">${html(result.candidates,(x,i)=>`<option value="${i}" ${i===index?'selected':''}>${i+1}. ${x.label} · ${result.indirect?'관련 '+x.damage+'개':fmt(x.score)+'배'}</option>`)}</select>`
   const branch=ascTitle(data.ascendancies[session.spec]||{en:''})
   const weights=Object.entries(result.weights).map(([k,v])=>k+' '+v+'%').join(' · ')
   const count=(list,ids)=>list.filter(id=>ids.includes(id)).length+' / '+list.length
   return `<section class="allocation">
    <div class="footrow"><h3>${reason?'AI 선택':'추천 배분'} · 일반 ${choice.ids.length} / ${config.points}점${session.spec?' · '+e(branch)+' '+config.ascPoints+'점':''}</h3>
    <div class="build-actions">${control}${demo?'':`<button class="muted" data-do="damage">${icon('bolt',16)} 노드별 DPS 비교</button><button id="askBuild" class="ask">${icon('ai',16)} AI에게 배분 질문</button>`}</div></div>
    ${config.goals?`<p class="${config.local?'goal-count':'ai-reason'}">${demo?'예시':config.local?'젬 조건':'AI'} 추천 반영 · 일반 ${count(config.goals.base,choice.ids)}개${config.goals.asc.length?' · 선택한 전직 '+count(config.goals.asc,result.extra)+'개':''} · 포인트와 해금 조건에 맞는 경로만 포함합니다. 조건부 증폭은 수치에 더하지 않습니다.</p>`:''}
    ${config.local?localPicks(config.goals,choice.ids,result.extra):''}
    <p>${result.indirect?`${e(result.category)} 관련 지점 <b>${choice.damage}개</b> · 자원·방어 보완 포함`:`${result.toxic?'맹독성 농포 폭발':'명중'} 1회 기대 피해 지수 <b>${fmt(choice.score)}배</b>`} · ${result.attempts}회 탐색 · 서로 다른 배분 ${result.count}개${session.cached?' · 이전 계산 재사용':''}</p>
    ${asc&&active!==session.spec?'<p class="loss">다른 전직을 살펴보고 있어요. 해당 전직으로 배분하려면 다시 계산하세요.</p>':''}
    ${result.toxic?'<small>동일한 중독 누적량에서 폭발 한 번을 비교합니다. 실제 초당 피해와는 다를 수 있습니다.</small>':''}
    ${reason?`<p class="ai-reason">${e(reason)}</p>`:''}
    <details><summary>계산 기준과 한계</summary>
    ${result.indirect?'<p>이 젬은 직접 명중 피해만으로 효율을 판단하기 어렵습니다. 태그에 맞는 영문 효과가 있는 지점 수를 우선 비교하고 같은 노드에 여러 효과가 있어도 한 번만 셉니다. 효과 크기와 실제 발동 빈도는 따로 확인하세요.</p>':`
    <p>레벨 ${config.level} · ${e(config.weapon)} · ${e(weights)} · 치명타 확률 ${config.crit}% 고정 · 기존 증가 ${config.existing}% · 기본 치명타 피해 보너스 100% 가정</p>
    <p>유효 피해 증가 ${fmt(choice.damage)}%p, 치명타 피해 보너스 증가 ${fmt(choice.bonus)}%. 배분 전과 같은 조건에서 단순 증가와 치명타 기대값을 적용했습니다. 피해 속성이 여러 개면 같은 비율로 가정합니다. 맹독성 영역은 입력한 물리 비중 외의 피해를 카오스로 가정합니다.</p>
    ${result.toxic?`<p>꽃 안에서 투사체 공격이 명중하면 농포가 붙습니다. 농포 자체는 범위 공격으로 계산하며 투사체 증가를 중복 적용하지 않습니다. 적이 받은 중독 피해에 따른 폭발 시점·증폭은 고정하고 비교합니다. ${link('https://poe2db.tw/kr/Toxic_Domain','스킬 원문')}</p>`:''}
    <p>남은 포인트로 갈 수 있는 길을 반복해서 비교합니다. 전직은 직접 피해가 같으면 관련 효과를 우선합니다. 속도·방어·중독 보완 후보는 별도 기준으로 찾되 지수는 같은 방식으로 계산합니다.</p>`}
    <p>최종 DPS나 모든 조합 중 최대값은 아닙니다. 실제 장비 요구치, 명중률, 전환, 조건부 효과, 주얼 효과, 적 저항과 보조 젬은 계산에서 제외됩니다. 핵심 노드와 조건부 전직 경로는 자동 선택하지 않습니다.</p>
    </details></section>`
  }
  function localPicks(goals,normal,extra){
   const list=(ids,selected,nodes,branch)=>html(ids,id=>`<button data-route-goal="${e(id)}" data-spec="${e(branch)}" class="${selected.includes(id)?'included':''}">${selected.includes(id)?icon('check',14):'미포함'} ${e(nodeName(nodes[id]))}</button>`)
   return `<div class="goal-links">${list(goals.base,normal,graph.nodes,'')}${session.spec?list(goals.asc,extra,data.ascendancies[session.spec].nodes,session.spec):''}</div>`
  }
  const contribution=chosen?.includes(target)?allocationModel(skill,session.result.config)?.effects(n):null
  const ordered=chosen?.filter(id=>g.nodes[id].kind==='notable')||[]
  const rows=chosen?ordered:asc?suggested:picks.map(x=>x.id)
  const planButtons=chosen?`<details class="all-steps"><summary>전체 연결 순서 · ${chosen.length}개 지점</summary>${html(chosen,(id,i)=>`<button data-node="${id}" class="mini-node" aria-pressed="${id===target}">${i+1}. ${e(nodeName(g.nodes[id]))}${g.nodes[id].free?' · 무료':''}</button>`)}</details>`:''
  const header=demo?top('나선 사격 공세 · 분석 예시','활 · 레인저 → 데드아이 · 이 화면에서 바꾼 내용은 내 빌드에 저장되지 않습니다.',`<button class="muted" data-do="leaveVolley">${icon('close',16)} 예시 종료</button>`):
   top('패시브 트리','직업과 전직을 선택하고 각 지점의 효과와 연결을 확인하세요.',`<button class="muted" data-do="pick">${icon('gem')}${e(skill.name)}</button>${roleSelect()}`)
  $('#main').innerHTML=header+
  `<div class="branches" role="group" aria-label="전직 트리">
   <button data-branch="" aria-pressed="${!active}">${icon('tree',18)}기본 트리</button>
   ${html(available,([id,x])=>`<button data-branch="${id}" title="${e(x.en)}" aria-pressed="${active===id}">${icon('spark',16)}${e(ascTitle(x))}</button>`)}
   </div><div id="${demo?'volleyAnalysis':'gemAnalysis'}"></div>${calc}${summary()}
   <div class="tree-grid"><div class="stack">
   <section class="panel map-panel">
   <div class="filters"><input type="search" id="nodeSearch" placeholder="${asc?'전직 노드 이름이나 효과 검색':'패시브 이름 또는 효과 검색  예) 투사체 피해'}" aria-label="패시브 검색"><button id="reset" class="muted">${asc||chosen?'전체 맞춤':'경로 맞춤'}</button></div>
   <div id="nodeResults" hidden></div>
   ${html(variants,([id,n])=>`<label class="warband">${e(nodeName(n))}<select data-variant="${id}"><option value="">선택 전</option>${options(Object.fromEntries(n.choices.map(o=>[o.id,nodeName(o)])),selections[id])}</select></label>`)}
   <div class="map"><canvas aria-label="${e(title)} 패시브 지도"></canvas><div class="zoom"><button aria-label="확대" id="zoomin">${icon('plus')}</button><button aria-label="축소" id="zoomout">${icon('minus')}</button></div><div id="tip"></div></div>
   <p class="note">${chosen?'민트색은 배분한 경로 · 번호는 주요 노드 순서':'드래그로 이동 · 휠로 확대 · 노드를 눌러 효과 확인'}</p>
   </section><p class="note">GGG ${e(data.meta.patch)} · ${asc?e(title)+' 전직 트리 · '+Object.keys(g.dist).length+'개 지점. 선택지와 특수 해금 조건은 게임에서 확인하세요.':'기본 트리 연결 기준입니다. 전직 포인트와 특수 해금 경로는 분리합니다.'}</p></div>
   <div class="stack"><section class="panel">${heading('target',e(target===g.start?title+' 시작점':nodeName(n)),`<span class="count">${chosen?(chosen.includes(target)?'배분됨':'경로 살펴보기'):(path.length-1)+'칸'}</span>`)}
   ${inspector(g,target)}
   ${contribution?`<div class="node-gain">배분 순서 ${chosen.indexOf(target)+1} · ${session.result.indirect?(contribution.damage?'관련 효과가 있는 지점':'이동 경로 또는 보완 효과'):contribution.lines.length?`피해 증가 ${fmt(contribution.damage)}%p · 치명타 피해 보너스 증가 ${fmt(contribution.bonus)}%p`:'연결 또는 보조 효과 · 지수에 직접 가산하지 않음'}</div>`:''}
   ${!chosen?`<div class="route">${html(path,(code,i)=>`<button data-node="${code}" class="${code===target?'here':''}"><em>${i}</em>${i?e(nodeName(g.nodes[code])):e(title)+' 시작점'}</button>`)}</div>`:''}
   </section><section class="panel branch-list">${heading('tree',chosen?'배분한 주요 노드':asc?e(title)+' 주요 노드':'추천 패시브')}
   ${planButtons}${html(rows,(id,i)=>nodeButton(id,asc&&g.nodes[id].free?'무료':chosen?'':g.dist[id]+'칸',chosen?i+1:''))}</section></div></div>`
  if(stepsOpen&&$('.all-steps')){$('.all-steps').open=true;$('.all-steps').scrollTop=stepScroll}
  document.querySelectorAll('[data-branch]').forEach(btn=>btn.onclick=()=>change(btn.dataset.branch))
  document.querySelectorAll('[data-variant]').forEach(sel=>sel.onchange=()=>{selections[sel.dataset.variant]=sel.value;render()})
  const results=$('#nodeResults')
  $('#nodeSearch').oninput=ev=>{
   const term=ev.target.value.trim()
   results.hidden=!term
   if(!term)return
   const hits=Object.keys(g.dist).filter(id=>{
    const x=g.nodes[id]
    return match(term,nodeName(x),x.en,...nodeStats(x),...x.stats,...(x.choices||[]).flatMap(o=>[nodeName(o),o.en,...nodeStats(o)]))
   }).sort((x,y)=>g.dist[x]-g.dist[y])
   results.innerHTML=`<p>시작점에서 가까운 순 · ${hits.length}개${hits.length>100?' 중 100개 표시':''}</p>`+html(hits.slice(0,100),id=>nodeButton(id,g.dist[id]+'칸'))
  }
  $('#nodeSearch').onkeydown=ev=>{if(ev.key==='Escape')results.hidden=true}
  release(drawTree($('canvas'),g,target,id=>{setTarget(id);render()},chosen))

  const build=$('#buildForm')
  document.querySelectorAll('[data-route-goal]').forEach(btn=>btn.onclick=()=>{
   active=btn.dataset.spec
   setTarget(btn.dataset.routeGoal);render()
   $('.tree-grid').scrollIntoView({block:'nearest'})
  })
  if(!demo){
   $('#useOffline').onchange=()=>{if($('#useOffline').checked)$('#useGoals').checked=false}
   $('#useGoals').onchange=()=>{if($('#useGoals').checked)$('#useOffline').checked=false}
  }
  $('.build-search').ontoggle=ev=>{expanded=ev.target.open}
  const read=()=>{
   const level=+$('#buildLevel').value,extra=+$('#bonusPoints').value
   return {level,extra,points:level-1+extra,ascPoints:+$('#ascPoints').value,crit:+$('#critical').value,phys:+($('#physical')?.value||0),existing:+$('#existing').value,weapon:$('#buildWeapon').value}
  }
  function formula(){
   const f=read()
   $('.formula').textContent=`일반 ${Math.max(0,f.level-1)} + ${f.extra} = ${Math.max(0,f.points)}점 · 전직 ${f.ascPoints}점`
  }
  formula()
  build.oninput=()=>{formula();if(session)$('#buildProgress').textContent='아래 배분은 이전 조건입니다. 새 조건으로 다시 계산하세요.'}
  $('#buildAsc').onchange=ev=>{$('#ascPoints').value=ev.target.value?8:0;formula()}
  if($('#clearBuild'))$('#clearBuild').onclick=()=>{session=null;setTarget(null);render()}
  if($('#toxicExample'))$('#toxicExample').onclick=()=>{
   if(!preset())return
   spec='Ranger1';active='';expanded=true;form={extra:24,ascPoints:8,weapon:'활',phys:100}
   render();$('#buildForm').requestSubmit()
  }
  build.onsubmit=async ev=>{
   ev.preventDefault()
   const config=read(),branch=$('#buildAsc').value,msg=$('#buildProgress')
   if($('#useGoals').checked&&goals(branch))config.goals=goals(branch)
   config.local=!demo&&!config.goals&&$('#useOffline').checked
   if(config.local){
    config.goals=offlineGoals(branch,config.weapon)
    config.focus=config.goals.focus
   }
   if(!branch&&config.ascPoints){msg.textContent='전직을 선택하거나 전직 포인트를 0으로 설정하세요.';return}
   if(config.points<1){msg.textContent='배분할 포인트가 없습니다.';return}
   const key=JSON.stringify([profile.role,skill.id,branch,config])
   const request=++runID
   const controls=[...build.querySelectorAll('input,select,button')]
   controls.forEach(x=>x.disabled=true)
   const cached=cache.has(key)
   try{
    const sub=branch?ascGraph(data.ascendancies[branch]):null
    const result=cache.get(key)||await optimize(graph,sub,skill,config,(done,total,ms)=>{
     if(request!==runID||!build.isConnected)return false
     msg.textContent=`배분 탐색 ${done} / ${total} · ${Math.ceil(ms/1000)}초 이내 예상`
    })
    if(!result||request!==runID||!build.isConnected)return
    if(cache.size>=16&&!cached)cache.delete(cache.keys().next().value)
    cache.set(key,result)
    profile.level=config.level
    if(!demo)rememberBuild(branch,config)
    save()
    spec=branch;active='';form=config;expanded=!demo
    if(demo)state().open=false
    setTarget(null)
    session={result,index:0,cached,spec}
    render()
    if(config.local)$('.allocation').scrollIntoView({block:'start'})
    if(demo){
     const top=window.innerHeight<720?$('.allocation'):$('#volleyAnalysis')
     top.scrollIntoView({block:'start'})
    }
   }catch(err){msg.textContent=err.message}
   finally{controls.forEach(x=>x.disabled=false)}
  }
  if(session){
   const current=session
   $('#candidate').onchange=ev=>{session.index=Number(ev.target.value);session.reason='';setTarget(null);render()}
   if(!demo)$('#askBuild').onclick=()=>{
    const {result}=current
    const sub=current.spec?ascGraph(data.ascendancies[current.spec]):null
    const guide=JSON.stringify({스킬:skill.name,설명:skill.desc,직업:roles[profile.role],전직:ascOptions[current.spec]||'없음',조건:result.config,
     기준:result.indirect?'젬 관련 효과가 있는 지점 수와 자원 및 방어 보완 지점을 비교합니다. 피해량은 계산하지 않습니다.':'실제 DPS가 아닌 동일 조건의 명중 1회 기대 피해 지수. 속도와 방어 수치는 단순 증가 합계로 별도 참고. 모든 후보는 연결과 포인트 검사를 통과함.',
     전직노드:result.extra.map(id=>nodeName(sub.nodes[id])),
     계산범위:result.indirect?'조건 관련성 및 경로만 비교':result.toxic?'맹독성 농포 폭발 1회 기준. 투사체 피해와 중독 누적으로 인한 폭발 속도나 증폭은 지수에서 제외.':'직접 명중 피해 증가와 치명타 피해만 비교.',
     후보:result.candidates.map((v,i)=>({번호:i+1,성격:v.label,...(result.indirect?{관련지점:v.damage}:{명중지수:fmt(v.score)}),속도와중독관련:v.utility,방어관련:v.defence,주요노드:v.ids.filter(id=>graph.nodes[id].kind==='notable').map(id=>nodeName(graph.nodes[id])+' '+nodeStats(graph.nodes[id]).join(' ').slice(0,60))}))},null,2)
    ai({guide,apply(text){
     const {index,reason}=parsePlanReply(text,result.candidates.length)
     if(current!==session||!validOrder(graph,result.candidates[index].ids,result.config.points)||sub&&!validOrder(sub,result.extra,result.config.ascPoints,true))throw Error('검증 실패')
     session.index=index;session.reason=reason;active='';setTarget(null);render()
     toast('AI가 고른 배분을 앱 안의 트리에 표시했습니다.')
    }})
   }
  }
 }
 let otherRoute
 function switchTree(){
  const {data,profile,skill}=state(),b=profile.build
  const prev=otherRoute
  otherRoute=session?{session,form,data,skill,role:profile.role,focus:profile.otherBuild?.focus}:null
  reset()
  const c=prev?.session.result.config
  if(!c||prev.data!==data||prev.role!==profile.role||prev.skill!==skill||prev.focus!==b.focus||
   prev.session.spec!==b.branch||c.weapon!==b.weapon||c.level!==profile.level||c.ascPoints!==b.ascPoints||c.extra!==b.extra)return
  session=prev.session
  spec=session.spec
  form=prev.form
 }
 function route(){
  const {profile,skill,data}=state()
  if(!session||lastData!==data||profile.level!==session.result.config.level||profile.build?.branch!==session.spec)return null
  const {result,index,spec:branch}=session
  const original=session
  function choose(i){
   if(original!==session||!result.candidates[i]||!validOrder(state().graph,result.candidates[i].ids,result.config.points))return false
   session.index=i;session.reason='';active='';setTarget(null)
   return true
  }
  return {choose,normal:result.candidates[index].ids,extra:result.extra,branch,label:result.candidates[index].label,
   candidates:result.candidates.map(x=>({label:x.label,ids:x.ids})),index}
 }
 return {tree,base,reset,focus,prepare,route,switchTree}
}
