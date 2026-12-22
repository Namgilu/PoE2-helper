import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {graphFor} from '../web/guide.js'
import {ascGraph} from '../web/ascendancy.js'
import {nodeName,nodeStats} from '../web/tree.js'
import {optimize,hitModel} from '../web/optimizer.js'

const data=JSON.parse(readFileSync('web/data/catalog.json','utf8'))
const skill=data.skills.find(x=>x.id==='Toxic_Domain')
const graph=graphFor(data,'Ranger'),asc=ascGraph(data.ascendancies.Ranger1)
const config={level:90,weapon:'활',points:113,ascPoints:8,phys:100,existing:0,crit:5}
const model=hitModel(skill,config)
const result=await optimize(graph,asc,skill,config)
const best=result.candidates[0]
function table(g,ids){
 const order=new Map([[g.start,'시작점']])
 const rows=['| 순서 | 노드 | 앞에서 연결한 지점 | 판정 |','| ---: | --- | --- | --- |']
 ids.forEach((id,i)=>{
  const n=g.nodes[id],prior=[...g.edges[id]].find(j=>order.has(j))
  if(prior===undefined)throw Error('Disconnected route')
  const v=model.effects(n)
  const impact=v.damage?'피해 증가 '+v.damage+'%p':v.bonus?'치명타 피해 보너스 증가 '+v.bonus+'%p':n.choices?'선택 효과 확인':'연결 또는 보조'
  const text=nodeName(n).replaceAll('|','/')
  rows.push(`| ${i+1} | ${n.kind==='notable'?'**'+text+'**':text} (${id}) | ${order.get(prior)} | ${impact} |`)
  order.set(id,(i+1)+'번')
 })
 return rows.join('\n')
}
const overview=ids=>ids.map(id=>asc.nodes[id]).filter(n=>n.kind==='notable').map(n=>'• '+nodeName(n)+' — '+nodeStats(n).join(' · ')).join('\n\n')
const document=`# 90레벨 데드아이 · 활 · 맹독성 영역

앱의 **패시브 트리 → 전체 포인트 배분 추천 → 90레벨 데드아이 예시**에서 같은 결과를 볼 수 있습니다. 퀘스트 보상을 전부 얻은 경우로 가정합니다. 실제 게임에서 보유한 포인트가 적으면 해당 수치로 다시 계산하세요.

## 이 예시의 기준

- 일반 89점과 [캠페인 보상 24점](https://mgn.gg/poe2/passive-points-calculator)을 한 무기 세트에 배분합니다. 전직 8점은 별도로 배분합니다.
- 기본 공격 피해를 물리 100%로 놓고 기존 피해 증가 0%, 치명타 확률 5%, 기본 치명타 피해 보너스 100%로 계산했습니다.
- [맹독성 영역](https://poe2db.tw/Toxic_Domain)의 꽃 안에서 투사체를 명중시켜 농포를 붙입니다. 서로 같은 중독 누적량에서 농포가 한 번 폭발했을 때를 비교합니다. 투사체 피해 증가는 폭발에 직접 더하지 않았습니다.
- ${result.attempts}회 탐색한 ${result.count}가지 배분 중 이 조건에서 지수가 가장 높았습니다. 몬스터 저항, 실제 장비, 요구 능력치, 중독 누적 속도, 조건부 효과 및 피해 전환은 별도 확인이 필요합니다. 실전 최고 DPS를 보장할 수 없습니다.

| 후보 | 1회 기대 피해 지수 | 유효 피해 증가 | 치명타 피해 보너스 증가 |
| --- | ---: | ---: | ---: |
${result.candidates.slice(0,3).map(x=>`| ${x.label} | ${x.score.toFixed(2)}배 | ${x.damage}%p | ${x.bonus}%p |`).join('\n')}

배분 전을 1로 둔 지수입니다. 피해 우선 배분으로 자주 죽는다면 방어 보완 후보를 먼저 써 보세요.

## 데드아이 전직 8점

${overview(result.extra)}

전직의 투사체 관련 효과는 농포를 붙이는 공격을 보조합니다. 투사체 근접성 전문화의 세부 선택은 주로 싸우는 거리와 효과 설명을 보고 결정하세요.

${table(asc,result.extra)}

## 일반 패시브 113점

굵은 글자는 주요 노드입니다. 같은 이름의 작은 지점은 앞에서 연결한 지점과 앱 지도를 함께 확인하세요. 괄호 안 번호는 [공식 트리](https://github.com/grindinggear/poe2-skilltree-export/tree/${data.meta.revision})의 지점 ID입니다. 연결 순서는 레벨링 중의 최적 순서와 다를 수 있습니다.

${table(graph,best.ids)}
`
mkdirSync('dist',{recursive:true})
writeFileSync('dist/Deadeye90.md',document)

