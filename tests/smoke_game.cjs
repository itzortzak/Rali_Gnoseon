#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const begin='<script id="defaultQuestions" type="application/json">';
const bankText=html.split(begin)[1]?.split('</script>')[0];
assert(bankText,'Embedded question bank is missing');
const bank=JSON.parse(bankText);
let script=html.split('<script>').at(-1).split('</script>')[0];
assert(script.includes('updateHUD();requestAnimationFrame(frame);'));
script=script.replace('updateHUD();requestAnimationFrame(frame);',`
 globalThis.__test={game,questions:()=>questions,checkpoints:()=>CHECKPOINTS,
  setQuestionMode,setSessionLimit,startGame,beginQuiz,answerQuestion,advanceQuestion,endGame,
  sessionSnapshot,validateSession,saveSession,readSession,restoreSession,clearSession,
  repeatWrong,readLearningHistory,writeLearningHistory,learningSummary,validLearningRecord,csvText,csvCell,
  graphicsDimensions,setGraphicsQuality,effectiveQuality,observeGraphicsFrame,partitionTerrain,frustumPlanes,rangeVisible,visibleTerrainRanges,perspective,lookAt,multiply,terrain,
  trackLength:()=>TRACK_LENGTH,roadAngle,roadGrade,roadZ,roadElevation,render,
  sceneryRoots,scenerySurfaceHeight,GROUND_Y,hazards,TURN_EVENTS,difficultyAt,
  keys,update,nearestRoadPose,placeCarOnRoad,recoverCar,enforceSafetyRails,trackPoint,
  setDrivingMode,updateAutomaticDriving,automaticLaneTarget,
  ROAD_HALF,MAX_SAFE_OFFSET,RAIL_OFFSET};
 updateHUD();requestAnimationFrame(frame);`);
function createElement(){
 const obj={children:[],textContent:'',innerHTML:'',style:{},dataset:{},hidden:false,disabled:false};
 const classes=new Set();
 obj.classList={add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x),
  toggle:(x,b)=>b===undefined?(classes.has(x)?(classes.delete(x),false):(classes.add(x),true)):(b?classes.add(x):classes.delete(x))};
 obj.append=(...items)=>obj.children.push(...items);
 obj.appendChild=x=>obj.children.push(x);
 obj.replaceChildren=(...items)=>{obj.children=items;};
 obj.addEventListener=()=>{};obj.setAttribute=()=>{};obj.focus=()=>{};obj.scrollIntoView=()=>{};
 return obj;
}
const elements=new Map();
const get=id=>elements.get(id)||(elements.set(id,createElement()),elements.get(id));
get('defaultQuestions').textContent=bankText;
const ctx=new Proxy({createLinearGradient:()=>({addColorStop:()=>{}})},{
 get:(obj,k)=>k in obj?obj[k]:(...args)=>{
  if(['moveTo','lineTo','fillRect','clearRect','translate','rotate'].includes(k)){
   assert(args.every(Number.isFinite),'Invalid canvas coordinate in '+k+': '+args);
  }
 }
});
const canvas=get('world');canvas.clientWidth=1280;canvas.clientHeight=720;
canvas.getContext=kind=>kind==='2d'?ctx:null;
const document={getElementById:get,createElement,querySelectorAll:()=>[]};
// Capture real event-handler callbacks instead of bypassing keyboard input.
const windowEvents={};
const fakeWindow={addEventListener:(type,fn)=>{(windowEvents[type]??=[]).push(fn);}};
const emitKey=(type,code,key=code,repeat=false)=>{
 const e={code,key,repeat,defaultPrevented:false,
  preventDefault(){this.defaultPrevented=true;}};
 for(const listener of windowEvents[type]||[])listener(e);
 return e;
};
// Simulate older bank data in the same profile: new version must not read or overwrite it.
const savedValues=new Map([['rali-gnoseon-session-v1','legacy-session-sentinel'],['rali-gnoseon-learning-v1','legacy-history-sentinel']]);let blockedStorage=false;
const localStorage={getItem:k=>{if(blockedStorage)throw Error('blocked');return savedValues.get(k)||null},setItem:(k,v)=>{if(blockedStorage)throw Error('blocked');savedValues.set(k,String(v));},removeItem:k=>{if(blockedStorage)throw Error('blocked');savedValues.delete(k);}};
const context={document,window:fakeWindow,localStorage,performance:{now:()=>0},
 requestAnimationFrame:()=>{},setTimeout:()=>0,clearTimeout:()=>{},alert:()=>{},devicePixelRatio:1};
vm.createContext(context);
vm.runInContext(script,context,{timeout:20000,filename:'rali-game.js'});
const api=context.__test;
const expected={
 thucydides:{questions:95,stops:38,distance:13700},
 xenophon:{questions:75,stops:30,distance:10820},
 both:{questions:170,stops:68,distance:24680}
};
const previousOrders={};
for(const [mode,config] of Object.entries(expected)){
 api.game.mode='intro';api.setQuestionMode(mode);api.startGame();
 assert.equal(api.questions().length,config.questions);
 assert.equal(api.checkpoints().length,config.stops);
 assert.equal(api.trackLength(),config.distance);
 const ids=api.questions().map(q=>q.id);
 assert.equal(new Set(ids).size,config.questions);
 previousOrders[mode]=ids;
 api.render();
 let right=0;
 for(let checkpoint=0;checkpoint<config.stops;checkpoint++){
  api.game.z=api.checkpoints()[checkpoint];
  api.beginQuiz();
  for(let index=0;index<(checkpoint%2?3:2);index++){
   const q=api.questions()[api.game.question];
   assert(q,'Question missing at checkpoint '+checkpoint);
   const answer=(api.game.question%13===0)?(q.answer+1)%q.options.length:q.answer;
   if(answer===q.answer)right++;
   api.answerQuestion(answer);
   api.advanceQuestion();
  }
 }
 assert.equal(api.game.history.length,config.questions);
 assert.equal(api.game.correct,right);
 api.endGame();
 assert.equal(api.game.mode,'finish');
 // The fallback renderer must work throughout the easy opening and all switchbacks.
 for(const sample of [0,200,900,1700,2800,3350,4250,7600,8500,11800,12700,16340,17260,20850,21750,config.distance-50]){
  if(sample>=config.distance)continue;
  api.placeCarOnRoad(sample);api.render();
 }
 console.log(mode+': '+config.questions+' questions / '+config.stops+' checkpoints / '+config.distance+' m / '+right+' correct');
}
// The trees, bushes, stones and peaks must be placed on the actual terrain.
assert(api.sceneryRoots.length>900,'Missing roadside scenery');
const types=new Set(api.sceneryRoots.map(obj=>obj.type));
assert(types.has('tree')&&types.has('rock')&&types.has('mountain')&&types.has('bush'),'Scenery varieties missing');
for(const obj of api.sceneryRoots){
 const surface=obj.type==='mountain'?api.GROUND_Y:api.scenerySurfaceHeight(obj.distance,obj.lane);
 assert(Number.isFinite(obj.height));
 assert(Math.abs(obj.height-surface)<1e-6,'Floating scenery: '+JSON.stringify(obj));
}
assert(api.TURN_EVENTS.length===10&&api.TURN_EVENTS[0].center>3000);
let bendPeak=0,gradePeak=0;
for(let s=0;s<=1200;s+=25){
 const bend=Math.abs(api.roadAngle(s)),grade=Math.abs(api.roadGrade(s));
 bendPeak=Math.max(bendPeak,bend);gradePeak=Math.max(gradePeak,grade);
 assert(bend<.22,'Opening bend too sharp');
 assert(grade<.030,'Opening grade too steep');
}
assert(bendPeak>.12&&gradePeak>.012,'Opening must feature gentle, visible bends and hills');
assert(api.difficultyAt(0)===0);
assert(api.difficultyAt(5000)<api.difficultyAt(9000));
const firstHazards=api.hazards.filter(obj=>obj.z<2400);
assert(firstHazards.length>=3&&firstHazards.every(obj=>['cone','puddle'].includes(obj.type)),'Beginner obstacles should be sparse cones and puddles');
const lateHazards=api.hazards.filter(obj=>obj.z>=17000&&obj.z<21000);
const mediumHazards=api.hazards.filter(obj=>obj.z>=4000&&obj.z<8000);
assert(lateHazards.length>mediumHazards.length,'Obstacle density should grow');
assert(new Set(lateHazards.map(obj=>obj.type)).size>=6,'Late rally must contain varied obstacles');
assert(new Set(api.hazards.map(obj=>obj.type)).size===8,'Eight hazards must occur across the course');
assert(api.hazards.length>=80,'Hazards should appear throughout the route');
assert(api.hazards.some(x=>x.z<700),'An early obstacle must be visible before 700m');
console.log('Terrain verified:',api.sceneryRoots.length,'grounded objects,',api.hazards.length,'obstacles. Early:',firstHazards.length,'Intermediate:',mediumHazards.length,'Late:',lateHazards.length);
// Manual driving regression: car position and compass heading are never slaved to roadAngle.
function driveWith(arrow){
 api.game.mode='intro';api.startGame();
 api.game.station=api.checkpoints().length; // Isolate vehicle dynamics from quiz stops.
 const initial={x:api.game.x,z:api.game.worldZ,heading:api.game.heading};
 if(arrow!=='idle')api.keys.ArrowUp=true;
 if(arrow==='right')api.keys.ArrowRight=true;
 if(arrow==='left')api.keys.ArrowLeft=true;
 for(let i=0;i<29;i++)api.update(.042);
 const outcome={dx:api.game.x-initial.x,dz:api.game.worldZ-initial.z,
  deltaHeading:api.game.heading-initial.heading,steer:api.game.steer,
  recoveries:api.game.recoveries,speed:api.game.speed};
 for(const key of Object.keys(api.keys))api.keys[key]=false;
 return outcome;
}
const stationary=driveWith('idle'),rightDrive=driveWith('right'),leftDrive=driveWith('left'),straightDrive=driveWith('straight');
assert.equal(stationary.dx,0,'No gas must not move the car');
assert.equal(stationary.dz,0,'No gas must not move the car forward');
assert.equal(stationary.deltaHeading,0,'Steering at a standstill cannot rotate the car');
assert(rightDrive.dx>2&&rightDrive.deltaHeading>.1&&rightDrive.steer>.5,
 'Right arrow/D must rotate and drive RIGHT in world coordinates');
assert(leftDrive.dx< -2&&leftDrive.deltaHeading<-.1&&leftDrive.steer<-.5,
 'Left arrow/A must rotate and drive LEFT in world coordinates');
assert(Math.abs(straightDrive.dx)<1.5&&Math.abs(straightDrive.deltaHeading)<.001,
 'No steering must preserve world heading rather than automatically turning with road');
console.log('Manual controls: idle',stationary,'right',rightDrive,'left',leftDrive,'straight',straightDrive);

// The rails must be solid on BOTH sides in straight sections and hairpins.
assert.equal(api.MAX_SAFE_OFFSET,api.ROAD_HALF-1.25-.35);
for(const station of [120,1200,3300,7620,12300,21500]){
 for(const side of [-1,1]){
  api.game.mode='intro';api.startGame();
  api.game.station=api.checkpoints().length; // isolate physics from quiz triggers
  api.placeCarOnRoad(station,side*(api.MAX_SAFE_OFFSET-.65));
  const headingBefore=api.roadAngle(station)+side*.92;
  api.game.heading=headingBefore;api.game.speed=24;api.keys.ArrowUp=true;
  let maxLane=0;
  for(let step=0;step<120;step++){
   api.update(.045);
   maxLane=Math.max(maxLane,Math.abs(api.game.lane));
   assert(Math.abs(api.game.lane)<=api.MAX_SAFE_OFFSET+1e-5,
    'Car left road past '+side+' rail at '+station+'m');
  }
  assert(api.game.railHits>0,'Rail collision not registered');
  assert.equal(api.game.recoveries,0,'Guardrail should protect without teleporting car');
  assert(maxLane>=api.MAX_SAFE_OFFSET-.15,'Car did not reach the padded safety boundary');
  // The barrier must not steer on its own or follow the road like an autopilot.
  assert(Math.abs(api.game.heading-headingBefore)<1e-8,'Guardrail automatically steered the car');
  Object.keys(api.keys).forEach(k=>api.keys[k]=false);
 }
}
// The same protection must work at a hairpin without driver steering.
api.game.mode='intro';api.startGame();api.game.station=api.checkpoints().length;
api.placeCarOnRoad(3300);api.keys.ArrowUp=true;
for(let i=0;i<140;i++){
 api.update(.045);
 assert(Math.abs(api.game.lane)<=api.MAX_SAFE_OFFSET+1e-5,'Car escaped at hairpin');
}
assert(api.game.railHits>0,'Auto-following the hairpin instead of hitting the rail');
for(const key of Object.keys(api.keys))api.keys[key]=false;


// Regression: the old game set speed=0 at a wall, but turning required speed.
// Rotate at rest ONLY while the player actively presses a steering key, then
// accelerate inward without needing R. Check both edges of the road.
for(const side of [-1,1]){
 api.game.mode='intro';api.startGame();api.game.station=api.checkpoints().length;
 api.placeCarOnRoad(1100,side*(api.MAX_SAFE_OFFSET-.55));
 api.game.heading=api.roadAngle(1100)+side*.98;
 api.game.speed=22;api.keys.ArrowUp=true;
 for(let i=0;i<12&&api.game.railHits===0;i++)api.update(.045);
 assert(api.game.railHits>0,'Could not reach the barrier for unstick test');
 assert(Math.abs(api.game.lane)<api.MAX_SAFE_OFFSET,'Vehicle outside physical lane');
 assert.equal(api.game.speed,0,'Barrier must stop outward movement');
 const oldHeading=api.game.heading,oldPosition=api.game.z,oldRecoveries=api.game.recoveries;
 api.keys.ArrowUp=false;
 const inwardKey=side>0?'ArrowLeft':'ArrowRight';
 api.keys[inwardKey]=true;
 for(let i=0;i<18;i++)api.update(.045);
 assert(side*(api.game.heading-oldHeading)<-.70,'Steering while stationary against wall did not rotate car');
 assert.equal(api.game.speed,0,'Steering without throttle must not move vehicle');
 api.keys[inwardKey]=false;api.keys.ArrowUp=true;
 let freed=false;
 for(let i=0;i<90;i++){
  api.update(.045);
  if(Math.abs(api.game.lane)<api.MAX_SAFE_OFFSET-1.0){freed=true;break;}
 }
 assert(freed,'Unable to drive clear of the protective barrier');
 assert.equal(api.game.recoveries,oldRecoveries,'Barrier should not require automatic reset');
 assert(api.game.z>oldPosition,'Driving away from the wall must increase progress');
 for(const k of Object.keys(api.keys))api.keys[k]=false;
}

// Input handlers: test physical arrows, A/D/W and R with Greek-layout key values.
assert((windowEvents.keydown||[]).length>0,'Keyboard handler was not installed');
api.game.mode='intro';api.startGame();api.game.station=api.checkpoints().length;
let e=emitKey('keydown','ArrowRight','ArrowRight');
assert(e.defaultPrevented&&api.keys.ArrowRight,'ArrowRight keydown not handled');
e=emitKey('keydown','KeyW','ω');
assert(e.defaultPrevented&&api.keys.ArrowUp,'KeyW not handled for Greek keyboard layout');
for(let i=0;i<22;i++)api.update(.045);
assert(api.game.heading>0,'Right arrow did not steer right');
emitKey('keyup','ArrowRight','ArrowRight');emitKey('keyup','KeyW','ω');
assert(!api.keys.ArrowRight&&!api.keys.ArrowUp,'Keyup did not release steering');
api.game.mode='intro';api.startGame();api.game.station=api.checkpoints().length;
emitKey('keydown','KeyA','α');emitKey('keydown','KeyW','ω');
for(let i=0;i<22;i++)api.update(.045);
assert(api.game.heading<0,'KeyA / left did not steer left on Greek layout');
emitKey('keyup','KeyA','α');emitKey('keyup','KeyW','ω');
api.game.mode='intro';api.startGame();api.game.station=api.checkpoints().length;
emitKey('keydown','KeyD','δ');emitKey('keydown','KeyW','ω');
for(let i=0;i<22;i++)api.update(.045);
assert(api.game.heading>0,'KeyD / right did not steer right on Greek layout');
emitKey('keyup','KeyD','δ');emitKey('keyup','KeyW','ω');

// R recovers to the local road centre, not the beginning of the game.
api.game.mode='intro';api.startGame();api.game.station=10; // Last answered gate: 3480 m
api.placeCarOnRoad(3500,api.MAX_SAFE_OFFSET-.13);
api.game.railContactSide=1;api.game.speed=0;
api.keys.ArrowUp=true;
const beforeR=api.game.z,previousRecoveries=api.game.recoveries;
e=emitKey('keydown','KeyR','ρ');
assert(e.defaultPrevented,'KeyR must prevent browser defaults');
assert.equal(api.game.recoveries,previousRecoveries+1,'KeyR did not call recoverCar()');
assert(Math.abs(api.game.lane)<1e-8,'R did not centre the car');
assert(beforeR-api.game.z>0&&beforeR-api.game.z<=30,'R teleported too far from player');
assert(api.game.railContactSide===0,'R failed to clear barrier state');
assert(!api.keys.ArrowUp,'R must release stale gas input');
emitKey('keydown','KeyR','ρ',true);
assert.equal(api.game.recoveries,previousRecoveries+1,'Held R caused repeated penalties');
api.game.station=5;
api.placeCarOnRoad(2000,api.MAX_SAFE_OFFSET-.12);
api.game.mode='pause';
const beforePause=api.game.recoveries;
emitKey('keydown','KeyR','ρ');
assert.equal(api.game.recoveries,beforePause+1,'R failed in paused mode');
assert.equal(api.game.mode,'pause','R must not resume a paused race unexpectedly');
console.log('Barrier unsticking and physical keyboard controls (Greek/English + R): passed.');

// Collision damage must require spatial proximity, not merely route progress.
api.game.mode='intro';api.startGame();
api.game.station=api.checkpoints().length;
const obstacle=api.hazards[0];
api.placeCarOnRoad(obstacle.z-2.6,obstacle.offset);
api.game.speed=29;api.update(.07);
assert(api.game.hits.size>=1,'Physical obstacle contact not detected');
const farHitCount=api.game.hits.size;
api.placeCarOnRoad(obstacle.z+8,-obstacle.offset);
api.update(.08);
assert.equal(api.game.hits.size,farHitCount,'Obstacle hit across opposite lane');
console.log('Actual driving, hairpin failure and physical collisions: passed.');
// Educational accessibility: automated driving changes only the vehicle motion,
// never the quiz rules, score, answers, checkpoint order or permitted finish.
assert(html.includes('data-drive="manual"')&&html.includes('data-drive="auto"'),
 'Driving accessibility choices must be visible on the initial screen');
assert(html.includes('id="switchDriveBtn"'),'Missing in-race mode switch');
for(const [mode,config] of Object.entries(expected)){
 api.game.mode='intro';
 api.setQuestionMode(mode);
 api.setDrivingMode('auto');
 api.startGame();
 assert.equal(api.game.driveMode,'auto');
 assert.equal(api.game.z,0);
 assert.equal(api.game.history.length,0);
 assert.equal(api.game.speed,0);
 // The first game tick must move without ArrowUp and without steering inputs.
 for(let i=0;i<40;i++)api.update(.045);
 assert(api.game.z>3,'Automatic mode requires no driving input');
 const saved=api.game.z,score=api.game.score,count=api.game.history.length;
 // Mode can be switched during a game without losing answers or restarting.
 api.setDrivingMode('manual');
 assert.equal(api.game.driveMode,'manual');
 assert.equal(api.game.z,saved);
 assert.equal(api.game.score,score);
 assert.equal(api.game.history.length,count);
 api.setDrivingMode('auto');
 assert.equal(api.game.driveMode,'auto');
 assert.equal(api.game.history.length,count);
 let ticks=0,visited=0,minimumGap=Infinity;
 while(api.game.mode!=='finish'&&ticks<40000){
   if(api.game.mode==='playing'){
     const s=api.game.z;
     api.update(.045);
     ticks++;
     assert(api.game.z>=s-1e-6,'Automatic mode reversed route progress');
     assert(Math.abs(api.game.lane)<api.MAX_SAFE_OFFSET,'Automated car left the protected road');
     if(ticks%15===0){
       for(const h of api.hazards){
         if(Math.abs(h.z-api.game.z)>9)continue;
         const p=api.trackPoint(h.z,h.offset,.10);
         const gap=Math.hypot(api.game.x-p[0],api.game.worldZ-p[2]);
         minimumGap=Math.min(minimumGap,gap-h.radius);
       }
     }
   }else if(api.game.mode==='quiz'){
     visited++;
     assert.equal(api.game.station,visited-1,'Question stop was skipped or duplicated');
     const stop=api.game.station;
     const n=stop%2===0?2:3;
     for(let i=0;i<n;i++){
       const q=api.questions()[api.game.question];
       assert(q,'Missing automatic-mode quiz question');
       api.answerQuestion(q.answer);
       api.advanceQuestion();
     }
   }else throw Error('Unexpected automatic mode '+api.game.mode);
 }
 assert(ticks<40000,'Autopilot never reached the finish');
 assert.equal(visited,config.stops,'Autopilot skipped a checkpoint');
 assert.equal(api.game.history.length,config.questions,'Autopilot lost quiz responses');
 assert.equal(api.game.correct,config.questions,'Correct-answer count changed in auto mode');
 assert.equal(api.game.mode,'finish','Automatic race did not terminate');
 assert.equal(api.game.z,config.distance);
 assert.equal(api.game.hits.size,0,'Automatic driving collided with an obstacle');
 assert(minimumGap>1.05,'Automatic mode passed too close to an obstacle: '+minimumGap);
 console.log('Auto mode '+mode+': '+visited+' stops, '+config.questions+' questions, '+ticks+' driving ticks; obstacle clearance '+minimumGap.toFixed(2));
}
api.game.mode='intro';
api.setDrivingMode('manual');
// A new run in the same mode must reshuffle its questions.
api.game.mode='intro';api.setQuestionMode('both');api.startGame();
const current=api.questions().map(q=>q.id);
assert.notDeepEqual(current,previousOrders.both);
assert.equal(current.length,bank.length);
console.log('Browser logic smoke test: passed (all 3 modes, finish, obstacles drawing fallback).');

 // Classroom sessions: every allowed length, each author mode, no lost questions.
 for(const mode of ['both','thucydides','xenophon']){
  for(const limit of [10,20,40]){
   api.game.mode='intro';api.setQuestionMode(mode);api.setSessionLimit(limit);
   api.setDrivingMode('auto');api.startGame();
   assert.equal(api.questions().length,limit);
   assert.equal(api.checkpoints().length,limit/5*2);
   assert.equal(new Set(api.questions().map(q=>q.id)).size,limit);
   assert.equal(api.trackLength(),240+(limit/5*2-1)*360+140);
   if(mode==='both'){
    assert.equal(api.questions().filter(q=>q.author==='Θουκυδίδης').length,limit/2);
    assert.equal(api.questions().filter(q=>q.author==='Ξενοφώντας').length,limit/2);
   }else assert(api.questions().every(q=>q.author===(mode==='thucydides'?'Θουκυδίδης':'Ξενοφώντας')));
   let ticks=0,visited=0;
   while(api.game.mode!=='finish'&&ticks<20000){
    if(api.game.mode==='playing'){api.update(.045);ticks++;}
    else if(api.game.mode==='quiz'){
     assert.equal(api.game.station,visited++);
     for(let i=0,n=api.game.station%2===0?2:3;i<n;i++){
      const q=api.questions()[api.game.question];assert(q);
      api.answerQuestion(q.answer);api.advanceQuestion();
     }
    }else throw Error('Unexpected short-session mode '+api.game.mode);
   }
   assert.equal(api.game.mode,'finish');
   assert.equal(visited,limit/5*2);
   assert.equal(api.game.history.length,limit);
   assert.equal(api.game.correct,limit);
   console.log('Short session:',mode,limit,'questions',visited,'stops PASS');
  }
 }
 api.game.mode='intro';api.setSessionLimit(0);api.setQuestionMode('both');api.startGame();
 assert.equal(api.questions().length,170);assert.equal(api.trackLength(),24680);
 console.log('Full route restored: PASS');

 // Question-only mode: no driving, no skipped items, same assessment and all length choices.
 for(const mode of ['both','thucydides','xenophon']){
  for(const limit of [0,10,20,40]){
   api.game.mode='intro';api.setQuestionMode(mode);api.setSessionLimit(limit);
   api.setDrivingMode('study');api.startGame();
   const count=limit||({both:170,thucydides:95,xenophon:75}[mode]);
   assert.equal(api.game.mode,'quiz');assert.equal(api.questions().length,count);
   for(let i=0;i<count;i++){
    assert.equal(api.game.mode,'quiz');assert.equal(api.game.question,i);
    assert.equal(api.game.z,0);
    const q=api.questions()[i];
    api.answerQuestion(-1);api.answerQuestion(q.options.length);
    assert.equal(api.game.history.length,i);
    const answer=i%7===0?(q.answer+1)%q.options.length:q.answer;
    api.answerQuestion(answer);api.answerQuestion(answer);
    assert.equal(api.game.history.length,i+1);
    api.advanceQuestion();
   }
   assert.equal(api.game.mode,'finish');assert.equal(api.game.history.length,count);
   assert.equal(api.game.correct,count-Math.ceil(count/7));assert.equal(api.game.time,0);
   assert.equal(api.game.score,api.game.correct*100);
   console.log('Practice:',mode,limit||'full',count,'PASS');
  }
 }
 api.game.mode='intro';api.setDrivingMode('manual');api.setSessionLimit(0);api.setQuestionMode('both');api.startGame();
 assert.equal(api.game.mode,'playing');assert.equal(api.questions().length,170);
 console.log('Normal rally after practice: PASS');

 // Session persistence: no double scoring when a submitted answer is restored.
 for(const drive of ['manual','auto','study']){
  api.game.mode='intro';api.setQuestionMode('both');api.setSessionLimit(10);api.setDrivingMode(drive);api.startGame();
  if(drive!=='study'){
   api.placeCarOnRoad(120,1);api.game.time=12;api.game.elapsedTime=12;
   assert.equal(api.saveSession(),true);
   const moving=api.readSession();assert.equal(moving.state,'ready');
   const ids=api.questions().map(q=>q.id);
   api.game.mode='intro';assert.equal(api.restoreSession(moving.data),true);
   assert.equal(api.game.mode,'pause');assert.equal(api.game.speed,0);assert.equal(api.game.z,120);assert.equal(api.game.lane,1);
   assert.equal(api.game.time,12);assert.deepEqual(api.questions().map(q=>q.id),ids);
   api.placeCarOnRoad(api.checkpoints()[0]);api.beginQuiz();
  }
  const q=api.questions()[0];api.answerQuestion(q.answer);
  const submitted=api.readSession();assert.equal(submitted.state,'ready');assert.equal(submitted.data.selected,q.answer);
  api.game.mode='intro';assert.equal(api.restoreSession(submitted.data),true);
  assert.equal(api.game.mode,'quiz');assert.equal(api.game.selected,q.answer);
  assert.equal(api.game.history.length,1);assert.equal(api.game.score,100);
  api.answerQuestion(q.answer);assert.equal(api.game.score,100);assert.equal(api.game.history.length,1);
  assert.equal(get('answerPanel').classList.contains('show'),true);
  api.advanceQuestion();assert.equal(api.game.question,1);assert.equal(api.game.selected,null);
  const next=api.readSession();assert.equal(next.state,'ready');assert.equal(next.data.question,1);
  assert.equal(next.data.selected,null);
  api.game.mode='intro';assert.equal(api.restoreSession(next.data),true);
  assert.equal(api.game.question,1);assert.equal(api.game.selected,null);
  // Reject incompatible banks, duplicate IDs and altered scoring.
  for(const bad of [{...next.data,bank:'wrong'}, {...next.data,ids:Array(10).fill(next.data.ids[0])}, {...next.data,score:99999}]){
    assert.equal(api.validateSession(bad),false);
  }
  blockedStorage=true;assert.equal(api.saveSession(),false);assert.equal(api.readSession().state,'unavailable');blockedStorage=false;
  assert.equal(api.clearSession(),true);assert.equal(api.readSession().state,'empty');
  console.log('Save and restore:',drive,'PASS');
 }
 // Completed practice clears saved progress rather than resuming a finished session.
 api.game.mode='intro';api.setQuestionMode('xenophon');api.setSessionLimit(10);api.setDrivingMode('study');api.startGame();
 for(let i=0;i<10;i++){api.answerQuestion(api.questions()[i].answer);api.advanceQuestion();}
 assert.equal(api.game.mode,'finish');assert.equal(api.readSession().state,'empty');
 console.log('Finished session cleanup: PASS');

 // Graphics: pixel budgets and adaptive hysteresis, independently of physics.
 const size=level=>Array.from(api.graphicsDimensions(1280,720,2,level));
 assert.deepEqual(size('low'),[832,468]);
 assert.deepEqual(size('medium'),[1280,720]);
 assert.deepEqual(size('high'),[2112,1188]);
 for(const level of ['low','medium','high']){
  const [w,h]=api.graphicsDimensions(7680,4320,3,level);
  assert(w>0&&h>0&&w<=4096&&h<=4096);
  assert(w*h<=({low:800000,medium:1800000,high:4500000}[level]));
 }
 assert.deepEqual(Array.from(api.graphicsDimensions(0,0,1,'low')),[1,1]);
 assert.equal(api.setGraphicsQuality('auto'),true);
 assert.equal(api.effectiveQuality(),'medium');
 for(let i=0;i<80;i++)api.observeGraphicsFrame(40);
 assert.equal(api.effectiveQuality(),'low');
 for(let i=0;i<800;i++)api.observeGraphicsFrame(16);
 assert.equal(api.effectiveQuality(),'medium');
 for(let i=0;i<800;i++)api.observeGraphicsFrame(16);
 assert.equal(api.effectiveQuality(),'high');
 api.setGraphicsQuality('medium');
 for(let i=0;i<800;i++)api.observeGraphicsFrame(40);
 assert.equal(api.effectiveQuality(),'medium');
 assert.equal(api.setGraphicsQuality('not-a-level'),false);
 assert.equal(get('graphicsQuality').value,'medium');
 assert.equal(get('pauseGraphicsQuality').value,'medium');
 blockedStorage=true;assert.equal(api.setGraphicsQuality('low'),true);blockedStorage=false;
 assert.equal(api.effectiveQuality(),'low');
 // Verify all original terrain vertices are partitioned once into contiguous ranges.
 assert(api.terrain.ranges.length>10);
 assert.equal(api.terrain.ranges.reduce((n,r)=>n+r.count,0),api.terrain.count);
 let cursor=0;
 for(const r of api.terrain.ranges){assert.equal(r.start,cursor);assert.equal(r.count%3,0);cursor+=r.count;
  for(let i=0;i<3;i++)assert(Number.isFinite(r.min[i])&&r.min[i]<=r.max[i]);
 }
 const triangle=(x,z)=>[x,0,z,1,0,0,x+1,0,z,1,0,0,x,1,z,1,0,0];
 const data=[...triangle(0,0),...triangle(300,0),...triangle(0,1)];
 const part=api.partitionTerrain(data);
 assert.equal(part.vertices.length,data.length);assert.equal(part.ranges.length,2);
 const triKeys=d=>{const keys=[];for(let i=0;i<d.length;i+=18)keys.push(Array.from(d.slice(i,i+18)).join(','));return keys.sort();};
 assert.deepEqual(triKeys(part.vertices),triKeys(data));
 const planes=api.frustumPlanes([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
 assert(api.rangeVisible({min:[-.5,-.5,-.5],max:[.5,.5,.5]},planes));
 assert(!api.rangeVisible({min:[2,0,0],max:[3,1,1]},planes));
 assert(api.rangeVisible({min:[.8,-1,-1],max:[2,1,1]},planes));
 let minRatio=1,maxRatio=0;
 for(const s of [0,240,3300,6900,13000,20850,24500]){
  api.placeCarOnRoad(s);const g=api.game,a=g.heading;
  const eye=[g.x-Math.sin(a)*21-Math.cos(a)*1.25,g.y+10.2,g.worldZ-Math.cos(a)*21+Math.sin(a)*1.25];
  const target=[g.x+Math.sin(a)*27,g.y+2,g.worldZ+Math.cos(a)*27];
  const vp=api.multiply(api.perspective(Math.PI/2.70,16/9,.15,820),api.lookAt(eye,target));
  const visible=api.visibleTerrainRanges(vp);const ratio=visible.reduce((n,r)=>n+r.count,0)/api.terrain.count;
  assert(ratio>0&&ratio<.75,'Frustum must select a nonempty strict subset: '+ratio);
  minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio);
 }
 console.log('Graphics: resolution caps, adaptive hysteresis, mesh preservation and culling PASS');
 console.log('Terrain submitted at sample cameras: '+(minRatio*100).toFixed(2)+'–'+(maxRatio*100).toFixed(2)+'% of vertices');

 // Multiple physical keys mapped to the same action must release independently.
 api.game.mode='intro';api.setDrivingMode('manual');api.startGame();
 emitKey('keydown','ArrowUp','ArrowUp');emitKey('keydown','KeyW','ω');
 emitKey('keyup','ArrowUp','ArrowUp');assert.equal(api.keys.ArrowUp,true);
 emitKey('keyup','KeyW','ω');assert.equal(api.keys.ArrowUp,false);
 emitKey('keydown','KeyW','ω');emitKey('keydown','KeyP','π');
 assert.equal(api.game.mode,'pause');assert.equal(api.keys.ArrowUp,false);
 emitKey('keydown','KeyP','π');assert.equal(api.game.mode,'playing');
 emitKey('keydown','KeyW','ω');
 for(const listener of windowEvents.blur||[])listener();
 assert.equal(api.game.mode,'pause');assert.equal(api.keys.ArrowUp,false);
 console.log('Input aliases, pause and blur release: PASS');

 // Learning results ignore driving penalties and classify all answers exactly once.
 api.writeLearningHistory([]);
 api.game.mode='intro';api.setQuestionMode('both');api.setSessionLimit(10);api.setDrivingMode('study');api.startGame();
 const wrongIds=[];
 for(let i=0;i<10;i++){
  const q=api.questions()[i],wrong=[1,4,8].includes(i);
  if(wrong)wrongIds.push(q.id);
  api.answerQuestion(wrong?(q.answer+1)%q.options.length:q.answer);api.advanceQuestion();
 }
 assert.equal(api.game.mode,'finish');
 let records=api.readLearningHistory();assert.equal(records.length,1);
 const first=records[0],summary=api.learningSummary(first);
 assert.equal(summary.total,10);assert.equal(summary.correct,7);assert.equal(summary.percent,70);
 for(const rows of [summary.author,summary.topic,summary.type]){
  assert.equal(rows.reduce((n,r)=>n+r.total,0),10);assert.equal(rows.reduce((n,r)=>n+r.correct,0),7);
 }
 assert.equal(summary.author.length,2);
 api.endGame();assert.equal(api.readLearningHistory().length,1);
 assert.equal(api.csvText([first]).split('\r\n').length,12);
 assert.equal(api.csvText([first]).charCodeAt(0),0xfeff);
 assert.equal(api.csvCell('=1+1'),'"\'=1+1"');
 assert.equal(api.repeatWrong(),true);assert.equal(api.game.mode,'quiz');
 assert.deepEqual(Array.from(api.questions().map(q=>q.id)).sort(),wrongIds.sort());
 assert.equal(api.questions().length,3);assert.equal(api.game.driveMode,'study');
 api.answerQuestion(api.questions()[0].answer);
 const saved=api.readSession();assert.equal(saved.state,'ready');assert.equal(saved.data.retry,true);
 assert.equal(saved.data.selected,api.questions()[0].answer);
 api.game.mode='intro';assert.equal(api.restoreSession(saved.data),true);
 assert.equal(api.game.history.length,1);
 api.advanceQuestion();
 for(let i=1;i<3;i++){const q=api.questions()[i];api.answerQuestion(i===2?(q.answer+1)%q.options.length:q.answer);api.advanceQuestion();}
 assert.equal(api.game.mode,'finish');assert.equal(api.readLearningHistory().length,2);
 assert.equal(api.repeatWrong(),true);assert.equal(api.questions().length,1);
 api.answerQuestion(api.questions()[0].answer);api.advanceQuestion();
 assert.equal(api.game.mode,'finish');assert.equal(api.repeatWrong(),false);
 records=api.readLearningHistory();assert.equal(records.length,3);assert.equal(records[0].retry,true);
 assert.equal(api.learningSummary(records[0]).percent,100);
 // Normal restart restores the original configured length and normal sampling.
 api.startGame();assert.equal(api.questions().length,10);assert.equal(api.sessionSnapshot().retry,false);
 const legacy=JSON.parse(JSON.stringify(api.sessionSnapshot()));delete legacy.retry;delete legacy.sessionId;
 assert.equal(api.validateSession(legacy),true);
 const invalid={...first,answers:[{id:'missing',selected:0}]};assert.equal(api.validLearningRecord(invalid),false);
 const duplicates={...first,answers:[first.answers[0],first.answers[0]]};assert.equal(api.validLearningRecord(duplicates),false);
 assert.equal(api.writeLearningHistory(Array.from({length:105},(_,i)=>({...first,id:'history-'+i}))),true);
 assert.equal(api.readLearningHistory().length,100);
 blockedStorage=true;assert.equal(api.writeLearningHistory([first]),false);assert.equal(api.readLearningHistory().length,1);
 blockedStorage=false;assert.equal(api.writeLearningHistory([]),true);assert.equal(api.readLearningHistory().length,0);
 console.log('Learning analytics, CSV safety, 3/1-item retry, legacy saves and history retention: PASS');

assert.equal(savedValues.get('rali-gnoseon-session-v1'),'legacy-session-sentinel');
assert.equal(savedValues.get('rali-gnoseon-learning-v1'),'legacy-history-sentinel');
console.log('v5.0 legacy storage left untouched: PASS');
