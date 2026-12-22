// Charge-specific effects for the Spiral Volley model. Values are percentage
// points except max, which is an addition to the charge limit. Incremental
// gain needs an existing source of Frenzy Charges and is not a generation rate.
const normalize=s=>s.trim().replace(/\s+/g,' ').replace(/’/g,"'").replace(/[.]$/,'')
const elements={fire:'화염',cold:'냉기',lightning:'번개'}
function readEffect(text){
 let m
 if((m=text.match(/^(\d+(?:\.\d+)?)% chance when you gain a Frenzy Charge to gain an additional Frenzy Charge$/i))){
  return ['gain',+m[1],'격분 충전을 얻을 때 '+m[1]+'% 확률로 1개 추가 획득']
 }
 if((m=text.match(/^Supported Skills have (\d+(?:\.\d+)?)% chance to not remove Charges but still count as consuming them$/i))){
  return ['keep',+m[1],m[1]+'% 확률로 충전을 유지하면서 소모한 것으로 간주']
 }
 if((m=text.match(/^Benefits from consuming (?:Frenzy Charges for your Skills|Charges for Supported Skill) have (\d+(?:\.\d+)?)% chance to be doubled$/i))){
  return ['double',+m[1],'충전 소모로 받는 혜택이 '+m[1]+'% 확률로 두 배']
 }
 if((m=text.match(/^\+(\d+) to Maximum Frenzy Charges$/i))){
  return ['max',+m[1],'격분 충전 최대치 +'+m[1]]
 }
 if((m=text.match(/^Skills that have consumed a Frenzy Charge Gain (\d+(?:\.\d+)?)% of Damage as Extra (Fire|Cold|Lightning) Damage$/i))){
  const element=m[2].toLowerCase()
  return [element,+m[1],'격분 충전을 소모한 스킬이 피해의 '+m[1]+'%를 추가 '+elements[element]+' 피해로 획득']
 }
 if((m=text.match(/^(\d+(?:\.\d+)?)% increased (Damage|Skill Speed) if you've consumed a Frenzy Charge in the past 8 seconds$/i))){
  const key=m[2].toLowerCase()==='damage'?'inc':'speed'
  return [key,+m[1],'지난 8초 안에 격분 충전을 소모한 경우 '+(key==='inc'?'피해':'스킬 속도')+' '+m[1]+'% 증가']
 }
}

// The caller chooses eligible, allocated passives and actually linked
// supports. Never infer a stat from a name, ID or unrelated subskill.
export function chargeMods(record,skill,gemLevel,opts={}){
 const out={applied:[],skipped:[]}
 if(skill?.id!=='Spiral_Volley'||!record)return out
 const level=Number(gemLevel)
 const lines=record.stats??[...(record.staticLines||[]),...(record.modLines?.[level-1]||[])]
 const relevant=lines.filter(t=>typeof t==='string'&&/\bcharges?\b/i.test(t)&&!/(?:flask|charm) charges?/i.test(t)).map(normalize)
 if(!relevant.length)return out
 if(record.unreviewed||skill.unreviewed||!Number.isInteger(level)||level<(skill.tier??1)||level>20){
  out.skipped.push('패치 검토 상태와 주력 젬 레벨을 확인하세요.')
  return out
 }
 const selected=new Map()
 for(const text of new Set(relevant)){
  const row=readEffect(text)
  if(!row){
   out.skipped.push('격분 충전 계산에 반영되지 않은 효과 · '+text)
   continue
  }
  const [key,value,label]=row
  if(!Number.isFinite(value)||value<=0||(['gain','keep','double'].includes(key)&&value>100)){
   out.skipped.push('충전 효과의 수치 범위를 확인하세요 · '+text)
   continue
  }
  if((key==='inc'||key==='speed')&&opts.recent!==true){
   out.skipped.push('최근 소모 조건 미선택 · '+label)
   continue
  }
  if(selected.has(key)&&selected.get(key)?.[1]!==value){
   selected.set(key,null)
   out.skipped.push('한 항목의 충전 효과 수치가 서로 다릅니다 · '+text)
   continue
  }
  selected.set(key,row)
 }
 for(const row of selected.values()){
  if(!row)continue
  const [key,value,label]=row
  if(key==='inc'||key==='speed')(out.charged??={})[key]=value
  else if(Object.hasOwn(elements,key))((out.charged??={}).extra??={})[key]=value
  else out[key]=value
  out.applied.push(label)
 }
 return out
}
