import {localize} from './locale.js'
const names = {'Skill Speed':'스킬 속도','Projectile Speed':'투사체 속도','Mark Effect':'징표 효과','Frenzy Charge Duration':'격분 충전 지속시간','Critical Damage':'치명타 피해','Attack Area Damage':'공격 범위 피해','Area Damage':'범위 피해','Damage with Bows':'활 사용 시 피해','Damage':'피해','Critical Damage Bonus with Bows':'활 사용 시 치명타 피해 보너스','Critical Damage Bonus for Attack Damage':'공격 치명타 피해 보너스','Projectile Damage':'투사체 피해','Attack Damage':'공격 피해','Attack Speed':'공격 속도','Cast Speed':'시전 속도','Attribute':'능력치','Evasion':'회피','Evasion Rating':'회피','Armour':'방어도','Energy Shield':'에너지 보호막','Spell Damage':'주문 피해','Mana Regeneration':'마나 재생','Mana':'마나','Minion Damage':'소환수 피해','Lightning Damage':'번개 피해','Fire Damage':'화염 피해','Cold Damage':'냉기 피해','Elemental Damage':'원소 피해','Chaos Damage':'카오스 피해','Physical Damage':'물리 피해','Melee Damage':'근접 피해','Accuracy':'정확도','Jewel Socket':'주얼 슬롯','Area of Effect':'효과 범위','Critical Hit Chance':'치명타 명중 확률','Critical Damage Bonus':'치명타 피해 보너스','Life Regeneration':'생명력 재생','Life':'생명력','Strength':'힘','Dexterity':'민첩','Intelligence':'지능','Stun Buildup':'기절 축적','Evasion and Energy Shield':'회피 및 에너지 보호막','Armour and Evasion':'방어도 및 회피'}
export const nodeName=n=>n.kind==='start'?'시작점':n.name||names[n.en]||n.en
export const nodeStats=n=>n.ko||(!n.stats.length&&n.choices?['선택 가능한 효과 '+n.choices.length+'개']:n.stats).map(s=>{
 if(s==='Benefits from consuming Frenzy Charges for your Skills have 50% chance to be doubled')return '스킬이 격분 충전을 소모할 때 50% 확률로 소모 효과가 두 배가 됨'
 if(s==='50% chance when you gain a Frenzy Charge to gain an additional Frenzy Charge')return '격분 충전 획득 시 50% 확률로 격분 충전 1개 추가 획득'
 if(s==='Skills fire an additional Projectile')return '스킬이 투사체를 1개 추가 발사'
 if(s==='Grants Skill: Mirage Deadeye')return '스킬 부여 · 신기루 명사수'
 if(s==='+5 to any Attribute')return '원하는 능력치 +5'
 const m=s.match(/^(\d+)% increased (.+)$/)
 if(m&&names[m[2]])return names[m[2]]+' '+m[1]+'% 증가'
 return s
})
// Positions and links from the GGG export, drawn as straight segments.
export function drawTree(canvas,g,selected,onPick,allocation=null){
 const ctx=canvas.getContext('2d')
 const keys=Object.keys(g.dist),path=g.path(selected),lit=new Set(allocation?[g.start,...allocation]:path)
 const focus=(g.asc?keys:[...new Set([...lit,selected])]).map(id=>g.nodes[id])
 const numbered=allocation?new Map(allocation.filter(id=>g.nodes[id].kind==='notable').map((id,i)=>[id,i+1])):null
 let w,h,z,ox,oy,down,points=[],hover
 const tip=document.querySelector('#tip')
 function reset(){
  const xs=focus.map(n=>n.x),ys=focus.map(n=>n.y)
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys)
  z=Math.min(g.asc?1:.32,(w-104)/Math.max(1,right-left),(h-118)/Math.max(1,bottom-top))
  ox=w/2-(left+right)/2*z;oy=h/2-(top+bottom)/2*z
  draw()
 }
 function draw(){
  ctx.clearRect(0,0,w,h);points=[]
  const xy=id=>[g.nodes[id].x*z+ox,g.nodes[id].y*z+oy]
  ctx.beginPath()
  for(const id of keys){
   const [x,y]=xy(id)
   if(x>-20&&x<w+20&&y>-20&&y<h+20)points.push({id,x,y})
   for(const to of g.nodes[id].out){
    if(!(to in g.dist))continue
    const [a,b]=xy(to)
    if(Math.max(x,a)<0||Math.min(x,a)>w||Math.max(y,b)<0||Math.min(y,b)>h)continue
    ctx.moveTo(x,y);ctx.lineTo(a,b)
   }
  }
  ctx.strokeStyle='#394651';ctx.lineWidth=1.5;ctx.stroke()
  ctx.beginPath()
  if(allocation){
   for(const id of lit)for(const to of g.nodes[id].out)if(lit.has(to)){
    ctx.moveTo(...xy(id));ctx.lineTo(...xy(to))
   }
  }else path.forEach((id,i)=>i?ctx.lineTo(...xy(id)):ctx.moveTo(...xy(id)))
  ctx.strokeStyle='#75e3ca';ctx.lineWidth=3;ctx.shadowColor='#34d7be';ctx.shadowBlur=9;ctx.stroke();ctx.shadowBlur=0
  if(allocation)points.sort((a,b)=>Number(lit.has(a.id))-Number(lit.has(b.id)))
  for(const {id,x,y} of points){
   const n=g.nodes[id],hot=lit.has(id),big=n.kind!=='small'
   const number=numbered?.get(id)
   const radius=number?10:g.asc?(big?13:7):Math.min(1.2,Math.max(.33,z*9))*(big?10:5)+(hot?2:0)
   const color=id===selected?'#ffcf82':hot?'#7fffe1':big?'#bf9c61':'#647581'
   ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2)
   ctx.fillStyle=hot?'#17584e':'#101821';ctx.fill()
   ctx.strokeStyle=hover===id?'white':color;ctx.lineWidth=hot?2.5:1.5;ctx.stroke()
   if(number){
    ctx.save();ctx.textAlign='center';ctx.font='bold 11px sans-serif';ctx.fillStyle='white';ctx.fillText(number,x,y+4);ctx.restore()
   }else if(big||hot){
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillStyle=color
    ctx.fillRect(-radius*.4,-radius*.4,radius*.8,radius*.8);ctx.restore()
   }
   if((id===selected||id===g.start||g.asc&&big&&points.length<26)&&!hover){
    if(g.asc&&id!==selected&&id!==g.start&&big){
     ctx.save();ctx.textAlign='center';ctx.font='600 11px sans-serif'
     ctx.lineWidth=4;ctx.strokeStyle='#09121c';ctx.fillStyle=color
     const name=localize(nodeName(n)),px=Math.min(w-52,Math.max(52,x))
     ctx.strokeText(name,px,y+30,101);ctx.fillText(name,px,y+30,101);ctx.restore();continue
    }
    const label=localize(nodeName(n))
    ctx.font='bold 13px sans-serif'
    const size=ctx.measureText(label).width+18,px=Math.max(4,Math.min(w-size-4,x-size/2)),py=y<45?y+20:y-44
    ctx.fillStyle='#0a151def';ctx.fillRect(px,py,size,25)
    ctx.fillStyle=color;ctx.fillText(label,px+9,py+17)
   }
  }
 }
 function zoom(f,x=w/2,y=h/2){
  const next=Math.max(.012,Math.min(1,z*f));ox=x+(ox-x)*next/z;oy=y+(oy-y)*next/z;z=next;draw()
 }
 const near=e=>points.map(p=>({id:p.id,r:Math.hypot(p.x-e.offsetX,p.y-e.offsetY)})).filter(p=>p.r<14).sort((a,b)=>a.r-b.r)[0]?.id
 canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.002),e.offsetX,e.offsetY)}
 canvas.onpointerdown=e=>{down={x:e.offsetX,y:e.offsetY,ox,oy};canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
  if(down){ox=down.ox+e.offsetX-down.x;oy=down.oy+e.offsetY-down.y;draw();return}
  const id=near(e)
  if(id===hover)return
  hover=id
  canvas.classList.toggle('hot',!!id)
  tip.textContent=id?nodeName(g.nodes[id])+' · '+nodeStats(g.nodes[id]).join(' / '):''
  draw()
 }
 canvas.onpointerleave=()=>{hover=null;tip.textContent='';draw()}
 canvas.onpointercancel=()=>{down=null}
 canvas.onpointerup=e=>{
  if(!down)return
  const clicked=Math.hypot(e.offsetX-down.x,e.offsetY-down.y)<5
  down=null
  const id=near(e)
  if(clicked&&id)onPick(id)
 }
 document.querySelector('#zoomin').onclick=()=>zoom(1.32)
 document.querySelector('#zoomout').onclick=()=>zoom(1/1.32)
 document.querySelector('#reset').onclick=reset
 const observer=new ResizeObserver(()=>{
  const ratio=window.devicePixelRatio||1
  w=canvas.clientWidth;h=canvas.clientHeight
  canvas.width=w*ratio;canvas.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);reset()
 })
 observer.observe(canvas)
 window.addEventListener('localechange',draw)
 return ()=>{observer.disconnect();window.removeEventListener('localechange',draw)}
}
