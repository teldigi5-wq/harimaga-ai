"use strict";
const {FILES,routeFile}=require("./original-frontend-server.cjs");
function createPipe(input,output,{commandTimeoutMs=12000,startupTimeoutMs=30000}={}){
 let seq=0,buf=Buffer.alloc(0),closed=false,listener=()=>{};
 const pending=new Map();
 function stop(){if(closed)return;closed=true;for(const q of pending.values()){clearTimeout(q.timer);q.reject(Error("BROWSER_PIPE_CLOSED"));}pending.clear();}
 function send(method,params={},sessionId){
  if(closed)return Promise.reject(Error("BROWSER_PIPE_CLOSED"));
  const id=++seq;
  return new Promise((resolve,reject)=>{
   const timeout=method==="Browser.getVersion"?startupTimeoutMs:commandTimeoutMs;
   const timer=setTimeout(()=>{pending.delete(id);reject(Error("BROWSER_PIPE_TIMEOUT"));},timeout);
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
 if(!["GET","HEAD"].includes(method))return false;
 try{const u=new URL(url);return u.origin===origin&&!u.username&&!u.password&&!u.hash&&url===origin+u.pathname+u.search&&Boolean(routeFile(u.pathname+u.search));}catch{return false;}
}
// Track every interception command, including rejected requests. Navigation may
// cancel a paused request; drain outstanding commands before explicit navigation.
// Never ignore command rejection or report raw browser messages or request URLs.
function createInterceptionTracker({sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),clock=()=>performance.now(),quietMs=150,timeoutMs=5000}={}){
 const pending=new Set();let revision=0,failed=null;
 function track(command,allowed,stage){
  const action=allowed?"CONTINUE":"BLOCK";
  const item=Promise.resolve(command).catch(error=>{
   const reason=["BROWSER_COMMAND_FAILED","BROWSER_PIPE_TIMEOUT","BROWSER_PIPE_CLOSED"].includes(error?.message)?error.message:"UNCLASSIFIED";
   if(!failed)failed=Object.freeze({stage,action,reason});
  });
  revision++;pending.add(item);
  void item.then(()=>{pending.delete(item);revision++;});
 }
 function assertIntact(){
  if(failed)throw Object.assign(Error("interception "+failed.stage+" "+failed.action+" "+failed.reason),{code:"FIXED_ASSERTION"});
 }
 async function drain(){
  const deadline=clock()+timeoutMs;
  for(;;){
   assertIntact();
   if(clock()>=deadline)throw Object.assign(Error("interception drain deadline"),{code:"FIXED_ASSERTION"});
   const start=revision;
   await sleep(quietMs);
   assertIntact();
   if(pending.size===0&&revision===start)return;
  }
 }
 return Object.freeze({track,drain,assertIntact});
}
// Wait for permitted network requests to finish, not just Fetch acknowledgements.
// Interception command failures remain fatal.
function createNetworkTracker({sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),clock=()=>performance.now(),quietMs=150,timeoutMs=10000}={}){
 const pending=new Set();let revision=0;
 function start(id,permitted){if(typeof id!=="string")return;if(permitted){pending.add(id);revision++;}else finish(id);}
 function finish(id){if(pending.delete(id))revision++;}
 async function drain(){
  const deadline=clock()+timeoutMs;
  for(;;){
   if(clock()>=deadline)throw Object.assign(Error("network drain deadline"),{code:"FIXED_ASSERTION"});
   const before=revision;await sleep(quietMs);
   if(!pending.size&&before===revision)return;
  }
 }
 return Object.freeze({start,finish,drain});
}
module.exports={allowedRequest,createPipe,createInterceptionTracker,createNetworkTracker};
