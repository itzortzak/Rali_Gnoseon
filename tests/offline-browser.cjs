const {chromium,firefox,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const name=process.argv[2]||'chromium',browser=await ({chromium,firefox,webkit}[name]).launch();
 try{
  const context=await browser.newContext({viewport:{width:1280,height:900}});
  await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args);};});
  // WebKit's offline emulation can block file:// navigation itself. Block all HTTP(S) transport while leaving local files accessible.
  await context.route(/^https?:\/\//,route=>route.abort('internetdisconnected'));
  const page=await context.newPage(),errors=[],network=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
  await page.goto(pathToFileURL(path.resolve(__dirname,'..','index.html')).href);
  await page.locator('[data-limit="10"]').click();await page.locator('[data-drive="study"]').click();await page.locator('#startBtn').click();
  for(let i=0;i<10;i++){await page.locator('#choices button').first().click();await page.locator('#nextQuestion').click();}
  assert(await page.locator('#finishTitle').isVisible());assert.match(await page.locator('#learningAccuracy').textContent(),/\/ 10 σωστές/);
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  console.log(name,'offline local file complete quiz PASS');
  await context.close();
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
