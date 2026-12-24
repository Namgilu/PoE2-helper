// Only complete, recognised stat templates may select gems. A tag by itself
// cannot establish that an attack uses the weapon or that a spell deals damage.
const weapons=new Map(Object.entries({
 활:'활',화살통:'활',쇠뇌:'석궁',창:'창',육척봉:'육척봉',부적:'원시',단검:'단검 및 덫',
 '한손 철퇴':'철퇴','양손 철퇴':'철퇴','한손 검':'검','양손 검':'검'
}))
const unrestricted=new Set(['장화','갑옷','투구','장갑','반지','목걸이','허리띠'])
const shields=new Set(['거대 방패','버클러','타지','문양 방패','집중구','셉터'])
const elements=['화염','냉기','번개']
const tagged=(s,tag)=>tag==='원소'?elements.some(t=>s.tags.includes(t)):s.tags.includes(tag)
const ammoLock='탄약 장전 또는 발사 불가'
export const uniqueBlocksSkill=(item,s)=>tagged(s,'탄약')&&item.stats.includes(ammoLock)
const fact=(s,pattern)=>[...s.facts||[],...s.staticLines||[]].some(t=>pattern.test(t))
const attack=s=>tagged(s,'공격')&&s.damage?.weapon?.length&&!['징표','주문','버프','토템','덫'].some(t=>tagged(s,t))
const spell=s=>tagged(s,'주문')&&s.damage?.base&&!tagged(s,'공격')&&!tagged(s,'토템')
const bow=s=>attack(s)&&s.groups.includes('활')&&tagged(s,'투사체')
const minion=s=>tagged(s,'소환수')&&(tagged(s,'유지형')||['Raise_Zombie','Unearth'].includes(s.id))
const physical=s=>attack(s)&&Object.values(s.damage.conversion||{}).reduce((a,b)=>a+b,0)<100
const canImpale=s=>!fact(s,/\b(?:cannot|never) (?:inflict )?impales?\b/i)
const canBreakArmour=s=>!fact(s,/\b(?:cannot|never) break armou?r\b/i)
const criticalHit=s=>!fact(s,/\b(?:cannot|never) (?:deal |inflict )?crit(?:ical)?\b/i)&&
 (attack(s)||spell(s)&&s.damage.crit>0&&!tagged(s,'소환수'))
const ailments=[
 [/^(감전 확률|플레이어가 유발하는 감전의 강도) #% 증가$/,'번개',/cannot.*shock/i],
 [/^(점화 강도|인화성 강도|이 무기로 유발하는 점화의 강도) #% 증가$/,'화염',/cannot.*ignite/i],
 [/^동결 축적 #% 증가$/,'냉기',/cannot.*freeze/i],
 [/^(명중 시 #%의 확률로 출혈 유발|플레이어가 유발하는 출혈의 강도 #% 증가)$/,'물리',/cannot.*bleed/i]
]

const characterStats=[
 /^(힘|민첩|지능|모든 능력치|힘 및 민첩|힘 및 지능|민첩 및 지능|정신력|정확도|이동 속도|시야 반경|발견하는 아이템 희귀도) [+-]?#%?(?: 증가| 감소)?$/,
 /^(방어도|회피|방어도 및 회피|(?:방어도 및 |회피 및 )?에너지 보호막|에너지 보호막 최대치|방어도, 회피, 에너지 보호막|기절 한계치|막기 확률) [+-]?#%?(?: 증가| 감소)?$/,
 /^(?:화염|냉기|번개|모든 원소|카오스) 저항(?: 최대치)? [+-]?#%$/,
 /^(?:최대 )?(?:생명력|마나)(?: 최대치| 재생 속도| 회복 속도)? [+-]?#%?(?: 증가| 감소)?$/,
 /^#초마다 생명력(?:의)? #%? 재생$/,
 /^(처치한 적 하나당 (?:생명력|마나) # 획득|받은 피해의 #%를 (?:생명력|마나)로 회생)$/,
 /^(호신부 슬롯 #개 보유|능력치 요구사항 (?:없음|#% (?:증가|감소))|플레이어에게 적용되는 (?:출혈|점화|저주) 지속시간 #% 감소)$/,
 /^(?:플라스크|호신부) (?:충전 소모량|충전량) #% (?:증가|감소)$/,
 /^(?:(?:생명력|마나) 플라스크가 #초마다 충전 # 획득|플라스크로 얻는 (?:생명력|마나) 회복(?: 속도)? #% (?:증가|감소))$/
]
const penalties=[
 /^(탄약 장전 또는 발사 불가|재장전 속도 #% 감소)$/,
 /^재사용 대기시간 회복 속도 #% 감소$/,
 /주문의 투사체 (연쇄|갈라짐|관통) 불가$/,
 /^(?:공격 속도|시전 속도|공격 피해|주문 피해|(?:화염|번개|물리|냉기|카오스) 피해|재장전 속도|소환수 최대 생명력) #% (?:감폭|감소)$/,
 /^(?:정신력|시야 반경|이동 속도|최대 (?:마나|생명력)|생명력 회복 속도|기절 한계치|발견하는 아이템 희귀도) #% 감소$/,
 /^(?:모든 원소|카오스|냉기|번개|화염) 저항 -#%$/,
 /^(?:물리 피해 없음|능력치 요구사항 #% 증가|소환수의 부활 속도 #% 감속|#초마다 생명력의 #% 상실)$/,
 /^최대 권능 충전에 도달 시 (?:모든 권능 충전을 상실|감전 상태가 됨)$/
]

// Gem groups are broader than weapon requirements. In particular, shield
// attacks and traps are listed alongside mace and dagger attacks respectively.
function compatible(group,s){
 if(!tagged(s,'공격')&&!tagged(s,'형태 변환')&&s.groups.some(g=>['원소','비술','원시'].includes(g)))return true
 if(/방패/.test(s.desc)||tagged(s,'덫'))return false
 if(unrestricted.has(group))return true
 if(shields.has(group))return s.groups.some(g=>['창','철퇴','검','단검 및 덫'].includes(g))
 const required=weapons.get(group)
 return !!required&&s.groups.includes(required)&&(group!=='부적'||tagged(s,'형태 변환'))
}

const reasons={
 onHit:'직접 사용하는 스킬인지 확인하고 아이템에 적힌 발동 조건을 맞추세요.',
 blocked:'이 무기로는 탄약을 장전하거나 발사할 수 없습니다. 탄약이 필요한 스킬에는 다른 무기를 확인하세요.',
 reload:'탄약을 장전하는 석궁 스킬입니다. 재장전 속도와 발사 속도를 구분하세요.',
 repeat:'주변에 적이 없고 반복 가능한 활 공격이어야 합니다. 추가 반복이 모두 같은 적에게 명중하지는 않습니다.',
 mark:'징표를 거는 스킬입니다. 동시에 유지할 수 있는 대상 수와 징표가 발동해 사라지는 조건을 확인하세요.',
 totem:'토템을 소환하는 스킬입니다. 스킬 자체의 토템 제한과 총 소환 제한을 함께 확인하세요.',
 cooldown:'재사용 대기시간이 있는 스킬입니다. 회복 속도는 공격 속도나 장전 속도와 별도로 적용됩니다.',
 poison:'스킬 설명에 중독 유발 효과가 있습니다. 중독의 강도·지속시간·중첩과 명중 피해를 구분하세요.',
 poisonHit:'명중 시 중독시킬 수 있는 피해가 필요합니다. 물리·카오스 피해가 남는지, 중독을 유발할 수 있는지 확인하세요.',
 impaleWeapon:'이 무기로 명중해야 꿰뚫기를 유발합니다. 피해 전환 후 물리 피해가 남는지 확인하세요.',
 impaleFrozen:'이 무기로 동결된 적을 명중해야 꿰뚫기를 유발합니다. 꿰뚫기 강도 계산에 냉기 피해도 반영됩니다.',
 impaleCrit:'치명타로 명중해야 꿰뚫기를 유발합니다. 치명타 확률과 명중 시 남는 물리 피해를 확인하세요.',
 breakWeapon:'이 무기로 적을 명중해야 방어구를 파괴합니다. 한 번에 완전히 파괴되는지는 적의 방어도에 따라 달라집니다.',
 breakCrit:'치명타로 명중해야 방어구를 파괴합니다. 치명타 확률과 적의 남은 방어도를 확인하세요.',
 spellProjectile:'주문 투사체의 경로에 영향을 줄 수 있습니다. 반지의 좌우 위치와 투사체 자체의 제한을 확인하세요.',
 rain:'활로 화살 비를 내리는 효과입니다. 투사체 수가 늘어도 한 대상에 대한 명중 간격 제한이 있습니다.',
 flask:'활 공격 시 생명력 플라스크에 충전이 남아 있어야 합니다. 회복에 쓸 충전도 줄어듭니다.',
 attack:'무기 피해를 사용하는 공격입니다. 여러 효과 중 무기로 공격하는 부분을 확인하세요.',
 speed:'공격 속도가 공격 동작에 적용됩니다. 재사용 대기시간이나 지속 피해 주기는 별개입니다.',
 arrow:'화살의 비행 속도에 관련됩니다. 도착 시간과 명중 방식은 스킬마다 다릅니다.',
 projectile:'투사체에만 해당합니다. 관통·연쇄 등은 스킬의 제한과 대상 배치를 확인하세요.',
 quiver:'활에 화살통을 함께 착용하고 실제 화살통 옵션이 해당 공격에 적용되는지 확인하세요.',
 spell:'직접 피해를 주는 주문입니다. 소환수의 공격이나 별도 효과는 구분하세요.',
 cast:'직접 시전하는 주문의 시전 속도에 관련됩니다. 재사용 대기시간은 별개입니다.',
 level:'옵션에 명시된 스킬 분류와 젬 태그가 일치합니다. 레벨별 효과는 젬마다 다릅니다.',
 minion:'이 스킬이 소환한 소환수에 적용되는 효과입니다. 소환수 종류와 행동을 확인하세요.',
 charge:'이 충전을 소모하는 스킬입니다. 충전 획득 조건과 사용 시 남아 있는 개수를 확인하세요.',
 crit:'치명타를 낼 수 있는 명중에만 관련됩니다. 치명타 확률과 대상 조건을 확인하세요.',
 element:'같은 피해 유형의 태그가 있습니다. 실제로 그 유형의 피해를 주는 부분만 확인하세요.',
 area:'범위 효과가 있는 기술입니다. 범위가 달라져도 명중 횟수가 늘어난다고 볼 수 없습니다.',
 grant:'아이템 자체가 부여하는 스킬입니다. 별도로 장착할 젬을 뜻하지 않습니다.',
 ailment:'해당 상태 이상을 유발할 수 있는 피해 유형을 기준으로 골랐습니다. 명중 피해와 유발 조건을 확인하세요.',
 extra:'원래 피해를 바탕으로 추가 피해를 얻습니다. 피해 유형과 실제 전환 비율을 확인하세요.',
 leech:'조건에 맞는 피해로 명중해야 흡수할 수 있습니다. 피해 전환 후 남는 수치를 확인하세요.',
 range:'근접 타격의 사거리에 관련됩니다. 범위 피해 전체가 커지는 효과와 구분하세요.',
 general:'캐릭터 공통 능력치입니다. 이 옵션만으로 특정 스킬을 고르기 어렵습니다.',
 unknown:'원문만으로 적용 대상을 확정하기 어렵습니다. 스킬 설명과 실제 옵션을 확인하세요.',
 review:'패치 후 검토가 필요한 아이템입니다. 스킬 연결을 보류했습니다.'
}

function link(item,line,skills){
 const text=line.replace(/\([\d.]+[—–-][\d.]+\)|\d+(?:\.\d+)?/g,'#')
 const downside=penalties.some(pattern=>pattern.test(text))
 function result(kind,key,test){
  const matches=test?skills.filter(test):[]
  if(test&&!matches.length)return result('unknown','unknown')
  if(item.partial&&kind==='direct')kind='conditional'
  return {line,kind,reason:reasons[key],skills:matches,downside}
 }
 const direct=(key,test)=>result('direct',key,test)
 const conditional=(key,test)=>result('conditional',key,test)
 // Only explicit positive grants may add a missing finder effect. A bonus
 // against an afflicted enemy or a magnitude modifier is not a source.
 const grants=(tag,key,test)=>{
  const row=conditional(key,test)
  if(tag&&row.skills.length&&!item.partial&&!downside)row.grants=tag
  return row
 }
 if(item.unreviewed)return result('unknown','review')
 if(text===ammoLock)return direct('blocked',s=>tagged(s,'탄약'))
 if(/^재장전 속도 #% (증가|감소)$/.test(text))return direct('reload',s=>tagged(s,'탄약'))
 if(/^스킬 부여: /.test(text))return result('general','grant')
 if(characterStats.some(pattern=>pattern.test(text)))return result('general','general')
 // Only effects that apply to enemies on hit. Extraction, self-break and
 // bonuses against enemies with Fully Broken Armour do not apply the effect.
 if(text==='이 무기로 명중 시 꿰뚫기 #회 유발'&&weapons.has(item.group)&&!item.stats.includes('물리 피해 없음')){
  return grants('impale','impaleWeapon',s=>physical(s)&&canImpale(s))
 }
 if(text==='이 무기로 명중 시 동결된 적을 #번 꿰뚫음'&&weapons.has(item.group)&&
    item.stats.includes('꿰뚫기 강도 판정 시 냉기 피해를 물리 피해인 것처럼 간주')){
  return grants('impale','impaleFrozen',s=>attack(s)&&canImpale(s))
 }
 if(text==='치명타 명중이 #회 꿰뚫음'){
  return grants('impale','impaleCrit',s=>criticalHit(s)&&canImpale(s)&&
    (physical(s)||!weapons.has(item.group)&&spell(s)&&s.damage.base.phys))
 }
 if(weapons.has(item.group)&&(text==='명중 시 방어구 # 파괴'||text==='이 무기 명중으로 준 피해의 #%와 동일한 방어구 파괴')){
  return grants('armour-break','breakWeapon',s=>attack(s)&&canBreakArmour(s))
 }
 if(text==='치명타 명중 시 방어구 # 파괴'){
  return grants('armour-break','breakCrit',s=>criticalHit(s)&&canBreakArmour(s)&&(!weapons.has(item.group)||attack(s)))
 }
 const playerHit=s=>attack(s)||(!weapons.has(item.group)&&spell(s)&&!tagged(s,'소환수'))
 if(text==='이 무기로 주는 모든 피해가 전기 처형 축적')
  return grants('electrocute','ailment',s=>attack(s)&&!fact(s,/cannot.*electrocut/i))
 if(text==='명중의 번개 피해가 전기 처형 축적에 반영'||text==='명중의 카오스 피해가 전기 처형 축적에도 반영')
  return grants('electrocute','ailment',s=>playerHit(s)&&tagged(s,text.includes('번개')?'번개':'카오스')&&!fact(s,/cannot.*electrocut/i))
 if(text==='이 무기로 명중한 모든 피해가 고정 축적에 반영'||text==='물리 피해가 고정 유발')
  return grants('pin','ailment',s=>(text.startsWith('물리')?physical(s):attack(s))&&!fact(s,/cannot.*\bpin\b/i))
 if(text==='이 무기로 명중한 모든 피해가 냉각 강도에 반영')
  return grants('chill','ailment',s=>attack(s)&&!fact(s,/cannot.*chill/i))
 if(text==='명중 시 혼미')return grants('daze','ailment',s=>playerHit(s)&&!fact(s,/cannot.*daze/i))
 if(text==='명중 시 격노 # 획득')return grants('rage','onHit',playerHit)
 if(text==='직접 사용하는 강타 스킬이 추가 여진 유발')
  return grants('aftershock','onHit',s=>attack(s)&&tagged(s,'강타')&&!tagged(s,'발동')&&!fact(s,/cannot.*aftershock/i))
 if(/^징표 스킬 제한 \+#$|^플레이어의 징표 스킬의 효과 #% 증가$/.test(text)){
  return conditional('mark',s=>tagged(s,'징표')&&fact(s,/Limit \d+ Marked target/i))
 }
 if(/^소환 가능한 토템 최대치 \+#$/.test(text))return conditional('totem',s=>tagged(s,'토템'))
 const cooldown=text.match(/^(유탄 스킬의 )?재사용 대기시간 회복 속도 #% (증가|감소)$/)
 if(cooldown)return conditional('cooldown',s=>s.damage?.cooldownMS>0&&(!cooldown[1]||tagged(s,'유탄')))
 if(/^접근해 있는 적이 없을 경우 이 활의 반복 가능 공격의 반복 횟수 \+#$/.test(text)){
  return conditional('repeat',s=>bow(s)&&tagged(s,'반복 가능'))
 }
 if(/^활 비 스킬이 발사하는 투사체 개수 #% 증가$/.test(text)){
  return conditional('rain',s=>bow(s)&&fact(s,/Maximum \d+ arrow rain/i)&&!fact(s,/number of projectiles cannot be modified/i))
 }
 if(/^활 공격이 가능하면 생명력 플라스크 충전 최대치의 #%를 소모하여 플라스크의 생명력 회복량의 #%와 동일한 추가 물리 피해를 줌$/.test(text)){
  return conditional('flask',bow)
 }
 if(/^(플레이어가 유발하는 중독의 강도 #% 증가|중독 지속시간 #% 증가|대상이 동시에 영향을 받을 수 있는 플레이어의 중독 효과 개수 \+#|대상을 중독시킬 때 대상 실명)$/.test(text)){
  return grants(text==='대상을 중독시킬 때 대상 실명'?'blind':'','poison',s=>!tagged(s,'소환수')&&!fact(s,/cannot.*poison/i)&&
    fact(s,/chance to poison on hit|poisons targets|inflicts (?:necrotic )?poison on/i))
 }
 if(/^(공격 )?명중 시 #%의 확률로 중독 유발$|^이 무기로 명중 시 항상 중독 유발$|^주문 피해 명중 시 #%의 확률로 중독 유발$/.test(text)){
  const attacks=text.startsWith('공격')||text.startsWith('이 무기')
  return grants('poison','poisonHit',s=>!fact(s,/cannot.*poison/i)&&(
   (!attacks&&!weapons.has(item.group)&&spell(s)&&(tagged(s,'물리')||tagged(s,'카오스')))||
   (!text.startsWith('주문')&&attack(s)&&(tagged(s,'카오스')||physical(s)&&!item.stats.includes('물리 피해 없음')))))
 }
 if(/^(?:(왼쪽|오른쪽) 반지 슬롯: )?주문의 투사체(가 갈라짐| (연쇄|갈라짐|관통) 불가| 연쇄 \+#회)$/.test(text)){
  const restriction=text.includes('연쇄')?/cannot.*chain/i:text.includes('갈라')?/cannot.*fork/i:/cannot.*pierce/i
  return grants(text.includes('연쇄')?'chain':'fork','spellProjectile',s=>spell(s)&&tagged(s,'투사체')&&!fact(s,restriction))
 }
 if(/^투사체가 대상 \+#개를 향해 분할$|^화살이 갈라짐$/.test(text)){
  const restriction=text.includes('분할')?/cannot.*split/i:/cannot.*fork/i
  return grants(text==='화살이 갈라짐'?'fork':'','projectile',s=>bow(s)&&!fact(s,restriction)&&!fact(s,/Maximum \d+ arrow rain/i))
 }
 if(/^이 무기 사용 시 근접 타격 범위 #% 증가$/.test(text)){
  return direct('range',s=>attack(s)&&tagged(s,'근접')&&tagged(s,'타격'))
 }
 if(/^물리 공격 피해의 #%를 (생명력으로|마나로) 흡수$/.test(text)&&!item.stats.includes('물리 피해 없음')){
  return grants(text.includes('생명력')?'life-leech':'mana-leech','leech',physical)
 }
 if(/^주문 피해의 #%를 생명력으로 흡수$/.test(text))return grants('life-leech','leech',spell)
 if(/^(?:이 무기로 공격 시 )?물리 피해의 #%를 (?:각 원소의 추가|추가 (?:화염|냉기|번개|카오스)) 피해로 획득$|^공격이 물리 피해의 #%를 카오스 피해로 획득$/.test(text)){
  return conditional('extra',physical)
 }
 if(/^(공격이 )?피해의 #%를 추가 (화염|냉기|번개|카오스|물리) 피해로 획득$/.test(text)){
  return conditional('extra',s=>attack(s)||(!text.startsWith('공격이')&&!weapons.has(item.group)&&spell(s)))
 }
 if(text==='이 무기로 명중한 모든 피해가 동결 축적에 반영'){
  return grants('freeze','ailment',s=>attack(s)&&!fact(s,/cannot.*freeze/i))
 }
 for(const [pattern,type,excluded] of ailments){
  if(!pattern.test(text))continue
  const added=item.stats.some(line=>line.startsWith(type+' 피해 ')&&line.endsWith(' 추가'))
  return grants(text.includes('출혈 유발')?'bleed':'','ailment',s=>{
   if(fact(s,excluded))return false
   if(!weapons.has(item.group)&&spell(s))return tagged(s,type)
   if(type==='물리')return physical(s)&&!item.stats.includes('물리 피해 없음')
   return attack(s)&&(added||tagged(s,type))
  })
 }

 const levels=text.match(/^모든(?: (물리|화염|냉기|번개|카오스|원소|소환수|근접|투사체|공격|활))?( 주문)? 스킬 레벨 [+-]#$/)
 if(levels){
  const [,tag,magic]=levels
  return direct('level',s=>(!magic||tagged(s,'주문'))&&(!tag||(tag==='활'?bow(s):tagged(s,tag))))
 }
 if(/^공격 속도 #%(?: 증가| 감소)$/.test(text)){
  return direct('speed',s=>attack(s)&&s.damage.speed&&!fact(s,/attack speed cannot be modified|instead of attack speed/i))
 }
 if(/^공격 피해 #% (증가|감소|증폭|감폭)$/.test(text)||
    /^(공격 시 )?(물리|화염|냉기|번개|카오스) 피해 #~# 추가$/.test(text)||
    (/^물리 피해 (#% (증가|감소)|없음)$/.test(text)&&weapons.has(item.group))){
  return direct('attack',attack)
 }
 if(/^화살 속도 #% (증가|감소)$/.test(text)){
  return conditional('arrow',s=>bow(s)&&/화살/.test(s.desc)&&!fact(s,/projectile speed cannot be modified/i))
 }
 if(/^장착 중인 화살통으로 받는 보너스 #% 증가$/.test(text))return conditional('quiver',bow)
 if(/^활 공격 시 추가 투사체를 발사할 초과 확률 \+#%$/.test(text)){
  return conditional('projectile',s=>bow(s)&&!fact(s,/number of projectiles cannot be modified/i))
 }
 if(/^(이 무기의 )?투사체 속도 #% (증가|감소)$/.test(text)){
  return conditional('projectile',s=>tagged(s,'투사체')&&(attack(s)||(!weapons.has(item.group)&&spell(s)))&&!fact(s,/projectile speed cannot be modified/i))
 }
 if(/^투사체 공격 시 (#% 확률로 연쇄|#회 추가 연쇄)$/.test(text)){
  return grants('chain','projectile',s=>attack(s)&&tagged(s,'투사체')&&!fact(s,/cannot.*chain/i))
 }
 if(/^(대상을 관통할 초과 확률 \+#%|공격 투사체가 #번 이상 관통하면 돌아옴|투사체가 관통한 횟수 하나당 (해당 투사체의 명중 피해|치명타 명중 확률) #% 증가)$/.test(text)){
  return grants(text.startsWith('대상을 관통할')?'pierce':'','projectile',s=>attack(s)&&tagged(s,'투사체')&&!fact(s,/cannot.*pierce/i))
 }
 if(/^주문 피해 #% (증가|감소|증폭|감폭)$/.test(text))return direct('spell',spell)
 if(/^시전 속도 #% (증가|감소)$/.test(text))return direct('cast',s=>spell(s)&&s.damage.castMS&&!tagged(s,'발동')&&!fact(s,/cast speed cannot be modified/i))
 if(/^소환수(가 주는 피해| 최대 생명력) #% (증가|감소)$/.test(text)){
  return conditional('minion',s=>minion(s)&&(!text.includes('피해')||s.id!=='Skeletal_Cleric'))
 }
 if(/^소환수(의 부활 속도 #% (가속|감속)| 스킬의 점유 효율 #% 증가)$/.test(text)){
  return conditional('minion',s=>minion(s)&&tagged(s,'유지형')&&tagged(s,'언데드'))
 }
 const charge=text.match(/^(?:(?:시신 소모 시|명중 시|치명타 명중 시) #%의? 확률로 |달리는 중 #초마다 )?(격분|권능|인내) 충전(?: 최대치 \+#| #? ?획득|을 소모할 때마다 .+ 획득)$/)
 if(charge){
  const consume=new RegExp(charge[1]+' 충전(?:을|이)? (?:모두 |\\d+개를 )?(?:소모|소진)')
  return conditional('charge',s=>consume.test(s.desc))
 }
 if(/^효과 범위 #% (증가|감소)$/.test(text))return conditional('area',s=>tagged(s,'효과 범위')&&(attack(s)||spell(s)))
 const type=text.match(/^(물리|냉기|화염|번개|카오스|원소) 피해 #% (증가|감소|증폭|감폭)$/)
 if(type)return conditional('element',s=>tagged(s,type[1])&&(attack(s)||spell(s)))
 const crit=text.match(/^(?:(주문|공격) )?치명타 (?:명중 )?(?:확률|피해 보너스) (?:\+#%|#% (?:증가|감소))$/)
 if(crit)return conditional('crit',s=>!fact(s,/cannot (?:deal |inflict )?critical/i)&&
   ((crit[1]!=='주문'&&attack(s))||(crit[1]!=='공격'&&!weapons.has(item.group)&&spell(s)&&s.damage.crit)))

 return result('unknown','unknown')
}

export function uniqueSkillLinks(data,item){
 const skills=data.skills.filter(s=>compatible(item.group,s))
 const available=skills.filter(s=>!uniqueBlocksSkill(item,s))
 return item.stats.filter(line=>!line.includes('(Hidden)')).map(line=>link(item,line,line===ammoLock?skills:available))
}
