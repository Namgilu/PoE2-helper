// Match explicit effects from the current gem text. A name, an increased
// duration or a reference to a target's state alone does not grant it.
// First match wins, so conditional variants precede generic hit effects.
const effects=[
 ['electrocute','benefit',/Chains .* on first hitting a Shocked or Electrocuted enemy/i,'감전되거나 전기 처형된 적을 처음 명중시키면 추가로 연쇄합니다.'],
 ['electrocute','conditional',/Electrified blades .* Contributes to Electrocution Buildup/i,'전기를 띤 칼날의 번개 피해가 전기 처형을 축적합니다.'],
 ['electrocute','conditional',/Marked enemy becomes Electrocuted when Hit while Primed/i,'전기 처형 준비 상태인 적에게 징표를 찍고 명중시키세요.'],
 ['electrocute','conditional',/all incoming Lightning damage to build up Electrocution/i,'명중 시 피뢰침이 꽂힌 적에게 번개 피해를 주어 전기 처형을 축적합니다.'],
 ['electrocute','direct',/Lightning damage from (?:Hits with )?this skill Contributes to Electrocution Buildup/i,'이 스킬의 번개 피해로 전기 처형을 축적합니다.'],
 ['pin','direct',/^Hits are Pinning$|^Pins Enemies as though/im,'이 스킬의 명중으로 적을 고정할 수 있습니다.'],
 ['chill','benefit',/Hit a Chilled or Frozen target create chunks of ice/i,'냉각되거나 동결된 적을 명중시키면 얼음 덩어리가 생성됩니다.'],
 ['chill','conditional',/Empowered Slams to create Chilled Ground/i,'적을 동결시키거나 동결된 적을 명중시킨 뒤 강화된 강타로 얼음 지대를 만듭니다.'],
 ['chill','direct',/more Magnitude of Chill inflicted|^Chills Enemies as though/im,'이 스킬에는 냉각 효과를 강화하는 속성이 있습니다.'],
 ['daze','benefit',/Applies Broken Stance on Hit against Dazed enemies/i,'이미 혼미한 적을 명중시키면 무너진 태세를 적용합니다.'],
 ['daze','direct',/^Dazes on Hit\b/im,'명중 시 혼미를 유발합니다.'],
 ['blind','direct',/^Blinds? (?:targets Hit|enemies on Hit)|^Hits and Blinds targets/im,'이 스킬은 명중 시 적을 실명시킵니다.'],
 ['blind','direct',/Whirlwind .* Blinding them in its area/i,'와류 범위 안의 적을 실명시킵니다.'],
 ['necrotic-poison','direct',/^Inflicts Necrotic Poison on targets within the cloud/im,'가스 구름 안의 적에게 괴사성 중독을 유발합니다.'],
 ['necrotic-poison','benefit',/Spreads strongest Poison .* as Necrotic Poison/i,'대상에게 걸린 가장 강한 중독을 괴사성 중독으로 확산시킵니다.'],
 ['necrotic-poison','benefit',/non-Necrotic Poison removes that Poison to inflict .* Necrotic Poisons|regular Poison .*transformed into Necrotic Poison/i,'이미 걸린 일반 중독을 괴사성 중독으로 바꿉니다.'],
 ['exposure','conditional',/third attack .*inflicts Elemental Exposure/i,'세 번째 공격으로 원소 노출을 유발합니다.'],
 ['exposure','direct',/^Oil applies Exposure/im,'기름이 적에게 노출을 적용해 원소 저항을 낮춥니다.'],
 ['exposure','direct',/^Initially applies .* Elemental Exposure|Each pulse inflicts Elemental Exposure/im,'맥동할 때마다 주변 적에게 원소 노출을 적용합니다.'],
 ['aftershock','direct',/Jagged Ground erupts in a powerful Aftershock/i,'기폭 시간이 지나면 요철 지대에서 여진이 일어납니다.'],
 ['aftershock','conditional',/Releases \d+ Aftershock per Stage/i,'집중 유지를 해제하면 모은 단계에 따라 여진이 발생합니다.'],
 ['aftershock','conditional',/Empowers subsequent Slams to perform an additional Aftershock/i,'함성으로 강력 기절을 유발하거나 이미 강력 기절한 적을 명중시키면 다음 강타에 여진이 추가됩니다.'],
 ['aftershock','conditional',/different Slam on a Molten Fissure creates a spreading Aftershock/i,'용암 균열 위에서 다른 강타를 사용하면 여진이 퍼집니다.'],
 ['pierce','conditional',/Consumes your Power Charges to fire Lightning Projectiles/i,'권능 충전을 소모해 발사한 번개 투사체가 적을 관통합니다.',/^Pierces all Targets/im],
 ['pierce','conditional',/Heavy Stunning an enemy with this Skill .* Quarterstaff Attacks to also fire Projectiles/i,'강력 기절을 유발한 뒤 육척봉 공격으로 발사하는 투사체가 관통합니다.',/^Pierces all Targets/im],
 ['pierce','direct',/^(?:Bolts Pierce|Pierces) (?:all|\d+) Targets\b/im,'이 스킬의 투사체는 적을 관통합니다.'],
 ['chain','conditional',/Chains \d+ times per Frenzy Charge Consumed/i,'소모한 격분 충전 수에 따라 화살이 다른 대상에게 연쇄됩니다.'],
 ['chain','benefit',/Chains .* on first hitting a Shocked or Electrocuted enemy/i,'이미 감전되거나 전기 처형된 적을 명중시켜 연쇄를 시작하세요.'],
 ['chain','conditional',/Chains \+\d+ times when Ambushing/i,'매복 상태에서 사용하면 투사체가 연쇄됩니다.'],
 ['chain','conditional',/Consumes a Lightning Infusion .* create beams that Chain/i,'번개 주입을 소모하면 연쇄되는 광선이 생성됩니다.'],
 ['chain','conditional',/Ready Stance.*Chaining Projectiles/i,'준비 태세에서 사용하면 연쇄되는 투사체가 생성됩니다.'],
 ['chain','benefit',/Lightning beam has chained to it|Arrow disappears after being Chained to/i,'다른 스킬의 번개 광선이 여기에 연쇄되면 폭발합니다.'],
 ['chain','conditional',/Blades can be charged by Chaining Lightning beams/i,'연쇄 번개 광선으로 칼날을 충전하면 칼날도 연쇄 번개를 발사합니다.'],
 ['chain','direct',/^(?:Bolts Chain|Beam Chains) to \d+ enemies/im,'이 스킬이 방출하는 번개가 주변 적에게 연쇄됩니다.'],
 ['chain','conditional',/When at maximum Glory.*Triggering Charged Bolts on Melee Hit/i,'영광이 최대일 때 무기를 강화하면 근접 명중으로 발동된 볼트가 연쇄됩니다.',/^Chains \d+ times/im],
 ['chain','direct',/^Chains \d+ times$/im,'이 스킬에 연쇄 효과가 있습니다.'],
 ['rage','conditional',/Gain \d+ Rage per enemy Power in range/i,'주위 적의 위세에 따라 격노를 얻습니다.'],
 ['rage','direct',/Gain \d+ Rage on Hit/i,'명중 시 격노를 획득합니다.'],
 ['rage','conditional',/Buff grants \d+ Rage regenerated per second/i,'스킬의 버프가 유지되는 동안 격노가 재생됩니다.'],
 ['rage','benefit',/Skeletal Reavers .* based on their Rage/i,'해골 강탈자가 자신의 격노에 따라 공격 피해와 공격 속도를 얻습니다.'],
 ['rage','benefit',/Rage cost is ignored for first .* seconds of Channelling/i,'격노를 소모해 집중 유지를 연장합니다. 이 스킬을 사용하는 동안에는 격노를 얻지 못합니다.'],
 ['rage','benefit',/Spends \d+ Rage to perform enraged slam/i,'격노를 모아 소모하면 더 큰 충격파를 일으킵니다.'],
 ['rage','benefit',/Buff duration is .* per Rage spent/i,'소모한 격노에 따라 버프 지속시간이 늘어납니다.'],
 ['rage','benefit',/Consumes all Rage on use .* Frenzy Charge/i,'격노를 모두 소모해 격분 충전을 얻을 기회를 만듭니다.'],
 ['infusion','direct',/Creates a Lightning Infusion on successful use/i,'스킬을 성공적으로 사용하면 번개 주입을 생성합니다.'],
 ['infusion','direct',/leaving behind a Cold Infusion/i,'보주가 폭발하면 냉기 주입을 남깁니다.'],
 ['infusion','direct',/leaves behind a Lightning Infusion Remnant/i,'보주가 만료되면 번개 주입 잔류물을 남깁니다.'],
 ['infusion','conditional',/leaving behind a Fire Infusion Remnant/i,'씨앗이 폭발하면 화염 주입 잔류물을 남깁니다.'],
 ['infusion','conditional',/elemental blast that leaves behind an Infusion Remnant/i,'동결·감전·점화 상태인 적의 원소 에너지를 소모해 주입 잔류물을 남깁니다.'],
 ['infusion','benefit',/Consume all three types of Elemental Infusion/i,'화염·냉기·번개 주입을 소모하며 주입 종류에 따라 폭풍이 달라집니다.'],
 ['infusion','benefit',/Consumes a Lightning Infusion/i,'번개 주입을 미리 확보하면 소모하여 추가 효과를 얻습니다.'],
 ['infusion','benefit',/Consumes a Cold Infusion/i,'냉기 주입을 미리 확보하면 소모하여 추가 효과를 얻습니다.'],
 ['infusion','benefit',/Consumes a Fire Infusion/i,'화염 주입을 미리 확보하면 소모하여 추가 효과를 얻습니다.'],
]

// A family is only eligible when a reviewed tier is linked by the skill
// and its current facts explicitly provide the effect.
const linked=[
 ['electrocute','Electrocute',/Lightning Damage from Supported Skills Contributes to Electrocution Buildup/i,'전기 처형 보조를 직접 연결하면 번개 피해로 전기 처형을 축적합니다.'],
 ['pin','Pin',/Physical Damage from Supported Skill is Pinning/i,'고정 보조를 직접 연결하면 물리 피해로 적을 고정할 수 있습니다. 이 스킬로는 기절을 축적할 수 없습니다.'],
 ['chill','Frost_Nexus',/Supported Skills create Chilled Ground .* when they Freeze an Enemy/i,'서리 연결부 보조를 연결하고 적을 동결시키면 얼음 지대를 만듭니다.'],
 ['chill','Biting_Frost',/Freezes Consumed by Supported Skills Chill the target/i,'살을 에는 서리 II 보조를 연결해 동결을 소모하면 적을 냉각시킵니다.'],
 ['chill','Quench',/Supported Skills Consume a Frenzy Charge .*Buried Blades .*create Chilled Ground/i,'불 끄기 보조를 연결하고 격분 충전을 소모하면 발동한 매장된 칼날이 얼음 지대를 생성합니다.'],
 ['daze','Opening_Move',/Supported Skills Daze when Hitting enemies that are on full life/i,'첫 수 보조를 연결하면 생명력이 가득 찬 적을 명중시킬 때 혼미를 유발합니다.'],
 ['daze','Break_Posture',/Supported Skills apply Daze when fully Breaking Armour/i,'자세 파괴 보조를 연결하고 방어구를 완전히 파괴하면 혼미를 유발합니다.'],
 ['daze','Concussive_Spells',/Supported Skills Daze on Critically Hitting enemies with Physical damage/i,'뇌진탕 주문 보조를 연결하면 물리 피해로 치명타 명중 시 혼미를 유발합니다.'],
 ['blind','Surprise_Attack',/Supported Skills Blind full life Enemies on Hit/i,'기습 공격 보조를 연결하면 생명력이 가득 찬 적을 명중시킬 때 실명시킵니다.'],
 ['exposure','Fire_Exposure',/Supported Skills inflict Exposure .*on Igniting a target/i,'화염 노출 보조를 연결하고 점화를 유발하면 노출을 적용합니다.'],
 ['exposure','Lightning_Exposure',/Supported Skills inflict Exposure .*on Shocking a target/i,'번개 노출 보조를 연결하고 감전을 유발하면 노출을 적용합니다.'],
 ['exposure','Cold_Exposure',/Supported Skills inflict Exposure .*on inflicting Freeze/i,'냉기 노출 보조를 연결하고 동결을 유발하면 노출을 적용합니다.'],
 ['exposure','Exposing_Cry',/Supported Skills apply Exposure on Hit/i,'노출의 함성 보조를 연결하면 함성 명중 시 노출을 적용합니다.'],
 ['aftershock','Aftershock',/Supported skills have .* chance to cause an Aftershock/i,'여진 보조를 연결하면 강타 시 일정 확률로 여진이 발생합니다.'],
 ['aftershock','Impact_Shockwave',/Supported Skills cause an Aftershock when they Heavy Stun/i,'충돌 충격파 보조를 연결하고 적을 강력 기절시키면 여진이 발생합니다.'],
 ['aftershock','Tectonic_Slams',/Supported Skills cause .*additional Aftershock/i,'지층 강타 보조를 연결하면 강타 전방과 양옆에 추가 여진이 발생합니다.'],
 ['pierce','Pierce',/Projectiles from Supported Skills (?:Pierce all Targets|have .* chance to Pierce a target)/i,'관통 보조를 연결하면 투사체가 적을 관통할 수 있습니다.'],
 ['fork','Fork',/Projectiles from Supported Skills Fork/i,'갈래 보조를 연결하면 투사체가 갈라지며 이후 피해가 감소합니다.'],
 ['chain','Chain',/Supported Skills Chain \+\d+ times/i,'연쇄 보조를 연결하면 연쇄 횟수가 늘고 연쇄 후 명중 피해가 감소합니다.'],
 ['chain','Ricochet',/Projectiles from Supported Skills .*chance to Chain .* from terrain/i,'튕겨 쏘기 보조를 연결하면 지형에 부딪힌 투사체가 연쇄될 수 있습니다.'],
 ['chain','Volt',/Supported Skills Chain .*Voltaic Charge consumed/i,'전압 보조를 연결하고 이동해 전도성 충전을 모은 뒤 소모하면 연쇄됩니다.'],
 ['rage','Rage',/Supported Skills grant \d+ Rage on Melee Hit/i,'격노 보조를 연결하면 근접 명중 시 격노를 얻습니다.'],
 ['rage','Raging_Cry',/Supported Skills grant .* Rage per .* Power of counted Enemies/i,'격노하는 함성 보조를 연결하면 함성 범위 내 적의 위세에 따라 격노를 얻습니다.'],
 ['rage','Inner_Rage',/Supported Skills grant Rage .*Darkness Consumed/i,'내면의 격노 보조를 연결하고 어둠을 소모하면 격노를 얻습니다.'],
 ['rage','Rageforged',/Supported Skills spend .* Rage if possible to deal .* more Damage/i,'격노벼림 보조를 연결하고 격노를 소모하면 더 많은 피해를 줍니다.'],
 ['rage','Enraged_Warcry',/Supported Warcries spend .* Rage to bypass their Cooldown/i,'격앙된 함성 보조를 연결하면 격노를 소모해 함성 재사용 대기시간을 무시할 수 있습니다.'],
 ['life-leech','Life_Leech',/Leech .* of Physical Attack Damage from Supported Skills as Life/i,'생명력 흡수 보조를 연결하면 공격의 물리 피해로 생명력을 흡수합니다.'],
 ['life-leech','Mark_of_Siphoning',/Enemies Marked by Supported Skills cause you to Leech Life/i,'착취의 징표 II 보조를 연결한 뒤 징표가 찍힌 적에게 물리 공격을 명중시키면 생명력을 흡수합니다.'],
 ['life-leech','Font_of_Blood',/Allies in Blood Fonts Leech Life .*Physical Damage dealt by Supported Totem/i,'피의 샘 보조를 연결하면 샘 안의 동료가 토템이 준 물리 피해로 생명력을 흡수합니다.'],
 ['mana-leech','Mana_Leech',/Leech .* of Physical Attack Damage from Supported Skills as Mana/i,'마나 흡수 보조를 연결하면 공격의 물리 피해로 마나를 흡수합니다.'],
 ['mana-leech','Mark_of_Siphoning',/Enemies Marked by Supported Skills cause you to Leech Mana/i,'착취의 징표 보조를 연결한 뒤 징표가 찍힌 적에게 물리 공격을 명중시키면 마나를 흡수합니다.'],
]

const prohibited={
 electrocute:/cannot (?:inflict Electrocution|Electrocute|contribute to Electrocution|cause Electrocution)/i,
 pin:/cannot (?:inflict )?Pin\b|cannot cause Pin Buildup/i,
 chill:/cannot .*?\bChill\b/i,
 daze:/cannot (?:inflict )?Daze\b/i,
 blind:/cannot (?:inflict )?Blind\b/i,
 'necrotic-poison':/cannot (?:inflict )?(?:Necrotic )?Poison\b/i,
 exposure:/cannot (?:inflict|apply) (?:Elemental )?Exposure/i,
 aftershock:/cannot (?:cause|create) .*Aftershock/i,
 pierce:/cannot (?:Pierce|.*?, Pierce)\b/i,
 fork:/cannot (?:Fork|.*?, Fork)\b/i,
 chain:/cannot (?:Chain|.*?, Chain)\b/i,
 rage:/cannot gain Rage/i,
 'life-leech':/cannot Leech(?: Life)?\b(?! Mana)/i,
 'mana-leech':/cannot Leech(?: Mana)?\b(?! Life)/i
}
const supportBlocks={
 Impact_Shockwave:/Cannot cause Stun Buildup|Cannot Stun/i,
 Frost_Nexus:/Cannot cause Freeze Buildup|Cannot Freeze/i,
 Cold_Exposure:/Cannot cause Freeze Buildup|Cannot Freeze/i,
 Lightning_Exposure:/Cannot Shock/i,
 Fire_Exposure:/Cannot Ignite/i
}
const weight={direct:6,conditional:5,benefit:3}

export function addEffects(skill,facts,supports,matches){
 if(skill.unreviewed)return
 const text=facts+'\n'+(skill.descEn||'')
 for(const [key,kind,pattern,note,required] of effects){
  if(matches.has(key)||!pattern.test(text)||required&&!required.test(facts))continue
  // The bolts themselves cannot chain, but their secondary beam can.
  if(kind!=='benefit'&&prohibited[key]?.test(facts)&&
     !(key==='chain'&&/^Beam Chains to \d+ enemies/im.test(facts)))continue
  matches.set(key,{note,kind,conditional:kind!=='direct',weight:weight[kind]})
 }
 if(!supports?.size||!skill.supports?.length)return
 const byFamily=new Map()
 for(const id of skill.supports){
  const gem=supports.get(id)
  if(!gem||gem.unreviewed||gem.partial)continue
  const family=id.replace(/_(?:I|II|III|IV|V|VI)$/,'')
  if(!byFamily.has(family))byFamily.set(family,[])
  byFamily.get(family).push(gem)
 }
 for(const [key,family,pattern,note] of linked){
  if(matches.has(key)||!byFamily.has(family)||prohibited[key]?.test(facts)||supportBlocks[family]?.test(facts))continue
  const ids=byFamily.get(family).filter(g=>{
   if(!g.facts?.some(line=>pattern.test(line)))return false
   // A prohibition can follow a numeric prefix or a separate modifier on
   // the same line. Ignore restrictions belonging to triggered subskills.
   return !g.facts.some(line=>{
    const clause=line.match(/\bSupported Skills? cannot\b.*/i)?.[0]
    return clause&&(prohibited[key]?.test(clause)||supportBlocks[family]?.test(clause))
   })
  }).sort((a,b)=>b.tier-a.tier).map(g=>g.id)
  if(ids.length)matches.set(key,{note,kind:'support',conditional:true,weight:0,supports:ids})
 }
}
