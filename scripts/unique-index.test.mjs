import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeUniqueIndex,searchUniques,matchingUniqueStat} from '../web/unique-index.js'
import {createPack} from '../web/locales/en/index.js'
import {gearPlan} from '../web/gear-plan.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const rows=makeUniqueIndex(data)
const ids=list=>list.map(row=>row.item.id)
const find=query=>ids(searchUniques(rows,{query}))

test('passive effect ordering never overrides a matching unique modifier',()=>{
 const {translate}=createPack(data)
 assert.equal(translate('격노마다 방어도 1% 증가','Horns_of_Brynden'),'Every Rage also grants 1% increased Armour')
 assert.equal(translate('적에게 명중당하면 격노 5 획득','Bristleboar'),'Gain 5 Rage when Hit by an Enemy')
 assert.equal(translate('점유되지 않은 생명력이 찼을 때 생명력 흡수 효과가 제거되지 않음','Sable_Edge'),'Life Leech effects are not removed when Unreserved Life is Filled')
 assert.equal(translate('소환 가능한 토템 최대치 +1','Soul_Mantle'),'+1 to maximum number of Summoned Totems')
})

test('all unique entries are discoverable, including items with incomplete sources',()=>{
 const uniques=data.items.filter(x=>x.type)
 assert.equal(uniques.length,data.meta.totals.unique)
 assert.deepEqual(rows.map(row=>row.item),uniques)
 assert.equal(new Set(ids(rows)).size,rows.length)
 assert.ok(rows.every(row=>row.family!=='other'&&row.baseEn&&row.level!==null))
 for(const [group,family] of [['부적','weapon'],['갑옷','armour'],['반지','accessory'],['화살통','offhand'],['집중구','offhand'],['타지','offhand']]){
  const results=searchUniques(rows,{family,group})
  assert.ok(results.length>0)
  assert.deepEqual(results.map(r=>r.item),uniques.filter(x=>x.group===group))
 }
 assert.equal(searchUniques(rows,{family:'offhand',group:'활'}).length,0)
 for(const {item} of rows){
  assert.equal(find(item.en)[0],item.id)
  assert.equal(find(item.name)[0],item.id)
 }
})

test('names, bases, groups and option lines are searchable in both languages without switching UI',()=>{
 assert.equal(find('화살 비')[0],'Quill_Rain')
 assert.equal(find('ＱＵＩＬＬ＿ｒａｉｎ')[0],'Quill_Rain')
 assert.equal(find('  winter’s   BITE ')[0],'Winters_Bite')
 assert.equal(find('겨울의추위'.normalize('NFD'))[0],'Winters_Bite')
 for(const query of ['장화 격분 충전','Frenzy charge boots','장화 movement speed 격분']){
  assert.ok(find(query).includes('Darkray_Vectors'),query)
 }
 for(const query of ['단궁 공격 속도','Shortbow 40% less','화살비 attack-speed']){
  assert.ok(find(query).includes('Quill_Rain'),query)
 }
 assert.deepEqual(find('Quill_Rain 없는효과'),[])
 assert.deepEqual(find('   '),ids(rows))
 assert.equal(searchUniques(rows,{group:'쇠뇌',query:'석궁'}).length,rows.filter(x=>x.item.group==='쇠뇌').length)
})

test('card previews show the strongest visible modifier match in the source language',()=>{
 const quill=rows.find(r=>r.item.id==='Quill_Rain')
 const boots=rows.find(r=>r.item.id==='Darkray_Vectors')
 const dagger=rows.find(r=>r.item.id==='Vipers_Pledge')
 assert.match(matchingUniqueStat(dagger,'corrupted blood removed by your hits'),/타락한 피/)
 assert.equal(matchingUniqueStat(quill,'화살비 40% 감폭'),'공격 피해 40% 감폭')
 assert.equal(matchingUniqueStat(quill,'Shortbow, 40% less ATTACK-damage!'),'공격 피해 40% 감폭')
 assert.equal(matchingUniqueStat(boots,'장화 격분 충전 최대치'),'격분 충전 최대치 +1')
 assert.equal(matchingUniqueStat(boots,'(Frenzy Charge) + Movement_Speed'),'격분 충전 하나당 이동 속도 5% 증가')
 for(const query of ['Quill Rain','단궁','','...','140%','1000%'])assert.equal(matchingUniqueStat(quill,query),null)
})

test('level, favourites, matched build and group filters intersect without changing their inputs',()=>{
 const ctx={data,skill:data.skills.find(s=>s.id==='Spiral_Volley'),role:'Ranger',level:90,focus:'balanced'}
 const build=new Map(gearPlan(ctx).flatMap(slot=>slot.uniques.map(u=>[u.item.id,u])))
 const saved=new Set(['Darkray_Vectors','Briskwrap','not-in-catalog'])
 const filters={build,saved,onlySaved:true,onlyBuild:true,onlyLevel:true,level:90,group:'장화'}
 const before=ids(rows),matches=[...build.keys()]
 assert.deepEqual(ids(searchUniques(rows,filters)),['Darkray_Vectors'])
 assert.deepEqual(searchUniques(rows,{...filters,level:1}),[])
 assert.deepEqual(searchUniques(rows,{onlySaved:true}),[])
 assert.deepEqual(searchUniques(rows,{onlyBuild:true}),[])
 assert.deepEqual([...saved],['Darkray_Vectors','Briskwrap','not-in-catalog'])
 assert.deepEqual([...build.keys()],matches)
 assert.deepEqual(ids(rows),before)
})

test('numeric searches keep roll boundaries and percentages distinct from level requirements',()=>{
 const index=makeUniqueIndex({items:['40% 감폭','(30—40)% 증가','140% 증가','(14—03) 추가','40 추가'].map((line,i)=>({
  name:'연습',id:String(i),group:'활',type:'단궁',req:'레벨 40',stats:[line]
 }))})
 assert.deepEqual(ids(searchUniques(index,{query:'40%'})),['0','1'])
 assert.equal(searchUniques(index,{query:'레벨 40'}).length,5)
 assert.equal(searchUniques(index,{query:'Level 40'}).length,5)
})

test('new groups, missing levels and partial data survive indexing without claiming equipability',()=>{
 const testData={items:[
  {id:'base',name:'새 바탕',en:'New Base',group:'새 부위'},
  {id:'a',name:'미확인',en:'Mystery',type:'새 바탕',group:'새 부위',stats:['첫째','둘째','Has 5 Augment Sockets (Hidden)'],unreviewed:true},
  {id:'b',name:'다음',en:'Next',type:'새 바탕',group:'새 부위',req:'레벨 20, 140 힘',partial:true},
  {id:'c',name:'처음',en:'Early',type:'이전 바탕',group:'새 부위',req:'레벨 3'}
 ]}
 const original=structuredClone(testData)
 const index=makeUniqueIndex(testData)
 assert.deepEqual(ids(searchUniques(index,{family:'other',query:'New Base'})),['a','b'])
 assert.equal(index[0].level,null)
 assert.deepEqual(ids(searchUniques(index,{onlyLevel:true,level:20})),['b','c'])
 assert.deepEqual(ids(searchUniques(index,{sort:'level'})),['c','b','a'])
 assert.deepEqual(searchUniques(index,{query:'첫째둘째'}),[])
 assert.deepEqual(searchUniques(index,{query:'Augment Sockets'}),[])
 assert.equal(matchingUniqueStat(index[0],'Augment Sockets'),null)
 assert.deepEqual(testData,original)
 assert.deepEqual(ids(index),['a','b','c'])
})

test('name sorting follows the display language while retaining the original names for search',()=>{
 const {translate}=createPack(data)
 const en=makeUniqueIndex(data,translate)
 assert.ok(en.every(r=>r.name===r.item.en))
 for(const [locale,list] of [['ko',rows],['en',en]]){
  const result=searchUniques(list,{sort:'name',locale})
  assert.ok(result.every((x,i)=>!i||result[i-1].name.localeCompare(x.name,locale)<=0))
  assert.equal(ids(searchUniques(list,{query:'화살 비'}))[0],'Quill_Rain')
 }
 const extra=makeUniqueIndex(data,(text,id)=>id==='Quill_Rain'?'Exemple':undefined)
 assert.deepEqual(ids(searchUniques(extra,{query:'Exemple'})),['Quill_Rain'])
})
