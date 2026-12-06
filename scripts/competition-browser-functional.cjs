"use strict";
// Separate emulator-only real-page browser acceptance. No production credentials or provider calls.
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawn}=require("node:child_process"),{once}=require("node:events"),{randomUUID}=require("node:crypto"),{createRequire}=require("node:module");
const {setTimeout:sleep}=require("node:timers/promises");
const {createCompetitionDemoServer}=require("./competition-demo-server.cjs");
const {allowedRequest,createPipe}=require("./competition-browser-review.cjs");
const PROJECT="demo-harimaga-ai";
const endpoints=new Set(["getAccessContext","listServices","getServiceCategories","getServiceRequirements","evaluateServiceRequirements","uploadDocument","verifyDocumentConsistency","assessApplicationReadiness","submitApplication","listMyApplications","getMyApplicationStatus","getMyApplicationNotifications","listDepartmentApplications","claimApplicationReview","getApplicationReviewEvidence","completeApplicationReview","listAppointmentSlots","reserveAppointment","getMyAppointment","getMyAppointmentQueue","cancelAppointment","getDepartmentAppointmentQueue","planNaturalLifePath"]);
function allowed(url,method,origin){
 if(allowedRequest(url,method,origin))return true;
 try{
  const u=new URL(url);if(u.username||u.password||u.hash)return false;
  if(u.origin==="https://www.gstatic.com"&&method==="GET"&&!u.search&&/^\/firebasejs\/13\.4\.0\/[a-zA-Z0-9_.-]+\.js$/.test(u.pathname))return true;
  if(u.origin==="http://127.0.0.1:9099"&&["POST","OPTIONS"].includes(method)){
   return /^\/(?:identitytoolkit\.googleapis\.com\/v1\/accounts:(?:signInWithPassword|lookup)|securetoken\.googleapis\.com\/v1\/token)$/.test(u.pathname)&&u.searchParams.get("key")==="demo-key"&&[...u.searchParams.keys()].every(x=>x==="key");
  }
  const prefix="/"+PROJECT+"/asia-south1/";
  return u.origin==="http://127.0.0.1:5001"&&["POST","OPTIONS"].includes(method)&&!u.search&&u.pathname.startsWith(prefix)&&endpoints.has(u.pathname.slice(prefix.length));
 }catch{return false;}
}
function guard(){
 assert.equal(process.env.HARIMAGA_TEST_PROJECT,PROJECT);
 for(const [key,port] of [["FIREBASE_AUTH_EMULATOR_HOST",9099],["FIRESTORE_EMULATOR_HOST",8080],["FIREBASE_STORAGE_EMULATOR_HOST",9199]])assert.ok(["127.0.0.1:"+port,"localhost:"+port].includes(process.env[key]),key);
 for(const key of ["GCLOUD_PROJECT","GOOGLE_CLOUD_PROJECT","GCP_PROJECT"])if(process.env[key]!==undefined)assert.equal(process.env[key],PROJECT);
 for(const key of ["GOOGLE_APPLICATION_CREDENTIALS","GEMINI_API_KEY","GOOGLE_API_KEY"])assert.ok(!process.env[key],"unexpected cloud credential environment");
 for(const key of ["HARIMAGA_LIVE_LIFEPATH","HARIMAGA_LIFEPATH_API_LIVE","HARIMAGA_NATURAL_LIFEPATH_LIVE"])assert.ok(!process.env[key]||process.env[key]==="false","live classifier must remain disabled");
 const configured=process.env.HARIMAGA_PRIVATE_STORAGE_DIR;
 assert.ok(configured&&path.isAbsolute(configured),"private storage path required");
 const info=fs.lstatSync(configured),canonical=fs.realpathSync.native(configured);
 assert.ok(info.isDirectory()&&!info.isSymbolicLink(),"private storage directory required");
 assert.equal(path.relative(fs.realpathSync.native(os.tmpdir()),path.dirname(canonical)),"","private storage parent");
 assert.match(path.basename(canonical),/^harimaga-private-[0-9a-f]{32}$/,"private storage directory name");
 if(process.platform!=="win32"){assert.equal(info.mode&0o777,0o700,"private storage permissions");assert.equal(info.uid,process.getuid(),"private storage ownership");}
}
async function main(){
 guard();const browser=process.argv[2];assert.ok(process.argv.length===3&&path.isAbsolute(browser)&&fs.statSync(browser).isFile());
 const req=createRequire(path.resolve(__dirname,"../Backend/functions/package.json"));
 const {initializeApp,deleteApp}=req("firebase-admin/app");
 const {getAuth}=req("firebase-admin/auth"),{getFirestore}=req("firebase-admin/firestore");
 const admin=initializeApp({projectId:PROJECT});const auth=getAuth(admin),db=getFirestore(admin);
 const profile=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),"harimaga-functional-"));
 let server,child,pipe,exit,stage="FIXTURES",checks=0,blocked=0,interceptFailed=false;
 const users=[];
 let naturalPosts=0,naturalRejected=0;
 const naturalEndpoint="http://127.0.0.1:5001/"+PROJECT+"/asia-south1/planNaturalLifePath";
 const check=(value,label)=>{assert.ok(value,label);checks++;};
 async function makeUser(role){
  const uid="competition-browser-"+randomUUID(),user={uid,email:uid+"@example.com",password:randomUUID()};
  await auth.createUser({...user,emailVerified:true});users.push(uid);
  if(role==="officer"){
   await auth.setCustomUserClaims(uid,{role:"officer",authorizationVersion:1});
   await db.collection("officers").doc(uid).set({role:"officer",active:true,departmentId:"department_immigration_emigration",authorizationVersion:1});
  }
  return user;
 }
 try{
  const citizen=await makeUser("citizen"),other=await makeUser("citizen"),officer=await makeUser("officer");
  server=createCompetitionDemoServer();server.listen(0,"127.0.0.1");await once(server,"listening");
  const origin="http://127.0.0.1:"+server.address().port;
  stage="BROWSER_START";
  const env={...process.env};for(const k of Object.keys(env))if(/^(?:HARIMAGA_|FIREBASE_|GOOGLE_|GCLOUD_|GEMINI_|VERCEL_|NODE_OPTIONS$|NODE_TLS_REJECT_UNAUTHORIZED$|SSLKEYLOGFILE$|CHROME_LOG_FILE$)/i.test(k))delete env[k];
  child=spawn(browser,["--headless=new","--remote-debugging-pipe","--user-data-dir="+profile,"--no-first-run","--no-default-browser-check","--disable-extensions","--disable-background-networking","--disable-dev-shm-usage","about:blank"],{stdio:["ignore","ignore","ignore","pipe","pipe"],env,windowsHide:true});
  exit=new Promise(resolve=>{child.once("exit",resolve);child.once("error",resolve);});pipe=createPipe(child.stdio[3],child.stdio[4]);
  await pipe.send("Browser.getVersion");const {targetId}=await pipe.send("Target.createTarget",{url:"about:blank"});
  const {sessionId}=await pipe.send("Target.attachToTarget",{targetId,flatten:true});
  const send=(method,params={})=>pipe.send(method,params,sessionId);
  pipe.onEvent(m=>{
   if(m.sessionId!==sessionId)return;
   if(m.method==="Network.responseReceived"){
    if(m.params.response.url===naturalEndpoint&&m.params.response.status===400)naturalRejected++;
    return;
   }
   if(m.method!=="Fetch.requestPaused")return;
   const e=m.params,ok=allowed(e.request.url,e.request.method,origin);
   if(!ok)blocked++;
   if(ok&&e.request.method==="POST"&&e.request.url===naturalEndpoint)naturalPosts++;
   void send(ok?"Fetch.continueRequest":"Fetch.failRequest",ok?{requestId:e.requestId}:{requestId:e.requestId,errorReason:"BlockedByClient"}).catch(()=>{interceptFailed=true;});
  });
  await send("Page.enable");await send("Runtime.enable");await send("Network.enable",{maxPostDataSize:0});
  await send("Fetch.enable",{patterns:[{urlPattern:"*",requestStage:"Request"}]});
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  async function evaluate(expression){
   const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true,userGesture:true});
   if(r.exceptionDetails)throw Error("BROWSER_EVALUATION_FAILED");return r.result?.value;
  }
  const id=x=>"document.getElementById("+JSON.stringify(x)+")";
  async function wait(expression,label){
   for(let i=0;i<600;i++){
    let value=false;try{value=await evaluate(expression);}catch(e){if(e.message!=="BROWSER_COMMAND_FAILED")throw e;}
    if(value){checks++;return;}await sleep(100);
   }
   throw Object.assign(Error(label),{code:"FIXED_ASSERTION"});
  }
  async function go(route){
   const url=origin+route;const nav=await send("Page.navigate",{url});check(!nav.errorText,"navigation");
   await wait("location.href==="+JSON.stringify(url)+"&&document.readyState==='complete'","document ready");
  }
  const enabled=x=>id(x)+"?.disabled===false";
  async function click(x){await wait(enabled(x),"control enabled: "+x);check(await evaluate("(()=>{const n="+id(x)+";if(!n||n.disabled||!n.getClientRects().length)return false;n.click();return true})()"),"control clicked: "+x);}
  async function select(x,value){
   await wait(enabled(x)+"&&[..."+id(x)+".options].some(o=>o.value==="+JSON.stringify(value)+")","select option: "+x);
   check(await evaluate("(()=>{const n="+id(x)+";n.value="+JSON.stringify(value)+";n.dispatchEvent(new Event('change',{bubbles:true}));return true})()"),"selection: "+x);
  }
  async function contains(x,value){await wait(id(x)+"?.textContent.includes("+JSON.stringify(value)+")","status: "+x);}
  async function portal(role){
   await contains("portalStatus","Verified local "+role+" session.");
   await wait(id("portalContent")+"?.hidden===false&&getComputedStyle("+id("portalContent")+").display!=='none'","authorized portal visible");
  }
  async function login(user,role){
   await go("/pages/authentication/signin.html");await wait(enabled("loginSubmit"),"sign-in ready");
   check(await evaluate("(()=>{"+id("loginIdentity")+".value="+JSON.stringify(user.email)+";"+id("loginPassword")+".value="+JSON.stringify(user.password)+";"+id("loginForm")+".requestSubmit();return true})()"),"submit actual sign-in form");
   await contains("loginFeedback","Verified local "+role+" session.");
   await wait(id("loginContinue")+"?.hidden===false","continue link visible");
   check(await evaluate("(()=>{const n="+id("loginContinue")+";if(!n||n.hidden)return false;n.click();return true})()"),"continue link clicked");
   await wait("location.pathname==="+JSON.stringify("/pages/portal/"+role+".html")+"&&document.readyState==='complete'","role-specific navigation");
   await portal(role);
  }
  async function logout(){
   await click("portalSignOut");await wait("location.pathname==='/pages/authentication/signin.html'&&"+enabled("loginSubmit"),"logout and return to sign-in");
  }
  stage="CITIZEN_SIGN_IN";await login(citizen,"citizen");console.log("FUNCTIONAL_PASS: "+stage);
  stage="CITIZEN_REGISTRY";
  await go("/pages/services/index.html");await click("registryLoad");await contains("registryStatus","services returned by the prototype registry");
  check(await evaluate(id("svcCatalogGrid")+".children.length>0"),"registry populated");
  await go("/pages/portal/citizen.html");await portal("citizen");await click("catalogLoad");await select("catalogService","passport_service");await select("catalogCategory","new_passport");
  await wait(enabled("walletDocument"),"passport requirements returned");
  await click("checklistEvaluate");await contains("checklistResult","Incomplete:");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="DOCUMENT_READINESS";
  for(const [i,type] of ["national_identity_card","birth_certificate"].entries()){
   await select("walletDocument",type);await click("walletUpload");
   await wait(id("walletStatus")+".textContent.includes('Synthetic document stored.')||"+id("walletStatus")+".textContent.includes('Upload not confirmed.')","synthetic document response");
   check(await evaluate(id("walletRecords")+".children.length==="+(i+1)+"&&"+id("walletStatus")+".textContent.includes('Synthetic document stored.')"),"synthetic document confirmed: "+type);
  }
  await click("readinessCheck");await contains("readinessResult","Requires review.");
  check(await evaluate(id("submissionSend")+".disabled===true"),"submission needs acknowledgement");
  await click("submissionAck");await click("submissionSend");await contains("submissionStatus","Server submission receipt confirmed.");
  const snapshot=await db.collection("applications").where("ownerUid","==",citizen.uid).get();
  check(snapshot.size===1&&snapshot.docs[0].data().prototype===true,"authoritative synthetic application");
  const applicationId=snapshot.docs[0].id;
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="CITIZEN_TRACKING";await go("/pages/applications/index.html");await portal("citizen");await click("trackingLoad");await select("trackingSelect",applicationId);await click("trackingDetail");await contains("trackingResult","Submitted for internal review.");await logout();
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="FOREIGN_ACCOUNT";await login(other,"citizen");await go("/pages/applications/index.html");await portal("citizen");await click("trackingLoad");await contains("trackingStatus","No applications on this page.");check(await evaluate(id("trackingSelect")+".disabled===true"),"foreign account has no application access");
  await send("Page.navigate",{url:origin+"/pages/portal/officer.html"});await wait("location.pathname==='/pages/authentication/signin.html'&&"+id("loginFeedback")+"?.textContent.includes('Verified local citizen session.')","citizen denied officer route");
  await click("loginSignOut");await wait(enabled("loginSubmit"),"citizen sign-out");console.log("FUNCTIONAL_PASS: "+stage);
  stage="OFFICER_REVIEW";await login(officer,"officer");await click("reviewLoad");await select("reviewSelect",applicationId);await click("reviewClaim");await contains("reviewStatus","Review claimed.");
  const documents=await evaluate("[..."+id("reviewDocument")+".options].map(o=>o.value).filter(Boolean)");
  check(Array.isArray(documents)&&documents.length===2&&documents.every(x=>typeof x==="string"&&/^[a-f0-9-]{36}$/i.test(x)),"two bound documents");
  for(const [i,documentId] of documents.entries()){await select("reviewDocument",documentId);await click("reviewRead");await contains("reviewStatus","Bound evidence displayed: "+(i+1)+"/2.");}
  await select("reviewOutcome","review_completed");check(await evaluate(id("reviewComplete")+".disabled===true"),"review needs explicit acknowledgement");await click("reviewAck");await click("reviewComplete");await contains("reviewResult","Internal review completed.");
  const review=await db.collection("applicationReviews").doc(applicationId).get();
  check(review.data()?.assignedOfficerUid===officer.uid&&review.data()?.status==="review_completed"&&review.data()?.revision===2,"authoritative officer outcome");await logout();console.log("FUNCTIONAL_PASS: "+stage);
  stage="FINAL_TRACKING";await login(citizen,"citizen");await go("/pages/applications/index.html");await portal("citizen");await click("trackingLoad");await select("trackingSelect",applicationId);await click("trackingDetail");await contains("trackingResult","Internal review completed.");
  for(const lang of ["en","si","ta"]){await select("trackingLanguage",lang);await click("trackingNotify");await contains("trackingStatus","Server notifications returned.");check(await evaluate(id("trackingNotices")+".textContent.trim().length>0"),"nonempty localized notifications");}
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="APPOINTMENT_RESERVE";
  await go("/pages/appointments/index.html");await portal("citizen");await click("smartLoad");await contains("smartStatus","Choose an eligible submitted application and a demo slot.");
  await select("smartApplications",applicationId);
  const expiry=Math.min(...snapshot.docs[0].data().evidence.map(x=>x.expiresAtMs));
  check(Number.isSafeInteger(expiry)&&expiry>Date.now(),"valid evidence expiry");
  const slotId=await evaluate("[..."+id("smartSlots")+".options].map(o=>o.value).find(v=>/^demo-passport-[0-9]{13}$/.test(v)&&Number(v.slice(14))>Date.now()+3600000&&Number(v.slice(14))+1800000<"+expiry+")");
  check(typeof slotId==="string"&&/^demo-passport-[0-9]{13}$/.test(slotId),"eligible future synthetic slot");
  await select("smartSlots",slotId);
  check(await evaluate(id("smartReserve")+".disabled===true"),"reservation needs acknowledgement");
  await click("smartAck");await click("smartReserve");await contains("smartStatus","Server confirmed appointment status.");await contains("smartBooking","Demo appointment reserved.");
  const bookingRef=db.collection("appointmentBookings").doc(citizen.uid);
  const booking=(await bookingRef.get()).data();
  check(booking?.ownerUid===citizen.uid&&booking.applicationId===applicationId&&booking.slotId===slotId&&booking.status==="reserved"&&booking.prototype===true,"authoritative appointment reservation");
  const slotRef=db.collection("appointmentSlots").doc(slotId);
  const capacity=(await slotRef.get()).data();
  check(capacity?.tickets.length===1&&capacity.tickets[0].reservationId===booking.reservationId&&capacity.tickets[0].ticketNumber===booking.ticketNumber,"authoritative reserved capacity");
  await click("smartQueue");await contains("smartStatus","Personal demo queue returned.");await contains("smartQueueResult","Ticket "+booking.ticketNumber+" — scheduled.");
  await logout();console.log("FUNCTIONAL_PASS: "+stage);
  stage="APPOINTMENT_COUNTER";
  await login(officer,"officer");await click("counterSchedule");await select("counterSlot",slotId);await click("counterRead");await contains("counterStatus","Authoritative demo queue returned.");await contains("counterResult","Demo queue scheduled.");await contains("counterResult","Reserved tickets: 1.");
  check(await evaluate(id("counterAdvance")+".disabled===true&&"+id("counterAck")+".disabled===true"),"future queue cannot be advanced");
  await logout();console.log("FUNCTIONAL_PASS: "+stage);
  stage="APPOINTMENT_CANCEL";
  await login(citizen,"citizen");await go("/pages/appointments/index.html");await portal("citizen");await click("smartRead");await contains("smartStatus","Server appointment status returned.");await contains("smartBooking","Demo appointment reserved.");
  check(await evaluate(id("smartCancel")+".disabled===true"),"cancellation needs acknowledgement");
  await click("smartCancelAck");await click("smartCancel");await contains("smartStatus","Demo appointment cancelled.");
  const cancelled=(await bookingRef.get()).data(),released=(await slotRef.get()).data();
  check(cancelled?.reservationId===booking.reservationId&&cancelled.status==="cancelled"&&Number.isSafeInteger(cancelled.cancelledAtMs),"authoritative cancellation");
  check(Array.isArray(released?.tickets)&&released.tickets.length===0,"capacity released");
  check(await evaluate(id("smartQueue")+".disabled===true"),"cancelled reservation queue inaccessible");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="LIFEPATH_DISABLED";
  await go("/pages/ai-assistance/index.html");await portal("citizen");await wait(enabled("lifePathText"),"LifePath input enabled");
  const setScenario=value=>evaluate("(()=>{const n="+id("lifePathText")+";n.value="+JSON.stringify(value)+";n.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
  check(await setScenario("A fictional student needs a passport."),"fictional input entered");
  check(await evaluate(id("lifePathSend")+".disabled===true"),"LifePath consent required");
  await click("lifePathAck");
  check(await setScenario("Invalid example 123"),"invalid synthetic input entered");
  await click("lifePathSend");await contains("lifePathStatus","Invalid scenario.");
  check(naturalPosts===0,"invalid scenario not transmitted");
  check(await setScenario("A fictional student needs a passport."),"valid fictional input entered");
  await click("lifePathSend");await contains("lifePathStatus","AI Assistance unavailable or response not verified. No automatic retry.");
  check(naturalPosts===1&&naturalRejected===1,"one actual disabled-classifier rejection");
  check(await evaluate(id("lifePathResult")+".textContent.trim()===''"),"no simulated answer substituted");
  check(!(await db.collection("lifePathLiveBudget").doc("demo").get()).exists,"no live model budget reserved");
  await logout();check(!interceptFailed,"request interception intact");console.log("FUNCTIONAL_PASS: "+stage);
 }catch(error){console.error("FUNCTIONAL_FAIL: "+stage+" "+(["ERR_ASSERTION","FIXED_ASSERTION"].includes(error?.code)?error.message:"operation failed"));throw Error("COMPETITION_FUNCTIONAL_GATE_FAILED");}
 finally{
  if(pipe){try{await Promise.race([pipe.send("Browser.close").catch(()=>{}),sleep(2000)]);}catch{}pipe.stop();}
  if(child?.pid&&child.exitCode===null&&child.signalCode===null){await Promise.race([exit,sleep(4000)]);if(child.exitCode===null&&child.signalCode===null){child.kill();await Promise.race([exit,sleep(4000)]);}}
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
  try{for(const uid of users){await db.collection("officers").doc(uid).delete();await auth.deleteUser(uid);}}finally{await deleteApp(admin);}
  if(child?.pid&&child.exitCode===null&&child.signalCode===null)throw Error("BROWSER_CLEANUP_FAILED");
  fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300});
 }
 console.log(JSON.stringify({status:"PASS",checks,blockedPageRequests:blocked,scope:"Real-page synthetic citizen, officer, tracking, appointment reserve/read/cancel, future counter read and disabled LifePath behavior via disposable Firebase emulators; no live provider or active counter advancement acceptance"}));
}
module.exports={allowed};
if(require.main===module)main().catch(()=>{process.exitCode=1;});
