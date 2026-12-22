import {costOf} from './ascendancy.js'

// An estimate for one successful hit. Do not apply projectile or poison bonuses
// directly to the delayed Toxic Pustule attack.
export function hitModel(skill,config){
 const t=new Set(skill.tags), toxic=skill.id==='Toxic_Domain',attack=t.has('공격'),spell=t.has('주문')&&!attack
 if(skill.unreviewed||(!attack&&!spell)||(!toxic&&['버프','징표','저주','소환수','토템','함성'].some(x=>t.has(x))))return null
 const inc=new Map([['Damage',1]])
 if(attack)inc.set('Attack Damage',1)
 if(spell)inc.set('Spell Damage',1)
 if(t.has('근접'))inc.set('Melee Damage',1)
 if(t.has('투사체')&&!toxic)inc.set('Projectile Damage',1)
 if(t.has('효과 범위')){
  inc.set('Area Damage',1)
  if(attack)inc.set('Attack Area Damage',1)
  if(spell)inc.set('Spell Area Damage',1)
 }
 const weapon={'활':'Bows','석궁':'Crossbows','검':'Swords','창':'Spears','철퇴':'Maces','육척봉':'Quarterstaves'}[config.weapon]
 if(attack&&weapon)inc.set('Damage with '+weapon,1)
 const elements={'물리':'Physical','카오스':'Chaos','화염':'Fire','냉기':'Cold','번개':'Lightning'}
 const kinds=Object.keys(elements).filter(k=>t.has(k))
 if(attack&&!kinds.length)kinds.push('물리')
 const weights={}
 for(const k of kinds){
  const weight=toxic?(k==='물리'?config.phys/100:1-config.phys/100):1/kinds.length
  weights[k]=Math.round(weight*100)
  inc.set(elements[k]+' Damage',weight)
  if(attack)inc.set('Attack '+elements[k]+' Damage',weight)
 }
 const ele=['화염','냉기','번개'].reduce((v,k)=>v+(inc.get(elements[k]+' Damage')||0),0)
 if(ele)inc.set('Elemental Damage',ele)
 const crit=new Set(['Critical Damage Bonus'])
 if(attack)crit.add('Critical Damage Bonus for Attack Damage')
 if(spell)crit.add('Critical Spell Damage Bonus')
 if(attack&&weapon)crit.add('Critical Damage Bonus with '+weapon)
 function effects(n){
  let damage=0,bonus=0,utility=0,protection=0
  const lines=[]
  for(const text of n.stats){
   const m=text.match(/^(\d+(?:\.\d+)?)% (increased|reduced) (.+)$/)
   if(!m)continue
   const v=Number(m[1])*(m[2]==='reduced'?-1:1),stat=m[3]
   if(inc.get(stat)){damage+=v*inc.get(stat);lines.push(text)}
   else if(crit.has(stat)){bonus+=v;lines.push(text)}
   else if(['Skill Speed',attack?'Attack Speed':'Cast Speed',...(attack&&weapon?['Attack Speed with '+weapon]:[])].includes(stat))utility+=v
   else if(toxic&&stat==='Magnitude of Poison you inflict')utility+=v
   else if(['Evasion Rating','Armour','maximum Energy Shield','maximum Life','Armour and Evasion Rating'].includes(stat))protection+=v
  }
  return {damage,bonus,utility,protection,lines}
 }
 const score=(d,b)=>(1+d/(100+config.existing))*(1+config.crit/100*(1+b/100))/(1+config.crit/100)
 return {effects,score,toxic,weights}
}

// A minion, mark, warcry or other enabler has no common unit of hit damage.
// Compare connected plans by *matching nodes* instead of assigning it a DPS.
const families=[
 ['소환수',/\bMinions?\b|\bCompanions?\b/i],
 ['토템',/\bTotems?\b|\bBallistas?\b/i],
 ['함성',/\bWarcr(?:y|ies)\b|Empowered Attacks/i],
 ['저주',/\bCurse Skills?\b|\bCurses? (?:you|on Enemies)|your Curses?|Enemies you Curse/i],
 ['징표',/\bMark Skills?|your Marks?|Marked Enemies/i],
 ['오라',/\bAura(?:s| Buffs)?\b/i],
 ['버프',/Skill Effect Duration|Cooldown Recovery|Buffs? on you/i]
]
export function allocationModel(skill,config){
 const hit=hitModel(skill,config)
 if(hit)return hit
 const tags=new Set(skill.tags)
 const matched=families.filter(([tag])=>tags.has(tag))
 const patterns=matched.length?matched.slice(0,1).map(x=>x[1]):[/Cooldown Recovery|Skill Effect Duration/i]
 if(tags.has('지속시간'))patterns.push(/Skill Effect Duration/i)
 if(tags.has('유지형'))patterns.push(/increased Spirit|Reservation Efficiency/i)
 if(tags.has('효과 범위')&&!tags.has('소환수'))patterns.push(/increased Area of Effect$/i)
 if(skill.groups.includes('석궁'))patterns.push(/Reload Speed/i)
 if(skill.groups.includes('활'))patterns.push(/Attack Speed with Bows/i)
 const defence=/increased (?:maximum (?:Life|Energy Shield)|Armour(?: and Evasion Rating)?|Evasion Rating|Block chance)$/i
 const other=/increased (?:Mana Regeneration Rate|maximum Mana|Skill Speed)$|reduced Mana Cost of Skills$/i
 function effects(n){
  const lines=n.stats.filter(s=>!/(?:reduced (?!Mana Cost)|\bless\b|cannot |on you expire|do not |have no |against you|on you from)/i.test(s))
  const linked=lines.filter(line=>patterns.some(pattern=>pattern.test(line)))
  const support=lines.some(s=>other.test(s)),protect=lines.some(s=>defence.test(s))
  return {damage:linked.length?1:0,bonus:0,utility:support?1:0,protection:protect?1:0,lines:linked}
 }
 return {effects,score:d=>d/10,toxic:false,weights:{},indirect:true,category:matched[0]?.[0]||'스킬 보완'}
}
export function validOrder(g,ids,budget,asc=false){
 const done=new Set([g.start])
 let spent=0
 for(const id of ids){
  if(done.has(id)||!Object.hasOwn(g.dist,id)||![...g.edges[id]].some(prev=>done.has(prev)))return false
  const n=g.nodes[id]
  if(['start','key','option'].includes(n.kind)||n.requires?.length||n.hidden)return false
  done.add(id);spent+=asc?costOf(n):1
 }
 return spent===budget
}
function drawback(line){
 if(/Skeletal Minions you would create instead/i.test(line))return true
 if(/^(?:Hits against you have|Enemies .*? (?:have|deal)) .*?reduced /i.test(line))return false
 if(/cannot Avoid Damage|take .*?more Damage/i.test(line))return true
 if(/^(?:Take \d+% less Damage|\d+% less Damage taken)/i.test(line))return false
 return /\bless (?:Damage|Attack Speed)|cannot deal|reduced Critical Hit Chance|reduced .*Damage|deal no /i.test(line)
}
export const allow=n=>!['key','start','option'].includes(n.kind)&&!n.requires?.length&&!n.hidden&&!n.stats.some(drawback)

// Index once per request. Multi-source shortest paths grow a connected tree;
// alternative distance penalties, priorities and starting clusters avoid committing
// to the closest notable. No enumeration or storage of all possible subsets.
function searchIndex(g,model,goals=[]){
 const ids=Object.keys(g.dist).filter(id=>id===g.start||allow(g.nodes[id]))
 const lookup=new Map(ids.map((id,i)=>[id,i]))
 const priority=goals.filter(id=>lookup.has(id)).map(id=>lookup.get(id))
 const edges=ids.map(id=>[...g.edges[id]].filter(k=>lookup.has(k)).map(k=>lookup.get(k)))
 const mods=ids.map(id=>model.effects(g.nodes[id]))
 const start=lookup.get(g.start),size=ids.length
 const parents=new Int32Array(size),queue=new Int32Array(size),distance=new Int16Array(size)
 const damage=new Float64Array(size),bonus=new Float64Array(size),utility=new Float64Array(size),defence=new Float64Array(size)
 function run(budget,exponent,seed,speedWeight,defWeight){
  const order=[start],owned=new Uint8Array(size)
  owned[start]=1
  let d=0,b=0,u=0,p=0
  const costs=Array.from({length:budget+1},(_,i)=>Math.pow(i,exponent))
  while(order.length<=budget){
   const room=budget+1-order.length
   let end=order.length,best=-1,highest=-Infinity
   queue.set(order);distance.fill(-1)
   for(const i of order)distance[i]=damage[i]=bonus[i]=utility[i]=defence[i]=0
   const before=model.score(d,b)
   const first=[]
   for(let k=0;k<end;k++){
    const prev=queue[k]
    if(distance[prev]>=room)break
    for(const j of edges[prev]){
     if(distance[j]!==-1)continue
     parents[j]=prev;queue[end++]=j
     const len=distance[j]=distance[prev]+1
     const v=mods[j]
     damage[j]=damage[prev]+v.damage;bonus[j]=bonus[prev]+v.bonus
     utility[j]=utility[prev]+v.utility;defence[j]=defence[prev]+v.protection
     const gain=(model.score(d+damage[j],b+bonus[j])-before)*100+speedWeight*utility[j]+defWeight*defence[j]
     const value=gain/costs[len]
     if(order.length===1&&seed&&gain>0&&(v.damage||v.bonus||v.utility))first.push([value,j])
     if(value>highest){highest=value;best=j}
    }
   }
   if(first.length)best=first.sort((a,b)=>b[0]-a[0])[Math.min(seed,first.length-1)][1]
   // Only prioritize a goal if a full legal path fits the remaining budget.
   const preferred=priority.find(i=>distance[i]>0)
   if(preferred!==undefined)best=preferred
   if(best===-1)return null
   const path=[]
   for(let i=best;!owned[i];i=parents[i])path.push(i)
   for(const i of path.reverse()){
    owned[i]=1;order.push(i)
    d+=mods[i].damage;b+=mods[i].bonus;u+=mods[i].utility;p+=mods[i].protection
   }
  }
  // Trade expendable leaves for more valuable neighbouring nodes. Each
  // later allocation must still have a previously allocated neighbour.
  const objective=(d,b,u,p)=>model.score(d,b)*100+speedWeight*u+defWeight*p
  for(let pass=0;pass<12;pass++){
   const needed=new Uint8Array(size),front=new Set(),visited=new Set()
   for(const i of order){
    let parent=-1,count=0
    for(const j of edges[i]){
     if(!owned[j])front.add(j)
     else if(visited.has(j)){parent=j;count++}
    }
    if(count===1)needed[parent]=1
    visited.add(i)
   }
   let high=objective(d,b,u,p),swap
   for(let k=1;k<order.length;k++){
    const old=order[k]
    if(needed[old]||priority.includes(old))continue
    const a=mods[old]
    for(const j of front){
     const v=mods[j]
     if(!v.damage&&!v.bonus&&!v.utility&&!v.protection)continue
     const value=objective(d-a.damage+v.damage,b-a.bonus+v.bonus,u-a.utility+v.utility,p-a.protection+v.protection)
     if(value>high+1e-7&&edges[j].some(id=>owned[id]&&id!==old)){
      high=value;swap={k,old,j,a,v}
     }
    }
   }
   if(!swap)break
   const {k,old,j,a,v}=swap
   owned[old]=0;owned[j]=1;order.splice(k,1);order.push(j)
   d+=v.damage-a.damage;b+=v.bonus-a.bonus;u+=v.utility-a.utility;p+=v.protection-a.protection
  }
  return {ids:order.slice(1).map(i=>ids[i]),damage:d,bonus:b,utility:u,defence:p,score:model.score(d,b)}
 }
 return run
}

// Optional preferences affect priority, never the reported hit multiplier.
export function chooseAsc(g,model,skill,points,goals=[]){
 if(!g||!points)return {ids:[],damage:0,bonus:0}
 const projectile=skill.tags.includes('투사체')||model.toxic
 function relevance(n){
  const words=n.en+' '+n.stats.join(' ')
  let value=0
  if(projectile&&/Projectile|Mirage Deadeye/.test(words))value+=5
  if(/Skill Speed|Tailwind/.test(words))value+=4
  if(model.toxic&&/Poison|Chaos/.test(words))value+=4
  if(/Additional Projectile/i.test(words))value+=2
  if(n.kind==='notable')value+=1
  return value
 }
 let best=null,checked=0
 const seen=new Set()
 function add(ids,spent,d,b,u){
  if(++checked>45000)return
  const key=ids.slice().sort().join(',')
  if(seen.has(key))return
  seen.add(key)
  if(spent===points){
   const score=model.score(d,b)
   const matches=goals.filter(id=>ids.includes(id)).length
   if(!best||matches>best.matches||matches===best.matches&&(score>best.score||score===best.score&&u>best.u))best={ids,damage:d,bonus:b,score,u,matches}
   return
  }
  const choices=new Set([g.start,...ids].flatMap(id=>[...g.edges[id]]))
  for(const id of choices){
   const n=g.nodes[id]
   if(ids.includes(id)||!allow(n))continue
   const v=model.effects(n)
   const next=spent+costOf(n)
   if(next<=points)add([...ids,id],next,d+v.damage,b+v.bonus,u+(model.indirect?v.utility+v.protection:relevance(n)))
  }
 }
 add([],0,0,0,0)
 return best
}
export async function optimize(g,asc,skill,config,progress=()=>{}){
 const model=allocationModel(skill,config)
 const extra=chooseAsc(asc,model,skill,config.ascPoints,config.goals?.asc)
 if(!extra||config.ascPoints&&(!asc||!validOrder(asc,extra.ids,config.ascPoints,true)))throw Error('해금 조건과 선택지를 제외하면 전직 포인트를 전부 배분할 수 없어요. 전직 포인트를 줄여 보세요.')
 const find=searchIndex(g,model,config.goals?.base)
 const trials=[]
 for(const exp of [.58,.85,1,1.24])for(const seed of [0,1,4,10,20,40])trials.push([exp,seed,model.indirect?1:0,model.indirect?2:0])
 for(const exp of [.8,1,1.25])for(const values of [[1,0],[0,.7],[.4,.3]])trials.push([exp,0,...values])
 const unique=new Map(),start=performance.now()
 for(let i=0;i<trials.length;i++){
  const x=find(config.points,...trials[i])
  if(x&&validOrder(g,x.ids,config.points)){
   x.damage+=extra.damage;x.bonus+=extra.bonus;x.score=model.score(x.damage,x.bonus)
   unique.set(x.ids.slice().sort().join(','),x)
  }
  if(i%4===0){
   if(progress(i+1,trials.length,(performance.now()-start)*(trials.length-i-1)/(i+1))===false)return null
   await new Promise(resolve=>setTimeout(resolve,0))
  }
 }
 const rank=x=>{
  const primary=model.indirect?x.damage*10:x.score*100
  const survival=config.focus==='survival',balanced=config.focus==='balanced'
  const defence=survival ? 1.4 : balanced ? .22 : 0
  return primary+(model.indirect?x.utility+x.defence:0)+x.defence*defence+(balanced ? .25 : 0)*x.utility
 }
 const rows=[...unique.values()].sort((a,b)=>rank(b)-rank(a)||b.utility-a.utility)
 if(!rows.length)throw Error('모든 포인트를 연결할 수 없습니다. 입력한 포인트를 확인하세요.')
 const candidates=[]
 function include(row,label){
  if(!candidates.some(x=>x.ids===row.ids))candidates.push({...row,label})
 }
 include(rows[0],config.focus==='survival'?'생존 우선':config.focus==='balanced'?'균형 추천':model.indirect?'관련 효과 우선':'명중 피해 우선')
 include(rows.slice().sort((a,b)=>b.score-a.score)[0],model.indirect?'관련 효과 우선':'명중 피해 우선')
 include(rows.slice().sort((a,b)=>b.utility-a.utility)[0],model.indirect?'자원·속도 보완':model.toxic?'중독·속도 보완':'속도 보완')
 include(rows.slice().sort((a,b)=>b.defence-a.defence)[0],'방어 보완')
 for(const row of rows.slice(1)){if(candidates.length>=5)break;include(row,'다른 경로 '+(candidates.length+1))}
 return {candidates,extra:extra.ids,count:rows.length,attempts:trials.length,weights:model.weights,toxic:model.toxic,indirect:!!model.indirect,category:model.category,config}
}
export function parsePlanReply(text,total){
 const parsed=JSON.parse(text.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,''))
 if(!Number.isInteger(parsed?.plan)||parsed.plan<1||parsed.plan>total||typeof parsed.reason!=='string'||!parsed.reason.trim()||parsed.reason.length>1200)throw Error('선택 형식 오류')
 return {index:parsed.plan-1,reason:parsed.reason}
}
