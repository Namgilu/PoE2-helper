import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {assessItem,pinnableItem} from '../web/quick-assess.js'
import {gearSlots} from '../web/gear-plan.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const skill=data.skills.find(s=>s.id==='Spiral_Volley')
const spell=data.skills.find(s=>s.id==='Spark')
const profile={role:'Ranger',level:90,build:{weapon:'활',focus:'damage'}}
const inspect=(text,current='',extra={})=>assessItem(text,{data,skill,profile,currentForSlot:()=>current,...extra})
const kr=(group,stats,name='연습용 장비')=>'아이템 종류: '+group+'\n희귀도: 희귀\n'+name+'\n--------\n'+stats
const en=(group,stats)=>'Item Class: '+group+'\r\nRarity: Rare\r\nTest Item\r\n--------\r\n'+stats
const bowA=kr('활','물리 피해: 12-24\n초당 공격 횟수: 1.25\n--------\n공격 속도 8% 증가','연습용 활 A')
const bowB=en('Bows','Physical Damage: 16-32 (augmented)\r\nAttacks per Second: 1.20\r\n--------\r\n5% increased Attack Speed\r\n+25 to Accuracy Rating')
const bootsA=kr('장화','아이템 레벨: 72\n--------\n이동 속도 15% 증가\n생명력 최대치 +90\n민첩 +20\n화염 저항 +32%')
const bootsB=en('Boots','Requirements:\r\nLevel: 55\r\nDex: 75\r\n--------\r\nItem Level: 77\r\n--------\r\n30% increased Movement Speed\r\n+110 to maximum Life\r\n+25% to Cold Resistance')
const summary=r=>[r.title,r.verdict,...r.lines].join(' ')
test('only a complete identified item can be pinned as current equipment',()=>{
 const boots=bootsA.replace('연습용 장비','폭풍의 발걸음')
 const body=pinnableItem(boots,data.items)
 assert.deepEqual(body,{group:'장화',title:'폭풍의 발걸음',text:boots})
 const enBow=pinnableItem(bowB.replace('Test Item','Warden Bow'),data.items)
 assert.equal(enBow.group,'활')
 assert.match(enBow.text,/^아이템 종류: 활\n희귀도: 희귀\nWarden Bow\n--------\nPhysical Damage:/)
 assert.deepEqual(pinnableItem(enBow.text,data.items),enBow)
 assert.equal(pinnableItem(en('Boots','Evasion Rating: 25'),data.items).group,'장화')
 assert.equal(pinnableItem(en('Wands','25% increased Spell Damage'),data.items).group,'마법봉')
 for(const text of [bootsA,bootsB.replace('Test Item','Candidate'),bowA,boots+'\n미확인',bowB+'\nUnidentified',
  kr('장화','생명력 최대치 +20','연습용 장화 B'),kr('장화','생명력 최대치 +20','교체 후보'),boots+'\n'+bowA,
  en('Boots','Hello'),en('Currency','+15 to Dexterity'),en('Bows','Attacks per Second: 1.4'),en('Bows','Physical Damage: 12-6\nAttacks per Second: 1.3'),
  bowB.replace('Bows','Boots'),en('Bows','+10 to Dexterity'),
  '생명력 최대치 +30','',undefined])assert.equal(pinnableItem(text,data.items),null,String(text).slice(0,30))
})
const status={화염:80,target화염:75,냉기:52,target냉기:75,민첩:82}
test('bow physical DPS uses only the header and shows a relative equipment change',()=>{
 let called=0
 const r=inspect(bowB,'',{currentForSlot:group=>{called++;assert.equal(group,'활');return bowA}})
 assert.equal(called,1)
 assert.equal(r.group,'활')
 assert.equal(r.tone,'good')
 assert.match(summary(r),/무기 물리 DPS 22.5 → 28.8 \(\+6.3, \+28%\)/)
 assert.match(summary(r),/최종 스킬 피해는 별도/)
 assert.match(summary(r),/정확도 \+25/)
 assert.doesNotMatch(summary(r),/공격 속도 -3/)
 const worse=inspect(bowA,bowB)
 assert.equal(worse.tone,'warn')
 assert.match(summary(worse),/28.8 → 22.5/)
 assert.equal(inspect(bowB).tone,'neutral')
 assert.match(summary(inspect(bowB)),/현재 장비/)
})
test('the current piece cannot provide the replacement’s own attribute requirement',()=>{
 const r=inspect(bootsB,bootsA,{status})
 assert.equal(r.tone,'warn')
 assert.match(summary(r),/민첩 13 부족/)
 assert.match(summary(r),/화염 27%p 부족/)
 assert.match(summary(r),/화염 저항 -32%p/)
 assert.match(summary(r),/민첩 -20/)
 assert.match(summary(r),/생명력 최대치 \+20/)
 for(const current of ['',bowA,bootsA+'\n미확인','민첩 +20',kr('장화','아이템 레벨: 50')]){
  const result=inspect(bootsB,current,{status})
  assert.doesNotMatch(summary(result),/13 부족|27%p 부족|민첩 -20/)
  assert.match(summary(result),/민첩 75/)
  assert.notEqual(result.tone,'good')
 }
 const low=inspect(bootsB,bootsA,{profile:{...profile,level:45}})
 assert.equal(low.tone,'warn')
 assert.match(summary(low),/요구 레벨 55/)
})
test('unsupported items, multiple headers, malformed copies and unrelated text do not receive an upgrade verdict',()=>{
 let called=false
 for(const text of [null,undefined,{},'', '임의의 텍스트\n생명력 최대치 +90', '물리 피해: 6-11\n초당 공격 횟수: 1.2',
  en('Currency','+20 to maximum Life'),kr('스킬 젬','물리 피해: 1-20'),kr('활','물리 피해: 10-18','<img src=x>'),kr('반지','생명력 최대치 +12','https://example.com'),
  bowA+'\n'+bowB,bowA+'\u0000',bowA+'x'.repeat(12001),en('Bows','Physical Damage: 10-24').replace('Test Item','Iron Ring')]){
  assert.equal(inspect(text,'',{currentForSlot:()=>{called=true}}),null,String(text).slice(0,25))
 }
 assert.equal(called,false)
 for(const text of [bowA+'\n미확인',bowB+'\nUnidentified',bowB+'\nPhysical Damage: 2000-3000',bowA.replace('12-24','44-21')]){
  const r=inspect(text,bowA)
  assert.equal(r.tone,'warn')
  assert.doesNotMatch(summary(r),/→|후보로 살펴/)
 }
 assert.notEqual(inspect(kr('반지','아무 효과도 읽을 수 없음'),kr('반지','생명력 최대치 +80')).tone,'good')
})
test('build and weapon choices change the evaluation without implying DPS from spell weapon base damage',()=>{
 const off=inspect(en('Crossbows','Physical Damage: 250-300\nAttacks per Second: 2'))
 assert.equal(off.tone,'warn')
 assert.match(off.verdict,/조합/)
 assert.equal(inspect(en('Quivers','+22 to Accuracy Rating')).group,'화살통')
 const wandA=en('Wands','Physical Damage: 15-45\nAttacks per Second: 1.9\n15% increased Spell Damage')
 const wandB=kr('마법봉','물리 피해: 90-190\n초당 공격 횟수: 1.7\n주문 피해 45% 증가')
 const wand=inspect(wandB,wandA,{skill:spell})
 assert.equal(wand.group,'마법봉')
 assert.match(summary(wand),/피해 증가 \+30%p/)
 assert.doesNotMatch(summary(wand),/물리 DPS/)
 const focus=en('Foci','20% increased Spell Damage')
 assert.equal(inspect(focus,'',{skill:spell,settings:{main:'지팡이'}}).tone,'warn')
 assert.equal(inspect(focus,'',{skill:spell,settings:{main:'마법봉'}}).tone,'neutral')
 assert.match(summary(inspect(bowB,bowA,{profile:{...profile,build:{focus:'survival'}}})),/생존 우선/)
 const boss=inspect(kr('갑옷','시신 소모 시 25% 확률로 격분 충전 획득'),'',{profile:{...profile,build:{focus:'boss'}}})
 assert.match(summary(boss),/단독 보스전/)
 assert.match(summary(inspect(kr('장화','격분 충전 최대치 +1'))),/첫 수급/)
})
test('known bases and uniques resolve from the catalog while risky effects remain visible',()=>{
 const q='Rarity: Unique\nQuill Rain\nShortbow\n--------\nPhysical Damage: 7-14\nAttacks per Second: 2.5\n40% less Attack Damage'
 const r=inspect(q,bowA)
 assert.equal(r.title,'화살 비')
 assert.equal(r.group,'활')
 assert.equal(r.tone,'warn')
 assert.match(summary(r),/40% 감폭/)
 assert.equal(inspect('Rarity: Rare\nUnlisted Equipment\n--------\n+12 to Dexterity'),null)
 assert.match(summary(inspect(bowA,q)),/기존 고유 효과/)
 const x=inspect(en('Rings','+25% to Fire and Lightning Resistances'),kr('반지','모든 원소 저항 +10%'))
 assert.match(summary(x),/냉기 저항 -10%p/)
 assert.match(summary(x),/번개 저항 \+15%p/)
 const body=kr('장갑','생명력 최대치 +80\n비밀 문자열\n<script>bad()</script>')
 assert.doesNotMatch(summary(inspect(body)),/비밀 문자열|<script>|bad\(\)/)
})
test('every active category produces a bounded answer without mutating planner state',()=>{
 const settings=Object.freeze({limits:Object.freeze({})})
 const diagnosis=Object.freeze({화염:45,target화염:75})
 for(const s of data.skills)for(const weapon of s.groups){
  const p=Object.freeze({...profile,build:Object.freeze({weapon,focus:'balanced'})})
  const {group}=gearSlots({data,skill:s,weapon,role:p.role})[0]
  const r=inspect(kr(group,'생명력 최대치 +20'),'',{skill:s,profile:p,settings,status:diagnosis})
  assert.ok(r&&r.group===group,s.id)
  assert.ok(['good','neutral','warn'].includes(r.tone))
  assert.ok(r.lines.length>=3&&r.lines.length<=4)
  assert.doesNotMatch(summary(r),/undefined|NaN|Infinity|\[object|[\n<>]/)
 }
})
