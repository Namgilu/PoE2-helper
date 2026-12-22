import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {graphFor,hasGuide,steps} from '../web/guide.js'
import {progression,assess,diagnose,simulate,passiveTotals,craftPlan,equipmentInfo,acts,stages,goals} from '../web/planner.js'
const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const skill=data.skills.find(s=>s.id==='Lightning_Arrow')
const graph=graphFor(data,'Ranger')

test('connected incremental paths only charge shared points once',()=>{
 for(const goal of Object.keys(goals)){
  const p=progression(skill,graph,goal,32,10)
  assert.equal(p.stage[0],32)
  assert.equal(p.points,10)
  assert.equal(p.next,p.route[10])
  assert.equal(p.plan.reduce((sum,x)=>sum+x.used,0),10)
  const visited=new Set([graph.start])
  for(const id of p.route){
   assert.ok(!visited.has(id))
   assert.ok([...graph.edges[id]].some(n=>visited.has(n)))
   visited.add(id)
  }
 }
 assert.equal(progression(skill,graph,'damage',1,'').points,0)
 assert.equal(progression(skill,graph,'damage',93,'').points,92)
 for(let n=1;n<=100;n++)assert.equal(stages.filter(([lo,hi])=>n>=lo&&n<=hi).length,1)
})
test('diagnosis ignores blank fields and respects cost overrides',()=>{
 const run=build=>diagnose({build,skill,items:data.items,gear:'',level:35,supports:{}})
 assert.deepEqual(run({goal:75,lifeGoal:400,res0:'',res1:null}).alerts,[])
 const d=run({goal:75,res0:-5,lifeGoal:850,life:600,gem:20,rate:2.5,mana:35,regen:20})
 assert.equal(d.cost,40)
 assert.equal(d.rate,100)
 assert.equal(d.alerts.length,4)
 assert.match(d.alerts[0].desc,/80%p/)
 assert.equal(run({gem:20,cost:0,rate:2}).rate,0)
 assert.equal(run({support:'unknown'}).alerts[0].link,'gem')
})
test('assessment handles item states, differences, requirements and unknowns',()=>{
 const run=(b,a='',level=32)=>assess(b,a,skill,data.items,level)
 assert.ok(equipmentInfo('Rarity: Rare\r\nCorrupted').locked)
 assert.equal(equipmentInfo('요구 사항:\r\n레벨: 55\n아이템 레벨: 84').requires,55)
 assert.equal(equipmentInfo('Requirements:\nLevel: 10').requires,10)
 assert.equal(equipmentInfo('아이템 레벨: 84').requires,0)
 assert.equal(run('미확인').label,'상태 확인 우선')
 assert.equal(run('Rarity: Unique\nQuill Rain').unique.id,'Quill_Rain')
 assert.equal(run('Rarity: Unique\nQuill Rain','',1).label,'보관 후보')
 assert.equal(run('생명력 최대치 +42','생명력 최대치 +30').label,'교체 후보')
 assert.equal(run('생명력 최대치 +42','냉기 저항 +30%').issues.length,1)
 assert.equal(run('화염 저항 +30% (조건)').label,'판단 보류')
 assert.equal(run('Item Class: Boots','Item Class: Bows').label,'부위 확인')
})
test('simulation caps paths and drops conditional modifiers',()=>{
 const p=passiveTotals([{stats:['+5% to all Elemental Resistances','5% reduced Attack Speed','15% increased Damage if you have Killed Recently']}])
 assert.equal(p.values['공격 속도 (%)'],-5)
 assert.equal(p.values['화염 저항 (%)'],5)
 assert.equal(p.unknown.length,1)
 const s=simulate(graph,'','50795',12,['생명력 최대치 +45','생명력 최대치 +25'])
 assert.deepEqual(s.rows.find(r=>r[0]==='투사체 피해 (%)').slice(1),[0,50,50])
 assert.equal(s.rows.find(r=>r[0]==='생명력 최대치')[3],-20)
 assert.equal(simulate(graph,'50795','50795',3,[]).shared,3)
 assert.equal(simulate(graph,null,null,0,[]).rows.length,0)
})
test('crafting budgets and special item stops',()=>{
 const play=(rarity,extra)=>craftPlan({rarity,budget:2,keep:true,...extra}).steps
 assert.deepEqual(play('일반'),['trans','aug'])
 assert.deepEqual(play('일반',{method:'fast'}),['alch'])
 assert.deepEqual(play('마법',{space:true}),['aug','regal'])
 assert.deepEqual(play('희귀',{space:true}),['ex'])
 assert.deepEqual(play('희귀'),[])
 assert.deepEqual(play('일반',{budget:0}),[])
 assert.deepEqual(play('마법',{locked:true}),[])
 assert.deepEqual(play('고유'),[])
})
test('campaign keys stay unique and new descriptions replace unreviewed guidance',()=>{
 assert.equal(acts.length,6)
 const ids=acts.flatMap(x=>x[2].map(y=>y[0]))
 assert.equal(new Set(ids).size,26)
 assert.equal(ids.length,26)
 assert.ok(hasGuide(skill))
 const changed={...skill,unreviewed:true,desc:'바뀐 효과.'}
 assert.ok(!hasGuide(changed))
 assert.equal(steps(changed)[0][1],'바뀐 효과.')
})
