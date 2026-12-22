// Offline rules read the same catalog as the UI. A new validated catalog
// object gets new graphs and new matches, including class-specific overrides.
import {graphFor,hasGuide,steps} from './guide.js'
import {ascGraph} from './ascendancy.js'
import {allow} from './optimizer.js'

const charges={Frenzy:'격분',Power:'권능',Endurance:'인내'}
const elements={Fire:'화염',Cold:'냉기',Lightning:'번개'}
const chargeName=k=>charges[k]+' 충전'
const catalogs=new WeakMap()

function indexes(data){
 if(!catalogs.has(data)){
  catalogs.set(data,{
   skills:Object.fromEntries(data.skills.map(s=>[s.id,s])),
   trees:new Map(),branches:new Map()
  })
 }
 return catalogs.get(data)
}
export function profileFor(skill,weapon){
 const {desc,tags,groups}=skill
 const lines=(skill.facts||[]).filter(line=>!line.includes('젬 20레벨 예시'))
 // Internal effect IDs such as ShieldChargePlayer and ShockwavePlayer
 // are labels, not charge or ailment mechanics.
 const facts=lines.map(x=>x.split(' · ').at(-1)).join('\n')
 const keys=new Set(tags)
 const family=groups.includes(weapon)?weapon:groups[0]
 const consumes=[],generates=[]
 for(const en of Object.keys(charges)){
  const label=chargeName(en)
  const spends=new RegExp(label+'[^.]{0,19}(?:소모|소진)').test(desc)||
   new RegExp('(?:Consum(?:e|es|ing)[^\\n]{0,26}'+en+' Charges?|'+en+' Charges? (?:was )?Consumed|Requires \\d+ '+en+' Charge)','i').test(facts)||
   desc.includes('권능 또는 인내 충전')&&en==='Power'
  const gains=new RegExp(label+'[^.]{0,13}(?:획득|얻|부여)').test(desc)||
   new RegExp('(?:grant|gain) (?:an? |\\d+ )?'+en+' Charge','i').test(facts.replace(/cannot gain/gi,''))
  if(spends||gains)keys.add(label)
  if(spends){keys.add(label+' 소모');consumes.push(label)}
  if(gains){keys.add(label+' 획득');generates.push(label)}
 }
 for(const [name,ko,en] of [
  ['중독',/중독|독성 폭발/,/\bPoison(?:s|ed|ing)?\b/i],
  ['출혈',/출혈|혈액상실/,/\bBleeding\b/i],
  ['방어구 파괴',/방어구.{0,10}파괴|방어도를 약화/,/Armour Break|Armour Broken|Breaks? Armour/i],
  ['감전',/감전/,/\bShock(?:s|ed)?\b/i],
  ['전기 처형',/전기 처형/,/Electrocut/i],
  ['동결',/동결/,/Freeze|Frozen/i],
  ['냉각',/냉각/,/Chill/i],
  ['점화',/점화/,/Ignit/i],
  ['기절',/기절/,/Stun/i],
  ['고정',/고정시|고정된|고정 상태|적을 고정하/,/\bPin(?:ned)?\b/i],
  ['기폭',/기폭 스킬|기폭 장치|기폭되|기폭하/,/Detonator/i],
  ['지속 피해',/지속 (?:카오스 |물리 |화염 |냉기 |번개 )?피해/,/Damage over Time/i],
  ['치명타',/치명타/,/Critical Hit/i],
  ['시신',/시신|(?:^|\s)사체/,/Corpse/i],
  ['과성장',/과성장/,/Overgrow/i],
  ['격노',/격노/,/\bRage\b/i],
  ['연계',/연계가|연계를/,/\bCombo\b/i],
  ['꿰뚫기',/꿰뚫기/,/Impale/i],
  ['영광',/영광/,/Glory/i],
  ['은신',/매복|은신/,/Stealth|Ambush/i],
  ['원소 주입',/주입/,/Infus(?:ed|ion)/i]
 ])if(ko.test(desc)||en.test(facts))keys.add(name)
 if(skill.costs?.['정신력 점유'])keys.add('정신력 점유')
 return {skill,keys,family,facts,lines,consumes,generates}
}

// These templates match complete stat lines, including "more" vs "increased".
// Never promote a level-20 example or a secondary skill stat to a global value.
const factRules=[
 [/^Requires (\d+) (Frenzy|Power|Endurance) Charges? to use(?: this Skill)?$/i,(_,n,k)=>`사용하려면 ${chargeName(k)} ${n}개가 필요합니다.`],
 [/^You cannot gain (Frenzy|Power|Endurance) Charges while using this Skill$/,(_,k)=>`이 스킬 사용 중에는 ${chargeName(k)}을 얻을 수 없습니다.`],
 [/^(\d+)% more Damage per (Frenzy|Power|Endurance) Charge Consumed$/i,(_,n,k)=>`소모한 ${chargeName(k)} 하나당 피해 ${n}% 증폭`],
 [/^(\d+)% more Damage if an? (Frenzy|Power|Endurance) Charge was Consumed$/i,(_,n,k)=>`${chargeName(k)}을 소모한 경우 피해 ${n}% 증폭`],
 [/^Chains (\d+) times per (Frenzy|Power|Endurance) Charge Consumed$/i,(_,n,k)=>`소모한 ${chargeName(k)} 하나당 ${n}회 연쇄`],
 [/^Fires (\d+) Projectiles per (Frenzy|Power|Endurance) Charge Consumed$/i,(_,n,k)=>`소모한 ${chargeName(k)} 하나당 투사체 ${n}개 발사`],
 [/^Teleports and Strikes (\d+) additional times per Power Charge, with (\d+)% more Attack Speed$/,(_,n,m)=>`권능 충전 하나당 순간이동과 타격 ${n}회 추가, 공격 속도 ${m}% 증폭`],
 [/^Fires (\d+)% more Arrows if a Frenzy Charge was consumed$/,(_,n)=>`격분 충전 소모 시 발사하는 화살 수 ${n}% 증폭`],
 [/^Empowered Attacks Repeat \+(\d+) times, and a further \+(\d+) time per Frenzy Charge consumed$/,(_,n,m)=>`강화된 공격이 ${n}회 추가 반복되고 소모한 격분 충전 하나당 ${m}회 더 반복됩니다.`],
 [/^Repeats deal (\d+)% less Damage$/,(_,n)=>`반복 공격의 피해는 ${n}% 감폭됩니다.`],
 [/^Requires (\d+) Combo to use$/,(_,n)=>`먼저 다른 스킬로 적을 타격해 연계 ${n}회를 쌓으세요.`],
 [/^Consumes all Endurance Charges to increase Warcry duration by (\d+)% per charge$/,(_,n)=>`인내 충전을 모두 소모해 하나당 함성 지속시간 ${n}% 증가`],
 [/^Poison damage taken grants up to ([\d.]+)% more damage$/i,(_,n)=>`대상이 받은 중독 피해에 따라 농포 피해 최대 ${n}% 증폭. 최대치가 항상 적용되지는 않아요.`],
 [/^Poison damage taken adds up to ([\d.]+) metres to explosion radius$/i,(_,n)=>`대상이 받은 중독 피해에 따라 폭발 반경 최대 ${n}m 추가`],
 [/^(\d+)% more damage when Overgrown$/i,(_,n)=>`과성장 상태에서 피해 ${n}% 증폭`],
 [/^(\d+)% more damage when (Fire|Cold|Lightning) Infused$/i,(_,n,k)=>`${elements[k]} 주입 시 피해 ${n}% 증폭`],
 [/^Chains (\d+) additional times when (Fire|Cold|Lightning) Infused$/,(_,n,k)=>`${elements[k]} 주입 시 ${n}회 추가 연쇄`],
 [/^(\d+)% more damage when detonated by a Detonator$/i,(_,n)=>`기폭 장치 스킬로 폭발시키면 피해 ${n}% 증폭`],
 [/^(\d+)% more damage with Hits per (\d+)% Shock Effect on Enemy$/i,(_,n,m)=>`적에게 걸린 감전 효과 ${m}%당 명중 피해 ${n}% 증폭`],
 [/^Debuff deals (\d+)% more Damage for each time it has spread, up to (\d+)%$/,(_,n,m)=>`퍼질 때마다 디버프 피해 ${n}% 증폭, 최대 ${m}% 증폭`],
 [/^Modifiers to Spell Damage apply to Debuff's Damage over Time$/,()=>'주문 피해 속성이 이 디버프의 지속 피해에도 적용됩니다.'],
 [/^Modifiers to Projectile Damage apply to this Skill's Damage Over Time effect$/i,()=>'투사체 피해 속성이 이 스킬의 지속 피해에도 적용됩니다.'],
 [/^Number of Projectiles cannot be modified$/,()=>'이 효과의 투사체 수는 바꿀 수 없습니다.'],
 [/^Cannot inflict Bleeding$/,()=>'이 효과로는 출혈을 유발할 수 없어요.'],
 [/^Cannot Shock$/,()=>'이 효과로는 감전을 유발할 수 없어요.'],
 [/^Cannot Ignite$/,()=>'이 효과는 점화를 유발할 수 없어요. 점화된 대상이 필요하면 다른 스킬로 준비하세요.'],
 [/^Cannot cause Stun Buildup$/,()=>'이 효과는 기절을 축적하지 못합니다. 다른 스킬로 기절을 준비하세요.'],
 [/^Cannot inflict Freeze, Shock or Ignite$/,()=>'이 효과로는 동결, 감전, 점화를 유발하지 못합니다. 다른 스킬로 상태 이상을 준비하세요.'],
 [/^Cannot cause Freeze buildup or inflict Chill$/i,()=>'이 효과는 동결을 축적하거나 냉각을 유발하지 못합니다.'],
 [/^Cannot gain Rage while using this Skill$/,()=>'이 스킬 사용 중에는 격노를 획득할 수 없어요.'],
 [/^Cannot Impale$/,()=>'이 효과는 꿰뚫기를 부여하지 못합니다. 다른 스킬로 먼저 꿰뚫기를 준비하세요.'],
 [/^Cannot Chain$/,()=>'이 효과는 연쇄되지 않습니다. 다른 효과의 연쇄 조건과 구분하세요.'],
 [/^Cannot Pierce$/,()=>'이 효과는 관통할 수 없습니다.'],
 [/^Cannot cause Freeze Buildup$/,()=>'이 효과는 동결을 축적할 수 없어요.'],
 [/^Cannot be Empowered by Warcries$/,()=>'함성으로 강화할 수 없어요.'],
 [/^Does not Hit, but Poisons targets as though Hitting them$/,()=>'이 효과는 명중하지 않지만 명중한 것처럼 대상을 중독시킵니다.'],
 [/^(\d+)% more chance to Shock$/,(_,n)=>`감전 확률 ${n}% 증폭. 감전이 보장된다는 뜻은 아니에요.`],
 [/^(\d+)% more Freeze Buildup$/,(_,n)=>`동결 축적 ${n}% 증폭`],
 [/^(\d+)% chance to Poison on Hit$/,(_,n)=>`명중 시 중독 확률 ${n}%`],
 [/^Inflicts Bleeding$/,()=>'출혈 유발'],
 [/^Detonation Time is ([\d.]+) seconds$/,(_,n)=>`기폭 시간 ${n}초`],
 [/^Totem duration is ([\d.]+) seconds$/,(_,n)=>`토템 지속시간 ${n}초`],
 [/^Limit (\d+) Totems?$/,(_,n)=>`토템 한도 ${n}개`],
 [/^Fires (\d+) (Arrows|Projectiles)$/,(_,n,kind)=>`${kind==='Arrows'?'화살':'투사체'} ${n}개 발사`]
]
function factsOf(lines){
 const seen=new Set(),rows=[]
 for(const evidence of lines){
  const text=evidence.split(' · ').at(-1)
  if(seen.has(text))continue
  for(const [priority,[pattern,render]] of factRules.entries()){
   const match=text.match(pattern)
   if(!match)continue
   seen.add(text)
   const title=priority<2?'사용 제한':evidence.includes(' · ')?'세부 효과 · 적용 대상 확인':'세부 효과'
   rows.push({priority,title,text:render(...match),evidence})
   break
  }
 }
 return rows.sort((a,b)=>a.priority-b.priority).slice(0,3).map(({title,text,evidence})=>({title,text,evidence}))
}

function conditionRows(index,p){
 const {skill,consumes,generates,lines}=p
 const parts=skill.desc.split(/(?<=\.)\s+/).filter(Boolean)
 const overview=parts[0]||skill.name
 const warnings=[],instructions=[]
 const add=(title,text,evidence)=>{
  if(text&&evidence&&!instructions.some(r=>r.text===text))instructions.push({title,text,evidence})
 }
 const volatile=skill.unreviewed
 if(volatile)warnings.push('젬 정보가 변경되어 기존 공략을 보류했습니다. 현재 설명과 효과 문구로만 추린 후보입니다.')
 if(!lines.length)warnings.push('이 젬의 레벨 공통 세부 효과 수치가 없어 기본 설명과 태그를 사용했습니다.')
 if(consumes.length){
  const source=parts.find(t=>consumes.some(label=>t.includes(label)))||lines.find(t=>/Consum|Requires/.test(t))
  const condition=consumes.join(' 또는 ')
  add('충전 준비',`${condition}을 얻을 방법을 먼저 정하세요. 최대치만 높여서는 충전이 생기지 않습니다.`,source)
  if(skill.id==='Spiral_Volley'&&!volatile&&skill.desc.includes('한 번씩만 명중'))warnings.push('같은 적에게는 한 번만 명중합니다. 보스 한 명에 대한 피해를 화살 수만큼 곱하지 마세요.')
 }
 if(generates.length&&!consumes.length){
  const source=parts.find(t=>generates.some(label=>t.includes(label)))
  add('충전 획득 조건',source,source)
 }
 if(skill.id==='Spiral_Volley'&&!volatile){
  const charge=parts.find(t=>t.includes('격분 충전'))
  add('충전 소모',charge,charge)
 }else if(hasGuide(skill,index.skills)){
  for(const [title,text] of steps(skill,index.skills))add(title,text,skill.desc)
 }else{
  // Retain the complete condition and consequence in the original sentence.
  const important=parts.filter((t,i)=>i>0||parts.length===1)
  for(const t of important){
   const title=/수 없|하지 않|않습니다|면역|제외/.test(t)?'제한 사항':
    /소모|소진|제거/.test(t)?'소모와 효과':/조건|경우|동안|때|가능|면|명중 시|활성화 시/.test(t)?'발동 조건':'추가 효과'
   add(title,t,t)
  }
 }
 if(skill.costs?.['정신력 점유']){
  const costs=skill.costs['정신력 점유']
  const start=costs.findIndex(x=>x>0)
  if(start>=0)add('정신력 확보','현재 젬 레벨과 소환할 수에 맞춰 남은 정신력을 확인하세요.',`젬 ${start+1}레벨 기준 기본 정신력 점유 ${costs[start]}`)
 }
 if(skill.id==='Toxic_Domain'&&!volatile)warnings.push('투사체는 농포를 붙이는 조건입니다. 투사체 피해 증가를 농포의 범위 폭발에 다시 더하지 마세요.')
 if(skill.id==='Shockchain_Arrow'&&!volatile)warnings.push('감전과 전기 처형은 서로 다른 상태입니다. 감전 소모 여부를 따로 확인하세요.')
 if(skill.id==='Gas_Arrow'&&!volatile)warnings.push('가스 구름의 중독과 기폭 시 화염 폭발은 강화 기준이 다릅니다.')
 if(p.keys.has('소환수'))warnings.push('소환수에게 적용된다고 명시된 효과를 확인하세요. 플레이어의 피해 증가가 소환수에 그대로 적용되지는 않아요.')
 if(p.keys.has('징표')&&/소모/.test(skill.desc))warnings.push('징표가 소모되면 다음 발동을 위해 다시 걸어야 합니다.')
 if(!instructions.length)add('사용 조건 확인',overview,overview)
 return {overview,conditions:[...instructions,...factsOf(lines)],warnings}
}

// Each primer has a source skill and a prerequisite. Unrelated weapon
// families are labelled explicitly. No routine ever executes these actions.
function links(index,p,boss){
 const {skill,keys,consumes,generates,family,facts}=p
 const {id,desc}=skill
 if(skill.unreviewed)return []
 const has=k=>keys.has(k)
 const list=[]
 function add(target,reason,priority=60,guard){
  const t=index.skills[target]
  if(!t||t.unreviewed||target===id||list.some(x=>x.id===target))return
  if(guard&&!guard.test(t.desc+' '+(t.facts||[]).join(' ')))return
  const cross=!t.groups.includes(family)
  const note=cross?` · ${t.groups.join('/')} 계열, 장비와 사용 조건 확인`:''
  list.push({id:target,reason:reason+note,evidence:t.desc,score:priority+(cross?0:6)})
 }
 if(consumes.includes('격분 충전')){
  add('Snipers_Mark','징표를 먼저 걸고 대상에게 치명타를 적중시켜 격분 충전을 얻으세요. 그다음 주력 스킬로 소모합니다.',100,/치명타.*격분 충전/)
  if(family==='창'){
   add('Disengage','흘려보내기 디버프를 소모하는 명중으로 격분 충전을 얻습니다.',101,/흘려보내기.*격분 충전/)
   if(!boss)add('Cull_The_Weak','마무리 타격으로 적을 처치할 때 격분 충전을 얻습니다. 처치할 적이 필요해요.',90,/처치.*격분 충전/)
  }
  if(family==='검'){
   add('Engage','흘려보낸 적을 맞혀 디버프를 소모하면 격분 충전을 얻습니다.',101,/흘려보낸.*격분 충전/)
   if(!boss)add('Rending_Dash','질주로 처치할 적이 있을 때 격분 충전을 얻습니다.',90,/죽은 적.*격분 충전/)
  }
 }
 if(consumes.includes('권능 충전')){
  if(family==='육척봉'){
   add('Siphoning_Strike','먼저 감전을 유발한 뒤 이 타격으로 감전을 소모해 권능 충전을 얻으세요.',103,/감전.*권능 충전/)
   add('Storm_Wave','감전 확률이 증폭되는 공격으로 감전을 준비한 뒤, 감전을 소모하는 타격을 이어갈 수 있어요.',94,/chance to Shock/)
   if(!boss)add('Killing_Palm','마무리 타격으로 적을 처치하면 권능 충전을 얻습니다. 다른 적이 없는 보스전에서는 어렵습니다.',97,/처치.*권능 충전/)
  }
  if(family==='원시')add('Devour','와이번으로 시신을 먹거나 마무리 타격이 가능한 적을 집어삼키면 권능 충전을 얻습니다.',100,/권능 충전/)
  add('Profane_Ritual','시신을 지정한 뒤 의식이 끝나면 권능 충전을 얻습니다. 시신이 없는 전투에는 다른 방법이 필요해요.',90,/시신.*권능 충전/)
 }
 if(consumes.includes('인내 충전'))add('Boneshatter','기절을 축적한 뒤 기절 준비가 된 적을 이 타격으로 강력 기절시켜 인내 충전을 얻습니다.',94,/기절.*인내 충전/)
 if(generates.includes('격분 충전')){
  if(family==='활')add('Spiral_Volley','격분 충전을 획득한 뒤 이 활 공격으로 소모해 피해와 연쇄를 강화하세요.',85,/격분 충전.*소모/)
  if(family==='검')add('Eviscerate','모은 격분 충전으로 연속 타격을 준비하세요. 타격 중에는 격분 충전을 새로 얻지 못합니다.',84,/격분 충전/)
  if(family==='창')add('Lightning_Spear','모은 격분 충전을 소모해 번개 창의 명중 시 분열을 노리세요.',85,/격분 충전/)
 }
 if(generates.includes('권능 충전')&&family==='육척봉')add('Falling_Thunder','모은 권능 충전으로 이 공격의 투사체 발사를 강화합니다.',80,/권능 충전/)
 if(generates.includes('권능 충전')&&family==='원시')add('Flame_Breath','권능 충전을 얻은 뒤 화염 숨결로 소모해 번개 피해를 추가하세요.',84,/권능 충전/)
 if(hasGuide(skill,index.skills)){
  const [, [,body,ref]]=steps(skill,index.skills)
  if(ref)add(ref,body,88)
 }
 if(/냉기 주입을 소모|세 가지 유형의 원소 주입/.test(desc))add('Frost_Bomb','보주가 만료될 때 생기는 냉기 주입을 확보한 뒤 주력 스킬을 쓰세요.',85,/냉기 주입/)
 if(/번개 주입을 소모|세 가지 유형의 원소 주입/.test(desc))add('Orb_of_Storms','보주가 만료되면 번개 주입 잔류물을 챙겨 다음 시전을 강화하세요.',85,/번개 주입/)
 if(/화염 주입을 소모|세 가지 유형의 원소 주입/.test(desc))add('Living_Bomb','화염의 씨앗이 폭발하면 화염 주입 잔류물을 챙긴 뒤 주력 스킬을 사용하세요.',85,/화염 주입/)
 if(/감전(?:된|을 소모| 상태)|번개 상태 이상|감전, 점화/.test(desc)||/Consume Shock/.test(facts)){
  if(family==='활')add('Stormcaller_Arrow','지연 후 떨어지는 번개로 감전을 먼저 노리세요.',85,/감전/)
  if(family==='육척봉')add('Storm_Wave','감전 확률이 증폭된 공격입니다. 실제로 감전이 걸린 것을 보고 이어가세요.',85,/chance to Shock/)
  if(family==='석궁')add('Galvanic_Rounds','감전 확률이 증폭된 탄약으로 감전을 노린 뒤 탄약을 전환하세요.',85,/chance to Shock/)
  if(family==='검')add('Charged_Slash','감전 확률이 증폭된 공격으로 감전을 노릴 수 있습니다.',85,/chance to Shock/)
  if(family==='원소')add('Arc','연쇄 번개를 적중시켜 감전을 노리세요. 감전이 걸려야 조건이 충족됩니다.',84,/Shock/)
 }
 if(/동결(?:된|을 소모| 상태|되면)|동결, 감전|냉각되거나/.test(desc)||/Consume[s]? Freeze/.test(facts)){
  if(family==='석궁')add('Permafrost_Bolts','먼저 동결을 축적해 적을 얼린 뒤 탄약을 전환하세요.',85,/동결/)
  else if(family==='활')add('Escape_Shot','가까운 적에게 동결을 노린 뒤 사격하세요. 냉각만으로 동결 조건을 채울 수는 없어요.',85,/동결/)
  else if(family==='단검 및 덫')add('Freezing_Trap','덫의 격발과 추가 폭발로 동결을 노립니다.',85,/동결/)
  else if(family==='육척봉')add('Ice_Strike','냉기 타격으로 동결을 노린 뒤 주력 스킬을 사용하세요.',85,/Cold/)
  else add('Frost_Wall','결정 폭발의 동결 축적을 활용하세요. 동결이 걸렸는지 확인하고 이어갑니다.',76,/Freeze Buildup/)
 }
 if(/전기 처형되면/.test(desc))add('Electrocuting_Arrow','화살을 꽂고 번개 피해로 전기 처형을 축적하세요. 감전만으로는 부족합니다.',88,/전기 처형/)
 if(/방어구가 완전히 파괴/.test(desc)){
  if(family==='석궁')add('Armour_Piercing_Rounds','이 탄약으로 방어구를 완전히 파괴한 뒤 주력 탄약을 사용하세요.',87,/방어구를 파괴/)
  else add('Armour_Breaker','먼저 방어도를 약화시키고 완전히 파괴된 것을 확인한 뒤 사용하세요.',87,/방어도/)
 }
 if(/기폭 (장치|스킬)/.test(desc)){
  if(family==='활')add('Detonating_Arrow','최대 단계까지 집중을 유지해 폭발로 기폭하세요.',88,/기폭/)
  if(family==='단검 및 덫')add('Fire_Trap','기폭 장치 태그가 있는 덫의 폭발이 겹치도록 배치하세요.',82,/폭발|화염/)
  if(family==='창')add('Thunderous_Leap','기폭 장치 태그가 있는 도약의 타격을 겹쳐 보세요.',82,/도약/)
 }
 if(has('유탄')||id==='Stormblast_Bolts')add('Explosive_Shot','볼트의 폭발을 유탄 또는 설치한 볼트에 겹쳐 기폭을 노리세요.',86,/폭발/)
 if(has('식물')&&has('과성장'))add('Thunderstorm','뇌우 범위 안에 식물을 두면 과성장합니다.',78,/식물.*과성장/)
 if(['Toxic_Domain','Toxic_Growth','Vine_Arrow','Vipers_Bite','Cobra_Lash','Pestilent_Volley'].includes(id)){
  if(family==='활')add('Poisonburst_Arrow','독성 폭발로 중독을 유발해 중독 피해에 반응하는 효과를 노리세요. 구름 자체는 명중으로 세지 않습니다.',94,/Poison/)
  else add('Viper_Strike','먼저 일반 중독이 걸렸는지 확인한 후 중독을 바꾸는 스킬로 이어갑니다.',80,/Poison|중독/)
 }
 if(/연계[가를]|최대 연계/.test(desc))add('Tempest_Flurry','다른 타격으로 적을 맞혀 연계를 쌓은 뒤 사용하세요.',86,/타격/)
 if(/강력 기절시켜 영광|기절 준비/.test(desc)&&family==='철퇴')add('Rolling_Slam','타격으로 기절을 축적하세요. 기절 준비와 실제 강력 기절은 다른 단계입니다.',80,/기절|Stun/)
 if(/격노를 (?:모두 )?소모|격노가 이미 최대/.test(desc)&&family==='원시')add('Ferocious_Roar','곰으로 변하고 주변에 적이 있을 때 격노를 얻어 다음 공격을 준비하세요.',84,/격노/)
 if(/은신 상태에서|매복 시|매복을 하면|음영을 생성하여/.test(desc))add('Shroud','질주로 은신 상태에 진입하고 출발 지점에 음영을 남깁니다.',82,/은신/)
 if(/꿰뚫기를 (?:주기적으로 )?추출|걸린 꿰뚫기/.test(desc))add('Ethereal_Knives','단검으로 꿰뚫기를 먼저 부여합니다. 은신 중에 던진 영체 단검은 직접 명중하지 않고 영체 꿰뚫기를 부여합니다.',84,/꿰뚫기/)
 if(has('소환수')&&/해골|소환수/.test(desc)){
  if(/해골을 꿰뚫|다른 소환수|부활시킵니다/.test(desc))add('Skeletal_Reaver','다른 효과의 대상이 될 해골을 먼저 활성화합니다. 정신력 여유를 확인하세요.',83,/해골/)
  else add('Skeletal_Cleric','아군 소환수의 생명력을 회복합니다. 쓰러진 해골이 있으면 부활도 돕습니다.',80,/치유/)
 }


 const special={
  Earthquake:['Shockwave_Totem','요철 지대를 먼저 만든 뒤 토템으로 강타해 분출을 노려 보세요.'],
  Rolling_Slam:['Boneshatter','기절 준비가 완료된 적을 확인하고 추가 타격으로 강력 기절을 유발하세요.'],
  Whirling_Slash:['Twister','와류가 사라지기 전에 돌개바람이 와류에 닿게 하세요.'],
  Spearfield:['Temporal_Chains','접촉 전에 지나쳐 버리는 적에게 감속을 걸고 창 위치를 조절하세요.'],
  Tornado_Shot:['Lightning_Arrow','회오리를 먼저 만들고 복제할 화살을 회오리 쪽으로 발사하세요.'],
  Rake:['Blood_Hunt','출혈로 혈액상실이 쌓인 적을 다음 공격으로 명중해 출혈을 소모하세요.'],
  Bloodhounds_Mark:['Rake','징표를 걸고 출혈을 유발해 혈액상실을 누적하세요. 강력 기절 또는 조건을 만족하는 사망이 필요합니다.'],
  Whirling_Assault:['Tempest_Bell','연속 타격으로 연계를 채우고 종을 떨어뜨린 뒤 다시 타격하세요.'],
  Wind_Blast:['Vaulting_Impact','적을 혼미하게 만든 후 충격파로 무너진 태세를 적용하세요.'],
  Siege_Cascade:['Artillery_Ballista','쇠뇌의 고정과 힘줄 절단을 활용해 볼트가 폭발할 때까지 적을 한곳에 붙잡아 둡니다.'],
  Artillery_Ballista:['Siege_Cascade','쇠뇌로 적을 고정한 다음 지면에 남아 잠시 뒤 폭발하는 볼트로 공격하세요.'],
  Cross_Slash:['Pounce','도약으로 적에게 징표를 남긴 다음 두 고랑이 모두 그 적에게 명중하도록 위치를 잡으세요.'],
  Lunar_Blessing:['Pounce','도약으로 포식자의 징표를 사용해 늑대를 확보하고 축복으로 추가 냉기 피해를 부여하세요.'],
  Perforate:['Haemorrhage','최후 타격으로 출혈을 먼저 유발하고 출혈이 남은 대상에 이어서 사용하세요.'],
  Shroud:['Shadow_Assault','은신한 뒤 매복으로 최후 타격을 노리세요. 남겨 둔 음영도 질주에 참여합니다.'],
  Whispers_of_the_Damned:['Null_Trap','대상을 서로 연결한 뒤 덫으로 카오스 피해를 가해 다른 대상의 생명력 감소를 노리세요.'],
  Duplicity:['Shadow_Extraction','적이 어둠에 휩싸인 동안 명중시켜 디버프를 소모하고 음영을 소환하세요.'],
  Earthshatter:['Seismic_Cry','흙 기둥을 만든 뒤 근처에서 함성을 사용해 기둥을 터뜨리세요.'],
  Shockwave_Totem:['Earthquake','요철 지대를 만든 후 토템의 강타가 그 위에 맞도록 배치하세요. 토템은 직접 요철 지대를 만들지 않습니다.'],
  Volcanic_Fissure:['Rolling_Slam','용암 균열 위에 강타를 명중시켜 여진을 일으키세요.'],
  Volcano:['Furious_Slam','화산에 강타를 맞혀 투사체를 한 번 더 흩뿌리세요.'],
  Flame_Wall:['Spark','화염 벽을 통과하도록 투사체를 보내 추가 화염 피해를 노리세요.'],
  Rolling_Magma:['Flame_Wall','화염 벽을 지나도록 마그마 구체를 던져 보세요.'],
  Frostbolt:['Ice_Nova','움직이는 서리 구체 근처를 대상으로 얼음 폭발을 시전하세요.'],
  Snap:['Frostbolt','서리 구체를 대상으로 시전하면 더 큰 냉기파가 나옵니다.'],
  Eye_of_Winter:['Orb_of_Storms','눈 투사체가 보주 위를 지나게 해 파편을 강화하세요.'],
  Dark_Effigy:['Essence_Drain','지속 카오스 피해 디버프를 먼저 걸어 토템의 공격 대상을 만드세요.'],
  Detonate_Dead:['Contagion','전염이 걸린 적이 죽으면 시신을 폭발시켜 전염 확산을 노리세요.'],
  Hexblast:['Despair','저주를 건 후 지속시간이 절반 이상 지났을 때 기폭하세요. 저주는 제거됩니다.'],
  Despair:['Essence_Drain','적의 카오스 저항을 낮춘 다음 지속 카오스 피해를 가하세요.'],
  Elemental_Weakness:['Arc','적의 원소 저항을 낮춘 다음 번개 주문을 적중시켜 보세요.'],
  Poisonburst_Arrow:['Toxic_Domain','꽃 안에서 투사체 공격을 명중시켜 농포를 붙인 다음 중독 피해를 입히세요.'],
  Magnetic_Salvo:['Lightning_Rod','번개 공격으로 지면에 화살을 남긴 뒤 미사일로 폭발시키세요. 사용한 화살은 사라집니다.'],
  Freezing_Salvo:['Escape_Shot','탈출하면서 얼음 파편을 남기고 파편이 사라지기 전에 범위 안에서 기폭하세요.'],
  Stormblast_Bolts:['Galvanic_Rounds','볼트를 바닥에 남긴 뒤 연쇄 번개 광선이 볼트에 닿게 해 폭발을 노리세요.'],
  Explosive_Shot:['Explosive_Grenade','미리 유탄을 발사하고, 볼트의 폭발 범위에 유탄이 들어오게 하세요.'],
  Detonating_Arrow:['Gas_Arrow','가스 구름을 먼저 만들고 최대 단계의 화살을 터뜨려 화염 폭발을 노리세요.'],
  Blood_Hunt:['Rake','출혈로 혈액상실을 일으킨 적을 노리세요. 공격이 출혈을 소모합니다.'],
  Haemorrhage:['Perforate','마지막 타격으로 출혈을 유발한 적에게 이어서 사용하세요. 이 스킬 스스로는 출혈을 일으킬 수 없습니다.'],
  Twister:['Whirling_Slash','다른 스킬로 만든 와류에 돌개바람이 닿도록 조준하세요.'],
  Shadow_Extraction:['Duplicity','어둠에 휩싸인 적을 다시 명중시켜 음영을 소환하세요.'],
  Nightmare:['Shadow_Assault','최후 타격으로 음영을 만들어 영광 축적을 돕습니다.'],
  Blood_Rage:['Ferocious_Roar','적 근처에서 격노를 얻고 소모해 격분 충전을 노리세요. 무기와 형태 전환을 확인하세요.'],
  Emergency_Reload:['High_Velocity_Rounds','석궁 탄약을 사용한 뒤 재장전 효과를 활용하세요.'],
  Frost_Bomb:['Spark','보주가 남긴 냉기 주입을 확보한 뒤 전기불꽃을 사용하세요.'],
  Orb_of_Storms:['Arc','보주가 만료될 때 생기는 번개 주입으로 연쇄와 피해를 강화하세요.']
 }
 if(Object.hasOwn(special,id))add(...special[id],90)
 if(family==='철퇴'&&has('강타')&&!has('토템')&&!/Cannot be Empowered by Warcries/.test(facts))
  add('Volcanic_Fissure','용암 균열을 먼저 만든 다음 그 위에서 다른 강타를 사용하면 여진을 일으킵니다.',66,/다른 강타/)
 if(family==='검'&&/준비 태세|모래 태세|핏빛 태세/.test(desc))
  add('Sand_Scour','스킬을 누르고 있어 준비 태세를 취하세요. 강력 기절 또는 격분 충전 소모로 모래 태세도 노릴 수 있습니다.',68,/준비 태세/)
 if(family==='검'&&/출혈을 유발|Inflicts Bleeding/.test(desc+' '+facts))
  add('Haemorrhage','출혈을 먼저 유발한 뒤 출혈 중인 적에게 사용하세요.',67,/출혈/)
 if(has('덫')&&id!=='Detonate')add('Detonate','던져 둔 덫을 기폭할 수 있습니다. 은신 상태라면 매복 조건도 확인하세요.',75,/덫/)
 if(id==='Detonate')add('Freezing_Trap','먼저 덫을 투척한 뒤 기폭하세요.',78,/덫/)
 if(has('저주')&&id!=='Hexblast')add('Hexblast','지속시간이 절반 이상 경과한 저주를 기폭합니다. 저주를 계속 유지하는 운영과는 구분하세요.',64,/저주/)
 if(has('소환수')&&has('유지형'))add('Pain_Offering','해골을 제물로 쓸 수 있다면 다른 소환수를 강화합니다. 소모할 대상을 확인하세요.',69,/해골/)
 if(!has('소환수')&&!has('징표')&&!has('저주')&&!has('함성')&&(has('공격')||has('주문'))){
  if(has('카오스')||/카오스 피해/.test(desc))add('Despair','먼저 적의 카오스 저항을 낮추면 카오스 피해 부분을 돕습니다.',47,/카오스 저항/)
  if(has('화염')||has('번개')||has('냉기'))add('Elemental_Weakness','저주가 적용된 적의 원소 저항을 낮춰 해당 원소 피해를 돕습니다.',45,/원소 저항/)
  if(has('물리')&&!has('지속 피해')&&!has('출혈')&&!has('중독'))add('Vulnerability','방어도의 영향을 받는 물리 명중이 있을 때만 유용합니다. 저주가 걸린 적의 방어도 일부를 무시합니다.',42,/방어도/)
  if(has('투사체')&&!has('지속 피해')&&!has('탄약')&&!has('유탄')&&!has('토템')&&!has('덫')&&!/투사체.{0,15}명중하지|하늘|위에서/.test(desc))
   add('Flame_Wall','직접 발사한 투사체가 벽을 통과해 피해를 주는 경우 추가 화염 피해를 받을 수 있습니다.',39,/투사체.*추가 화염 피해/)
 }
 return list.sort((a,b)=>b.score-a.score).slice(0,3).map(({id,reason,evidence})=>({id,reason,evidence}))
}


// A stat must match a positive, applicable effect. The vocabulary deliberately
// distinguishes the skill's source of damage from what the skill merely uses,
// e.g. a projectile that attaches a separate area effect.
const weapons={'활':'Bows','석궁':'Crossbows','육척봉':'Quarterstaves','철퇴':'Maces','검':'Swords','창':'Spears','단검 및 덫':'Daggers'}
function features(p,focus){
 const {keys,skill,consumes,generates,family,facts}=p
 const has=k=>keys.has(k)
 const set=new Set(['공통'])
 const include=(key,yes)=>{if(yes)set.add(key)}
 const minion=has('소환수'),totem=has('토템'),trap=has('덫'),cry=has('함성')&&!minion
 const modifier=has('징표')||has('저주')||has('버프')&&!['Toxic_Domain','Charged_Staff'].includes(skill.id)
 const direct=!minion&&!modifier&&!cry&&!totem
 const attack=has('공격')&&direct,spell=has('주문')&&direct
 const hit=(attack||spell)&&!has('지속 피해')
 const playerHit=hit&&!trap
 const ranged=has('투사체')&&playerHit&&!['Gas_Arrow','Vine_Arrow','Toxic_Growth','Toxic_Domain','Poisonburst_Arrow'].includes(skill.id)
 const damaging=attack||spell
 include('소환수',minion)
 include('소환수 공격',minion&&!/다른 소환수를 치유/.test(skill.desc))
 include('일시 소환',minion&&/단명/.test(skill.desc))
 include('반려수',has('반려수'))
 include('유지',has('정신력 점유')||has('유지형'))
 include('공물',/Offering$/.test(skill.id))
 include('토템',totem)
 include('근접 토템',totem&&has('근접'))
 include('덫',trap)
 include('함성',cry)
 include('함성 강화',cry&&/강화/.test(skill.desc))
 include('징표',has('징표'))
 include('표식 소모',has('징표')&&/소모/.test(skill.desc))
 include('저주',has('저주'))
 include('지속시간',has('지속시간')&&!minion&&!/기폭 시간 후|지속시간이 종료되면/.test(skill.desc))
 include('처치',focus!=='boss'&&playerHit)
 include('보스',focus==='boss'&&playerHit)
 include('개인 명중',playerHit)
 include('물리 명중',playerHit&&has('물리'))
 include('전투',damaging)
 include('주문',spell)
 include('주문 명중',spell&&playerHit)
 include('시전',spell&&!trap&&!has('발동'))
 include('공격',attack&&!trap)
 include('공격 속도',attack&&!trap&&!has('발동'))
 include('투사체',ranged)
 include('투사체 피해',ranged||/Modifiers to Projectile Damage apply to this Skill's Damage Over Time effect/i.test(facts))
 include('투사체 주문',ranged&&spell)
 include('연쇄 번개',ranged&&has('연쇄')&&has('번개')||skill.id==='Arc')
 include('투사체 연계',/투사체 공격이 명중.*농포/.test(skill.desc))
 include('보호막',has('소환수')||spell||has('저주'))
 include('연계',has('연계'))
 include('영광',has('영광'))
 include('원소 주입',has('원소 주입'))
 include('주입 소모',/주입을.*소모/.test(skill.desc))
 include('잔류물',has('잔류물')||has('원소 주입'))
 include('방어구 파괴',has('방어구 파괴')&&!minion)
 include('기절',has('기절')&&!minion&&!cry&&!/Cannot cause Stun Buildup/i.test(facts))
 include('집중 유지',has('집중 유지')&&damaging)
 include('형태 변환',has('형태 변환'))
 include('은신',has('은신'))
 include('격노',has('격노')&&!minion)
 include('근접',has('근접')&&attack)
 include('직접 강타',has('강타')&&attack&&!trap)
 include('타격',has('타격')&&attack)
 include('반복 공격',has('반복 가능')&&attack)
 include('범위 공격',attack&&has('효과 범위')&&!trap)
 const spreadOnly=/디버프가 주변의 적들에게 확산/.test(skill.desc)
 include('범위 주문',spell&&has('효과 범위')&&!trap&&!spreadOnly)
 include('범위',has('효과 범위')&&direct&&!spreadOnly)
 include('투척 유탄',has('유탄'))
 include('탄약',has('탄약'))
 include('식물',has('식물'))
 include('파편',has('파편'))
 include('꿰뚫기',has('꿰뚫기')&&!/Cannot Impale/i.test(facts))
 include('치명타',has('치명타')&&!minion)
 include('지속 피해',has('지속 피해')&&direct)
 include('격분 소모',consumes.includes('격분 충전')&&attack)
 include('인내 소모',consumes.includes('인내 충전'))
 include('권능 소모',consumes.includes('권능 충전')&&damaging)
 include('육척봉 충전',family==='육척봉'&&set.has('권능 소모'))
 include('충전 소모',consumes.length>0)
 include('다중 충전',/per (?:Frenzy|Power|Endurance) Charge|모두 소모|충전 하나당|충전.{0,6}3개/.test(facts+' '+skill.desc))
 for(const key of [...consumes,...generates])set.add(key)
 if(attack&&!trap&&!/방패/.test(skill.desc)&&!has('형태 변환'))set.add('무기 '+family)
 if(!minion){
  for(const kind of ['화염','냉기','번개','물리','카오스'])include(kind,has(kind)&&damaging)
  include('원소',damaging&&['화염','냉기','번개'].some(has))
  include('중독',has('중독')&&damaging&&!spreadOnly)
  include('출혈',has('출혈')&&(damaging||skill.id==='Bloodhounds_Mark'))
  include('출혈 유발',set.has('출혈')&&!/Cannot inflict Bleeding/.test(facts)&&!/출혈을 소모/.test(skill.desc))
  const noAilments=/Cannot inflict Freeze, Shock or Ignite/i.test(facts)
  include('감전',has('감전')&&!noAilments&&!/Cannot Shock/.test(facts)&&(!modifier||has('번개')))
  include('동결',has('동결')&&!noAilments&&!/Cannot cause Freeze Buildup/i.test(facts))
  include('냉각',has('냉각')&&!/Cannot .*inflict Chill/i.test(facts))
  include('점화',has('점화')&&!noAilments&&!/Cannot Ignite/i.test(facts))
  include('고정',has('고정'))
  include('전기 처형',has('전기 처형'))
 }
 return set
}

// Rank distinct contributions, not multiple near-identical versions of a
// stat. Score controls preference only and is never a damage multiplier.
const rules=[
 ['소환수 공격',/^Minions deal [\d.]+% increased Damage$/i,109,'소환수가 주는 피해를 직접 높입니다.','소환수 피해'],
 ['소환수',/^Minions have [\d.]+% increased (?:Attack|Cast|Skill) Speed/i,97,'소환수의 행동 속도 관련 효과입니다. 사용하는 공격이나 주문을 확인하세요.'],
 ['소환수',/^Minions have [\d.]+% increased maximum Life/i,94,'소환수의 최대 생명력을 늘려 전투를 이어가도록 돕습니다.'],
 ['소환수',/^Minions have \+\d+% to all Elemental Resistances/i,91,'소환수의 원소 저항을 보완합니다.'],
 ['소환수',/^Grants Skill: Summon Infernal Hound/,84,'추가 소환수를 불러올 수 있는 전직 스킬입니다.'],
 ['소환수',/^Summon 2 additional Infernal Hounds/,80,'지옥불 사냥개의 수를 늘립니다. 해당 소환을 먼저 사용해야 합니다.'],
 ['일시 소환',/^Temporary Minion Skills have \+\d+ to Limit/,111,'단명하는 소환수의 수 제한을 늘립니다.'],
 ['반려수',/^Companions (?:deal|gain|have)/i,106,'반려수 자체를 강화합니다. 반려수 조건을 확인하세요.'],
 ['반려수',/^Tame Beast can capture/i,104,'포획 대상 선택지를 늘립니다.'],
 ['공물',/^Your Offerings can target/i,106,'공물의 대상 조건을 바꾸므로 제물 선택 방식을 확인하세요.'],
 ['유지',/increased Spirit Reservation Efficiency of Skills$/i,93,'정신력 점유 효율을 높입니다. 실제로 추가 젬을 켤 수 있는지 점유량을 확인하세요.'],
 ['토템',/^\+\d+ to maximum number of Summoned Totems$/i,115,'동시에 운용할 수 있는 토템 수를 늘립니다. 개별 스킬 한도도 확인하세요.'],
 ['토템',/increased Totem Placement speed$/i,105,'토템을 더 빠르게 설치합니다.'],
 ['토템',/increased Mana Cost Efficiency of Skills used by Totems$/i,93,'토템이 사용하는 스킬의 마나 부담을 줄입니다.'],
 ['토템',/^Your Totems cannot die if/i,97,'최근에 토템을 소환했다는 조건을 만족할 때 토템을 보호합니다.'],
 ['토템',/^Totems you place grant/i,97,'배치한 토템에 추가 효과를 부여합니다.'],
 ['토템',/^.*Damage from Hits is taken from your nearest Totem/i,94,'가까운 토템이 명중 피해 일부를 대신 부담합니다. 토템 생존도 확인하세요.'],
 ['근접 토템',/^\+\d+ to maximum number of Summoned Totems which use Melee Attacks/i,111,'근접 공격을 사용하는 토템의 소환 한도를 늘립니다.'],
 ['덫',/^\+\d+ to Level of all Trap Skills/i,112,'덫 스킬의 레벨을 올립니다. 레벨 상승 후 소모 자원도 확인하세요.'],
 ['덫',/^Skills which Throw Traps have \+\d+ Cooldown Use/i,108,'덫을 연속 투척할 때 사용할 수 있는 횟수를 보완합니다.'],
 ['덫',/^Traps Triggered by breaking Stealth/i,92,'은신을 해제하며 덫을 발동할 때만 해당 순서의 보너스를 얻습니다.','은신 덫'],
 ['함성',/increased Warcry Cooldown Recovery Rate$/i,105,'함성 재사용 대기시간 회복을 도와 다음 함성을 준비합니다.'],
 ['함성',/increased Warcry Speed$/i,100,'함성을 더 빠르게 사용하도록 돕습니다.'],
 ['함성',/^Warcry Skills have .* increased Area of Effect$/i,97,'함성의 적용 범위를 넓힙니다.'],
 ['함성',/^Warcries Explode Corpses/,102,'주변에 시신이 있으면 함성으로 폭발시킬 수 있습니다.'],
 ['함성 강화',/^Warcries Empower an additional Attack/i,107,'함성이 강화하는 공격 횟수를 늘립니다.'],
 ['징표',/^Enemies you Mark take .* increased Damage$/i,109,'징표가 유지되는 동안 대상이 받는 피해를 높입니다. 소모 후에는 다시 걸어야 합니다.'],
 ['징표',/Mana Cost Efficiency of Marks$/i,97,'징표를 반복해서 걸 때의 마나 부담을 줄입니다.'],
 ['징표',/^Enemies you Mark cannot deal Critical Hits/i,94,'징표가 적용된 적의 치명타를 막아 줍니다.'],
 ['표식 소모',/when Consuming a Mark on them/i,115,'징표를 소모할 때 치명타 취약을 적용합니다. 그다음 명중에 활용하세요.'],
 ['저주',/increased Curse Magnitudes?$/i,107,'저주의 효과를 강화합니다. 지속시간 변화도 함께 확인하세요.'],
 ['저주',/increased Curse Duration$/i,99,'저주가 유지되는 시간을 늘립니다. 지속시간 절반을 기다리는 연계는 더 늦어질 수 있습니다.'],
 ['저주',/faster Curse Activation$/i,102,'저주가 걸리기까지의 시간을 줄입니다.'],
 ['저주',/^Curses you inflict have infinite Duration/i,90,'저주가 사라지지 않도록 바꿉니다. 지속시간을 소모하는 연계는 별도 확인하세요.'],
 ['저주',/^Cursed Enemies killed by/i,86,'저주 걸린 적의 처치가 필요한 효과입니다. 보스 한 명에게만 의존할 때는 주의하세요.'],
 ['원소 주입',/to maximum number of Elemental Infusions$/i,98,'원소 주입을 더 많이 보유할 수 있습니다. 주입을 얻는 수단은 따로 준비하세요.'],
 ['원소 주입',/when collecting an Elemental Infusion|^When collecting an Elemental Infusion/i,105,'원소 주입을 획득할 때 추가 주입 기회를 얻습니다.'],
 ['주입 소모',/not remove Elemental Infusions .*consuming/i,104,'소모 혜택을 받으면서 원소 주입을 보존할 기회를 얻습니다.'],
 ['잔류물',/^Remnants can be collected from/i,91,'잔류물을 멀리서도 회수할 수 있게 돕습니다.'],
 ['격분 소모',/^Skills that have consumed a Frenzy Charge Gain .* as Extra Lightning Damage$/i,112,'격분 충전을 소모한 스킬이 추가 번개 피해를 얻습니다.','격분 추가 피해'],
 ['격분 소모',/^Skills that have consumed a Frenzy Charge Gain .* as Extra (Cold|Fire) Damage$/i,103,'격분 충전을 소모한 스킬이 추가 원소 피해를 얻습니다.','격분 추가 피해'],
 ['격분 소모',/^35% increased Damage if you've consumed a Frenzy Charge in the past 8 seconds$/i,108,'격분 충전을 소모한 뒤 8초 이내에 이어지는 공격을 강화합니다.'],
 ['격분 소모',/increased Skill Speed if you've consumed a Frenzy Charge/i,86,'최근 격분 충전을 소모했다면 스킬이 빨라집니다.'],
 ['격분 충전 소모',/^Benefits from consuming Frenzy Charges for your Skills have \d+% chance to be doubled$/i,120,'스킬의 격분 충전 소모 효과가 확률적으로 두 배가 됩니다. 매번 보장되지는 않습니다.'],
 ['인내 소모',/for each Endurance Charge consumed/i,106,'인내 충전 소모 시 생명력을 회복합니다.'],
 ['권능 소모',/increased Critical Damage Bonus if you've consumed a Power Charge/i,99,'권능 충전을 소모한 뒤 치명타에 성공할 때만 추가 효과가 있습니다.'],
 ['육척봉 충전',/^Quarterstaff Skills that consume Power Charges/i,119,'권능 충전을 쓰는 육척봉 스킬의 충전 소모 효과를 보완합니다.'],
 ['충전 소모',/^When you Consume a Charge, Trigger/i,104,'충전 소모 시 전직 스킬을 발동합니다. 추가 스킬의 조건도 확인하세요.'],
 ...Object.entries(charges).flatMap(([en,ko])=>[
  [ko+' 충전',new RegExp('^\\+\\d+ to Maximum '+en+' Charges$','i'),78,`${ko} 충전 최대치를 늘립니다. 충전을 안정적으로 모을 수 있을 때 유용합니다.`,'충전 최대치'],
  [ko+' 충전',new RegExp('chance when you gain a[n]? '+en+' Charge to gain an additional '+en+' Charge','i'),96,`${ko} 충전 획득 시 한 개 더 얻을 수 있습니다. 첫 충전 획득 조건은 별도로 필요합니다.`,'충전 보완']
 ]),
 ['탄약',/chance when you Reload a Crossbow to be immediate/i,102,'석궁 재장전을 즉시 마칠 기회를 얻습니다.'],
 ['탄약',/^Bolts fired by Crossbow Attacks have .*not expend Ammunition/i,99,'최근 재장전했다면 탄약을 아낄 기회가 생깁니다.'],
 ['투척 유탄',/^Grenade Skills have \+\d+ Cooldown Use/i,106,'유탄 재사용 횟수를 보완합니다.'],
 ['투척 유탄',/^Grenade Skills Fire an additional Projectile/i,100,'유탄 투사체를 추가합니다. 기폭 시간이 길어지는 단점도 검토하세요.'],
 ['식물',/increased Skill Effect Duration for Plant Skills$/i,83,'식물의 지속시간을 늘립니다.'],
 ['파편',/^Fragments have .* Detonate a second time/i,103,'파편의 추가 기폭을 노립니다.'],
 ['연계',/^Skills lose Combo .* slower/i,105,'쌓은 연계를 더 오래 유지합니다.'],
 ['연계',/gain an additional Combo|^Skills can build and retain Combo/i,108,'연계를 쌓을 때 필요한 과정을 보완합니다.'],
 ['영광',/^Skills which require Glory generate/i,115,'영광을 요구하는 스킬의 영광 축적을 보완합니다.'],
 ['중독',/^\d+% increased Magnitude of Poison you inflict$/i,110,'적에게 가하는 중독 강도를 올립니다. 중독을 실제로 걸어야 합니다.'],
 ['중독',/^\d+% increased Poison Duration$/i,104,'중독이 적용되는 시간을 연장합니다.'],
 ['중독',/^Double the number of your Poisons/i,116,'같은 대상에게 여러 중독을 유지할 때 유용합니다. 중독 강도 감소 여부를 확인하세요.'],
 ['중독',/^Poisons you inflict deal Damage .* faster/i,101,'중독 피해가 더 빨리 들어갑니다. 일반 중독과 괴사성 중독에 대한 제한도 확인하세요.'],
 ['출혈',/^Bleeding you inflict deals damage .* faster/i,98,'먼저 유발한 출혈의 피해가 더 빨리 들어갑니다.'],
 ['출혈 유발',/increased Magnitude of Bleeding you inflict$/i,104,'직접 유발하는 출혈의 강도를 올립니다.'],
 ['방어구 파괴',/increased Armour Break Duration$/i,103,'방어구를 파괴한 후 후속 공격을 할 시간을 확보합니다.'],
 ['방어구 파괴',/^Enemies you Fully Armour Break/i,91,'방어구를 완전히 파괴한 적에게 추가 약화를 적용합니다.'],
 ['방어구 파괴',/^Break Armour equal to/i,114,'명중 피해에 따라 방어구를 파괴합니다.'],
 ['감전',/increased chance to Shock$|^All Damage from Hits Contributes to Shock Chance/i,99,'감전이 필요한 상황에 대비합니다. 실제로 감전을 유발할 명중을 준비하세요.'],
 ['감전',/increased Magnitude of Shock inflicted$/i,91,'감전을 유발할 수 있다면 감전 효과를 강화합니다.'],
 ['동결',/increased Freeze Buildup$/i,98,'동결 축적을 높입니다. 먼저 동결을 걸 수 있는 공격이나 주문이 필요합니다.'],
 ['냉각',/increased Magnitude of Chill|^All Damage from Hits Contributes to Chill/i,84,'적에게 냉각을 적용하기 쉽게 돕습니다.'],
 ['기절',/increased Stun Buildup$|^Your Hits are Crushing Blows/i,97,'기절 축적을 돕습니다. 기절 준비와 강력 기절을 구분하세요.'],
 ['점화',/increased Ignite Magnitude$/i,96,'점화 유발 시 점화 강도를 높입니다.'],
 ['고정',/Pin Buildup$|^Projectile Damage builds Pin/i,88,'고정을 축적합니다. 적용되는 피해 조건도 확인하세요.'],
 ['전기 처형',/increased Electrocution Buildup$/i,102,'전기 처형 축적을 늘립니다. 감전과 별도로 적용됩니다.'],
 ['격노',/^No Inherent loss of Rage/i,105,'격노가 자연 감소하지 않아 소모 전까지 유지하는 데 도움이 됩니다.'],
 ['은신',/^Regenerate .*Darkness per second/i,96,'어둠 회복을 통해 은신 운용을 보완합니다.'],
 ['꿰뚫기',/^.*increased Impale Magnitude$/i,97,'적에게 부여하는 꿰뚫기의 강도를 높입니다.'],
 ['집중 유지',/^Channelling Skills deal .* increased Damage$/i,95,'집중 유지 스킬의 피해를 올립니다.'],
 ['지속 피해',/increased Damage over Time$/i,98,'지속 피해 부분에 적용할 수 있습니다.'],
 ['직접 강타',/chance for Slam Skills you use yourself to cause an Aftershock$/i,93,'직접 사용하는 강타의 추가 여진을 노립니다.'],
 ['타격',/^Strikes deal Splash Damage/i,96,'근접 타격으로 주변 적에게도 피해를 줍니다.'],
 ['반복 공격',/^Repeatable Attacks have/i,96,'반복 가능한 공격의 반복 기회를 노립니다.'],
 ['연쇄 번개',/chance for Lightning Skills to Chain an additional time$/i,98,'번개 스킬이 추가로 연쇄될 기회를 줍니다.'],
 ['보스',/increased Damage with Hits against Rare and Unique Enemies$/i,98,'희귀 및 고유 적을 명중시킬 때 피해를 높입니다.'],
 ['처치',/^.*chance for Enemies you Kill to Explode/i,70,'직접 처치한 적의 폭발을 노립니다. 적 무리에 유리합니다.'],
 ['투사체',/^Skills fire an additional Projectile$/i,97,'투사체를 추가합니다. 같은 적에게 중복 명중할 수 있는지는 젬마다 다릅니다.'],
 ['투사체 피해',/^\d+% increased Projectile Damage$/i,80,'투사체 피해 속성이 적용되는 부분을 올립니다.'],
 ['투사체 주문',/^\d+% increased Projectile Spell Damage$/i,84,'투사체 주문에 적용할 피해 증가입니다.'],
 ['근접',/^\d+% increased Melee Damage$/i,79,'근접 공격으로 주는 피해를 올립니다.'],
 ['범위 공격',/^\d+% increased Attack Area Damage$/i,79,'공격의 범위 피해에 적용됩니다.'],
 ['범위 주문',/^\d+% increased Spell Area Damage$/i,79,'주문의 범위 피해에 적용됩니다.'],
 ['범위',/^\d+% increased Area Damage$/i,76,'범위 피해에 적용됩니다.'],
 ['지속시간',/^\d+% increased Skill Effect Duration$/i,64,'스킬 효과가 더 오래 지속됩니다. 만료 전후의 효과도 확인하세요.'],
 ['주문',/^\d+% increased Spell Damage$/i,68,'주문 피해를 올립니다. 지속 피해에 대한 적용은 젬 원문을 확인하세요.'],
 ['시전',/^\d+% increased Cast Speed$/i,65,'직접 시전하는 주문의 시전 시간을 줄입니다.'],
 ['공격',/^\d+% increased Attack Damage$/i,68,'공격 피해를 올립니다.'],
 ['공격 속도',/^\d+% increased Attack Speed$/i,66,'공격을 더 빠르게 반복합니다. 마나 소모 속도도 확인하세요.'],
 ['전투',/^Gain Tailwind on Skill use/i,83,'스킬을 사용할 때 순풍을 얻습니다.'],
 ['원소',/^\d+% increased Elemental Damage$/i,71,'적용되는 원소 피해를 올립니다.'],
 ...Object.entries(weapons).map(([ko,en])=>['무기 '+ko,new RegExp('^\\d+% increased Damage with '+en+'$','i'),84,`${ko} 계열 무기 사용 시 피해를 올립니다.`]),
 ...Object.entries({...elements,Chaos:'카오스',Physical:'물리'}).map(([en,ko])=>[ko,new RegExp('^\\d+% increased '+en+' Damage$','i'),81,`${ko} 피해 부분을 올립니다. 피해 전환 여부도 확인하세요.`]),


 // Baseline utility for support skills and ascendancies without a matched
 // damage source. These are explicitly defensive or quality-of-life choices.
 ['방어',/^\d+% (?:increased|more) maximum Life$/i,56,'최대 생명력을 늘리는 생존 선택입니다.'],
 ['방어',/^\d+% increased Evasion Rating$/i,45,'회피 장비를 사용하는 경우 회피를 보완합니다.'],
 ['방어',/^\d+% increased Armour$/i,45,'방어도 장비를 사용하는 경우 방어도를 보완합니다.'],
 ['방어',/^\d+% increased maximum Energy Shield$/i,45,'에너지 보호막 장비를 사용하는 경우 보호막을 늘립니다.'],
 ['공통',/^\d+% increased maximum Mana$/i,40,'자원 보완용입니다. 실제 마나 소모가 있는지 확인하세요.'],
 ['공통',/^\d+% increased Movement Speed$/i,42,'위치 조정과 회피에 도움을 주는 이동 속도입니다.'],
 ['공통',/^\d+% increased Mana Cost Efficiency of Skills$/i,47,'마나 비용이 있는 스킬을 반복 사용할 때 부담을 줄입니다.'],
 ['개인 명중',/^Culling Strike$|^Decimating Strike$/,74,'적의 생명력 조건이 맞을 때 명중으로 전투를 돕습니다.'],
 ['전투',/^Deal up to .*based on their missing Concentration/i,72,'적의 집중이 줄어야 피해 보너스를 얻습니다.'],
 ['전투',/^Skills deal .*increased Damage per Connected Red Support Gem/,73,'연결된 보조 젬의 색과 수에 따라 효과가 달라집니다.'],
 ['개인 명중',/^Gain \d+% of Damage as Extra Lightning Damage$/i,69,'추가 번개 피해를 얻습니다. 기존 피해에 적용되는 제한도 확인하세요.'],
 ['개인 명중',/^Gain \d+% of Damage as Extra Cold Damage$/i,69,'추가 냉기 피해를 얻습니다. 기존 피해에 적용되는 제한도 확인하세요.'],
 ['개인 명중',/^Gain \d+% of Damage as Extra Fire Damage$/i,69,'추가 화염 피해를 얻습니다. 전직에서 함께 부여하는 효과를 확인하세요.'],
 ['전투',/^Gain \d+ Reaper.s Touch per Power of slain Rare/i,68,'희귀 또는 고유 적을 처치한 뒤에 활용하는 후보입니다.'],
 ['투사체 연계',/^Skills fire an additional Projectile$/i,79,'농포를 붙이는 투사체 공격을 보완합니다. 농포 폭발 피해에 직접 더하지 않습니다.'],
 ['위해 요소',/Trigger Dart Traps when one of your Hazards detonate/i,97,'위해 요소가 폭발할 때 추가 덫을 발동합니다.'],
 ['주문',/^Damaging Spells consume a Power Charge if able/i,88,'피해 주문에 권능 충전을 소모해 추가 효과를 발동합니다. 다른 스킬과 충전이 겹칠 수 있어요.'],
 ['원소',/^Critical Hits ignore non-negative Enemy Monster Elemental Resistances/i,81,'치명타가 적의 음수가 아닌 원소 저항을 무시합니다.'],
 ['보호막',/^Grants Skill: Meditate$/,55,'명상 전직 스킬을 부여합니다. 에너지 보호막 활용 여부를 확인하세요.'],
 ['개인 명중',/^Gain .* as Extra Damage of a random Element/i,69,'추가 원소 피해를 얻습니다. 적용되는 원소는 무작위입니다.'],
 ['주문 명중',/^Trigger Elemental Storm on Critical Hit with Spells/i,82,'주문 치명타를 낼 수 있을 때 추가 폭풍 발동을 노립니다.'],
 ['주문 명중',/^Base Critical Hit Chance for Spells/i,77,'주문에 적용하는 기본 치명타 확률을 바꿉니다. 기존 수치와 비교하세요.'],
 ['주문 명중',/Spell Damage Leeched as Life$/i,73,'직접 명중하는 주문 피해에서 생명력 흡수를 노립니다.'],
 ['근접',/^Trigger Elemental Expression on Melee Critical Hit/i,76,'근접 치명타가 발생할 때 추가 효과를 노립니다.'],
 ['근접',/Melee Hits grant the other Flame Training/i,76,'근접 명중으로 강화할 수 있습니다. 함께 필요한 전직 스킬을 확인하세요.'],
 ['공격',/^Chance to Hit with Attacks can exceed/i,84,'공격 정확도 투자를 활용합니다. 현재 명중률을 확인하세요.'],
 ['공격',/^Attacks using your Weapons have Add/i,84,'장착한 무기로 하는 공격의 보너스를 확인하세요.'],
 ['공격',/^Grants Skill: Temper Weapon$/,70,'무기를 강화하는 전직 스킬의 사용 조건을 확인하세요.'],
 ['개인 명중',/^Inevitable Critical Hits$/,72,'치명타 관련 전직 효과입니다. 적용되는 조건을 먼저 확인하세요.'],
 ['투사체',/^Projectile Damage builds Pin/i,76,'투사체 피해로 고정을 축적합니다.'],
 ['투사체',/^Grants Skill: Mirage Deadeye$/,75,'신기루 명사수의 추가 공격에 사용할 수 있는지 스킬 조건을 확인하세요.'],
 ['투사체',/chance to Chain an additional time from terrain/i,67,'지형을 활용할 수 있는 전투에서만 추가 연쇄를 노립니다.'],
 ['연계',/^Gain Combo from all Attack Hits/i,95,'공격 명중으로 연계를 쌓습니다.'],
 ['저주',/^Targets Cursed by you have/i,87,'저주가 적용된 동안 적의 생명력 재생을 억제합니다.'],
 ['공통',/^Gain Tailwind on Skill use$/i,63,'스킬을 사용할 때 순풍을 얻습니다.'],
 ['공통',/^Your speed is unaffected by Slows/i,56,'감속이 많은 지역에서 속도를 유지합니다.'],
 ['공통',/^You have Arcane Surge$/i,62,'비전 쇄도 버프를 얻습니다. 실제 스킬과의 상호작용을 확인하세요.'],
 ['공통',/^Enemies in your Presence are Slowed/i,61,'범위 내 적의 속도를 낮춰 위치를 잡는 데 도움을 줍니다.'],
 ['공통',/^Gem Quality grants Socketed Skills|^Attribute Requirements of Gems/i,57,'젬의 품질 또는 요구사항을 보완하는 효과입니다. 장착한 젬을 확인하세요.'],
 ['공통',/^\+1 Ring Slot$/i,57,'추가 반지로 부족한 장비 옵션을 보완할 수 있습니다.'],
 ['공통',/^\+1 Charm Slot$/i,53,'부적 칸을 추가해 필요한 효과를 더 활용할 수 있습니다.'],
 ['공통',/^When you gain Combo|^Skills can build and retain Combo/i,26,'연계가 필요한 다른 스킬을 함께 쓴다면 활용할 수 있습니다.'],
 ['공통',/^Select a Skill learned from your time with a Warband/i,42,'선택한 군단 스킬에 따라 후속 노드가 달라집니다. 실제 선택지는 직접 확인하세요.'],
 ['공통',/^Select a clever trick learned/i,41,'효과를 직접 고르는 지점입니다. 현재 스킬에 맞는 선택지는 원문을 확인하세요.'],
 ['공통',/^Life Flasks also recover Mana/i,54,'생명력과 마나 플라스크의 회복을 서로 보완합니다.'],
 ['공통',/^Can Socket a non-Unique Basic Jewel into the Phylactery/i,42,'기본 주얼로 빌드를 보완합니다. 에너지 보호막이 없을 때 마나 비용이 증가합니다.'],
 ['공통',/^Grants Skill: Into The Shadows$/i,46,'은신 관련 전직 스킬 후보입니다. 매복을 사용하는 보조 공격이 있는지 확인하세요.'],
 ['공통',/^Grants Skill: Meditate$/i,44,'명상 스킬을 부여합니다. 효과와 사용 조건은 전직 설명을 확인하세요.'],
 ['공통',/^Enemies have Maximum Concentration equal to/i,38,'전직의 집중 효과를 여는 지점입니다. 다른 공격과 후속 노드의 조건을 확인하세요.'],
 ['공통',/^Grants Skill: Summon Squire|^Grants Skill: Wild Protector|^Grants Skill: Time Freeze|^Grants Skill: Summon Infernal Hound/i,40,'보완용 전직 스킬을 부여합니다. 실제 사용 조건을 확인하세요.'],
 ['공통',/^Non-Instant Skills with Cooldowns/i,49,'재사용 대기시간이 있는 비즉시 시전 스킬에만 적용됩니다.'],
 ['공통',/^While you are not on Low Mana, you and Allies/i,52,'마나가 낮지 않을 때 주변 아군과 함께 추가 효과를 얻습니다.'],
 ['방어',/^Modifiers to (?:Maximum )?Fire Resistance also grant/i,64,'화염 저항 투자를 다른 원소 저항에도 활용합니다.'],
 ['방어',/^Gain Guard for .*Damage Blocked|^Gain .* Chance to Block from Equipped Shield/i,52,'막기를 사용한다면 방어에 도움이 됩니다. 방패와 막기 수치를 확인하세요.'],
 ['방어',/^.*more Armour from Equipped Body Armour$/i,53,'장착한 갑옷의 방어도를 보완합니다.'],
 ['방어',/Evasion Rating also grants Elemental Damage reduction$/i,58,'회피 수치로 원소 피해에 대비합니다.'],
 ['방어',/^Gain Deflection Rating equal to .*Armour|^Defend with .*Armour$/i,55,'방어도 장비를 쓸 때 도움이 되는 방어 선택입니다.'],
 ['방어',/^.+more Energy Shield Recharge Rate while on Low Energy Shield$/i,52,'에너지 보호막이 낮을 때 재충전을 보완합니다.'],
 ['방어',/^Enemy Critical Hit Chance against you is Unlucky/i,65,'적이 나를 치명타로 명중시킬 가능성을 낮춥니다.'],
 ['방어',/^Gain Deflection Rating equal to .*Evasion/i,55,'회피 장비를 활용해 튕겨내기 평점을 높입니다.'],
 ['방어',/^\+\d+% to Maximum Chaos Resistance$/i,50,'카오스 저항 최대치를 보완합니다. 실제 저항 수치가 충분해야 합니다.'],
 ['방어',/^.*of Life Loss from Hits is prevented/i,54,'피해 일부에 의한 생명력 손실을 늦춥니다. 이후의 손실에 대비하세요.'],
 ['방어',/^Adapt to the highest Elemental Damage Type/i,52,'받은 원소 피해에 따라 방어를 보완합니다.'],
 ['방어',/^Enemies Blinded by you have .*reduced Critical Hit Chance/i,44,'적을 실명시킬 수 있다면 치명타를 방어하는 데 도움이 됩니다.']
]
function candidates(graph){
 const out=[]
 const allowed=n=>!n.unreviewed&&allow(n)
 for(const id of Object.keys(graph.dist)){
  const n=graph.nodes[id]
  if(n.kind!=='notable'||!n.stats.length||!allowed(n))continue
  if(!graph.path(id).slice(1).every(k=>allowed(graph.nodes[k])))continue
  for(const [key,pattern,weight,reason,group=reason] of rules){
   const evidence=n.stats.find(s=>pattern.test(s))
   if(evidence)out.push({id,key,reason,group,evidence,weight,dist:graph.dist[id]})
  }
 }
 return out
}
function rank(pool,traits,focus,count){
 const ranked=[]
 for(const row of pool){
  if(!traits.has(row.key)&&row.key!=='방어')continue
  let weight=row.weight
  if(focus==='damage'&&['원소 주입','주입 소모','잔류물'].includes(row.key))weight-=38
  if(row.group==='충전 최대치'&&traits.has('다중 충전'))weight+=44
  if(row.key==='방어'&&focus==='survival')weight+=60
  if(row.key==='공통'&&focus==='damage')weight-=15
  if(focus==='boss'&&/enemies killed|enemies you kill|on kill|on killing|slain/i.test(row.evidence))continue
  ranked.push({...row,score:weight-row.dist*.58})
 }
 ranked.sort((a,b)=>b.score-a.score||a.dist-b.dist||+a.id-+b.id)
 const result=[],groups=new Set()
 let infusionSlots=2
 for(const {id,group,reason,evidence,key} of ranked){
  if(result.some(p=>p.id===id)||groups.has(group))continue
  if(key==='방어'&&focus==='survival'&&result.filter(x=>x.key==='방어').length>=2)continue
  if(['원소 주입','주입 소모','잔류물'].includes(key)){
   if(!infusionSlots)continue
   infusionSlots--
  }
  result.push({id,reason,evidence,key})
  groups.add(group)
  if(result.length>=count)break
 }
 return result.map(({id,reason,evidence})=>({id,reason,evidence}))
}

export function analyzeSkill(data,skill,role,branch='',options={}){
 const index=indexes(data)
 // Resolve the skill again when a profile was created before a catalog update.
 const current=index.skills[typeof skill==='string'?skill:skill?.id]
 if(!current||!Object.hasOwn(data.roles,role))return {overview:'',conditions:[],related:[],passives:[],ascendancies:[],warnings:['현재 자료에서 젬 또는 직업을 찾을 수 없습니다.'],mechanics:[]}
 if(!index.trees.has(role))index.trees.set(role,candidates(graphFor(data,role)))
 const p=profileFor(current,options.weapon)
 const focus=options.focus||'balanced'
 const traits=features(p,focus)
 for(const key of ['격분 충전 소모','위해 요소'])if(p.keys.has(key))traits.add(key)
 const {overview,conditions,warnings}=conditionRows(index,p)
 const related=links(index,p,focus==='boss')
 const passives=rank(index.trees.get(role),traits,focus,4)
 let ascendancies=[]
 if(branch){
  if(Object.hasOwn(data.ascendancies,branch)&&data.ascendancies[branch].role===role){
   if(!index.branches.has(branch))index.branches.set(branch,candidates(ascGraph(data.ascendancies[branch])))
   ascendancies=rank(index.branches.get(branch),traits,focus,2)
   if(!ascendancies.length)warnings.push('이 전직에서 확인된 직접 연계가 없어 전직 우선 노드를 지정하지 않았습니다.')
  }else warnings.push('현재 직업으로 선택할 수 있는 전직을 확인하세요.')
 }
 return {overview,conditions,related,passives,ascendancies,warnings,mechanics:[...p.keys]}
}

