"use strict";

// Public transport adapter. No provider calls, credentials or business logic here.
const {ENDPOINTS:CITIZEN}=require("./hostedPublicCitizenGateway.cjs");
const {ENDPOINTS:STAFF}=require("./hostedPrivilegedStaffGateway.cjs");
const {AI_PATH}=require("./hostedLifePathRoute.cjs");
const ORIGIN="https://harimaga-ai-2026.vercel.app";
const PATHS=new Set([...CITIZEN.map(n=>"/api/call/"+n),...STAFF.map(n=>"/api/staff/"+n),AI_PATH]);
const ERRORS={400:["INVALID_ARGUMENT","Invalid request."],403:["PERMISSION_DENIED","Access denied."],404:["NOT_FOUND","Resource unavailable."],405:["INVALID_ARGUMENT","Method not allowed."],503:["UNAVAILABLE","Hosted demonstration unavailable."]};
function error(status){
  const [label,message]=ERRORS[status];
  return new Response(JSON.stringify({error:{status:label,message}}),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Cross-Origin-Resource-Policy":"same-origin",...(status===405?{Allow:"POST"}:{})}});
}
function createHostedGatewayAdapter(entry){
  if(typeof entry!=="function")throw new TypeError("Hosted entry required");
  return async function gateway(request){
    try{
      if(!(request instanceof Request))return error(400);
      const url=new URL(request.url);
      if(url.origin!==ORIGIN||request.headers.get("origin")!==ORIGIN)return error(403);
      if(url.href!==ORIGIN+"/api/gateway")return error(404);
      if(request.method!=="POST")return error(405);
      if(!request.body||request.bodyUsed||request.signal.aborted||request.headers.has("content-encoding"))return error(400);
      const operation=request.headers.get("x-harimaga-operation");
      if(!PATHS.has(operation))return error(404);
      // No redirects, network proxying or caller-selected origins. Preserve the
      // original body stream and cancellation; the HTTP entry enforces bounds,
      // attestation, identity and admission before any business dispatch.
      const headers=new Headers();
      for(const name of ["origin","authorization","x-firebase-appcheck","content-type","content-length"]){
        if(request.headers.has(name))headers.set(name,request.headers.get(name));
      }
      const forwarded=new Request(ORIGIN+operation,{method:"POST",headers,body:request.body,duplex:"half",signal:request.signal});
      const response=await entry(forwarded);
      return response instanceof Response?response:error(503);
    }catch{return error(503);}
  };
}
module.exports={createHostedGatewayAdapter};
