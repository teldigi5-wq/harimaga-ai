"use strict";
const {FILES,routeFile}=require("./original-frontend-server.cjs");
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
 if(!["GET","HEAD"].includes(method))return false;
 try{const u=new URL(url);return u.origin===origin&&!u.username&&!u.password&&!u.hash&&url===origin+u.pathname+u.search&&Boolean(routeFile(u.pathname+u.search));}catch{return false;}
}
module.exports={allowedRequest,createPipe};
