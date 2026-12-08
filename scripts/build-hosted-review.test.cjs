"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const {createHash}=require("node:crypto");
const {FILES}=require("./original-frontend-server.cjs");
const {buildReview,ORIGIN,VERIFY_FILE,VERIFY_BYTES,CSP}=require("./build-hosted-review.cjs");
const sha=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const read=(p)=>JSON.parse(fs.readFileSync(p,"utf8"));
function list(root,prefix=""){return fs.readdirSync(root,{withFileTypes:true}).flatMap(x=>x.isDirectory()?list(path.join(root,x.name),prefix+x.name+"/"):[prefix+x.name]).sort();}
test("isolated hosted layout has exact static inventory and disabled gateway",{timeout:180000},async()=>{
  const b=buildReview();
  try{
    assert.deepEqual(list(b.staticRoot),[...Object.keys(FILES),VERIFY_FILE].sort());
    for(const [p,h] of Object.entries(FILES))assert.equal(sha(fs.readFileSync(path.join(b.staticRoot,p))),h,p);
    assert.equal(fs.readFileSync(path.join(b.staticRoot,VERIFY_FILE),"utf8"),VERIFY_BYTES);
    assert.equal(fs.existsSync(path.join(b.staticRoot,"harimaga-public-config.json")),false);
    assert.deepEqual(list(path.join(b.output,"functions")).filter(p=>p.endsWith(".vc-config.json")),["api/gateway.func/.vc-config.json"]);
    const config=read(path.join(b.output,"config.json"));
    assert.equal(config.version,3);assert.equal(config.routes[0].headers["Content-Security-Policy"],b.policy);
    assert.equal(config.routes[0].headers["X-Robots-Tag"],"noindex, nofollow");
    assert.equal(Object.keys(FILES).length,174);
    const hashes=new Set();
    for(const name of Object.keys(FILES).filter(n=>n.endsWith(".html"))){
      for(const match of fs.readFileSync(path.join(b.staticRoot,name),"utf8").matchAll(/<script\s+type=["']importmap["']\s*>([\s\S]*?)<\/script>/g))hashes.add("'sha256-"+createHash("sha256").update(match[1]).digest("base64")+"'");
    }
    assert.equal(b.policy,hashes.size?CSP.replace("script-src 'self'","script-src 'self' "+[...hashes].sort().join(" ")):CSP);
    assert.ok(!b.policy.split(";").find(x=>x.trim().startsWith("script-src")).includes("'unsafe-inline'"));
    const services=read(path.join(b.staticRoot,"data","services.json"));
    assert.equal(services.services.length,35);
    for(const service of services.services){assert.ok(service.guidance?.officialUrl&&service.translations?.si&&service.translations?.ta);assert.ok(Object.hasOwn(FILES,service.image));assert.ok(fs.existsSync(path.join(b.staticRoot,service.image)));}
    assert.ok(fs.existsSync(path.join(b.staticRoot,"pages","dashboard","index.html")));
    assert.ok(!fs.existsSync(path.join(b.staticRoot,"pages","portal","citizen.html")));
    assert.equal(config.routes[0].headers["Cache-Control"],"no-store");
    assert.ok(CSP.includes("frame-ancestors 'none'")&&!CSP.includes("'unsafe-eval'")&&!CSP.includes("127.0.0.1"));
    assert.ok(config.routes.some(r=>r.src==="^/api(?:/.*)?$"&&r.status===404));
    const fn=read(path.join(b.fn,".vc-config.json"));
    assert.equal(fn.handler,"api/gateway.mjs");assert.equal(fn.runtime,"nodejs24.x");assert.deepEqual(fn.environment,{});
    assert.ok(fs.existsSync(path.join(b.backend,"node_modules","firebase-admin","package.json")));
    assert.ok(!fs.existsSync(path.join(b.backend,"node_modules","eslint","package.json")));
    assert.ok(fs.existsSync(path.join(b.backend,"lib","security","hostedCompetition.js")));
    for(const name of ["hostedAppCheck.cjs","hostedGatewayAdapter.cjs","hostedHttpEntry.cjs","hostedServerEntry.cjs"])assert.ok(fs.existsSync(path.join(b.backend,"hosted",name)));
    assert.ok(!fs.existsSync(path.join(b.backend,"src")));assert.ok(!fs.existsSync(path.join(b.backend,"tests")));
    const before=process.env.HARIMAGA_HOSTED_PUBLIC_ACCESS;
    try{
      delete process.env.HARIMAGA_HOSTED_PUBLIC_ACCESS;
      const {default:entry}=await import(pathToFileURL(path.join(b.fn,fn.handler)).href);
      assert.equal(typeof entry,"object");assert.ok(entry!==null);assert.deepEqual(Object.keys(entry),["fetch"]);assert.equal(typeof entry.fetch,"function");
      const handler=request=>entry.fetch(request);
      const req=(url)=>new Request(url,{method:"POST",headers:{origin:ORIGIN,"x-harimaga-operation":"/api/call/getAccessContext","x-firebase-appcheck":"aaa.bbb.ccc",authorization:"Bearer aaa.bbb.ccc","content-type":"application/json"},body:'{"data":{}}'});
      assert.equal((await handler(req(ORIGIN+"/api/gateway"))).status,503);
      assert.equal((await handler(req(ORIGIN+"/api/call/getAccessContext"))).status,404);
      assert.equal((await handler(req("https://example.test/api/gateway"))).status,403);
    }finally{if(before!==undefined)process.env.HARIMAGA_HOSTED_PUBLIC_ACCESS=before;}
    console.log(JSON.stringify({status:"PASS",staticFiles:Object.keys(FILES).length,verificationFiles:1,functions:1,publicConfig:false,scope:"isolated layout only; no Vercel deployment or live provider"}));
  }finally{fs.rmSync(b.root,{recursive:true,force:true});}
});

test("hosted candidate permits pinned SDK exchange origin without broadening other connection sources",()=>{const connect=CSP.split(";").map(s=>s.trim()).find(s=>s.startsWith("connect-src "));assert.deepEqual(connect.split(/\s+/).slice(1),["'self'","https://identitytoolkit.googleapis.com","https://securetoken.googleapis.com","https://firebaseappcheck.googleapis.com","https://content-firebaseappcheck.googleapis.com","https://www.google.com/recaptcha/"]);assert.ok(CSP.includes("default-src 'none'"));assert.ok(!CSP.includes("'unsafe-eval'"));});
