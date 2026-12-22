// Public RePoE stat tables, restricted to one identifiable hit. Do not
// interpolate missing levels or reuse stats from a different component.
export function damageData(skill,gemLevel){
 const level=Number(gemLevel),d=skill?.damage,notes=[]
 const manual=note=>({kind:'manual',level,notes:[note],source:'기본 수치 직접 확인'})
 if(!Number.isInteger(level)||level<1||level>20)return manual('젬 레벨을 1~20 사이의 정수로 선택하세요.')
 if(level<skill?.tier)return manual(`${skill.name}의 최소 젬 레벨은 ${skill.tier}입니다. 젬 레벨을 올려 주세요.`)
 if(skill?.unreviewed)return manual('패치로 효과가 변경되어 수치를 다시 확인해야 합니다.')
 if(!d){
  if(['Flame_Wall','Incinerate'].includes(skill?.id))return manual('점화 계산용 피해 범위를 명중 피해로 사용할 수 없습니다.')
  return manual('직접 타격에 해당하는 단일 피해 수치를 확인할 수 없습니다. 소환수, 지속 피해, 조건에 따라 달라지는 효과는 별도로 확인하세요.')
 }
 const i=level-1
 const out={notes,level,source:`RePoE · 젬 ${level}레벨 · ${d.component||(d.ammo?'발사 탄환':'기본 타격')}`}
 if(d.weapon){
  if(!(d.weapon[i]>0))return manual('해당 젬 레벨의 공격 피해 배율이 없습니다.')
  out.kind='attack'
  out.effectiveness=d.weapon[i]
  if(skill.id==='Toxic_Domain'){
   if(!d.domain?.[i]||d.component!=='농포 폭발')return manual('농포 피해 배율이 확인되지 않아 계산을 보류합니다.')
   notes.push(`농포 1회 폭발의 공격 피해 ${out.effectiveness}%만 적용합니다. 영역의 표기 배율 ${d.domain[i]}%는 별도 명중 피해를 주지 않습니다. 실제 초당 농포 폭발 횟수를 입력하세요.`)
  }else{
   out.speed=d.speed
  }
  if(d.shield){
   out.shield=true
   notes.push('방패 기반 공격입니다. 방패 방어도에 비례한 추가 피해와 방패의 공격 수치를 직접 입력하세요.')
  }
  if(d.ammo)notes.push('탄환 발사 기준입니다. 재장전까지 포함한 초당 발사 횟수를 직접 입력하면 더 정확합니다.')
  if(d.measured){
   out.requiresRate=true
   notes.push(d.measured+' 실측 초당 발동 횟수를 입력하세요.')
  }
 }else if(d.base){
  out.kind='spell'
  out.effectiveness=100
  out.rate=1000/d.castMS
  out.base={}
  for(const [type,rows] of Object.entries(d.base)){
   const pair=rows[i]
   if(pair?.length!==2||!(pair[1]>0)||pair[0]<0||pair[0]>pair[1])return manual('해당 레벨의 기본 주문 피해를 확인할 수 없습니다.')
   out.base[type]=[...pair]
  }
  notes.push('젬의 기본 주문 피해 1회 기준입니다. 별도 지속 피해와 시체 생명력 등에 따른 추가 피해는 제외합니다.')
 }else return manual('피해 유형 확인이 필요합니다.')
 if(d.crit!=null)out.crit=d.crit
 if(d.cooldownMS)out.cooldown=d.cooldownMS/1000
 if(d.conversion)out.conversion={...d.conversion}
 if(d.channel)notes.push('집중 유지 시간과 실제 타격 간격에 따라 결과가 달라집니다. 실측 초당 발동 횟수를 입력하세요.')
 if(d.multi)notes.push('다른 단계나 추가 폭발의 피해는 합산하지 않습니다.')
 if(skill.id==='Spiral_Volley')notes.push('한 적에게 맞는 화살 1발 기준입니다. 전체 화살 수와 연쇄 횟수를 곱하지 않습니다.')
 if(skill.id==='Spark')notes.push('같은 시점에 발사한 투사체는 같은 적을 초당 한 번만 명중할 수 있습니다.')
 return out
}
