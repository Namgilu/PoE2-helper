// Advice is separate from the imported game text. Related skill IDs point back to the catalog.
export const roles = {Ranger:'레인저',Huntress:'헌트리스',Warrior:'워리어',Sorceress:'소서리스',
 Witch:'위치',Monk:'몽크',Mercenary:'머서너리',Druid:'드루이드',Duelist:'듀얼리스트',Shadow:'쉐도우'}
const routes = {
 Toxic_Domain:['맹독성 꽃 안에서 투사체로 명중시키기','꽃 안에 있을 때 투사체 공격을 적중시키면 적에게 맹독성 농포가 붙습니다. 같은 적에게 한 번에 한 개만 붙일 수 있어요. 스킬 비용도 늘어나니 마나를 확인하세요.',
 '농포가 붙은 적에게 중독 피해 주기','농포가 붙은 동안 적이 실제로 받는 중독 피해가 클수록 더 일찍, 더 강하게 폭발합니다. 독 폭발 화살처럼 중독을 일으키는 공격과 함께 써 보세요.','Poisonburst_Arrow'],
 Lightning_Arrow:['적이나 벽을 맞히기','화살이 적이나 벽에 맞으면 주변 적을 향해 번개 광선이 뻗어요. 화살 자체는 연쇄하지 않고 광선이 연쇄합니다.',
 '보스 발밑에 피뢰침 깔기','피뢰침을 먼저 꽂고 번개 화살을 쏘세요. 광선이 피뢰침에 연쇄되면 추가 폭발이 일어나요. 피뢰침은 기본 발사에 필요하지 않아요.','Lightning_Rod'],
 Lightning_Rod:['적이 머무를 곳에 설치하기','첫 폭발 후에도 피뢰침은 바닥에 남습니다. 움직이는 적의 진행 방향을 노리세요.',
 '연쇄 번개로 다시 터뜨리기','번개 화살의 광선이 피뢰침에 연쇄되면 다시 폭발해요. 번개 화살은 폭발까지 걸리는 시간도 줄여 줍니다.','Lightning_Arrow'],
 Spark:['여러 방향으로 투사체 보내기','불꽃이 움직이다가 적을 맞히거나 시간이 지나면 사라져요. 적이 모여 있는 곳에서 써 보세요.',
 '냉기 주입으로 발사 방식 바꾸기','서리 폭탄이 터지면 냉기 주입이 남아요. 전기불꽃은 이를 소모해 여러 발을 원형으로 발사할 수 있어요.','Frost_Bomb'],
 Frost_Bomb:['적이 머무를 위치에 시전하기','맥동할 때 주변 적에게 원소 노출을 겁니다. 적이 이동할 방향을 예상하세요.','폭발한 뒤 냉기 주입 쓰기','마지막 폭발이 냉기 주입을 남기면 전기불꽃으로 소모해 보세요.','Spark'],
 Ice_Nova:['가까운 적 밀어내기','주변에 얼음 파동을 보내요. 적과의 거리에 따라 밀어내는 정도가 달라져요.','서리 구체로 중심 옮기기','서리 구체를 먼저 발사하고 구체 근처를 겨냥해 얼음 폭발을 시전하세요. 먼 곳에도 파동을 만들 수 있어요.','Frostbolt'],
 Frostbolt:['관통과 냉각 활용하기','느리게 날아가면서 적을 관통해요. 벽에 부딪히면 폭발합니다.','구체 위치에서 파동 만들기','구체가 적 가까이에 있을 때 그 주변에 얼음 폭발을 시전해 보세요.','Ice_Nova'],
 Flame_Wall:['적 앞에 벽 세우기','벽 안에 들어온 적을 점화합니다. 적과 나 사이에 벽을 세워 보세요.','투사체를 벽 너머로 쏘기','아군이나 내 투사체가 벽을 통과하면 화염 피해가 추가돼요. 번개 주입이 있으면 번개 피해도 더할 수 있어요.'],
 Falling_Thunder:['정면에 적을 모으기','육척봉으로 전방을 부채꼴로 내려칩니다.','권능 충전으로 번개 투사체 발사하기','살상 장법으로 생명력이 낮은 적을 처치해 권능 충전을 모으세요. 떨어지는 천둥이 이를 소모해 앞쪽으로 투사체를 쏩니다.','Killing_Palm'],
 Glacial_Cascade:['마지막 쐐기의 거리 익히기','균열 끝에 큰 쐐기가 생깁니다. 적이 그 끝에 오도록 거리를 조절하세요.','동결을 소모해 큰 피해 주기','동결된 적에게 마지막 쐐기를 맞히세요. 동결이 소모되며 큰 피해를 줍니다. 얼음 결정도 터뜨릴 수 있어요.'],
 Boneshatter:['기절 준비 완료 표시 기다리기','다른 공격으로 기절을 쌓은 뒤 대상에게 기절 준비 완료 표시가 뜨면 뼈 박살로 타격하세요.','강력 기절로 충격파 만들기','이 타격으로 강력 기절을 유발하면 주변에 충격파가 퍼지고 인내 충전을 얻습니다. 이미 강력 기절한 적과 구분하세요.'],
 Earthquake:['적 아래에 요철 지대 만들기','적이 오래 머무는 위치를 내려쳐 감속 지대를 만듭니다.','여진까지 적을 범위에 두기','기폭 시간이 지나면 여진이 터집니다. 지대의 개수가 한도에 닿으면 추가로 생기지 않아요.'],
 Rolling_Slam:['첫 타의 밀어내기 활용하기','첫 강타는 적을 기절시키고 밀어냅니다. 벽이나 뒤따라오는 적의 위치도 확인하세요.','두 번째 강타까지 맞히기','앞으로 전진하며 더 강한 두 번째 타격을 합니다. 이동할 경로 안에 적이 남도록 겨냥하세요.'],
 Contagion:['먼저 쓰러질 적 고르기','적 무리에서 생명력이 낮은 대상에게 먼저 전염을 겁니다.','지속 피해를 함께 퍼뜨리기','같은 적에게 정수 흡수를 맞혀 보세요. 전염이 유지되는 동안 그 적이 죽으면 주변으로 지속 카오스 피해가 퍼져요.','Essence_Drain'],
 Essence_Drain:['투사체를 정확히 맞히기','명중한 적에게 지속 카오스 피해를 줍니다. 명중 피해와 지속 피해를 구분하세요.','전염으로 주변에 퍼뜨리기','전염을 걸어 둔 적에게 적중시키고 효과가 끝나기 전에 처치해 보세요.','Contagion'],
 Fragmentation_Rounds:['영구 결빙 볼트로 동결 노리기','먼저 적을 동결시키거나 얼음 결정을 준비하세요. 냉각과 동결은 달라요.','파편 탄환으로 바꿔 쏘기','동결된 적을 맞히면 동결이 소모되면서 파편 폭발이 일어나요. 얼음 결정도 폭발시킬 수 있어요.','Permafrost_Bolts'],
 Lightning_Spear:['적 무리의 앞쪽을 맞히기','첫 창이 적을 맞히면 주변의 여러 적에게 벼락 투사체가 날아갑니다.','격분 충전으로 주 창 나누기','격분 충전이 있다면 소모해 명중 지점에서 창을 여러 개로 나눕니다. 나뉜 창도 각각 폭발해요.'],
 Charged_Slash:['전방에 감전 유발하기','베기로 적을 맞혀 감전을 유발하고 매장된 칼날을 충전합니다.','준비 태세에서 공격하기','준비 태세를 취하고 사용하면 회전 베기로 바뀌어 연쇄되는 전기 투사체를 만듭니다.'],
 Furious_Slam:['곰으로 변해 지면 강타하기','전방에 적을 두고 두 충격파의 범위를 확인하세요.','격노를 모아 더 크게 강타하기','격노를 소모하면 더 큰 충격파와 요철 지대를 만들 수 있어요.'],
 Freezing_Trap:['덫이 발동할 지점 정하기','덫에서 처음 얼음이 터지고 작은 폭발들이 이어집니다. 적이 머무는 길목을 노리세요.','꿰뚫기를 추출해 파편 만들기','대상에게 꿰뚫기가 남아 있어야 추출해서 얼음 파편을 발동시킬 수 있어요.'],
 Skeletal_Sniper:['해골 저격수 활성화하기','젬을 활성화하고 원거리 해골이 소환되는지 확인하세요.','명령으로 가스 화살 쓰기','평소 공격과 명령 스킬은 다릅니다. 적이 모이면 저격수에게 명령을 내려 가스 화살을 쏘게 하세요.'],
 Ice_Strike:['가까이서 연속 타격하기','세 번을 빠르게 이어서 쓸 수 있도록 적의 공격이 끝난 순간을 노리세요.','세 번째 공격까지 이어 가기','세 번째 공격은 느려지는 대신 강해져요. 위험한 공격이 오면 회피를 우선하세요.'],
 Gas_Arrow:['가스 구름에 적 붙잡기','구름 안의 적에게 괴사성 중독을 유발합니다. 적이 머무를 곳에 쏘세요.','기폭 스킬로 불붙이기','구름에 기폭 스킬을 맞히면 화염 폭발이 일어납니다. 중독과 폭발 중 무엇을 강화할지 먼저 정하세요.']
}
export const starterIds=Object.keys(routes)
export function hasGuide(s,index){
 const r=routes[s.id]
 return !!r&&!s.unreviewed&&(!r[4]||!index||(!!index[r[4]]&&!index[r[4]].unreviewed))
}
export function steps(s,index) {
 const r=hasGuide(s,index)&&routes[s.id]
 if(r) return [[r[0],r[1]],[r[2],r[3],r[4]]]
 const sentences=s.desc.replace(/\.\s+/g,'.\n').split('\n')
 const result=[['기본 동작 확인하기',sentences.shift()]]
 if(sentences.length) result.push(['추가 효과와 조건 읽기',sentences.join(' ')])
 else result.push(['다음으로 확인할 조건','별도 강화 조건이 이 설명에 명시되지 않았어요. 젬 상세에서 사용 장비와 소모 자원을 먼저 확인하세요.'])
 return result
}
export function category(s) {
 if(s.id==='Toxic_Domain'&&!s.unreviewed)return '공격'
 if(s.tags.includes('소환수')&&!s.tags.includes('공격'))return '소환수'
 if(s.tags.some(x=>['징표','함성','저주','버프','토템'].includes(x)))return '보조 효과'
 return s.tags.find(x=>['공격','주문'].includes(x))||'기타'
}
const bases={활:'활',석궁:'쇠뇌',육척봉:'육척봉',철퇴:'양손 철퇴',검:'한손 검',창:'창',원시:'부적','단검 및 덫':'단검'}
export function equipment(s,items) {
 const type=category(s), group=s.groups[0], has=t=>s.tags.includes(t)
 let kind,focus,why,unique,caution
 if(type==='소환수'){
  kind='셉터';focus='소환수 관련 옵션 · 정신력';why='소환수에게 적용된다고 적힌 옵션을 찾아보세요. 유지형 스킬은 남은 정신력도 확인하세요.'
 }else if(type==='주문'&&!has('덫')){
  kind='마법봉';focus='주문 스킬 레벨 · 시전 속도';why='주문 레벨을 올린 뒤에도 마나가 충분한지 확인하세요. 공격 전용 피해는 주문에 적용되지 않아요.'
  unique='Lifesprig';caution='주문 레벨과 시전 속도를 함께 볼 수 있어요. 소모 마나도 비교하세요.'
 }else if(type==='공격'){
  kind=has('덫')?'덫':bases[group]
  focus='무기 피해 · 공격 속도';why='무기 상단의 피해 범위와 초당 공격 횟수를 함께 비교하세요. 명중이 자주 빗나가면 정확도도 살펴보세요.'
  if(s.id==='Toxic_Domain'){
   focus='물리 피해 · 중독 보조 · 명중'
   why='맹독성 영역을 발동시킬 투사체 공격과 농포 폭발을 구분하세요. 무기 피해를 확인하고, 적에게 중독 피해를 지속해서 줄 수 있는지도 살펴보세요.'
  }else if(kind==='활'){
   unique='Quill_Rain';caution='공격 속도는 100% 증가하지만 공격 피해는 40% 감폭돼요. 한 발 피해와 마나 소모를 비교하세요.'
  }else if(kind==='양손 철퇴'&&has('강타')){
   unique='Hrimnors_Hymn';caution='직접 사용하는 강타의 추가 여진과 양손 무기 요구 사항을 확인하세요.'
  }else if(kind==='쇠뇌'&&has('탄약')){
   unique='Rampart_Raptor';caution='장전 직후의 탄약 절약과 재장전 속도 감소를 함께 비교하세요.'
  }
  if(has('덫')||has('형태 변환')||s.groups.length>1) {
   focus='장착 조건 · 피해 종류';why='새기기 분류는 장착 조건과 다를 수 있어요. 젬 상세에서 쓸 수 있는 무기와 피해가 적용되는 부분을 대조하세요.'
   unique=null
  }
 }
 if(!kind){kind='장화';focus='이동 속도 · 생명력 · 저항';why='이 스킬에는 범용 생존 장비부터 제안해요. 자주 맞는다면 이동 속도와 부족한 저항을 확인하세요.'}
 return {kind,focus,why,unique:items.find(i=>i.id===unique&&!i.unreviewed&&!s.unreviewed),caution,
  base:items.find(i=>i.group===kind&&!i.type&&!i.req)||items.find(i=>i.group===kind&&!i.type)}
}

export function graphFor(data,role) {
 const {start,changes}=data.roles[role]
 const nodes={}
 for(const [id,n] of Object.entries(data.nodes)){
  nodes[id]=changes[id]?{...n,name:null,ko:null,slug:null,...changes[id]}:n
 }
 return connect(nodes,start)
}
export function connect(nodes,start){
 const edges=Object.fromEntries(Object.entries(nodes).map(([id,n])=>[id,new Set(n.out)]))
 for(const [id,n] of Object.entries(nodes))for(const to of n.out)edges[to].add(id)
 // Other class starts and keystones cannot be shortcuts through the graph.
 const queue=[start],prev={[start]:null},dist={[start]:0}
 for(let i=0;i<queue.length;i++){
  const id=queue[i]
  if(nodes[id].kind==='key')continue
  for(const to of edges[id]){
   if(to in prev||nodes[to].kind==='start')continue
   queue.push(to);prev[to]=id;dist[to]=dist[id]+1
  }
 }
 function path(id){
  if(!(id in prev))return []
  const route=[]
  for(let p=id;p;p=prev[p])route.push(p)
  return route.reverse()
 }
 return {nodes,edges,start,path,dist}
}
export function targets(s,graph,concern='damage'){
 const tag=t=>s.tags.includes(t),type=category(s)
 const pool=[]
 const add=(ids,reason)=>ids.forEach(id=>pool.push({id:String(id),reason}))
 if(type==='소환수')add([48565,23078,30523,14945,31175],'소환수')
 if(tag('저주'))add([16499,50485],'저주')
 if(tag('징표'))add([63830],'징표')
 if(tag('함성'))add([6514],'함성')
 if(type==='공격'){
  if(s.groups.length===1&&s.groups[0]==='활')add([33542],'활')
  if(s.groups.length===1&&s.groups[0]==='창')add([13895],'창')
  if(tag('근접'))add([36931,7604,34308],'근접')
  if(!tag('덫'))add([40166,42177,9535],'공격 속도')
 }
 if(type==='주문'&&!tag('덫'))add([17254,16466,14934,36302],'시전 속도')
 if(['공격','주문'].includes(type)){
  if(tag('투사체')&&!['Essence_Drain','Gas_Arrow'].includes(s.id)){
   if(type==='주문')add([2335],'투사체 주문')
   add([50795,26107],'투사체')
  }
  if(tag('번개'))add([28975],'번개')
  if(tag('카오스'))add([2138,3492],'카오스')
  if(tag('냉기'))add([32683],'냉기')
  if(tag('화염')||tag('번개')||tag('냉기'))add([58016],'원소')
 }
 const sort=xs=>xs.filter(x=>graph.dist[x.id]&&graph.nodes[x.id].ko&&!graph.nodes[x.id].unreviewed).sort((a,b)=>graph.dist[a.id]-graph.dist[b.id])
 const active=sort(pool)
 add([62237,35743,18157,30562,116,2254,19236,13489],'방어')
 add([16790,34300,94,26447,24120],'마나')
 const general=sort(pool.filter(x=>['방어','마나'].includes(x.reason)))
 if(concern==='survival'||concern==='mana'){
  return general.filter(x=>x.reason===(concern==='mana'?'마나':'방어')).slice(0,3)
 }
 const specific=active.filter(x=>!['시전 속도','공격 속도'].includes(x.reason))
 const first=specific[0]||active[0]
 const second=active.find(x=>x.reason!==first?.reason)||active[1]
 return [first,second,...general].filter(Boolean).slice(0,3)
}

export const stats=['생명력 최대치','마나 최대치','화염 저항','냉기 저항','번개 저항','카오스 저항','이동 속도','공격 속도','시전 속도']
export function parseItem(text){
 const values={},matched=[],unknown=[]
 const plus=(key,n)=>{values[key]=(values[key]??0)+Number(n)}
 const res={화염:2,냉기:3,번개:4,카오스:5,fire:2,cold:3,lightning:4,chaos:5}
 const speed={이동:6,공격:7,시전:8,movement:6,attack:7,cast:8}
 for(const original of text.split(/\r?\n/)){
  const line=original.toLowerCase().replace(/\s*\((?:implicit|crafted|enchant|고정|제작)\)$/,'').replace(/\s+/g,' ').trim()
  if(!line||/^-+$/.test(line))continue
  let m
  if((m=line.match(/^(?:최대 )?(생명력|마나)(?: 최대치)?\s*([+-]\d+)$/)))plus(m[1]==='생명력'?0:1,m[2])
  else if((m=line.match(/^([+-]\d+) to maximum (life|mana)$/)))plus(m[2]==='life'?0:1,m[1])
  else if((m=line.match(/^(화염|냉기|번개|카오스) 저항\s*([+-]\d+)%$/)))plus(res[m[1]],m[2])
  else if((m=line.match(/^([+-]\d+)% to (fire|cold|lightning|chaos) resistance$/)))plus(res[m[2]],m[1])
  else if((m=line.match(/^모든 원소 저항\s*([+-]\d+)%$/)||line.match(/^([+-]\d+)% to all elemental resistances$/)))for(const k of [2,3,4])plus(k,m[1])
  else if((m=line.match(/^(이동|공격|시전) 속도 (\d+)% (증가|감소)$/)))plus(speed[m[1]],m[2]*(m[3]==='감소'?-1:1))
  else if((m=line.match(/^(\d+)% (increased|reduced) (movement|attack|cast) speed$/)))plus(speed[m[3]],m[1]*(m[2]==='reduced'?-1:1))
  else {unknown.push(original.trim());continue}
  matched.push(original.trim())
 }
 return {values,matched,unknown}
}
export function physicalDPS(text){
 const damage=text.match(/^(?:physical damage|물리 피해)\s*:\s*(\d+)\s*[-~–—]\s*(\d+)/im)
 const speed=text.match(/^(?:attacks per second|초당 공격 횟수)\s*:\s*(\d+(?:\.\d+)?)/im)
 if(!speed||!damage||+damage[1]>+damage[2])return null
 const n=(+damage[1]+ +damage[2])*+speed[1]/2
 return Number.isFinite(n)?Math.round(n*10)/10:null
}
