"use strict";
// Server-only route. The AI service owns identity and atomic quota reservation.
const AI_PATH="/api/call/planLifePath";
const MAX_AI_BODY_BYTES=1024;
const {MAX_RESPONSE_BYTES}=require("./hostedGateway.cjs");
const errors=Object.freeze({"invalid-argument":[400,"INVALID_ARGUMENT","Invalid request."],"unauthenticated":[401,"UNAUTHENTICATED","Please sign in again."],"permission-denied":[403,"PERMISSION_DENIED","Access denied."],"resource-exhausted":[429,"RESOURCE_EXHAUSTED","Demonstration limit reached."],"failed-precondition":[503,"UNAVAILABLE","AI service unavailable."],"internal":[500,"INTERNAL","Unable to complete request."]});
function reply(status,data){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});}
function failure(code){const [status,label,message]=Object.hasOwn(errors,code)?errors[code]:errors.internal;return reply(status,{error:{status:label,message}});}
function isHostedAiEnabled(env){return env.HARIMAGA_HOSTED_PUBLIC_ACCESS==="true"&&env.HARIMAGA_HOSTED_AI==="synthetic-fixtures-only"&&env.HARIMAGA_HOSTED_AI_FREE_TIER_CONFIRMED==="true"&&!env.CI&&typeof env.GEMINI_API_KEY==="string"&&env.GEMINI_API_KEY.trim().length>0;}
const fail=code=>{throw Object.assign(new Error(code),{code});};
async function readFixture(request){
  const length=request.headers.get("content-length");
  if(length!==null&&(!/^\d{1,9}$/.test(length)||Number(length)>MAX_AI_BODY_BYTES))fail("invalid-argument");
  if(!request.body||request.bodyUsed||request.signal.aborted)fail("invalid-argument");
  const reader=request.body.getReader(),chunks=[];let size=0,done=false,timer,abort;
  try{
    const stop=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error("body deadline"),{code:"invalid-argument"})),5000);abort=()=>reject(Object.assign(Error("aborted"),{code:"invalid-argument"}));request.signal.addEventListener("abort",abort,{once:true});if(request.signal.aborted)abort();});
    await Promise.race([stop,(async()=>{for(;;){const r=await reader.read();if(r.done){done=true;return;}if(!(r.value instanceof Uint8Array)||chunks.length>=1024)fail("invalid-argument");size+=r.value.byteLength;if(size>MAX_AI_BODY_BYTES)fail("invalid-argument");chunks.push(Buffer.from(r.value));}})()]);
    if(length!==null&&Number(length)!==size)fail("invalid-argument");
    const text=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks));
    // Deliberately narrow envelope: no duplicate keys, escaped field names,
    // arbitrary text, additional data or alternate routing parameters.
    const m=/^[ \t\r\n]*\{[ \t\r\n]*"data"[ \t\r\n]*:[ \t\r\n]*\{[ \t\r\n]*"fixtureId"[ \t\r\n]*:[ \t\r\n]*"([a-z_]+)"[ \t\r\n]*\}[ \t\r\n]*\}[ \t\r\n]*$/.exec(text);
    if(!m||m[0]!==text)fail("invalid-argument");
    return {fixtureId:m[1]};
  }catch{fail("invalid-argument");}finally{clearTimeout(timer);request.signal.removeEventListener("abort",abort);if(!done){try{void reader.cancel().catch(()=>{});}catch{}}try{reader.releaseLock();}catch{}}
}
function createHostedLifePathRoute({enabled,plan}){
  if(typeof enabled!=="function"||typeof plan!=="function")throw new TypeError("Missing AI route dependency");
  return async(request,config)=>{
    try{
      if(enabled()!==true)fail("failed-precondition");
      if(!(request instanceof Request))fail("invalid-argument");
      const u=new URL(request.url);
      if(u.origin!==config.origin||request.headers.get("origin")!==config.origin)fail("permission-denied");
      if(u.pathname!==AI_PATH||u.search||u.hash)return reply(404,{error:{status:"NOT_FOUND",message:"Resource unavailable."}});
      if(request.method!=="POST")return reply(405,{error:{status:"INVALID_ARGUMENT",message:"Method not allowed."}});
      if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get("content-type")??"")||request.headers.has("content-encoding"))fail("invalid-argument");
      const header=request.headers.get("authorization")??"",m=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
      if(header.length>16384||!m||m[0]!==header)fail("unauthenticated");
      const input=await readFixture(request);
      if(enabled()!==true||request.signal.aborted)fail("failed-precondition");
      const result=await plan(m[1],input,config.origin);
      if(enabled()!==true||request.signal.aborted)fail("failed-precondition");
      if(!result||Buffer.byteLength(JSON.stringify({result}),"utf8")>MAX_RESPONSE_BYTES)fail("internal");
      return reply(200,{result});
    }catch(e){return failure(typeof e?.code==="string"?e.code:"internal");}
  };
}
module.exports={AI_PATH,MAX_AI_BODY_BYTES,isHostedAiEnabled,createHostedLifePathRoute};
