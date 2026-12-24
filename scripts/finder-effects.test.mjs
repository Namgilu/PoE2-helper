import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {addEffects} from '../web/finder-effects.js'
import {matchTags} from '../web/finder-tags.js'
import {messages} from '../web/locales/en/finder-effects.js'

const data=JSON.parse(readFileSync(new URL('../web/data/catalog.json',import.meta.url)))
const skills=new Map(data.skills.map(x=>[x.id,x]))
const supports=new Map(data.supports.map(x=>[x.id,x]))
function find(id,patch={},catalog=supports){
 const s={...skills.get(id),...patch}
 const facts=[...s.staticLines||[],...s.facts||[]].map(line=>line.split(' · ').at(-1)).join('\n')
 const matches=new Map()
 addEffects(s,facts,catalog,matches)
 return matches
}

test('explicit effects distinguish direct sources, conditions and existing debuffs',()=>{
 for(const [tag,id,kind] of [
  ['electrocute','Electrocution_Trap','direct'],['electrocute','Shockchain_Arrow','benefit'],
  ['pin','Bone_Cage','direct'],['chill','Ice_Shot','direct'],['chill','Frost_Darts','benefit'],
  ['daze','Wind_Blast','direct'],['daze','Vaulting_Impact','benefit'],
  ['blind','Flash_Grenade','direct'],['blind','Whirlwind_Lance','direct'],
  ['necrotic-poison','Gas_Arrow','direct'],['necrotic-poison','Cobra_Lash','benefit'],
  ['exposure','Frost_Bomb','direct'],['exposure','Primal_Strikes','conditional'],
  ['aftershock','Earthquake','direct'],['aftershock','Seismic_Cry','conditional'],
  ['pierce','High_Velocity_Rounds','direct'],['pierce','Falling_Thunder','conditional'],
  ['rage','Ferocious_Roar','conditional'],['rage','Furious_Slam','benefit'],
  ['infusion','Frost_Bomb','direct'],['infusion','Spark','benefit'],
  ['chain','Galvanic_Rounds','direct'],['chain','Spiral_Volley','conditional'],
  ['chain','Shockchain_Arrow','benefit'],['chain','Cobra_Lash','conditional']
 ]){
  const entry=find(id,{},new Map()).get(tag)
  assert.equal(entry?.kind,kind,id)
  assert.equal(entry.conditional,kind!=='direct',id)
 }
 assert.match(find('Spiral_Volley').get('chain').note,/격분 충전/)
 assert.match(find('Frost_Bomb').get('infusion').note,/냉기 주입/)
 assert.match(find('Rampage').get('rage').note,/격노를 얻지 못/)
})

test('linked support evidence is current, tier-specific and conditional',()=>{
 for(const [tag,id,gem] of [
  ['life-leech','Whirling_Slash','Life_Leech_II'],['mana-leech','Whirling_Slash','Mana_Leech'],
  ['life-leech','Snipers_Mark','Mark_of_Siphoning_II'],['mana-leech','Snipers_Mark','Mark_of_Siphoning_I'],
  ['fork','Eye_of_Winter','Fork'],['electrocute','Lightning_Arrow','Electrocute'],
  ['exposure','Perfect_Strike','Fire_Exposure'],['aftershock','Sunder','Aftershock_I'],
  ['pin','Rain_of_Arrows','Pin'],['daze','Armour_Breaker','Break_Posture']
 ]){
  const match=find(id).get(tag)
  assert.equal(match?.kind,'support',id)
  assert.ok(match.supports.includes(gem),gem)
  assert.ok(!find(id,{supports:[]}).has(tag))
 }
 assert.deepEqual(find('Snipers_Mark').get('life-leech').supports,['Mark_of_Siphoning_II'])
 for(const patch of [{partial:true},{unreviewed:true},{facts:['Cannot Fork']},
  {facts:['Projectiles from Supported Skills Fork','Supported Skills cannot Fork']},
  {facts:['Projectiles from Supported Skills Fork','Level 20 · Supported Skills cannot Fork']}]){
  const changed=new Map(supports).set('Fork',{...supports.get('Fork'),...patch})
  assert.ok(!find('Eye_of_Winter',{},changed).has('fork'))
 }
})

test('integrated tag results retain raw chains and separate skill conditions from support grants',()=>{
 const chains=matchTags(data,{tags:['chain']})
 for(const skill of data.skills.filter(s=>s.tags.includes('연쇄'))){
  const result=chains.find(row=>row.skill===skill)
  assert.ok(result,skill.id)
  assert.notEqual(result.details[0].kind,'support',skill.id)
 }
 assert.equal(chains.find(row=>row.skill.id==='Shockchain_Arrow').details[0].kind,'benefit')
 assert.equal(chains.find(row=>row.skill.id==='Spiral_Volley').details[0].kind,'conditional')
 assert.ok(!chains.some(row=>row.skill.id==='Lightning_Spear'))
 assert.ok(!matchTags(data,{tags:['fork']}).some(row=>row.skill.id==='Blade_Plunge'))
 assert.ok(matchTags(data,{tags:['chill','exposure','infusion']}).some(row=>row.skill.id==='Frost_Bomb'))
 assert.ok(matchTags(data,{tags:['electrocute','trap']}).some(row=>row.skill.id==='Electrocution_Trap'))
})

test('restrictions, incidental mentions and unrelated effects do not create matches',()=>{
 for(const [id,tag] of [
  ['Lightning_Spear','pierce'],['Lightning_Spear','chain'],['Electrocuting_Arrow','pierce'],
  ['Explosive_Grenade','fork'],['Wing_Blast','aftershock'],['Primal_Strikes','chain'],
  ['Armour_Piercing_Rounds','pierce'],['Blood_Hunt','pierce']
 ])assert.ok(!find(id).has(tag),id)
 assert.ok(!find('Eye_of_Winter',{facts:['Projectiles cannot Fork']}).has('fork'))
 assert.ok(!find('Falling_Thunder',{facts:[],staticLines:[]}).has('pierce'))
 assert.equal(find('Spiral_Volley',{unreviewed:true}).size,0)
 const original={note:'raw'}
 const existing=new Map([['chain',original]])
 addEffects(skills.get('Spiral_Volley'),'Chains 2 times per Frenzy Charge Consumed',supports,existing)
 assert.equal(existing.get('chain'),original)
})

test('all effect notes have English text and use only listed support candidates',()=>{
 for(const s of skills.values())for(const result of find(s.id).values()){
  assert.ok(messages[result.note],result.note)
  assert.doesNotMatch(messages[result.note],/[가-힣]/)
  if(result.kind==='support'){
   assert.ok(result.conditional)
   assert.ok(result.supports.length&&result.supports.every(id=>s.supports.includes(id)&&supports.has(id)))
  }
 }
})
