"""Build optional English item strings from the same public item cards.
Only exact Korean text is replaced. Changed modifiers stay in the source language.
"""
import json, re, subprocess, sys, time
from collections import defaultdict
from catalog import cards, lines, root, cache, classes, key

items = {x['id']:x for x in json.loads((root/'web/data/catalog.json').read_text())['items']}
translations = defaultdict(set)
quantity = re.compile(r'[+-]?(?:\d+(?:\.\d+)?|\(-?\d+(?:\.\d+)?—-?\d+(?:\.\d+)?\))%?')

def numbers(text):
    # Korean frequently puts the condition before the value. Compare multisets,
    # retaining signs, decimal parts, repeated values, and the order within rolls.
    text = re.sub(r'(?<=\d%)\s*-\s*(?=\d+%)',' to ',text)
    return sorted(quantity.findall(text))

def explicit_units(ko,en):
    # Spell out quantities implicit in the English card only when stated in Korean.
    if '1초마다' in ko or '1초당' in ko:
        en = re.sub(r'\b(?:per|every|each) second\b','every 1 second',en,flags=re.I)
        en = en.replace('every 1 seconds ', 'every 1 second ')
    if '최근 4초 이내' in ko:
        en = en.replace('Recently','in the past 4 seconds')
    if '최근 8초 이내' in ko:
        en = en.replace('in the past eight seconds','in the past 8 seconds')
    if '2배' in ko:
        en = re.sub('is doubled','is multiplied by 2',en,flags=re.I)
    if '0' in ko:
        en = en.replace(' is zero',' is 0').replace(' are zero',' are 0')
    return en

def add(ko,en):
    expected = numbers(ko)
    if expected != numbers(en):
        en = explicit_units(ko,en)
    if ko and en and ko != en and expected == numbers(en):
        translations[ko].add(en)

seen = set()
for group in ('Unique_item', *classes):
    page = 'en-'+group
    dest = cache/(page+'.html')
    if '--download' in sys.argv:
        subprocess.run(['curl','-fsSL','--max-time','70','https://poe2db.tw/us/'+group,'-o',str(dest)+'.tmp'],check=True)
        dest.with_suffix('.html.tmp').replace(dest)
        time.sleep(1.25)
    for slug, title, card in cards(page):
        item = items.get(slug)
        if not item or key(item['en']) != key(slug) or slug in seen: continue
        if item['type']:
            m = re.search(r'class="uniqueTypeLine">([^<]+)</span>',card)
            if m: add(item['type'],m[1])
        elif not card.startswith('<a class="whiteitem '): continue
        stats = [s.split(' local weapon implicit hidden ')[0] for s in lines(card,'implicitMod|explicitMod|property')
                 if not s.startswith('Base Movement Speed:') and not re.match(r'^[a-z].*\[[-0-9]+\]$',s)]
        # Match catalog.py's first visible card. Alternate variants reuse slugs.
        if stats: seen.add(slug)
        if len(stats) != len(item['stats']): continue
        for ko, en in zip(item['stats'],stats):
            add(ko,en)

lines_seen = [s for item in items.values() for s in item['stats']]
# Reviewed against the exact Korean source, including two cases where the
# English variant differs in who owns the Life pool or the Soul Eater effect.
reviewed = {
    "(15—20)% 확률로 합쳐지는 스킬의 투사체 2배": "(15—20)% chance for Merging Skills to fire 2× as many Projectiles",
    "0%를 넘는 카오스 저항 1%당 생명력 최대치의 1%를 2배에 해당하는 방어도로 전환": "Convert 1% of maximum Life to 2× as much Armour per 1% Chaos Resistance above 0%",
    "1레벨당 모든 능력치 -1": "-1 to all Attributes per 1 Level",
    "1미터 이동할 때마다 기백 1 획득": "Gain 1 Valour for every 1 metre travelled",
    "1초마다 생명력 (7—12) 재생": "Regenerate (7—12) Life every 1 second",
    "20초 동안 10초마다 무작위 비-피해 성소 버프 1개 획득": "Every 10 seconds, gain 1 random non-damaging Shrine buff for 20 seconds",
    "3초마다 주변의 시체 1구를 소모해 생명력의 20% 회복": "Every 3 seconds, consume 1 nearby Corpse to recover 20% of maximum Life",
    "4초마다 접근 범위 내에 신성성의 조각 1개 생성": "Create 1 Fragment of Divinity in your Presence every 4 seconds",
    "6초에 1번씩 플레이어의 타격이 흡혈귀의 힘으로 증폭됨": "Your Strikes are Vampirically Boosted 1 time every 6 seconds",
    "8초에 1번씩 플레이어의 타격이 신성 화염의 힘으로 증폭됨": "Your Strikes are Holyflame Boosted 1 time every 8 seconds",
    "감전될 수 없음": "Cannot be Shocked",
    "격노 1당 1초마다 1의 생명력 재생 제공": "Regenerate 1 Life every 1 second per 1 Rage",
    "격노 최대치 도달 시 무작위 충전 획득, (3—6)초마다 최대 1번 획득": "Gain a random Charge on reaching Maximum Rage, limited to 1 every (3—6) seconds",
    "격노가 최대치일 때 함성 사용 시 4초에 걸쳐 격노 최대치 1당 생명력 최대치의 1% 회복": "Recover 1% of maximum Life per 1 maximum Rage over 4 seconds when you Warcry at maximum Rage",
    "균열이 100%의 초과 확률로 1회 추가 파생": "Fissures have a 100% Surpassing chance to Branch 1 additional time",
    "기절 축적 2배 유발": "Causes 2× Stun Buildup",
    "냉각될 수 없음": "Cannot be Chilled",
    "달리는 중 3초마다 권능 충전 1개 획득": "Gain 1 Power Charge every 3 seconds while Sprinting",
    "동물 형상으로 형태 변환 시 접근해 있는 적 하나당 무작위 속성 1개 복제 이 방식으로 얻은 속성은 30초 후 또는 다음 형태 변환 시 사라짐": "Copy 1 random Modifier from each enemy in your Presence when you Shapeshift into an Animal form. Copied modifiers expire after 30 seconds or when you next Shapeshift.",
    "물리 공격 피해의 10%를 생명력으로 흡수": "Leech 10% of Physical Attack Damage as Life",
    "반복 가능 공격이 (20—25)% 확률로 1회 추가로 반복": "Repeatable Attacks have a (20—25)% chance to Repeat 1 additional time",
    "발동 스킬이 100%의 확률로 소모한 에너지의 절반을 반환": "Trigger skills have a 100% chance to refund half of Energy spent",
    "볼트 1개 추가 장전": "Loads 1 additional bolt",
    "비활성화된 탄약 스킬이 1초마다 볼트 1개 과부하": "Inactive Ammunition Skills Overload 1 bolt every 1 second",
    "스킬 부여: 레벨 5 폭풍 시전자": "Grants Skill: Level 5 Storm Caster",
    "영혼 포식자를 보유한 동안 1초마다 생명력 최대치의 1% 상실": "Lose 1% of maximum Life every 1 second while you have Soul Eater",
    "접근해 있는 동료들이 1초마다 플레이어의 최대 생명력의 (2—3)% 재생": "Allies in your Presence regenerate (2—3)% of your maximum Life every 1 second",
    "접근해 있는 적들의 위세 2배": "Enemies in your Presence have 2× Power",
    "주문 명중 시 룬 속박 1 획득, 0.5초마다 최대 1번 획득 형태 변환 시 룬 속박을 모두 상실하여 동일한 양의 족쇄 풀린 잠재력 획득": "Gain 1 Runic Binding on Hit with Spells, limited to 1 every 0.5 seconds. Lose all Runic Bindings when you Shapeshift to gain that much Unbound Potential.",
    "처치 시 룬 아버지의 도전의 영향을 받은 대상의 위세 1당 룬 아버지의 자랑거리 1 획득": "Gain 1 Runefather's Boast per 1 Power of targets affected by Runefather's Challenge you kill",
    "처치 시 효과가 2번 발생": "On-Kill Effects occur 2 times",
    "최대 에너지 보호막 1당 1초마다 생명력 0.05 재생": "Regenerate 0.05 Life every 1 second per 1 maximum Energy Shield",
    "추가 저주 1개 적용 가능": "You can apply 1 additional Curse",
    "충전 획득 시 충전 1개 추가 획득": "Gain 1 additional Charge when you gain a Charge",
    "치명타 명중 시 순풍 획득, 1초마다 최대 1회 획득": "Gain Tailwind on Critical Hit, limited to 1 every 1 second",
    "타격이 선대의 힘으로 증폭, 6초마다 최대 1번 적용": "Strikes are Ancestrally Boosted, limited to 1 boost every 6 seconds",
    "투사체 공격 시 1회 추가 연쇄": "Projectile Attacks Chain 1 additional time",
    "힘 1당 방어도 +1": "+1 to Armour per 1 Strength"
}
for ko in set(lines_seen).intersection(reviewed):
    en = reviewed[ko]
    if numbers(ko) != numbers(en):
        raise ValueError(f'Numeric mismatch in reviewed item translation: {ko!r}')
    translations[ko] = {en}
unique = {k:next(iter(v)) for k,v in translations.items() if len(v)==1}
print('Matched',sum(s in unique or not re.search('[가-힣]',s) for s in lines_seen),'of',len(lines_seen),'item lines')
out = root/'web/locales/en/items.js'
out.write_text('// Generated by scripts/english_items.py from PoE2DB. See NOTICE.txt.\nexport default '+
               json.dumps(unique,ensure_ascii=False,sort_keys=True,indent=1)+'\n',encoding='utf-8')
