"use strict";
// Real browser, unauthenticated loopback review only. No account or provider calls.
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawn}=require("node:child_process");
const {once}=require("node:events");
const {setTimeout:sleep}=require("node:timers/promises");
const {createCompetitionDemoServer,FILES}=require("./competition-demo-server.cjs");
const routes=[
 ["HOME","/",[],[],true],
 ["SIGNIN","/pages/authentication/signin.html",["loginIdentity","loginPassword","loginSubmit","registerSubmit"],[],true],
 ["REGISTER","/pages/authentication/register.html",[],[],true],
 ["SERVICES","/pages/services/index.html",[],[],false],
 ["DASHBOARD","/pages/dashboard/index.html",["portalSignOut"],["portalContent"],false],
 ["APPLICATIONS","/pages/applications/index.html",["portalSignOut","trackingLoad","trackingDetail"],["portalContent"],false],
 ["APPOINTMENTS","/pages/appointments/index.html",["portalSignOut","smartReserve","smartCancel"],["portalContent"],false],
 ["LIFEPATH","/pages/ai-assistance/index.html",["portalSignOut","lifePathText","lifePathSend","lifePathAck"],["portalContent"],false],
 ["CITIZEN","/pages/portal/citizen.html",["portalSignOut","catalogLoad"],["portalContent"],false],
 ["OFFICER","/pages/portal/officer.html",["portalSignOut","reviewClaim","reviewComplete","counterAdvance"],["portalContent"],false],
 ["STAFF","/pages/portal/staff.html",["staffLogout","staffAccept","staffExecute"],["staffCitizen","staffAdmin"],false]
];
function createPipe(input,output){
 let seq=0,buf=Buffer.alloc(0),closed=false,listener=()=>{};
 const pending=new Map();
 function stop(){if(closed)return;closed=true;for(const q of pending.values()){clearTimeout(q.timer);q.reject(Error("BROWSER_PIPE_CLOSED"));}pending.clear();}
 function send(method,params={},sessionId){
  if(closed)return Promise.reject(Error("BROWSER_PIPE_CLOSED"));
  const id=++seq;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending.delete(id);reject(Error("BROWSER_PIPE_TIMEOUT"));},12000);
   pending.set(id,{resolve,reject,timer});
   input.write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+"\0",e=>{if(e)stop();});
  });
 }
 output.on("data",chunk=>{
  if(closed)return;
  try{
   buf=Buffer.concat([buf,chunk]);let n;
   while((n=buf.indexOf(0))>=0){
    if(n>4*1024*1024)throw Error();
    const m=JSON.parse(buf.subarray(0,n).toString("utf8"));buf=buf.subarray(n+1);
    if(Number.isInteger(m.id)){
     const q=pending.get(m.id);if(!q)continue;pending.delete(m.id);clearTimeout(q.timer);
     if(m.error)q.reject(Error("BROWSER_COMMAND_FAILED"));else q.resolve(m.result||{});
    }else if(typeof m.method==="string")listener(m);
   }
   if(buf.length>4*1024*1024)throw Error();
  }catch{stop();}
 });
 input.on("error",stop);output.on("error",stop);output.on("end",stop);
 return {send,stop,onEvent:fn=>{listener=fn;}};
}
function allowedRequest(url,method,origin){
 if(method!=="GET"&&method!=="HEAD")return false;
 try{
  const u=new URL(url);
  return u.origin===origin&&!u.username&&!u.password&&!u.search&&!u.hash&&(u.pathname==="/"||Object.hasOwn(FILES,u.pathname.slice(1)))&&url===origin+u.pathname;
 }catch{return false;}
}
async function main(){
 const browser=process.argv[2];
 if(process.argv.length!==3||!path.isAbsolute(browser)||!fs.statSync(browser).isFile())throw Error("BROWSER_PATH_REQUIRED");
 const profile=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),"harimaga-competition-browser-"));
 let server,child,pipe,exit,stage="START",checks=0,deniedExternal=0,deniedLocal=0,failedLocal=0,interceptFailed=false;
 const failures=[];
 const check=(condition,label)=>{assert.ok(condition,label);checks++;};
 try{
  server=createCompetitionDemoServer();server.listen(0,"127.0.0.1");await once(server,"listening");
  const origin="http://127.0.0.1:"+server.address().port;
  const env={...process.env};for(const key of Object.keys(env))if(/^(?:HARIMAGA_|FIREBASE_|GOOGLE_|GCLOUD_|GEMINI_|VERCEL_|NODE_OPTIONS$|NODE_TLS_REJECT_UNAUTHORIZED$|SSLKEYLOGFILE$|CHROME_LOG_FILE$)/i.test(key))delete env[key];
  child=spawn(browser,["--headless=new","--remote-debugging-pipe","--user-data-dir="+profile,"--no-first-run","--no-default-browser-check","--disable-extensions","--disable-background-networking","--disable-dev-shm-usage","about:blank"],{stdio:["ignore","ignore","ignore","pipe","pipe"],env,windowsHide:true});
  exit=new Promise(resolve=>{child.once("exit",resolve);child.once("error",resolve);});
  pipe=createPipe(child.stdio[3],child.stdio[4]);
  await pipe.send("Browser.getVersion");
  const {targetId}=await pipe.send("Target.createTarget",{url:"about:blank"});
  const {sessionId}=await pipe.send("Target.attachToTarget",{targetId,flatten:true});
  const send=(method,params={})=>pipe.send(method,params,sessionId);
  pipe.onEvent(m=>{
   if(m.sessionId!==sessionId)return;
   if(m.method==="Fetch.requestPaused"){
    const e=m.params,allowed=allowedRequest(e.request.url,e.request.method,origin);
    if(!allowed){
     try{if(new URL(e.request.url).origin===origin){if(e.request.url!==origin+"/favicon.ico"||e.resourceType!=="Other")deniedLocal++;}else deniedExternal++;}catch{deniedExternal++;}
    }
    void send(allowed?"Fetch.continueRequest":"Fetch.failRequest",allowed?{requestId:e.requestId}:{requestId:e.requestId,errorReason:"BlockedByClient"}).catch(()=>{interceptFailed=true;});
   }
   if(m.method==="Network.responseReceived"){
    const r=m.params.response;
    try{if(new URL(r.url).origin===origin&&r.status>=400)failedLocal++;}catch{}
   }
  });
  await send("Page.enable");await send("Runtime.enable");await send("Network.enable",{maxPostDataSize:0});
  await send("Fetch.enable",{patterns:[{urlPattern:"*",requestStage:"Request"}]});
  async function evaluate(expression){const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error("BROWSER_EVALUATION_FAILED");return r.result?.value;}
  async function waitFor(expression){for(let i=0;i<60;i++){if(await evaluate(expression))return true;await sleep(100);}return false;}
  for(const [width,height] of [[1280,900],[390,844]]){
   await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
   for(const [label,route,disabled,hidden,shared] of routes){
    stage=label+"_"+width;
    try{
    const url=origin+route;
    const nav=await send("Page.navigate",{url});check(!nav.errorText,"navigation");
    check(await waitFor("location.href==="+JSON.stringify(url)+" && document.readyState==='complete' && !!document.querySelector('main')"),"document ready");
    if(shared)check(await waitFor("document.getElementById('siteHeader')?.dataset.hmHeaderInit==='true'"),"shared shell mounted");
    if(label==="SERVICES")check(await waitFor("document.getElementById('registryLoad')?.disabled===false"),"registry controller initialized");
    if(hidden.length&&label!=="STAFF")check(await waitFor("document.getElementById('portalStatus')?.textContent.includes('Local session verification failed')"),"offline session failed closed");
    if(label==="STAFF")check(await waitFor("!document.getElementById('staffStatus')?.textContent.includes('Checking hosted session')"),"hosted-only controller initialized");
    const state=await evaluate("(()=>{const ids="+JSON.stringify(disabled)+",locked="+JSON.stringify(hidden)+";const root=document.documentElement;return {viewport:window.innerWidth,width:root.clientWidth,scroll:root.scrollWidth,main:!!document.querySelector('main')?.getClientRects().length,disabled:ids.every(id=>document.getElementById(id)?.disabled===true),hidden:locked.every(id=>{const e=document.getElementById(id);return e?.hidden===true&&getComputedStyle(e).display==='none';}),notice:document.body.innerText.toLowerCase().includes('independent student prototype')}})()");
    check(state?.main&&state.notice,"visible content and disclosure");
    check(state.disabled&&state.hidden,"locked controls and hidden content");
    if(!(state.viewport===width&&state.width>0&&state.width<=width&&state.scroll<=state.width+4)){
     const geometry=await evaluate("(()=>{const root=document.documentElement;return [...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length).map(e=>({tag:e.tagName,id:e.id||'',className:typeof e.className==='string'?e.className:'',right:Math.round(e.getBoundingClientRect().right),left:Math.round(e.getBoundingClientRect().left)})).filter(e=>e.right>root.clientWidth+4||e.left < -4).sort((a,b)=>b.right-a.right).slice(0,12)})()");
     console.log("BROWSER_GEOMETRY: "+JSON.stringify({viewport:state.viewport,client:state.width,scroll:state.scroll,requested:width,overflow:geometry}));
    }
    check(state.viewport===width&&state.width>0&&state.width<=width&&state.scroll<=state.width+4,"viewport overflow");
    if(label==="HOME"&&width===390){
     check(await evaluate("(()=>{const b=document.getElementById('hmMobileDrawerBtn'),d=document.getElementById('hmMobileDrawer');if(!b||!d||!b.getClientRects().length||!d.hidden)return false;b.click();return !d.hidden&&b.getAttribute('aria-expanded')==='true'&&document.activeElement?.id==='hmMobileDrawerClose'})()"),"mobile drawer open");
     check(await evaluate("(()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));const b=document.getElementById('hmMobileDrawerBtn'),d=document.getElementById('hmMobileDrawer');return d.hidden&&b.getAttribute('aria-expanded')==='false'&&document.activeElement===b})()"),"mobile drawer close");
    }
    console.log("BROWSER_PASS: "+stage);
    }catch(error){
     if(error?.code!=="ERR_ASSERTION")throw error;
     failures.push(stage);
     console.error("BROWSER_FAIL: "+stage+" "+error.message);
    }
   }
  }
  stage="NETWORK_BOUNDARY";check(!interceptFailed&&deniedLocal===0&&failedLocal===0,"local resources intact");
  stage="PAGE_ASSERTIONS";check(failures.length===0,"one or more page assertions failed");
 }catch(error){console.error("BROWSER_FAIL: "+stage+" "+(error?.code==="ERR_ASSERTION"?error.message:"browser operation failed"));throw Error("COMPETITION_BROWSER_GATE_FAILED");}
 finally{
  if(pipe){try{await Promise.race([pipe.send("Browser.close").catch(()=>{}),sleep(2000)]);}catch{}pipe.stop();}
  if(child?.pid&&child.exitCode===null&&child.signalCode===null){await Promise.race([exit,sleep(4000)]);if(child.exitCode===null&&child.signalCode===null){child.kill();await Promise.race([exit,sleep(4000)]);}}
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
  if(child?.pid&&child.exitCode===null&&child.signalCode===null)throw Error("BROWSER_CLEANUP_FAILED");
  fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300});
 }
 console.log(JSON.stringify({status:"PASS",checks,pages:routes.length,viewports:2,blockedExternalPageRequests:deniedExternal,scope:"Unauthenticated offline browser gate; no emulator, live provider or signed-in workflow acceptance"}));
}
module.exports={allowedRequest,createPipe};
if(require.main===module)main().catch(()=>{process.exitCode=1;});
