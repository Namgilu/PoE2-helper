import {evaluate} from './efficiency.js'

// Each point is a fresh pair of simulations against the SAME altered baseline.
// Changes here never write back to the character's DPS or the editor.
export function axesFor(model){
 const {input:x,attack,localInc}=model
 if(!x)return {}
 const axes={}
 const field=(key,label,value,upper,suffix='%')=>{
  const current=Number(value||0)
  axes[key]={label,current,lo:Math.min(0,current),hi:Math.max(upper,Math.ceil(current*1.5)),suffix,
   at:v=>({...model,input:{...x,[key]:v}})}
 }
 if(attack&&!model.shield&&x.base?.phys?.[1]>0){
  const [min,max]=x.base.phys.map(Number)
  const mean=(min+max)/2
  axes.phys={label:'무기 평균 물리 피해',lo:Math.min(1,mean),hi:Math.max(60,Math.ceil(mean*2)),current:mean,suffix:'',
   at:v=>({...model,input:{...x,base:{...x.base,phys:[min*v/mean,max*v/mean]}}})}
  if(Number.isFinite(localInc)&&localInc>-100){
   axes.localInc={label:'기존 무기 물리 피해 증가',lo:Math.min(0,localInc),hi:Math.max(200,localInc*1.5),current:localInc,suffix:'%',
    at:v=>({...model,localInc:v,input:{...x,base:{...x.base,phys:[min,max].map(n=>n*(100+v)/(100+localInc))}}})}
  }
 }
 field('inc','기타 피해 증가',x.inc,300)
 if(!(x.fixedRate>0))field('speedInc','기타 속도 증가',x.speedInc,150)
 field('critInc','치명타 확률 증가',x.critInc,400)
 field('critBonus','치명타 피해 보너스',x.critBonus??100,300)
 if(attack){
  field('accuracy','실제 명중률',x.accuracy??100,100)
  axes.accuracy.hi=100
 }
 if(model.conditions?.some(c=>(c.perCharge||c.id==='frenzy-used')&&x.active?.[c.id])&&+x.charges>0){
  field('gainRate','초당 충전 획득량',x.gainRate,12,'')
  if(x.gainRate==null||x.gainRate==='')axes.gainRate.current=null
 }
 return axes
}
export function curve(axis,a,b){
 const at=v=>{
  const m=axis.at(v),left=evaluate(m,a),right=evaluate(m,b)
  if(left.error||right.error)return null
  return {v,a:left.delta,b:right.delta,diff:left.delta-right.delta}
 }
 const points=Array.from({length:41},(_,i)=>at(axis.lo+(axis.hi-axis.lo)*i/40))
 if(points.includes(null))return null
 const span=Math.max(1,...points.flatMap(p=>[Math.abs(p.a),Math.abs(p.b)]))
 const sign=p=>Math.abs(p.diff)<span*1e-9?0:Math.sign(p.diff)
 const crossings=[]
 let prior
 for(const p of points){
  if(!sign(p))continue
  if(prior&&sign(prior)!==sign(p)){
   let left=prior,right=p
   for(let i=0;i<20;i++){
    const mid=at((left.v+right.v)/2)
    if(!mid)return null
    if(sign(mid)===sign(left))left=mid
    else right=mid
   }
   crossings.push((left.v+right.v)/2)
  }
  prior=p
 }
 return {points,crossings,at,tied:!prior}
}

export function renderCurve(host,{model,a,b,state,e,fmt,signed}){
 const axes=axesFor(model)
 if(!Object.hasOwn(axes,state.axis))state.axis=Object.keys(axes)[0]
 const axis=axes[state.axis]
 const data=axis&&curve(axis,a,b)
 if(!data){
  host.innerHTML='<p class="note">두 옵션의 수치와 계산 조건을 확인하면 그래프가 표시됩니다.</p>'
  return
 }
 const {points,crossings}=data
 const values=points.flatMap(p=>[p.a,p.b])
 const min=Math.min(0,...values),max=Math.max(0,...values)
 const dx=axis.hi-axis.lo,dy=max-min||1
 const px=v=>53+400*(v-axis.lo)/dx,py=v=>157-134*(v-min)/dy
 const line=key=>points.map(p=>[px(p.v).toFixed(2),py(p[key]).toFixed(2)].join(',')).join(' ')
 const label=v=>fmt(v)+axis.suffix
 const ticks=[0,.5,1].map(r=>{
  const value=min+dy*r,y=py(value),v=axis.lo+r*dx
  return `<path d="M53 ${y}H453"/><text x="46" y="${y+4}" text-anchor="end">${e(Math.abs(value)>9999?value.toExponential(1):fmt(value))}</text>
   <text x="${px(v)}" y="178" text-anchor="${r===0?'start':r===1?'end':'middle'}">${e(label(v))}</text>`
 }).join('')
 const initial=Math.min(axis.hi,Math.max(axis.lo,state.cursor??axis.current??axis.lo))
 host.innerHTML=`<div class="ef-axis"><select aria-label="그래프 기준" id="efAxis">${Object.entries(axes).map(([key,s])=>`<option value="${key}" ${key===state.axis?'selected':''}>${e(s.label)}</option>`).join('')}</select>
  <span>${data.tied?'표시 범위에서 동률':crossings.length?'우세 전환점':'표시 범위에서 역전 없음'}</span>
  ${crossings.length?`<b>≈ ${e(crossings.map(label).join(' / '))}</b>`:''}</div>
  <svg class="ef-plot" role="img" aria-label="A와 B의 예상 DPS 변화" viewBox="0 0 476 187">
   <g class="ef-ticks">${ticks}</g>
   ${crossings.map(v=>`<path class="ef-cross" d="M${px(v)} 14V157"/>`).join('')}
   <polyline class="ef-a" points="${line('a')}"/><polyline class="ef-b" points="${line('b')}"/>
   <line id="efCursor" y1="15" y2="157"/><circle r="4.5" class="ef-a"/><circle r="4.5" class="ef-b"/>
  </svg>
  <input type="range" aria-label="그래프 수치 시험" min="${axis.lo}" max="${axis.hi}" step="any" id="efRange" value="${initial}">
  <div class="ef-readout"><b id="efPosition"></b><span class="ef-a"></span><span class="ef-b"></span><button class="subtle" id="efOrigin" ${axis.current==null?'hidden':''}>기준 복원</button></div>
  ${axis.current==null?'<small>현재 빌드의 충전 수급은 무제한 가정입니다. 그래프에서는 초당 0개부터 시험합니다.</small>':''}`
 const $=s=>host.querySelector(s)
 const range=$('#efRange')
 function update(){
  const p=data.at(+range.value)
  if(!p)return
  const x=px(p.v)
  for(const attr of ['x1','x2'])$('#efCursor').setAttribute(attr,x)
  $('#efPosition').textContent=label(p.v)
  for(const side of ['a','b']){
   const circle=$('circle.ef-'+side)
   circle.setAttribute('cx',x)
   circle.setAttribute('cy',py(p[side]))
   $('span.ef-'+side).textContent=side.toUpperCase()+'  '+signed(p[side])
  }
 }
 $('#efAxis').onchange=ev=>{
  state.axis=ev.target.value;delete state.cursor
  renderCurve(host,{model,a,b,state,e,fmt,signed})
  $('#efAxis').focus({preventScroll:true})
 }
 $('#efOrigin').onclick=()=>{delete state.cursor;range.value=axis.current??axis.lo;update()}
 range.oninput=()=>{state.cursor=+range.value;update()}
 update()
}
