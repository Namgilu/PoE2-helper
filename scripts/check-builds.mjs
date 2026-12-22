// Full offline integration check. Run with node scripts/check-builds.mjs.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {graphFor} from '../web/guide.js'
import {analyzeSkill} from '../web/skill-rules.js'
import {ascGraph} from '../web/ascendancy.js'
import {optimize,validOrder} from '../web/optimizer.js'
const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const roles=Object.keys(data.roles),specs=Object.keys(data.ascendancies)
const graphs=Object.fromEntries(roles.map(k=>[k,graphFor(data,k)]))
const goals=(arr,g)=>arr.map(v=>String(v.id)).filter(id=>g.dist[id]>0)
const ids=new Set(data.skills.map(x=>x.id))
let i=0,indirect=0,targets=0,used=0,miss=0
const started=performance.now()
for(const skill of data.skills){
 const spec=specs[i%specs.length],sub=ascGraph(data.ascendancies[spec])
 const role=data.ascendancies[spec].role,g=graphs[role]
 const config={weapon:skill.groups[0],focus:['balanced','boss','damage','survival'][i%4],level:90,points:113,ascPoints:8,crit:5,existing:0,phys:100}
 const analysis=analyzeSkill(data,skill,role,spec,config)
 const base=goals(analysis.passives,g),asc=goals(analysis.ascendancies,sub)
 assert.equal(base.length,analysis.passives.length)
 assert.equal(asc.length,analysis.ascendancies.length)
 assert.ok(analysis.related.every(x=>ids.has(x.id)))
 assert.ok(analysis.conditions.length>0||analysis.overview.length>0)
 config.goals={base,asc}
 const result=await optimize(g,sub,skill,config)
 assert.ok(validOrder(sub,result.extra,8,true),skill.id+' '+spec)
 for(const row of result.candidates){
  assert.ok(validOrder(g,row.ids,113),skill.id+' '+role)
  assert.ok(Number.isFinite(row.score))
 }
 if(!base.length)miss++
 targets+=base.length+asc.length
 used+=base.filter(id=>result.candidates[0].ids.includes(id)).length+asc.filter(id=>result.extra.includes(id)).length
 if(result.indirect)indirect++
 if(++i%30===0)console.log(i,'builds checked')
}
console.log({skills:i,classes:roles.length,ascendancies:specs.length,indirect,targets,used,miss,elapsedSeconds:(performance.now()-started)/1000})
