// Only a disposable local server is used. Patch the two HTTP responses in
// this browser context so the updater and files on disk remain untouched.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const url=process.argv[2]
 assert.match(url||'',/^http:\/\/127\.0\.0\.1:\d+\/$/)
 const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true})
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
  p.setDefaultTimeout(5000)
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  let patched=false
  const digest=()=>patched?'changed':'original'
  const label='신규 분류 <em>test</em>'
  await p.route('**/*',async route=>{
   const u=route.request().url()
   if(!u.startsWith(url)||/\/api\/(ask|gem-analysis|quick-gear)/.test(u)){
    errors.push(u)
    return route.abort()
   }
   if(u===url+'api/updates')return route.fulfill({json:{phase:'ready',auto:false,digest:digest()}})
   if(u!==url+'data/catalog.json')return route.continue()
   const response=await route.fetch()
   const data=await response.json()
   if(patched){
    const gem=data.skills.find(s=>s.id==='Armour_Breaker')
    gem.unreviewed=true
    gem.tags.push(label)
   }
   return route.fulfill({json:data,headers:{'x-catalog':digest()}})
  })
  const show=()=>p.locator('.updateBadge').click()
  const close=()=>p.locator('#dialog [data-do=close]').click()
  await p.goto(url)
  await show()
  await p.waitForSelector('#tagAudit')
  assert.equal(await p.locator('#tagAudit li').count(),0)
  await close()
  patched=true
  await show()
  await p.waitForSelector('#tagAudit li')
  assert.equal((await p.innerText('#tagAudit [data-audit-tag]')).trim(),label)
  assert.equal(await p.locator('#tagAudit li em').count(),0)
  assert.match(await p.innerText('#tagAudit li'),/방어구 파괴자/)
  await p.locator('[data-audit-tag]').click()
  assert.equal(await p.inputValue('#query'),label)
  assert.equal(await p.locator('#library [data-detail=Armour_Breaker]').count(),1)
  await p.locator('nav [data-page=home]').click()
  assert.match(await p.innerText('.updateBadge'),/태그 확인 필요/)
  const saved=p.waitForResponse(r=>r.url()===url+'api/profile'&&r.request().method()==='POST'&&r.request().postDataJSON().language==='en')
  await p.selectOption('#language','en')
  assert.equal((await saved).status(),204)
  await p.reload()
  await p.waitForSelector('html[lang=en] .updateBadge.loss')
  await show()
  assert.match(await p.innerText('#tagAudit'),/Unlisted tags/)
  assert.match(await p.innerText('#tagAudit li'),/Armour Breaker/)
  assert.ok(await p.locator('#tagAudit').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await close()
  patched=false
  await show()
  await p.waitForSelector('#tagAudit li',{state:'detached'})
  assert.match(await p.innerText('#tagAudit'),/Every skill gem category/)
  assert.deepEqual(errors,[])
  console.log('Skill tag audit passed: live refresh, restart, KO/EN, escaped labels, recovered catalogue')
 }finally{await browser.close()}
})()
