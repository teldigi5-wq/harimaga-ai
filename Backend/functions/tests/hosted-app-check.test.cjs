"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {APP_ID,readAppCheckToken,verifyHostedAppCheck,requiresLimitedUseToken}=require("../hosted/hostedAppCheck.cjs");
const {createHostedHttpEntry}=require("../hosted/hostedHttpEntry.cjs");
const TOKEN="aaa.bbb.ccc",NOW=1700000000000,ORIGIN="https://harimaga-ai-2026.vercel.app";
const good=()=>({appId:APP_ID,token:{sub:APP_ID,exp:NOW/1000+60}});
const clock=()=>NOW;
for(const [label,value] of [["missing",null],["empty",""],["malformed","abc"],["combined",TOKEN+", "+TOKEN],["oversized","a".repeat(16384)+".b.c"]]){
  test("reject "+label+" attestation header",()=>{const h=new Headers();if(value!==null)h.set("x-firebase-appcheck",value);assert.equal(readAppCheckToken(h),null);});
}
test("valid header shape accepted",()=>assert.equal(readAppCheckToken(new Headers({"X-Firebase-AppCheck":TOKEN})),TOKEN));
for(const [label,result] of [["wrong app",{...good(),appId:"other"}],["wrong subject",{...good(),token:{...good().token,sub:"other"}}],["expired",{...good(),token:{...good().token,exp:NOW/1000}}],["missing claims",{appId:APP_ID}],["invalid expiry",{...good(),token:{...good().token,exp:"9999999999"}}]]){
  test("verified response rejects "+label,async()=>assert.equal(await verifyHostedAppCheck(TOKEN,async()=>result,clock),false));
}
test("provider rejection fails closed",async()=>assert.equal(await verifyHostedAppCheck(TOKEN,async()=>{throw Error("provider failure");},clock),false));
test("invalid token never reaches verifier",async()=>{let calls=0;assert.equal(await verifyHostedAppCheck("bad",async()=>{calls++;return good();},clock),false);assert.equal(calls,0);});
test("valid verified app accepted",async()=>assert.equal(await verifyHostedAppCheck(TOKEN,async t=>{assert.equal(t,TOKEN);return good();},clock),true));
function fixture({enabled=true,verifier=async()=>good()}={}){
  const counts={initialized:0,verified:0,dispatched:0};
  const handle=createHostedHttpEntry({configuration:()=>({projectId:"harimaga-ai-2026",origin:ORIGIN,expiresAtMs:NOW+60000}),enabled:()=>enabled,clock,
    initialize:async()=>{counts.initialized++;return async request=>{counts.dispatched++;assert.equal(request.headers.has("x-firebase-appcheck"),false);return new Response(JSON.stringify({result:true}),{status:200});};},
    verifyAppCheck:async (token,consume)=>{counts.verified++;return verifyHostedAppCheck(token,verifier,clock,consume);}
  });
  const request=(token,path="/api/call/getAccessContext")=>{const headers={origin:ORIGIN,authorization:"Bearer "+TOKEN,"content-type":"application/json"};if(token!==null)headers["x-firebase-appcheck"]=token;return new Request(ORIGIN+path,{method:"POST",headers,body:JSON.stringify({data:{}})});};
  return {counts,handle,request};
}
test("gateway denies missing token before initialization",async()=>{const f=fixture();assert.equal((await f.handle(f.request(null))).status,403);assert.deepEqual(f.counts,{initialized:0,verified:0,dispatched:0});});
test("gateway denies wrong app before business dispatch",async()=>{const f=fixture({verifier:async()=>({...good(),appId:"other"})});assert.equal((await f.handle(f.request(TOKEN))).status,403);assert.deepEqual(f.counts,{initialized:1,verified:1,dispatched:0});});
test("gateway denies verification failure",async()=>{const f=fixture({verifier:async()=>{throw Error("network");}});assert.equal((await f.handle(f.request(TOKEN))).status,403);assert.equal(f.counts.dispatched,0);});
test("gateway checks each request and strips token before dispatch",async()=>{const f=fixture();for(let i=0;i<2;i++)assert.equal((await f.handle(f.request(TOKEN))).status,200);assert.deepEqual(f.counts,{initialized:1,verified:2,dispatched:2});});
test("staff route cannot skip attestation",async()=>{const f=fixture();assert.equal((await f.handle(f.request(null,"/api/staff/getStaffAccessContext"))).status,403);assert.equal(f.counts.dispatched,0);});
test("disabled gateway stays unavailable",async()=>{const f=fixture({enabled:false});assert.equal((await f.handle(f.request(TOKEN))).status,503);assert.deepEqual(f.counts,{initialized:0,verified:0,dispatched:0});});
test("constructor requires verifier",()=>assert.throws(()=>createHostedHttpEntry({configuration:()=>({}),enabled:()=>true,initialize:async()=>()=>{}}),TypeError));

test("ordinary and limited-use SDK options are distinct",async()=>{const opts=[];const verifier=async(t,o)=>{opts.push(o);return good();};assert.equal(await verifyHostedAppCheck(TOKEN,verifier,clock,false),true);assert.equal(await verifyHostedAppCheck(TOKEN,verifier,clock,true),true);assert.deepEqual(opts,[undefined,{consume:true}]);});
test("already consumed token rejected before sensitive dispatch",async()=>{const f=fixture({verifier:async()=>({...good(),alreadyConsumed:true})});assert.equal((await f.handle(f.request(TOKEN,"/api/staff/getStaffAccessContext"))).status,403);assert.equal(f.counts.dispatched,0);});
test("first use accepted, mock replay rejected across requests",async()=>{let consumed=false;const f=fixture({verifier:async(t,o)=>{assert.deepEqual(o,{consume:true});const result={...good(),alreadyConsumed:consumed};consumed=true;return result;}});assert.equal((await f.handle(f.request(TOKEN,"/api/call/submitApplication"))).status,200);assert.equal((await f.handle(f.request(TOKEN,"/api/call/submitApplication"))).status,403);assert.equal(f.counts.dispatched,1);});
test("consumption provider failure denies sensitive request",async()=>{const f=fixture({verifier:async(t,o)=>{assert.deepEqual(o,{consume:true});throw Error("missing IAM permission");}});assert.equal((await f.handle(f.request(TOKEN,"/api/staff/getStaffAccessContext"))).status,403);assert.equal(f.counts.dispatched,0);});
test("invalid consumption result is rejected",async()=>assert.equal(await verifyHostedAppCheck(TOKEN,async()=>({...good(),alreadyConsumed:"false"}),clock,true),false));
test("client and server replay policy agrees on all hosted endpoints",async()=>{const {requiresLimitedUseToken:client}=await import("../../../Frontend/js/integration/harimaga-hosted-client.mjs");const {ENDPOINTS:citizen}=require("../hosted/hostedPublicCitizenGateway.cjs");const {ENDPOINTS:staff}=require("../hosted/hostedPrivilegedStaffGateway.cjs");for(const p of [...citizen.map(n=>"/api/call/"+n),...staff.map(n=>"/api/staff/"+n),"/api/call/planLifePath","/api/call/unknown"]){assert.equal(client(p),requiresLimitedUseToken(p),p);}for(const p of ["/api/call/submitApplication","/api/call/getDocument","/api/call/reserveAppointment","/api/call/planLifePath",...staff.map(n=>"/api/staff/"+n)])assert.equal(requiresLimitedUseToken(p),true,p);assert.equal(requiresLimitedUseToken("/api/call/listServices"),false);});
