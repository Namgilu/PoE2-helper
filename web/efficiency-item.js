import {itemStats} from './dps-mods.js'
import {calculateDPS,changePct} from './dps.js'
import {evaluate,stats} from './efficiency.js'
import {language,localize} from './locale.js'

const single=map=>Object.keys(map||{}).length===1?Object.keys(map)[0]:null
const plain=s=>s.trim().replace(/\s+/g,' ').replace(/\s*\((?:augmented|implicit|crafted|enchant|rune|강화|강화됨|증강|증강됨|고정|제작|고정 속성|각인|룬)\)$/i,'').replace(/\.$/,'')
const localKeys={phys:'localPhys',speed:'localSpeed',critInc:'localCrit'}
const keys={phys:'physInc',fire:'fireInc',cold:'coldInc',lightning:'lightningInc',chaos:'chaosInc'}
const localPercent=/^(?:(?:물리 피해|공격 속도|치명타 (?:명중 )?확률) [\d.]+% 증가|[\d.]+% increased (?:physical damage|attack speed|critical (?:hit|strike) chance))$/i
const explicitTarget=/^(공격|주문) 시 | to (?:attacks?|spells?)$/i

// Reuse the hit model's complete-line, scope-aware parser. Never infer a
// direct modifier from a conditional phrase or an isolated number in a name.
export function optionForLine(line,{skill,weapon=false}={}){
 if(!skill||typeof line!=='string'||line.length>600||/[\r\n:]/.test(line))return null
 const text=plain(line)
 if(!/\d/.test(text)||/^\d{12}/.test(text))return null
 // An unqualified flat roll on a weapon is local to the attack. On other
 // equipment we require the copy to explicitly state the roll's target.
 let probe=text
 if(weapon&&!explicitTarget.test(text)){
  if(/^(물리|화염|냉기|번개|카오스) 피해 .+ 추가$/.test(text))probe='공격 시 '+text
  else if(/^adds .+ (physical|fire|cold|lightning|chaos) damage$/i.test(text))probe=text+' to attacks'
 }
 const {applied,skipped,...mods}=itemStats(probe,skill).mods
 if(applied.length!==1||skipped.length)return null
 const name=single(mods)
 if(!name)return null
 let key=keys[name]||name,value=mods[name],max
 if(name==='added'){
  const type=single(value)
  if(!type||!skill.tags.includes('공격')||/^주문 시 | to spells?$/i.test(text))return null
  key=weapon&&type==='phys'&&!explicitTarget.test(text)?'localFlat':type+'Flat'
  ;[value,max]=value[type]
 }else if(name==='pen'){
  const type=single(value)
  if(!type)return null
  key=type+'Pen';value=value[type]
 }else if(name==='ailments'){
  const type=single(value),effect=single(value[type])
  if(!type||!['chance','magnitude'].includes(effect))return null
  key=type+(effect==='chance'?'Chance':'Magnitude');value=value[type][effect]
 }else if(name==='more'){
  if(value.length!==1)return null
  value=value[0]
 }else if(weapon&&localPercent.test(text)){
  key=localKeys[name]
 }else if(weapon&&name==='critFlat'&&!/global/i.test(text)){
  return null // Included in the weapon header, distinct from global crit.
 }
 if(!Object.hasOwn(stats,key)||stats[key].attackOnly&&!skill.tags.includes('공격'))return null
 if(!Number.isFinite(value)||value<0||value>100000||max!=null&&(!Number.isFinite(max)||value>max||max>100000))return null
 return max==null?{key,value}:{key,value,max}
}

// Reconstruct the same copied weapon with just this line removed. Keep the
// other local and global modifiers, including their interaction with this one.
// The forward simulation must reproduce the original total before we show it.
function withoutWeaponLine(model,option,lines,index,skill){
 const {key,value,max}=option
 const input={...model.input,base:{...model.input.base}}
 const reduced={...model,input}
 if(key==='localFlat'){
  const phys=input.base.phys
  if(!phys||model.localInc==null)return null
  const scale=1+model.localInc/100
  input.base.phys=[phys[0]-value*scale,phys[1]-max*scale]
  if(input.base.phys[0]<0||input.base.phys[0]>input.base.phys[1])return null
 }else if(stats[key]?.local){
  const field={localPhys:'localInc',localSpeed:'localSpeedInc',localCrit:'localCritInc'}[key]
  if(model[field]==null)return null
  reduced[field]=model[field]-value
  const ratio=1-value/(100+Number(model[field]))
  if(!(ratio>0))return null
  if(key==='localPhys'){
   if(!input.base.phys)return null
   input.base.phys=input.base.phys.map(n=>n*ratio)
  }else if(key==='localSpeed')input.rate*=ratio
  else input.crit*=ratio
 }else if(key.endsWith('Flat')&&max!=null&&!explicitTarget.test(plain(lines[index]))){
  const type=key.slice(0,-4),roll=input.base[type]
  if(!roll)return null
  input.base[type]=[roll[0]-value,roll[1]-max]
  if(input.base[type][0]<0||input.base[type][0]>input.base[type][1])return null
 }else{
  const other=itemStats(lines.filter((_,i)=>i!==index).join('\n'),skill).mods
  if(model.spell)delete other.added
  reduced.mods=[...model.mods.slice(0,-1),other]
 }
 return reduced
}

// A "less" penalty is multiplicative. Keep it separate from the positive
// rolls that can be sent to the upgrade simulator.
function damagePenalty(line,skill){
 if(!/감폭|% less /i.test(line)||line.length>600)return null
 const less=itemStats(line,skill).mods.more
 return less?.length===1&&less[0]<0&&less[0]>=-100?{key:'less',value:-less[0]}:null
}
function evaluatePenalty(model,option){
 const base=calculateDPS(model.input,model.mods,model.conditions).total
 const total=calculateDPS(model.input,[...model.mods,{more:[-option.value]}],model.conditions).total
 return {total,delta:total-base,pct:changePct(base,total)}
}

// Return generated labels and numbers only. The shortcut may keep this
// summary in memory, never copied lines, model inputs or a retained callback.
export function itemEfficiency(text,{skill,getEfficiencyModel}){
 if(!text||!skill||skill.unreviewed||!getEfficiencyModel||text.length>12000)return null
 const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 if(lines.length>150||lines.some(s=>/^(미확인|확인 불가|unidentified)$/i.test(s))||
    lines.filter(s=>/^(?:아이템 (?:종류|유형|분류)|item class)\s*:/i.test(s)).length>1)return null
 const item=itemStats(text,skill)
 if(item.incompatible)return null
 const weapon=item.isWeapon
 const start=lines.findIndex(s=>/^-{4,}$/.test(s))
 const options=[],excluded=new Set()
 for(let i=start+1;i<lines.length&&options.length<20;i++){
  const option=optionForLine(lines[i],{skill,weapon})||damagePenalty(lines[i],skill)
  if(option)options.push({option,index:i})
  else if(!skill.tags.includes('주문')&&/^(?:주문 피해 [\d.]+% 증가|[\d.]+% increased spell damage)$/i.test(plain(lines[i])))excluded.add('주문 피해')
  else if(!skill.tags.includes('공격')&&/^(?:공격 피해 [\d.]+% 증가|[\d.]+% increased attack damage)$/i.test(plain(lines[i])))excluded.add('공격 피해')
 }
 if(!options.length&&!excluded.size)return null
 let model=getEfficiencyModel(weapon?text:undefined)
 // For non-weapons, model one *additional* option on the current weapon.
 // Remove a pasted accessory first so none of its rolls can be counted twice.
 if(!weapon&&model?.itemA?.trim()&&!itemStats(model.itemA,skill).isWeapon)model=getEfficiencyModel('')
 const valid=model?.input&&!model.error&&!item.mods.skipped.some(t=>/^무기 (?:피해 범위|표기) 확인 필요/.test(t))
 const total=valid&&weapon?calculateDPS(model.input,model.mods,model.conditions).total:null
 const rows=options.map(({option,index})=>{
  const fallback={option,delta:null,pct:null}
  if(!valid)return fallback
  const base=weapon?withoutWeaponLine(model,option,lines,index,skill):model
  if(!base)return fallback
  const result=option.key==='less'?evaluatePenalty(base,option):evaluate(base,option)
  if(result.error||!Number.isFinite(result.delta))return fallback
  if(weapon&&(!Number.isFinite(total)||Math.abs(result.total-total)>1e-6*Math.max(1,total)))return fallback
  return {option,delta:result.delta,pct:result.pct}
 })
 rows.sort((a,b)=>(b.delta??-Infinity)-(a.delta??-Infinity))
 return {rows,weapon,excluded:[...excluded],example:!!model?.example}
}

const format=n=>n.toLocaleString(language(),{maximumFractionDigits:Math.abs(n)<1?4:2})
const signed=n=>(n>0?'+':'')+format(n)
const amount=opt=>format(opt.value)+(opt.max!=null?'–'+format(opt.max):stats[opt.key]?.unit==='pp'?'%p':'%')
const label=option=>option.key==='less'?'피해 감폭':stats[option.key].label

// Add a single measured effect to the existing native summary without
// evicting loss or requirement warnings from its four-line budget.
export function topItemImpact(report){
 const row=report?.rows[0]
 if(!row||report.example||!(row.delta>0))return ''
 return localize(report.weapon?'옵션 기여':'옵션 추가 시')+' · '+localize(label(row.option))+' '+amount(row.option)+' → '+signed(row.delta)+' DPS'
}

function rowMarkup(row,i,best,e,clickable){
 const {option,delta,pct}=row
 if(option.key==='less')clickable=false
 const filled=best>0&&delta>0?Math.max(1,Math.round(5*delta/best)):0
 const stars=best>0&&delta!=null?`<span aria-hidden="true" class="eff-stars">${'★'.repeat(filled)}<span>${'☆'.repeat(5-filled)}</span></span>`:''
 const tag=clickable?'button':'div'
 return `<${tag} class="eff-line" ${clickable?`data-item-opt="${i}" title="이 수치를 옵션 비교에 넣기"`:''}>
   <span><span>${e(label(option))}</span> <b>${amount(option)}</b></span>
   <span class="eff-number">${stars}${delta==null?'<small>계산 보류</small>':`<b class="${delta<0?'loss':delta>0?'gain':''}">${signed(delta)} DPS${pct==null?'':' ('+signed(pct)+'%)'}</b>`}</span>
  </${tag}>`
}

export function renderItemEfficiency(host,report,{e,openEfficiency}){
 if(!report){host.replaceChildren();return}
 const {rows,weapon,example}=report
 const best=rows[0]?.delta
 host.innerHTML=`<div class="eff-item">
   <div class="footrow"><strong>옵션별 예상 DPS</strong>${openEfficiency?'<button class="subtle" data-item-opt>옵션 효율 분석</button>':''}</div>
   ${example?'<small class="eff-warning">연습 수치가 포함된 예시입니다.</small>':''}
   ${rows.length?`<small>${weapon?'이 무기에서 해당 옵션만 뺐을 때와 비교했습니다.':'DPS 기준 장비에 옵션을 하나씩 더한 값입니다. 교체 시 손실은 별도로 확인하세요.'}</small>`:''}
   ${rows.map((row,i)=>rowMarkup(row,i,best,e,!!openEfficiency)).join('')}
   ${report.excluded.map(name=>`<div class="eff-line"><span>${e(name)}</span><small>현재 스킬 계산에서 제외</small></div>`).join('')}
   ${best>0?'<small>별은 이 아이템에서 계산한 가장 큰 상승량을 5개로 봅니다. 옵션별 결과는 합산하지 마세요.</small>':''}
   ${rows.some(r=>r.delta==null)?'<small class="eff-warning">기준 피해나 무기 자체 증가율을 확인할 수 없는 옵션은 계산하지 않습니다.</small>':''}
   ${openEfficiency&&rows.some(r=>r.option.key!=='less')?'<small>옵션을 누르면 해당 수치로 추가 효과를 비교할 수 있습니다.</small>':''}
  </div>`
 for(const btn of host.querySelectorAll('[data-item-opt]')){
  btn.onclick=()=>openEfficiency(rows[btn.dataset.itemOpt]?.option)
 }
}

export function mountItemEfficiency(host,{current,candidate,...ctx}){
 if(!host)return
 const reports=[current,candidate].map(text=>itemEfficiency(text,ctx))
 if(!reports.some(Boolean)){host.replaceChildren();return}
 host.innerHTML=`<div class="eff-item-pair">${reports.map((r,i)=>r?`<div><small>${i?'교체 후보':'현재 장비'}</small><div data-item-values="${i}"></div></div>`:'').join('')}</div>`
 for(const el of host.querySelectorAll('[data-item-values]'))renderItemEfficiency(el,reports[el.dataset.itemValues],ctx)
}
