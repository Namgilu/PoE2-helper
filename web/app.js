import {language,localize,localizeExamples,setCatalog,useLanguage,localDate} from './locale.js'
import {setupLanguages} from './i18n.js'
import {makeQuickGear} from './quick-gear.js'
import {makeBuildGuide,buildSettings,clearGemChoices} from './build-guide.js'
import {makeGemAI,factsPanel} from './gem-ai.js'
import {volleyExample} from './volley.js'
import {mountGems} from './gems.js'
import {makeUniqueBook} from './unique-book.js'
import {makeFinder} from './finder.js'
import {auditFinderTags} from './tag-audit.js'
import {weaponsFor,reconcileFinder,validChoice} from './finder-plan.js'
import {mountItemEfficiency} from './efficiency-item.js'
import {makePlanner} from './planner-ui.js'
import {roles,steps,hasGuide,category,equipment,graphFor,targets,parseItem,physicalDPS,stats} from './guide.js'
import {makeTree} from './tree-ui.js'
import {nodeName,nodeStats} from './tree.js'

const $=s=>document.querySelector(s)
const e=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const html=(xs,fn)=>xs.map(fn).join('')
const norm=s=>String(s).toLowerCase().replace(/[\s_']/g,'')
const match=(q,...parts)=>!q||norm(parts.join(' ')).includes(norm(q))||parts.some(p=>norm(localize(p)).includes(norm(q)))
const shapes={
 chart:'M3 4v16h18M7 16v-5m5 5V5m5 11V8',
 compass:'M12 2a10 10 0 1 0 .01 0M16 8l-2.5 5.5L8 16l2.5-5.5Z',
 tree:'M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M4 6a2 2 0 1 0 0-.01M16 4a2 2 0 1 0 0-.01M18 19a2 2 0 1 0 0-.01M2 19a2 2 0 1 0 0-.01M7.5 7.5l3 3m3 3 5 4m-5-7 3-5m-6 8-5 4',
 book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
 compare:'M4 7h16l-4-4m4 14H4l4 4M4 7l4 4m12 6-4-4',
 ai:'M10 3q1 9 9 10-8 1-9 9-1-8-9-9 8-1 9-10ZM19 1v6m-3-3h6m-2 13v4m-2-2h4',
 info:'M12 2a10 10 0 1 0 .01 0M12 11v6m0-10v.3',
 bolt:'M14 2 4 14h7l-1 8 10-12h-7Z',
 right:'M9 5l7 7-7 7',arrow:'M3 12h17m-6-6 6 6-6 6',
 gem:'M2 9l5-6h10l5 6-10 12ZM2 9h20M8 9l4 12 4-12-4-6Z',
 sword:'M4 4l5 1 10 10-4 4L5 9Zm9 16 7-7m-3 4 4 4M3 21l6-6m6-6 4-4 2-1-1 4-3 3M4 13l7 7',
 shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6Zm-4 10 3 3 5-6',
 search:'M10 3a7 7 0 1 0 .01 0m5 12 6 6',
 close:'M5 5l14 14M19 5 5 19',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 star:'M12 2l3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1Z',
 link:'M14 3h7v7m0-7L10 14m0-9H4v15h15v-6',
 check:'M4 12l5 5L20 6',target:'M12 3a9 9 0 1 0 .01 0M12 8a4 4 0 1 0 .01 0M12 1v4m0 14v4M1 12h4m14 0h4',
 list:'M4 6l1 1 3-3m-4 9 1 1 3-3m-4 9 1 1 3-3M12 6h9m-9 7h9m-9 7h9',
 spark:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3ZM12 8v8m-4-4h8',
 down:'M5 9l7 7 7-7'
}
function icon(key,size=19){return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="${shapes[key]}"/></svg>`}
const link=(url,title='원문 보기')=>`<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(title)} ${icon('link',14)}</a>`
const dbLink=(item,label)=>link('https://poe2db.tw/kr/'+(item.slug||item.id),label)
const options=(map,current)=>html(Object.entries(map),([k,v])=>`<option value="${e(k)}" ${k===current?'selected':''}>${e(v)}</option>`)
const tags=xs=>`<div class="tags">${html(xs,t=>`<span>${e(t)}</span>`)}</div>`
const pages={home:['compass','빌드 가이드'],planner:['list','성장 플래너'],tree:['tree','패시브 트리'],compare:['compare','장비 비교'],library:['book','게임 도감']}
const token=$('meta[name=session]').content
const modal=$('#dialog')
let page='home',data,profile,skill,graph,target,releaseMap,timer,aiAbort,saveQueue=Promise.resolve()
let concern='damage'
let clipboard=['',''],lib='skill',q='',filter='',modelChoice='openai',sessionKeys={},models={openai:'gpt-6.3-astra',gemini:'gemini-helium',claude:'',ollama:'gemma4'}
let skills,supports,spirits,items,buildGuide,planner,treeUI,gemAI,catalogID,tagAudit,status={},checking=false
let demo=null,quickGear
const finder=makeFinder({e,html,icon,options,modal,box,dbLink,match,state:()=>({data,profile,skill}),apply:applyFinder})
const uniqueBook=makeUniqueBook({e,html,box,icon,modal,options,dbLink,toast,save,detail,state:()=>({data,profile,skill}),getEfficiencyModel:()=>buildGuide.getEfficiencyModel()})
function openEfficiency(option){
 modal.close()
 if(page!=='home'||demo)go('home')
 buildGuide.openEfficiency(option)
}
function toast(text){$('#toast').textContent=text;$('#toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('show'),2700)}
async function api(path,body,signal){
 const response=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'X-Local-Session':token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal})
 if(!response.ok)throw Error(await response.text())
 return response
}
function save(){
 const copy=structuredClone(profile)
 saveQueue=saveQueue.then(()=>api('profile',copy)).catch(()=>toast('이 기기에 설정을 저장할 수 없어요.'))
}
async function install(catalog,settings){
 data=await catalog.json()
 tagAudit=auditFinderTags(data)
 setCatalog(data)
 if(profile)await useLanguage(profile.language)
 demo=null
 catalogID=catalog.headers.get('X-Catalog')
 const index=xs=>Object.fromEntries(xs.map(x=>[x.id,x]))
 skills=index(data.skills);spirits=index(data.spirits||[]);supports=index(data.supports);items=index(data.items)
 profile={language:settings.language||"ko",analysis:settings.analysis||null,level:settings.level||1,act:settings.act||1,rewards:settings.rewards||[],skill:Object.hasOwn(skills,settings.skill)?settings.skill:'Lightning_Arrow',role:roles[settings.role]?settings.role:'Ranger',saved:settings.saved||[],done:settings.done||[]}
 profile.savedUniques=settings.savedUniques||[]
 skill=skills[profile.skill]
 profile.build=buildSettings(data,profile,skill,settings.build)
 profile.otherBuild=settings.otherBuild?buildSettings(data,profile,skill,settings.otherBuild):null
 profile.lockedUnique=settings.lockedUnique||''
 profile.finderTags=settings.finderTags||[]
 if(reconcileFinder(data,profile,skill)){
  toast('현재 자료에 맞게 빌드 조건을 조정했습니다.')
  save()
 }
 buildGuide?.reset()
 graph=graphFor(data,profile.role)
 target=null
}
async function init(){
 const [catalog,settings]=await Promise.all([fetch('/data/catalog.json'),api('profile').then(r=>r.json())])
 await install(catalog,settings)
 await setupLanguages(profile.language,code=>{
  profile.language=code
  save()
  if(page==='library'&&lib==='unique')library()
  gemAI.mount()
 },()=>toast('언어 파일을 불러오지 못했습니다.'))
 profile.language=language()
 if(profile.analysis){
  modelChoice=profile.analysis.provider
  models[modelChoice]=profile.analysis.model
 }
 gemAI=makeGemAI({$,e,html,icon,api,box,options,modal,save,go,render,toast,dbLink,
  state:()=>({profile,skill,graph,data,catalogID,page,sessionKeys,modelChoice,models,demo}),
  setProvider:(provider,model)=>{modelChoice=provider;models[provider]=model},
  focus:(branch,id)=>{treeUI.focus(branch,id);go('tree')}})
 planner=makePlanner({$,e,html,heading,top,icon,link,options,roleSelect,go,save,state:()=>({skill,graph,profile,data,supports,clipboard})})
 buildGuide=makeBuildGuide({$,e,html,icon,heading,roleSelect,options,dbLink,save,render,toast,unlockUnique,
  getRoute:()=>treeUI.route(),switchTree:()=>treeUI.switchTree(),resetTree:()=>treeUI.reset(),state:()=>({profile,skill,data,graph,skills,clipboard}),
  focusNode:(branch,id)=>{treeUI.focus(branch,id);go('tree');$('.tree-grid')?.scrollIntoView({block:'nearest'})},
  allocate:settings=>{treeUI.prepare(settings);go('tree');$('#buildForm').requestSubmit()}})
 treeUI=createTree()
 quickGear=makeQuickGear({api,box,e,icon,toast,compareWeapons:buildGuide.compareWeapons,getEfficiencyModel:buildGuide.getEfficiencyModel,openEfficiency,state:()=>({data,skill,profile,clipboard,demo})})
 $('nav').innerHTML=html(Object.entries(pages),([id,[i,title]])=>`<button data-page="${id}">${icon(i)}${title}</button>`)
 $('.tools').innerHTML=`<button data-do="quickGear" id="quickLaunch" title="장비 빠른 감정" aria-label="장비 빠른 감정">${icon('bolt',18)}<span>빠른 감정</span></button>
 <button data-do="sources" title="데이터 출처와 안전 안내" aria-label="데이터 출처와 안전 안내">${icon('info',20)}</button>
 <button class="ask" data-do="ai">${icon('ai',18)} AI에게 질문</button>`
 render()
 syncStatus();setInterval(()=>{if(status.phase==='busy'||(!modal.open&&status.digest!==catalogID))syncStatus()},2500)
 setInterval(syncStatus,25000)
 api('alive',{}).catch(()=>{})
 setInterval(()=>api('alive',{}).catch(()=>toast('앱과 연결이 끊겼어요. 실행 파일을 다시 열어 주세요.')),30000)
}
function createTree(lesson){
 const common={$,e,html,icon,offlineGoals:buildGuide.goals,rememberBuild:buildGuide.remember,goals:gemAI.goals,options,top,heading,roleSelect,dbLink,link,match,render,ai,toast,release:f=>{releaseMap=f}}
 if(lesson)return makeTree({...common,state:()=>lesson,setTarget:id=>{lesson.target=id},save:()=>{}})
 return makeTree({...common,save,
  state:()=>({data,skill,profile,graph,target,concern}),setTarget:id=>{target=id},
  preset:()=>{if(!canSwitch('Toxic_Domain'))return false;profile.level=90;profile.skill='Toxic_Domain';profile.role='Ranger';skill=skills.Toxic_Domain;resetBuild();graph=graphFor(data,'Ranger');target=null;treeUI.reset();planner.resetSkill();save();gemAI.select();return true}})
}
function canSwitch(id){
 if(weaponsFor(data,profile,skills[id]).length)return true
 box('고정 아이템과 맞지 않는 스킬입니다.',`<p>빌드 가이드에서 아이템 고정을 해제하거나 다른 스킬을 선택하세요.</p>
  <button class="primary full" data-find-build="skill">스킬 젬으로 빌드 찾기</button>`)
 return false
}
function unlockUnique(){
 profile.lockedUnique=''
 reconcileFinder(data,profile,skill)
 treeUI.reset();save();render()
}
function applyFinder(choice){
 if(!validChoice(data,choice)||choice.level!==profile.level){
  toast('자료가 변경되었습니다. 빌드 조건을 다시 선택하세요.');return
 }
 const old=profile.build,changed=choice.skill.id!==skill.id
 if(changed||choice.role!==profile.role)profile.otherBuild=null
 skill=skills[choice.skill.id]
 Object.assign(profile,{skill:skill.id,role:choice.role,lockedUnique:choice.lockedUnique,finderTags:choice.tags})
 profile.build=buildSettings(data,profile,skill,{...old,branch:choice.branch,weapon:choice.weapon,
  gemLevel:changed?skill.tier:old.gemLevel,ascPoints:old.branch===choice.branch?old.ascPoints:0})
 if(changed)clearGemChoices(profile.build)
 profile.build.supportIds=undefined
 reconcileFinder(data,profile,skill)
 buildGuide.reset();treeUI.reset();planner.resetSkill()
 graph=graphFor(data,profile.role);target=null
 save();gemAI.select();go('home')
 toast('선택한 빌드를 적용했습니다.')
}
function resetBuild(){
 profile.build=buildSettings(data,profile,skill,{...profile.build,weapon:skill.groups[0],gemLevel:skill.tier})
 profile.otherBuild=null
 clearGemChoices(profile.build)
 const previousTags=profile.finderTags.length
 reconcileFinder(data,profile,skill)
 if(previousTags&&!profile.finderTags.length)toast('새 스킬과 맞지 않아 태그 선택을 해제했습니다.')
 buildGuide.reset()
}
function startVolley(){
 const lesson=volleyExample(data)
 if(!lesson){toast('현재 젬 또는 패시브 자료와 예시가 달라 적용을 보류했습니다.');return}
 lesson.from=page
 lesson.tree=createTree(lesson)
 demo=lesson
 modal.close()
 page='tree';render();window.scrollTo(0,0)
}
function render(){
 releaseMap?.();releaseMap=null
 $('.tools [data-do=ai]').hidden=!!demo
 document.querySelectorAll('nav button').forEach(el=>el.setAttribute('aria-current',el.dataset.page===page?'page':'false'))
 ;({home,tree,compare,library,planner:planner.render})[page]()
 gemAI.mount()
 updateBadge()
}
function go(to){demo=null;modal.close();page=to;render();window.scrollTo(0,0)}
function box(title,inside,wide=false){
 modal.className=wide?'wide':''
 modal.innerHTML=`<div class="box-head"><h2 id="dialogTitle">${e(title)}</h2><button data-do="close" aria-label="닫기">${icon('close',22)}</button></div><div class="box-body">${inside}</div>`
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
modal.addEventListener('close',()=>{aiAbort?.abort();modal.replaceChildren()})
modal.addEventListener('click',ev=>{if(ev.target===modal){const r=modal.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)modal.close()}})
const roleSelect=()=>`<select aria-label="직업" id="role">${options(roles,profile.role)}</select>`
const heading=(i,name,extra='')=>`<div class="section-title"><h2>${icon(i,21)}${name}</h2>${extra}</div>`
const star=s=>`<button class="star ${profile.saved.includes(s.id)?'saved':''}" aria-pressed="${profile.saved.includes(s.id)}" title="즐겨찾기" aria-label="즐겨찾기" data-star="${s.id}">${icon('star',21)}</button>`
const badge=(x,i='gem')=>`<span class="badge ${x.color||'gold'}">${icon(i,21)}</span>`
function nodeRow({id,reason}){
 const n=graph.nodes[id]
 return `<button class="entry node" data-node="${id}">${badge({},reason==='방어'?'shield':reason==='마나'?'gem':'spark')}<span><b>${e(nodeName(n))}</b>${reason?`<em class="reason">${reason}</em>`:''}<small>${e(nodeStats(n).join(' · '))}</small></span><em>${graph.dist[id]}칸</em>${icon('right',15)}</button>`
}
function supportRow(id){
 const x=supports[id]
 return `<button class="entry support" data-detail="${id}">${badge(x)}<span><b>${e(x.name)}</b><em>${x.tier}등급</em><small>${e(x.desc)}</small></span>${icon('right',16)}</button>`
}
function checkIds(){return ['젬 상세에서 사용 장비와 자원 확인','추가 효과가 발생하는 조건 연습','맞는 보조 젬 한 개 연결','장비 교체 전 생명력과 저항 비교'].map((label,i)=>[skill.id+':'+i,label])}
function checklist(){
 const checks=checkIds(),num=checks.filter(([id])=>profile.done.includes(id)).length
 return heading('list','처음 시작할 때',`<span class="count">${num} / ${checks.length}</span>`)+html(checks,([id,label])=>`<label class="task"><input type="checkbox" data-done="${id}" ${profile.done.includes(id)?'checked':''}><span>${label}</span></label>`)
}
const concerns={damage:'피해가 낮아요',survival:'자주 죽어요',mana:'마나가 부족해요'}
function trouble(){
 const advice={
  damage:[equipment(skill,data.items).why,'같은 적을 상대로 장비나 보조 젬 하나씩만 바꿔 보세요. 적이 여럿일 때 강한 효과가 보스 한 명에게도 적용되는지 따로 확인하세요.'],
  survival:['캐릭터 창에서 생명력, 에너지 보호막과 원소별 저항을 먼저 확인하세요. 교체한 장비 때문에 특정 저항이 내려갔다면 장비 비교에서 잃은 수치를 찾으세요.','맞아서 쓰러지는 순간을 떠올려 보세요. 바닥 효과나 느린 강공격이 원인이라면 이동 속도와 회피할 시간부터 확보하세요.'],
  mana:['주력 스킬의 젬 상세에서 소모량을 본 다음 게임 내 수치와 비교하세요. 보조 젬을 하나씩 바꾸면 소모량이 달라질 수 있습니다.','공격이나 시전 속도가 빨라지면 같은 시간에 자원을 더 많이 씁니다. 보스전에서는 처치 시 회복 대신 마나 재생과 소모 효율을 살펴보세요.']
 }
 return heading('shield','어디서 막히셨나요?')+'<div class="segments diagnosis">'+html(Object.entries(concerns),([key,label])=>`<button data-concern="${key}" aria-pressed="${concern===key}">${label}</button>`)+'</div>'+html(advice[concern],x=>`<p>${e(x)}</p>`)+'<button class="full" data-page="tree">상황별 패시브 경로 보기 '+icon('arrow',16)+'</button>'
}
function home(){
 const picks=targets(skill,graph,concern)
 $('#main').innerHTML=`${finder.menu()}<section class="hero">
 <div class="hero-body"><div class="kicker"><span></span>주력 스킬 <i></i> ${e(skill.groups.join(' · '))} · ${skill.tier}등급</div>
 <div class="title-line"><h1>${e(skill.name)}</h1><span>${e(skill.en)}</span>${star(skill)}</div>
 ${tags(skill.tags)}
 <div class="row actions"><button class="primary" data-do="pick">${icon('search',17)}스킬 선택</button><button class="muted" data-detail="${skill.id}">젬 상세 ${icon('right',15)}</button><button class="muted volley-start" data-do="volley">${icon('gem',16)} 나선 사격 공세 예시</button></div></div>
 </section>
 <div class="shortcuts">
 <button data-plan="level">${icon('compass')} Lv. <span id="shortcutLevel">${profile.level}</span> 성장 경로</button><button data-plan="diagnosis">${icon('shield')} 내 빌드 진단</button>
 <button data-plan="acts">${icon('list')} ${profile.act}장 보상</button><button data-plan="craft">${icon('sword')} 장비 제작</button><button data-plan="sim">${icon('compare')} 시뮬레이션</button>
 <button data-do="updates" class="updateBadge"></button></div>
 <div id="buildLab"></div>
 <div id="gemAnalysis"></div>
 <div class="columns"><div class="stack">
  <section class="panel">${trouble()}</section>
  <section class="panel">${heading('tree','고민별 추천 경로')}${html(picks,nodeRow)}</section>
 </div><section class="panel" id="checklist">${checklist()}</section></div>`
 buildGuide.mount()
}
const initialGemView=()=>({text:'',group:'',mode:'all'})
let libraryView=initialGemView()
function showGems(host,selecting,view){
 mountGems(host,{list:data.skills,current:skill,profile,hasIntro:s=>hasGuide(s,skills),icon,e,match,selecting,view})
}
function pick(){
 box('주력 스킬 선택','<div class="gem-browser"></div>',true)
 modal.classList.add('gem-dialog')
 showGems(modal.querySelector('.gem-browser'),true,initialGemView())
}
const groupOptions=arr=>Object.fromEntries([...new Set(arr)].sort((a,b)=>localize(a).localeCompare(localize(b),language())).map(t=>[t,t]))
function detail(id){
 const x=skills[id]||supports[id]||spirits[id]||items[id]
 if(!x){toast("자료가 변경됐어요. 목록을 다시 확인하세요.");return}
 if(x.type&&x===items[id])return uniqueBook.show(id)
 const gem=!!x.tags
 box(x.name,`<div class="details"><div class="row">${badge(x,gem?'gem':'sword')}<div><b>${e(x.en)}</b><small>${gem?e(spirits[id]?'정신력 젬':x.groups?.join(' · ')||'보조 젬')+' · '+x.tier+'등급':e((x.type?'고유 장비 · '+x.type:'기본 장비')+' · '+x.group)}</small></div></div>
 ${gem?tags(x.tags)+`<p data-entry="${e(x.id)}">${e(x.desc)}</p>`:`<p>${e(x.req?'요구 사항 · '+x.req:'요구 사항 표기 없음')}</p><ul>${html(x.stats,t=>`<li>${e(t)}</li>`)}</ul>`}
 ${factsPanel(x,e)}
 ${x.costs?`<div class="cost"><div class="footrow"><b>기본 자원</b><select id="gemLevel" aria-label="젬 레벨">${html(Array.from({length:20},(_,i)=>i+1).filter(lv=>!spirits[id]||lv>=x.tier),lv=>`<option value="${lv}">젬 ${lv}레벨</option>`)}</select></div><p id="costs"></p><small>${x.perCurse?'장착한 저주 1개당':'주 효과 기준'} · 보조 젬과 장비 적용 전</small></div>`:''}
 ${x.partial?'<p class="note">일부 내부 표기를 생략했거나 여러 옵션 후보가 있습니다. 실제 아이템에 붙은 효과는 원문과 대조하세요.</p>':''}
 ${x.groups?`<p class="note">등급은 젬을 새기는 기준입니다. 캐릭터의 요구 레벨과 다를 수 있어요. 무기 제한과 레벨별 소모량은 아래 원문을 확인하세요.</p>`:''}
 <div class="footrow">${dbLink(x,'PoE2DB 상세')}<small>${data.meta.date} 수집</small></div>
 ${!demo&&id==='Spiral_Volley'?'<button class="muted full" data-do="volley">AI 없이 나선 사격 공세 예시 보기</button>':''}
 ${!demo&&skills[id]&&!skills[id].unreviewed?`<button class="subtle full" data-find-build="skill" data-find-id="${e(id)}">이 스킬로 빌드 찾기 ${icon('right')}</button>`:''}
 ${!demo&&skills[id]&&skill.id!==id?`<button class="primary full" data-select="${id}">이 스킬로 빌드 보기 ${icon('arrow')}</button>`:''}
 </div>`)
 $('#dialogTitle').dataset.entry=id
 if(x.costs){
  const update=()=>{$('#costs').textContent=Object.entries(x.costs).map(([label,values])=>label+' '+values[Number($('#gemLevel').value)-1]).join(' · ')}
  $('#gemLevel').onchange=update;update()
 }
}

function top(title,desc,extra=''){
 return `<div class="page-title"><div><h1>${title}</h1><p>${desc}</p></div><div class="row">${extra}</div></div>`
}
function tree(){(demo?.tree||treeUI).tree()}
const example=[
 '아이템 종류: 활\n희귀도: 희귀\n연습용 활 A\n--------\n물리 피해: 12-24\n초당 공격 횟수: 1.25\n--------\n공격 속도 8% 증가\n번개 피해 1~5 추가',
 '아이템 종류: 활\n희귀도: 희귀\n연습용 활 B\n--------\n물리 피해: 16-32\n초당 공격 횟수: 1.20\n--------\n공격 속도 5% 증가\n정확도 +25'
]
const armour=['생명력 최대치 +42\n모든 원소 저항 +8%\n냉기 저항 +12%\n이동 속도 10% 증가','생명력 최대치 +67\n화염 저항 +15%\n이동 속도 15% 증가']
function compare(){
 $('#main').innerHTML=top('장비 비교','같은 부위의 장비 두 개를 각각 직접 복사해 붙여넣으세요. 입력 내용은 이 창 안에서만 처리합니다.',`<button class="muted" data-do="quickGear">${icon('bolt',17)} 빠른 감정</button>`)+`
 <section class="panel"><div class="footrow"><b>${e(skill.name)} · ${e(equipment(skill,data.items).focus)}</b>
 <div class="row wrap-buttons"><button class="subtle" data-do="weapon">무기 예시</button><button class="subtle" data-do="armour">방어구 예시</button><button class="subtle" data-do="clear">비우기</button></div></div>
 <div class="two">${html(['현재 장비','교체 후보'],(label,i)=>`<label>${label}<textarea maxlength="12000" id="item${i}" spellcheck="false" placeholder="이곳에 ${label} 설명을 붙여넣으세요.">${e(clipboard[i])}</textarea></label>`)}</div>
 <div id="results"></div><div id="compareEfficiency"></div></section>
 <section class="panel spacing">${heading('info','장비를 볼 때 기억할 것')}<p><span>${e(equipment(skill,data.items).why)}</span> 같은 수치라도 무기에만 적용되는 옵션과 캐릭터 전체에 적용되는 옵션이 있어요. 장착 요구 능력치도 꼭 확인하세요.</p>
 <p class="note">한글·영문 고정 수치 일부만 합산합니다. 조건부 옵션, 범위, 복합 옵션은 원문을 확인하세요. 물리 DPS는 무기 표시 물리 피해의 평균에 초당 공격 횟수를 곱한 값으로, 최종 스킬 피해와 다릅니다.</p></section>`
 function update(){
  const both=clipboard.every(x=>x.trim()),read=clipboard.map(parseItem),dps=clipboard.map(physicalDPS)
  mountItemEfficiency($('#compareEfficiency'),{current:clipboard[0],candidate:clipboard[1],skill,e,icon,getEfficiencyModel:buildGuide.getEfficiencyModel,openEfficiency})
  const rows=stats.map((label,i)=>[label,read[0].values[i],read[1].values[i],i>1?'%':'']).filter(r=>r[1]!==undefined||r[2]!==undefined)
  if(dps.every(x=>x!=null))rows.unshift(['무기 물리 DPS',...dps,''])
  $('#results').innerHTML=`${planner.assessment()}<h3>교체 시 변화</h3>${!both?'<p>두 칸을 모두 채우면 자동으로 비교합니다.</p>':!rows.length?'<p>비교할 수 있는 고정 옵션이 없어요. 아래 원문을 확인해 주세요.</p>':
  `<table><thead><tr><th>읽은 옵션</th><th>현재</th><th>후보</th><th>차이</th></tr></thead><tbody>${html(rows,([label,a=0,b=0,unit])=>{
   const delta=Math.round((b-a)*10)/10
   return `<tr><td>${label}</td><td>${a}${unit}</td><td>${b}${unit}</td><td class="${delta<0?'loss':'gain'}">${delta>0?'+':''}${delta}${unit?'%p':''}</td></tr>`
  })}</tbody></table><p class="note">읽히지 않은 값은 차이 계산에서 0으로 처리합니다. 아래 제외된 줄과 반드시 대조하세요.</p>`}
  <div class="two">${html(read,(r,i)=>`<details><summary>${i?'후보':'현재'} · 합산한 옵션 ${r.matched.length}줄 / 기타 ${r.unknown.length}줄</summary><pre><span data-original>${e(r.matched.join('\n'))}</span>${r.matched.length?'':'합산한 옵션 없음'}</pre><small>기타 원문 (속성 합산 제외)</small><pre data-original>${e(r.unknown.join('\n'))}</pre></details>`)}</div>`
 }
 clipboard.forEach((v,i)=>$('#item'+i).oninput=ev=>{clipboard[i]=ev.target.value;update()})
 update()
}
const collections={skill:'스킬 젬',support:'보조 젬',spirit:'정신력 젬',base:'기본 장비',unique:'고유 아이템'}
function library(){
 const tabs=`<div class="segments">${html(Object.entries(collections),([k,v])=>`<button data-lib="${k}" aria-pressed="${k===lib}">${v}</button>`)}</div>`
 const sources=`<button class="muted" data-do="sources">${icon('info')}수집 정보</button>`
 if(lib==='unique'){
  $('#main').innerHTML=top('고유 아이템 백과사전','이름과 옵션으로 찾고, 두 아이템의 효과와 착용 조건을 비교하세요.',sources)+
   `<section class="panel uq-panel">${tabs}<div id="uniqueBook"></div></section>`
  uniqueBook.mount($('#uniqueBook'))
  return
 }
 const title=top('게임 도감','이름이나 효과를 검색하고 항목을 눌러 원문과 조건을 확인하세요.',sources)
 if(lib==='skill'){
  $('#main').innerHTML=title+`<section class="panel gem-panel">${tabs}<div class="gem-browser"></div></section>`
  showGems($('#main .gem-browser'),false,libraryView)
  return
 }
 const list=lib==='support'?data.supports:lib==='spirit'?data.spirits:data.items.filter(x=>!x.type)
 const categories=x=>x.groups||x.tags||[x.group]
 const choices=groupOptions(list.flatMap(categories))
 $('#main').innerHTML=title+`
 <section class="panel">
 ${tabs}
 <div class="filters"><input type="search" id="query" aria-label="도감 검색" placeholder="한글명, 영문명, 효과 검색" value="${e(q)}"><select aria-label="분류" id="filter">${options({'':'모든 분류',...choices},filter)}</select></div>
 <p id="count"></p><div class="library" id="library"></div><button class="full" id="more">더 보기</button>
 </section>`
 let limit=40
 function update(){
  const hits=list.filter(x=>(!filter||categories(x).includes(filter))&&match(q,x.name,x.en,...categories(x),x.type||'',x.desc||x.stats.join(' '),x.descEn||'',...(x.stats||[]),...(x.tags||[])))
  $('#count').textContent=collections[lib]+' · '+hits.length.toLocaleString()+'개'
  $('#library').innerHTML=html(hits.slice(0,limit),x=>`<button class="entry" data-detail="${x.id}">${badge(x,x.tags?'gem':'sword')}<span><b class="${x.type?'unique':''}">${e(x.name)}</b><em>${e(x.tags?x.tier+'등급':x.group)}</em><small>${e(x.desc||x.stats.join(' · '))}</small></span>${icon('right',16)}</button>`)||'<p>일치하는 항목이 없어요. 다른 단어로 검색하세요.</p>'
  $('#more').hidden=hits.length<=limit
 }
 $('#query').oninput=ev=>{q=ev.target.value;limit=40;update()}
 $('#filter').onchange=ev=>{filter=ev.target.value;limit=40;update()}
 $('#more').onclick=()=>{limit+=60;update()}
 update()
}
function glossary(){
 box('자주 나오는 용어',html([
 ['태그','젬 이름 아래에 있는 분류입니다. 공격과 주문, 투사체와 근접을 먼저 구별하고 보조 젬의 적용 대상을 읽으세요.'],
 ['사용 조건과 추가 효과','젬에 적힌 무기, 능력치와 자원은 사용 전에 확인합니다. “가능하면 소모”는 해당 자원이 있을 때 추가 효과가 난다는 뜻입니다.'],
 ['명중과 지속 피해','명중은 공격이나 주문이 한 번 맞는 사건입니다. 지속 피해가 이어지는 동안 매번 새로 명중하는 것은 아닙니다.'],
 ['증가와 증폭','같은 수치에 적용되는 증가와 감소는 먼저 더하고 뺍니다. 증폭과 감폭은 보통 별도의 배율로 적용합니다. 적용 대상이 같은지 먼저 확인하세요.'],
 ['패시브 읽는 순서','작은 점으로 길을 연결하고, 큰 주요 패시브의 효과를 읽으세요. 핵심 패시브는 작동 방식을 바꾸거나 단점이 있어 설명 전체를 먼저 확인하세요.'],
 ['고유 장비','특별한 효과와 불이익이 함께 있을 수 있어요. 지금 쓰는 희귀 장비와 생명력·저항·피해를 비교하세요.']
 ],([k,v])=>`<article><h3>${k}</h3><p>${v}</p></article>`))
}
function sources(){
 const {meta:m}=data
 box('자료 출처와 안전 안내',`<p>${m.date}에 수집한 자료입니다. 패치 후에는 게임 안의 최신 설명을 우선하세요.</p>
 <article><h3>공식 패시브 트리 · ${e(m.patch)}</h3><p>기본 지점 ${m.totals.nodes.toLocaleString()}개 · 전직 ${m.totals.ascendancies}개 · 전직별 지점 ${m.totals.ascNodes}개를 표시합니다. 위치는 원본 좌표, 선은 직선으로 표시합니다. 영어 효과가 기준이며 한글은 커뮤니티 번역입니다.</p>${link('https://github.com/grindinggear/poe2-skilltree-export/tree/'+m.revision,'GGG 공개본')}</article>
 <article><h3>젬과 장비 · RePoE ${e(m.build)}</h3><p>스킬 젬 ${m.totals.skills}개 · 보조 젬 ${m.totals.supports}개 · 정신력 젬 ${data.spirits.length}개 · 기본 장비 ${m.totals.base}개 · 고유 장비 ${m.totals.unique}개</p>
 <p>PoE2DB 한국어 목록을 RePoE 영문명과 대조했습니다. 보조 젬 후보는 RePoE 자료이며 발동 예시와 패시브·장비 추천은 이 앱의 해설입니다. 모든 옵션과 드롭 가능 여부를 검증한 자료는 아닙니다.</p>
 ${link('https://repoe-fork.github.io/poe2/','RePoE')} · ${link('https://poe2db.tw/kr/Items','PoE2DB')} · ${link('https://poe2db.tw/kr/Spirit_Gems','정신력 젬')} · ${link('https://poe2db.tw/kr/Modifiers','장비 옵션')} · ${link('https://creativecommons.org/licenses/by-nc-sa/3.0/','위키 라이선스')}</article>
 <article><h3>게임과 독립적으로 실행</h3><p>게임 메모리·설치 파일·화면·로그에 접근하거나 게임으로 입력을 보내지 않습니다. 빠른 감정 단축키를 직접 켜야 하며 사용자가 단축키를 누른 경우에만 클립보드 텍스트를 한 번 읽습니다. Windows는 게임 창이 앞에 있을 때 복사 키 조합도 확인합니다. 기기에 공개 자료와 갱신 설정, 직업·레벨·스킬·즐겨찾기·체크 목록과 전직·점수·젬 조합을 저장합니다. 직접 입력한 장비 원문과 진단 수치는 이 창에만 유지됩니다. AI는 직접 질문하거나 분석을 요청할 때, 또는 자동 분석을 켜고 젬이나 직업을 선택할 때 호출합니다. 젬 분석 결과는 기기에 저장하며 API 키는 창을 닫으면 지워집니다.</p>${link('https://www.pathofexile.com/developer/docs','GGG 개발자 정책')} · ${link('https://www.pathofexile.com/forum/view-forum/2212','공식 패치 안내')}</article>`)
}

function contextForAI(){
 const gear=equipment(skill,data.items)
 return JSON.stringify({기준:data.meta,고민:concerns[concern],직업:roles[profile.role],스킬:skill,입문해설:steps(skill,skills),
  보조후보:skill.supports.slice(0,6).map(id=>supports[id]),
  패시브후보:targets(skill,graph,concern).map(({id})=>({이름:nodeName(graph.nodes[id]),효과:nodeStats(graph.nodes[id]),연결수:graph.dist[id]})),
  장비예시:gear},null,1)
}
function ai(plan){
 const providers={openai:'OpenAI',gemini:'Google Gemini',claude:'Anthropic Claude',ollama:'Ollama'}
 const guide=plan?.guide||contextForAI()
 box(plan?'AI에게 패시브 배분 질문':'AI에게 질문',`<div class="footrow"><b>${e(skill.name)} · ${roles[profile.role]}</b><button class="subtle" data-do="forget">키 지우기</button></div>
 ${!plan?'<button class="subtle" data-do="gemSettings">젬 자동 분석 설정</button>':''}
 <div class="two"><label>AI 제공사<select id="provider">${options(providers,modelChoice)}</select></label>
 <label>모델 ID<input id="model" maxlength="150" placeholder="사용 가능한 모델 ID"></label></div>
 <label id="keyLabel">API 키<input type="password" id="key" placeholder="앱을 종료하면 키가 지워집니다" autocomplete="off" maxlength="2048"></label>
 <p class="note" id="privacy"></p>
 <details><summary>함께 보낼 가이드 자료 확인</summary><pre data-original>${e(guide)}</pre></details>
 <label>질문<textarea id="question" maxlength="900">${e(localize(plan?'이 후보 중 보스전에서 공격과 생존의 균형이 좋은 배분을 선택하고 이유를 알려주세요.':'이 스킬로 처음 시작할 때 어떤 순서로 공격하고 어떤 장비를 먼저 보면 좋을까요?'))}</textarea></label>
 <button class="primary full" id="send">${icon('ai')}${plan?'질문하고 앱 트리에 표시':'질문 보내기'}</button><div id="response" aria-live="polite"></div>
 <p class="note">AI 답변에는 오류가 있을 수 있습니다. 게임 설명과 출처를 함께 확인하세요.</p>`)
 function choose(){
  const local=modelChoice==='ollama'
  $('#model').value=models[modelChoice]
  $('#keyLabel').hidden=local;$('#key').value=sessionKeys[modelChoice]||''
  $('#privacy').textContent=local?'127.0.0.1의 Ollama에 질문과 가이드를 보냅니다. 설치된 로컬 모델명을 입력하세요. 클라우드 모델은 외부로 전송될 수 있습니다.':
  providers[modelChoice]+'에 질문과 가이드 자료를 전송하며 API 요금이 발생할 수 있어요. 게임 계정 정보나 비밀번호를 입력하지 마세요. 키는 이 앱 창의 메모리에만 보관됩니다.'
  $('#response').removeAttribute('data-original');$('#response').textContent=''
 }
 choose()
 $('#provider').onchange=ev=>{modelChoice=ev.target.value;choose()}
 $('#model').oninput=ev=>{models[modelChoice]=ev.target.value}
 $('#key').oninput=ev=>{sessionKeys[modelChoice]=ev.target.value}
 $('#send').onclick=async()=>{
  const button=$('#send'),result=$('#response')
  result.removeAttribute('data-original')
  const model=$('#model').value.trim(),key=$('#key').value.trim(),question=$('#question').value.trim(),provider=modelChoice
  if(!model||(!key&&provider!=='ollama')||!question){result.textContent='모델 ID와 질문, 외부 AI 사용 시 API 키를 입력하세요.';return}
  aiAbort=new AbortController()
  const controls=[button,$('#provider'),$('#model'),$('#key'),$('#question')]
  controls.forEach(x=>x.disabled=true);result.textContent='답변을 기다리는 중…'
  try{
   const r=await api('ask',{language:language(),provider,model,key,question,guide,allocation:!!plan},aiAbort.signal)
   const text=await r.text()
   if(!result.isConnected)return
   if(plan){
    try{plan.apply(text);modal.close()}
    catch{result.textContent='후보 번호 또는 응답 형식을 확인할 수 없어 기존 배분을 유지했어요. 다시 질문해 주세요.'}
   }else {result.setAttribute('data-original','');result.textContent=text}
  }catch(err){result.textContent=err.name==='AbortError'?'요청을 취소했습니다.':err.message}
  finally{controls.forEach(x=>x.disabled=false);result.scrollIntoView({block:'nearest'})}
 }
}
async function exit(){
 quickGear?.stop()
 await saveQueue
 try{await api('quit',{})}catch{}
 aiAbort?.abort();sessionKeys={};clipboard=['','']
 document.body.innerHTML='<main class="wrap"><h2>앱을 종료했습니다. 창을 닫아 주세요.</h2></main>'
 window.close()
}
const actions={
 quickGear:()=>quickGear.open(),
 damage:()=>{buildGuide.showDamage();go('home');$('.lab-tabs')?.scrollIntoView()},volley:startVolley,leaveVolley:()=>go(demo.from),
 ai,pick,sources,glossary,exit,updates,close:()=>modal.close(),
 allSupports:()=>box('추천 보조 젬',html(skill.supports,supportRow)),
 gemSettings:()=>gemAI.settings(),
 forget:()=>{sessionKeys={};gemAI.cancel();$('#key').value='';$('#response').textContent='이 창에 보관한 모든 키를 지웠습니다.'},
 weapon:()=>{clipboard=[...localizeExamples('weapon',example)];compare()},armour:()=>{clipboard=[...localizeExamples('armour',armour)];compare()},clear:()=>{clipboard=['',''];compare()}
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button')
 if(!b||!data)return
 const d=b.dataset
 if(d.page){if(d.page==='tree'){target=null;treeUI.base()};go(d.page)}
 if(d.concern){concern=d.concern;target=null;render()}
 if(d.do)actions[d.do]()
 if(d.findBuild)finder.open(d.findBuild,d.findId)
 if(d.unlockUnique!==undefined)unlockUnique()
 if(d.clearTags!==undefined){profile.finderTags=[];treeUI.reset();save();render()}
 if(d.select&&canSwitch(d.select)){profile.skill=d.select;skill=skills[d.select];resetBuild();planner.resetSkill();treeUI.reset();target=null;save();gemAI.select();go(page==='tree'?'tree':'home')}
 if(d.star){
  const saved=profile.saved.includes(d.star)
  profile.saved=saved?profile.saved.filter(x=>x!==d.star):[...profile.saved,d.star]
  save();b.outerHTML=star(skill);toast(saved?'즐겨찾기에서 삭제했어요.':'스킬 선택의 즐겨찾기에 저장했어요.')
 }
 if(d.detail)detail(d.detail)
 if(d.uniqueGem)uniqueBook.inspect(b)
 if(d.efficiency!==undefined)openEfficiency()
 if(d.uniqueSave)uniqueBook.favorite(d.uniqueSave)
 if(d.uniqueGroup){uniqueBook.browse(d.uniqueGroup);lib='unique';go('library')}
 if(d.auditTag&&tagAudit.gaps.has(d.auditTag)){
  lib='skill';libraryView={...initialGemView(),text:d.auditTag};go('library')
 }
 if(d.node){
  if(demo){demo.target=d.node;render()}
  else {target=d.node;if(page==='tree')render();else {treeUI.base();go('tree')}}
 }
 if(d.lib){lib=d.lib;q='';filter='';if(lib==='skill')libraryView=initialGemView();library()}
})
document.addEventListener('change',ev=>{
 const el=ev.target
 if(el.id==='role'){
  profile.role=el.value;profile.otherBuild=null;profile.build=buildSettings(data,profile,skill,profile.build);treeUI.reset();planner.resetSkill();graph=graphFor(data,profile.role);target=null;save();gemAI.select();render()
 }
 if(el.dataset.done){
  const id=el.dataset.done
  profile.done=el.checked?[...profile.done,id]:profile.done.filter(x=>x!==id)
  save();$('#checklist .count').textContent=checkIds().filter(([k])=>profile.done.includes(k)).length+' / 4'
 }
})
init().catch(error=>{console.error(error);$('#main').textContent='자료를 불러오지 못했습니다. 실행 파일을 다시 열어 주세요.'})


function updateBadge(){
 const badge=$('.updateBadge')
 if(!badge)return
 const busy=status.phase==='busy',failed=status.phase==='error'
 const gaps=tagAudit.missing.length>0
 badge.classList.toggle('loss',failed||gaps)
 badge.innerHTML=icon(busy?'down':failed||gaps?'info':'spark',17)+(busy?'패치 확인 중':failed?'갱신 확인 필요':gaps?'태그 확인 필요':status.applied?'패치 변경점':'패치 확인')
}
function tagAuditPanel(){
 const {total,covered,missing,gaps}=tagAudit
 const names=label=>gaps.get(label).map(g=>`<span data-entry="${e(g.id)}">${e(g.name)}</span>`).join(', ')
 return `<article id="tagAudit">
 <div class="footrow"><h3>스킬 젬 태그 검사</h3><small><span>검색 가능한 분류</span> <b>${covered} / ${total}</b></small></div>
 ${missing.length?`<p class="loss"><strong>미등록 태그</strong> · ${missing.length}</p>
 <p>아래 태그는 빌드 찾기에 아직 등록되지 않았습니다. 태그를 누르면 게임 도감에서 검색합니다.</p>
 <ul>${html(missing,label=>`<li><button data-audit-tag="${e(label)}" data-original>${e(label)} ${icon('search',14)}</button> · ${names(label)}</li>`)}</ul>`
 :'<p>모든 스킬 젬 분류가 검색 목록에 있습니다.</p>'}
 </article>`
}
const dateLabel=t=>t?localDate(t,{month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'}):'아직 없음'
function impact(){
 if(!status.applied)return '<p>새 자료가 적용되면 선택한 스킬, 관련 보조 젬과 패시브에 어떤 변화가 있었는지 여기에 표시합니다.</p>'
 const {skills:changed={},spirits:buffs=[],nodes=[],ascendancies=[],items:equipmentIDs=[],supports:ids=[],previous}=status.changes
 const {base,unique}=equipment(skill,data.items)
 const paths=new Set(['damage','survival','mana'].flatMap(goal=>targets(skill,graph,goal).flatMap(t=>graph.path(t.id))))
 const affected=nodes.filter(id=>paths.has(id)&&graph.nodes[id]).map(id=>nodeName(graph.nodes[id]))
 const near=skill.supports.filter(id=>ids.includes(id)).map(id=>supports[id].name)
 const gear=[base,unique].filter(i=>i&&equipmentIDs.includes(i.id)).map(i=>i.name)
 const groups=[['정신력 젬',buffs.map(id=>spirits[id]?.name||id)],['추천 보조 젬',near],['추천 경로',affected],['장비 예시',gear],['즐겨찾기',profile.saved.filter(id=>changed[id]).map(id=>skills[id]?.name||id)]]
 return `<small>마지막 적용 · ${dateLabel(status.applied)} · RePoE ${e(previous)} → ${e(data.meta.build)}</small>
 <h3>${e(skill.name)} · ${e(changed[skill.id]||'젬 자체의 변경 없음')}</h3>
 ${html(groups.filter(([,arr])=>arr.length),([name,arr])=>`<p>${name} · ${e(arr.join(', '))}</p>`)}
 <p>스킬 ${Object.keys(changed).length} · 보조 ${ids.length} · 정신력 ${buffs.length} · 패시브 ${nodes.length} · 전직 ${ascendancies.length} · 장비 ${equipmentIDs.length}개 변경</p>
 <small>연관 항목은 현재 추천 기준입니다. 설명이나 연결 수정도 집계하며 강화·약화를 단정하지 않습니다.</small>
 ${Object.keys(changed).length?`<details><summary>스킬별 변경 내용</summary>${html(Object.entries(changed),([id,what])=>`<p>${e(skills[id]?.name||id)} · ${e(what)}</p>`)}</details>`:''}`
}
function drawStatus(){
 const info=$('#updateInfo')
 if(!info)return
 const busy=status.phase==='busy'
 const htmlText=`<div class="plan-tip"><small>GGG ${e(data.meta.patch)} · RePoE ${e(data.meta.build)} · ${e(data.meta.date)} 수집</small>
 <h3 class="${status.phase==='error'?'loss':''}">${e(status.message||'확인 중…')}</h3></div>
 <div class="times">${html([['최근 확인 성공',dateLabel(status.checked)],['전체 대조',dateLabel(status.full)],['다음 자동 확인',!status.auto?'꺼짐':busy?'진행 중':status.next?dateLabel(status.next):'실행 중 확인 예정']],([name,value])=>`<div class="footrow"><span>${name}</span><b>${value}</b></div>`)}</div>
 <div class="footrow"><label class="task"><input id="auto" type="checkbox" ${status.auto?'checked':''} ${!status.phase?'disabled':''}><span>자동 갱신 사용</span></label>
 <button id="checkNow" class="muted" ${busy||!status.phase?'disabled':''}>${busy?'확인 중…':'지금 전체 확인'}</button></div>
 ${!busy&&status.manualAfter>Date.now()/1000?`<small>수동 확인 가능 시각 · ${dateLabel(status.manualAfter)}</small>`:''}
 <p class="loss" id="updateError" role="alert"></p>
 ${tagAuditPanel()}
 <article>${impact()}</article>
 <article><h3>어떤 자료를 확인하나요?</h3>
 <p>앱을 켜 두면 6시간마다 공식 트리와 RePoE 공개 버전을 확인합니다. 버전이 바뀌거나 전체 대조 후 72시간이 지나면 한국어 젬과 장비 목록도 다시 가져옵니다. 검증에 실패하면 기존 자료를 유지합니다.</p>
 <p>자료 공개는 실제 패치보다 늦을 수 있습니다. 액트 보상과 제작 순서는 1.0 기준 수동 해설입니다. 수동 전체 확인은 10분 간격으로 할 수 있습니다.</p>
 <button data-do="sources" class="subtle">자료 출처와 안전 안내 ${icon('right',14)}</button></article>`
 if(info.last===htmlText)return
 const open=info.querySelector('details')?.open
 info.innerHTML=info.last=htmlText
 if(open&&info.querySelector('details'))info.querySelector('details').open=true
 $('#auto').onchange=ev=>requestUpdate({auto:ev.target.checked})
 $('#checkNow').onclick=()=>requestUpdate({})
}
async function requestUpdate(body){
 $('#checkNow').disabled=$('#auto').disabled=true
 let message=''
 try{await api('updates',body)}catch(error){message=error.message}
 if($('#updateInfo'))$('#updateInfo').last=''
 await syncStatus()
 if(message&&$('#updateError'))$('#updateError').textContent=message
}
async function syncStatus(){
 if(checking)return checking
 checking=(async()=>{
  try{
   status=await (await api('updates')).json()
   const editing=document.activeElement.matches('#main input,#main textarea,#main select')
   if(status.digest!==catalogID&&(!modal.open||$('#updateInfo'))&&!editing){
    await install(await fetch('/data/catalog.json'),profile)
    planner.resetSkill()
    render()
    toast(tagAudit.missing.length?'새 자료에 검색 목록에 없는 태그가 있습니다. 패치 화면에서 확인하세요.':'새 공개 자료와 추천을 반영했습니다.')
   }
  }catch{status={...status,phase:'error',message:'앱과의 연결을 확인하세요.'}}
  updateBadge()
  drawStatus()
 })()
 try{await checking}finally{checking=false}
}
function updates(){
 box('패치와 데이터 갱신','<div id="updateInfo"></div>')
 drawStatus()
 syncStatus()
}
