// Single target steady state estimate. Only include effects actually identified
// by the caller. Conditions and hit frequency must be provided explicitly.
export const channels={phys:'물리',fire:'화염',cold:'냉기',lightning:'번개',chaos:'카오스'}
export const ailmentTypes={
 poison:{label:'중독',base:20,duration:4,from:['phys','chaos'],type:'chaos'},
 ignite:{label:'점화',base:20,duration:5,from:['fire'],type:'fire'},
 bleed:{label:'출혈',base:30,duration:8,from:['phys'],type:'phys'}
}
const types=Object.keys(channels)
const elemental=k=>['fire','cold','lightning'].includes(k)
const n=(v,d=0)=>v==null||v===''||!Number.isFinite(+v)?d:+v
const cut=(a,min,max)=>Math.max(min,Math.min(max,a))
const pct=x=>Math.max(0,1+n(x)/100)
const mult=xs=>(xs||[]).reduce((a,x)=>a*pct(x),1)
const sum=(xs,k)=>xs.reduce((v,x)=>v+n(x?.[k]),0)
const series=(xs,k)=>xs.flatMap(x=>x?.[k]??[])
const dict=fn=>Object.fromEntries(types.map(k=>[k,fn(k)]))
const avg=a=>a.reduce((v,x)=>v+x,0)/a.length
export const changePct=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&a>0?(b-a)*100/a:null

// Equally spaced attempts. Account for the fractional last interval and
// truncate the binomial distribution at the maximum active stack count.
export function expectedStacks(attempts,probability,cap){
 const p=cut(probability,0,1),m=Math.floor(cut(cap,1,99))
 function stacks(count){
  if(!count||!p)return 0
  if(count<=m)return count*p
  if(p===1)return m
  if(m===1)return -Math.expm1(count*Math.log1p(-p))
  let total=m,log=count*Math.log1p(-p)
  for(let i=0;i<m;i++){
   total-=(m-i)*Math.exp(log)
   log+=Math.log(count-i)-Math.log(i+1)+Math.log(p)-Math.log1p(-p)
  }
  return cut(total,0,m)
 }
 const a=Math.floor(attempts)
 return stacks(a)*(1-attempts+a)+stacks(a+1)*(attempts-a)
}

function baseDPS(input,mods,conditions){
 const x=input,blocked=new Set(series(mods,'blocked'))
 const sumOf=k=>sum(mods,k),product=k=>mult(series(mods,k))
 const more=product('more')*pct(x.more)
 const inc=sumOf('inc')+n(x.inc)
 const conversion=dict(k=>k==='phys'?0:cut(n(x.conversion?.[k]),0,100))
 const converted=sum(types.map(k=>({v:conversion[k]})),'v')
 if(converted>100.000001)return {error:'물리 피해 전환 비율 합계가 100%를 넘습니다.'}
 const crit=blocked.has('crit')?0:cut((n(x.crit)+sumOf('critFlat'))*pct(n(x.critInc)+sumOf('critInc'))*product('critMore')/100,0,1)
 const critFactor=1+Math.max(0,(n(x.critBonus,100)+sumOf('critBonus'))*pct(sumOf('critBonusInc'))/100)
 const critMean=1+crit*(critFactor-1)
 const cooldown=Math.max(n(x.cooldown),...mods.map(m=>n(m.cooldown)))
 const rate=Math.min(n(x.rate)*n(x.speed,100)/100*pct(n(x.speedInc)+sumOf('speed'))*product('speedMore'),cooldown>0?1/cooldown:Infinity)
 const uses=x.fixedRate>0?+x.fixedRate:rate
 const attempts=uses*n(x.hits,1)
 const chance=cut(n(x.accuracy,100)/100,0,1)
 const frequency=attempts*chance
 const raw=dict(k=>[0,1].map(i=>Math.max(0,n(x.base?.[k]?.[i])+mods.reduce((s,m)=>s+n(m.added?.[k]?.[i]),0))))
 if(types.some(k=>raw[k][0]>raw[k][1]))return {error:'최소 피해가 최대 피해보다 큰 유형이 있습니다.'}
 if(!types.some(k=>raw[k][1]>0))return {error:'계산할 기본 피해의 최솟값과 최댓값을 입력하세요.'}
 if(!(uses>0&&attempts>0))return {error:'초당 사용 횟수 또는 실제 발동 횟수를 입력하세요.'}
 const amount=dict(k=>{
  const group=elemental(k)?sumOf('elemental'):0
  const byType=mods.flatMap(m=>[...(m.moreByType?.[k]||[]),...(elemental(k)?m.moreByType?.elemental||[]:[])])
  const scale=blocked.has('all')||blocked.has(k)?0:pct(inc+group+sumOf(k)+n(x.increases?.[k]))*mult(byType)*more
  return [0,1].map(i=>{
   const extra=sum(mods.map(m=>m.extra),k)*types.reduce((s,t)=>s+raw[t][i],0)/100
   const value=raw[k][i]+raw.phys[i]*(k==='phys'?-converted:conversion[k])/100+extra
   return Math.max(0,value)*scale*n(x.effectiveness,100)/100*(i&&k==='phys'?product('maxPhysMore'):1)
  })
 })
 const selected=conditions.filter(c=>x.active?.[c.id])
 const charges=Math.floor(cut(n(x.charges),0,99))
 const multiplier=selected.reduce((v,c)=>v*pct(c.more*(c.perCharge?Math.min(charges,c.max??charges):1)),1)
 const charged=selected.some(c=>c.perCharge||['frenzy-used','power-used'].includes(c.id))
 const sustainable=charged&&x.gainRate!==''&&x.gainRate!=null?cut(n(x.gainRate)/Math.max(uses*charges,1e-10),0,1):1
 const uptime=charged&&!charges?0:Math.min(cut(n(x.uptime,100)/100,0,1),sustainable)
 const resist=k=>cut(n(x.res?.[k]),-200,100)
 const taken=k=>{
  const r=resist(k),pen=Math.max(0,sum(mods.map(m=>m.pen),k)+n(x.pen?.[k]))
  return 1-(r>0?Math.max(0,r-pen):r)/100
 }
 const armour=Math.max(0,n(x.armour))
 function mitigate(value){
  if(!armour||!value)return value
  return value*(1-Math.min(.9,armour/(armour+10*value)))
 }
 function direct(factor){
  const hit=dict(k=>{
   const range=amount[k]
   if(k!=='phys'||!armour)return avg(range)*factor*critMean*(k==='phys'?1:taken(k))
   // Sample physical rolls before the nonlinear armour step. Resolve
   // critical and ordinary hits separately.
   let value=0
   for(let i=0;i<12;i++){
    const v=(range[0]+(range[1]-range[0])*(i+.5)/12)*factor
    value+=(1-crit)*mitigate(v)+crit*mitigate(v*critFactor)
   }
   return value/12
  })
  const mean=types.reduce((s,k)=>s+hit[k],0)
  return {hit,mean,direct:mean*frequency}
 }
 const rows=Object.entries(ailmentTypes).map(([k,rule])=>{
  const fields=mods.map(m=>m.ailments?.[k]).filter(Boolean)
  const base=rule.from.reduce((s,t)=>s+avg(amount[t]),0)*critMean
  const duration=n(x[k+'Duration'],rule.duration)*pct(sum(fields,'duration'))*mult(series(fields,'durationMore'))
  const cap=Math.max(1,n(x[k+'Cap'],1)+sum(fields,'stacks'))
  const p=blocked.has(k)?0:cut((n(x[k+'Chance'])+sum(fields,'chance'))/100,0,1)
  const stacks=expectedStacks(attempts*duration,chance*p,cap)
  const magnitude=pct(n(x[k+'Magnitude'])+sum(fields,'magnitude'))*mult(series(fields,'magnitudeMore'))
  const mitigation=rule.type==='phys'?(x.moving?2:1):1-resist(rule.type)/100
  return {k,p,stacks,duration,cap,dps:base*n(x[k+'Base'],rule.base)/100*magnitude*stacks*mitigation}
 })
 const dot=rows.reduce((s,v)=>s+v.dps,0)
 const off=direct(1),on=direct(charged&&!charges?1:multiplier)
 const blend=(a,b)=>a+(b-a)*uptime
 off.total=off.direct+dot
 on.total=on.direct+dot*(charged&&!charges?1:multiplier)
 const total=blend(off.total,on.total)
 if(!Number.isFinite(total))return {error:'계산 가능한 범위를 넘었습니다. 입력값을 확인하세요.'}
 return {off,on,total,uptime,crit,uses,frequency,sustainable,mean:blend(off.mean,on.mean),
  direct:blend(off.direct,on.direct),channels:dict(k=>blend(off.hit[k],on.hit[k])*frequency),
  ailments:rows.map(r=>({...r,dps:blend(r.dps,r.dps*(charged&&!charges?1:multiplier))}))}
}

export function measure(estimated,actual){
 if(!(Number.isFinite(estimated)&&actual>0&&Number.isFinite(actual)))return null
 return {difference:estimated-actual,percent:(estimated-actual)*100/actual}
}

// Optional Spiral Volley sensitivity model. The on-use and per-charge
// bonuses are separate. Extra-charge rolls affect only the latter. Fit the
// available supply to the time spent firing charged and uncharged attacks.
function frenzyDPS(x,mods,conditions){
 const effects=mods.map(m=>m.chargeEffect).filter(Boolean)
 const limit=Math.max(0,Math.floor(n(x.baseCap,3)+sum(effects,'max')))
 const charges=Math.min(Math.max(0,Math.trunc(n(x.charges))),limit)
 const saved=cut(sum(effects,'keep')/100,0,1)
 const doubled=cut(sum(effects,'double')/100,0,1)
 const gain=1+cut(sum(effects,'gain')/100,0,1)
 const off=baseDPS({...x,active:{},gainRate:null},mods,[])
 if(off.error||charges===0)return off.error?off:{...off,uptime:0,limit,charges,sustainable:0}
 const withEffects=[...mods,...effects.map(m=>m.charged).filter(Boolean)]
 const full={...x,gainRate:null,uptime:100,charges}
 const single=baseDPS(full,withEffects,conditions)
 if(single.error)return single
 const double=doubled?baseDPS(full,withEffects,conditions.map(c=>c.id==='frenzy-per'?{...c,more:c.more*2}:c)):single
 if(double.error)return double
 const supply=x.gainRate===''||x.gainRate==null?null:n(x.gainRate)*gain
 const cost=charges*(1-saved)
 const invOff=1/off.uses,invOn=1/single.uses
 const sustainable=supply==null||supply*invOn>=cost?1:cut(supply*invOff/(cost+supply*(invOff-invOn)),0,1)
 const uptime=Math.min(cut(n(x.uptime,100)/100,0,1),sustainable)
 const uses=1/((1-uptime)*invOff+uptime*invOn)
 const timeFraction=uptime*invOn*uses
 const expected=(a,b)=>a+(b-a)*doubled
 const blend=(a,b)=>a+(b-a)*timeFraction
 const mix=(a,b,c)=>blend(a,expected(b,c))
 const on={mean:expected(single.mean,double.mean),direct:expected(single.direct,double.direct),
  total:expected(single.total,double.total),hit:dict(k=>expected(single.on.hit[k],double.on.hit[k]))}
 const direct=blend(off.direct,on.direct),frequency=uses*cut(n(x.accuracy,100)/100,0,1)
 return {...off,on,uptime,uses,frequency,sustainable,limit,charges,supply,saved,doubled,direct,
  total:blend(off.total,on.total),mean:off.mean+(on.mean-off.mean)*uptime,
  channels:dict(k=>mix(off.channels[k],single.channels[k],double.channels[k])),
  ailments:off.ailments.map((a,i)=>({...a,stacks:blend(a.stacks,single.ailments[i].stacks),dps:mix(a.dps,single.ailments[i].dps,double.ailments[i].dps)}))}
}
export function calculateDPS(input,mods=[],conditions=[]){
 if(input.modelCharges&&conditions.some(c=>['frenzy-used','frenzy-per'].includes(c.id)&&input.active?.[c.id])){
  return frenzyDPS(input,mods,conditions)
 }
 return baseDPS(input,mods,conditions)
}
