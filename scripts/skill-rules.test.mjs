import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {analyzeSkill} from '../web/skill-rules.js'
import {graphFor} from '../web/guide.js'
import {ascGraph} from '../web/ascendancy.js'
import {allow} from '../web/optimizer.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const skills=new Map(data.skills.map(s=>[s.id,s]))
const ranger=(id,focus)=>analyzeSkill(data,id,'Ranger','Ranger1',{focus})
const ids=rows=>rows.map(row=>row.id)
const detail=analysis=>analysis.conditions.map(c=>c.text).join(' ')

function checkRecommendations(graph,rows,label){
 assert.equal(new Set(ids(rows)).size,rows.length,label)
 for(const {id,evidence,reason} of rows){
  assert.match(id,/^\d+$/,label)
  assert.ok(reason.length&&graph.dist[id]>0,label)
  assert.ok(graph.nodes[id].stats.includes(evidence),label)
  for(const key of graph.path(id).slice(1))assert.ok(allow(graph.nodes[key]),label)
 }
}

test('all bundled skills and ascendancies resolve to current, reachable nodes and source text',()=>{
 const graphs=new Map(Object.keys(data.roles).map(role=>[role,graphFor(data,role)]))
 for(const [branch,tree] of Object.entries(data.ascendancies)){
  const asc=ascGraph(tree)
  for(const skill of data.skills){
   const label=skill.id+' / '+branch
   const a=analyzeSkill(data,skill,tree.role,branch)
   assert.ok(a.overview&&a.mechanics.length&&a.conditions.length,label)
   for(const {title,text,evidence} of a.conditions) {
    assert.ok(title&&text&&evidence,label)
    assert.ok(skill.desc.includes(evidence)||skill.facts?.includes(evidence)||
     (skill.costs?.['정신력 점유']&&evidence.includes('기본 정신력 점유')),label)
   }
   assert.equal(new Set(ids(a.related)).size,a.related.length,label)
   for(const {id,reason,evidence} of a.related){
    assert.ok(id!==skill.id&&reason&&skills.has(id),label)
    assert.equal(evidence,skills.get(id).desc,label)
   }
   assert.ok(a.passives.length>=3&&a.passives.length<=5,label)
   assert.ok(a.ascendancies.length>=1&&a.ascendancies.length<=2,label)
   checkRecommendations(graphs.get(tree.role),a.passives,label)
   checkRecommendations(asc,a.ascendancies,label)
  }
 }
})

test('Spiral Volley separates charge spending, single target limit, and chance-based Deadeye bonuses',()=>{
 const a=ranger('Spiral_Volley')
 assert.ok(a.mechanics.includes('격분 충전 소모'))
 assert.ok(!a.mechanics.includes('격분 충전 획득'))
 assert.match(detail(a),/하나당 피해 60%/)
 assert.match(detail(a),/소모한 경우 피해 100%/)
 assert.match(detail(a),/하나당 2회 연쇄/)
 assert.match(a.warnings.join(' '),/한 번만/)
 assert.equal(a.related[0].id,'Snipers_Mark')
 assert.match(a.related[0].reason,/치명타/)
 assert.ok(ids(a.passives).includes('21537'))
 assert.ok(ids(a.passives).includes('40270'))
 assert.deepEqual(ids(a.ascendancies),['23508','37336'])
 assert.match(a.ascendancies[0].reason,/확률/)
 const mark=ranger('Snipers_Mark')
 assert.ok(mark.mechanics.includes('격분 충전 획득'))
 assert.ok(!mark.mechanics.includes('격분 충전 소모'))
 assert.ok(!ids(mark.ascendancies).includes('23508'))
})

test('power charges cannot be generated during Flicker Strike, and boss tips avoid kill triggers',()=>{
 const a=analyzeSkill(data,'Flicker_Strike','Monk','Monk1',{focus:'boss'})
 assert.ok(a.mechanics.includes('권능 충전 소모'))
 assert.ok(!a.mechanics.includes('권능 충전 획득'))
 assert.match(detail(a),/사용 중에는 권능 충전을 얻을 수 없/)
 assert.ok(ids(a.related).includes('Siphoning_Strike'))
 assert.ok(!ids(a.related).includes('Killing_Palm'))
 assert.ok(ids(a.passives).includes('9444'))
 assert.ok(ranger('Siphoning_Strike').mechanics.includes('권능 충전 획득'))
})

test('detonators, infusions, armour break, combos and minions retain their own prerequisites',()=>{
 for(const [skill,partner] of [
  ['Gas_Arrow','Detonating_Arrow'],['Lightning_Arrow','Lightning_Rod'],['Spark','Frost_Bomb'],
  ['High_Velocity_Rounds','Armour_Piercing_Rounds'],['Shockwave_Totem','Earthquake'],
  ['Toxic_Domain','Poisonburst_Arrow'],['Tempest_Bell','Tempest_Flurry']
 ])assert.ok(ids(ranger(skill).related).includes(partner),skill)
 assert.match(detail(ranger('Tempest_Bell')),/연계 4회/)
 assert.match(ranger('Shockchain_Arrow').warnings.join(' '),/감전과 전기 처형/)
 const toxic=ranger('Toxic_Domain')
 assert.match(detail(toxic),/최대 300%/)
 assert.ok(!toxic.passives.some(p=>/Projectile Damage/.test(p.evidence)))
 assert.ok(!toxic.mechanics.includes('시신'))
 const minion=ranger('Skeletal_Sniper')
 assert.match(detail(minion),/정신력/)
 assert.ok(minion.passives.every(p=>/Minion|Spirit Reservation/.test(p.evidence)))
})

test('unknown or modified data cannot reuse previous skill guides, links, stats or branches',()=>{
 const old=skills.get('Spiral_Volley')
 const changed={...old,unreviewed:true,desc:'화살을 쏩니다.',facts:[]}
 const patch={...data,skills:data.skills.map(s=>s===old?changed:s),
  nodes:{...data.nodes,21537:{...data.nodes[21537],unreviewed:true}}}
 const a=analyzeSkill(patch,old,'Ranger','Ranger1')
 assert.equal(a.overview,changed.desc)
 assert.ok(!a.mechanics.includes('격분 충전'))
 assert.doesNotMatch(detail(a),/격분 충전|60%|100%/)
 assert.ok(!ids(a.passives).includes('21537'))
 assert.deepEqual(a.related,[])
 assert.match(a.warnings.join(' '),/변경/)
 assert.match(a.warnings.join(' '),/세부 효과/)
 assert.deepEqual(analyzeSkill(data,'Spiral_Volley','Ranger','Monk1').ascendancies,[])
 assert.deepEqual(analyzeSkill(data,'Spiral_Volley','Ranger').ascendancies,[])
 assert.deepEqual(analyzeSkill(data,'missing','Ranger').passives,[])
 assert.ok(ranger('Spiral_Volley').mechanics.includes('격분 충전 소모'))
})

test('negative conditions and effects from another skill are never promoted to direct damage bonuses',()=>{
 for(const [id,excluded] of [
  ['Boneshatter',/Stun Buildup/],
  ['Wing_Blast',/Stun Buildup/],
  ['Explosive_Shot',/Ignite Magnitude/],
  ['Elemental_Sundering',/Ignite Magnitude|Freeze Buildup|chance to Shock/],
  ['Frost_Darts',/Freeze Buildup|Magnitude of Chill/],
  ['Blade_Vortex',/increased Impale Magnitude/],
  ['Skeletal_Cleric',/Minions deal/],
  ['Contagion',/Poison|Area Damage/]
 ])assert.ok(!ranger(id).passives.some(p=>excluded.test(p.evidence)),id)
 assert.match(detail(ranger('Boneshatter')),/기절을 축적하지 못/)
 assert.match(detail(ranger('Barrage')),/50% 감폭/)
 assert.ok(!ranger('Barrage').mechanics.includes('시신'))
 assert.match(detail(ranger('Contagion')),/주문 피해 속성/)
 assert.match(detail(ranger('Tornado_Shot')),/투사체 피해 속성/)
 assert.match(detail(ranger('Gladiators_Prowess')),/가능하면 격분 충전을 소모/)
 assert.match(detail(ranger('Lightning_Conduit')),/감전 효과 5%당 명중 피해 10%/)
 assert.ok(ranger('Spiral_Volley','survival').passives.some(p=>/maximum Life/i.test(p.evidence)))
})

test('separate catalog revisions invalidate a changed partner and a changed passive even if the main skill is unchanged',()=>{
 const patch={...data,skills:data.skills.map(s=>s.id==='Snipers_Mark'?{...s,unreviewed:true}:s),
  nodes:{...data.nodes,21537:{...data.nodes[21537],unreviewed:true}}}
 const a=analyzeSkill(patch,'Spiral_Volley','Ranger','Ranger1')
 assert.ok(!ids(a.related).includes('Snipers_Mark'))
 assert.ok(!ids(a.passives).includes('21537'))
 assert.ok(ids(ranger('Spiral_Volley').passives).includes('21537'))
})

test('a new skill with partial, level-specific or unrelated text receives no invented triggers',()=>{
 const skill={...skills.get('Spiral_Volley'),id:'New_Skill',name:'새 젬',desc:'투사체 한 발을 발사합니다.',
  tags:['공격','투사체'],facts:['ShieldChargePlayer · 젬 20레벨 예시 · 60% more Damage per Frenzy Charge Consumed']}
 const a=analyzeSkill({...data,skills:[skill]},skill,'Ranger')
 assert.equal(a.overview,skill.desc)
 assert.deepEqual(a.related,[])
 assert.deepEqual(a.mechanics,skill.tags)
 assert.doesNotMatch(detail(a),/충전|60%/)
})
