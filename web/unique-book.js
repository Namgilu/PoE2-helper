import {language,localize} from './locale.js'
import {makeUniqueIndex,searchUniques,matchingUniqueStat} from './unique-index.js'
import {uniqueIcon} from './unique-icons.js'
import {uniqueSkillLinks} from './unique-skills.js'
import {uniqueEfficiency} from './efficiency-slots.js'
import {gearPlan} from './gear-plan.js'
import {quickEquipment} from './gear-ui.js'

const families={all:'전체 아이템',weapon:'무기',armour:'방어구',offhand:'보조 장비',accessory:'장신구',other:'기타'}
const pageSize=24
const initial=()=>({query:'',family:'',group:'',sort:'default',onlyRelated:false,onlyBuild:false,onlySaved:false,onlyLevel:false})
const hidden=line=>line.includes('(Hidden)')
const kinds={direct:'직접 관련',conditional:'조건부',general:'공통 효과',unknown:'확인 필요'}
const compact=s=>s.toLowerCase().replace(/[\s_’']/g,'')

// The list, filters and comparison are local to this window. Re-resolve IDs
// after a data refresh, including any item that changed or disappeared.
export function makeUniqueBook({e,html,box,icon,modal,options,dbLink,toast,save,state,detail,getEfficiencyModel}){
 let view=initial(),selected=[],limit=pageSize,host
 let catalog,locale,rows,byId,build,activeGem,forGem
 const $=s=>host.querySelector(s)
 const current=()=>host?.isConnected
 function prepare(){
  const {data,profile,skill}=state()
  const refreshed=data!==catalog
  if(refreshed||locale!==language()){
   catalog=data;locale=language()
   rows=makeUniqueIndex(data,localize)
   byId=new Map(rows.map(row=>[row.item.id,row]))
   selected=selected.filter(id=>byId.has(id))
   if(!rows.some(r=>r.family===view.family))view.family=''
   if(!groups().includes(view.group))view.group=''
  }
  // A relation may be a penalty. These results are independent of the
  // shortlist of recommended items. Only evaluate the active gem here.
  if(refreshed||skill!==activeGem){
   activeGem=skill
   forGem=new Map()
   for(const {item} of rows){
    const links=uniqueSkillLinks({skills:[skill]},item).filter(l=>l.skills.length)
    if(links.length)forGem.set(item.id,links.find(l=>l.kind==='direct')||links[0])
   }
  }
  // Reuse the player's actual gear settings and the exact candidates from
  // Gear advice, including its limits for incomplete or changed items.
  const {settings,status}=quickEquipment()
  const {weapon,focus,branch}=profile.build
  const plans=gearPlan({data,skill,level:profile.level,role:profile.role,weapon,focus,branch,lockedUnique:profile.lockedUnique},settings,status)
  build=new Map(plans.flatMap(s=>s.uniques.map(u=>[u.item.id,u])))
 }
 function groups(){
  const keys=rows.filter(r=>!view.family||r.family===view.family).map(r=>r.item.group)
  return [...new Set(keys)].sort((a,b)=>localize(a).localeCompare(localize(b),locale))
 }
 function browse(group){
  view={...initial(),group}
  limit=pageSize
 }
 function saveButton(item){
  const saved=state().profile.savedUniques.includes(item.id)
  const label=saved?'아이템 즐겨찾기 해제':'아이템 즐겨찾기 추가'
  return `<button class="uq-star" data-unique-save="${e(item.id)}" aria-pressed="${saved}" title="${label}" aria-label="${label}">${icon('star',18)}</button>`
 }
 function favorite(id){
  if(!byId?.has(id))return
  const p=state().profile,found=p.savedUniques.includes(id)
  if(!found&&p.savedUniques.length>=1000){toast('아이템 즐겨찾기가 가득 찼습니다.');return}
  p.savedUniques=found?p.savedUniques.filter(k=>k!==id):[...p.savedUniques,id]
  save()
  const focused=document.activeElement?.dataset.uniqueSave===id
  if(current())update()
  if(modal.open){
   for(const b of modal.querySelectorAll('[data-unique-save]')){
    if(b.dataset.uniqueSave===id)b.outerHTML=saveButton(byId.get(id).item)
   }
  }
  if(focused){
   const root=modal.open?modal:host
   const btn=[...root.querySelectorAll('[data-unique-save]')].find(b=>b.dataset.uniqueSave===id)
   ;(btn||root.querySelector('[data-unique-toggle="onlySaved"]'))?.focus({preventScroll:true})
  }
  toast(found?'아이템 즐겨찾기에서 삭제했어요.':'아이템 즐겨찾기에 저장했어요.')
 }
 const symbol=(group,size=32)=>`<span class="uq-icon">${uniqueIcon(group,size)}</span>`
 const levelLabel=row=>`<span class="uq-level ${row.level>state().profile.level?'uq-locked':''}" title="요구 레벨">${row.level===null?'—':'Lv. '+row.level}</span>`
 const flag=item=>item.unreviewed?'패치 후 검토 필요':item.partial||item.stats.some(hidden)?'일부 옵션 확인 필요':''
 function card(row){
  const {item}=row,id=e(item.id),pick=build.get(item.id),checked=selected.includes(item.id)
  const match=view.onlyRelated&&forGem.get(item.id)
  const line=matchingUniqueStat(row,view.query)||match?.line||pick?.line||item.stats.find(t=>!hidden(t))||'옵션 원문 확인 필요'
  return `<div class="uq-card" data-entry="${id}">
   <button class="uq-info" data-detail="${id}">
    <span class="uq-title">${symbol(item.group)}<span><b>${e(item.name)}</b><small>${e(item.type)}</small></span></span>
    <span class="uq-meta">${levelLabel(row)}<span>${e(item.group)}</span>${flag(item)?`<em>${flag(item)}</em>`:''}</span>
    <span class="uq-line">${e(line)}</span>
   </button>
   ${saveButton(item)}
   <div class="uq-bottom">
    ${match?`<span class="uq-match">${icon('gem',14)}${kinds[match.kind]}</span>`:pick?`<span class="uq-match">${icon('spark',14)}빌드 후보</span>`:`<small>${e(item.stats.filter(t=>!hidden(t)).length)}개 효과</small>`}
    <button class="uq-compare" data-unique-compare="${id}" aria-pressed="${checked}">${icon(checked?'check':'plus',14)}${checked?'비교 중':'비교'}</button>
   </div>
  </div>`
 }
 function related(item,pick){
  const {data,skill}=state()
  const links=uniqueSkillLinks(data,item)
  if(!links.length)return '<p class="note">표시할 수 있는 옵션이 없습니다. 원문을 확인하세요.</p>'
  const relevant=links.filter(link=>link.skills.some(x=>x.id===skill.id))
  return `<section class="uq-links"><h3>옵션별 관련 스킬 젬</h3>
   <div class="uq-current">${icon('gem',16)}<strong data-entry="${e(skill.id)}">${e(skill.name)}</strong>
    <span>${relevant.length?'관련 옵션 '+relevant.length+'개':'확인된 연관 옵션 없음'}</span></div>
   <small>옵션을 펼치면 적용 조건과 관련 액티브 젬을 볼 수 있습니다. 실제 DPS 변화는 빌드에 따라 달라집니다.</small>
   ${html(links,({line,kind,reason,skills,downside})=>{
    const active=skills.some(x=>x.id===skill.id)
    const gems=active?[skill,...skills.filter(x=>x.id!==skill.id)]:skills
    return `<details class="uq-effect" data-kind="${kind}">
     <summary>
      <span class="uq-stat ${downside?'uq-check':pick?.line===line?'uq-relevant':''}">${e(line)}</span>
      <span class="uq-status">
       <span>${kinds[kind]}</span>${downside?'<b>불이익</b>':''}
       ${active?'<strong>내 스킬</strong>':''}
       ${skills.length?`<span>젬 ${skills.length}개</span>`:''}
      </span>${icon('down',16)}
     </summary>
     <div class="uq-rule">
      <p>${e(reason)}</p>
      ${gems.length>12?'<input class="uq-gem-search" type="search" placeholder="관련 젬 이름 검색" aria-label="관련 젬 이름 검색">':''}
      ${gems.length?`<div class="uq-gems">${html(gems,x=>`<button data-unique-gem="${e(x.id)}" data-entry="${e(x.id)}" class="${x.id===skill.id?'uq-active':''}">${icon('gem',14)}${e(x.name)}</button>`)}</div><small hidden>일치하는 젬이 없습니다.</small>`:''}
     </div>
    </details>`
   })}
  </section>`
 }
 modal.addEventListener('input',ev=>{
  if(!ev.target.matches('.uq-gem-search'))return
  const query=compact(ev.target.value)
  const list=ev.target.nextElementSibling
  const skills=new Map(state().data.skills.map(x=>[x.id,x]))
  for(const b of list.children){
   const x=skills.get(b.dataset.uniqueGem)
   b.hidden=![x.name,x.en,b.textContent].some(v=>compact(v).includes(query))
  }
  list.nextElementSibling.hidden=!!list.querySelector('button:not([hidden])')
 })
 // Keep the open modifier, gem search and scroll position when the reader
 // returns from a gem. Inspecting a gem never changes the selected build.
 function inspect(button){
  const parent=[...modal.children],scroll=modal.scrollTop,classes=modal.className
  detail(button.dataset.uniqueGem)
  const back=document.createElement('button')
  back.className='subtle uq-back'
  back.innerHTML=icon('right',16)+' 고유 아이템으로 돌아가기'
  modal.querySelector('.box-body').prepend(back)
  back.onclick=()=>{
   modal.className=classes
   modal.replaceChildren(...parent)
   button.focus({preventScroll:true})
   modal.scrollTop=scroll
  }
  back.focus({preventScroll:true})
 }
 function details(row,model){
  const {item}=row,{profile,skill,data}=state(),pick=build.get(item.id)
  return `<div class="uq-item" data-entry="${e(item.id)}">
   <div class="uq-title">${symbol(item.group,38)}<div><b>${e(item.name)}</b><small class="ko-detail">${e(item.en)}</small></div>${saveButton(item)}</div>
   <div class="uq-meta"><strong>${e(item.type)}</strong> · <span>${e(item.group)}</span></div>
   <div class="uq-req"><strong>착용 조건</strong><span>${e(item.req||'요구 사항 표기 없음')}</span></div>
   <button class="muted full" data-find-build="unique" data-find-id="${e(item.id)}">${icon('spark',16)} 이 아이템으로 빌드 찾기 ${icon('right',14)}</button>
   ${row.level>profile.level?`<p class="uq-note">${icon('info',15)}<span>요구 레벨 ${row.level} · 현재 ${profile.level}레벨</span></p>`:''}
   ${flag(item)?`<div class="uq-note">${icon('info',16)}<div><strong>${flag(item)}</strong><p>목록에는 일부 효과만 있거나 여러 옵션 후보가 섞여 있을 수 있습니다. 실제 장비와 원문을 확인하세요.</p></div></div>`:''}
   ${related(item,pick)}
   ${!model.error?uniqueEfficiency(model,item,e):''}
   <button class="subtle ef-unique" data-efficiency>${icon('chart',16)} 옵션 효율 분석 ${icon('right',14)}</button>
   ${pick?`<section class="uq-advice"><h3>${icon('spark',17)}<span data-entry="${e(skill.id)}">${e(skill.name)}</span> · <span>빌드 후보</span></h3>
    <p>${e(pick.reason)}</p><small>${e(pick.caution)}</small></section>`:''}
   <div class="footrow">${dbLink(item,'PoE2DB 상세')}<small>${e(data.meta.date)} 수집</small></div>
  </div>`
 }
 function show(id){
  if(!current())prepare()
  const row=byId.get(id)
  if(!row)return
  box('고유 아이템 상세',details(row,getEfficiencyModel())+
   `<button class="muted full" data-unique-group="${e(row.item.group)}">${icon('book',16)} 이 부위 백과사전 열기 ${icon('right',14)}</button>`)
  modal.classList.add('uq-single')
 }
 function compare(){
  if(selected.length!==2)return
  const pair=selected.map(id=>byId.get(id))
  const diff=pair[0].item.group!==pair[1].item.group
  const model=getEfficiencyModel()
  box('고유 아이템 비교',`<div class="uq-duo">${html(pair,row=>details(row,model))}</div>
    ${diff?'<p class="uq-note">서로 다른 종류의 장비입니다. 같은 칸에 착용할 수 있는지 확인하세요.</p>':''}
    <p class="note">표시된 범위 안에서 실제 수치가 달라집니다. 교체할 때는 현재 장비에서 잃는 옵션도 확인하세요.</p>`,true)
  modal.classList.add('uq-dialog')
 }
 function shelf(){
  const tray=$('#uniqueShelf')
  tray.hidden=!selected.length
  if(tray.hidden){tray.replaceChildren();return}
  tray.innerHTML=`<div class="uq-pair">${html(selected,id=>`<button data-unique-remove="${e(id)}" data-entry="${e(id)}" title="비교에서 빼기">${e(byId.get(id).item.name)} ${icon('close',14)}</button>`)}
   ${selected.length===1?'<small>하나 더 선택하세요.</small>':''}</div>
   <button id="uniqueClear" class="subtle">비우기</button>
   <button class="primary" id="uniqueCompare" ${selected.length<2?'disabled':''}>${icon('compare',17)} 두 아이템 비교</button>`
 }
 function select(id){
  if(!byId.has(id))return
  if(selected.includes(id))selected=selected.filter(k=>k!==id)
  else if(selected.length<2)selected.push(id)
  else{toast('비교 중인 아이템을 하나 빼고 선택하세요.');return}
  update()
  const btn=[...host.querySelectorAll('[data-unique-compare]')].find(b=>b.dataset.uniqueCompare===id)
  btn?.focus({preventScroll:true})
 }
 function update(){
  const {profile}=state()
  const saved=new Set(profile.savedUniques.filter(id=>byId.has(id)))
  const pool=view.onlyRelated?rows.filter(row=>forGem.has(row.item.id)):rows
  const hits=searchUniques(pool,{...view,saved,build,locale,level:profile.level})
  for(const el of host.querySelectorAll('[data-unique-toggle]')){
   const key=el.dataset.uniqueToggle
   el.setAttribute('aria-pressed',String(view[key]))
   const count=el.querySelector('em')
   if(count)count.textContent={onlySaved:saved.size,onlyBuild:build.size,onlyRelated:forGem.size}[key]
  }
  $('#count').textContent=hits.length+' / '+rows.length
  $('#uniqueExplanation').hidden=!view.onlyBuild
  $('#uniqueRelation').hidden=!view.onlyRelated
  $('#library').innerHTML=html(hits.slice(0,limit),card)
  $('#uniqueEmpty').hidden=!!hits.length
  $('#more').hidden=hits.length<=limit
  shelf()
 }
 function mount(root){
  host=root
  prepare()
  const {skill,profile}=state()
  const counts=new Map([['all',rows.length]])
  for(const row of rows)counts.set(row.family,(counts.get(row.family)||0)+1)
  const filters=`<div class="uq-search">
    <div>${icon('search',18)}<input id="query" type="search" aria-label="고유 아이템 검색" placeholder="이름, 기본 유형, 옵션 검색" value="${e(view.query)}"></div>
    <select id="filter" aria-label="장비 종류">${options({'':'모든 종류',...Object.fromEntries(groups().map(g=>[g,g]))},view.group)}</select>
    <select id="uniqueSort" aria-label="정렬 방식">${options({default:'기본순',level:'요구 레벨순',name:'이름순'},view.sort)}</select>
   </div>
   <div class="uq-tools">
    <button data-unique-toggle="onlyRelated">${icon('gem',16)} 주력 스킬 관련 <em></em></button>
    <button data-unique-toggle="onlyBuild">${icon('spark',16)} 빌드 후보 <em></em></button>
    <button data-unique-toggle="onlyLevel" title="레벨만 확인합니다. 능력치와 장비 종류는 별도로 확인하세요.">${icon('check',16)} 레벨 충족</button>
    <button data-unique-toggle="onlySaved">${icon('star',15)} 즐겨찾기 <em></em></button>
    <button id="uniqueReset">초기화</button>
    <span id="count" role="status"></span>
   </div>`
  root.innerHTML=`<div class="uq-grid"><div class="uq-side">
   <div class="uq-categories">${html(Object.entries(families).filter(([k])=>counts.has(k)),([k,label])=>
    `<button data-unique-family="${k}" aria-pressed="${(view.family||'all')===k}">${uniqueIcon(k,22)}<span>${label}</span><em>${counts.get(k)}</em></button>`)}</div>
   <div class="uq-build"><small>현재 빌드</small><strong data-entry="${e(skill.id)}">${e(skill.name)}</strong><span>Lv. ${profile.level} · ${e(profile.build.weapon)}</span></div>
   </div>
   <div class="uq-main">${filters}
    <p class="note" id="uniqueRelation" hidden>주력 스킬과 관련된 옵션이 있는 아이템입니다. 피해 감폭 같은 불이익과 조건부 효과도 포함합니다.</p>
    <p class="note" id="uniqueExplanation" hidden>장비 추천·진단에서 부위별로 고른 최대 3개씩의 후보입니다. 요구 레벨과 능력치, 손해 보는 옵션도 확인하세요.</p>
    <div id="uniqueShelf" hidden></div>
    <div class="uq-results" id="library"></div>
    <div id="uniqueEmpty" hidden>${icon('search',26)}<h3>일치하는 고유 아이템이 없습니다.</h3><p>검색어나 분류를 바꾸거나 필터를 초기화하세요.</p><button class="muted" id="uniqueShowAll">전체 아이템 보기</button></div>
    <button class="full" id="more">더 보기 ${icon('down',16)}</button>
    <p class="note uq-foot">레벨만 확인합니다. 능력치와 장비 종류는 별도로 확인하세요.</p>
   </div></div>`
  $('#query').oninput=ev=>{view.query=ev.target.value;limit=pageSize;update()}
  $('#filter').onchange=ev=>{view.group=ev.target.value;limit=pageSize;update()}
  $('#uniqueSort').onchange=ev=>{view.sort=ev.target.value;limit=pageSize;update()}
  root.onclick=ev=>{
   const b=ev.target.closest('button')
   if(!b)return
   const d=b.dataset
   if(d.uniqueFamily){
    view.family=d.uniqueFamily==='all'?'':d.uniqueFamily
    view.group='';limit=pageSize;mount(root)
    $(`[data-unique-family="${d.uniqueFamily}"]`).focus({preventScroll:true})
   }else if(d.uniqueToggle){
    view[d.uniqueToggle]=!view[d.uniqueToggle];limit=pageSize;update()
   }else if(d.uniqueCompare||d.uniqueRemove)select(d.uniqueCompare||d.uniqueRemove)
   else if(b.id==='uniqueCompare')compare()
   else if(b.id==='uniqueClear'){selected=[];update()}
   else if(b.id==='uniqueReset'||b.id==='uniqueShowAll'){
    view=initial();limit=pageSize;mount(root);$('#query').focus({preventScroll:true})
   }else if(b.id==='more'){
    const start=limit;limit+=pageSize;update()
    $('#library').children[start]?.querySelector('[data-detail]')?.focus({preventScroll:true})
   }
  }
  update()
 }
 return {mount,show,browse,favorite,inspect}
}
