const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'));
const server=http.createServer((req,res)=>{
 if(req.url==='/'||req.url==='/index.html'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);}
 else{res.writeHead(404);res.end();}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const fallback of [false,true]){
   const context=await browser.newContext({viewport:{width:1280,height:900},deviceScaleFactor:2});
   if(fallback)await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args);};});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url);
   const quality=page.locator('#graphicsQuality');
   await quality.selectOption('low');
   await page.waitForFunction(()=>{const c=document.querySelector('#world');return c.width===Math.max(1,Math.floor(c.clientWidth*.65));});
   const low=await page.locator('#world').evaluate(c=>c.width*c.height);
   await quality.selectOption('high');
   await page.waitForFunction(()=>{const c=document.querySelector('#world');return c.width===Math.floor(c.clientWidth*1.65);});
   const high=await page.locator('#world').evaluate(c=>c.width*c.height);
   assert(high>low*4);
   assert.match(await page.locator('#graphicsStatus').textContent(),fallback?/Canvas/:/WebGL/);
   if(!fallback){
    const drawn=await page.locator('#world').evaluate(c=>{
     const gl=c.getContext('webgl');if(!gl)return false;
     const pixels=new Uint8Array(4);gl.readPixels(c.width>>1,c.height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
     return gl.getError()===gl.NO_ERROR;
    });
    assert(drawn,'WebGL context or rendering error');
   }
   await page.reload();assert.equal(await quality.inputValue(),'high');
   await page.locator('[data-limit="10"]').click();
   await page.locator('[data-drive="auto"]').click();
   await page.locator('#startBtn').click();
   await page.locator('#pauseControl').click();
   await page.locator('#pauseGraphicsQuality').selectOption('medium');
   assert.equal(await quality.inputValue(),'medium');
   await page.locator('#pauseSaveExit').click();
   assert(await page.locator('#continueSaved').isVisible());
   await page.locator('#continueSaved').click();
   assert(await page.locator('#resumeBtn').isVisible());
   assert.equal(await page.locator('#pauseGraphicsQuality').inputValue(),'medium');
   assert.deepEqual(errors,[]);
   console.log(fallback?'Canvas fallback PASS':'WebGL PASS', 'low/high pixels',low,high);
   await context.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.close());
