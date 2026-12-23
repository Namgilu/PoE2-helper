import {localize} from './locale.js'
import {makeDpsPanel,synergyPanel} from './dps-ui.js'
import {auditSynergy} from './synergy.js'
import {ascTitle,branches,ascGraph} from './ascendancy.js'
import {nodeName,nodeStats} from './tree.js'
import {analyzeSkill} from './skill-rules.js'
import {finderAnalysis,weaponsFor} from './finder-plan.js'
import {planGems} from './gem-planner.js'
import {mountGear} from './gear-ui.js'
import {factsPanel} from './gem-ai.js'

const focuses={balanced:'균형',damage:'피해 우선',boss:'보스전',survival:'생존 우선'}
const tabs={summary:['bolt','발동과 연계'],support:['gem','보조 젬'],spirit:['spark','정신력 젬'],passive:['tree','패시브 배분'],gear:['shield','장비 추천·진단'],efficiency:['chart','옵션 효율 분석'],dps:['bolt','DPS 검증']}
const limits={spirit:9999,reserved:9999,extraReservation:9999,level:100,gemLevel:20,extra:60,ascPoints:8,slots:5,minionCount:99,curseCount:10}
const clamp=(key,n)=>Math.max(['level','gemLevel','minionCount','curseCount'].includes(key)?1:0,Math.min(limits[key],Math.trunc(+n||0)))
const unique=xs=>[...new Set(xs)]
export function buildSettings(data,profile,skill,settings={}){
 const b=settings||{}
 const weapons=weaponsFor(data,profile,skill)
 const validBranch=data.ascendancies[b.branch]?.role===profile.role
 const output={branch:validBranch?b.branch:'',focus:Object.hasOwn(focuses,b.focus)?b.focus:'balanced',
  weapon:weapons.includes(b.weapon)?b.weapon:weapons[0]||skill.groups[0],spiritSupports:{}}
 for(const key of Object.keys(limits))if(key!=='level')output[key]=clamp(key,b[key]??(key==='slots'?3:0))
 if(!validBranch)output.ascPoints=0
 if(!b.gemLevel)output.gemLevel=clamp('gemLevel',skill.tier)
 const filter=(ids,allow)=>Array.isArray(ids)?unique(ids.filter(x=>allow.includes(x))):undefined
 const spirits=data.spirits||[]
 output.supportIds=filter(b.supportIds,skill.supports)
 output.spiritIds=filter(b.spiritIds,spirits.map(x=>x.id))
 for(const s of spirits){
  const linked=filter(b.spiritSupports?.[s.id],s.supports||[])
  if(linked)output.spiritSupports[s.id]=linked
 }
 return output
}
export function clearGemChoices(b){
 b.supportIds=undefined
 b.spiritIds=undefined
 b.spiritSupports={}
}
export function makeBuildGuide({$,e,html,icon,heading,roleSelect,options,dbLink,state,save,render,toast,focusNode,allocate,resetTree,getRoute,switchTree,unlockUnique}){
 const dps=makeDpsPanel()
 let tab='summary',cache,filter='',expanded=false,pendingOption
 function openEfficiency(option){
  tab='efficiency';filter='';expanded=false;pendingOption=option
  if($('#buildLab')){mount();$('.lab-tabs').scrollIntoView({block:'start'})}
 }
 const reset=()=>{tab='summary';filter='';expanded=false;cache=null}
 function analysisFor(branch,weapon){
  const {data,skill,profile}=state()
  const {focus,gemLevel,slots,spirit,reserved,extraReservation,minionCount}=profile.build
  const key=JSON.stringify([profile.role,skill.id,branch,weapon,focus,profile.level,profile.lockedUnique,
   profile.finderTags,gemLevel,slots,spirit,reserved,extraReservation,minionCount])
  if(cache?.key!==key||cache.data!==data){
   const analysis=analyzeSkill(data,skill,profile.role,branch,{weapon,focus})
   cache={key,data,value:finderAnalysis(data,profile,skill,branch,weapon,analysis)}
  }
  return cache.value
 }
 function goals(branch,weapon){
  const {graph,profile,data}=state()
  const a=analysisFor(branch,weapon)
  const sub=branch?ascGraph(data.ascendancies[branch]):null
  const ids=(list,g)=>unique(list.map(x=>String(x.id)).filter(id=>g?.dist[id]>0))
  return {base:ids(a.passives,graph),asc:ids(a.ascendancies,sub),source:'offline',focus:profile.build.focus}
 }
 function remember(branch,config){
  const {profile}=state()
  Object.assign(profile.build,{branch,weapon:config.weapon,extra:config.extra,ascPoints:config.ascPoints})
 }
 // Preserve the live numeric input, its cursor and the browser's change
 // event while refreshing its neighbouring results on every keystroke.
 function updateBody(body,nextHTML,input){
  if(!input||!body.contains(input)){body.innerHTML=nextHTML;return}
  const next=document.createElement('div')
  next.innerHTML=nextHTML
  let old=input,fresh=next.querySelector('#'+input.id)
  while(old!==body){
   const parent=old.parentNode,other=fresh.parentNode
   while(old.previousSibling)old.previousSibling.remove()
   while(old.nextSibling)old.nextSibling.remove()
   while(fresh.previousSibling)old.before(other.firstChild)
   while(fresh.nextSibling)old.after(other.lastChild)
   old=parent;fresh=other
  }
 }
 function mount(editing){
  const host=$('#buildLab')
  const {profile,skill,data,graph,skills,clipboard}=state(),b=profile.build
  const branch=b.branch
  const available=Object.fromEntries(branches(data,profile.role).map(([key,a])=>[key,ascTitle(a)]))
  const a=analysisFor(branch,b.weapon)
  const plan=planGems(data,skill,{...b,level:profile.level,analysis:a})
  const scenario=b.focus==='boss'?'boss':'map'
  const damage=tab==='dps'||tab==='efficiency'
  const audit=(tab==='summary'||damage)?auditSynergy({data,skill,analysis:a,plan,scenario,gemLevel:b.gemLevel,weapon:b.weapon}):null
  function switchScenario(next,focus){
   if(next===scenario)return
   const other=profile.otherBuild||structuredClone(b)
   profile.otherBuild=b
   other.focus=focus||(next==='boss'?'boss':other.focus==='boss'?'balanced':other.focus)
   profile.build=buildSettings(data,profile,skill,other)
   switchTree();save();filter='';expanded=false;render()
  }
  const supportChosen=plan.supports.filter(x=>x.selected),spiritChosen=plan.spirits.filter(x=>x.selected)
  const number=(key,label)=>`<label>${label}<input id="lab-${key}" data-lab="${key}" type="number" min="${clamp(key,0)}" max="${limits[key]}" value="${key==='level'?profile.level:b[key]}" required></label>`
  const select=(key,title,list)=>`<label>${title}<select id="lab-${key}" data-lab="${key}">${options(list,b[key])}</select></label>`
  const button=(to,label)=>`<button class="subtle" data-guide="${to}">${label} ${icon('right',15)}</button>`
  const controls=`<div class="lab-config">
    <label>직업${roleSelect()}</label>
    ${select('branch','전직',{'':'전직 미선택',...available})}
    ${number('level','캐릭터 레벨')}
    ${select('weapon','젬 계열',Object.fromEntries(weaponsFor(data,profile,skill).map(x=>[x,x])))}
    ${select('focus','빌드 목표',focuses)}
    ${number('spirit','총 정신력')}
    </div>`
  const bar=`<div class="lab-tabs" role="group" aria-label="오프라인 빌드 추천">${html(Object.entries(tabs),([key,[i,label]])=>`<button data-guide="${key}" aria-pressed="${key===tab}">${icon(i,18)}${label}</button>`)}</div>`
  const note=(s)=>`<p class="note">${e(s)}</p>`
  const warn=xs=>xs?.length?`<div class="lab-warnings">${html(unique(xs),s=>`<p>${icon('info',15)}${e(s)}</p>`)}</div>`:''
  const source=line=>line?`<details class="lab-fact"><summary>효과 근거</summary>${e(Array.isArray(line)?line.join(' · '):line)}</details>`:''
  const budget=profile.level-1+b.extra
  function nodeRows(asc=false){
   const sub=data.ascendancies[branch]
   const list=asc?a.ascendancies:a.passives
   return html(list,row=>{
    const n=(asc?sub:graph)?.nodes[row.id]
    if(!n)return ''
    return `<button class="lab-node" data-lab-node="${e(row.id)}" data-lab-branch="${asc?e(branch):''}">
     <span><b>${e(nodeName(n))}</b><em>${asc?e(ascTitle(sub)):`시작점에서 ${graph.dist[row.id]}점`}</em>
     <span>${e(row.reason)}</span><small>${e(nodeStats(n).join(' · '))}</small></span>${icon('right',16)}</button>`
   })||note('확실한 추천 근거가 부족합니다. 트리에서 연결 경로를 직접 확인하세요.')
  }
  function comboLinks(label,to,list){
   const text=to==='spirit'?`사용 ${plan.used} / ${b.spirit}`:`연결 ${list.length} / ${b.slots}`
   return `<div class="lab-combo"><div class="footrow"><h3>${label}</h3>${button(to,text)}</div>
    <div class="lab-pills">${html(list,row=>`<button data-detail="${e(row.id)}">${icon('gem',14)}${e(row.name)}</button>`)||
     `<button data-guide="${to}">${to==='spirit'&&!b.spirit?'총 정신력을 입력해 보세요':'연결 후보 확인'} ${icon('right',14)}</button>`}
    </div></div>`
  }
  function summary(){
   const related=a.related.filter(row=>skills[row.id])
   return `<div class="columns"><div class="stack">
    <section class="panel conditions">${heading('bolt','발동과 강화 조건',`<button class="subtle" data-do="glossary">${icon('book',16)} 용어 설명</button>`)}
     <p class="lab-summary">${e(a.overview||skill.desc)}</p>
     ${a.finder?.conditions.length?`<div class="fd-conditions"><h3>선택한 태그의 조건</h3>${html(a.finder.conditions,s=>`<p>${e(s)}</p>`)}</div>`:''}
     ${html(a.conditions,({title,text,evidence},i)=>`<div class="step"><div class="num">${i+1}</div><div><h3>${e(title)}</h3><p>${e(text)}</p>${source(evidence)}</div></div>`)}
     ${warn(a.warnings)}

     <details class="lab-how"><summary>게임 설명과 세부 효과</summary><p>${e(skill.desc)}</p>${factsPanel(skill,e)}${dbLink(skill,'젬 원문')}</details>
    </section>
    <section class="panel">${heading('check','시너지 점검',button('dps','DPS 비교'))}${synergyPanel(audit,e)}</section>
    <section class="panel">${heading('link','함께 쓰는 스킬')}
    ${html(related,row=>`<div class="lab-chain"><button data-detail="${e(row.id)}">${icon('gem',17)}${e(skills[row.id].name)} ${icon('right',14)}</button>
     <p>${e(row.reason)}</p>${source(row.evidence||skills[row.id].desc)}</div>`)||note('확인된 연계 조건이 없습니다. 주력 스킬의 장비와 자원 요구량을 먼저 확인하세요.')}
    </section></div>
    <div class="stack">
    <section class="panel lab-loadout">${heading('gem','젬 조합',skill.supports.length?`<button class="subtle" data-do="allSupports">전체 보조 ${skill.supports.length}개 ${icon('right',15)}</button>`:'')}
     ${comboLinks('보조 젬','support',supportChosen)}
     ${comboLinks('정신력 젬','spirit',spiritChosen)}
     ${plan.remaining<0?warn([`정신력이 ${-plan.remaining} 부족합니다. 설정을 확인하세요.`]):''}
     ${plan.warnings?.length?button('spirit','조합 주의사항 확인'):''}
    </section>
    <section class="panel">${heading('tree','추천 패시브',button('passive','배분 설정'))}
     ${nodeRows()}${branch?nodeRows(true):''}
     <button class="full" data-guide="passive">${budget>0?`${budget}점 배분 준비`:'레벨과 포인트 설정'} ${icon('arrow',17)}</button></section>
    <button class="lab-gear-link panel" data-guide="gear">${icon('shield',20)} 부위별 추천 옵션과 고유 장비 ${icon('arrow',16)}</button>
    </div></div>`
  }
  function passive(){
   const title=branch?available[branch]:'전직 미선택'
   return `<section class="panel lab-budget">${heading('tree','배분할 포인트',`<button class="muted" data-lab-fill>90레벨 예산 채우기</button>`)}
    <div class="lab-budget-fields">${number('extra','실제 추가 포인트')}${number('ascPoints','전직 포인트')}
     <div><strong>일반 ${budget}점 · ${e(title)} ${b.ascPoints}점</strong><small>레벨 ${profile.level} − 1 + 추가 ${b.extra}점</small></div>
     <button class="primary" id="applyLocal">${icon('tree',18)} 트리에 적용</button>
    </div><p class="note">90레벨 예산은 추가 24점과 전직 선택 시 8점을 가정합니다. 실제 획득한 만큼 조정하세요. 경로가 길거나 별도 해금이 필요하면 일부가 제외됩니다. 배분은 길잡이에만 표시됩니다.</p>
    <p class="loss" role="alert" id="budgetProblem"></p></section>
    <div class="columns"><section class="panel">${heading('tree','일반 패시브')}${nodeRows()}</section>
    <section class="panel">${heading('spark',branch?e(title)+' 전직 패시브':'전직 패시브')}
    ${branch?nodeRows(true):note('위의 전직 목록에서 원하는 전직을 선택하면 해당 전직의 추천과 경로가 표시됩니다.')}</section></div>`
  }
  function gemRows(spirit){
   const list=spirit?plan.spirits:plan.supports,chosen=spirit?spiritChosen:supportChosen
   const ids=spirit?'spiritIds':'supportIds'
   const normalize=s=>String(s).toLowerCase().replace(/\s+/g,'')
   const hits=list.filter(row=>!filter||[row.name,row.desc,row.reason].some(text=>normalize(text).includes(normalize(filter))||normalize(localize(text,row.id)).includes(normalize(filter))))
   const shown=filter||expanded?hits:hits.slice(0,Math.max(6,chosen.length))
   const switcher=(s,key,parent='')=>`<input type="checkbox" data-choice="${key}" value="${e(s.id)}" aria-label="${e(s.name)} 선택" ${parent?`data-parent="${e(parent)}"`:''} ${s.selected?'checked':''} ${s.eligible===false&&!s.selected?'disabled':''}>`
   function supportLinks(row){
    if(!spirit||!row.selected||!row.supports?.length)return ''
    return `<details class="lab-how" data-links="${e(row.id)}"><summary>연결할 보조 젬 · 추가 점유 ${row.supportCost||0}</summary>
     ${html(row.supports,s=>`<div class="lab-sub"><label>${switcher(s,'spiritSupports',row.id)}${e(s.name)} ${s.cost?`(+${e(s.cost)})`:''}</label>
     <button data-detail="${e(s.id)}" class="subtle">효과 보기 ${icon('right',14)}</button></div>`)}
     </details>`
   }
   return `<section class="panel lab-gems">
    ${heading(spirit?'spark':'gem',spirit?'정신력 배분':'보조 젬 조합',`<button class="muted" data-lab-reset>자동 추천으로 복원</button>`)}
    <div class="lab-budget-fields">
    ${number('gemLevel','주력 젬 레벨')}
    ${spirit?number('reserved','기존 점유량')+number('extraReservation','기타 추가 점유')+(skill.costs?.['정신력 점유']?number('minionCount','소환수 수'):'')+(spiritChosen.some(x=>x.id==='Blasphemy')?number('curseCount','신성 모독 저주 수'):''):number('slots','사용할 보조 홈')}
    <div class="lab-count"><strong class="${plan.remaining<0?'loss':'gain'}">${spirit?`정신력 ${plan.used} / ${b.spirit} · ${Math.abs(plan.remaining)} ${plan.remaining<0?'부족':'남음'}`:`선택한 보조 ${chosen.length} / ${b.slots}개`}</strong>
    <small>${Array.isArray(b[ids])?'직접 선택':'자동 추천'} · ${spirit?'점유량 합계':'후보 '+list.length+'개'}</small></div></div>
    ${spirit?`<meter min="0" max="${Math.max(1,b.spirit)}" value="${Math.min(plan.used,b.spirit)}" aria-label="정신력 사용량"></meter>
    <p class="note">기존 ${b.reserved} · 주력 ${plan.baseCost||0} · 정신력 젬 ${plan.spiritCost||0} · 보조 ${plan.supportCost||0} · 기타 ${b.extraReservation}. 위에서 고른 젬은 기존 점유량에 중복 입력하지 마세요.</p>`:
    note('주력 젬의 추천 목록에서 조건과 활용도를 비교합니다. 수동으로 조합을 바꾸면 실제 장착 제한과 자원 소모를 확인하세요.')}
    ${warn(plan.warnings)}
    <div class="lab-pills">${html(chosen,x=>`<button data-detail="${e(x.id)}">${icon('gem',14)}${e(x.name)}${x.cost?` · ${e(x.cost)}`:''}</button>`)}</div>
    </section>
    <div class="lab-filter"><input type="search" id="labSearch" placeholder="${spirit?'정신력 젬':'보조 젬'} 이름 또는 효과로 검색" aria-label="추천 젬 검색" value="${e(filter)}"><small>${hits.length}개 중 ${shown.length}개 표시</small></div>
    <div class="lab-cards">${html(shown,row=>`<div class="lab-card ${row.selected?'picked':''}">
     <div class="footrow"><label>${switcher(row,ids)}<b data-entry="${e(row.id)}">${e(row.name)}</b></label><button class="subtle" data-detail="${e(row.id)}">젬 상세 ${icon('right',14)}</button></div>
     <small>${spirit?`기본 점유 ${e(row.cost??'확인 필요')}${row.minLevel?' · Lv. '+e(row.minLevel)+' 필요':''}`:`${e(row.tier)}등급${row.cost?' · 정신력 +'+e(row.cost):''}${row.costMultiplier?' · 자원 배율 '+e(row.costMultiplier)+'%':''}`}${row.eligible===false?' · 조건 확인 필요':''}</small>
     <p>${e(row.reason||row.desc)}</p>${row.caution?`<p class="lab-caution">${e(row.caution)}</p>`:''}${supportLinks(row)}
    </div>`)||note(list.length?'일치하는 젬이 없습니다.':'현재 자료에 연결 후보가 없습니다.')}</div>
    ${!filter&&list.length>6?`<button class="full" data-list-toggle>${expanded?'추천만 보기':'후보 전체 보기 · '+list.length+'개'} ${icon('down',15)}</button>`:''}`
  }
  function gear(){
   const finder=a.finder
   const suggested=finder&&(finder.affixes.length||finder.uniques.length)?`<details class="fd-gear">
    <summary>빌드 찾기에서 추천한 장비</summary>
    ${html(finder.affixes,r=>`<p><b>${e(r.group)}</b> <span>${e(r.text)}</span></p>`)}
    <div class="lab-pills">${html(finder.uniques,({item})=>`<button data-detail="${e(item.id)}">${e(item.name)}</button>`)}</div></details>`:''
   return suggested+'<div id="labGear"></div>'
  }
  const body=damage?'<div id="dpsPanel"></div>':tab==='summary'?summary():tab==='gear'?gear():tab==='passive'?passive():gemRows(tab==='spirit')
  if(editing)updateBody(host.querySelector('.lab-body'),body,editing)
  else host.innerHTML=controls+bar+`<div class="lab-body">${body}</div>`
  if(damage)dps($('#dpsPanel'),{refresh:()=>mount(),setLevel:v=>{b.gemLevel=v;save();mount()},data,skill,b,plan,scenario,audit,profile,graph,analysis:a,route:getRoute(),switchScenario,e,icon,heading,toast,
   efficiency:tab==='efficiency',pendingOption,showDps:()=>{tab='dps';mount();$('.lab-tabs').scrollIntoView()},
   openPassives:()=>{tab='passive';mount();$('.lab-tabs').scrollIntoView()}})
  pendingOption=undefined
  if(tab==='gear')mountGear($('#labGear'),{data,skill,role:profile.role,level:profile.level,branch,weapon:b.weapon,focus:b.focus,spirit:b.spirit,
   lockedUnique:profile.lockedUnique,unlockUnique,analysis:a,e,html,icon,options,toast,clipboard,getEfficiencyModel,openEfficiency})
  function redraw(keep,editing){
   const links=[...host.querySelectorAll('[data-links][open]')].map(x=>x.dataset.links)
   mount(editing)
   for(const el of host.querySelectorAll('[data-links]'))el.open=links.includes(el.dataset.links)
   if(keep)$('#'+keep)?.focus({preventScroll:true})
  }
  for(const btn of host.querySelectorAll('[data-guide]'))btn.onclick=()=>{
   const fromPanel=!!btn.closest('.lab-body')
   tab=btn.dataset.guide;filter='';expanded=false;mount()
   if(fromPanel)host.scrollIntoView({block:'start'})
  }
  for(const el of host.querySelectorAll('[data-lab]')){
   const update=ev=>{
    const key=el.dataset.lab
    const typing=ev.type==='input'
    if(typing&&!el.validity.valid)return
    const value=Object.hasOwn(limits,key)?clamp(key,el.value):el.value
    if((key==='level'?profile.level:b[key])===value){el.value=value;return}
    if(!typing)el.value=value
    if(key==='focus'&&((value==='boss')!==(scenario==='boss')))return switchScenario(value==='boss'?'boss':'map',value)
    if(key==='level')profile.level=value
    else b[key]=value
    if(key==='branch')b.ascPoints=0
    if(key==='slots'&&b.supportIds)b.supportIds=b.supportIds.slice(0,value)
    if(['branch','level','weapon','focus','extra','ascPoints'].includes(key))resetTree()
    save()
    if(key==='level')$('#shortcutLevel').textContent=value
    redraw(null,el.type==='number'?el:null)
   }
   el.onchange=update
   // Apply before a blur can remove the button the user is clicking.
   if(el.type==='number')el.oninput=update
  }
  for(const btn of host.querySelectorAll('[data-lab-node]'))btn.onclick=()=>focusNode(btn.dataset.labBranch,btn.dataset.labNode)
  if($('#labSearch'))$('#labSearch').oninput=ev=>{
   filter=ev.target.value
   const at=ev.target.selectionStart;redraw('labSearch')
   $('#labSearch').setSelectionRange(at,at)
  }
  for(const el of host.querySelectorAll('[data-choice]'))el.onchange=()=>{
   const {choice,parent}=el.dataset
   const rows=parent?plan.spirits.find(x=>x.id===parent).supports:choice==='spiritIds'?plan.spirits:plan.supports
   const ids=rows.filter(r=>r.selected).map(s=>s.id).filter(id=>id!==el.value)
   if(el.checked){
    if(ids.length>=(parent?5:choice==='supportIds'?b.slots:128)){
     el.checked=false;toast('사용할 홈이 부족합니다. 먼저 다른 보조 젬을 해제하세요.');return
    }
    ids.push(el.value)
   }
   if(parent){b.spiritIds=spiritChosen.map(s=>s.id);b.spiritSupports[parent]=ids}
   else b[choice]=ids
   save();redraw()
  }
  const bind=(selector,fn)=>{const el=host.querySelector(selector);if(el)el.onclick=fn}
  bind('[data-list-toggle]',()=>{expanded=!expanded;redraw()})
  bind('[data-lab-reset]',()=>{
   if(tab==='spirit'){b.spiritIds=undefined;b.spiritSupports={}}
   else b.supportIds=undefined
   filter='';expanded=false;save();redraw()
  })
  bind('[data-lab-fill]',()=>{profile.level=90;b.extra=24;b.ascPoints=branch?8:0;resetTree();save();render()})
  bind('#applyLocal',()=>{
   if(!budget){$('#budgetProblem').textContent='캐릭터 레벨 또는 추가 포인트를 올려 주세요.';return}
   if(!branch&&b.ascPoints){$('#budgetProblem').textContent='먼저 전직을 고르거나 전직 포인트를 0으로 바꾸세요.';return}
   allocate({branch,extra:b.extra,ascPoints:b.ascPoints,weapon:b.weapon})
  })
 }
 function damagePreview(preview){
  const {profile,data,skill,graph}=state(),b=profile.build
  const analysis=analysisFor(b.branch,b.weapon)
  const plan=planGems(data,skill,{...b,level:profile.level,analysis})
  const scenario=b.focus==='boss'?'boss':'map'
  const audit=auditSynergy({data,skill,analysis,plan,scenario,gemLevel:b.gemLevel,weapon:b.weapon})
  return dps(null,{profile,data,skill,graph,b,analysis,plan,scenario,audit,route:getRoute()},preview)
 }
 const compareWeapons=(itemA,itemB)=>damagePreview({itemA,itemB,example:false})
 const getEfficiencyModel=itemA=>damagePreview({snapshot:true,...(typeof itemA==='string'?{itemA,replaceWeapon:true,example:false}:{})})
 return {mount,goals,remember,reset,compareWeapons,getEfficiencyModel,openEfficiency,showDamage:()=>{tab='dps';filter='';expanded=false}}
}
