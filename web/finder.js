import {language,localize} from './locale.js'
import {roles} from './guide.js'
import {ascTitle,branches} from './ascendancy.js'
import {nodeName,nodeStats} from './tree.js'
import {uniqueIcon} from './unique-icons.js'
import {makeUniqueIndex,searchUniques} from './unique-index.js'
import {tagCategories,tagLabels} from './finder-tags.js'
import {messages as englishTags} from './locales/en/finder-tags.js'
import {finderRows,getLock,hasFilters} from './finder-plan.js'
import {previewBuild} from './finder-preview.js'
import {gemLevelAt} from './gem-planner.js'

const modes={
 unique:['고유 아이템으로 빌드 찾기','보유한 장비에 맞는 스킬 찾기','shield','고유 아이템'],
 skill:['스킬 젬으로 빌드 찾기','주력 젬부터 보조 젬과 장비까지','gem','스킬 젬'],
 tags:['태그로 빌드 찾기','직업과 원하는 효과 조합하기','tree','태그']
}
const perPage=24
const kinds={direct:'직접 유발',conditional:'조건부 유발',benefit:'기존 효과 활용',gear:'장비 연계',support:'보조 젬 연계'}
const normalizeTag=text=>text.toLowerCase().replace(/[\s_-]/g,'').replace(/armour/g,'armor')

// Show the same evidence before and after applying a build. Keep each text
// node separate so the active language pack can translate it independently.
function reasons(details,notes,e){
 if(!details?.length)return (notes||[]).map(note=>`<p class="fd-reason">${e(note)}</p>`).join('')
 return details.map(({key,kind,note})=>{
  const label=note&&Object.hasOwn(kinds,kind)?kind:'gem'
  return `<p class="fd-reason fd-effect" data-kind="${label}">
   <b>${e(tagLabels[key])}</b><span>${kinds[label]||'젬 분류'}</span>${note?`<span>${e(note)}</span>`:''}</p>`
 }).join('')
}
const cautions=(finder,e)=>(finder?.warnings||[]).map(note=>`<p class="fd-caution">${e(note)}</p>`).join('')
export function finderConditions(finder,e){
 const html=reasons(finder?.details,finder?.conditions,e)+cautions(finder,e)
 return html?`<div class="fd-conditions"><h3>선택한 태그의 조건</h3>${html}</div>`:''
}

export function makeFinder({e,html,icon,options,modal,box,dbLink,match,state,apply}){
 const name=x=>`<span data-entry="${e(x.id)}">${e(x.name)}</span>`
 const tags=keys=>html(keys,k=>`<span class="fd-tag">${e(tagLabels[k])}</span>`)
 function menu(){
  const {profile,data}=state(),lock=getLock(data,profile.lockedUnique)
  return `<div class="fd-menu">${html(Object.entries(modes),([mode,[title,desc,symbol]])=>`
   <button data-find-build="${mode}"><i>${icon(symbol,26)}</i><span><strong>${title}</strong><small>${desc}</small></span>${icon('right',18)}</button>`)}
  </div>${hasFilters(profile)?`<div class="fd-active">
   ${lock?`<b>${icon('shield',17)}${name(lock)}</b><button data-unlock-unique>고정 해제</button>`:''}
   ${profile.finderTags.length?`${tags(profile.finderTags)}<button data-clear-tags>태그 지우기</button>`:''}
   <button data-find-build="${profile.finderTags.length?'tags':'unique'}" class="fd-change">조건 수정 ${icon('right',14)}</button>
  </div>`:''}`
 }

 function recommendations(p){
  const part=(title,body)=>`<section><h3>${title}</h3>${body||'<small>현재 조건에 맞는 후보가 없습니다.</small>'}</section>`
  const modifiers=(rows,render)=>html(rows.slice(0,3),render)+(rows.length>3?`<details><summary>후보 더 보기</summary>${html(rows.slice(3),render)}</details>`:'')
  return `<div class="fd-recs">
   ${part('추천 보조 젬',p.supports.length?`<div class="fd-supports">${html(p.supports,name)}</div>`:'')}
   ${part('패시브 후보',html(p.passives,r=>`<details class="fd-stat"><summary>${r.asc?'<em>전직</em>':''}<span>${e(nodeName(r.node))}</span>${tags(r.matched)}</summary>
    ${html(nodeStats(r.node),line=>`<small>${e(line)}</small>`)}</details>`))}
   ${part('부위별 추천 옵션',modifiers(p.affixes,r=>`<p class="fd-stat"><em>${e(r.group)}</em><span>${e(r.text)}</span>${tags(r.matched)}</p>`))}
   ${part('함께 쓸 고유 아이템',modifiers(p.uniques,r=>`<div class="fd-stat"><em>${e(r.group)}</em>${name(r.item)}${tags(r.matched)} ${dbLink(r.item)}<small>${e(r.line)}</small></div>`))}
  </div>`
 }

 // The dialog edits only a draft. Neither previewing a different character
 // nor changing the pinned slot mutates either saved scenario.
 function open(initial,id){
  const {data,profile,skill}=state(),b=profile.build,level=profile.level
  const saved=new Set(profile.savedUniques)
  let mode=initial,lockedUnique=mode==='unique'&&id?id:profile.lockedUnique
  let role=hasFilters(profile)?profile.role:'',branch=b.branch,filters=[...profile.finderTags]
  let selected=mode==='skill'&&id?id:mode==='unique'&&id&&id!==profile.lockedUnique?'':skill.id
  let query='',group='',favorites=false,limit=perPage,expanded=mode==='tags'
  let tagQuery='',category=(tagCategories.find(c=>c.keys.includes(filters[0]))||tagCategories[0]).id
  const searchable=new Map(Object.entries(tagLabels).map(([key,label])=>
   [key,[label,localize(label),englishTags[label]||'',key].map(normalizeTag)]))
  let index,choice,rows=[],hits=[]
  const $=sel=>modal.querySelector(sel)
  const groupChoices=groups=>Object.fromEntries([...new Set(groups)].sort((a,b)=>localize(a).localeCompare(localize(b),language())).map(g=>[g,g]))
  const noResults='<p class="fd-empty">조건을 모두 만족하는 결과가 없습니다. 검색어나 태그를 줄여 보세요.</p>'
  const root=document.createElement('div')
  root.className='fd-shell'
  box('빌드 찾기','',true)
  modal.classList.add('fd-dialog')
  $('.box-body').append(root)
  function tagPicker(){
   return `<details class="fd-filters" ${expanded?'open':''}>
    <summary><b>태그 조합</b> <span class="fd-selected-count">${filters.length||'모든 효과'}</span>
     <span class="fd-folded">${tags(filters.slice(0,3))}${filters.length>3?' +'+(filters.length-3):''}</span></summary>
    <div class="fd-tag-tools">
     <div class="fd-lookup">${icon('search',17)}
      <input type="search" id="finderTagSearch" placeholder="태그 검색" aria-label="태그 검색" aria-controls="fdTagOptions" autocomplete="off" value="${e(tagQuery)}">
      <button data-faction="clear-query" aria-label="태그 검색어 지우기">${icon('close',16)}</button>
     </div>
     <div class="fd-picked">${html(filters,key=>`<button data-fremove="${key}" title="선택 해제"><span>${e(tagLabels[key])}</span>${icon('close',13)}</button>`)}</div>
     <div class="fd-hint"><button data-faction="example">워리어 + 출혈 예시</button><button data-faction="clear" ${filters.length?'':'disabled'}>태그 지우기</button></div>
    </div>
    <div class="fd-categories" role="group" aria-label="태그 분류">
     ${html(tagCategories,c=>{
      const count=c.keys.filter(k=>filters.includes(k)).length
      return `<button data-fcategory="${c.id}" aria-controls="fdTagOptions"><span>${e(c.label)}</span>${count?`<b>${count}</b>`:''}${icon('down',13)}</button>`
     })}
    </div>
    <div id="fdTagOptions" class="fd-tags">
     ${html(tagCategories,c=>html(c.keys,key=>`<button data-ftag="${key}" data-category="${c.id}" aria-pressed="${filters.includes(key)}">${e(tagLabels[key])}</button>`))}
     <small role="status" id="fdNoTag" hidden>일치하는 태그가 없습니다.</small>
    </div>
    <small class="fd-help">모든 태그에 맞는 젬 중 선택한 직업에 어울리는 젬을 먼저 보여줍니다.</small>
   </details>`
  }
  // Update the existing controls in place, preserving IME composition and
  // the last category while searching across all groups.
  function filterTags(){
   const q=normalizeTag(tagQuery)
   $('[data-faction=clear-query]').hidden=!tagQuery
   for(const button of root.querySelectorAll('[data-fcategory]'))
    button.setAttribute('aria-expanded',String(!q&&category===button.dataset.fcategory))
   let count=0
   for(const button of root.querySelectorAll('[data-ftag]')){
    const visible=q?searchable.get(button.dataset.ftag).some(s=>s.includes(q)):button.dataset.category===category
    button.hidden=!visible
    if(visible)count++
   }
   $('#fdTagOptions').hidden=!q&&!category
   $('#fdNoTag').hidden=!q||count>0
  }
  function clearTagQuery(){
   const input=$('#finderTagSearch')
   tagQuery=input.value=''
   filterTags()
   input.focus()
  }
  function draw(){
   const unique=mode==='unique'
   const tagScroll=$('#fdTagOptions')?.scrollTop||0
   if(unique&&!index)index=makeUniqueIndex(data,localize)
   const groups=groupChoices(unique?index.map(r=>r.item.group):data.skills.flatMap(s=>s.groups))
   const lock=getLock(data,lockedUnique)
   root.innerHTML=`<div class="fd-tools">
    <div class="fd-modes">${html(Object.entries(modes),([key,[,,symbol,title]])=>`<button data-fmode="${key}" aria-pressed="${key===mode}">${icon(symbol,16)}${title}</button>`)}</div>
    <select id="finderRole" aria-label="직업">${options({'':'직업 자동 추천',...roles},role)}</select>
    <div id="fdBranch"></div>
    <small>Lv. ${level}</small>
   </div>
   ${lock?`<div class="fd-lock">${icon('shield',17)}<b>고정할 아이템</b>${name(lock)}<button data-faction="unpin">고정 해제 ${icon('close',14)}</button></div>`:''}
   ${tagPicker()}
   <div class="fd-body">
    <div class="fd-left">
     <div class="fd-search">
      <input type="search" id="finderSearch" value="${e(query)}" placeholder="${unique?'이름 또는 옵션 검색':'스킬 젬 이름 검색'}" aria-label="빌드 후보 검색">
      <select id="finderGroup" aria-label="${unique?'장비 유형':'젬 계열'}">${options({'':unique?'전체 장비':'전체 계열',...groups},group)}</select>
     </div>
     <div class="fd-count"><strong>${unique?'고유 아이템':'추천 스킬 젬'}</strong><span id="fdHits" aria-live="polite"></span>
      ${unique?`<button data-faction="favorites" aria-pressed="${favorites}">${icon('star',14)}즐겨찾기</button>`:''}</div>
     <div id="fdList"></div>
    </div>
    <div id="fdPreview" tabindex="0" aria-label="빌드 미리보기"></div>
   </div>
   <div class="fd-foot"><small id="fdNote"></small><button class="primary" id="finderApply" disabled>빌드 적용 ${icon('arrow',17)}</button></div>`
   rows=finderRows(data,{tags:filters,role,level,lockedUnique})
   $('.fd-filters').ontoggle=ev=>{if(ev.target.isConnected)expanded=ev.target.open}
   $('#finderTagSearch').oninput=ev=>{tagQuery=ev.target.value;filterTags();$('#fdTagOptions').scrollTop=0}
   $('#finderTagSearch').onkeydown=ev=>{
    if(ev.key!=='Escape'||ev.isComposing||!tagQuery)return
    ev.preventDefault()
    clearTagQuery()
   }
   filterTags()
   $('#fdTagOptions').scrollTop=tagScroll
   $('#finderSearch').oninput=ev=>{query=ev.target.value;limit=perPage;results()}
   $('#finderGroup').onchange=ev=>{group=ev.target.value;limit=perPage;results()}
   $('#finderRole').onchange=ev=>{role=ev.target.value;branch='';if(mode==='tags')selected='';draw()}
   results()
  }
  function results(){
   const unique=mode==='unique'
   hits=unique?searchUniques(index,{query,group,onlySaved:favorites,saved,locale:language()}):
    rows.filter(({skill,weapon})=>(!group||(lockedUnique?weapon===group:skill.groups.includes(group)))&&match(query,skill.name,skill.en,skill.id))
   $('#fdHits').textContent=hits.length
   const found=unique?rows:hits
   const row=found.find(r=>r.skill.id===selected)||found[0]
   if(row)selected=row.skill.id
   const list=$('#fdList')
   list.innerHTML=html(hits.slice(0,limit),r=>unique?
    `<button data-fitem="${e(r.item.id)}" aria-pressed="${lockedUnique===r.item.id}">${uniqueIcon(r.item.group,29)}
      <span>${name(r.item)}<small>${e(r.item.group)}</small></span>${r.level?`<small>Lv. ${r.level}</small>`:''}</button>`:
    `<button data-fskill="${e(r.skill.id)}" aria-pressed="${selected===r.skill.id}">${icon('gem',19)}
      <span>${name(r.skill)}<small>${e(group||r.weapon)}</small></span>${r.conditional?'<em>조건부</em>':icon('right',15)}</button>`)||noResults
   if(hits.length>limit)list.insertAdjacentHTML('beforeend','<button data-faction="more">후보 더 보기</button>')
   list.scrollTop=0
   preview(row)
  }
  function preview(row){
   const item=getLock(data,lockedUnique)
   const actualRole=role||row?.role
   const choices=branches(data,actualRole)
   if(!choices.some(([key])=>key===branch))branch=''
   $('#fdBranch').innerHTML=`<select id="finderBranch" aria-label="전직" ${actualRole?'':'disabled'}>${options({'':'전직 미선택',...Object.fromEntries(choices.map(([key,a])=>[key,ascTitle(a)]))},branch)}</select>`
   $('#finderBranch').onchange=ev=>{branch=ev.target.value;preview(row)}
   const unique=mode==='unique'
   const ready=row&&(!unique||item)
   const host=$('#fdPreview')
   choice=ready?{skill:row.skill,weapon:!unique&&group?group:row.weapon,role:actualRole,branch,tags:[...filters],lockedUnique,level}:null
   $('#finderApply').disabled=!choice
   $('#fdNote').innerHTML=choice?`<span>보조 젬은 자동 추천으로 설정됩니다.</span>
    ${choice.role!==profile.role||choice.skill.id!==skill.id?'<span>직업이나 주력 젬을 바꾸면 다른 전투 설정이 초기화됩니다.</span>':''}
    ${item?'<span>고정한 부위는 추천에서 제외됩니다. DPS 계산에는 실제 장비 수치를 입력하세요.</span>':''}`:''
   host.scrollTop=0
   const itemHeader=item?`<div class="fd-item"><div>${uniqueIcon(item.group,30)}${name(item)} ${dbLink(item)}</div>
    ${item.req?`<small>${e(item.req)}</small>`:''}
    ${Number(item.req?.match(/레벨 (\d+)/)?.[1])>level?'<p class="fd-caution">현재 레벨보다 요구 레벨이 높습니다. 성장 후 사용할 후보입니다.</p>':''}
    ${item.partial||item.stats.some(t=>t.includes('(Hidden)'))?'<p class="fd-caution">일부 옵션만 확인할 수 있습니다.</p>':''}
    <details><summary>아이템 옵션 보기</summary>${html(item.stats.filter(t=>!t.includes('(Hidden)')),t=>`<small>${e(t)}</small>`)}</details></div>`:''
   if(!choice){
    host.innerHTML=itemHeader+(unique&&!item?`<div class="fd-intro">${uniqueIcon('weapon',60)}<h3>고정할 고유 아이템을 선택하세요.</h3>
     <p>아이템 옵션과 함께 활용할 스킬 젬, 패시브, 다른 부위의 장비를 추천합니다.</p></div>`:item?
     '<p class="fd-empty">이 아이템과 조건에 맞는 스킬이 없거나 고정을 지원하지 않는 부위입니다. 태그를 줄이거나 다른 아이템을 선택하세요.</p>':noResults)
    return
   }
   const p=previewBuild(data,{...choice,focus:b.focus,gemLevel:row.skill.id===skill.id?b.gemLevel:row.skill.tier,
    slots:b.slots,spirit:b.spirit,reserved:b.reserved,extraReservation:b.extraReservation,minionCount:b.minionCount})
   const lines=(row.lines||[]).filter(l=>l.downside||!row.details?.some(d=>d.kind==='gear'&&d.note===l.line))
   host.innerHTML=`${itemHeader}
    ${unique?`<div class="fd-linked"><label for="fdLinked">추천 스킬 젬 <b>${rows.length}</b></label>
    <select id="fdLinked">${options(Object.fromEntries(rows.map(r=>[r.skill.id,r.skill.name])),row.skill.id)}</select></div>`:''}
    <div class="fd-title"><h2>${name(row.skill)}</h2> <b>${roles[actualRole]}</b> <em>${e(choice.weapon)}</em>${row.conditional?'<em>조건부</em>':''}${dbLink(row.skill)}</div>
    ${gemLevelAt[row.skill.tier]>level?`<p class="fd-caution"><span>젬 요구 레벨</span> · Lv. ${gemLevelAt[row.skill.tier]}</p>`:''}
    <p class="fd-desc">${e(row.skill.desc)}</p>
    ${row.generic?'<p class="fd-caution">장착 가능한 조합입니다. 스킬을 강화하는 고유 효과는 확인되지 않았습니다.</p>':''}
    ${reasons(row.details,row.evidence,e)}
    ${cautions(p,e)}
    ${html(lines,l=>`<p class="${l.downside?'fd-caution':'fd-reason'}"><b>${l.downside?'불리한 옵션':l.kind==='conditional'?'조건부':'직접 관련'}</b> <span>${e(l.line)}</span></p>`)}
    ${recommendations(p)}`
   if(unique)$('#fdLinked').onchange=ev=>{selected=ev.target.value;preview(rows.find(r=>r.skill.id===selected))}
  }
  root.onclick=ev=>{
   const target=ev.target.closest('button')
   if(!target)return
   const {fmode,fskill,fitem,ftag,faction,fcategory,fremove}=target.dataset
   if(target.id==='finderApply'){if(choice)apply(choice);return}
   const scroll=$('#fdList').scrollTop
   expanded=$('.fd-filters').open
   if(fmode){mode=fmode;group=query='';limit=perPage;expanded=mode==='tags';draw();return}
   if(faction==='clear-query'){
    clearTagQuery()
   }else if(fcategory){
    category=category===fcategory&&!normalizeTag(tagQuery)?'':fcategory
    tagQuery=$('#finderTagSearch').value=''
    filterTags()
    $('#fdTagOptions').scrollTop=0
   }else if(fskill||fitem){
    if(fitem){lockedUnique=fitem;selected=''}
    else selected=fskill
    draw();$('#fdList').scrollTop=scroll
   }else if(ftag||fremove){
    const key=ftag||fremove
    filters=filters.includes(key)?filters.filter(k=>k!==key):[...filters,key]
    limit=perPage
    draw()
    const button=$(`[data-ftag="${key}"]`)
    const next=button.hidden?$('#finderTagSearch'):button
    next.focus({preventScroll:true})
   }else if(faction==='more'){
    limit+=perPage;results();$('#fdList').scrollTop=scroll
   }else if(faction==='favorites'){
    favorites=!favorites;limit=perPage;draw()
   }else if(faction==='unpin'){
    lockedUnique='';draw()
   }else if(faction==='clear'){
    filters=[];draw()
   }else if(faction==='example'){
    role='Warrior';filters=['bleed'];branch=selected=group=query=tagQuery='';mode='tags';limit=perPage
    category=tagCategories.find(c=>c.keys.includes('bleed')).id
    draw()
   }
  }
  draw()
 }
 return {open,menu}
}
