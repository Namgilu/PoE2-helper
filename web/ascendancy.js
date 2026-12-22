import {connect} from './guide.js'
const titles={
 'Deadeye':'데드아이','Pathfinder':'패스파인더','Amazon':'아마존','Spirit Walker':'스피릿 워커','Ritualist':'리추얼리스트',
 'Assassin':'어쌔신','Infiltrator':'인필트레이터','Martial Artist':'마셜 아티스트','Invoker':'인보커','Acolyte of Chayula':'애컬라이트 오브 차율라',
 'Infernalist':'인퍼널리스트','Blood Mage':'블러드 메이지','Lich':'리치','Abyssal Lich':'심연의 리치',
 'Stormweaver':'스톰위버','Chronomancer':'크로노맨서','Disciple of Varashta':'디사이플 오브 바라시타',
 'Titan':'타이탄','Warbringer':'워브링어','Smith of Kitava':'스미스 오브 키타바',
 'Master at Arms':'마스터 앳 암즈','Knight':'나이트','Tactician':'택티션','Witchhunter':'위치헌터',
 'Gemling Legionnaire':'젬링 리저네어','Oracle':'오라클','Shaman':'샤먼'
}
export const ascTitle=a=>titles[a.en]||a.en
export function branches(data,role){
 return Object.entries(data.ascendancies||{}).filter(([,a])=>a.role===role).sort(([a],[b])=>a.localeCompare(b))
}
export const costOf=n=>n.free||n.kind==='start'||n.kind==='option'?0:1
export function ascGraph(a,selected={}){
 // Several conditional nodes occupy the same positions as their placeholders.
 const list=Object.entries(a.nodes),hidden=new Set(),parents={}
 for(const [id,n] of list)for(const v of n.choices||[])parents[v.id]=id
 for(const [id,n] of list){
  const alternatives=n.requires?.filter(x=>parents[x])||[]
  if(!alternatives.length)continue
  if(!alternatives.some(x=>selected[parents[x]]===x))hidden.add(id)
  else for(const [alt,m] of list){
   if(!m.requires&&Math.hypot(m.x-n.x,m.y-n.y)<5)hidden.add(alt)
  }
 }
 const nodes={}
 for(const [id,n] of list)if(!hidden.has(id)){
  const choice=n.choices?.find(o=>o.id===selected[id])
  nodes[id]={...n,out:n.out.filter(k=>!hidden.has(k)),choice}
 }
 return {...connect(nodes,a.start),asc:true,parents}
}
