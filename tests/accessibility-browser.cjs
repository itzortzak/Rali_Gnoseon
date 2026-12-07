const {chromium,firefox,webkit}=require('playwright');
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
 const name=process.argv[2]||'chromium';
 const browser=await ({chromium,firefox,webkit}[name]).launch();
 try{
  for(const viewport of [{width:320,height:740},{width:740,height:420},{width:1280,height:900}]){
   const context=await browser.newContext({viewport,hasTouch:true,reducedMotion:'reduce'});
   await context.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args);};
    Object.defineProperty(HTMLElement.prototype,'requestFullscreen',{value:undefined,configurable:true});
   });
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('dialog',d=>d.accept());
   await page.goto(url);
   const reading=page.locator('#readingSize');
   assert.equal(await page.locator('#drivingDock').evaluate(el=>el.inert),true);
   await reading.selectOption('large');
   assert(await page.locator('#stage').evaluate(el=>el.classList.contains('large-text')));
   await page.locator('#fullscreenIntro').click();
   assert(await page.locator('#stage').evaluate(el=>el.classList.contains('presentation-mode')));
   const box=await page.locator('#stage').boundingBox();
   assert(Math.abs(box.width-viewport.width)<2&&Math.abs(box.height-viewport.height)<2);
   await page.locator('#fullscreenIntro').click();
   await page.reload();assert.equal(await reading.inputValue(),'large');
   await page.locator('[data-limit="10"]').click();
   await page.locator('[data-drive="manual"]').click();
   await page.locator('#startBtn').click();
   assert.equal(await page.evaluate(()=>document.activeElement.id),'world');
   assert.equal(await page.locator('#drivingDock').evaluate(el=>el.inert),false);
   const controls=await page.locator('#touchControls').boundingBox(),route=await page.locator('.routebar').boundingBox();
   assert(controls&&route);
   const overlapX=Math.min(controls.x+controls.width,route.x+route.width)-Math.max(controls.x,route.x);
   const overlapY=Math.min(controls.y+controls.height,route.y+route.height)-Math.max(controls.y,route.y);
   assert(overlapX<=1||overlapY<=1,'Touch controls overlap route info');
   const gas=page.locator('[data-key="ArrowUp"]'),right=page.locator('[data-key="ArrowRight"]');
   const ptr=(button,type,id)=>button.dispatchEvent(type,{pointerId:id,pointerType:'touch',button:0,bubbles:true,cancelable:true});
   await ptr(gas,'pointerdown',1);await ptr(right,'pointerdown',2);
   assert(await gas.evaluate(el=>el.classList.contains('pressed')));
   assert(await right.evaluate(el=>el.classList.contains('pressed')));
   await ptr(right,'pointercancel',2);
   assert(await gas.evaluate(el=>el.classList.contains('pressed')));
   assert(!(await right.evaluate(el=>el.classList.contains('pressed'))));
   await page.locator('#pauseControl').click();
   assert.equal(await page.evaluate(()=>document.activeElement.id),'pauseTitle');
   assert(!(await gas.evaluate(el=>el.classList.contains('pressed'))));
   assert(await page.locator('#drivingDock').evaluate(el=>el.inert));
   await page.locator('#pauseReadingSize').selectOption('normal');
   assert.equal(await reading.inputValue(),'normal');
   await page.locator('#pauseSaveExit').click();
   assert.equal(await page.evaluate(()=>document.activeElement.id),'introTitle');
   await page.locator('[data-drive="study"]').click();
   await page.locator('#startBtn').click();
   assert.equal(await page.evaluate(()=>document.activeElement.id),'questionTitle');
   assert(await page.locator('#drivingDock').evaluate(el=>el.inert));
   const dialog=page.locator('#quizLayer .dialog');
   assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Quiz horizontal overflow');
   for(let i=0;i<10;i++){
    await page.keyboard.press('1');
    assert(await page.locator('#answerPanel').isVisible());
    assert.equal(await page.evaluate(()=>document.activeElement.id),'answerHeading');
    await page.locator('#nextQuestion').focus();
    await page.keyboard.press('Enter');
   }
   assert.equal(await page.evaluate(()=>document.activeElement.id),'finishTitle');
   assert(await page.locator('#finalCorrect').isVisible());
   assert.deepEqual(errors,[]);
   console.log(name,viewport.width+'x'+viewport.height,'focus, touch, fullscreen, text and quiz PASS');
   await context.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.close());
