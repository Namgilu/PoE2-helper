// Offline build audit. Only an explicit, scope-matched "more damage" line
// in the current catalog can create a user-selectable damage assumption.
import {profileFor} from './skill-rules.js'

const selected=rows=>(rows||[]).filter(row=>row.selected)
const family=id=>id==='Pure_Brutality'?'Brutality':id.replace(/_(?:I|II|III|IV|V|VI)$/,'')
const catalogs=new WeakMap()
function lookup(data){
 if(!catalogs.has(data)){
  const index=rows=>new Map((rows||[]).map(x=>[x.id,x]))
  catalogs.set(data,{skills:index(data.skills),supports:index(data.supports),spirits:index(data.spirits)})
 }
 return catalogs.get(data)
}

// Preserve subskill headings. A level-20 example never describes another
// level. Some older catalogs have only these examples and the static lines.
function factsAt(gem,level){
 const facts=new Map()
 function add(line,variable=false){
  const example=line.match(/젬 (\d+)레벨 예시/)
  if(example&&Number(example[1])!==level)return
  const text=line.split(' · ').at(-1)
  const label=variable||example?`젬 ${level}레벨`:'레벨 공통'
  if(!facts.has(text))facts.set(text,{text,source:`RePoE · ${gem.name} · ${label} · ${line}`})
 }
 for(const line of gem.facts||[])add(line)
 for(const line of gem.staticLines||[])add(line)
 for(const line of gem.modLines?.[level-1]||[])add(line,true)
 return [...facts.values()]
}

// The catalog may contain multiple hit, secondary, damage-over-time and
// ailment components. Scope the selectable cases by both skill and full stat.
// Never treat "as though dealing", projectile counts or ailment damage rate
// as a multiplier to the base hit.
const componentScopes={
 Toxic_Domain:'농포 기폭',Toxic_Growth:'농포 기폭',Falling_Thunder:'번개 투사체',
 Rolling_Slam:'두 번째 내려찍기',Vine_Arrow:'화살로 만든 식물',Ice_Shards:'무장한 파편',
 Stormblast_Bolts:'볼트의 기폭',Glacial_Cascade:'마지막 가시',Spell_Totem:'장착한 주문',
 Contagion:'확산한 디버프의 지속 피해'
}
const moreRules={
 Spiral_Volley:[
  ['frenzy-per',/^(\d+)% more Damage per Frenzy Charge Consumed$/i,'격분 충전 하나당','실제로 소모한 격분 충전 개수를 사용합니다.',true],
  ['frenzy-used',/^(\d+)% more Damage if a Frenzy Charge was Consumed$/i,'격분 충전 소모 시','하나 이상 소모한 공격에 한 번만 적용합니다.']
 ],
 Falling_Thunder:[
  ['power-per',/^(\d+)% more Damage per Power Charge Consumed$/i,'번개 투사체 · 권능 충전 하나당','권능 충전으로 발사하는 투사체에만 적용합니다. 최초 지면 강타에는 적용하지 마세요.',true],
  ['power-used',/^(\d+)% more Damage if a Power Charge was Consumed$/i,'번개 투사체 · 권능 충전 소모 시','권능 충전을 하나 이상 소모한 투사체에만 한 번 적용합니다.']
 ],
 Spell_Totem:[
  ['power-per',/^Socketed Skills deal (\d+)% more damage per Power Charge Consumed$/i,'장착 주문 · 권능 충전 하나당','인내와 권능 합계 3개 중 권능 충전 개수만 입력하세요. 장착한 주문의 피해에 적용합니다.',true,3]
 ],
 Toxic_Domain:[
  ['pustule-max',/^Poison damage taken grants up to (\d+)% more damage$/i,'농포 폭발 · 중독 최대 효과','농포가 붙은 적에게 실제로 누적된 중독 피해가 상한에 도달했다고 가정합니다. 부착한 공격이나 중독 자체에는 적용하지 않습니다.']
 ],
 Toxic_Growth:[
  ['pustule-max',/^Poison damage taken grants up to (\d+)% more damage$/i,'농포 기폭 · 중독 최대 효과','농포에 가한 중독 피해가 상한에 도달한 기폭만 봅니다. 최초 충돌은 제외하세요.']
 ],
 Arc:[['lightning-infusion',/^(\d+)% more damage when Lightning Infused$/i,'번개 주입 소모','번개 주입을 소모한 시전에만 적용합니다. 연쇄 횟수는 별도입니다.']],
 Firestorm:[['fire-infusion',/^Fire Infusion grants (\d+)% more Damage$/i,'화염 주입 소모','화염 주입으로 강화한 화염 폭풍에만 적용합니다.']],
 Hexblast:[['curse-expired',/^Deals (\d+)% more damage if at least 50% of removed Curse duration had expired$/i,'저주 지속시간 절반 경과','제거한 저주가 지속시간의 절반 이상 지난 경우에만 적용합니다.']],
 Shield_Wall:[['self-break',/^(\d+)% more Damage if destroyed by your Skills$/i,'직접 벽 파괴','플레이어의 스킬로 벽을 부순 폭발에만 적용합니다.']],
 Shield_Charge:[['distance-max',/^Deals up to an additional \+(\d+)% more Damage, based on the distance travelled$/i,'이동 거리 최대 효과','이동 거리 보너스가 상한에 도달한 경우입니다.']],
 Rake:[['distance-max',/^Deals up to (\d+)% more Damage, based on the distance travelled$/i,'이동 거리 최대 효과','이동 거리 보너스가 상한에 도달한 경우입니다.']],
 Rolling_Slam:[['second-stunned',/^(\d+)% more Damage against Heavy Stunned Enemies$/i,'두 번째 강타 · 강력 기절','강력 기절한 적에게 들어가는 두 번째 강타에만 적용합니다. 기절 준비만으로 부족합니다.']],
 Stormblast_Bolts:[['detonator',/^(\d+)% more damage when detonated by a Detonator$/i,'기폭 장치로 기폭','기폭 장치로 볼트를 폭발시킨 경우입니다. 연쇄 번개 광선으로 터뜨린 경우에는 제외합니다.']],
 Siege_Cascade:[['immobilised',/^(\d+)% more damage against Immobilised enemies$/i,'이동 불가 상태','명중할 때 이동 불가 상태인 적만 가정합니다.']],
 Ice_Shards:[['shards-max',/^Shards deal up to (\d+)% more damage 2 seconds after arming$/i,'무장 후 2초 · 최대 효과','파편이 무장되고 2초가 지난 폭발에만 적용합니다.']],
 Eye_of_Winter:[['first-hit',/^Each use of this Skill deals (\d+)% more damage with its first Hit against each enemy$/i,'적별 첫 명중','한 번 사용했을 때 각 대상에게 들어가는 첫 명중에만 적용합니다.']],
 Vine_Arrow:[['overgrown',/^(\d+)% more damage when Overgrown$/i,'과성장한 식물','과성장한 식물에만 적용하고 최초 화살 명중은 제외합니다.']],
 Thrashing_Vines:[['overgrown',/^Overgrown vines deal (\d+)% more damage$/i,'과성장한 덩굴','과성장한 덩굴에만 적용합니다.']],
 Contagion:[['spread-max',/^Debuff deals \d+% more Damage for each time it has spread, up to (\d+)%$/i,'확산 후 최대 효과','반복 확산으로 최대치에 도달한 디버프만 봅니다. 첫 대상은 제외합니다.']],
 Glacial_Cascade:[['freeze-consumed',/^Consumes Freeze on enemies to deal (\d+)% more Damage$/i,'마지막 가시 · 동결 소모','적의 동결을 소모한 마지막 가시에만 적용합니다.']]
}

function damageConditions(skill,lines,boss,check){
 const conditions=[]
 if(skill.unreviewed)return conditions
 const rules=Object.hasOwn(moreRules,skill.id)?moreRules[skill.id]:[]
 const remaining=[]
 for(const {text,source} of lines){
  const match=rules.find(([,re])=>re.test(text))
  if(!match){
   if(/more (?:\w+ ){0,3}damage/i.test(text))remaining.push(text)
   continue
  }
  const [id,re,name,description,perCharge=false,max]=match
  const more=Number(text.match(re)[1])
  if(boss&&id==='spread-max'){
   check('확산 조건','warning','단독 보스전에는 처치 후 다른 적으로 확산하는 최대 효과를 제외합니다.',source)
   continue
  }
  if(lines.some(l=>re.test(l.text)&&Number(l.text.match(re)[1])!==more)){
   if(!remaining.includes(text))remaining.push(text)
   continue
  }
  if(conditions.some(c=>c.id===id))continue
  const component=componentScopes[skill.id]
  const detail=component&&skill.damage?.component!=='농포 폭발'?`${description} ‘${component}’의 기본 수치를 별도로 확인한 뒤 선택하세요.`:description
  conditions.push({id,name,detail,more,perCharge,...(max?{max}:{}),...(component?{component}:{}),source})
 }
 if(remaining.length){
  const ailment=remaining.every(t=>/as though dealing/i.test(t))
  check('증폭 적용 범위','unknown',ailment?'상태 이상 판정용 수치여서 실제 명중 피해에는 더하지 않습니다.':'단계 수, 별도 타격 또는 대상 상태가 필요한 수치는 일괄 배율로 넣지 않았습니다.',remaining.join(' · '))
 }
 if(conditions[0]?.component&&skill.damage?.component!=='농포 폭발'){
  const part=conditions[0].component
  check('증폭 대상 · '+part,'unknown',`${part}에만 적용됩니다. 기본 타격과 수치가 다를 수 있으므로 해당 효과의 기준 피해를 직접 확인하고 설정하세요.`,conditions[0].source)
 }
 return conditions
}

function validateLinks(ctx,host,rows,level){
 const {index,check,boss}=ctx
 const valid=new Set()
 const tags=new Set(host.tags)
 const source=factsAt(host,level).map(x=>x.text).join('\n')
 const blocked=(expr)=>expr.test(source)
 const labels=[]
 for(const row of selected(rows)){
  const gem=index.supports.get(row.id)
  const label=`${host.name} · ${gem?.name||row.name||row.id}`
  const key=family(row.id)
  if(!gem||!host.supports?.includes(row.id)||gem.unreviewed||host.unreviewed||row.eligible===false){
   check(label,'warning','현재 자료의 추천 연결 목록과 사용 조건을 확인하지 못했습니다. 이 연결은 발동 근거에서 제외합니다.',host.name)
   continue
  }
  if(valid.has(key)){
   check(label,'warning','같은 계열의 보조가 이미 있습니다. 하나만 선택하세요.',gem.desc)
   continue
  }
  const lines=factsAt(gem,level).map(x=>x.text).join(' · ')
  let conflict=''
  if(key==='Rapid_Attacks'&&!tags.has('공격'))conflict='공격 태그를 찾지 못했습니다.'
  if(key==='Rapid_Attacks'&&blocked(/Attack Speed cannot be modified/i))conflict='공격 속도를 바꿀 수 없는 효과가 있습니다.'
  if(key==='Multishot'&&blocked(/Number of Projectiles cannot be modified/i))conflict='투사체 수를 바꿀 수 없는 효과가 있습니다. 어떤 타격에 적용되는지 확인하세요.'
  if(key==='Rapid_Casting'&&!tags.has('주문'))conflict='주문 태그를 찾지 못했습니다.'
  if(['Bidding','Feeding_Frenzy','Minion_Mastery'].includes(key)&&!tags.has('소환수'))conflict='소환수 전용 효과입니다.'
  if(key==='Chain'&&blocked(/Cannot Chain/i)&&!blocked(/Chains? (?:to )?\d/i))conflict='연쇄할 수 없는 효과입니다. 다른 효과에도 적용되는지 확인하세요.'
  if(key==='Pierce'&&blocked(/Cannot Pierce/i))conflict='관통할 수 없는 효과가 포함되어 있습니다.'
  if(key==='Freeze'&&blocked(/Cannot cause Freeze Buildup|Cannot inflict Freeze/i))conflict='동결 축적 또는 동결 유발을 막는 제한이 있습니다.'
  if(['Ignition','Searing_Flame'].includes(key)&&blocked(/Cannot Ignite|Cannot inflict .*Ignite/i))conflict='점화를 유발할 수 없는 효과가 있습니다.'
  if(key==='Shock_Conduction'&&blocked(/Cannot Shock|Cannot inflict .*Shock/i))conflict='감전을 유발할 수 없는 효과가 있습니다.'
  if(key==='Perpetual_Charge'&&!ctx.profile.consumes.length)conflict='소모할 충전 종류를 확인하지 못했습니다. 추가 충전 생성 효과가 아닙니다.'
  if(key==='Charge_Profusion'&&!/충전[^.]{0,18}(?:부여|얻|획득)|(?:gain|grant) .{0,15}Charge/i.test(host.desc+' '+source))conflict='추가 획득 효과를 쓰려면 이 젬이 먼저 충전을 생성해야 합니다.'
  if(conflict){
   check(label,'warning',conflict,[gem.desc,source.split('\n').find(t=>/cannot/i.test(t))].filter(Boolean).join(' · '))
   continue
  }
  valid.add(key)
  labels.push(gem.name)
  if(key==='Perpetual_Charge')check(label,'unknown','소모 효과를 유지하면서 확률적으로 충전을 남깁니다. 처음 충전을 얻는 수단은 따로 필요합니다.',lines||gem.desc)
  else if(boss&&['Chain','Fork','Multishot','Ricochet','Gambleshot'].includes(key))check(label,'warning','보스 한 명에게 연쇄나 추가 투사체가 모두 명중한다고 가정하지 않습니다. 감폭 여부도 확인하세요.',lines||gem.desc)
  else if(boss&&/처치|on kill|on killing/i.test(gem.desc+' '+lines))check(label,'warning','처치해야 얻는 효과는 단독 보스전에서 유지하기 어렵습니다.',gem.desc)
  else if(key==='Heft')check(label,'unknown','최대 물리 명중 피해에만 적용합니다. 최소 피해와 모든 피해에 같은 배율을 적용하지 마세요.',lines||gem.desc)
  else if(key==='Pin')check(label,'unknown','물리 피해가 있어야 고정을 축적하며 기절 축적이 차단됩니다.',lines||gem.desc)
  else if(key==='Electrocute')check(label,'unknown','번개 피해로 전기 처형을 축적합니다. 실제로 전기 처형되어야 발동 조건을 채웁니다.',lines||gem.desc)
 }
 if(labels.length)check(`${host.name} · 보조 연결`,'ok',`${labels.join(', ')}. 현재 공개 추천 연결 목록에 있습니다. 실제 장비와 발동 여부는 별도입니다.`,'RePoE · recommended_supports · '+host.en)
 if(valid.has('Elemental_Focus')){
  const conflict=['Shock_Conduction','Freeze','Ignition','Electrocute','Deep_Freeze','Glaciation'].some(k=>valid.has(k))
  check(`${host.name} · 원소 상태 이상 제한`,'warning',conflict?'원소 상태 이상 유발을 막는 보조와 해당 상태를 요구하는 보조가 함께 선택됐습니다.':'이 연결로는 원소 상태 이상을 유발할 수 없습니다. 다른 스킬로 준비하세요.','Elemental Focus · Supported Skills cannot inflict Elemental Ailments')
 }
 if(valid.has('Brutality')&&['Fire_Attunement','Lightning_Attunement','Cold_Attunement','Elemental_Armament'].some(k=>valid.has(k)))
  check('원소 추가 피해','warning','원소 피해가 줄어드는 보조가 함께 있습니다. 물리와 원소 피해 비중을 분리해 확인하세요.',labels.join(' · '))
 if(valid.has('Pin')&&['Overpower','Devastate','Stun'].some(k=>valid.has(k)))
  check('기절 축적 차단','warning','고정 보조가 기절 축적을 차단합니다. 다른 공격으로 기절을 준비하세요.',labels.join(' · '))
 return valid
}

function spiritAudit(ctx,rows,links){
 const {index,check,boss,profile,weapon}=ctx
 const {keys,skill,consumes}=profile
 const spirits=new Set()
 const blocked=links.has('Elemental_Focus')
 const selectedSpirits=selected(rows)
 const blink=selectedSpirits.some(x=>x.id==='Blink')
 for(const row of selectedSpirits){
  const g=index.spirits.get(row.id)
  if(!g||g.unreviewed||row.eligible===false){
   check(row.name||row.id,'warning','현재 자료에서 정신력 젬 조건을 확인하지 못했습니다. 충전 수급과 연계에서 제외합니다.',row.id)
   continue
  }
  const level=row.level||ctx.level
  const lines=factsAt(g,level)
  const evidence=[g.desc,lines.find(l=>/Frenzy Charge|cannot consume Charges|Consumes one of each Charge/.test(l.text))?.source].filter(Boolean).join(' · ')
  let detail=g.desc,status='unknown'
  const warn=text=>{status='warning';detail=text}
  const hit=keys.has('공격')||keys.has('주문')
  const attack=keys.has('공격')&&!keys.has('소환수')
  const needsKill=/적을 처치|처치하면|살해|산산이 조각|적을 죽이면|on killing|on kill/i.test(g.desc+' '+lines.map(l=>l.text).join(' '))
  if(g.id==='Combat_Frenzy'){
   const pin=links.has('Pin')||/적을 고정하|고정시/.test(skill.desc)
   const freeze=!blocked&&keys.has('냉기')&&!/Cannot cause Freeze Buildup|Cannot inflict Freeze/i.test(profile.facts)
   const electrocute=!blocked&&(links.has('Electrocute')||/전기 처형을 축적/.test(skill.desc))&&keys.has('번개')
   if(pin||freeze||electrocute)detail='동결·고정·전기 처형 중 하나를 실제로 유발해야 합니다. 감전만으로는 발동하지 않으며 재발동 간격이 있습니다.'
   else warn('주력 연결에서 동결·전기 처형·고정을 유발할 수단을 확인하지 못했습니다. 감전만으로는 격분 충전을 얻을 수 없습니다.')
   const cooldown=lines.map(l=>l.text.match(/Gain a Frenzy Charge .* no more than once every ([\d.]+) seconds/i)).find(Boolean)
   if(cooldown)detail+=` 이 젬 레벨에서는 ${cooldown[1]}초에 최대 한 번입니다.`
  }else if(g.id==='Projected_Mirage'&&consumes.length)warn('신기루가 사용하는 스킬은 충전을 소모하지 못합니다. 직접 사용과 분리하세요.')
  else if(g.id==='Projected_Mirage'&&(!attack||!keys.has('투사체')))warn('신기루에는 투사체 공격이 필요합니다. 별도로 장착한 스킬을 확인하세요.')
  else if(g.id==='Rhoa_Mount'&&!['활','창'].includes(weapon))warn('선택한 무기로는 활 또는 창 장착 조건을 확인할 수 없습니다.')
  else if(g.id==='Charge_Regulation'&&consumes.length)warn('충전을 주기적으로 소모하여 주력 스킬과 충전 수급이 겹칩니다.')
  else if(g.id==='Archmage'&&(!keys.has('주문')||keys.has('집중 유지')))warn('비집중 유지 주문에 적용하는 효과입니다. 주력 스킬의 주문과 집중 유지 태그를 확인하세요.')
  else if(g.id==='Blasphemy'&&!keys.has('저주'))warn('이 조합에 장착할 저주를 별도로 준비해야 합니다.')
  else if(g.id==='Lingering_Illusion')detail='회피 구르기로 만든 환상이 적에게 파괴된 뒤 잔류물을 주워야 권능 충전을 얻습니다.'
  else if(g.id==='Siphon_Elements'||g.id==='Cast_on_Elemental_Ailment'||g.id==='Elemental_Invocation'){
   if(blocked)warn('원소 상태 이상이 막힌 연결입니다. 다른 스킬로 동결·감전·점화를 준비하세요.')
  }else if(g.id==='Plague_Bearer'&&!keys.has('중독'))warn('플레이어가 직접 중독을 유발하는 수단을 추가로 확인하세요.')
  else if(g.id==='Herald_of_Thunder'&&(!attack||blocked))warn('감전된 적을 비전령 공격 명중으로 처치할 수단이 필요합니다.')
  else if(g.id==='Cast_on_Critical'&&!hit)warn('치명타를 유발하는 명중과 발동할 주문을 별도로 확인하세요.')
  else if(g.id==='Scrap_Collector'&&!keys.has('덫')&&!keys.has('유탄'))warn('고철을 얻으려면 덫이나 유탄을 별도로 준비하세요.')
  if(blink&&['Lingering_Illusion','Projected_Mirage','Cast_on_Dodge'].includes(g.id))warn('점멸이 회피 구르기를 대체해 구르기 발동 조건과 충돌합니다.')
  if(boss&&needsKill)warn('단독 보스전에서는 처치가 필요한 효과가 끊길 수 있습니다. 처치가 없는 동안의 수단도 준비하세요.')
  check(`${g.name} · 정신력 젬 ${level}레벨`,status,detail,evidence)
  if(status!=='warning')spirits.add(g.id)
  validateLinks(ctx,g,row.supports,level)
 }
 return spirits
}

function auditCharges(ctx,spirits,related){
 const {profile,check,lines}=ctx
 const {skill,consumes,generates}=profile
 const source=skill.desc.split(/(?<=\.)\s+/).find(t=>t.includes('충전'))||lines.find(l=>/Charge/.test(l.text))?.source
 if(generates.length)check('충전 획득 조건','unknown',`${generates.join(' · ')}을 얻는 조건을 확인하세요. ${source||skill.desc}`,source||skill.desc)
 if(!consumes.length)return
 const sources=new Set()
 if(spirits.has('Combat_Frenzy')&&consumes.includes('격분 충전'))sources.add(ctx.index.spirits.get('Combat_Frenzy').name)
 if(spirits.has('Lingering_Illusion')&&consumes.includes('권능 충전'))sources.add(ctx.index.spirits.get('Lingering_Illusion').name)
 const candidates=related.filter(({gem})=>profileFor(gem,ctx.weapon).generates.some(k=>consumes.includes(k)))
 const names=candidates.map(r=>r.gem.name)
 const suggestions=names.length?` 추가 수급 후보는 ${names.join(', ')}입니다. 추천 목록만으로는 장착을 확인할 수 없습니다.`:''
 const title=consumes.join(' 또는 ')+' 수급'
 check(title,sources.size?'unknown':'warning',sources.size?
  `${[...sources].join(', ')}의 발동 조건을 충족해야 합니다. 소모 전에 보유한 충전을 확인하세요.${suggestions}`:
  `선택한 연결에서 첫 충전 획득 수단이 확인되지 않았습니다. 최대치·추가 획득·소모 방지는 첫 충전을 만들지 않습니다.${suggestions}`,source||skill.desc)
 if(skill.id==='Spell_Totem')check('토템 설치 조건','unknown','인내와 권능을 합쳐 3개 필요합니다. 권능은 장착 주문의 피해, 인내는 토템 생명력과 지속시간에 영향을 줍니다.',skill.desc)
 for(const {text,source} of lines){
  const minimum=text.match(/^Requires (\d+) (?:Frenzy|Power|Endurance) Charges? to use/i)
  if(minimum)check('최소 충전','unknown',`사용 전에 충전 ${minimum[1]}개 이상이 필요합니다.`,source)
  if(/cannot gain .* Charges while using this Skill/i.test(text))check('사용 중 충전 획득 제한','warning','이 스킬을 사용하는 동안에는 해당 충전을 새로 얻을 수 없습니다. 미리 준비하세요.',source)
 }
}

function auditMechanics(ctx,analysis,links,spirits){
 const {check,boss,profile,index,weapon,lines}=ctx
 const {skill,keys}=profile
 const {desc,id}=skill
 const related=[]
 for(const row of analysis?.related||[]){
  const gem=index.skills.get(row.id)
  if(!gem||gem.unreviewed||row.evidence&&row.evidence!==gem.desc){
   check('연계 젬 변경','unknown','연계 젬 설명이 변경되었거나 현재 자료에 없습니다. 기존 조건을 다시 확인하세요.',row.id)
   continue
  }
  related.push({gem,row})
 }
 auditCharges(ctx,spirits,related)
 if(id==='Spiral_Volley'&&/한 번씩만 명중/.test(desc)){
  const chain=lines.find(l=>/^Chains \d+ times per Frenzy Charge Consumed/.test(l.text))
  const n=chain?.text.match(/\d+/)?.[0]
  check('대상당 명중 한도',boss?'warning':'ok','한 대상에는 한 번만 명중합니다. '+(boss?'화살 개수와 연쇄 수를 보스 피해에 곱하지 않습니다.':`${n?'소모한 격분 충전 하나당 '+n+'회 연쇄합니다. ':''}연쇄는 주변의 다른 적에게만 이어집니다.`),[desc,chain?.source].filter(Boolean).join(' · '))
 }
 if(id==='Toxic_Domain'&&/농포/.test(desc)){
  const limit=lines.find(l=>l.text==='Each enemy can have up to 1 Pustule attached')
  check('농포 부착 · 투사체 공격','unknown','꽃 안에서 투사체 공격을 명중시켜야 농포가 붙습니다. '+(limit?'적 한 마리당 동시에 한 개만 붙습니다. ':'')+'부착한 투사체의 피해 증가를 농포 폭발에 다시 더하지 마세요.',[desc,limit?.source].filter(Boolean).join(' · '))
  const poison=lines.find(l=>l.text.startsWith('Poison damage taken grants up to'))
  if(poison)check('농포 폭발 · 중독 누적','unknown','농포가 붙은 동안 적이 실제로 받은 중독 피해로 기폭을 강화합니다. 중독 적용만으로 최대치에 도달하지 않습니다.',poison.source)
  const ratio=skill.damage?.weapon?.[ctx.level-1]
  if(ratio&&skill.damage?.component==='농포 폭발')check('농포 폭발 · 기준 피해','ok',`젬 ${ctx.level}레벨 농포 폭발은 무기 피해 배율 ${ratio}%를 사용합니다. 영역 생성 타격과 분리한 값입니다.`,`RePoE · Toxic Pustule · 젬 ${ctx.level}레벨 · ${ratio}%`)
  const cost=lines.find(l=>/^Skill costs are increased by \d+%/.test(l.text))
  if(cost)check('영역 안 스킬 비용','unknown',`영역 안에서 스킬 비용이 ${cost.text.match(/\d+%/)[0]} 증가합니다. 공격을 유지할 자원도 확인하세요.`,cost.source)
 }
 if(keys.has('소환수'))check('효과의 주체','ok','소환수 명시 효과와 플레이어의 공격·시전 효과를 분리하세요. 소환 명령이나 사망 조건도 별도로 확인합니다.',skill.tags.join(' · '))
 else if(keys.has('토템')||keys.has('덫'))check('효과의 주체','unknown','토템과 덫이 일으킨 명중에는 플레이어가 직접 명중해야 하는 효과가 적용되는지 따로 확인하세요.',skill.tags.join(' · '))
 if(keys.has('지속 피해'))check('지속 피해와 명중','unknown','지속 피해와 최초 명중을 분리하세요. 명중 전용 증폭을 지속 피해에 더하지 않습니다.',desc)
 if(keys.has('감전')&&keys.has('전기 처형'))check('번개 상태 이상','unknown','감전과 전기 처형은 서로 다른 상태입니다. 소모하거나 유지할 상태를 구분하세요.',desc)
 if(/기폭 (?:장치|스킬)/.test(desc)&&!keys.has('기폭 장치')){
  const detonators=related.filter(r=>r.gem.tags.includes('기폭 장치')).map(r=>r.gem.name)
  check('기폭 장치 태그','unknown',detonators.length?
   `${detonators.join(', ')}에 기폭 장치 태그가 있습니다. 기폭을 일으키는 타격을 대상에 맞혀야 합니다.`:
   '연계 후보에 기폭 장치 태그가 있는 스킬이 없습니다. 기폭 장치를 요구하는 효과의 발동 수단을 확인하세요.',desc)
 }
 if(/주입을 (?:모두 )?소모/.test(desc)){
  const element=desc.match(/(화염|번개|냉기) 주입을 소모/)?.[1]
  const providers=related.filter(r=>r.gem.tags.includes('잔류물')&&r.gem.desc.includes((element||'')+' 주입')).map(r=>r.gem.name)
  const need=(element||'원소')+' 주입'
  check(need+' 수급','unknown',providers.length?`${providers.join(', ')}에서 남긴 주입을 회수한 뒤 사용하세요. 추천 젬이 실제로 장착되어 있는지 확인하세요.`:`${need}을 획득해 두어야 소모 효과가 적용됩니다.`,desc)
 }
 if(/연계[가를]|최대 연계/.test(desc)){
  const required=lines.find(l=>/^Requires \d+ Combo to use/.test(l.text))
  if(required)check('연계 필요량','unknown',`다른 공격으로 연계 ${required.text.match(/\d+/)[0]}회를 먼저 쌓으세요.`,required.source)
 }
 if(/방어구가 완전히 파괴/.test(desc))check('방어구 파괴 단계','unknown','방어구를 완전히 파괴한 상태여야 합니다. 부분 파괴만으로는 부족합니다.',desc)
 if(/시신/.test(desc))check('시신 확보',boss?'warning':'unknown',boss?'다른 적이 없는 보스전에서 필요한 시신을 마련할 수 있는지 확인하세요.':'시신을 생성하거나 소모하는 순서를 확인하세요.',desc)
 if(links.has('Pin')&&/기절/.test(desc))check('기절 조건','warning','선택한 고정 보조는 기절 축적을 막습니다. 다른 공격으로 기절을 준비하세요.',desc)
 let limitFound=false
 for(const {text,source} of lines){
  let detail
  const hit=text.match(/^Can Hit each enemy only once every ([\d.]+) seconds$/)
  const trigger=text.match(/^Shockwave can be triggered once every ([\d.]+) seconds$/)
  if(hit)detail=`이 효과는 같은 적에게 ${hit[1]}초마다 최대 한 번 명중합니다.`
  else if(trigger)detail=`충격파는 ${trigger[1]}초마다 최대 한 번 발동합니다.`
  else if(/fired at the same time can Hit the same target no more than once per second/.test(text))detail='동시에 발사된 효과는 같은 대상에게 1초에 최대 한 번 명중합니다.'
  else if(text==='Number of Projectiles cannot be modified')detail='이 효과의 투사체 수는 변경되지 않습니다. 최초 발사와 후속 투사체를 구분하세요.'
  else if(text==='Only one secondary explosion from each Projectile explosion can Hit each target')detail='각 투사체 폭발에서 파생된 이차 폭발은 대상 하나에 한 번만 명중할 수 있습니다.'
  if(detail){
   check('명중과 발동 한도','ok',detail,source)
   limitFound=true
  }
 }
 if(!limitFound&&keys.has('투사체')&&id!=='Spiral_Volley')
  check('투사체와 명중 횟수','unknown','투사체 수를 실제 명중 횟수로 간주하지 않습니다. 같은 적에게 중복 명중할 수 있는지 확인하세요.',desc)
 if(boss&&/처치|죽은 적|사망하면|마무리 타격/.test(desc))check('처치 조건','warning','단독 보스전에서는 처치나 마무리 타격을 전제로 한 효과를 상시 유지하기 어렵습니다.',desc)
 const first=related[0]
 if(first){
  const {gem,row}=first
  const other=!gem.groups?.includes(weapon)
  check(`연계 후보 · ${gem.name}`,'unknown',row.reason+(other&&!row.reason.includes('장비')?' 다른 계열의 장비와 사용 조건도 확인하세요.':''),gem.desc)
 }
 const trigger=desc.split(/(?<=\.)\s+/).find(t=>/발동|유발|활성화|소모|명중하면|명중 시|경우|상태에서|을 때|종료되면|사용하면|동안/.test(t))
 if(trigger&&!profile.consumes.length&&!profile.generates.length&&id!=='Toxic_Domain'){
  check('스킬 발동과 추가 효과','unknown',trigger,trigger)
 }
 // Keep unsupported trigger mechanics visible, using the skill's actual
 // description rather than deriving a damage multiplier from generic tags.
 const blocked=lines.filter(l=>/^(?:Cannot |Does not Hit|You cannot )/i.test(l.text))
 if(blocked.length){
  const explanation=(analysis?.conditions||[]).filter(c=>blocked.some(b=>b.source.endsWith(c.evidence))).map(c=>c.text)
  check('효과별 제한','unknown',explanation.join(' ')||'일부 동작에 별도 제한이 있습니다. 다른 타격이나 폭발까지 같은 조건으로 가정하지 마세요.',blocked.map(l=>l.source).join(' · '))
 }
}


export function auditSynergy({data,skill,analysis,plan,scenario='map',gemLevel,weapon}={}){
 const checks=[],warnings=[],notes=[]
 const result={checks,conditions:[],warnings,notes}
 const check=(name,status,detail,evidence)=>{
  checks.push({name,status,detail,evidence})
  if(status==='warning'&&!warnings.includes(detail))warnings.push(detail)
 }
 const index=lookup(data||{})
 const current=index.skills.get(typeof skill==='string'?skill:skill?.id)
 if(!current){
  check('젬 확인','warning','현재 자료에 없는 젬입니다. 다시 선택하세요.',skill?.id||String(skill||'미선택'))
  return result
 }
 const level=Number(gemLevel??current.tier)
 const validLevel=Number.isInteger(level)&&level>=current.tier&&level<=20
 const boss=scenario==='boss'
 const familyName=weapon||current.groups[0]
 const correctWeapon=current.groups.includes(familyName)
 const source=`${data.meta?.patch||'내장 자료'} · RePoE ${data.meta?.build||''} · ${current.name}`
 notes.push(`${boss?'단독 보스':'지도 사냥'} 기준 · ${current.name} ${level}레벨 · ${familyName} 계열. 수치 출처는 ${source}입니다.`)
 if(!correctWeapon)check('장비 계열','warning','선택한 계열과 젬 분류가 일치하지 않습니다. 필요한 무기와 장비 세트를 확인하세요.',current.groups.join(' · '))
 if(!validLevel)check('젬 레벨','warning',`젬 레벨은 ${current.tier}~20 범위에서 확인하세요. 레벨별 수치와 증폭 선택을 보류했습니다.`,source)
 if(current.unreviewed||typeof skill==='object'&&(skill.desc!==current.desc||skill.unreviewed)){
  check('변경된 젬 정보','warning','젬 설명이 변경되었습니다. 기존 연결과 증폭 조건을 보류하니 최신 자료로 재검토하세요.',current.desc)
  return result
 }
 const costs=validLevel?Object.entries(current.costs||{}).map(([label,values])=>[label,values[level-1]]).filter(([,value])=>value>0).map(([label,value])=>label+' '+value):[]
 check('주력 젬 · '+current.name,'ok',current.tags.join(' · ')+(costs.length?' / 보조 적용 전 '+costs.join(', '):''),`${source} · ${validLevel?'젬 '+level+'레벨':'레벨 공통'} · ${current.desc}`)
 const profile=profileFor(current,familyName)
 const lines=factsAt(current,validLevel?level:0)
 const ctx={index,profile,lines,boss,level,weapon:familyName,check}
 if(!lines.length)check('세부 수치','unknown','선택한 레벨의 효과 수치가 없어 원문 설명과 태그만 대조했습니다.',current.desc)
 if(!plan)check('젬 조합','unknown','보조 젬과 정신력 젬 선택을 확인하지 못했습니다. 추천은 장착으로 계산하지 않습니다.',current.name)
 if(Number.isFinite(plan?.remaining)){
  const {remaining,used}=plan
  check('정신력 예산',remaining<0?'warning':'ok',remaining<0?`정신력이 ${-remaining} 부족합니다. 선택한 유지형 스킬을 모두 활성화할 수 없습니다.`:`입력한 예산에서 정신력 ${used} 사용, ${remaining} 남음. 실제 장비에 따른 차이를 확인하세요.`,'젬 조합 · 기본 점유 및 선택한 추가 점유 합계')
 }
 const links=validateLinks(ctx,current,plan?.supports,level)
 const spirits=spiritAudit(ctx,plan?.spirits,links)
 if(plan?.remaining<0)spirits.clear()
 auditMechanics(ctx,analysis,links,spirits)
 if(validLevel&&correctWeapon)result.conditions=damageConditions(current,lines,boss,check)
 if(result.conditions.length)notes.push('증폭 조건은 기본적으로 꺼져 있습니다. 같은 타격에 실제로 성립하는 조건만 선택하세요.')
 for(const text of plan?.warnings||[])if(!warnings.includes(text))warnings.push(text)
 const priority=c=>c.status==='warning'?0:/^(농포|대상당 명중|증폭 대상|연계 필요량|명중과 발동|토템 설치|효과별 제한|방어구 파괴|영역 안 스킬 비용)/.test(c.name)?1:c.status==='unknown'?2:3
 checks.sort((a,b)=>priority(a)-priority(b))
 return result
}

// Include only unambiguous, unconditional ailments of the damage component
// actually used by damageData. Never scan the full gem's facts for bonuses:
// e.g. the 100% poison chance on Toxic Growth belongs to a different hit.
const ailmentKey={poison:'poison',bleeding:'bleed',bleed:'bleed',ignite:'ignite'}
export function inherentEffects(skill,gemLevel){
 const out={blocked:[],ailments:{},applied:[],skipped:[]}
 const lv=Number(gemLevel)
 if(!skill||skill.unreviewed||!Number.isInteger(lv)||lv<1||lv>20||lv<skill.tier){
  out.skipped.push('현재 젬의 레벨 또는 패치 후 효과 확인 필요')
  return out
 }
 const d=skill.damage
 const component=d?.component
 const primary=d?.weapon?.[lv-1]>0||Object.values(d?.base||{}).some(rows=>rows[lv-1]?.[1]>0)
 if(!primary||skill.id==='Toxic_Domain'&&component!=='농포 폭발'){
  out.skipped.push('현재 레벨에서 상태 이상을 유발할 기준 타격 미확인')
  return out
 }
 const rows=new Set([...(skill.staticLines||[]),...(skill.modLines?.[lv-1]||[])])
 const label=`${component||'기본 타격'} · 젬 ${lv}레벨`
 const chance=(kind,n)=>{
  const effect=out.ailments[kind]??={}
  effect.chance=Math.max(effect.chance||0,Math.min(n,100))
 }
 for(const line of rows){
  const text=line.toLowerCase().trim()
  let m
  if((m=text.match(/^cannot (?:inflict )?(ignite|bleeding|poison|freeze, shock or ignite|elemental ailments)$/))){
   const key=ailmentKey[m[1]]||'ignite'
   if(!out.blocked.includes(key))out.blocked.push(key)
  }else if((m=text.match(/^(?:hits inflict|inflicts) (poison|bleeding|ignite)(?: on hit)?$/))){
   chance(ailmentKey[m[1]],100)
  }else if(text==='always ignites'){
   chance('ignite',100)
  }else if((m=text.match(/^(\d+(?:\.\d+)?)% chance to (?:inflict )?(poison|ignite|bleed|bleeding) on hit$/))){
   chance(ailmentKey[m[2]],Number(m[1]))
  }else if((m=text.match(/^(\d+(?:\.\d+)?)% (more|less) (?:(poison|bleeding|ignite) (duration|magnitude)|magnitude of (poison|bleeding|ignite) inflicted)$/))){
   const effect=out.ailments[ailmentKey[m[3]||m[5]]]??={}
   const field=(m[4]||'magnitude')+'More'
   effect[field]??=[]
   effect[field].push(Number(m[1])*(m[2]==='less'?-1:1))
  }else{
   if(/(?:inflict|chance|duration|magnitude|compound|rapidly).*(?:poison|bleeding|ignite)|(?:poison|bleeding|ignite).*(?:chance|duration|magnitude|compound|rapidly)/.test(text))
    out.skipped.push(`조건 또는 상태 이상 계산 범위 확인 · ${line}`)
   continue
  }
  out.applied.push(`${label} · ${line}`)
 }
 for(const key of out.blocked)delete out.ailments[key]
 return out
}
