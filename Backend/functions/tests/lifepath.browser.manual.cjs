"use strict";
// Manual browser acceptance, local emulator + synthetic accounts only.
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const {randomUUID} = require("node:crypto");
const PROJECT = "demo-harimaga-ai";
const ORIGIN = "http://127.0.0.1:8767";
const prefix = "/" + randomUUID() + "/";
assert.equal(process.env.HARIMAGA_TEST_PROJECT, PROJECT);
assert.equal(process.env.HARIMAGA_LIFEPATH_API_LIVE, "false");
assert.equal(process.env.HARIMAGA_LIVE_LIFEPATH, "false");
assert.ok(!process.env.GEMINI_API_KEY);
for (const [key, port] of [["FIREBASE_AUTH_EMULATOR_HOST",9099], ["FIRESTORE_EMULATOR_HOST",8080], ["FIREBASE_STORAGE_EMULATOR_HOST",9199]]) {
  assert.ok(["127.0.0.1:"+port,"localhost:"+port].includes(process.env[key]));
}
for (const key of ["GCLOUD_PROJECT","GOOGLE_CLOUD_PROJECT","GCP_PROJECT"]) {
  if (process.env[key] !== undefined) assert.equal(process.env[key], PROJECT);
}
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HARIMAGA LifePath browser acceptance</title><h1>HARIMAGA AI — LifePath</h1><p>Local synthetic prototype. No live inference or government transactions.</p><label>Language <select id="language"><option value="en">English</option><option value="si">සිංහල</option><option value="ta">தமிழ்</option></select></label><button id="start" disabled>Run browser acceptance</button><p id="status" role="status">Initializing...</p><section id="journey" aria-live="polite"></section><script type="module" src="browser.mjs"></script></html>`;
const browser = `import {client} from "./page-bootstrap.mjs";
import {renderLifePath} from "./lifepath-view.mjs";
const status = document.querySelector("#status");
const start = document.querySelector("#start");
const root = document.querySelector("#journey");
const lang = document.querySelector("#language");
const fixtures = {en_nic_loss:"passport_after_nic_loss",en_birth_missing:"passport_after_birth_record_missing",en_ambiguous:"unknown",si_nic_loss:"passport_after_nic_loss",ta_passport_renew:"passport_renew",en_injection:"unknown"};
let result = null;
const check = ok => {if (!ok) throw new Error("Assertion failed");};
async function post(route) {
    const r = await fetch(route,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",cache:"no-store"});
    check(r.ok); return r.json();
}
async function denied(code, data = {fixtureId:"en_nic_loss"}) {
    let actual; try { await client.call("planLifePath",data); } catch (e) {actual=e.code;}
    check(actual===code);
}
function display(language) {
    renderLifePath(root,result,language);
    check(root.lang===language);
    check(root.textContent.includes(result.plan.localizedDisclaimer[language]));
    check(root.querySelectorAll("li").length===result.plan.steps.length);
    check(root.querySelectorAll("a:not([data-life-path-guide])").length===result.plan.steps.filter(s=>s.officialSource!==null).length);
    for (const link of root.querySelectorAll("a[data-life-path-guide]")) {
        const url = new URL(link.href);
        check(url.origin===location.origin && url.pathname==="/pages/services/online/detail.html" && ["passport","national-id","birth-certificate"].includes(url.searchParams.get("id")));
    }
    for (const [i,item] of [...root.querySelectorAll("li")].entries()) {
        const s=result.plan.steps[i];
        check(item.textContent.includes(s.localizedTitle[language]));
        if (s.officialSource) { const a=item.querySelector("a"); check(a.href===s.officialSource.url && a.rel==="noopener noreferrer"); }
    }
    check(Boolean(root.querySelector("[data-clarification]"))===(result.plan.journeyId==="unknown"));
    check(root.querySelectorAll("button,form,input,script,iframe").length===0);
}
lang.addEventListener("change",()=>{if(result)display(lang.value);});
async function run() {
    start.disabled=true;
    try {
        check(await client.restoreSession()===null);
        await denied("client/unauthenticated");
        const user=await post("citizen");
        check((await client.signIn(user.email,user.password)).role==="citizen");
        await denied("functions/invalid-argument",{fixtureId:"en_nic_loss",live:true});
        for (const [id,expected] of Object.entries(fixtures)) {
            result=await client.call("planLifePath",{fixtureId:id});
            check(result.fixtureId===id && result.classificationMode==="simulated" && result.classificationStatus==="classified" && result.plan.journeyId===expected);
            for (const language of ["en","si","ta"]) {lang.value=language;display(language);}
            status.textContent="PASS: "+id+" in all three display languages";
        }
        // Reject an unsafe reference without leaving partial content in the DOM.
        result=await client.call("planLifePath",{fixtureId:"en_nic_loss"});
        const malicious=structuredClone(result);
        malicious.plan.steps[0].officialSource.url="javascript:alert(1)";
        let rejected=false;
        try {renderLifePath(root,malicious,"en");} catch {rejected=true;}
        check(rejected && root.childNodes.length===0);
        // Text must remain text even when supplied with markup-like content.
        const textOnly=structuredClone(result);
        textOnly.plan.steps[0].localizedTitle.en="<img src=x onerror=alert(1)>";
        renderLifePath(root,textOnly,"en");
        check(root.querySelector("img")===null && root.textContent.includes("<img src=x onerror=alert(1)>"));
        result=null; root.replaceChildren();
        await client.signOut();
        check(client.getSession()===null && root.childNodes.length===0);
        await denied("client/unauthenticated");
        await post("complete");
        status.textContent="PASS: COMPLETE LIFEPATH BROWSER ACCEPTANCE";
    } catch {result=null;root.replaceChildren();status.textContent="FAIL: Browser acceptance";try{await client.signOut();}catch{}try{await post("failure");}catch{}}
}
start.addEventListener("click",()=>void run(),{once:true});
start.disabled=false;status.textContent="Ready. Click Run browser acceptance.";`;
async function main() {
  const {initializeApp,deleteApp}=require("firebase-admin/app");
  const {getAuth}=require("firebase-admin/auth");
  const {getFirestore}=require("firebase-admin/firestore");
  const app=initializeApp({projectId:PROJECT});
  const auth=getAuth(app), db=getFirestore(app);
  const uid="lifepath-browser-"+randomUUID();
  const user={uid,email:uid+"@example.com",password:randomUUID()};
  let server,timer,created=false,issued=false;
  try {
    await auth.createUser({...user,emailVerified:true});created=true;
    assert.equal((await db.collection("lifePathLiveBudget").doc("demo").get()).exists,false);
    const dir=path.resolve(__dirname,"../../../Frontend/js/integration");
    const assets=new Map([["browser.mjs",browser],... ["page-bootstrap.mjs","harimaga-client.mjs","lifepath-view.mjs"].map(n=>[n,fs.readFileSync(path.join(dir,n))])]);
    let finish;
    const complete=new Promise(resolve=>{finish=resolve;});
    server=http.createServer((req,res)=>{
      res.setHeader("Cache-Control","no-store");res.setHeader("Referrer-Policy","no-referrer");res.setHeader("X-Content-Type-Options","nosniff");
      res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'self' https://www.gstatic.com; connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:5001 http://localhost:9099 http://localhost:5001; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
      const send=(status,type,data)=>{res.writeHead(status,{"Content-Type":type});res.end(data);};
      if(req.headers.host!=="127.0.0.1:8767" || !req.url.startsWith(prefix)) return send(404,"text/plain","Not found");
      const route=req.url.slice(prefix.length);
      if(req.method==="GET" && route==="") return send(200,"text/html; charset=utf-8",html);
      if(req.method==="GET" && assets.has(route)) return send(200,"text/javascript; charset=utf-8",assets.get(route));
      if(req.method!=="POST" || req.headers.origin!==ORIGIN || req.headers["content-type"]!=="application/json") return send(403,"text/plain","Denied");
      if(route==="citizen" && !issued){issued=true;return send(200,"application/json",JSON.stringify({email:user.email,password:user.password}));}
      if(issued && ["complete","failure"].includes(route)){send(200,"application/json","{}");finish(route==="complete");return;}
      send(403,"text/plain","Denied");
    });
    await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(8767,"127.0.0.1",resolve);});
    console.log("OPEN BROWSER: "+ORIGIN+prefix);
    console.log("Click Run browser acceptance. Use the same tab; do not reload during the test.");
    timer=setTimeout(()=>finish(false),300000);
    assert.equal(await complete,true);
    assert.equal((await db.collection("lifePathLiveBudget").doc("demo").get()).exists,false);
    assert.equal((await db.collection("applications").where("ownerUid","==",uid).get()).size,0);
    assert.equal((await db.collection("appointmentBookings").doc(uid).get()).exists,false);
    console.log("PASS: Browser assertions completed; no live budget, applications or appointments created.");
  } finally {
    clearTimeout(timer);
    if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
    try {if(created){await db.collection("lifePathApiRateLimits").doc(uid).delete();await auth.deleteUser(uid);}} finally{await deleteApp(app);}
  }
  console.log("PASS: LIFEPATH BROWSER ACCEPTANCE COMPLETE");
}
main().catch(()=>{console.error("FAIL: Browser acceptance not verified.");process.exitCode=1;});
