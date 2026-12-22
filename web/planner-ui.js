import {language,localize} from './locale.js'
import {progression,assess,diagnose,simulate,craftPlan,currency,equipmentInfo,uniqueFor,acts,goals,elements,signed} from './planner.js'
import {targets,roles,equipment} from './guide.js'
import {nodeName,nodeStats} from './tree.js'

export function makePlanner({$,e,html,heading,top,icon,link,options,roleSelect,go,save,state}){
 let tab='level',focus='damage',budget='',build={gem:1,goal:75},gear='',a='',b='',limit=20
 const craft={rarity:'일반',method:'slow',budget:2,space:false,locked:false,keep:true}
 const tabs={level:['tree','레벨별 성장'],diagnosis:['shield','빌드 진단'],acts:['list','액트 보상'],craft:['sword','제작 가이드'],sim:['compare','시뮬레이션']}
 const btn=(id,text,cl='muted')=>`<button class="${cl}" data-plan="${id}">${text} ${icon('right',14)}</button>`
 const input=(id,title,value='',ph='',min=0,max=99999,step=1)=>`<label>${title}<input id="${id}" type="number" min="${min}" max="${max}" step="${step}" placeholder="${e(ph)}" value="${e(value)}"></label>`
 const drop=(id,title,map,value)=>`<label>${title}<select id="${id}">${options(map,String(value))}</select></label>`
 const amount=(el)=>el.value===''?'':Math.min(+el.max,Math.max(+el.min,el.step==='1'?Math.floor(+el.value):+el.value))
 function assessment(){
  const {clipboard,skill,data,profile}=state()
  const r=assess(clipboard[1],clipboard[0],skill,data.items,profile.level)
  return `<section class="verdict"><div class="footrow"><h3>${icon('target',17)} 장비 가치 · ${e(r.label)}</h3>${r.unique?`<button class="subtle" data-detail="${r.unique.id}">고유 효과 보기 ${icon('right',15)}</button>`:''}</div>
   <p>${e(r.reason)}</p>${r.issues.length?`<p class="loss">잃는 옵션 · ${e(r.issues.join(' · '))}</p>`:''}
   <small>${e(skill.name)} · Lv. ${profile.level} 기준의 착용 가치입니다. 거래 가격과 미인식 옵션은 반영하지 않습니다.</small>
   <div class="row">${btn('sim','교체 시뮬레이션','subtle')}${btn('craft','제작 검토','subtle')}</div></section>`
 }
 function render(){
  const {profile,skill}=state()
  $('#main').innerHTML=top('성장 플래너','내 캐릭터에 맞는 다음 목표를 정하고, 바꾸기 전에 효과를 확인하세요.',`<button class="muted" data-do="pick">${icon('gem',17)}${e(skill.name)}</button>${roleSelect()}`)+
  `<section class="plan-tabs">${html(Object.entries(tabs),([id,[i,name]])=>`<button data-plan="${id}" aria-pressed="${id===tab}">${icon(i,18)}${name}</button>`)}</section>
  <div id="workbench" class="plan-grid"></div>`
  ;({level,diagnosis,acts:campaign,craft:crafting,sim:simulation})[tab]()
 }
 function level(){
  const {skill,graph,profile}=state()
  $('#workbench').innerHTML=`<div class="stack"><section class="panel">${heading('compass','성장 목표')}
   <div class="two">${input('level','캐릭터 레벨',profile.level,'',1,100)}${input('budget','투자할 포인트',budget,'기본값은 레벨 − 1',0,160)}</div>
   <div class="segments focus">${html(Object.entries(goals),([k,title])=>`<button data-focus="${k}" aria-pressed="${k===focus}">${title} 우선</button>`)}</div>
   <div id="stage"></div>
   <p class="note">레벨 구간은 연습용 기준입니다. 퀘스트 보너스 등은 자동 가산하지 않으니 실제 사용할 총 포인트를 입력하세요.</p>
   </section><section class="panel" id="next"></section></div><section class="panel" id="plan"></section>`
  const update=()=>{
   const p=progression(skill,graph,focus,profile.level,budget)
   const [low,high,name,desc]=p.stage
   $('#stage').innerHTML=`<div class="plan-tip"><small>Lv. ${low} – ${high} · ${roles[profile.role]}</small><h3>${name}</h3><p>${desc}</p></div>`
   const next=graph.nodes[p.next]
   $('#next').innerHTML=heading('target','다음 한 점')+(next?`<h3>${e(nodeName(next))}</h3><p>${e(nodeStats(next).join(' · '))}</p><button class="full" data-node="${p.next}">위치 확인 ${icon('arrow',16)}</button>`:`<p>${p.route.length?'목표까지 도달했어요. 남은 '+p.remaining+'점은 직접 효과를 비교해 보세요.':'현재 버전의 추천 경로가 없습니다. 트리에서 직접 검색하세요.'}</p>`)
   $('#plan').innerHTML=heading('tree','추천 투자 순서',`<span class="count">${Math.min(p.points,p.route.length)} / ${p.route.length}칸</span>`)+
   `<p>시작점부터 연결된 예시입니다. 겹치는 지점은 한 번만 계산했어요.</p>`+
   html(p.plan,(x,i)=>`<article class="milestone ${x.used===x.segment.length?'reached':''}">
    <button data-node="${x.id}"><span class="num">${i+1}</span><span><b>${e(nodeName(graph.nodes[x.id]))}</b><small>${e(x.reason)} · 누적 ${x.end}칸</small></span><em>${x.used} / ${x.segment.length}</em>${icon('right',15)}</button>
    <progress max="${x.segment.length}" value="${x.used}"></progress>
    <details><summary>연결 순서와 효과</summary>${html(x.segment,(id,k)=>`<button class="mini-node" data-node="${id}"><b>${k+1}. ${e(nodeName(graph.nodes[id]))}</b><small>${e(nodeStats(graph.nodes[id]).join(' · '))}</small></button>`)}</details>
    </article>`)
  }
  $('#level').oninput=ev=>{if(ev.target.value==='')return;profile.level=amount(ev.target);save();update()}
  $('#level').onchange=ev=>{ev.target.value=profile.level}
  $('#budget').oninput=ev=>{budget=amount(ev.target);update()}
  $('#budget').onchange=ev=>{ev.target.value=budget}
  document.querySelectorAll('[data-focus]').forEach(el=>el.onclick=()=>{focus=el.dataset.focus;level()})
  update()
 }
 function diagnosis(){
  const {profile,skill,data,supports,clipboard}=state()
  const recommended=Object.fromEntries(skill.supports.map(id=>[id,supports[id].name]))
  const rest=Object.fromEntries(data.supports.filter(x=>!recommended[x.id]).sort((a,b)=>localize(a.name,a.id).localeCompare(localize(b.name,b.id),language())).map(x=>[x.id,x.name]))
  const field=(key,title,ph,min=0,max=99999,step=1)=>input(key,title,build[key]??'',ph,min,max,step)
  $('#workbench').innerHTML=`<section class="panel" id="form">
   ${heading('shield','내 캐릭터',`<button class="subtle" id="demo">예시로 연습</button>`)}
   <p>게임 창에서 확인한 수치를 입력하세요. 모르는 항목은 비워 두세요.</p>
   <div class="two">${field('life','생명력 최대치','현재 수치')}${field('lifeGoal','목표 생명력','내 목표')}
   ${html(elements,(name,i)=>field('res'+i,name+' 저항 (%)','현재 수치',-200,500))}${field('goal','개인 저항 목표 (%)','직접 설정',-200,500)}</div>
   <small>저항 목표의 첫 값은 연습용 예시예요. 내 캐릭터에 맞게 바꿀 수 있어요.</small>
   <h3>주력 스킬과 자원</h3>
   <div class="two">${field('gem','젬 레벨','1–20',1,20)}${field('cost','실제 1회 마나 소모','미입력 시 젬 기본값')}
   ${field('mana','가용 마나','점유 제외')}${field('regen','초당 마나 재생','예) 12.5',0,99999,.1)}
   ${field('rate','초당 사용 횟수','예) 2.5',0,100,.1)}${field('spirit','점유 전 정신력','사용 가능량')}</div>
   <label>연결한 보조 젬<select id="support"><option value="">선택 안 함</option><optgroup label="추천 목록">${options(recommended,build.support)}</optgroup><optgroup label="나머지 젬">${options(rest,build.support)}</optgroup></select></label>
   <div class="footrow"><b>확인할 장비</b><button class="subtle" id="fromGear">비교 중인 현재 장비 가져오기</button></div>
   <textarea aria-label="진단 장비" placeholder="장비 설명을 직접 붙여넣으세요." spellcheck="false" id="diagGear" maxlength="12000">${e(gear)}</textarea>
   <button class="subtle" id="resetDiag">진단 입력 초기화</button>
   </section><div class="stack" id="findings"></div>`
  function update(){
   const r=diagnose({build,skill,items:data.items,level:profile.level,gear,supports})
   $('#findings').innerHTML=`<section class="panel">${heading('target','점검 결과',`<span class="count">${r.alerts.length}개 확인</span>`)}
   ${r.alerts.length?html(r.alerts,x=>`<article><h3>${e(x.name)}</h3><p>${e(x.desc)}</p>${x.link==='gem'?`<button class="subtle" data-detail="${e(build.support)}">젬 상세 보기</button>`:x.link==='compare'?'<button class="subtle" data-page="compare">장비 비교 열기</button>':`<button class="subtle" data-goal="${x.link}">${goals[x.link]} 성장 경로 보기 ${icon('right',14)}</button>`}</article>`):'<p>입력한 범위에서 경고가 없습니다. 생명력과 저항, 사용 횟수를 채우면 더 많은 항목을 확인할 수 있어요.</p>'}
   <div class="plan-tip"><small>${r.estimated?'기본 젬 기준 · 보조와 장비 제외':'직접 입력한 소모량 기준'}</small>
   <h3>${r.cost!=null?'1회 마나 '+r.cost:'마나 소모 미입력'}${r.rate!=null?' · 초당 '+r.rate:''}</h3>
   <p>${r.wanted!=null?'기본 정신력 점유 '+r.wanted+' · ':''}초당 소모는 1회 비용과 사용 횟수를 곱한 추정치입니다.</p></div>
   </section><section class="panel">${heading('sword','장비 점검')}<h3>${e(r.focus.kind)} · ${e(r.focus.focus)}</h3><p>${e(r.focus.why)}</p>
   ${gear.trim()?`<details open><summary>읽은 고정 옵션 ${r.info.matched.length}개</summary>${e(r.info.matched.join(' · ')||'인식된 옵션 없음')}</details><details><summary>합산 제외 ${r.info.unknown.length}줄</summary><pre>${e(r.info.unknown.join('\n'))}</pre></details>`:''}
   <p class="note">입력한 총수치에 장비 옵션을 두 번 더하지 않습니다. 진단 내용은 창을 닫으면 사라집니다.</p></section>`
  }
  $('#form').oninput=ev=>{
   const el=ev.target
   if(el.id==='diagGear')gear=el.value
   else build[el.id]=el.type==='number'?amount(el):el.value
   update()
  }
  $('#form').onchange=ev=>{const el=ev.target;if(el.type==='number')el.value=build[el.id]}
  $('#fromGear').onclick=()=>{if(!clipboard[0]){go('compare');return}gear=clipboard[0];$('#diagGear').value=gear;update()}
  $('#demo').onclick=()=>{build={life:600,lifeGoal:850,goal:60,res0:26,res1:50,res2:65,mana:110,regen:12,rate:3,cost:9,gem:3};diagnosis()}
  $('#resetDiag').onclick=()=>{build={gem:1,goal:75};gear='';diagnosis()}
  update()
 }
 function campaign(){
  const {profile}=state(),chosen=profile.act-1
  const [name,desc,tasks]=acts[chosen]
  const count=list=>list.filter(([key])=>profile.rewards.includes(key)).length
  const all=acts.flatMap(x=>x[2])
  $('#workbench').innerHTML=`<div class="stack"><section class="panel">${heading('compass','캠페인 진행',`<span class="count">${count(all)} / ${all.length}</span>`)}
  <progress max="${all.length}" value="${count(all)}"></progress>
  ${html(acts,([title,_,list],i)=>`<button class="act" aria-pressed="${i===chosen}" data-act="${i+1}"><b>${i+1}장</b><span>${title}</span><em>${count(list)} / ${list.length}</em>${icon('right',15)}</button>`)}</section>
  <section class="panel">${heading('info','보상을 받았다면')}<p>퀘스트 아이템을 사용하거나 NPC 대화를 마친 뒤 캐릭터 창에서 확인하고 표시하세요. 선택 보상은 한 가지만 받을 수 있어요.</p>
  <p class="note">1.0 캠페인 주요 보상 정리 · 일부 지역명은 의역입니다. 패치 후 게임 안내를 우선하세요.</p>
  ${link('https://poe2db.tw/kr/Quest','보상 원문')} · ${link('https://timesaver.gg/guides/poe-2/campaign-bonuses','액트별 참고 자료')}</section></div>
  <section class="panel">${heading('list',profile.act+'장 · '+name,`<span class="count">${count(tasks)} / ${tasks.length}</span>`)}
  <p>${desc}</p>${html(tasks,([key,title,body])=>`<label class="reward"><input type="checkbox" data-reward="${key}" ${profile.rewards.includes(key)?'checked':''}><span><b>${title}</b><small>${body}</small></span></label>`)}
  ${chosen<5?`<button class="full" data-act="${profile.act+1}">다음 장 ${icon('arrow')}</button>`:btn('diagnosis','최종 빌드 진단','full')}
  </section>`
 }

 function crafting(){
  const {clipboard,skill,data}=state()
  const info=equipmentInfo(clipboard[1])
  if(uniqueFor(clipboard[1],data.items))info.rarity='고유'
  const active=!!clipboard[1].trim()&&craft.candidate
  const lock=active&&(info.locked||info.rarity==='고유')
  const tick=(id,title,checked,disabled=false)=>`<label class="task"><input type="checkbox" id="${id}" ${checked?'checked':''} ${disabled?'disabled':''}><span>${title}</span></label>`
  $('#workbench').innerHTML=`<section class="panel" id="craftForm">${heading('sword','기본 장비 제작')}
   <p>일반적인 무기와 방어구를 위한 연습 순서예요. 제작은 직접 게임에서만 할 수 있습니다.</p>
   ${clipboard[1].trim()?tick('candidate','장비 비교의 후보 사용 · '+(info.rarity||'희귀도 직접 확인'),active):'<button class="full" data-page="compare">비교할 장비 입력하기</button>'}
   <div class="two">${drop('rarity','현재 희귀도',{'일반':'일반','마법':'마법','희귀':'희귀','고유':'고유'},active&&info.rarity||craft.rarity)}${input('craftBudget','최대 사용 수량 (개)',craft.budget,'',0,3)}</div>
   ${drop('method','일반 장비의 시작 방식',{slow:'한 단계씩 결과 확인',fast:'바로 희귀로 만들기'},craft.method)}
   ${tick('space','새 속성을 추가할 자리가 있어요',craft.space)}
   ${tick('keep','유지하고 싶은 옵션이 있어요',craft.keep)}
   ${tick('locked','타락·미확인·복제 등 특수 상태예요',lock||craft.locked,lock)}
   <div class="plan-tip"><small>${e(skill.name)}에서 우선 볼 옵션</small><h3>${e(equipment(skill,data.items).focus)}</h3></div>
   <p class="note">한도는 오브 개수 기준입니다. 오브별 거래 가치는 다릅니다. 특수 제작이나 결과를 바꾸는 효과는 제외했어요.</p>
   </section><section class="panel" id="craftResult"></section>`
  if(active&&info.rarity)$('#rarity').disabled=true
  if(active&&!info.rarity&&!craft.confirmed){
   $('#rarity').prepend(new Option('희귀도 선택','',true,true))
   $('#rarity').value=''
  }
  function update(){
   const rarity=$('#rarity').value
   $('#space').disabled=!['마법','희귀'].includes(rarity)
   $('#keep').disabled=!['마법','희귀'].includes(rarity)
   $('#method').disabled=rarity!=='일반'
   const plan=active&&!info.rarity&&!rarity
    ?{steps:[],reason:'후보의 희귀도를 읽지 못했습니다. 장비 원문에서 희귀도를 확인하고 직접 선택하세요.'}
    :craftPlan({...craft,rarity,locked:lock||craft.locked})
   $('#craftResult').innerHTML=heading('list','제작 순서',`<span class="count">최대 ${plan.steps.length}개</span>`)+
   html(plan.steps,(key,i)=>{const [name,desc,id]=currency[key];return `<div class="step"><span class="num">${i+1}</span><div><h3>${name} · 1개</h3><p>${desc}</p>${link('https://poe2db.tw/kr/'+id,'오브 상세')}</div></div>`})+
   `<div class="plan-tip"><h3>${plan.steps.length?'한 번 쓸 때마다 옵션 확인':'지금은 멈추세요'}</h3><p>${e(plan.reason)}</p></div>
   <p class="note">기존 장비를 보관하고 여분으로 시도하세요. 속성 수는 문구의 줄 수와 다를 수 있어요. 원하는 옵션이나 비용 절감은 보장되지 않습니다.</p>
   ${link('https://poe2db.tw/kr/Crafting','제작 방식 참고')}</section>`
  }
  $('#craftForm').oninput=ev=>{
   const el=ev.target
   if(el.id==='craftBudget')craft.budget=amount(el)
   else craft[el.id]=el.type==='checkbox'?el.checked:el.value
   if(el.id==='candidate'){craft.confirmed=false;crafting();return}
   if(el.id==='rarity')craft.confirmed=true
   update()
  }
  $('#craftBudget').onchange=ev=>ev.target.value=craft.budget
  update()
 }
 function simulation(){
  const {skill,graph,clipboard}=state()
  const all=[...new Set(Object.keys(goals).flatMap(k=>targets(skill,graph,k).map(x=>x.id)))]
  const picks=Object.fromEntries(all.map(id=>[id,nodeName(graph.nodes[id])+' · '+graph.dist[id]+'칸']))
  const names=Object.keys(graph.dist).filter(id=>graph.nodes[id].kind==='notable'&&!all.includes(id))
  const more=Object.fromEntries(names.map(id=>[id,nodeName(graph.nodes[id])+' · '+graph.dist[id]+'칸']))
  const select=(id,title,current)=>`<label>${title}<select id="${id}"><option value="">시작점만</option><optgroup label="추천 목표">${options(picks,current)}</optgroup><optgroup label="주요 패시브">${options(more,current)}</optgroup></select></label>`
  if(a&&!(a in graph.dist))a=''
  if(b&&!(b in graph.dist))b=''
  if(!b&&b!==null)b=all[0]||''
  $('#workbench').innerHTML=`<section class="panel" id="simForm">${heading('compare','두 가지 빌드 비교')}
  <p>같은 시작점에서 정해진 칸 수만큼 이동합니다. 장비를 똑같이 두면 패시브 차이만 비교할 수 있어요.</p>
  ${input('limit','각 경로의 투자 한도 (칸)',limit,'',0,160)}
  ${select('from','A · 기존 경로',a)}${select('to','B · 변경 경로',b)}
  <div class="two">${html(clipboard,(text,i)=>`<label>${i?'B · 교체 후보':'A · 현재 장비'}<textarea id="sim${i}" maxlength="12000" placeholder="장비 설명 붙여넣기" spellcheck="false">${e(text)}</textarea></label>`)}</div>
  <small>장비 비교 화면과 입력을 공유합니다. 빈칸은 장비 효과가 없는 것으로 계산합니다.</small>
  <div class="footrow"><button data-same class="subtle">A 장비를 B에 복사</button><button class="subtle" data-page="compare">장비 비교 열기</button></div>
  </section><section class="panel" id="simulation"></section>`
  function update(){
   const sim=simulate(graph,a,b,limit,clipboard)
   $('#simulation').innerHTML=heading('tree','예상 옵션 변화',`<span class="count">공통 ${sim.shared}칸</span>`)+
   `<div class="two paths">${html([a,b],(id,i)=>`<button class="muted" data-node="${id||graph.start}">${i?'B':'A'} 경로 ${sim.ids[i].length} / ${graph.dist[id]||0}칸 ${icon('right',14)}</button>`)}</div>
    ${sim.rows.length?`<table><thead><tr><th>항목</th><th>A</th><th>B</th><th>차이</th></tr></thead><tbody>
    ${html(sim.rows,([name,x,y,v])=>`<tr><td>${e(name)}</td><td>${x}</td><td>${y}</td><td class="${v>0?'gain':v<0?'loss':''}">${signed(v)}</td></tr>`)}</tbody></table>`:'<p>비교할 경로나 장비를 선택하세요.</p>'}
    <p class="note">인식된 고정 수치와 단순 증가·감소만 합산합니다. % 항목의 차이는 퍼센트포인트입니다. 실제 최종 피해·방어력이나 장착 가능 여부를 예측하지 않습니다.</p>
    ${html(sim.views,(v,i)=>`<details><summary>${i?'B':'A'} · 경로와 합산 제외 항목</summary><p>${e(sim.ids[i].map(id=>nodeName(graph.nodes[id])).join(' → ')||'시작점')}</p><pre>${e([...v.other,...v.gear.unknown].join('\n')||'제외된 항목 없음')}</pre></details>`)}`
  }
  $('#simForm').oninput=ev=>{
   const el=ev.target
   if(el.id==='limit')limit=amount(el)
   else if(el.id==='from')a=el.value
   else if(el.id==='to')b=el.value||null
   else if(el.id==='sim0'||el.id==='sim1')clipboard[Number(el.id.at(-1))]=el.value
   update()
  }
  $('#limit').onchange=ev=>ev.target.value=limit
  $('[data-same]').onclick=()=>{$('#sim1').value=clipboard[1]=clipboard[0];update()}
  update()
 }
 function navigate(id){
  if(!tabs[id])return
  tab=id
  if(id==='craft'){craft.candidate=!!state().clipboard[1].trim();craft.confirmed=false}
  go('planner')
 }
 document.addEventListener('click',ev=>{
  const d=ev.target.closest('button')?.dataset
  if(!d)return
  if(d.plan)navigate(d.plan)
  if(d.goal){focus=d.goal;navigate('level')}
  if(d.act){state().profile.act=Number(d.act);save();campaign()}
 })
 document.addEventListener('change',ev=>{
  if(!ev.target.dataset.reward)return
  const {profile}=state(),id=ev.target.dataset.reward
  profile.rewards=ev.target.checked?[...new Set([...profile.rewards,id])]:profile.rewards.filter(x=>x!==id)
  save();campaign()
 })
 function resetSkill(){a='';b='';build={...build,support:'',cost:'',gem:1}}
 return {render,assessment,resetSkill}
}
