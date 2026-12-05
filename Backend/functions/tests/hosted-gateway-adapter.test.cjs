"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {createHostedGatewayAdapter}=require("../hosted/hostedGatewayAdapter.cjs");
const {createHostedHttpEntry}=require("../hosted/hostedHttpEntry.cjs");
const ORIGIN="https://harimaga-ai-2026.vercel.app",URL=ORIGIN+"/api/gateway",TOKEN="aaa.bbb.ccc",BODY='{"data":{}}',NOW=1700000000000;
function req({url=URL,method="POST",operation="/api/call/getAccessContext",headers={},body=BODY,signal}={}){
  const h=new Headers({origin:ORIGIN,authorization:"Bearer "+TOKEN,"x-firebase-appcheck":TOKEN,"content-type":"application/json","x-harimaga-operation":operation,...headers});
  for(const [k,v] of Object.entries(headers))if(v===null)h.delete(k);
  return new Request(url,{method,headers:h,...(["GET","HEAD"].includes(method)?{}:{body}),signal});
}
function fixture({enabled=true,valid=true,aiEnabled=false}={}){
  const counts={init:0,verify:0,dispatch:0},seen=[];
  const entry=createHostedHttpEntry({enabled:()=>enabled,configuration:()=>({projectId:"harimaga-ai-2026",origin:ORIGIN,expiresAtMs:NOW+60000}),clock:()=>NOW,aiEnabled:()=>aiEnabled,verifyAppCheck:async t=>{counts.verify++;return valid&&t===TOKEN;},initialize:async()=>{counts.init++;return async r=>{counts.dispatch++;seen.push({url:r.url,headers:Object.fromEntries(r.headers),body:await r.text()});return new Response(JSON.stringify({result:true}),{status:200});};}});
  return {handle:createHostedGatewayAdapter(entry),counts,seen};
}
test("citizen operation reaches existing gate with original body",async()=>{const f=fixture();const r=await f.handle(req());assert.equal(r.status,200);assert.deepEqual(await r.json(),{result:true});assert.equal(f.seen[0].url,ORIGIN+"/api/call/getAccessContext");assert.equal(f.seen[0].body,BODY);assert.deepEqual(f.counts,{init:1,verify:1,dispatch:1});});
test("staff operation also requires existing gate",async()=>{const f=fixture();assert.equal((await f.handle(req({operation:"/api/staff/getStaffAccessContext"}))).status,200);assert.equal(f.seen[0].url,ORIGIN+"/api/staff/getStaffAccessContext");assert.equal(f.counts.verify,1);});
test("adapter forwards attestation but strips untrusted identity and routing headers",async()=>{let seen;const h=createHostedGatewayAdapter(async r=>{seen=r;return new Response("ok");});await h(req({headers:{cookie:"synthetic=1","x-forwarded-host":"invalid.example","x-user-id":"fake","x-harimaga-role":"admin","content-length":String(BODY.length)}}));assert.deepEqual(Object.keys(Object.fromEntries(seen.headers)).sort(),["authorization","content-length","content-type","origin","x-firebase-appcheck"].sort());assert.equal(seen.headers.get("x-firebase-appcheck"),TOKEN);assert.equal(await seen.text(),BODY);});
for(const [label,options,status] of [
 ["foreign URL",{url:"https://example.com/api/gateway"},403],
 ["foreign Origin",{headers:{origin:"https://example.com"}},403],
 ["missing Origin",{headers:{origin:null}},403],
 ["direct internal path",{url:ORIGIN+"/api/call/getAccessContext"},404],
 ["query",{url:URL+"?x=1"},404],
 ["GET",{method:"GET"},405],
 ["unknown operation",{operation:"/api/call/notAllowed"},404],
 ["absolute operation",{operation:"https://example.com/api/call/getAccessContext"},404],
 ["combined operation",{operation:"/api/call/getAccessContext, /api/staff/getStaffAccessContext"},404],
 ["missing operation",{headers:{"x-harimaga-operation":null}},404],
 ["encoded operation",{operation:"/api/call/%67etAccessContext"},404],
 ["compressed request",{headers:{"content-encoding":"gzip"}},400],
 ["missing attestation",{headers:{"x-firebase-appcheck":null}},403],
 ["missing identity",{headers:{authorization:null}},401],
 ["bad JSON",{body:"not json"},400],
 ["wrong declared length",{headers:{"content-length":"1"}},400],
 ["oversized length",{headers:{"content-length":"524289"}},413]
]){
  test("reject "+label+" without dispatch",async()=>{const f=fixture();const res=await f.handle(req(options));assert.equal(res.status,status);assert.equal(res.headers.get("cache-control"),"no-store");assert.equal(f.counts.dispatch,0);});
}
test("failed app verification never dispatches",async()=>{const f=fixture({valid:false});assert.equal((await f.handle(req())).status,403);assert.equal(f.counts.verify,1);assert.equal(f.counts.dispatch,0);});
test("disabled gateway stays disabled",async()=>{const f=fixture({enabled:false});assert.equal((await f.handle(req())).status,503);assert.deepEqual(f.counts,{init:0,verify:0,dispatch:0});});
test("disabled LifePath cannot be enabled by operation header",async()=>{const f=fixture();assert.equal((await f.handle(req({operation:"/api/call/planLifePath"}))).status,404);assert.equal(f.counts.dispatch,0);});
test("enabled mock LifePath still passes attestation gate",async()=>{const f=fixture({aiEnabled:true});assert.equal((await f.handle(req({operation:"/api/call/planLifePath"}))).status,200);assert.equal(f.counts.verify,1);assert.equal(f.counts.dispatch,1);});
test("pre-aborted request rejected",async()=>{const f=fixture();const c=new AbortController();c.abort();assert.equal((await f.handle(req({signal:c.signal}))).status,400);assert.equal(f.counts.dispatch,0);});
test("adapter failures do not reveal internal diagnostics",async()=>{const h=createHostedGatewayAdapter(async()=>{throw Error("private provider diagnostic");});const r=await h(req());assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/private provider/);});
test("production server stays disabled without activation",async()=>{const old=process.env.HARIMAGA_HOSTED_PUBLIC_ACCESS;try{delete process.env.HARIMAGA_HOSTED_PUBLIC_ACCESS;const {fetch}=require("../hosted/hostedServerEntry.cjs");assert.equal((await fetch(req())).status,503);}finally{if(old!==undefined)process.env.HARIMAGA_HOSTED_PUBLIC_ACCESS=old;}});
