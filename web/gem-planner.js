// Offline gem planning. Source links in skill.supports are curated candidates,
// not proof of every possible socket combination. No provider or network access.
const spiritKey='정신력 점유'
const clamp=(value,lo,hi,fallback)=>Number.isFinite(Number(value))?Math.max(lo,Math.min(hi,Math.floor(Number(value)))):fallback
const amount=(value,fallback=0)=>clamp(value,0,100000,fallback)
export const gemLevelAt=Object.freeze([0,1,3,6,10,14,18,22,26,31,36,41,46,52,58,64,66,72,78,84,90])
const supportDrop=[0,1,16,33,45,55] // item levels, never character equip requirements
const byScore=(a,b)=>Number(b.selected)-Number(a.selected)||Number(b.eligible)-Number(a.eligible)||b.score-a.score||a.tier-b.tier||a.id.localeCompare(b.id,'en')
const family=id=>id==='Pure_Brutality'?'Brutality':id.replace(/_(?:I|II|III|IV|V|VI)$/,'')
const setOf=a=>new Set(Array.isArray(a)?a:[])
const wholeCost=(g,lv)=>g.costs?.[spiritKey]?.[lv-1]??0
const selectedCost=rows=>rows.reduce((a,r)=>a+(r.selected?r.cost:0),0)
function context(skill,options){
 const tags=new Set(skill.tags)
 const has=t=>tags.has(t)
 const text=[skill.desc,...skill.facts||[]].join(' ')
 const atk=has('공격'),spell=has('주문'),minion=has('소환수'),player=!minion&&!has('토템')&&!has('덫')
 const hit=player&&(atk||spell)&&!['징표','저주','버프','함성'].some(has)
 const fire=has('화염'),cold=has('냉기'),lightning=has('번개'),element=fire||cold||lightning
 const bow=(options.weapon||skill.groups?.[0])==='활'
 const consumes=/격분 충전[^.]{0,35}소모|(?:per |a )?Frenzy Charges? (?:Consu|was Consu)|consum\w* (?:a |all )?Frenzy Charges?/i.test(text)
 return {tags,has,text,atk,spell,minion,player,hit,fire,cold,lightning,element,bow,consumes,
  boss:options.focus==='boss',def:options.focus==='survival',damage:options.focus==='damage',weapon:options.weapon||skill.groups?.[0],
  poison:has('중독')||/중독|poison/i.test(text),bleed:has('출혈')||/출혈|bleed/i.test(text),
  chaos:has('카오스'),physical:has('물리')||atk&&!element&&!has('카오스')}
}

// Match families and the actual mechanic, and keep costs separate from damage.
// Automatic picks avoid build-defining restrictions, which remain visible for
// manual comparison. Refuse conflicting family variants in the same skill.
const opposed=[
 ['Short_Fuse','Long_Fuse'],['Prolonged_Duration','Less_Duration'],['Prolonged_Duration','Compressed_Duration'],
 ['Elemental_Focus','Shock_Conduction','Electrocute','Freeze','Ignition','Deep_Freeze','Glaciation'],
 ['Brutality','Lightning_Attunement','Fire_Attunement','Cold_Attunement','Elemental_Armament','Elemental_Penetration'],
 ['Pin','Overpower','Devastate','Stun'],['Pierce','Chain','Fork','Gambleshot'],['Fork','Chain','Gambleshot'],
 ['Gambleshot','Chain','Ricochet'],['Electrocute','Shock_Conduction'],['Life_Leech','Lifetap']
]
function conflicts(a,b){
 if(a===b)return true
 return opposed.some(([leader,...others])=>a===leader&&others.includes(b)||b===leader&&others.includes(a))
}
export const incompatibleSupports=(a,b)=>a!==b&&conflicts(family(a),family(b))
function supportRank(s,c,spirit){
 const id=family(s.id)
 let caution='',auto=true,score=20,reason='공개 젬 자료에서 이 스킬의 연결 후보로 제시한 보조입니다.'
 if(spirit){
  score=24
  reason='유지형 스킬의 추천 보조입니다. 기본 점유와 추가 점유를 합산하세요.'
  if(id==='Charge_Profusion'){score=95;reason='충전을 생성할 때 추가로 얻을 기회를 만듭니다.'}
  if(id==='Lunar_Bombardment'&&c.consumes){score=81;reason='격분 충전을 획득한 뒤 사용하는 공격과 연계됩니다.'}
  if(id==='Vitality'){score=70;reason='활성화 중 생명력 재생을 보완합니다.'}
  if(id==='Clarity'){score=68;reason='마나 재생을 보완할 때 검토하세요.'}
  if(id==='Precision'&&c.atk){score=66;reason='공격의 정확도를 보완할 때 검토하세요.'}
 }else if(id==='Perpetual_Charge'){
  score=120;reason='충전 소모의 혜택을 얻으면서 확률적으로 충전을 남깁니다.';caution='첫 충전을 얻는 수단은 따로 필요합니다.'
 }else if(id==='Charge_Profusion'){
  score=100;reason='원래 충전을 생성하는 스킬의 충전 수급을 돕습니다.'
 }else if(id==='Bidding'||id==='Feeding_Frenzy'||id==='Minion_Mastery'){
  score=92;reason='소환수 자체의 효과를 강화하는 선택지입니다.'
 }else if(id==='Elemental_Armament'&&c.element||id==='Elemental_Penetration'&&c.element){
  score=82;reason='해당 스킬이 주는 원소 피해와 연계됩니다.'
 }else if(id==='Rapid_Attacks'||id==='Rapid_Casting'){
  score=76;reason='공격 또는 시전 간격을 줄입니다.';caution='같은 시간에 소모하는 자원이 늘 수 있습니다.'
 }else if(id==='Efficiency'){
  score=68;reason='반복 사용 시 자원 부담을 줄입니다.';caution='정신력 점유를 줄이지는 않습니다.'
 }else if(id==='Chain'||id==='Ricochet'||id==='Multishot'||id==='Fork'||id==='Magnified_Area'){
  score=c.boss?12:id==='Chain'?82:64
  if(c.boss&&id!=='Magnified_Area')auto=false
  reason='여러 적을 상대할 때 공격이 닿는 범위를 넓힙니다.'
  caution=id==='Chain'?'연쇄 후 명중 피해 감폭 여부와 주변의 다음 대상을 확인하세요.':'같은 적에게 여러 번 명중할 수 있는지 확인하세요.'
 }else if(id==='Heft'&&c.physical){
  score=78;reason='물리 명중 피해의 최대치를 높입니다.';caution='활이나 무기의 실제 물리 피해 비중을 확인하세요.'
 }else if(id==='Cooldown_Recovery'||id==='Second_Wind'){
  score=62;reason='재사용 대기시간이 있는 스킬의 사용 간격을 조절합니다.'
 }else if(id==='Prolonged_Duration'||id==='Short_Fuse'){
  score=59;reason=id==='Short_Fuse'?'기폭 대기시간을 줄입니다.':'스킬 효과를 더 오래 유지합니다.'
 }else if(id==='Brutality'){
  auto=false;caution='다른 피해 유형이 줄어듭니다. 원소 추가 피해와 함께 쓰기 전에 대조하세요.'
 }else if(id==='Elemental_Focus'||id==='Electrocute'||id==='Pin'){
  auto=false;caution='상태 이상이나 기절을 막을 수 있습니다. 다른 젬의 발동 조건을 확인하세요.'
 }else if(['Hourglass','Hit_and_Run','Lifetap','Stoicism','Gambleshot','Long_Fuse','Impale','Alignment','Considered_Casting','Heavy_Swing'].includes(id)){
  auto=false;caution='사용 제약 또는 별도 운용 조건이 있습니다. 아래 원문을 먼저 확인하세요.'
 }else{
  const match=['중독','출혈','소환수','공격','주문','투사체','지속시간','근접','효과 범위','냉기','화염','번개','카오스','물리','함성','유탄','토템','덫'].filter(t=>c.has(t)&&(s.tags.includes(t)||s.desc.includes(t)))
  if(match.length){score+=match.length*7;reason=`주력 젬과 ${match.slice(0,3).join('·')} 효과가 맞는 연결 후보입니다.`}
  if(c.poison&&s.desc.includes('중독')||c.bleed&&s.desc.includes('출혈'))score+=39
 }
 if(c.boss&&/처치|on Kill/.test(s.desc)){score-=30;caution='처치가 필요한 효과는 단독 보스전에서 끊길 수 있습니다.'}
 if(!spirit&&c.damage){
  if(/피해(?:를|가|량이)? (?:증가|증폭|커지)|more .*Damage/i.test(s.desc+' '+(s.facts||[]).join(' ')))score+=19
  if(['Rapid_Attacks','Rapid_Casting','Elemental_Armament','Heft'].includes(id))score+=10
 }
 if(!spirit&&c.def&&/회복|생명력.*흡수|실명|기절 축적|고정 축적/.test(s.desc))score+=22
 if(!spirit&&!caution&&/하지만|대신|감폭|감소|할 수 없/.test(s.desc)){
  caution='효과 설명에 불이익이나 제약이 있습니다. 연결 전에 확인하세요.'
  if(score<50)auto=false
 }
 if(!spirit&&c.bleed&&s.facts?.some(line=>/^Supported Skills cannot inflict Bleeding/i.test(line))){
  auto=false
  caution='사용 제약 또는 별도 운용 조건이 있습니다. 아래 원문을 먼저 확인하세요.'
 }
 if(s.unreviewed){reason='패치로 효과가 바뀌어 설명을 다시 확인해야 합니다.';caution='자동 조합에서 제외했습니다.';auto=false}
 return {score:score+s.tier,reason,caution,auto}
}
function supportRows(source,ctx,all,lv,maxTier,spirit=false){
 const rows=[]
 for(const id of setOf(source.supports)){
  const g=all.get(id)
  if(!g)continue
  const rank=supportRank(g,ctx,spirit)
  const known=Number.isInteger(supportDrop[g.tier])
  rows.push({...g,...rank,family:family(g.id),selected:false,cost:wholeCost(g,lv),
    minItemLevel:supportDrop[g.tier],eligible:!g.unreviewed&&known&&g.tier<=maxTier,
    caution:g.tier>maxTier?'설정한 보조 젬 등급을 초과합니다.':rank.caution})
 }
 return rows.sort(byScore)
}
function chooseSupports(rows,ids,slots,maxSpirit,warnings,label,level,preferred){
 const manual=Array.isArray(ids),selected=setOf(ids)
 const picked=[]
 // Only take IDs from the preview. Resolve them against the current skill,
 // then apply all automatic checks. A manual selection (even []) wins.
 const preferredIds=!manual&&Array.isArray(preferred)?new Set(preferred.map(g=>g?.id)):null
 const order=manual||preferredIds?[...(manual?selected:preferredIds)].map(id=>rows.find(r=>r.id===id)):rows
 for(const row of order){
  if(!row||!row.eligible){if(manual)warnings.push(`${label}에 연결할 수 있는 보조 젬인지 확인하세요.`);continue}
  if(!manual&&(!row.auto||row.cost>maxSpirit||row.score<20||row.minItemLevel>level))continue
  const clash=picked.find(p=>conflicts(row.family,p.family))
  if(clash&&clash.family===row.family){
   if(manual)warnings.push(`${clash.name}과 ${row.name}은 같은 계열이므로 한 가지만 반영했습니다.`)
   continue
  }
  if(clash&&!manual)continue
  if(picked.length>=slots){if(manual)warnings.push(`${label}에 설정한 보조 홈 ${slots}개를 초과해 나머지는 제외했습니다.`);break}
  if(clash)warnings.push(`${clash.name}과 ${row.name}은 효과가 충돌할 수 있습니다. 발동 조건을 함께 확인하세요.`)
  row.selected=true
  maxSpirit-=row.cost
  picked.push(row)
 }
 return rows.sort((a,b)=>preferredIds&&a.selected&&b.selected?picked.indexOf(a)-picked.indexOf(b):byScore(a,b))
}

// Only high-confidence matches enter the automatic combination. Other
// effects are available for manual comparison and explicitly list assumptions.
function spiritRank(g,c,main,skill){
 const {has,weapon,hit,fire,cold,lightning,poison,bleed,chaos,atk,spell,def,boss,minion,consumes}=c
 const {id}=g
 const match=g.groups?.includes(weapon)
 const elementalBlock=main.has('Elemental_Focus')
 const martial=['활','창','철퇴','검','석궁','육척봉','단검 및 덫'].includes(weapon)
 const score=(n,why,warn='',auto=true)=>({score:n,reason:why,caution:warn,auto})
 const choice=(n,why,warn)=>score(n,why,warn,false)
 if(g.unreviewed)return choice(-20,g.desc,'효과가 변경되어 수동 확인이 필요합니다.')
 if(!skill.unreviewed)switch(id){
 case 'Combat_Frenzy':
  if(consumes)return score(def?82:140,'격분 충전을 얻어 주력 스킬의 소모 효과를 준비합니다.','적을 동결·전기 처형·고정하는 별도 수단이 필요합니다. 감전만으로는 발동하지 않으며 획득 간격이 있습니다.')
  if(hit&&(cold||main.has('Pin')||main.has('Electrocute')))return choice(49,'동결·고정·전기 처형을 활용하면 격분 충전을 얻습니다.','격분 충전을 소비할 스킬이 있는지 확인하세요.')
  break
 case 'Wind_Dancer':
  if(martial)return score(def?142:c.damage?44:weapon==='활'?92:68,'회피 단계를 쌓아 생존을 보조합니다.','무도 무기가 필요합니다. 피격 시 단계를 잃으므로 회피 장비와 함께 확인하세요.')
  break
 case 'Time_of_Need':return score(def?125:48,'주기적으로 생명력을 회복하고 저주와 원소 상태 이상을 제거합니다.','즉시 발동하는 방어 수단도 준비하세요.')
 case 'Alchemists_Boon':return score(def?82:32,'전투 중 플라스크 충전 확보에 도움이 됩니다.')
 case 'Attrition':
  if(hit)return score(boss?130:37,'희귀·고유 적과의 장기전에서 명중 피해를 강화합니다.','전투 시간이 짧으면 효과를 쌓기 어렵습니다.')
  break
 case 'War_Banner':
  if(atk&&c.player)return score(def?43:boss?84:c.damage?86:63,'공격으로 영광을 모은 뒤 깃발을 꽂아 공격을 강화합니다.','영광을 채우고 직접 깃발을 설치해야 합니다.')
  break
 case 'Defiance_Banner':
  if(atk&&c.player)return score(def?86:28,'공격으로 영광을 모아 설치하는 방어용 깃발입니다.','공격 후 깃발을 직접 설치해야 합니다.')
  break
 case 'Dread_Banner':
  if(hit&&atk)return choice(55,'깃발을 설치해 원소 상태 이상 한계치와 최대 저항을 보완합니다.','영광을 쌓고 특정 위치에 설치해야 합니다.')
  break
 case 'Herald_of_Thunder':
  if(hit&&atk&&lightning)return score(boss?11:110,'감전된 적을 비전령 공격 명중으로 처치한 뒤 후속 공격을 강화합니다.',main.has('Electrocute')||elementalBlock?'선택한 보조가 감전 유발을 막을 수 있어 다른 감전 수단이 필요합니다.':'감전과 처치가 필요해 단독 보스전에서는 유지하기 어렵습니다.',!boss&&!main.has('Electrocute')&&!elementalBlock)
  break
 case 'Herald_of_Ice':
  if(hit&&atk&&cold)return score(boss?11:110,'비전령 공격 명중으로 적을 산산이 조각내면 주변에 폭발 피해를 줍니다.','동결과 산산조각 조건을 확인하세요. 단독 보스전에서는 유지하기 어렵습니다.',!boss&&!elementalBlock)
  break
 case 'Herald_of_Ash':
  if(hit&&atk&&(fire||c.physical))return choice(boss?8:44,'비전령 공격으로 과잉살상 피해를 내면 주변 적을 노릴 수 있습니다.','적을 처치하기 전에는 이 폭발을 기대하지 마세요.')
  break
 case 'Herald_of_Plague':
  if(poison&&c.player)return score(boss?9:105,'중독된 적을 처치하면 주변 적에게 중독을 퍼뜨립니다.','주변 적과 처치가 필요합니다.',!boss)
  break
 case 'Plague_Bearer':
  if(poison&&c.player)return score(108,'내가 부여한 중독 피해의 일부를 저장했다가 방출합니다.','적에게 실제로 중독을 부여해야 하며 방출은 직접 사용합니다.')
  break
 case 'Herald_of_Blood':
  if(bleed&&c.player)return score(104,'출혈을 강화하고 혈액상실 상태의 적 처치 시 폭발을 노립니다.','출혈과 혈액상실을 따로 확인하세요.')
  break
 case 'Withering_Presence':
  if(chaos||poison)return score(80,'적에게 접근해 위축을 유발해 카오스 피해를 보완합니다.','주변 적에게만 적용됩니다.')
  break
 case 'Ravenous_Swarm':
  if(poison||minion)return choice(61,'접근한 적을 곤충 무리가 공격하고 중독시킵니다.','소환수가 건 중독은 직접 건 중독과 구분하세요.')
  break
 case 'Raging_Spirits':case 'Spirits_of_Solerai':
  if(spell&&fire&&hit)return score(id==='Raging_Spirits'?99:82,'직접 화염 주문을 쓰면서 추가 유령을 불러냅니다.','발동으로 시전한 주문과 직접 시전한 주문을 구분하세요.')
  break
 case 'Grim_Feast':
  if(minion&&/부활/.test(c.text))return score(112,'부활 소환수 사망 시 잔류물로 부활 준비를 돕습니다.','잔류물을 줍고 부활 스킬을 사용해야 합니다.')
  break
 case 'Cast_on_Minion_Death':
  if(minion&&has('유지형'))return choice(84,'유지형 소환수가 처치되면 에너지를 모아 장착한 주문을 발동합니다.','함께 장착할 주문과 소환수 사망 빈도를 확인하세요.')
  break
 case 'Sacrifice':
  if(minion&&has('언데드'))return choice(68,'부활하는 언데드 소환수를 시신 대용으로 쓸 수 있습니다.','부활이 느려집니다. 시신 소모 스킬이 있을 때만 고려하세요.')
  break
 case 'Mana_Remnants':
  if(c.element&&c.player)return score(boss?18:66,'원소 상태 이상을 활용해 마나 잔류물을 만들 수 있습니다.','상태 이상과 잔류물 회수를 확인하세요.',!elementalBlock&&!boss)
  break
 case 'Siphon_Elements':
  if(/주입/.test(c.text))return score(106,'동결·감전·점화로 주입 잔류물을 얻을 기회를 만듭니다.','상태 이상과 주입 잔류물 회수 여부를 확인하세요.',!elementalBlock)
  break
 case 'Overwhelming_Presence':
  if(hit&&(has('근접')||c.element))return score(has('근접')?73:43,'주변 적에게 기절과 원소 상태 이상을 유발하기 쉽게 합니다.','접근한 적에게만 적용됩니다.',!elementalBlock&&!main.has('Pin'))
  break
 case 'Archmage':
  if(hit&&spell&&!has('집중 유지'))return choice(84,'비집중 유지 주문에 최대 마나 기반 추가 번개 피해를 제공합니다.','최대 마나 기반 추가 소모량을 감당할 수 있을 때 선택하세요.')
  break
 case 'Blasphemy':
  if(has('저주'))return choice(113,'장착한 저주를 주변 적에게 적용하는 오라로 바꿉니다.','장착한 저주 1개당 점유합니다. 저주 개수를 입력하세요.')
  break
 case 'Scavenged_Plating':
  if(/방어구.*파괴|Armour Break/i.test(c.text))return score(104,'적의 방어구를 완전히 파괴하면 내 방어구도 보강합니다.','부분 파괴만으로는 부족합니다.')
  break
 case 'Scrap_Collector':
  if(has('덫')||has('유탄'))return score(105,'덫이나 유탄이 터질 때 생기는 고철로 추가 사용 기회를 얻습니다.','고철 잔류물을 직접 회수해야 합니다.')
  break
 case 'Shard_Scavenger':
  if(weapon==='석궁')return choice(87,'적의 상태를 소모해 석궁 재장전과 유탄 운용을 돕습니다.','소모 가능한 상태를 만들고 다른 소모 스킬과의 경쟁을 확인하세요.')
  break
 case 'Lingering_Illusion':
  if(/권능 충전.*소모/.test(c.text))return score(108,'권능 충전을 소모하는 스킬을 위해 환상으로 충전을 마련합니다.','구르기로 만든 복제물이 적에게 파괴된 뒤 잔류물을 주워야 합니다.')
  break
 case 'Projected_Mirage':
  if(hit&&atk&&has('투사체'))return choice(consumes?13:59,'회피 구르기 뒤 신기루가 장착한 투사체 공격을 사용합니다.','보조 대상 스킬은 충전을 소모할 수 없습니다.')
  break
 case 'Seething_Metal':
  if(/매장된 칼날/.test(c.text))return score(106,'주변에 매장된 칼날을 떠 있는 검으로 바꿉니다.','준비 태세에서 스킬을 사용하는 조건을 확인하세요.')
  break
 case 'Eternal_Rage':
  if(/격노/.test(c.text))return score(99,'격노가 필요한 스킬을 위해 지속적으로 격노를 회복합니다.')
  break
 case 'Charge_Regulation':
  if(/충전/.test(c.text))return choice(18,'활성 충전에 따른 버프 후보입니다.','주기적으로 충전을 소모하므로 주력 스킬과 충전 확보가 충돌할 수 있습니다.')
  break
 }
 return choice(match?15:0,g.desc,skill.unreviewed?'주력 젬의 변경된 조건을 직접 대조하세요.':match?'같은 계열의 선택지입니다. 별도의 발동 조건을 확인하세요.':'직접 조합할 때 장비와 발동 조건을 먼저 확인하세요.')
}

export function planGems(data,skill,options={}){
 const level=clamp(options.level,1,100,90),gemLevel=clamp(options.gemLevel,1,20,skill.tier)
 const spirit=amount(options.spirit),reserved=amount(options.reserved),extra=amount(options.extraReservation)
 const slots=clamp(options.slots,0,5,3),maxTier=clamp(options.supportTier,1,5,5)
 const curses=clamp(options.curseCount,1,10,1),minions=clamp(options.minionCount,1,99,1)
 const warnings=[]
 const c=context(skill,options)
 const all=new Map(data.supports.map(s=>[s.id,s]))
 const baseCost=wholeCost(skill,gemLevel)*(c.minion?minions:1)
 const unknown=skill.id==='Tame_Beast'||skill.id==='Bind_Spectre'
 if(unknown)warnings.push('포획한 대상의 실제 점유량을 기존 점유량에 더하세요. 대상마다 달라 주력 점유량은 자동 합산하지 않습니다.')
 if(gemLevel<skill.tier||level<gemLevelAt[gemLevel])warnings.push('주력 젬의 새기기 등급과 캐릭터 요구 레벨을 확인하세요.')
 const supports=chooseSupports(supportRows(skill,c,all,gemLevel,maxTier),skill.unreviewed&&!Array.isArray(options.supportIds)?[]:options.supportIds,
  slots,spirit-reserved-extra-baseCost,warnings,skill.name,level,options.analysis?.finder?.supports)
 if(!supports.length)warnings.push('공개 추천 보조 목록이 비어 있습니다. 게임의 장착 가능 목록을 확인하세요.')
 if(skill.unreviewed)warnings.push('주력 스킬이 변경되어 자동 추천을 보류했습니다. 새 설명을 먼저 확인하세요.')
 if(!Array.isArray(options.supportIds)&&supports.some(s=>s.minItemLevel>level))warnings.push('자동 조합은 보조 젬의 아이템 레벨을 입수 시기 참고값으로만 사용합니다. 보유한 젬은 직접 선택하세요.')
 const main=new Set(supports.filter(s=>s.selected).map(s=>s.family))
 let supportCost=selectedCost(supports),spiritCost=0
 const highest=gemLevelAt.reduce((best,n,i)=>n<=level?i:best,1)
 const spirits=(data.spirits||[]).map(g=>{
  const minLevel=gemLevelAt[g.tier]
  const usable=!!minLevel&&level>=minLevel
  const lv=Math.max(g.tier,highest),unit=wholeCost(g,lv)
  const rank=spiritRank(g,c,main,skill)
  const row={...g,...rank,minLevel,level:lv,cost:unit*(g.perCurse?curses:1),supportCost:0,
   eligible:usable&&unit>0&&!g.unreviewed,selected:false,supports:[],source:g}
  if(!usable)row.caution=minLevel?`캐릭터 ${minLevel}레벨부터 검토하세요.`:'요구 레벨 확인 필요'
  else if(!unit)row.caution='기본 점유량을 확인할 수 없습니다.'
  return row
 }).sort(byScore)
 const manual=Array.isArray(options.spiritIds),ids=setOf(options.spiritIds)
 const kinds=new Set()
 for(const row of spirits){
  if(manual&&!ids.has(row.id))continue
  if(!row.eligible){if(manual)warnings.push(row.name+'의 레벨 또는 변경된 조건을 확인하세요.');continue}
  const kind=row.id.endsWith('_Banner')?'banner':row.id
  if(!manual&&(!row.auto||skill.unreviewed||row.score<40||kinds.has(kind)))continue
  const linked=options.spiritSupports?.[row.id]
  row.supports=chooseSupports(supportRows(row.source,c,all,row.level,maxTier,true),Array.isArray(linked)?linked:[],5,Infinity,warnings,row.name,level)
  row.supportCost=selectedCost(row.supports)
  if(!manual&&reserved+extra+baseCost+supportCost+spiritCost+row.cost+row.supportCost>spirit){
   row.supportCost=0;row.supports=[]
   continue
  }
  if(kinds.has(kind))warnings.push('여러 깃발을 선택했습니다. 동시 사용 조건과 영광 소모를 확인하세요.')
  kinds.add(kind)
  row.selected=true
  spiritCost+=row.cost
  supportCost+=row.supportCost
  if(row.id==='Combat_Frenzy'&&!main.has('Pin')&&!main.has('Electrocute'))warnings.push('전투 격분을 쓰려면 동결·전기 처형·고정 중 하나를 실제로 유발해야 합니다. 감전만으로는 격분 충전을 얻지 못합니다.')
  if(row.id==='Combat_Frenzy'&&main.has('Elemental_Focus'))warnings.push('원소 상태 이상을 막는 보조를 선택했습니다. 다른 스킬이나 고정으로 충전을 얻을 수 있는지 확인하세요.')
 }
 if(!spirits.length)warnings.push('정신력 젬 공개 자료를 찾지 못했습니다.')
 if(spirits.some(x=>x.selected&&x.id==='Blink')&&spirits.some(x=>x.selected&&['Cast_on_Dodge','Projected_Mirage','Lingering_Illusion'].includes(x.id)))warnings.push('점멸이 구르기를 대체합니다. 회피 구르기로 발동하는 다른 젬의 조건을 확인하세요.')
 const used=reserved+extra+baseCost+supportCost+spiritCost
 const remaining=spirit-used
 if(remaining<0)warnings.push(`정신력이 ${-remaining} 부족합니다. 선택한 젬과 추가 점유량을 조정하세요.`)
 return {supports,spirits:spirits.sort(byScore),baseCost,spiritCost,supportCost,used,remaining,warnings:[...new Set(warnings)]}
}
