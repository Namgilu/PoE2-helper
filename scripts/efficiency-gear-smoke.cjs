// Fresh temporary loopback server only. Simulate the native copy callback
// without clipboard access, OS key registration, a game or external traffic.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const bow='Item Class: Bows\nRarity: Rare\nWarden Bow\n--------\nPhysical Damage: 30-54\nCritical Hit Chance: 5%\nAttacks per Second: 1.20\n--------\n20% increased Attack Speed\n50% increased Physical Damage\nAdds 2 to 6 Physical Damage\n25% increased Spell Damage\nPrivateCanary <script>bad()</script>'
const current='아이템 종류: 활\n희귀도: 희귀\n기준 활\n--------\n물리 피해: 20-30\n치명타 명중 확률: 5%\n초당 공격 횟수: 1.20\n--------\n공격 속도 10% 증가'
const secrets=/PrivateCanary|Warden Bow|기준 활|Physical Damage: 30-54|Adds 2 to 6|<script>bad/
;(async()=>{
 const url=process.argv[2]
 assert.match(url||'',/^http:\/\/127\.0\.0\.1:\d+\/$/)
 const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true})
 const p=await browser.newPage({viewport:{width:1360,height:920},serviceWorkers:'block'})
 p.setDefaultTimeout(5000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',route=>{
  const r=route.request()
  if(!r.url().startsWith(url)||/\/api\/(?:ask|gem-analysis|quick-gear)/.test(r.url())||secrets.test(r.url()+(r.postData()||''))){
   errors.push('Unexpected outbound data or request')
   return route.abort()
  }
  return route.continue()
 })
 const click=s=>p.locator(s).first().click()
 const inspect=async selector=>{
  const target=p.locator(selector)
  assert.equal(await target.locator('button.eff-line').count(),3)
  assert.match(await target.innerText(),/★★★★★/)
  assert.doesNotMatch(await target.innerText(),secrets)
  assert.equal(await target.locator('script').count(),0)
 }
 const pair=async()=>{
  await p.waitForSelector('#efB')
  assert.equal(await p.inputValue('#efB'),'localFlat')
  assert.deepEqual(await p.locator('.ef-b input').evaluateAll(ls=>ls.map(el=>el.value)),['2','6'])
 }
 let disposable=false
 try{
  const [profile]=await Promise.all([p.waitForResponse(r=>r.url()===url+'api/profile'&&r.request().method()==='GET'),p.goto(url)])
  assert.deepEqual(await profile.json(),{},'Start a fresh -temporary -offline server')
  disposable=true
  await p.waitForSelector('.lab-tabs')
  const result=await p.evaluate(value=>window.quickGearEvaluate(value),bow)
  assert.deepEqual(Object.keys(result).sort(),['body','title','tone'])
  assert.doesNotMatch(JSON.stringify(result),secrets)
  assert.ok(result.body.split('\n').length<=4&&result.body.split('\n').every(s=>[...s].length<=110))
  assert.match(result.body,/옵션 기여/)
  await click('#quickLaunch')
  await inspect('#quickEfficiency')
  assert.match(await p.innerText('#quickEfficiency'),/현재 스킬 계산에서 제외/)
  await click('#quickForget')
  assert.equal(await p.locator('#quickEfficiency .eff-line').count(),0)
  await p.fill('#quickText',bow)
  await click('#quickCheck')
  await p.locator('#quickEfficiency button.eff-line').filter({hasText:'2–6'}).click()
  await pair()
  await click('[data-guide=gear]')
  await click('.gear-compare summary')
  await p.fill('[data-gear-paste="1"]',bow)
  await inspect('[data-gear-efficiency] [data-item-values="1"]')
  await click('nav [data-page=compare]')
  await p.fill('#item0',current)
  await p.fill('#item1',bow)
  const candidate='#compareEfficiency [data-item-values="1"]'
  await inspect(candidate)
  await p.selectOption('#language','en')
  await p.waitForSelector('html[lang=en] #language:enabled')
  assert.doesNotMatch(await p.innerText('#compareEfficiency'),/[가-힣]/)
  await p.setViewportSize({width:390,height:844})
  assert.ok(await p.locator('#compareEfficiency').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Comparison overflow')
  await p.locator(candidate+' button.eff-line').filter({hasText:'2–6'}).click()
  await pair()
  assert.deepEqual(errors,[])
  console.log('Gear efficiency passed: quick summary, no raw copy exposure, stars, KO/EN, three entry points and option B')
 }finally{
  if(disposable)await p.evaluate(()=>{document.querySelector('dialog')?.close();document.querySelector('footer [data-do=exit]')?.click()}).catch(()=>{})
  await browser.close()
 }
})().catch(err=>{console.error(err);process.exitCode=1})
