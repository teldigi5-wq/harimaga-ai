"use strict";

// Server-only Web Request/Response entry. No SDK initialization on import.
const {createHash,createPublicKey}=require("node:crypto");
const {ENDPOINTS:CITIZEN}=require("./hostedPublicCitizenGateway.cjs");
const {ENDPOINTS:STAFF}=require("./hostedPrivilegedStaffGateway.cjs");
const {AI_PATH,MAX_AI_BODY_BYTES,isHostedAiEnabled}=require("./hostedLifePathRoute.cjs");
const {MAX_REQUEST_BYTES,MAX_RESPONSE_BYTES}=require("./hostedGateway.cjs");
const {readAppCheckToken,verifyHostedAppCheck,requiresLimitedUseToken}=require("./hostedAppCheck.cjs");
const PROJECT="harimaga-ai-2026";
const MAX_IN_FLIGHT=4;
const BODY_DEADLINE_MS=5000;
const messages={400:["INVALID_ARGUMENT","Invalid request."],401:["UNAUTHENTICATED","Please sign in again."],403:["PERMISSION_DENIED","Access denied."],404:["NOT_FOUND","Resource unavailable."],405:["INVALID_ARGUMENT","Method not allowed."],408:["DEADLINE_EXCEEDED","Request body deadline exceeded."],413:["INVALID_ARGUMENT","Request too large."],429:["RESOURCE_EXHAUSTED","Server busy. Try again later."],500:["INTERNAL","Unable to complete request."],503:["UNAVAILABLE","Hosted demonstration unavailable."]};
const safeHeaders=()=>({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Cross-Origin-Resource-Policy":"same-origin"});
const error=status=>new Response(JSON.stringify({error:{status:messages[status][0],message:messages[status][1]}}),{status,headers:{...safeHeaders(),...(status===405?{Allow:"POST"}:{})}});
class EntryFault extends Error {constructor(status){super("Request rejected");this.status=status;}}
const fault=status=>new EntryFault(status);
function validConfig(c,clock){
  if(!c||c.projectId!==PROJECT||typeof c.origin!=="string"||!Number.isSafeInteger(c.expiresAtMs)||c.expiresAtMs<=clock())throw fault(503);
  const u=new URL(c.origin);
  if(u.origin!==c.origin||u.protocol!=="https:"||! /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(u.hostname)||u.port||u.username||u.password)throw fault(503);
  return Object.freeze({projectId:c.projectId,origin:c.origin,expiresAtMs:c.expiresAtMs,deploymentFingerprint:c.deploymentFingerprint});
}
const same=(a,b)=>Object.keys(a).every(k=>a[k]===b[k]);
function route(request,c,aiEnabled){
  if(!(request instanceof Request))throw fault(400);
  const u=new URL(request.url);
  if(u.origin!==c.origin||request.headers.get("origin")!==c.origin)throw fault(403);
  const m=/^\/api\/(call|staff)\/([A-Za-z]+)$/.exec(u.pathname);
  if(u.search||u.hash||!m||(!((m[1]==="call"?CITIZEN:STAFF).includes(m[2]))&&!(u.pathname===AI_PATH&&aiEnabled()===true)))throw fault(404);
  if(request.method!=="POST")throw fault(405);
  if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get("content-type")??"")||request.headers.has("content-encoding"))throw fault(400);
  const authorization=request.headers.get("authorization")??"";
  if(authorization.length>16384||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/i.test(authorization))throw fault(401);
  const appCheckToken=readAppCheckToken(request.headers);
  if(appCheckToken===null)throw fault(403);
  const maxBytes=u.pathname===AI_PATH?MAX_AI_BODY_BYTES:MAX_REQUEST_BYTES;
  const length=request.headers.get("content-length");
  if(length!==null){if(!/^\d{1,9}$/.test(length))throw fault(400);if(Number(length)>maxBytes)throw fault(413);}
  if(!request.body||request.bodyUsed||request.signal.aborted)throw fault(400);
  return {authorization,appCheckToken,length,maxBytes};
}
async function boundedBody(request,length,deadline,maxBytes){
  const reader=request.body.getReader();let timer,abort,completed=false;
  const chunks=[];let size=0;const started=performance.now();
  const stop=new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(fault(408)),deadline);
    abort=()=>reject(fault(400));request.signal.addEventListener("abort",abort,{once:true});
    if(request.signal.aborted)abort();
  });
  try{
    await Promise.race([stop,(async()=>{
      while(true){
        const {done,value}=await reader.read();
        if(performance.now()-started>=deadline)throw fault(408);
        if(done){completed=true;break;}
        if(!(value instanceof Uint8Array)||chunks.length>=4096)throw fault(400);
        size+=value.byteLength;if(size>maxBytes)throw fault(413);
        chunks.push(Buffer.from(value));
      }
    })()]);
    if(length!==null&&Number(length)!==size)throw fault(400);
    const bytes=Buffer.concat(chunks,size);
    let parsed;try{parsed=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}catch{throw fault(400);}
    if(!parsed||Object.getPrototypeOf(parsed)!==Object.prototype||Object.keys(parsed).length!==1||!Object.hasOwn(parsed,"data"))throw fault(400);
    return bytes;
  }finally{
    clearTimeout(timer);request.signal.removeEventListener("abort",abort);
    if(!completed){try{void reader.cancel().catch(()=>{});}catch{/* no provider access */}}
    try{reader.releaseLock();}catch{/* pending read was cancelled */}
  }
}
function createHostedHttpEntry({configuration,enabled,initialize,verifyAppCheck,clock=Date.now,maxInFlight=MAX_IN_FLIGHT,bodyDeadlineMs=BODY_DEADLINE_MS,aiEnabled=()=>false}){
  if(![configuration,enabled,initialize,verifyAppCheck,clock,aiEnabled].every(f=>typeof f==="function")||!Number.isSafeInteger(maxInFlight)||maxInFlight<1||maxInFlight>MAX_IN_FLIGHT||!Number.isSafeInteger(bodyDeadlineMs)||bodyDeadlineMs<1||bodyDeadlineMs>BODY_DEADLINE_MS)throw new TypeError("Invalid HTTP entry configuration");
  let active=0,initialization=null,pinned=null;
  const current=()=>{if(enabled()!==true)throw fault(503);return validConfig(configuration(),clock);};
  const check=c=>{if(!same(c,current()))throw fault(503);};
  async function runtime(c){
    if(pinned&&!same(c,pinned))throw fault(503);
    if(!initialization){pinned=c;initialization=Promise.resolve().then(()=>{check(c);return initialize(c);}).then(handle=>{if(typeof handle!=="function")throw fault(503);return handle;});}
    try{return await initialization;}catch{throw fault(503);}
  }
  return async function handle(request){
    let slot=false;
    try{
      const c=current(),{authorization,appCheckToken,length,maxBytes}=route(request,c,aiEnabled);
      if(active>=maxInFlight)throw fault(429);
      active++;slot=true;
      const bytes=await boundedBody(request,length,bodyDeadlineMs,maxBytes);
      check(c);if(request.signal.aborted)throw fault(400);
      const dispatch=await runtime(c);check(c);if(request.signal.aborted)throw fault(400);
      if(await verifyAppCheck(appCheckToken,requiresLimitedUseToken(new URL(request.url).pathname))!==true)throw fault(403);
      check(c);if(request.signal.aborted)throw fault(400);
      // Reconstruct only validated transport fields. Never forward cookies,
      // forwarding headers, injected identity headers or untrusted host values.
      const forwarded=new Request(request.url,{method:"POST",headers:{origin:c.origin,authorization,"content-type":"application/json; charset=utf-8","content-length":String(bytes.length)},body:bytes});
      const response=await dispatch(forwarded);
      check(c);
      if(!(response instanceof Response)||response.status<200||response.status>599||response.status===204||response.status===205||response.status===304)throw fault(500);
      // The trusted runtime already bounds its output; enforce the same cap here.
      const data=await response.arrayBuffer();if(data.byteLength>MAX_RESPONSE_BYTES)throw fault(500);
      check(c);if(request.signal.aborted)throw fault(400);
      return new Response(data,{status:response.status,headers:safeHeaders()});
    }catch(e){return error(e instanceof EntryFault&&Object.hasOwn(messages,e.status)?e.status:503);}
    finally{if(slot)active--;}
  };
}
function decodePublicKey(raw){
  if(typeof raw!=="string"||raw.length!==60||! /^[A-Za-z0-9+/]{59}=$/.test(raw))throw fault(503);
  const der=Buffer.from(raw,"base64");if(der.length!==44||der.toString("base64")!==raw)throw fault(503);
  const key=createPublicKey({key:der,format:"der",type:"spki"});if(key.asymmetricKeyType!=="ed25519")throw fault(503);
  return key.export({type:"spki",format:"pem"});
}
function deploymentSettings(env){
  const publicKeys=[decodePublicKey(env.HARIMAGA_BOOTSTRAP_PUBLIC_KEY_1),decodePublicKey(env.HARIMAGA_BOOTSTRAP_PUBLIC_KEY_2)];
  if(publicKeys[0]===publicKeys[1])throw fault(503);
  const raw=env.HARIMAGA_FIREBASE_ADMIN_CREDENTIALS_JSON;
  // Explicit credential JSON is optional; ADC is the alternative. Never log either.
  if(raw!==undefined&&(typeof raw!=="string"||raw.length>32768||raw.length===0))throw fault(503);
  const deploymentFingerprint=createHash("sha256").update(JSON.stringify([publicKeys,raw??null,isHostedAiEnabled(env),isHostedAiEnabled(env)?env.GEMINI_API_KEY.trim():null])).digest("hex");
  return {publicKeys,raw,deploymentFingerprint};
}
function parseCredential(raw){
  let v;try{v=JSON.parse(raw);}catch{throw fault(503);}
  if(!v||Object.getPrototypeOf(v)!==Object.prototype||v.type!=="service_account"||v.project_id!==PROJECT||typeof v.client_email!=="string"||! /^[a-z0-9][a-z0-9-]*@harimaga-ai-2026\.iam\.gserviceaccount\.com$/.test(v.client_email)||typeof v.private_key!=="string"||!v.private_key.startsWith("-----BEGIN PRIVATE KEY-----\n")||!v.private_key.trimEnd().endsWith("-----END PRIVATE KEY-----"))throw fault(503);
  return {projectId:PROJECT,clientEmail:v.client_email,privateKey:v.private_key};
}
function createProductionHttpEntry(){
  const enabled=()=>process.env.HARIMAGA_HOSTED_PUBLIC_ACCESS==="true";
  return createHostedHttpEntry({enabled,verifyAppCheck:(token,consume)=>verifyHostedAppCheck(token,(t,options)=>require("firebase-admin/app-check").getAppCheck().verifyToken(t,options),Date.now,consume),aiEnabled:()=>isHostedAiEnabled(process.env),configuration(){
    const {resolveHostedConfiguration}=require("../lib/security/hostedCompetition.js");
    return {...resolveHostedConfiguration(process.env),deploymentFingerprint:deploymentSettings(process.env).deploymentFingerprint};
  },initialize(c){
    const settings=deploymentSettings(process.env);if(settings.deploymentFingerprint!==c.deploymentFingerprint)throw fault(503);
    const {getApps,initializeApp,cert,applicationDefault}=require("firebase-admin/app");
    // Do not trust an app initialized by a different entry point.
    if(getApps().length!==0)throw fault(503);
    const credential=settings.raw===undefined?applicationDefault():cert(parseCredential(settings.raw));
    initializeApp({projectId:PROJECT,credential});
    return require("./hostedRuntime.cjs").createProductionHostedRuntime({publicKeys:settings.publicKeys});
  }});
}
module.exports={createHostedHttpEntry,createProductionHttpEntry,MAX_IN_FLIGHT,BODY_DEADLINE_MS};
