import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fallbackChain,messagePack} from '../web/locale.js'
import {createPack} from '../web/locales/en/index.js'
import {nodeStats} from '../web/tree.js'

const read=path=>JSON.parse(readFileSync(new URL('../web/'+path,import.meta.url)))
const locales=read('locales/index.json'),data=read('data/catalog.json')
const original=JSON.stringify(data)
const {translate:t}=createPack(data)

test('language registry and inherited translations',async()=>{
 assert.equal(new Set(locales.map(x=>x.code)).size,locales.length)
 for(const entry of locales){
  assert.ok(entry.label&&entry.answerLanguage&&entry.database)
  assert.equal(fallbackChain(entry.code,locales).at(-1),'ko')
  if(entry.format==='json')assert.ok(read('locales/'+entry.code+'/messages.json'))
  else if(entry.code!=='ko')assert.equal(typeof (await import('../web/locales/'+entry.code+'/index.js')).createPack,'function')
 }
 assert.deepEqual(fallbackChain('fr-CA',[...locales,{code:'fr-CA',fallback:'fr'},{code:'fr',fallback:'en'}]),['fr-CA','fr','en','ko'])
 assert.throws(()=>fallbackChain('loop',[{code:'loop',fallback:'loop'}]))
 assert.throws(()=>fallbackChain('../other',locales))
})
test('partial JSON packs preserve punctuation and defer missing strings',()=>{
 const {translate}=messagePack({'스킬 선택':'Choisir une compétence','자료 출처':'Sources'})
 assert.equal(translate(' 스킬 선택 '),' Choisir une compétence ')
 assert.equal(translate('빌드 가이드'),'빌드 가이드')
 assert.equal(translate('constructor'),'constructor')
})
test('all bundled skill, support and Spirit names, descriptions and tags have English text',()=>{
 for(const g of [...data.skills,...data.supports,...data.spirits]){
  assert.equal(t(g.name,g.id),g.en)
  assert.ok(g.descEn&&!/[가-힣]/.test(g.descEn),g.id)
  assert.equal(t(g.desc,g.id),g.descEn)
  for(const tag of [...g.tags,...(g.groups||[])])assert.doesNotMatch(t(tag),/[가-힣]/)
 }
})
test('gear names use stable IDs and values stay in the original catalog',()=>{
 for(const item of data.items){
  assert.equal(t(item.name,item.id),item.en)
  for(const line of item.stats)assert.doesNotMatch(t(line),/[가-힣]/,item.id+' '+line)
 }
 assert.equal(JSON.stringify(data),original)
})
test('guide, linked passives and dynamic labels',()=>{
 assert.equal(t(' 주력 스킬 '),' Main skill ')
 assert.equal(t('활 · 13등급'),'Bow · Tier 13')
 assert.equal(t('스킬 젬 · 231개'),'Skill gems · 231')
 assert.equal(t('나선 사격 공세'),'Spiral Volley')
 assert.equal(t('데드아이'),'Deadeye')
 assert.equal(t('untranslated input 12%'),'untranslated input 12%')
 const node=Object.values(data.nodes).find(n=>n.ko?.length&&n.stats.length===n.ko.length)
 assert.equal(t(nodeStats(node)[0]),node.stats[0])
})
