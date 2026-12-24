// Match whole modifier lines, retaining the published tier ranges and signs.
export const messages={}
const increased={
 '저주 강도':'Magnitude of Curses','막기 확률':'Block Chance',
 '인화성 강도':'Flammability Magnitude',
 '동결 축적':'Freeze Buildup',
 '감전 확률':'chance to Shock',
 '유발하는 기절 축적':'Stun Buildup',
 '투사체 속도':'Projectile Speed',
 '에너지 보호막':'Energy Shield',
 '회피 및 에너지 보호막':'Evasion and Energy Shield',
 '방어도 및 에너지 보호막':'Armour and Energy Shield',
 '방어도, 회피, 에너지 보호막':'Armour, Evasion and Energy Shield'
}
const increase=new RegExp('^('+Object.keys(increased).join('|')+') ([\\d.()—–-]+)% 증가$')
export const patterns=[
 [/^물리 공격 피해의 ([\d.()—–-]+)%를 (생명력|마나)으?로 흡수$/,(_,n,type)=>'Leech '+n+'% of Physical Attack Damage as '+(type==='마나'?'Mana':'Life')],
 [/^원소 주입 수치 최대치 \+([\d.()—–-]+)$/,'+$1 to Maximum Elemental Infusions'],
 [/^격노 최대치 \+([\d.()—–-]+)$/,'+$1 to Maximum Rage'],
 [/^대상을 관통할 초과 확률 \+([\d.()—–-]+)%$/,'+$1% Surpassing chance to Pierce a target'],
 [increase,(_,key,n)=>n+'% increased '+increased[key]],
 [/^파괴되는 방어구 ([\d.()—–-]+)% 증가$/,'Break $1% increased Armour'],
 [/^활 공격 시 추가 투사체를 발사할 초과 확률 \+([\d.()—–-]+)%$/,'Bow Attacks have +$1% Surpassing chance to fire an additional Projectile'],
 [/^직접 사용하는 강타 스킬이 ([\d.()—–-]+)%의 초과 확률로 여진 유발$/,'$1% Surpassing chance for Slam Skills you use yourself to cause an Aftershock'],
 [/^유탄 스킬의 재사용 횟수 \+([\d.()—–-]+)회$/,(_,n)=>'Grenade Skills have +'+n+' Cooldown Use'+(n==='1'?'':'s')],
 [/^접근해 있는 동료들의 치명타 확률 ([\d.()—–-]+)% 증가$/,'Allies in your Presence have $1% increased Critical Hit Chance']
]
