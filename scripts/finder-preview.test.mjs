import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {previewBuild} from '../web/finder-preview.js'
import {matchTags} from '../web/finder-tags.js'
import {finderAnalysis} from '../web/finder-plan.js'
import {planGems} from '../web/gem-planner.js'
import {analyzeSkill} from '../web/skill-rules.js'
import {makeBuildGuide,buildSettings} from '../web/build-guide.js'
import {graphFor} from '../web/guide.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const setup=(id,overrides={})=>{
 const skill=data.skills.find(x=>x.id===id)
 return {skill,role:'Warrior',weapon:skill.groups[0],level:90,gemLevel:20,slots:3,tags:[],focus:'balanced',...overrides}
}
const selected=plan=>plan.supports.filter(s=>s.selected).map(s=>s.id)
const ids=rows=>rows.map(x=>x.id)

test('a Warrior can preview bleeding and melee together with real outgoing modifiers',()=>{
 const opts=setup('Earthquake',{tags:['bleed','melee','bleed']})
 const p=previewBuild(data,opts)
 assert.deepEqual(p.tags,['bleed','melee'])
 assert.ok(p.branches.length&&p.branches.every(b=>data.ascendancies[b.id].role==='Warrior'))
 for(const key of p.tags)assert.ok(p.passives.some(r=>r.matched.includes(key)))
 assert.ok(p.uniques.some(r=>r.item.id==='The_Empty_Roar'&&r.matched.includes('bleed')))
 assert.ok(p.uniques.some(r=>r.item.id==='Venopuncture'&&r.line.includes('출혈의 강도')))
 assert.ok(!p.uniques.some(r=>r.matched.includes('bleed')&&/명중당하면|플레이어에게/.test(r.line)))
 assert.ok(p.affixes.some(r=>r.matched.includes('melee')))
 assert.ok(previewBuild(data,{...opts,level:1}).uniques.every(r=>r.lv<=1))
})

test('pinned bow excludes replacements, exposes its penalty and preserves charge goals',()=>{
 const p=previewBuild(data,setup('Spiral_Volley',{role:'Ranger',branch:'Ranger1',lockedUnique:'Quill_Rain'}))
 assert.equal(p.lockedItem.id,'Quill_Rain')
 assert.ok(p.lockLines.some(l=>l.downside&&l.line.includes('40%')))
 assert.ok(p.derived.includes('projectile'))
 assert.ok(p.passives.some(x=>x.asc&&data.ascendancies.Ranger1.nodes[x.id]))
 assert.ok(p.passives.some(x=>x.node.stats.some(s=>s.includes('Frenzy Charge'))))
 assert.ok(p.supports.some(g=>g.id==='Perpetual_Charge'))
 assert.ok(p.affixes.some(x=>x.group==='화살통'))
 assert.ok(![...p.uniques,...p.affixes].some(x=>x.group==='활'))
})

test('a pinned charge item changes real passive goals and leaves its slot untouched',()=>{
 const opts=setup('Spiral_Volley',{role:'Ranger',branch:'Ranger1',lockedUnique:'Darkray_Vectors',tags:['projectile']})
 const {skill,role,level,weapon,branch,tags,lockedUnique}=opts
 const analysis=finderAnalysis(data,{role,level,build:opts,finderTags:tags,lockedUnique},skill,branch,weapon,analyzeSkill(data,skill,role,branch,{weapon}))
 const p=analysis.finder
 assert.ok(p.derived.includes('frenzy'))
 assert.ok(analysis.passives.some(r=>p.passives.some(x=>r.id===x.id&&x.matched.includes('frenzy'))))
 assert.ok(p.affixes.some(r=>r.text.includes('격분 충전')))
 assert.ok(![...p.affixes,...p.uniques].some(r=>r.group==='장화'))
 assert.deepEqual(selected(planGems(data,skill,{...opts,analysis})),ids(p.supports))
})

test('guide refreshes cached passive goals when filters change and restores only compatible weapons',()=>{
 const {skill,role,level,weapon}=setup('Earthquake')
 const graph=graphFor(data,role)
 const profile={role,level,build:buildSettings(data,{role},skill,{weapon})}
 const guide=makeBuildGuide({state:()=>({data,skill,profile,graph})})
 const initial=guide.goals('',weapon)
 profile.finderTags=['bleed']
 const filtered=guide.goals('',weapon)
 assert.notDeepEqual(filtered.base,initial.base)
 assert.ok(filtered.base.some(id=>graph.nodes[id].stats.some(line=>/Bleeding/.test(line))))
 profile.finderTags=[]
 assert.deepEqual(guide.goals('',weapon),initial)
 const totem=setup('Shockwave_Totem').skill
 assert.equal(buildSettings(data,{role,lockedUnique:'Amor_Mandragora'},totem,{weapon:'철퇴'}).weapon,'원시')
})

test('support preference never overrides constraints or an explicit manual choice',()=>{
 const opts=setup('Rake',{tags:['bleed']})
 const p=previewBuild(data,opts)
 assert.ok(p.affixes.some(m=>m.family==='AilmentEffect'&&m.matched.includes('bleed')))
 assert.ok(p.supports.length>0&&p.supports.every(g=>data.supports.includes(g)))
 assert.ok(!p.supports.some(g=>g.id==='Haemocrystals'))
 const plan=overrides=>planGems(data,opts.skill,{...opts,analysis:{finder:p},...overrides})
 assert.deepEqual(selected(plan({})),ids(p.supports))
 assert.deepEqual(selected(plan({supportIds:[]})),[])
 assert.deepEqual(selected(plan({supportIds:['Rapid_Attacks_II']})),['Rapid_Attacks_II'])
 assert.deepEqual(selected(plan({slots:0})),[])
 assert.ok(plan({level:1}).supports.every(s=>!s.selected||s.minItemLevel<=1))
 const invalid=['Unknown','Brutality_I','Haemocrystals','Perpetual_Charge'].map(id=>({id,auto:true}))
 assert.deepEqual(selected(plan({analysis:{finder:{supports:invalid}}})),[])
})

test('plain gem previews agree with the planner and never fabricate catalogue data',()=>{
 const before=JSON.stringify(data)
 for(const {skill,role,weapon} of matchTags(data,{})){
  const opts={skill,role,weapon,level:71,gemLevel:17,slots:2,spirit:70,focus:'boss'}
  const p=previewBuild(data,opts)
  assert.deepEqual(ids(p.supports),selected(planGems(data,skill,opts)),skill.id)
  assert.ok(p.passives.every(row=>row.node&&!row.asc),skill.id)
  assert.ok(p.uniques.every(({item,line})=>data.items.includes(item)&&!item.partial&&!item.unreviewed&&
   item.stats.includes(line)&&!line.includes('(Hidden)')),skill.id)
 }
 assert.equal(JSON.stringify(data),before)
})
