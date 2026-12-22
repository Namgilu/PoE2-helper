// Run offline with node scripts/check-damage.mjs. No live character or API data.
// This checks the calculation pipeline, not the accuracy of a particular build.
// Items, enemy stats and measured rates are deterministic synthetic inputs.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {damageData} from '../web/damage-data.js'
import {itemStats,nodeMods,gemMods} from '../web/dps-mods.js'
import {calculateDPS} from '../web/dps.js'
import {graphFor} from '../web/guide.js'
import {ascGraph,costOf} from '../web/ascendancy.js'
import {validOrder} from '../web/optimizer.js'
import {analyzeSkill} from '../web/skill-rules.js'
import {planGems} from '../web/gem-planner.js'
import {auditSynergy,inherentEffects} from '../web/synergy.js'
import {gearSlots} from '../web/gear-plan.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const roles={활:'Ranger',석궁:'Mercenary',창:'Huntress',철퇴:'Warrior',검:'Duelist',육척봉:'Monk',원시:'Druid',원소:'Sorceress',비술:'Witch','단검 및 덫':'Shadow'}
const graph=new Map(),asc=new Map(),supports=new Map(data.supports.map(s=>[s.id,s]))
const catalog={attack:0,spell:0,manual:0,shield:0,toxic:0,requiresRate:0,additionalInputs:0}
const skillIds=new Set(),normalIds=new Set(),ascIds=new Set(),appliedSupports=new Set(),appliedSpirits=new Set()
const scenarios=['map','boss']
const count=()=>({skillWeaponLevels:0,attack:0,spell:0,manual:0,withPassiveEffect:0,withSupportEffect:0,conditionalRuns:0,listedSupportRuns:0})
const scenariosChecked=Object.fromEntries(scenarios.map(k=>[k,count()]))
let weaponPairs=0,validSkillLevels=0,calls=0,zeroTotals=0
const disabled=(result,msg)=>{
 assert.equal(result.kind,'manual',msg)
 assert.ok(result.notes?.some(t=>t.trim()),msg)
 assert.equal(result.base,undefined,msg)
 assert.equal(result.effectiveness,undefined,msg)
}
const near=(a,b,msg)=>assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(b))*1e-8,msg)
function verify(input,mods,conditions,msg){
 const r=calculateDPS(input,mods,conditions)
 assert.ok(!r.error,msg+' '+(r.error||''))
 for(const value of [r.total,r.direct,r.mean,r.crit,r.frequency,r.uses,r.uptime,r.off.total,r.on.total,...Object.values(r.channels),
   ...r.ailments.flatMap(a=>[a.p,a.duration,a.stacks,a.dps])])assert.ok(Number.isFinite(value)&&value>=0,msg+' invalid result '+value)
 assert.ok(r.crit<=1&&r.uptime<=1&&r.ailments.every(a=>a.p<=1&&a.stacks<=a.cap+1e-8),msg)
 const sum=xs=>xs.reduce((a,b)=>a+b,0)
 near(r.direct,sum(Object.values(r.channels)),msg)
 near(r.total,r.direct+sum(r.ailments.map(a=>a.dps)),msg)
 near(r.total,r.off.total+(r.on.total-r.off.total)*r.uptime,msg)
 if(!r.total){
  const blocks=mods.flatMap(m=>m.blocked||[])
  assert.ok(blocks.some(k=>['all','phys','fire','cold','lightning','chaos'].includes(k)),msg+' unexplained zero')
  zeroTotals++
 }
 calls++
 return r
}

// One legal connected route to a suggested target per graph is sufficient
// to exercise actual passive lines. This is not a full budget optimisation.
function routeMods(g,targets,skill,weapon,branch){
 const extra=!!branch
 for(const row of targets){
  const ids=g.path(String(row.id)).slice(1)
  const cost=extra?ids.reduce((v,k)=>v+costOf(g.nodes[k]),0):ids.length
  if(!ids.length||cost>(extra?8:113)||!validOrder(g,ids,cost,extra))continue
  const mods=ids.map(k=>nodeMods(g.nodes[k],skill,weapon))
  if(!mods.some(m=>m.applied.length))continue
  ids.forEach((id,i)=>{if(mods[i].applied.length)(extra?ascIds:normalIds).add(extra?branch+'/'+id:id)})
  return mods.filter(m=>m.applied.length)
 }
 return []
}
function fixtures(info,skill,weapon){
 const attack=info.kind==='attack',shield=info.shield
 const group=gearSlots({data,skill,role:roles[weapon],weapon})[0].group
 const text=shield?'아이템 종류: 반지\n물리 피해 11% 증가':attack?
  '아이템 종류: '+group+'\n물리 피해: 90-150\n화염 피해: 6-18\n치명타 명중 확률: 5%\n초당 공격 횟수: 1.6\n물리 피해 35% 증가\n공격 속도 7% 증가':
  '아이템 종류: 마법봉\n주문 피해 10% 증폭\n시전 속도 5% 증가'
 const item=itemStats(text,skill)
 assert.ok(!item.incompatible&&item.mods.applied.length,skill.id+' item parse')
 if(attack&&!shield){
  assert.ok(item.isWeapon&&item.crit===5&&item.rate===1.6,skill.id)
  assert.deepEqual(item.base,{phys:[90,150],fire:[6,18]})
  assert.equal(item.mods.phys,undefined)
  assert.equal(item.mods.speed,undefined)
 }
 return item
}
function makeInput(info,item,skill,boss){
 const attack=info.kind==='attack',measured=skill.id==='Toxic_Domain'||info.requiresRate
 const x={...info,base:info.shield?{phys:[45,95]}:attack?item.base:info.base,
  rate:info.shield?1.2:attack?item.rate:info.rate,crit:info.shield?5:attack?item.crit:info.crit,
  hits:1,accuracy:attack?94:100,armour:boss?1100:100,
  res:boss?{fire:40,cold:40,lightning:40,chaos:20}:{fire:5,cold:5,lightning:5,chaos:5}}
 if(measured)x.fixedRate=skill.id==='Toxic_Domain'?0.2:0.8
 assert.ok(x.effectiveness>0&&x.crit>=0&&x.crit<=100&&(x.fixedRate>0||x.rate>0),skill.id+' missing input')
 return x
}

for(const skill of data.skills){
 assert.ok(!skillIds.has(skill.id)&&skill.groups.length&&skill.tier>=1&&skill.tier<=20,skill.id)
 skillIds.add(skill.id)
 validSkillLevels+=21-skill.tier
 const top=damageData(skill,20)
 assert.ok(Object.hasOwn(catalog,top.kind),skill.id)
 catalog[top.kind]++
 if(top.kind!=='manual'){
  const toxic=skill.id==='Toxic_Domain'
  if(top.shield)catalog.shield++
  if(toxic)catalog.toxic++
  if(top.requiresRate)catalog.requiresRate++
  if(top.shield||toxic||top.requiresRate)catalog.additionalInputs++
 }
 disabled(damageData(skill,skill.tier-1),skill.id)
 disabled(damageData({...skill,unreviewed:true},20),skill.id)
 for(const weapon of skill.groups){
  weaponPairs++
  const role=roles[weapon],branch=Object.keys(data.ascendancies).find(id=>data.ascendancies[id].role===role)
  assert.ok(data.roles[role]&&branch,weapon)
  if(!graph.has(role))graph.set(role,graphFor(data,role))
  if(!asc.has(branch))asc.set(branch,ascGraph(data.ascendancies[branch]))
  const item=top.kind==='manual'?null:fixtures(top,skill,weapon)
  for(const scenario of scenarios){
   const stats=scenariosChecked[scenario],boss=scenario==='boss',focus=boss?'boss':'balanced'
   const analysis=analyzeSkill(data,skill,role,branch,{weapon,focus})
   const passives=top.kind==='manual'?[]:[
    ...routeMods(graph.get(role),analysis.passives,skill,weapon),
    ...routeMods(asc.get(branch),analysis.ascendancies,skill,weapon,branch)]
   for(let gemLevel=skill.tier;gemLevel<=20;gemLevel++){
    const msg=[skill.id,weapon,gemLevel,scenario].join(' ')
    const info=damageData(skill,gemLevel)
    const plan=planGems(data,skill,{analysis,weapon,level:90,gemLevel,focus,slots:3,spirit:100})
    const audit=auditSynergy({data,skill,analysis,plan,scenario,gemLevel,weapon})
    assert.ok(audit.checks.length&&audit.notes.length,msg)
    assert.ok(audit.conditions.every(c=>!c.enabled&&c.source&&Number.isFinite(c.more)),msg)
    assert.equal(info.kind,top.kind,msg)
    stats.skillWeaponLevels++
    stats[info.kind]++
    if(info.kind==='manual'){
     disabled(info,msg)
     continue
    }
    assert.ok(skill.tags.includes(info.kind==='attack'?'공격':'주문'),msg)
    const links=plan.supports.filter(g=>g.selected).map(g=>{
     assert.ok(skill.supports.includes(g.id)&&supports.has(g.id),msg)
     const m=gemMods(g,skill,weapon,gemLevel)
     if(m.applied.length)appliedSupports.add(g.id)
     return m
    })
    if(links.some(m=>m.applied.length))stats.withSupportEffect++
    if(passives.length)stats.withPassiveEffect++
    // Explicit scenario inputs for the selected buffs. Checking an active
    // buff here does not assert anything about real in-game uptime.
    const opts={banner:true,power:true,frenzy:true,conflux:'fire',maxMana:850,presence:boss?20:0}
    const buffs=plan.remaining<0?[]:plan.spirits.filter(g=>g.selected).map(g=>{
     const m=gemMods(g.source||g,skill,weapon,g.level,opts)
     if(m.applied.length)appliedSpirits.add(g.id)
     return m
    })
    const input=makeInput(info,item,skill,boss)
    const primary=inherentEffects(skill,gemLevel)
    const mods=[primary,item.mods,...passives,...links,...buffs]
    const off=verify(input,mods,audit.conditions,msg)
    near(off.off.total,off.total,msg)
    for(const c of audit.conditions){
     if(c.component&&skill.id!=='Toxic_Domain')continue
     const on=verify({...input,active:{[c.id]:true},charges:2,gainRate:1,uptime:65},mods,[c],msg+' '+c.id)
     near(on.off.total,off.total,msg)
     stats.conditionalRuns++
    }
    // Test every listed support independently at the highest gem level.
    // None of these variants combines mutually exclusive support gems.
    if(gemLevel===20)for(const id of new Set(skill.supports||[])){
     assert.ok(supports.has(id),msg+' missing support '+id)
     const mod=gemMods(supports.get(id),skill,weapon,gemLevel)
     assert.ok(mod.applied.length||mod.skipped.length,msg+' '+id)
     verify(input,[primary,item.mods,...passives,mod],[],msg+' '+id)
     stats.listedSupportRuns++
    }
   }
  }
 }
}
assert.equal(skillIds.size,data.meta.totals.skills)
assert.ok(catalog.attack&&catalog.spell&&catalog.manual&&normalIds.size&&ascIds.size&&appliedSupports.size)
const expected=data.skills.reduce((n,s)=>n+s.groups.length*(21-s.tier),0)
for(const stats of Object.values(scenariosChecked)){
 assert.equal(stats.skillWeaponLevels,expected)
 assert.equal(stats.attack+stats.spell+stats.manual,expected)
 assert.ok(stats.withSupportEffect&&stats.withPassiveEffect&&stats.listedSupportRuns)
}
console.log(JSON.stringify({patch:data.meta.patch,build:data.meta.build,skills:skillIds.size,weaponPairs,validSkillLevels,catalog,
 distinctApplied:{normalPassives:normalIds.size,ascendancyPassives:ascIds.size,autoSupports:appliedSupports.size,autoSpirits:appliedSpirits.size},
 scenarios:scenariosChecked,finiteCalculations:calls,zeroTotalsWithDamageBlock:zeroTotals},null,2))
