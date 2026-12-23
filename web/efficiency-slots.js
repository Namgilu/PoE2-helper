import {gearPlan,diagnoseGear,defenses} from './gear-plan.js'
import {quickEquipment} from './gear-ui.js'
import {uniqueFor} from './planner.js'
import {uniqueSkillLinks} from './unique-skills.js'
import {language} from './locale.js'
import {evaluate,stats} from './efficiency.js'
import {calculateDPS,changePct} from './dps.js'
import {optionForLine} from './efficiency-item.js'

const utility=new Set(['IncreasedLife','IncreasedMana','BaseSpirit','MovementVelocity','FireResistance','ColdResistance','LightningResistance','ChaosResistance','AllResistances','Strength','Dexterity','Intelligence','AllAttributes','BaseLocalDefences','IncreasedAccuracy','IncreaseSocketedGemLevel'])
const weapons=new Set(['활','창','쇠뇌','육척봉','부적','단검','덫','한손 철퇴','양손 철퇴','한손 검','양손 검','마법봉','지팡이','셉터'])
const fmt=x=>x.toLocaleString(language(),{maximumFractionDigits:3})
const signed=x=>(x>0?'+':'')+fmt(x)
const amount=o=>o.max!=null?o.value+'–'+o.max:o.value+(stats[o.key].unit==='flat'?'':'%')
const rolls={low:'낮은 수치',mid:'중간 수치',high:'높은 수치'}

// Each parenthesized pair is a separate roll, including the minimum and
// maximum of flat damage. Never average the two endpoints of a damage range.
export function fixedRoll(text,roll='mid'){
 return text.replace(/\((-?\d+(?:\.\d+)?)[—–-](-?\d+(?:\.\d+)?)\)/g,(_,a,b)=>{
  if(roll==='low')return Math.min(+a,+b)
  if(roll==='high')return Math.max(+a,+b)
  const scale=10**Math.max(...[a,b].map(s=>s.split('.')[1]?.length||0))
  return Math.round((Number(a)+Number(b))*scale/2)/scale
 })
}

function trial(model,line,weapon,roll){
 const option=optionForLine(fixedRoll(line,roll),{skill:model.skill,weapon})
 if(!option||!Object.hasOwn(stats,option.key))return null
 const value=evaluate(model,option)
 if(value.error||!Number.isFinite(value.pct)||!Number.isFinite(value.delta))return null
 return {option,...value}
}

// These are independent additions to the same baseline. Comparing one option
// at a time avoids creating fictional items with mutually exclusive tiers.
export function slotReport(ctx,equipment,selection={}){
 const {data,skill,b,profile,model}=ctx
 const {settings={},status={}}=equipment
 const limits={...settings.limits,...selection.limits}
 const slots=gearPlan({data,skill,role:profile.role,level:profile.level,branch:b.branch,weapon:b.weapon,focus:b.focus,lockedUnique:profile.lockedUnique},{...settings,limits},status)
 const slot=slots.find(v=>v.id===selection.slot)||slots[0]
 const limit=limits[slot.id]||''
 const roll=Object.hasOwn(rolls,selection.roll)?selection.roll:'mid'
 const valid=!limit||Number.isInteger(+limit)&&+limit>=1&&+limit<=100
 const ready=!!model?.input&&!model.error&&model.skill?.id===skill.id
 const gaps=diagnoseGear(status).filter(s=>s.gap>0)
 const tiers=new Map()
 if(valid&&ready)for(const m of slot.rows){
  if(limit&&m.level>+limit)continue
  // Exclude multi-stat hybrids, ally stats, conditional text etc. The
  // shared parser recognizes complete modifiers, not matching substrings.
  const result=trial(model,m.text,slot.id==='main',roll)
  if(!result||result.delta<=0)continue
  const prev=tiers.get(m.family)
  if(!prev||prev.delta<result.delta||prev.delta===result.delta&&prev.level>m.level)
   tiers.set(m.family,{...m,...result})
 }
 const ranked=[...tiers.values()].sort((a,b)=>b.delta-a.delta||a.level-b.level)
 const fallback=valid?[...slot.required,...slot.optional].filter(m=>utility.has(m.family)&&(!limit||m.level<=+limit)):[]
 return {slots,slot,limit,roll,gaps,valid,ready,ranked,fallback}
}

export function mountSlots(host,ctx){
 const {e,icon,onPick,slotState:state={}}=ctx
 const equipment=quickEquipment()
 const report=()=>slotReport(ctx,equipment,state)
 const initial=report()
 const {slots,slot,roll,limit}=initial
 host.innerHTML=`<div class="es-wrap">
  <div class="es-head"><h2>${icon('shield',20)} 부위별 옵션 순위</h2>
   <div class="es-fields">
    <label>아이템 레벨 상한<input type="number" min="1" max="100" step="1" placeholder="전체" data-es-limit value="${e(limit)}"></label>
    <label>옵션 범위<select data-es-roll>${Object.entries(rolls).map(([k,s])=>`<option value="${k}" ${k===roll?'selected':''}>${s}</option>`).join('')}</select></label>
   </div>
  </div>
  <div class="es-slots" role="group" aria-label="장비 부위 선택">${slots.map(s=>`<button data-es-slot="${e(s.id)}" aria-pressed="${slot.id===s.id}">${e(s.title)}${s.lockedItem?'<span class="gear-pin">고정 중</span>':''}</button>`).join('')}</div>
  <div data-es-results aria-live="polite"></div>
  <small>같은 기준에 일반 옵션을 하나씩 더한 예상치입니다. 실제 교체 시 잃는 옵션과 제작 가능 여부도 확인하세요.</small>
  <small>부위별 레벨 상한과 방어구 유형은 장비 추천·진단에서 가져옵니다. 여기서 바꾼 상한은 이 분석에만 적용됩니다.</small>
 </div>`
 const $=s=>host.querySelector(s)
 const level=$('[data-es-limit]')
 const source=m=>`<small>${m.kind===1?'접두어':'접미어'} · iLv. ${m.level}+</small>`
 function update(result=report()){
  const {ranked,fallback,ready,valid,slot,gaps}=result
  level.disabled=$('[data-es-roll]').disabled=!!slot.lockedItem
  if(slot.lockedItem){
   $('[data-es-results]').innerHTML=`<div class="es-title"><h3>고정한 고유 아이템</h3><button data-detail="${e(slot.lockedItem.id)}">${e(slot.lockedItem.name)}</button></div><p>현재 빌드에서 고정을 해제한 뒤 비교하세요.</p>`
   return
  }
  if(!valid||!level.validity.valid){
   $('[data-es-results]').innerHTML='<p class="es-alert">아이템 레벨은 1~100의 정수로 입력하거나 비워 두세요.</p>'
   return
  }
  const rows=ranked.slice(0,3)
  const needs=gaps.map(g=>`<span>${e(g.name)} <b>−${fmt(g.gap)}${g.unit}</b></span>`).join('')
  const empty=!slot.rows.length?'해당 부위에 등록된 일반 옵션이 없습니다.':!ready?'DPS 기준을 입력하면 피해 옵션의 순위를 볼 수 있습니다.':'현재 조건에서 DPS 증가를 계산할 수 있는 일반 옵션이 없습니다.'
  $('[data-es-results]').innerHTML=`${needs?`<div class="es-gaps"><strong>목표까지 부족한 수치</strong>${needs}</div>`:''}
   <div class="es-title"><h3>${e(slot.title)}</h3>${slot.def?`<small>${e(defenses[slot.def])}</small>`:''}<small>예상 DPS 증가량 순</small></div>
   ${rows.map((m,i)=>`<div class="es-row">
    <b>${i+1}</b>
    <div><strong>${e(m.text)}</strong>${source(m)}</div>
    <div class="es-change"><strong>${signed(m.pct)}%</strong><small>DPS ${signed(m.delta)}</small></div>
    <button class="muted" data-es-pick="${i}"><span>B에 넣기</span>${e(amount(m.option))}</button>
   </div>`).join('')||`<p class="note">${empty}</p>`}
   ${fallback.length?`<div class="es-support"><small>함께 확인할 옵션</small>${fallback.slice(0,3).map(m=>`<span class="${m.score>=140?'es-alert':''}">${e(m.text)}${source(m)}</span>`).join('')}</div>`:''}`
  for(const btn of host.querySelectorAll('[data-es-pick]'))btn.onclick=()=>onPick({...rows[+btn.dataset.esPick].option})
 }
 for(const btn of host.querySelectorAll('[data-es-slot]'))btn.onclick=()=>{
  const id=btn.dataset.esSlot
  state.slot=id
  for(const other of host.querySelectorAll('[data-es-slot]'))other.setAttribute('aria-pressed',String(btn===other))
  level.value=state.limits?.[id]??equipment.settings?.limits?.[id]??''
  update()
 }
 level.oninput=()=>{
  state.limits??={}
  state.limits[state.slot||slot.id]=level.value
  update()
 }
 $('[data-es-roll]').onchange=ev=>{state.roll=ev.target.value;update()}
 update(initial)
}

// A less-damage line is a multiplier, not negative increased damage.
function attackPenalty(model,line){
 const match=fixedRoll(line).match(/^공격 피해 (\d+)% 감폭$/)
 if(!model.attack||!match||+match[1]>100)return null
 const base=calculateDPS(model.input,model.mods,model.conditions)
 const result=calculateDPS(model.input,[...(model.mods||[]),{more:[-Number(match[1])]}],model.conditions)
 const pct=changePct(base.total,result.total)
 return pct==null?null:{pct,delta:result.total-base.total}
}

// Only link individually recognized effects to the selected active gem.
// This is not a complete substitute for comparing two copied items.
export function uniqueEfficiency(model,item,e){
 if(!model?.input||model.error||!model.skill||!item?.type||item.partial||item.unreviewed||
    item.stats.some(l=>l.includes('(Hidden)'))||uniqueFor(model.input.itemA||'',[item]))return ''
 const rows=[]
 for(const link of uniqueSkillLinks({skills:[model.skill]},item)){
  if(!link.skills.length)continue
  const effect=link.downside?attackPenalty(model,link.line):trial(model,link.line,weapons.has(item.group),'mid')
  if(!effect)continue
  rows.push(`<div><span>${e(link.line)}</span><b class="${effect.delta<0?'es-alert':''}">${signed(effect.pct)}%</b></div>`)
 }
 if(!rows.length)return ''
 return `<details class="es-unique"><summary>옵션별 예상 DPS 변화</summary>
   ${model.example?'<small class="es-alert">연습 무기 기준</small>':''}
   ${rows.join('')}
   <small>계산 가능한 옵션만 중간 수치로 하나씩 더했습니다. 수치들을 합산하거나 장비 전체의 교체 효과로 해석하지 마세요.</small>
  </details>`
}
