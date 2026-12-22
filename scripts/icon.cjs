// Rasterize the app's own vector mark for packaging on macOS.
const {chromium}=require('playwright')
const fs=require('node:fs')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true})
 try{
  const p=await browser.newPage({viewport:{width:1024,height:1024}})
  const mark=fs.readFileSync('web/mark.svg','utf8').replace('<svg ','<svg x="196" y="196" width="632" height="632" ')
  await p.setContent(`<style>body{margin:0}</style><svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
    <defs><radialGradient id="gradient" cx="38%" cy="30%" r="75%">
    <stop stop-color="#214442"/><stop offset="1" stop-color="#0b1018"/></radialGradient></defs>
    <rect x="96" y="96" width="832" height="832" rx="188" fill="url(#gradient)" stroke="#354452" stroke-width="6"/>
    ${mark}</svg>`)
  fs.mkdirSync('assets',{recursive:true})
  await p.screenshot({path:'assets/AppIcon.png',omitBackground:true})
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
