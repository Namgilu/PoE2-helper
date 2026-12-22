import {graphFor} from './guide.js'
import {ascGraph} from './ascendancy.js'

// This built-in lesson is separate from provider responses and the user's
// character. Only use the lesson while its cited effects still match the data.
const normal=[
 ['21537','Fervour','+1 to Maximum Frenzy Charges','충전을 꾸준히 얻을 수 있다면 한 번에 소모할 수 있는 최대치를 늘립니다.'],
 ['24344',"Viridi's Will",'Skills that have consumed a Frenzy Charge Gain 15% of Damage as Extra Lightning Damage','격분 충전을 소모한 사격에 추가 번개 피해를 줍니다.'],
 ['40270','Frenetic',"35% increased Damage if you've consumed a Frenzy Charge in the past 8 seconds",'격분 충전을 소모한 뒤 8초 안에 이어지는 공격의 피해를 높입니다.']
]
const deadeye=[
 ['23508','Thrilling Chase','Benefits from consuming Frenzy Charges for your Skills have 50% chance to be doubled','충전 소모 효과가 확률적으로 두 배가 됩니다. 매번 발동하지는 않아요.'],
 ['37336','Avidity','50% chance when you gain a Frenzy Charge to gain an additional Frenzy Charge','충전을 얻을 때 한 개를 더 얻을 기회가 생깁니다. 먼저 충전을 얻을 수단이 필요해요.']
]
function compatible(g,rows){
 return rows.every(([id,name,stat])=>{
  const n=g.nodes[id]
  return g.dist[id]>0&&n.kind==='notable'&&!n.hidden&&!n.requires?.length&&n.en===name&&n.stats.length===1&&n.stats[0]===stat
 })
}
export function volleyExample(data){
 const skill=data.skills.find(s=>s.id==='Spiral_Volley')
 const mark=data.skills.find(s=>s.id==='Snipers_Mark')
 const branch=data.ascendancies.Ranger1
 if(!skill?.groups.includes('활')||!mark||skill.unreviewed||mark.unreviewed||
    !data.roles.Ranger||branch?.role!=='Ranger'||branch.en!=='Deadeye')return null
 if(!['Fires 25 Arrows','Chains 2 times per Frenzy Charge Consumed',
  '60% more Damage per Frenzy Charge Consumed','100% more Damage if a Frenzy Charge was Consumed'
 ].every(line=>skill.facts?.includes(line))||!skill.desc.includes('한 번씩만 명중')||
    !mark.desc.includes('치명타')||!mark.desc.includes('격분 충전'))return null
 const graph=graphFor(data,'Ranger')
 if(!compatible(graph,normal)||!compatible(ascGraph(branch),deadeye))return null
 const report={
  trigger:'저격수의 징표를 걸고 치명타를 명중시켜 격분 충전을 얻으세요. 그다음 나선 사격 공세로 충전을 소모하세요.',
  effect:'격분 충전을 소모하면 피해가 100% 증폭됩니다. 소모한 충전 하나당 피해 60% 증폭과 연쇄 2회 효과도 있어요.',
  caution:'화살 25개를 발사해도 같은 대상에게는 한 번만 명중합니다. 보스전에서는 다음 사격 전에 충전을 다시 얻을 수 있는지 확인하세요.',
  passives:normal.map(([id,,,reason])=>({id,reason})),
  ascendancies:deadeye.map(([id,,,reason])=>({id:'Ranger1/'+id,reason})),
  related:[{id:mark.id,reason:'징표가 치명타로 소모되면 격분 충전을 얻습니다. 징표를 거는 것만으로는 충전되지 않아요.'}]
 }
 return {data,skill,graph,profile:{skill:skill.id,role:'Ranger',level:90},target:null,concern:'damage',
  demo:true,open:true,report,evidence:{related:[mark]}}
}
