"use strict";

// Server-only composition. No public route, automatic app initialization,
// environment mutation, secret loading or provider access on import.
const {createPublicCitizenGateway,ENDPOINTS:CITIZEN}=require("./hostedPublicCitizenGateway.cjs");
const {createPrivilegedStaffGateway,ENDPOINTS:STAFF,OFFICER_ENDPOINTS:OFFICER}=require("./hostedPrivilegedStaffGateway.cjs");
const {AI_PATH,isHostedAiEnabled,createHostedLifePathRoute}=require("./hostedLifePathRoute.cjs");
const {createHostedCallableScope}=require("./hostedCallableScope.cjs");
const CALLABLES=Object.freeze([...CITIZEN,...OFFICER]);
const fail=code=>{throw Object.assign(new Error(code),{code});};
const equal=(a,b)=>!!a&&!!b&&a.projectId===b.projectId&&a.origin===b.origin&&a.expiresAtMs===b.expiresAtMs;
const response=(status,label,message)=>new Response(JSON.stringify({error:{status:label,message}}),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});

function createHostedRuntime({configuration,guard,enabled,auth,database,publicKeys,callables,clock=Date.now,aiEnabled=()=>false,planLifePath}) {
  if (![configuration,guard,enabled,clock].every(f=>typeof f==="function")||!callables||typeof callables!=="object")throw new TypeError("Missing runtime dependency");
  // Capture only explicitly listed Firebase callable run methods. No dynamic
  // property lookup by client input, fallback handler or HTTP invocation.
  const handlers=new Map();
  for(const name of CALLABLES){
    const descriptor=Object.getOwnPropertyDescriptor(callables,name);
    // TypeScript re-exports may be getter properties; this module receives only
    // trusted server imports, never client data. Resolve once at construction.
    const fn=descriptor?callables[name]:undefined;
    if(typeof fn!=="function"||typeof fn.run!=="function")throw new TypeError(`Missing callable handler: ${name}`);
    handlers.set(name,fn.run.bind(fn));
  }
  function config(){if(enabled()!==true)fail("failed-precondition");const supplied=configuration();const c=supplied&&Object.freeze({...supplied});if(!c||c.projectId!=="harimaga-ai-2026"||!Number.isSafeInteger(c.expiresAtMs)||c.expiresAtMs<=clock())fail("failed-precondition");guard(c);return c;}
  function checked(c){if(!equal(c,config()))fail("failed-precondition");}
  const dependencies={configuration:config,guard:checked,auth,database,publicKeys,clock};
  const scope=createHostedCallableScope(dependencies);
  function invoke(allowed){return async(name,context)=>{
    if(!allowed.includes(name)||!handlers.has(name))fail("permission-denied");
    return scope.run(name,context,async()=>{
      // Never forward raw HTTP headers or client-supplied auth metadata. Only
      // verified gateway identity and the original bearer/origin cross the bridge.
      const headers=Object.freeze({authorization:context.authorization,origin:context.origin});
      const res=Object.freeze({setHeader(name,value){if(typeof name!=="string"||name.toLowerCase()!=="cache-control"||value!=="no-store")fail("internal");}});
      const rawRequest=Object.freeze({headers,res,method:"POST"});
      const request=Object.freeze({data:context.data,auth:Object.freeze({uid:context.auth.uid,token:Object.freeze({...context.auth.token})}),rawRequest});
      return handlers.get(name)(request);
    });
  };}
  if(typeof aiEnabled!=="function"||(planLifePath!==undefined&&typeof planLifePath!=="function"))throw new TypeError("Invalid AI runtime dependency");
  const ai=planLifePath?createHostedLifePathRoute({enabled:aiEnabled,plan:planLifePath}):null;
  const citizen=createPublicCitizenGateway({...dependencies,invoke:invoke(CITIZEN)});
  const staff=createPrivilegedStaffGateway({...dependencies,invokeOfficer:invoke(OFFICER)});
  return async function handle(request){
    try{
      if(enabled()!==true)return response(503,"UNAVAILABLE","Hosted demonstration unavailable.");
      const c=config();
      if(!(request instanceof Request))return response(400,"INVALID_ARGUMENT","Invalid request.");
      const url=new URL(request.url);
      if(url.origin!==c.origin||request.headers.get("origin")!==c.origin)return response(403,"PERMISSION_DENIED","Access denied.");
      if(url.pathname===AI_PATH&&!url.search&&!url.hash&&ai&&aiEnabled()===true){
        const result=await ai(request,c);checked(c);if(aiEnabled()!==true)return response(503,"UNAVAILABLE","AI service unavailable.");return result;
      }
      const match=/^\/api\/(call|staff)\/([A-Za-z]+)$/.exec(url.pathname);
      if(url.search||url.hash||!match||!(match[1]==="call"?CITIZEN:STAFF).includes(match[2]))return response(404,"NOT_FOUND","Resource unavailable.");
      const result=await (match[1]==="call"?citizen:staff)(request);
      // Disable/expiry changes also prevent disclosure after a staff mutation.
      checked(c);
      return result;
    }catch{return response(503,"UNAVAILABLE","Hosted demonstration unavailable.");}
  };
}

// Explicitly invoked by a future server-only entry point AFTER initializing
// the exact project Admin app. The signing keys must come from trusted config.
function createProductionHostedRuntime({publicKeys}={}){
  const enabled=()=>process.env.HARIMAGA_HOSTED_PUBLIC_ACCESS==="true";
  if(!enabled())fail("failed-precondition");
  const {requireHostedRuntime}=require("../lib/security/runtimeMode.js");
  const config=requireHostedRuntime();
  const {getApp}=require("firebase-admin/app"),{getAuth}=require("firebase-admin/auth"),{getFirestore}=require("firebase-admin/firestore");
  const app=getApp();
  if(app.options.projectId!==config.projectId)fail("failed-precondition");
  const auth=getAuth(app),database=getFirestore(app);
  // Ensure the underlying handlers use the same database/app instance.
  if(require("../lib/config/firebase.js").db!==database)fail("failed-precondition");
  const callables=require("../lib/index.js");
  return createHostedRuntime({configuration:requireHostedRuntime,guard:c=>{if(!equal(c,requireHostedRuntime()))fail("failed-precondition");},enabled,auth,database,publicKeys,callables,aiEnabled:()=>isHostedAiEnabled(process.env),planLifePath:(...args)=>require("./hostedLifePathAi.cjs").createProductionHostedLifePathAi()(...args)});
}
module.exports={CALLABLES,createHostedRuntime,createProductionHostedRuntime};
