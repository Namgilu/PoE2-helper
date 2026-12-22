// Language packs never change catalog fields, game rules, form values or save IDs.
// The Korean source UI remains usable if a pack cannot be loaded.
export const sourceLanguage='ko'
let active=sourceLanguage,registry=[],layers=[],catalog
const loaded=new Map()
export const language=()=>active
export const locales=()=>registry
export const localize=(value,...args)=>{
 for(const layer of layers){
  const answer=layer.translate(value,...args)
  if(answer!==undefined&&answer!==value)return answer
 }
 return value
}
export const localDate=(seconds,options)=>new Date(seconds*1000).toLocaleString(active,options)
export const databasePath=()=>registry.find(entry=>entry.code===active)?.database||'kr'
export function setCatalog(data){
 if(catalog===data)return
 catalog=data
 loaded.clear()
}
export function fallbackChain(code,list){
 const chain=[]
 while(code){
  const def=list.find(l=>l.code===code)
  if(!def||chain.includes(code))throw Error('Invalid language fallback')
  chain.push(code)
  code=def.fallback
 }
 if(chain.at(-1)!==sourceLanguage)throw Error('Missing source language')
 return chain
}
// A partial language can start with a plain JSON file. Advanced packs can
// supply catalog-aware text, plural forms and complete example items.
export function messagePack(messages){
 return {translate(value){
  if(typeof value!=='string')return value
  const key=value.trim()
  return Object.hasOwn(messages,key)&&typeof messages[key]==='string'
   ?value.replace(key,()=>messages[key]):value
 }}
}
async function loadPack(entry){
 const folder='./locales/'+entry.code+'/'
 if(entry.format==='json'){
  const r=await fetch(new URL(folder+'messages.json',import.meta.url))
  if(!r.ok)throw Error('Missing language file')
  return messagePack(await r.json())
 }
 const pack=await import(folder+'index.js')
 return pack.createPack(catalog)
}
export async function useLanguage(requested){
 if(!registry.length)registry=await (await fetch('/locales/index.json')).json()
 const code=registry.find(entry=>entry.code===requested)?.code||sourceLanguage
 const order=fallbackChain(code,registry).filter(entry=>entry!==sourceLanguage)
 const next=[]
 for(const key of order){
  if(!loaded.has(key)){
   loaded.set(key,await loadPack(registry.find(entry=>entry.code===key)))
  }
  next.push(loaded.get(key))
 }
 active=code
 layers=next
}
export function localizeExamples(key,source){
 for(const layer of layers)if(layer.examples?.[key])return layer.examples[key]
 return source
}
