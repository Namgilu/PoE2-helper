import {localizeExamples} from './locale.js'
import {gearPlan,diagnoseGear,compareGear,uniquePreview,readGear,defenses,statusStats} from './gear-plan.js'
import {signed} from './planner.js'
import {mountItemEfficiency} from './efficiency-item.js'
import {uniqueSkillLinks} from './unique-skills.js'

// Session-only drafts, scoped by slot so rings and weapons do not overwrite
// one another. No access to a game, clipboard API, local storage or network.
const defaults=()=>({
 slot:'main',settings:{limits:{}},drafts:{},status:{target화염:75,target냉기:75,target번개:75},statusOpen:false,
 comparisonOpen:false
})
let session=defaults()
let activeGroup=''
// Use the player's real equipment, even if the comparison lesson is open.
// Two ring slots are ambiguous unless the user selected one of them.
export function quickEquipment(lockedUnique){
 const {drafts,slot,status,settings}=session.demoBackup||session
 return {status,settings,currentForSlot:group=>{
  if(group==='반지'&&lockedUnique?.group==='반지')return drafts['반지2|반지']?.[0]||''
  const entries=Object.entries(drafts).filter(([k,pair])=>k.endsWith('|'+group)&&pair[0]?.trim())
  if(entries.length===1)return entries[0][1][0]
  return drafts[slot+'|'+group]?.[0]||''
 }}
}
export function gearDraft(){
 const [current='',candidate='']=session.drafts[session.slot+'|'+activeGroup]||[]
 return {current,candidate,slot:activeGroup}
}
const names={화염:'화염 저항',냉기:'냉기 저항',번개:'번개 저항',카오스:'카오스 저항',생명력:'최대 생명력'}
const armorLabel=k=>({str:'힘',int:'지능',dex:'민첩'})[k]
const demo=[
 '아이템 종류: 장화\n희귀도: 희귀\n연습용 장화 A\n--------\n아이템 레벨: 72\n--------\n이동 속도 15% 증가\n생명력 최대치 +90\n민첩 +20\n화염 저항 +32%',
 '아이템 종류: 장화\n희귀도: 희귀\n연습용 장화 B\n--------\n요구 사항: 레벨 55, 75 민첩\n--------\n아이템 레벨: 77\n--------\n이동 속도 30% 증가\n생명력 최대치 +110\n냉기 저항 +25%'
]
const groupIds={활:'Bows',쇠뇌:'Crossbows',창:'Spears',육척봉:'Quarterstaves',부적:'Talismans',셉터:'Sceptres',단검:'Daggers',덫:'Traps',마법봉:'Wands',지팡이:'Staves','한손 검':'One_Hand_Swords','양손 검':'Two_Hand_Swords','한손 철퇴':'One_Hand_Maces','양손 철퇴':'Two_Hand_Maces',화살통:'Quivers',장갑:'Gloves',장화:'Boots',투구:'Helmets',갑옷:'Body_Armours',목걸이:'Amulets',반지:'Rings',허리띠:'Belts',집중구:'Foci',버클러:'Bucklers',타지:'Targes','거대 방패':'Tower_Shields','문양 방패':'Crest_Shields'}

export function mountGear(host,ctx){
 const {e,html,icon,options,skill,toast}=ctx
 const $=s=>host.querySelector(s)
 if(ctx.lockedUnique&&session.demoBackup)session=session.demoBackup
 const get=()=>gearPlan(session.demoBackup?{...ctx,lockedUnique:''}:ctx,session.settings,session.status)
 let revealLock=!!ctx.lockedUnique
 let plans,slot
 const groupKey=()=>slot.id+'|'+slot.group
 const drafts=()=>session.drafts[groupKey()]??=['','']
 function refresh(){
  plans=get()
  slot=(revealLock&&plans.find(p=>p.lockedItem))||plans.find(p=>p.id===session.slot)||plans[0]
  revealLock=false
  session.slot=slot.id
  activeGroup=slot.group
 }
 function updateTargets(){
  const checked=diagnoseGear(session.status)
  const gaps=checked.filter(x=>x.gap>0)
  $('[data-gear-status]').innerHTML=gaps.length?
   html(gaps,x=>`<span class="gear-warn">${e(names[x.name]||x.name)} ${x.gap}${x.unit} 부족</span>`):
   `<small>${checked.length?checked.length+'개 입력 항목이 목표에 도달했습니다.':'현재 수치와 목표를 함께 입력하면 부족한 옵션을 먼저 추천합니다.'}</small>`
 }
 function diagnosis(){
  const field=(key,title,goal=false)=>{
   const name=(goal?'target':'')+key
   const resist=statusStats.indexOf(key)<4
   return `<input type="number" min="${resist&&!goal?-300:0}" max="${resist?500:99999}" step="1" data-check-stat="${name}" aria-label="${title} ${goal?'목표':'현재'}" placeholder="${goal?'목표':'현재'}" value="${e(session.status[name]??'')}">`
  }
  return `<details class="gear-status" ${session.statusOpen?'open':''}>
   <summary>${icon('shield',17)} 저항·생명력·능력치 진단 <span>내 수치 입력</span>${icon('down',15)}</summary>
   <div class="gear-statusbody"><p class="note">현재 장비를 착용한 상태의 수치를 입력하세요. 저항은 상한 적용 전 수치입니다. 원소 저항 75%는 수정할 수 있는 목표 예시입니다. 능력치 목표에는 사용할 젬과 장비 중 가장 높은 요구 수치를 넣으세요.</p>
    <div class="gear-attributes">${html(statusStats,k=>{
     const title=names[k]||k
     return `<div><b>${title}${statusStats.indexOf(k)<4?' %':''}</b>${field(k,title)} ${field(k,title,true)}</div>`
    })}</div>
    <button data-gaction="resetStatus" class="subtle">진단 초기화</button>
   </div></details><div data-gear-status role="status"></div>`
 }
 function slotPicker(){
  return `<div class="gear-slots" role="group" aria-label="장비 부위 선택">${html(plans,p=>`<button data-gslot="${e(p.id)}" aria-pressed="${p.id===slot.id}">${e(p.title)}${p.lockedItem?'<span class="gear-pin">고정 중</span>':session.drafts[p.id+'|'+p.group]?.some(s=>s.trim())?'<i aria-label="입력됨">●</i>':''}</button>`)}</div>`
 }
 function affixRow(m){
  return `<div class="gear-affix"><div><b>${e(m.text)}</b><small>${e(m.reason)}</small></div><em>${m.kind===1?'접두어':'접미어'} · iLv. ${m.level}+</em></div>`
 }
 function recommendations(){
  if(slot.lockedItem)return
  const link=groupIds[slot.group]+(slot.def?'_'+slot.def:'')
  $('[data-gear-options]').innerHTML=`<div class="gear-tiers">
   <h3>필수 우선 <small>먼저 비교할 옵션</small></h3>
   ${html(slot.required,affixRow)||'<p>선택한 조건에서 검증된 옵션이 없습니다. 아이템 레벨과 부위를 확인하세요.</p>'}
   ${slot.optional.length?`<h3>선택 옵션 <small>필요에 따라 교체</small></h3>${html(slot.optional,affixRow)}`:''}
   <p class="note">각 옵션은 일반 속성 목록에서 조건에 맞는 높은 등급 하나를 예시로 표시합니다. 제작 성공이나 동시 부여를 보장하지 않습니다. 요구 능력치와 아이템 레벨을 구분하세요.</p>
   <a href="https://poe2db.tw/kr/${e(link)}" target="_blank" rel="noopener noreferrer">${e(slot.group)} 옵션 원문 ${icon('link',14)}</a>
   </div>`
  $('[data-gear-unique]').innerHTML=`<h3>고유 장비 후보 <small>${slot.uniques.length}개</small></h3>
   ${html(slot.uniques,u=>`<div class="gear-unique">
   <button data-detail="${e(u.item.id)}">${icon('spark',15)} ${e(u.item.name)} ${icon('right',14)}</button>
   <small class="${u.locked?'gear-warn':''}">${e(u.item.type)} · ${u.locked?'레벨 부족 · ':''}${e(u.item.req||'요구 사항 확인 필요')}</small>
   <p>${e(u.line)}</p><small>${e(u.reason)}</small><small class="gear-warn">확인할 점 · ${e(u.caution)}</small>
   <div data-gear-roll></div></div>`)||'<p class="note">현재 자료에서 이 부위에 추천할 고유 효과가 확인되지 않았습니다. 희귀 옵션을 기준으로 비교하세요.</p>'}
   <p class="note">이름을 누르면 전체 효과를 볼 수 있어요. 고유 아이템은 효과가 불완전하거나 패치 후 재검토가 필요한 경우 추천에서 제외합니다.</p>
   <button class="muted uq-browse" data-unique-group="${e(slot.group)}">${icon('book',16)} 이 부위 백과사전 열기 ${icon('right',14)}</button>`
 }
 function compare(){
  if(slot.lockedItem)return
  const r=compareGear(ctx,slot,...drafts(),session.status)
  host.querySelectorAll('[data-gear-roll]').forEach((panel,i)=>{
   if(!r.a.present){panel.innerHTML='';return}
   const view=uniquePreview(ctx,slot,slot.uniques[i].item,drafts()[0],session.status)
   const range=(lo,hi,fmt=String)=>lo===hi?fmt(lo):fmt(lo)+' ~ '+fmt(hi)
   panel.innerHTML=`<details><summary>현재 장비와 대조 · 옵션 범위</summary>
   ${view.reason?`<small>${e(view.reason)}</small>`:`
   ${html(view.warnings,x=>`<small class="gear-warn">${e(x)}</small>`)}
   <table><thead><tr><th>옵션</th><th>현재</th><th>고유</th><th>변화</th></tr></thead>
   <tbody>${html(view.changes,x=>`<tr><td>${e(x.name)}</td><td>${x.from}</td><td>${range(x.min,x.max)}</td><td class="${x.deltaMax<0?'loss':x.deltaMin>0?'gain':''}">${range(x.deltaMin,x.deltaMax,signed)}${x.unit}</td></tr>`)}</tbody></table>
   <small>고유 장비는 공개 수치의 최솟값과 최댓값입니다. 읽지 못한 항목은 0으로 봅니다. 충전당 속도, 조건부 효과와 배율은 직접 확인하세요.</small>`}
   </details>`
  })
  const part=(piece,i)=>{
   if(!piece.present)return ''
   const match=r.checks[i].filter(x=>x.found).map(x=>x.title)
   const bad=piece.unknown||piece.group&&piece.group!==slot.group
   return `<div><strong>${i?'교체 후보':'현재 장비'} · ${e(piece.group||'부위 미인식')}</strong>
    ${piece.unique?`<button class="subtle" data-detail="${e(piece.unique.id)}">${e(piece.unique.name)} ${icon('right',14)}</button>`:''}
    <small>${piece.ilvl?'iLv. '+piece.ilvl+' · ':''}${bad?'장비 확인 필요':match.length?'확인된 우선 옵션 · '+e(match.join(', ')):'우선 옵션 미확인'}</small>
    ${piece.other.length?`<details><summary>차이에 합산하지 않은 문구 ${piece.other.length}개</summary><ul>${html(piece.other,line=>`<li>${e(line)}</li>`)}</ul></details>`:''}</div>`
  }
  $('[data-gear-result]').innerHTML=`<div class="gear-pair">${part(r.a,0)}${part(r.b,1)}</div>
   <h3>${e(r.label)}</h3>
   ${html(r.warnings,s=>`<p class="gear-warn">${e(s)}</p>`)}
   ${r.changes.length?`<table><thead><tr><th>읽은 옵션</th><th>현재</th><th>후보</th><th>변화</th></tr></thead><tbody>${html(r.changes,x=>`<tr><td>${e(x.name)}</td><td>${x.from}</td><td>${x.to}</td><td class="${x.delta>0?'gain':x.delta<0?'loss':''}">${signed(x.delta)}${x.unit}</td></tr>`)}</tbody></table>`:''}
   ${r.a.present&&slot.uniques.length?'<small>아래 고유 장비에서 ‘현재 장비와 대조’를 열면 수치 범위를 볼 수 있습니다.</small>':''}
   <small>옵션 일치는 우선순위 참고용입니다. 인식한 고정 수치만 합산하고 없는 항목은 0으로 계산합니다. 조건부 효과·고유 제약·패시브 배율·일부 영문 표현은 미반영될 수 있어요. 무기 물리 DPS는 무기 상단 수치만 비교합니다.</small>
   <div data-gear-efficiency></div>`
  const [current,candidate]=drafts().map((s,i)=>{
   const piece=i?r.b:r.a
   return piece.unknown||piece.group&&piece.group!==slot.group?'':s
  })
  mountItemEfficiency($('[data-gear-efficiency]'),{...ctx,current,candidate})
 }
 function fixedSection(item){
  const level=Number(item.req?.match(/레벨 (\d+)/)?.[1])
  const links=uniqueSkillLinks(ctx.data,item)
  const relevant=link=>link.skills.some(s=>s.id===skill.id)
  const uncertain=item.partial||item.stats.some(t=>t.includes('(Hidden)'))
  return `<section class="gear-fixed" data-fixed-unique="${e(item.id)}" data-entry="${e(item.id)}">
   <div class="gear-head"><h2>${icon('shield')} <span>고정한 고유 아이템</span></h2><button class="muted" data-gaction="unlock">고유 아이템 고정 해제</button></div>
   <button data-detail="${e(item.id)}">${icon('spark',16)} ${e(item.name)} ${icon('right',14)}</button>
   <p><span>${e(item.type)}</span> · <span>${e(item.req||'요구 사항 표기 없음')}</span></p>
   ${!level?'<p class="gear-warn">요구 레벨 확인 필요</p>':level>ctx.level?`<p class="gear-warn">요구 레벨 ${level} · 현재 ${e(ctx.level)}레벨</p>`:''}
   ${uncertain?'<p class="gear-warn">일부 옵션 확인 필요</p>':''}
   ${!links.some(l=>relevant(l)&&!l.downside)?'<p class="gear-warn">장비 조합만 확인했습니다. 이 스킬을 강화하는 옵션은 확인되지 않았습니다.</p>':''}
   ${html(links,l=>`<div class="gear-affix"><div><b class="${l.downside||/불가|할 수 없|감폭|저항 -|상실/.test(l.line)?'gear-warn':''}">${e(l.line)}</b>
    ${relevant(l)||l.kind==='unknown'?`<small>${e(l.reason)}</small>`:''}</div></div>`)}
   <p class="note">고정한 부위는 다른 장비를 추천하지 않습니다. 실제 장착 조건과 수치는 게임에서 확인하세요.</p>
   </section>`
 }
 function slotSection(){
  if(slot.lockedItem)return fixedSection(slot.lockedItem)
  const value=session.settings.limits[slot.id]
  const choice=slot.attrs?.length?`<label>방어구 유형<select data-gear-type>${options(Object.fromEntries(slot.attrs.map(k=>[k,defenses[k]+' · '+k.split('_').map(armorLabel).join('/') ])),slot.def)}</select></label>`:
   slot.choices?.length>1?`<label>장비 종류<select data-gear-type>${options(Object.fromEntries(slot.choices.map(k=>[k,k])),slot.group)}</select></label>`:''
  return `<div class="gear-head"><h2>${icon('sword')} ${e(slot.title)} 옵션 추천</h2><div>${choice}
   <label>아이템 레벨 상한<input type="number" min="1" max="100" placeholder="전체" data-gear-ilvl value="${e(value||'')}"></label>
   </div></div>
   <details class="gear-compare" ${session.comparisonOpen?'open':''}><summary>${icon('compare',17)} ${e(slot.title)} 비교 · 장비 설명 붙여넣기 ${icon('down',15)}</summary>
    <div class="gear-pair">${html(drafts(),(text,i)=>`<label>${i?'교체 후보':'현재 장비'}<textarea data-gear-paste="${i}" maxlength="12000" spellcheck="false" placeholder="이곳에 아이템 설명을 직접 붙여넣으세요.">${e(text)}</textarea></label>`)}</div>
    <div class="gear-actions"><button class="muted" data-gaction="loadCompare">장비 비교 탭에서 가져오기</button>
    <button class="subtle" data-gaction="example">장화 비교 예시</button><button class="subtle" data-gaction="clear">이 부위 비우기</button></div>
    <div data-gear-result aria-live="polite"></div></details>
   <div class="gear-panels"><div data-gear-options></div><div data-gear-unique></div></div>`
 }
 function render(){
  refresh()
  host.innerHTML=`<section class="gear-plan">
   <div class="gear-intro"><h2>${icon('shield',20)} 부위별 장비 추천</h2><small>${e(skill.name)} · Lv. ${e(ctx.level)} · ${e(plans[0].group)} 기준</small><button class="muted" data-do="quickGear">${icon('bolt',16)} 빠른 감정</button></div>
   <p class="note">부위를 선택하고 필요한 옵션부터 확인하세요. 스킬 계열로 장비 조합을 예시합니다. 실제 무기 제한과 장착 조건은 젬 상세에서 확인하세요. 모든 입력은 현재 창에서만 유지됩니다.</p>
   ${session.demoBackup?'<div class="gear-demo">장화 교체 연습 중 · 예시 수치입니다.<button class="muted" data-gaction="endExample">내 장비로 돌아가기</button></div>':''}
   ${diagnosis()}${slotPicker()}${slotSection()}
   </section>`
  updateTargets()
  recommendations()
  compare()
  for(const [selector,key] of [['.gear-status','statusOpen'],['.gear-compare','comparisonOpen']]){
   const details=$(selector)
   if(!details)continue
   details.ontoggle=()=>{if(host.contains(details))session[key]=details.open}
  }
  const type=$('[data-gear-type]')
  if(type)type.onchange=()=>{
   session.settings[slot.id]=type.value
   render()
  }
 }
 function change(){
  refresh();updateTargets();recommendations();compare()
 }
 host.oninput=ev=>{
  const el=ev.target,d=el.dataset
  if(d.gearPaste!=null){
   drafts()[+d.gearPaste]=el.value
   $('.gear-slots').outerHTML=slotPicker()
   const item=readGear(el.value,ctx.data.items)
   if(item.ilvl&&item.ilvl<=100&&(!item.group||item.group===slot.group)){
    session.settings.limits[slot.id]=item.ilvl
    $('[data-gear-ilvl]').value=item.ilvl
    change()
   }else compare()
  }
  if(d.checkStat||d.gearIlvl!=null){
   const valid=el.value!==''&&el.validity.valid
   if(d.checkStat)session.status[d.checkStat]=valid?+el.value:''
   else session.settings.limits[slot.id]=valid?+el.value:''
   change()
  }
 }
 host.onclick=ev=>{
  const b=ev.target.closest('button')
  if(!b)return
  const {gslot,gaction}=b.dataset
  if(!gslot&&!gaction)return
  session.statusOpen=$('.gear-status').open
  if($('.gear-compare'))session.comparisonOpen=$('.gear-compare').open
  if(gaction==='unlock'){ctx.unlockUnique?.();return}
  if(gslot)session.slot=gslot
  if(gaction==='clear'){delete session.drafts[groupKey()];delete session.settings.limits[slot.id]}
  if(gaction==='loadCompare'){
   if(!ctx.clipboard?.some(v=>v.trim())){toast('장비 비교 탭에 입력한 설명이 없습니다.');return}
   session.drafts[groupKey()]=ctx.clipboard.slice(0,2)
  }
  if(gaction==='example'){
   if(!session.demoBackup){
    session={...defaults(),slot:'장화',statusOpen:true,comparisonOpen:true,
     drafts:{'장화|장화':[...localizeExamples('boots',demo)]},status:{...defaults().status,화염:80,냉기:52,번개:75,민첩:82,생명력:1300,target생명력:1500},
     demoBackup:session}
   }
  }
  if(gaction==='endExample'){session=session.demoBackup;revealLock=!!ctx.lockedUnique}
  if(gaction==='resetStatus'){session.status=defaults().status;session.statusOpen=true}
  render()
 }
 render()
}
