const {chromium,firefox,webkit}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'));
const server=http.createServer((req,res)=>{if(req.url==='/'||req.url==='/index.html'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);}else{res.writeHead(404);res.end();}});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/';
 const name=process.argv[2]||'chromium',browser=await ({chromium,firefox,webkit}[name]).launch();
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  await context.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args);};
   window.print=()=>{window.__printed=true;};
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto(url);
  const bank=await page.locator('#defaultQuestions').textContent().then(JSON.parse);
  const questionKey=q=>JSON.stringify([q.section,q.question,q.options]);
  const byQuestion=new Map(bank.map(q=>[questionKey(q),q]));
  const currentQuestion=async()=>{const section=await page.locator('#questionSection').textContent(),question=await page.locator('#questionTitle').textContent(),options=await page.locator('#choices button span:last-child').allTextContents();return byQuestion.get(questionKey({section,question,options}));};
  await page.locator('[data-limit="10"]').click();
  await page.locator('[data-drive="study"]').click();
  await page.locator('#startBtn').click();
  const wrongQuestions=[];
  for(let i=0;i<10;i++){
   const q=await currentQuestion();
   assert(q,'Question must exist in the bank');
   const wrong=i===2||i===7;
   if(wrong)wrongQuestions.push(q.id);
   await page.locator('#choices button').nth(wrong?(q.answer+1)%q.options.length:q.answer).click();
   await page.locator('#nextQuestion').click();
  }
  assert.match(await page.locator('#learningAccuracy').textContent(),/80%/);
  assert.equal(await page.locator('#learningBreakdown table').count(),3);
  assert.match(await page.locator('#retryWrong').textContent(),/2/);
  assert(await page.locator('#learningBreakdown').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const downloading=page.waitForEvent('download');await page.locator('#resultCsv').click();const file=await downloading;
  assert.equal(file.suggestedFilename(),'rali-results.csv');
  const csv=fs.readFileSync(await file.path(),'utf8');assert.equal(csv.charCodeAt(0),0xfeff);assert.equal(csv.trim().split('\r\n').length,11);
  await page.locator('#printResult').click();assert.equal(await page.evaluate(()=>window.__printed),true);
  await page.locator('#retryWrong').click();
  assert.match(await page.locator('#quizModeLabel').textContent(),/ΕΠΑΝΑΛΗΨΗ/);
  const first=await currentQuestion();assert(first&&wrongQuestions.includes(first.id));
  await page.locator('#choices button').nth(first.answer).click();
  await page.reload();await page.locator('#continueSaved').click();
  assert.equal((await currentQuestion()).id,first.id);
  assert(await page.locator('#answerPanel').isVisible());await page.locator('#nextQuestion').click();
  const second=await currentQuestion();assert(second&&wrongQuestions.includes(second.id)&&second.id!==first.id);
  await page.locator('#choices button').nth(second.answer).click();await page.locator('#nextQuestion').click();
  assert.match(await page.locator('#learningAccuracy').textContent(),/100%/);assert(await page.locator('#retryWrong').isDisabled());
  await page.locator('#changeModeBtn').click();await page.locator('#historyPanel summary').click();
  assert.equal(await page.locator('#learningHistory .history-entry').count(),2);
  assert.match(await page.locator('#learningHistory').textContent(),/Επανάληψη λαθών/);
  const historyDownload=page.waitForEvent('download');await page.locator('#historyCsv').click();
  const h=await historyDownload;assert.equal(h.suggestedFilename(),'rali-history.csv');
  assert.equal(fs.readFileSync(await h.path(),'utf8').trim().split('\r\n').length,13);
  await page.locator('#historyClear').click();assert.equal(await page.locator('#learningHistory .history-entry').count(),0);
  assert.deepEqual(errors,[]);console.log(name,'learning results, retry, reload, CSV and deletion PASS');
  await context.close();
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.close());