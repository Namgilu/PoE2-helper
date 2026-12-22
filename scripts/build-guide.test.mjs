import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildSettings,clearGemChoices} from '../web/build-guide.js'
import {allocationModel,hitModel,validOrder} from '../web/optimizer.js'
import {graphFor} from '../web/guide.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const role={role:'Ranger'}
const volley=data.skills.find(x=>x.id==='Spiral_Volley')
const spirit=data.spirits.find(x=>x.supports.length)
test('restores only current class, skill and spirit links, preserving explicit empty selections',()=>{
 const saved={branch:'Ranger1',ascPoints:8,focus:'boss',weapon:'invalid',extra:24,spirit:60,slots:3,
  supportIds:['removed',volley.supports[0],volley.supports[0]],spiritIds:[],
  spiritSupports:{removed:['removed'],[spirit.id]:['removed',spirit.supports[0]]}}
 const b=buildSettings(data,role,volley,saved)
 assert.equal(b.branch,'Ranger1')
 assert.equal(b.weapon,volley.groups[0])
 assert.deepEqual(b.supportIds,[volley.supports[0]])
 assert.deepEqual(b.spiritIds,[])
 assert.deepEqual(b.spiritSupports,{[spirit.id]:[spirit.supports[0]]})
 const other=buildSettings(data,{role:'Witch'},volley,b)
 assert.equal(other.branch,'')
 assert.equal(other.ascPoints,0)
 clearGemChoices(b)
 assert.equal(b.supportIds,undefined)
 assert.equal(b.spiritIds,undefined)
 assert.deepEqual(b.spiritSupports,{})
 assert.equal(b.extra,24)
 assert.equal(b.spirit,60)
 assert.equal(b.focus,'boss')
})
test('legacy profile and out-of-range inputs have safe defaults',()=>{
 const defaults=buildSettings(data,role,volley,null)
 assert.equal(defaults.spirit,0)
 assert.equal(defaults.slots,3)
 assert.equal(defaults.gemLevel,volley.tier)
 const b=buildSettings(data,role,volley,{level:1,slots:12,spirit:-5,focus:'x',extra:91,gemLevel:32})
 assert.deepEqual([b.slots,b.spirit,b.focus,b.extra,b.gemLevel],[5,0,'balanced',60,20])
})
test('indirect and unreviewed skills cannot display a direct hit estimate',()=>{
 const summon=data.skills.find(x=>x.id==='Skeletal_Sniper')
 assert.equal(hitModel(summon,{}),null)
 assert.equal(hitModel({...volley,unreviewed:true},{}),null)
 const m=allocationModel(summon,{})
 assert.ok(m.indirect)
 assert.equal(m.category,'소환수')
 assert.deepEqual(m.effects({stats:['Minions deal 15% increased Damage','Minions deal 15% less Damage']}).lines,['Minions deal 15% increased Damage'])
 const graph=graphFor(data,role.role)
 const first=Object.keys(graph.dist).find(id=>graph.dist[id]===1&&graph.nodes[id].kind==='normal')||Object.keys(graph.dist).find(id=>graph.dist[id]===1)
 assert.ok(validOrder(graph,[first],1))
 assert.ok(!validOrder(graph,[first,first],2))
 assert.ok(!validOrder(graph,[first],2))
 assert.ok(!validOrder(graph,['missing'],1))
})
