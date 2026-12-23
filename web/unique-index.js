import englishItems from './locales/en/items.js'
import {messages as englishGear} from './locales/en/gear.js'
import {terms as englishTerms} from './locales/en/core.js'

const families={
 weapon:['단검','마법봉','한손 검','한손 철퇴','활','지팡이','양손 검','양손 철퇴','셉터','육척봉','창','쇠뇌','부적','덫'],
 armour:['장갑','장화','갑옷','투구'],
 offhand:['화살통','거대 방패','집중구','버클러','타지','문양 방패'],
 accessory:['목걸이','반지','허리띠']
}
const familyByGroup=new Map(Object.entries(families).flatMap(([key,groups])=>groups.map(g=>[g,key])))
function terms(value){
 const text=String(value??'').normalize('NFKC').toLowerCase().replace(/['’‘ʼ]/gu,'').replace(/(\d)\)%/g,'$1%')
 const words=text.match(/[\p{L}\p{M}]+|\d+(?:\.\d+)?%?/gu)||[]
 // Keep number boundaries even when removing spaces. A query for 40% should
 // not match 140%, a level of 40 or unrelated digits on either side of a dash.
 return words.map(word=>word.replace(/^([\d.]+)/,'#$1#'))
}
const normalize=value=>terms(value).join('')
const lookup=(map,key)=>Object.hasOwn(map,key)?map[key]:''

// Keep each field separate so that phrases cannot span unrelated modifiers.
// English search works even while the Korean UI is active. Only exact source
// lines use the bundled translations, so a new roll won't inherit an old one.
export function makeUniqueIndex(data,translate=v=>v){
 const bases=new Map()
 for(const x of data.items)if(!x.type&&x.en)bases.set(x.group+'|'+x.name,x.en)
 return data.items.filter(x=>x.type).map(item=>{
  const {id,group,type,req,stats=[]}=item
  const name=translate(item.name,id)||item.name
  const baseEn=lookup(englishItems,type)||bases.get(group+'|'+type)||''
  const names=[...new Set([item.name,item.en,name,id].map(normalize).filter(Boolean))]
  const reqEn=req?.replace(/[가-힣]+/gu,word=>word==='레벨'?'Level':lookup(englishTerms,word)||word)
  const fields=[group,lookup(englishTerms,group),translate(group),type,baseEn,translate(type),req,reqEn,translate(req||'')]
  if(group==='쇠뇌')fields.push('석궁') // Same wording as the skill picker.
  const lines=[]
  for(const stat of stats){
   if(stat.includes('(Hidden)'))continue // Not shown in the item details.
   const variants=[stat,lookup(englishItems,stat),lookup(englishGear,stat),translate(stat)]
   lines.push({stat,text:[...new Set(variants.filter(Boolean))].map(normalize).join(' ')})
  }
  const text=[...new Set([...names,...fields.map(normalize),...lines.map(line=>line.text)])].join(' ')
  const match=req?.match(/(?:레벨|\blevel)\s*:?\s*(\d+)/i)
  return {item,level:match?Number(match[1]):null,family:familyByGroup.get(group)||'other',name,baseEn,names,text,lines}
 })
}

// The query can match a mix of item names, groups and stats. Prefer the
// modifier that accounts for the most words, breaking ties by phrase match.
export function matchingUniqueStat(row,query){
 const words=[...new Set(terms(query))]
 if(!words.length)return null
 const phrase=words.join('')
 let best=null,score=0
 for(const {stat,text} of row.lines){
  const count=words.filter(word=>text.includes(word)).length
  const value=2*count+Number(text.includes(phrase))
  if(value>score){best=stat;score=value}
 }
 return best
}

function rank(names,phrase,words){
 if(names.includes(phrase))return 0
 if(names.some(n=>n.startsWith(phrase)))return 1
 if(names.some(n=>n.includes(phrase)))return 2
 if(words.every(word=>names.some(n=>n.includes(word))))return 3
 return 4
}

export function searchUniques(rows,{
 query='',family='',group='',level,onlyLevel=false,onlySaved=false,onlyBuild=false,
 saved=new Set(),build=new Map(),sort='default',locale='ko'
}={}){
 const words=terms(query)
 const hits=rows.filter(row=>
  (!family||row.family===family)&&(!group||row.item.group===group)&&
  (!onlyLevel||(row.level!==null&&row.level<=level))&&
  (!onlySaved||saved.has(row.item.id))&&(!onlyBuild||build.has(row.item.id))&&
  words.every(word=>row.text.includes(word))
 )
 if(sort==='level')return hits.sort((a,b)=>(a.level??Infinity)-(b.level??Infinity))
 if(sort==='name'){
  const {compare}=new Intl.Collator(locale)
  return hits.sort((a,b)=>compare(a.name,b.name))
 }
 if(!words.length)return hits
 const phrase=words.join('')
 const order=new Map(hits.map(row=>[row,rank(row.names,phrase,words)]))
 return hits.sort((a,b)=>order.get(a)-order.get(b))
}
