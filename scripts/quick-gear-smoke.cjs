// Temporary/offline loopback app only. Simulate the two native bridges. No
// system clipboard, OS hotkeys or game are accessed by these browser tests.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const bow='아이템 종류: 활\n희귀도: 희귀\n붉은 나뭇가지\n--------\n물리 피해: 12-24\n치명타 명중 확률: 5%\n초당 공격 횟수: 1.25'
const upgrade='Item Class: Bows\r\nRarity: Rare\r\nWarden Bow\r\n--------\r\nPhysical Damage: 16-32\r\nCritical Hit Chance: 5%\r\nAttacks per Second: 1.20'
;(async()=>{
 const url=process.argv[2]
 assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
 fs.mkdirSync('.cache',{recursive:true})
 const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true})
 const p=await browser.newPage({viewport:{width:1360,height:950}})
 const failures=[]
 p.on('pageerror',err=>failures.push(err.message))
 p.setDefaultTimeout(5000)
 await p.route('**/*',route=>{
  const req=route.request(),target=req.url()
  if(!target.startsWith(url)||/\/api\/(?:ask|gem-analysis|quick-gear)/.test(target)||/나뭇가지|Warden Bow|개인메모/.test(req.postData()||'')){
   failures.push('Unexpected web request')
   return route.abort()
  }
  return route.continue()
 })
 await p.addInitScript(()=>{
  window.bindings=[]
  if(location.hash==='#mac'){
   window.webkit={messageHandlers:{quickGear:{postMessage:command=>{
    window.bindings.push(command)
    window.dispatchEvent(new CustomEvent('quickgear-status',{detail:{enabled:command!=='disable',message:''}}))
   }}}}
  }
  if(location.hash==='#win'){
   window.addEventListener('DOMContentLoaded',()=>document.querySelector('meta[name=platform]').content='windows')
   const original=window.fetch
   window.fetch=async (url,options)=>{
    if(url==='/api/quick-gear/start'){
     window.bindings.push(JSON.parse(options.body))
     if(window.refuse)return new Response('단축키 충돌',{status:503})
     const stream=new ReadableStream({start(c){
      const emit=obj=>c.enqueue(new TextEncoder().encode(JSON.stringify(obj)+'\n'))
      emit({ready:true})
      window.pushGear=text=>emit({id:'once',text})
      options.signal.addEventListener('abort',()=>{c.close();window.bindings.push('aborted')})
     }})
     return new Response(stream)
    }
    if(url==='/api/quick-gear/result'){
     window.quickNoticeResult=JSON.parse(options.body)
     return new Response(null,{status:204})
    }
    return original(url,options)
   }
  }
 })
 const click=s=>p.locator(s).first().click()
 const shown=s=>p.locator(s).isVisible()
 const verdict=()=>p.innerText('#quickResult')
 const selectSkill=async id=>{await click('[data-do=pick]');await click('[data-select="'+id+'"]')}
 const enter=async mode=>{
  await p.goto('about:blank')
  await p.goto(url+'#'+mode)
  await p.waitForSelector('#quickLaunch')
 }
 const screenshot=async name=>{
  await p.mouse.move(3,3)
  await p.waitForTimeout(160)
  await p.screenshot({path:'.cache/'+name+'.png'})
 }
 try{
  await enter('mac')
  await selectSkill('Spiral_Volley')
  await p.selectOption('#lab-branch','Ranger1')
  await p.fill('#lab-level','90')
  await p.keyboard.press('Tab')
  await click('#quickLaunch')
  assert.ok((await p.innerText('.qg-build')).includes('데드아이'))
  assert.deepEqual(await p.evaluate(()=>window.bindings),[])
  await p.selectOption('#quickKey','F9')
  await p.evaluate(()=>document.querySelector('#quickGearToggle').click())
  assert.deepEqual(await p.evaluate(()=>window.bindings),[])
  await click('#quickGearToggle')
  assert.deepEqual(await p.evaluate(()=>window.bindings),['enable-F9'])
  assert.ok(await p.isDisabled('#quickKey'))
  await click('.qg-practice summary')
  await click('#quickSample')
  assert.ok(await p.locator('#quickSample').evaluate(el=>el.selectionEnd-el.selectionStart===el.value.length))
  await click('.qg-practice summary')
  await click('#quickTry')
  assert.match(await verdict(),/민첩 13 부족/)
  assert.match(await verdict(),/화염 27%p 부족/)
  await screenshot('quick-gear-mac')
  await click('#quickGearToggle')
  await p.selectOption('#quickKey','F10')
  await click('#quickGearToggle')
  await click('#quickGearToggle')
  assert.deepEqual(await p.evaluate(()=>window.bindings),['enable-F9','disable','enable-F10','disable'])
  await p.fill('#quickText',bow)
  await click('#quickPin')
  assert.ok(await shown('#quickRegistered button'))
  await p.fill('#quickText','개인메모')
  await click('#quickPin')
  assert.equal(await p.locator('[data-unpin]').count(),1)
  await p.fill('#quickText',upgrade)
  await click('#quickCheck')
  assert.match(await verdict(),/22.5 → 28.8/)
  assert.match(await verdict(),/예상 스킬 DPS/)
  await screenshot('quick-gear-dps')
  await click('#quickClear')
  await click('#dialog [data-do=close]')
  await p.evaluate(text=>window.quickGearEvaluate(text),upgrade)
  await click('[data-page=compare]')
  await click('#main [data-do=quickGear]')
  assert.match(await verdict(),/22.5 → 28.8/)
  await click('[data-unpin]')
  await p.evaluate(text=>window.quickGearEvaluate(text),upgrade)
  assert.doesNotMatch(await verdict(),/22\.5/)
  await p.evaluate(()=>window.quickGearEvaluate('개인메모 <img src=x onerror=alert(1)>'))
  assert.doesNotMatch(await verdict(),/개인메모/)
  assert.equal(await p.locator('#quickResult img').count(),0)
  await click('#quickForget')
  assert.equal(await shown('#quickResult'),false)
  for(const width of [1060,920,760,420,360]){
   await p.setViewportSize({width,height:850})
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth+1),'overflow '+width)
  }
  await p.setViewportSize({width:1360,height:950})
  await click('#dialog [data-do=close]')
  await click('nav [data-page=home]')
  await selectSkill('Spark')
  await click('#quickLaunch')
  await p.evaluate(text=>window.quickGearEvaluate(text),upgrade)
  assert.match(await verdict(),/장비 조합|계열/)
  await enter('win')
  await selectSkill('Spiral_Volley')
  await click('#quickLaunch')
  await p.selectOption('#quickKey','F9')
  await click('#quickGearToggle')
  await p.waitForFunction(()=>window.pushGear&&document.querySelector('#quickGearToggle').ariaPressed==='true')
  await p.evaluate(text=>window.pushGear(text),upgrade)
  await p.waitForFunction(()=>window.quickNoticeResult?.id==='once')
  const result=await p.evaluate(()=>window.quickNoticeResult)
  assert.match(result.body,/나선 사격 공세/)
  assert.ok(!result.text&&!result.body.includes('Rarity:'))
  await screenshot('quick-gear-windows')
  await click('#quickGearToggle')
  assert.deepEqual(await p.evaluate(()=>window.bindings),[{enable:true,key:'F9'},'aborted'])
  await p.evaluate(()=>window.refuse=true)
  await click('#quickGearToggle')
  await p.waitForFunction(()=>document.querySelector('#quickNotice').innerText.includes('충돌'))
  assert.ok(!await p.isDisabled('#quickKey'))
  assert.equal(await p.innerText('#quickState'),'꺼짐')
  await p.reload()
  await click('#quickLaunch')
  assert.equal(await shown('#quickResult'),false)
  assert.equal(await p.locator('#quickRegistered button').count(),0)
  assert.deepEqual(failures,[])
  console.log('Quick gear UI passed: opt-in shortcuts, simulated native events, privacy, build switching, loss warnings, window cleanup')
 }catch(err){
  console.error(err,failures)
  await screenshot('quick-error')
  throw err
 }finally{
  await p.evaluate(()=>document.querySelector('dialog')?.close()).catch(()=>{})
  await click('footer [data-do=exit]').catch(()=>{})
  await browser.close()
 }
})().catch(()=>process.exitCode=1)
