// Run against a disposable -temporary -offline server. No AI or game input.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
;(async()=>{
 const url=process.argv[2]
 assert.match(url||'',/^http:\/\/127\.0\.0\.1:\d+\/$/)
 const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true})
 const p=await browser.newPage({viewport:{width:1360,height:920}})
 p.setDefaultTimeout(4000)
 const errors=[],missing={},widths={}
 p.on('pageerror',err=>{errors.push(err.message);console.log(err.message)})
 p.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url())})
 await p.route('**/*',route=>{
  const u=route.request().url()
  if(!u.startsWith(url)||/\/api\/(ask|gem-analysis)$/.test(u)){errors.push(u);return route.abort()}
  return route.continue()
 })
 const click=sel=>p.locator(sel).first().click()
 const lang=async code=>{
  await p.selectOption('#language',code)
  await p.waitForSelector('html[lang="'+code+'"] #language:enabled')
 }
 const capture=async (key,shot=false)=>{
  const {texts,overflow}=await p.evaluate(()=>{
   const root=document.querySelector('dialog[open]')||document.body
   const texts=new Set()
   for(const el of root.querySelectorAll('*')){
    if(!el.getClientRects().length||el.closest('#language,[data-original],textarea,script,style'))continue
    const strings=[el.getAttribute('placeholder'),el.getAttribute('aria-label'),el.title,...[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent)]
    for(const s of strings)if(typeof s==='string'&&/[가-힣]/.test(s))texts.add(s.trim())
   }
   return {texts:[...texts],overflow:document.documentElement.scrollWidth-innerWidth}
  })
  missing[key]=texts
  if(overflow>0)widths[key]=overflow
  console.log(key,texts.length,overflow)
  if(shot)await p.screenshot({path:'.cache/english-'+key+'.png'})
 }
 const nav=name=>click('nav [data-page="'+name+'"]')
 const close=()=>click('#dialog [data-do=close]')
 try{
  await p.goto(url)
  await p.waitForSelector('.lab-tabs')
  assert.equal(await p.inputValue('#language'),'ko')
  const saved=p.waitForResponse(r=>r.url().endsWith('/api/profile')&&r.request().method()==='POST'&&r.request().postDataJSON().language==='en')
  await lang('en')
  await saved
  await capture('home',true)
  assert.equal(await p.innerText('h1'),'Lightning Arrow')
  await p.reload()
  await p.waitForSelector('.lab-tabs')
  assert.equal(await p.inputValue('#language'),'en')
  await click('[data-do=pick]')
  await capture('gems',true)
  await p.fill('#dialog input[type=search]','Spiral Volley')
  await click('[data-select=Spiral_Volley]')
  await p.selectOption('#lab-branch','Ranger1')
  await p.fill('#lab-level','90')
  await p.press('#lab-level','Tab')
  await capture('volley',true)
  await click('[data-detail=Spiral_Volley]')
  await capture('detail',true)
  await close()
  for(const which of ['support','spirit','passive','gear','dps']){
   await click('.lab-tabs [data-guide="'+which+'"]')
   await capture(which)
  }
  await click('[data-cmd=example]')
  const total=await p.innerText('#dpsTotal')
  assert.ok(Number(total.replace(/,/g,''))>0,'English example DPS')
  await lang('ko')
  assert.equal(await p.innerText('#dpsTotal'),total)
  await lang('en')
  assert.equal(await p.innerText('#dpsTotal'),total)
  for(const k of await p.locator('[data-dps-tab]').evaluateAll(nodes=>nodes.map(n=>n.dataset.dpsTab))){
   await click('[data-dps-tab="'+k+'"]')
   await capture('dps-'+k)
  }
  await click('[data-dps-tab=test]')
  await click('#openVolleySheet')
  await capture('worksheet')
  await nav('tree')
  await capture('tree',true)
  await lang('ko')
  await lang('en')
  await nav('planner')
  for(const code of ['ko','en']){
   await lang(code)
   const layout=await p.evaluate(()=>{
    const globe=document.querySelector('.language svg').getBoundingClientRect()
    return ['#language','#role'].map(id=>{
     const select=document.querySelector(id),css=getComputedStyle(select),rect=select.getBoundingClientRect()
     return {height:rect.height,arrow:css.backgroundImage.includes('dropdown.svg')&&parseFloat(css.paddingRight)>=26,
      clear:id==='#role'||rect.left+parseFloat(css.paddingLeft)>=globe.right+6}
    })
   })
   assert.ok(layout.every(field=>field.height>=38&&field.clear&&field.arrow),code+' dropdown layout '+JSON.stringify(layout))
  }
  for(const key of ['level','diagnosis','acts','craft','sim']){
   await click('.plan-tabs [data-plan="'+key+'"]')
   await capture('planner-'+key)
  }
  await nav('compare')
  await click('[data-do=weapon]')
  await capture('comparison',true)
  const custom='나의 장비 · my gear'
  await p.fill('#item0',custom)
  await lang('ko')
  assert.equal(await p.inputValue('#item0'),custom)
  await lang('en')
  assert.equal(await p.inputValue('#item0'),custom)
  await click('#quickLaunch')
  await click('#quickTry')
  await capture('quick',true)
  await close()
  await nav('library')
  for(const lib of ['skill','support','spirit','base','unique']){
   await click('[data-lib="'+lib+'"]')
   await capture('library-'+lib)
  }
  await p.fill('#query',"Winter's Bite")
  await click('[data-detail=Winters_Bite]')
  await capture('unique',true)
  await close()
  await nav('home')
  for(const action of ['updates','sources','ai']){
   await click('[data-do="'+action+'"]')
   await capture(action)
   if(action==='ai'){await click('#dialog [data-do=gemSettings]');await capture('ai-setup')}
   await close()
  }
  await click('[data-do=volley]')
  await capture('practice')
  await click('[data-do=leaveVolley]')
  await click('.lab-tabs [data-guide=summary]')
  await p.evaluate(()=>window.scrollTo(0,0))
  for(const width of [1024,768,420,360]){
   await p.setViewportSize({width,height:900})
   await capture('narrow'+width,width===420)
   assert.ok(await p.evaluate(()=>document.querySelector('#role').getBoundingClientRect().right<=document.querySelector('#lab-branch').getBoundingClientRect().left),'class field overlapping Ascendancy at '+width)
  }
  await lang('ko')
  assert.equal(await p.innerText('h1'),'나선 사격 공세')
  // Test a small additional locale without installing it or writing it to disk.
  await p.route('**/locales/index.json',async route=>{
   const rows=await (await route.fetch()).json()
   rows.push({code:'fr',label:'Français',format:'json',fallback:'en',database:'us'})
   await route.fulfill({json:rows})
  })
  await p.route('**/locales/fr/messages.json',route=>route.fulfill({json:{'스킬 선택':'Choisir une compétence'}}))
  await p.route('**/api/profile',async route=>{
   if(route.request().method()==='POST')return route.fulfill({status:204})
   await route.fulfill({json:{language:'fr',role:'Ranger',skill:'Spiral_Volley'}})
  })
  await p.reload()
  await p.waitForSelector('html[lang=fr] .lab-tabs')
  assert.equal(await p.innerText('[data-do=pick]'),'Choisir une compétence')
  assert.equal(await p.innerText('nav [data-page=tree]'),'Passive Tree')
  assert.equal(await p.innerText('h1'),'Spiral Volley')
  await lang('en')
  assert.equal(await p.innerText('[data-do=pick]'),'Choose skill')
  await lang('ko')
  assert.equal(await p.innerText('[data-do=pick]'),'스킬 선택')
  console.log('Partial third-language pack and fallback OK')
  assert.deepEqual(errors,[])
  assert.deepEqual(widths,{})
  assert.deepEqual(Object.entries(missing).filter(([,lines])=>lines.length),[])
 }finally{
  fs.writeFileSync('.cache/en-missing.json',JSON.stringify(missing,null,1))
  console.log(errors,widths)
  await p.evaluate(()=>{document.querySelector('dialog')?.close();document.querySelector('footer [data-do=exit]')?.click()}).catch(()=>{})
  await p.waitForTimeout(150)
  await browser.close()
 }
})().catch(err=>{console.error(err);process.exitCode=1})
