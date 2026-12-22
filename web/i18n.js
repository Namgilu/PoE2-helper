import {language,locales,localize,useLanguage,databasePath} from './locale.js'

// Retain the original text only for the lifetime of its DOM node. A page can
// switch languages without remounting forms, canvas state or unsaved drafts.
const originals=new WeakMap()
const attrs=['title','aria-label','placeholder','alt','aria-description','label']
const ignored='textarea,script,style,.paper,[contenteditable],[data-original],#language'
function renderField(node,field,raw,write){
 const prior=originals.get(node)?.[field]
 const source=prior?.display===raw?prior.source:raw
 const entry=field==='text'?node.parentElement.closest('[data-detail],[data-entry],[data-select]')?.dataset:null
 const display=field==='href'?source.replace('https://poe2db.tw/kr/','https://poe2db.tw/'+databasePath()+'/'):localize(source,entry?.entry||entry?.detail||entry?.select)
 if(display===raw)return
 if(!originals.has(node))originals.set(node,{})
 originals.get(node)[field]={source,display}
 write(display)
}
function update(node){
 if(node.nodeType===Node.TEXT_NODE){
  if(!node.parentElement||node.parentElement.closest(ignored))return
  if(node.parentElement.tagName==='OPTION'&&!node.parentElement.hasAttribute('value'))node.parentElement.value=node.parentElement.value
  renderField(node,'text',node.data,v=>node.data=v)
 }else if(node.nodeType===Node.ELEMENT_NODE){
  for(const attr of attrs)if(node.hasAttribute(attr))renderField(node,attr,node.getAttribute(attr),v=>node.setAttribute(attr,v))
  if(node.matches('a[href^="https://poe2db.tw/"]'))renderField(node,'href',node.getAttribute('href'),v=>node.setAttribute('href',v))
 }
}
function visit(root){
 if(!root.isConnected)return
 update(root)
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT)
 while(walker.nextNode())update(walker.currentNode)
}
const observer=new MutationObserver(list=>{
 const dirty=new Set()
 for(const item of list){
  if(item.type==='childList')for(const n of item.addedNodes)dirty.add(n)
  else dirty.add(item.target)
 }
 for(const n of dirty)if(!dirty.has(n.parentNode))visit(n)
})
function apply(){
 observer.disconnect()
 const code=language()
 const element=document.documentElement
 element.lang=code
 element.dir=locales().find(entry=>entry.code===code)?.dir||'ltr'
 document.title=localize('유배자 길잡이')+' · PoE 2'
 document.querySelector('#language').value=code
 visit(document.body)
 observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs})
 window.dispatchEvent(new Event('localechange'))
 window.webkit?.messageHandlers?.language?.postMessage(code)
}
export async function setupLanguages(initial,changed,failed){
 const selector=document.querySelector('#language')
 try{
  await useLanguage(initial)
 }catch{
  await useLanguage('ko')
  failed()
 }
 for(const {code,label} of locales()){
  const option=new Option(label,code)
  option.lang=code
  selector.add(option)
 }
 selector.disabled=false
 selector.addEventListener('change',async()=>{
  const requested=selector.value
  selector.disabled=true
  try{
   await useLanguage(requested)
   apply()
   changed(language())
  }catch{
   selector.value=language()
   failed()
  }finally{selector.disabled=false}
 })
 apply()
}
