// Use the public gem-cutting categories. These are not hard weapon requirements.
const families=['원소','비술','원시','도리깨','철퇴','도끼','석궁','검','창','활','육척봉','단검 및 덫']
const symbols={
 '전체':'M3 8l4-5h10l4 5-9 13ZM3 8h18M7 3l2 5 3 13 3-13 2-5M9 8l3-5 3 5',
 '원소':'M12 1l2.8 7.6L22 12l-7.2 3.4L12 23l-2.8-7.6L2 12l7.2-3.4ZM4 4l3 2M20 4l-3 2M4 20l3-2M20 20l-3-2M12 9v6',
 '비술':'M7 3a9.6 9.6 0 1 0 14 12A9.8 9.8 0 0 1 7 3ZM16 2l1.5 4L21 8l-3.5 1.5L16 13l-1.5-3.5L11 8l3.5-2Z',
 '원시':'M4 2Q1 8 9 12L7 14l3 7h4l3-7-2-2q8-4 5-10M2 7l5 1 1-5m14 4-5 1-1-5M9 12l3-3 3 3M9 14l2 1m4-1-2 1',
 '철퇴':'M4 21l9-10m-7 11 9-10M10 4l8-2 4 4-2 8-5-1-4-4ZM11 8l5-5m0 10 5-5M3 18l5 5',
 '석궁':'M4 5Q17 3 19 20M4 5l3 12 12 3M3 21l15-15m-3 0 5-2-2 5M7 14l3 3m-6 1 2 2M2 4l3 2m13 13 2 3',
 '검':'M8 13 17 4l5-2-2 5-9 9M6 11l7 7m-4-3-6 6m-1-2 3 3M10 14l8-8',
 '창':'M2 22 17 7M12 9l5-5 5-2-2 5-5 5ZM10 11l3 3m-6 0 3 3M3 18l3 3',
 '활':'M3 4Q17 3 20 21L3 4ZM2 22 20 4m-5 1 6-2-2 6M2 18l4-1 1 4M4 4l2-2m14 18 2-2',
 '육척봉':'M4 22 22 4l-2-2L2 20ZM5 17l2 2m-1-4 3 3m6-12 3 3m-1-4 2 2M10 11l3 3',
 '단검 및 덫':'M8 12Q17 10 21 2q1 9-10 14M6 10l8 8M4 21l6-6m-8 4 4 3M2 4l4-1 3 4-3 2Z',
 grenade:'M8 7l-1-3 5-2 2 4M13 3l5 1 2 3M18 14a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM4 11l11 6M9 7l-2 12m8-10-4 12',
 arrow:'M2 22 20 4M12 6l10-4-4 10-1-5ZM3 15l5-1-5 5Zm6 6 1-5-5 5ZM3 9l6-6m6 18 6-6',
 bolt:'M3 17 15 5l7-3-3 7-12 12ZM5 15l4 4M7 13l4 4M3 9 9 3m6 18 6-6',
 volley:'M2 20 17 5m-5 1 6-2-2 6M9 21 21 9m-5 1 6-2-2 6M2 13 12 3M7 4l6-2-2 6',
 spark:'M15 1 4 14h7L8 23l12-14h-8ZM3 8l3-4m12 16 3-4',
 fire:'M12 2c5 5 0 9 5 10l2-5q7 14-7 15Q0 22 5 10l2 4q5-4 5-12ZM9 20l3-6 3 6',
 snow:'M12 1v22M3 6l18 12M3 18 21 6M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4m15 5-4-1 1-4M3 14l4 1-1 4m15-5-4 1 1 4',
 poison:'M12 2Q5 11 5 15a7 7 0 1 0 14 0Q19 11 12 2ZM8 15q0 3 3 4M4 2l1 4M20 2l-1 4',
 mark:'M12 2v5m10 5h-5m-5 10v-5M2 12h5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 10l2 2-2 2-2-2Z',
 shield:'M12 2l9 4q0 11-9 16Q3 17 3 6ZM12 4v16M6 8l6-2 6 2',
 skull:'M5 15C-5-1 29-1 19 15l-3 2v4H8v-4ZM7 10l3 1-1 2-2-1Zm10 0-3 1 1 2 2-1ZM10 18v3m4-3v3',
 rage:'M2 12q9-1 14-7v14Q11 13 2 12ZM3 10v4M19 9q2 3 0 6m2-9q4 6 0 12M7 14l2 6 3-1-2-4',
 totem:'M7 20 6 8l6-6 6 6-1 12M3 21h18M7 9l5 3 5-3m-9 5 4 3 4-3M12 6v2',
 wind:'M2 9Q13 2 21 8 15 11 5 11M4 14q15-2 16-4-3 6-13 7M9 20l6-2-4 4',
 trap:'M2 18l10-7 10 7-10 4ZM5 15 3 6l5 4 4-8 4 8 5-4-2 9M9 17l3-2 3 2-3 2Z',
 slash:'M3 20Q20 16 21 3 15 12 3 20ZM3 14l11-9M8 3 3 8M15 21l6-6',
 blast:'M2 9l7 1-3-7 6 5 5-7-1 8 7 1-6 4 4 7-8-4-5 6 1-7-7 1 5-5Z',
 orb:'M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM2 12a10 10 0 0 1 13-9M22 12a10 10 0 0 1-13 9M3 19 21 5',
 move:'M4 11l8-8 8 8M4 17l8-8 8 8M7 21l5-5 5 5',
 curse:'M1 12Q12-1 23 12 12 25 1 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 10v4M12 2v2m-7-1 2 2m12-2-2 2'
}
function glyph(kind,size=22){
 const d=Object.hasOwn(symbols,kind)?symbols[kind]:symbols['전체']
 return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
}
function skillSigil(s){
 const t=new Set(s.tags)
 const color=t.has('냉기')?'ice':t.has('화염')?'fire':t.has('번개')?'storm':t.has('카오스')?'chaos':s.color
 const shape=[
  ['징표','mark'],['유탄','grenade'],['덫','trap'],['함성','rage'],['토템','totem'],['저주','curse'],['소환수','skull'],
  ['방패','shield'],['회오리|돌풍|바람','wind'],['포화|파편|일제|공세|화살비','volley'],['이동','move'],['탄약|탄환|볼트','bolt'],
  ['보주|구체','orb'],['화살|사격|저격','arrow'],['폭발|폭탄','blast'],['번개','spark'],['화염','fire'],['냉기','snow'],
  ['카오스|맹독|실혈','poison'],['베기|칼날|근접','slash']
 ].find(([words])=>words.split('|').some(w=>t.has(w)||s.name.includes(w)))
 return `<span class="sigil ${color}">${glyph(shape?.[1]||s.groups[0],24)}</span>`
}

// Cards are unique in the combined list. Shared gems are eligible in every matching family.
export function gemIndex(list,selected='',primary=''){
 const counts=new Map()
 for(const s of list)for(const name of new Set(s.groups)) counts.set(name,(counts.get(name)||0)+1)
 const names=[...new Set([...families,...counts.keys()])].filter(name=>counts.has(name))
 const buckets=new Map(names.map(name=>[name,new Map()]))
 let total=0
 for(const s of list){
  if(selected&&!s.groups.includes(selected))continue
  const group=selected||(s.groups.includes(primary)?primary:s.groups[0])
  const byTier=buckets.get(group)
  if(!byTier.has(s.tier))byTier.set(s.tier,[])
  byTier.get(s.tier).push(s)
  total++
 }
 const order=primary?[primary,...names.filter(n=>n!==primary)]:names
 const sections=order.filter(name=>buckets.get(name)?.size).map(name=>({
  name,rows:[...buckets.get(name)].sort(([a],[b])=>a-b)
 }))
 return {total,counts,names,sections}
}
const numerals=['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV']
export function mountGems(host,{list,current,profile,hasIntro,icon,e,match,selecting,view}){
 const find=selecting?'find':'query'
 const nav=gemIndex(list).names
 const main=current.groups[0]
 if(!nav.includes(view.group))view.group=''
 const modeNames={all:'전체 스킬',intro:'입문 가이드',saved:'즐겨찾기'}
 const choices=['',...nav]
 const label=name=>name||'전체 젬'
 const buttonAttr=selecting?'data-select':'data-detail'
 const card=s=>{
  const active=s.id===current.id,saved=profile.saved.includes(s.id)
  const meta=s.groups.length>1?s.groups.join(' · '):''
  const hint=[s.name,s.en,s.groups.join(' · '),s.tier+'등급',s.desc].join('\n')
  return `<button type="button" class="gem-tile" ${buttonAttr}="${e(s.id)}" title="${e(hint)}" ${active?'aria-current="true"':''}>
    ${skillSigil(s)}<span class="gem-caption"><b>${e(s.name)}</b>${meta?`<small>${e(meta)}</small>`:''}</span>
    ${active?`<i class="equipped" aria-label="현재 주력 스킬">${icon('check',14)}</i>`:''}${saved?`<i class="favourite" aria-label="즐겨찾기">${icon('star',13)}</i>`:''}
   </button>`
 }
 host.innerHTML=`<div class="gem-tools">
  <div class="gem-search">${icon('search',17)}<input id="${find}" type="search" placeholder="스킬 이름, 태그, 계열 검색" aria-label="${selecting?'스킬':'도감'} 검색" value="${e(view.text)}"></div>
  ${selecting?`<div class="segments">${Object.entries(modeNames).map(([id,text])=>`<button data-mode="${id}" aria-pressed="${id===view.mode}">${text}</button>`).join('')}</div>`:''}
  <span class="gem-count" aria-live="polite"></span>
 </div>
 <div class="gem-layout">
  <div class="gem-families" role="group" aria-label="무기와 스킬 계열">
   ${choices.map(name=>`<button data-family="${e(name)}" aria-pressed="${view.group===name}">${glyph(name||'전체')}<span>${e(label(name))}</span><em></em></button>`).join('')}
  </div>
  <select class="gem-mobile" id="${selecting?'type':'filter'}" aria-label="무기와 스킬 계열"></select>
  <div class="gem-results" id="${selecting?'matches':'library'}" tabindex="0" role="region" aria-label="등급별 스킬 젬"></div>
 </div>
 <div class="gem-foot">${icon('info',15)}<span>젬 새기기 분류 기준입니다. 실제 무기 제한은 젬 설명에서 확인하세요.</span></div>`
 const get=selector=>host.querySelector(selector)
 const search=get('#'+find),mobile=get('.gem-mobile'),results=get('.gem-results')
 const buttons=[...host.querySelectorAll('[data-family]')]
 function render(){
  const matches=list.filter(s=>(view.mode==='all'||(view.mode==='intro'?hasIntro(s):profile.saved.includes(s.id)))&&
    match(view.text,s.name,s.en,...s.groups,...s.tags,...(selecting?[]:[s.desc])))
  const {sections,total,counts}=gemIndex(matches,view.group,main)
  get('.gem-count').textContent=`${label(view.group)} · ${total}개`
  const count=name=>name?counts.get(name)||0:matches.length
  for(const b of buttons){
   const name=b.dataset.family
   b.setAttribute('aria-pressed',String(view.group===name))
   b.querySelector('em').textContent=count(name)
  }
  mobile.innerHTML=choices.map(name=>`<option value="${e(name)}" ${view.group===name?'selected':''}>${e(label(name))} · ${count(name)}개</option>`).join('')
  results.innerHTML=sections.map(({name,rows})=>`<section class="gem-section">
   <h3>${glyph(name,18)} ${e(name)}</h3>
   ${rows.map(([tier,gems])=>`<div class="gem-tier">
    <div class="tier-id"><span aria-hidden="true">${numerals[tier]||tier}</span><small>${tier}등급</small></div>
    <div class="tier-gems">${gems.map(card).join('')}</div>
   </div>`).join('')}
   </section>`).join('')||`<div class="no-gems"><p>${!matches.length&&view.mode==='saved'&&!view.text?'빌드 가이드에서 스킬 이름 옆 별을 눌러 저장하세요.':'조건에 맞는 스킬이 없어요.'}</p>
   <button class="muted" data-reset-gems="${matches.length?'group':'all'}">${matches.length?'전체 젬에서 보기':'필터 초기화'}</button></div>`
  results.scrollTop=0
  for(const b of host.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(view.mode===b.dataset.mode))
 }
 search.oninput=()=>{view.text=search.value;render()}
 mobile.onchange=()=>{view.group=mobile.value;render()}
 host.onclick=ev=>{
  const b=ev.target.closest('button')
  if(!b)return
  if(b.hasAttribute('data-family'))view.group=b.dataset.family
  else if(b.dataset.mode)view.mode=b.dataset.mode
  else if(b.hasAttribute('data-reset-gems')){
   view.group=''
   if(b.dataset.resetGems==='all'){
    search.value=view.text='';view.mode='all'
   }
  }else return
  render()
 }
 render()
 if(selecting)search.focus()
}
