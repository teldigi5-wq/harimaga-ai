"use strict";
// Separate emulator-only real-page browser acceptance. No production credentials or provider calls.
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawn}=require("node:child_process"),{once}=require("node:events"),{randomUUID}=require("node:crypto"),{createRequire}=require("node:module");
const {setTimeout:sleep}=require("node:timers/promises");
const {createCompetitionDemoServer}=require("./original-frontend-server.cjs");
const {allowedRequest,createPipe,createInterceptionTracker,createNetworkTracker}=require("./original-browser-support.cjs");
const PROJECT="demo-harimaga-ai";
const endpoints=new Set(["getDocument","getAccessContext","listServices","getServiceCategories","getServiceRequirements","evaluateServiceRequirements","uploadDocument","verifyDocumentConsistency","assessApplicationReadiness","submitApplication","listMyApplications","getMyApplicationStatus","getMyApplicationNotifications","listDepartmentApplications","claimApplicationReview","getApplicationReviewEvidence","completeApplicationReview","listAppointmentSlots","reserveAppointment","getMyAppointment","getMyAppointmentQueue","cancelAppointment","getDepartmentAppointmentQueue","planLifePath","planNaturalLifePath","manageRemoteDemoRequest","startDemoVoice"]);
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
 let server,child,pipe,exit,stage="FIXTURES",checks=0,blocked=0;
 const interceptions=createInterceptionTracker(),network=createNetworkTracker();
 async function drainNavigation(){await network.drain();await interceptions.drain();interceptions.assertIntact();}
 const users=[];
 let naturalPosts=0,naturalRejected=0,fixturePosts=0;
 const naturalEndpoint="http://127.0.0.1:5001/"+PROJECT+"/asia-south1/planNaturalLifePath";
 const check=(value,label)=>{assert.ok(value,label);checks++;};
 async function makeUser(role,departmentId="department_immigration_emigration"){
  const uid="competition-browser-"+randomUUID(),user={uid,email:uid+"@example.com",password:randomUUID()};
  await auth.createUser({...user,emailVerified:true});users.push(uid);
  if(role==="officer"){
   await auth.setCustomUserClaims(uid,{role:"officer",authorizationVersion:1});
   await db.collection("officers").doc(uid).set({role:"officer",active:true,departmentId,authorizationVersion:1});
  }
  return user;
 }
 try{
  const citizen=await makeUser("citizen"),other=await makeUser("citizen"),officer=await makeUser("officer");
  const remoteOfficers={department_immigration_emigration:officer};for(const d of ["department_police","department_inland_revenue","department_provincial_revenue","department_divisional_secretariat","department_local_government","department_motor_traffic","department_registration_persons","department_justice","department_health","department_registrar_general"])remoteOfficers[d]=await makeUser("officer",d);
  server=createCompetitionDemoServer();server.listen(0,"127.0.0.1");await once(server,"listening");
  const origin="http://127.0.0.1:"+server.address().port;
  stage="BROWSER_START";
  const env={...process.env};for(const k of Object.keys(env))if(/^(?:HARIMAGA_|FIREBASE_|GOOGLE_|GCLOUD_|GEMINI_|VERCEL_|NODE_OPTIONS$|NODE_TLS_REJECT_UNAUTHORIZED$|SSLKEYLOGFILE$|CHROME_LOG_FILE$)/i.test(k))delete env[k];
  child=spawn(browser,["--headless=new","--remote-debugging-pipe","--user-data-dir="+profile,"--no-first-run","--no-default-browser-check","--disable-extensions","--disable-background-networking","--disable-dev-shm-usage","about:blank"],{stdio:["ignore","ignore","ignore","pipe","pipe"],env,windowsHide:true});
  exit=new Promise(resolve=>{child.once("exit",resolve);child.once("error",resolve);});pipe=createPipe(child.stdio[3],child.stdio[4]);
  stage="BROWSER_HANDSHAKE";
  await pipe.send("Browser.getVersion");
  console.log("BROWSER_HANDSHAKE: PASS");
  stage="BROWSER_CREATE_TARGET";
  const {targetId}=await pipe.send("Target.createTarget",{url:"about:blank"});
  stage="BROWSER_ATTACH_TARGET";
  const {sessionId}=await pipe.send("Target.attachToTarget",{targetId,flatten:true});
  const send=(method,params={})=>pipe.send(method,params,sessionId);
  pipe.onEvent(m=>{
   if(m.sessionId!==sessionId)return;
   if(m.method==="Network.requestWillBeSent"){const e=m.params;network.start(e.requestId,allowed(e.request.url,e.request.method,origin));return;}
   if(m.method==="Network.loadingFinished"||m.method==="Network.loadingFailed"){network.finish(m.params.requestId);return;}
   if(m.method==="Network.responseReceived"){
    if(m.params.response.url===naturalEndpoint&&m.params.response.status===400)naturalRejected++;
    return;
   }
   if(m.method!=="Fetch.requestPaused")return;
   const e=m.params,ok=allowed(e.request.url,e.request.method,origin);
   if(!ok)blocked++;
   if(ok&&e.request.method==="POST"&&e.request.url===naturalEndpoint)naturalPosts++;
   if(ok&&e.request.method==="POST"&&e.request.url==="http://127.0.0.1:5001/"+PROJECT+"/asia-south1/planLifePath")fixturePosts++;
   interceptions.track(send(ok?"Fetch.continueRequest":"Fetch.failRequest",ok?{requestId:e.requestId}:{requestId:e.requestId,errorReason:"BlockedByClient"}),ok,stage);
  });
  stage="BROWSER_ENABLE_DOMAINS";
  await send("Page.enable");await send("Runtime.enable");await send("Network.enable",{maxPostDataSize:0});
  stage="BROWSER_ENABLE_INTERCEPTION";
  await send("Fetch.enable",{patterns:[{urlPattern:"*",requestStage:"Request"}]});
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  async function evaluate(expression){
   const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true,userGesture:true});
   if(r.exceptionDetails)throw Error("BROWSER_EVALUATION_FAILED");return r.result?.value;
  }
  const aliases={loginIdentity:"authEmailOrNic",loginPassword:"authPassword",loginForm:"hmSignInForm",loginFeedback:"signInStatusBox"};const id=x=>"document.getElementById("+JSON.stringify(aliases[x]||x)+")";
  async function wait(expression,label){
   for(let i=0;i<600;i++){
    let value=false;try{value=await evaluate(expression);}catch(e){if(e.message!=="BROWSER_COMMAND_FAILED")throw e;}
    if(value){checks++;return;}await sleep(100);
   }
   throw Object.assign(Error(label),{code:"FIXED_ASSERTION"});
  }
  async function go(route){
   await drainNavigation();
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
  async function verifyDownload(button,reference){
   await wait(enabled(button),"download available: "+button);
   const result=await evaluate("(async()=>{const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;let blob,name;try{URL.createObjectURL=b=>{blob=b;return 'blob:test';};HTMLAnchorElement.prototype.click=function(){name=this.download;};document.getElementById("+JSON.stringify(button)+").click();return {name,text:blob?await blob.text():null};}finally{URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;}})()");
   check(result?.name==="HARIMAGA-DEMO-"+reference+".html"&&result.text?.startsWith("<!doctype html>")&&result.text.includes("@page{size:A4")&&result.text.includes("DEMONSTRATION ONLY")&&result.text.includes("NO REAL GOVERNMENT RECORD, PAYMENT OR LEGAL ENTITLEMENT")&&!result.text.includes("<script")&&result.text.includes(reference)&&result.text.includes("NOT AN OFFICIAL GOVERNMENT DOCUMENT"),"download content and watermark");
  }
  async function portal(role){
   await contains("portalStatus","Verified local "+role+" session.");
   await wait(id("portalContent")+"?.hidden===false&&getComputedStyle("+id("portalContent")+").display!=='none'","authorized portal visible");
  }
  async function login(user,role){
   await go("/pages/authentication/signin.html");await wait(enabled("loginSubmit"),"sign-in ready");
   await wait("document.getElementById('loginRoleGuide')?.textContent.includes('Government officer')&&!document.getElementById('loginRoleGuide').hidden","both account roles explained");
   check(await evaluate("(()=>{"+id("loginIdentity")+".value="+JSON.stringify(user.email)+";"+id("loginPassword")+".value="+JSON.stringify(user.password)+";"+id("loginForm")+".requestSubmit();return true})()"),"submit actual sign-in form");
   await contains("loginFeedback","Verified local "+role+" session.");
   await wait(id("loginContinue")+"?.hidden===false","continue link visible");
   const target=role==="citizen"?"/pages/dashboard/index.html":"/pages/portal/"+role+".html";
   const headerReady="(()=>{const a=document.getElementById('hmAccountLink'),m=document.getElementById('hmMobileAccountLink');return a&&!a.hidden&&new URL(a.href).pathname==="+JSON.stringify(target)+"&&m&&!m.hidden&&m.href===a.href&&['hmSignInLink','hmRegisterLink','hmMobileSignIn','hmMobileRegister'].every(id=>document.getElementById(id).hidden)&&!document.getElementById('hmHeaderSignOut').hidden&&!document.getElementById('hmMobileSignOut').hidden})()";
   await wait(headerReady,"verified role-aware header after sign in");
   check(await evaluate("document.getElementById('loginIdentityGroup').hidden&&document.getElementById('loginPasswordGroup').hidden&&document.getElementById('loginSubmit').hidden"),"signed in page hides credential form");
   await drainNavigation();
   check(await evaluate("(()=>{const n="+id("loginContinue")+";if(!n||n.hidden)return false;n.click();return true})()"),"continue link clicked");
   await wait("location.pathname==="+JSON.stringify(role==="citizen"?"/pages/dashboard/index.html":"/pages/portal/"+role+".html")+"&&document.readyState==='complete'","role-specific navigation");
   if(role==="citizen"){
    await contains("dashAccountState","Citizen account connected");
    await wait(headerReady,"verified role-aware header after navigation");
   }else{
    await portal(role);
    await wait("(()=>{const a=document.getElementById('portalVerifiedAccount'),d=document.getElementById('portalVerifiedDepartment'),g=document.getElementById('portalGuestLink'),b=document.getElementById('portalSignOut');return a&&!a.hidden&&d?.textContent.trim().length>0&&g?.hidden&&document.getElementById('portalLogin').hidden&&b&&!b.hidden&&!b.disabled&&!document.getElementById('hmRegisterLink')})()","verified officer account navigation");
    check(await evaluate("(()=>{const d=document.getElementById('portalVerifiedDepartment');return document.getElementById('officerDepartmentHeading').textContent===d.textContent+' review desk'})()"),"officer navigation matches verified department");
   }
  }
  async function logout(){
   await go("/pages/authentication/signin.html");await wait(enabled("loginSignOut"),"verified sign-out available");await click("loginSignOut");await wait(enabled("loginSubmit"),"logout confirmed");
   await wait("(()=>{const a=document.getElementById('hmAccountLink');return a&&a.hidden&&document.getElementById('hmMobileAccountLink').hidden&&!document.getElementById('hmSignInLink').hidden&&!document.getElementById('hmRegisterLink').hidden&&document.getElementById('hmHeaderSignOut').hidden})()","guest header restored after logout");
  }
  async function verifyHeaderLayouts(authenticated){
   await wait("document.getElementById('siteHeader')?.dataset.hmHeaderInit==='true'","header controller initialized");
   const localeData=Object.fromEntries(["en","si","ta"].map(lang=>[lang,JSON.parse(fs.readFileSync(path.resolve(__dirname,"../Frontend/locales/"+lang+".json"),"utf8"))]));
   const headerHeights=new Map();
   for(const lang of ["en","si","ta"]){
    await select("hmLanguageSelect",lang);
    await wait("document.documentElement.lang==="+JSON.stringify(lang)+"&&document.querySelector('.site-nav [data-nav-id=applications] span')?.textContent==="+JSON.stringify(localeData[lang].nav.applications),"translated header ready");
    if(authenticated)await wait("document.getElementById('hmAccountLink')?.textContent==="+JSON.stringify({en:"My dashboard",si:"මගේ උපකරණ පුවරුව",ta:"என் முகப்பு"}[lang]),"translated verified account");
    for(const width of [1920,1723,1697,1451,1280,961,768,390,320]){
     await send("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false});
     check(await evaluate(`(()=>{
      const h=document.querySelector(".header-inner"),nav=h.querySelector(".site-nav"),controls=h.querySelector(".header-controls"),brand=h.querySelector(".site-brand");
      const visible=e=>!!e.getClientRects().length&&!e.closest("[hidden]");
      const nodes=[brand,...nav.querySelectorAll("a"),...controls.querySelectorAll("a,button,select")].filter(visible);
      const rects=nodes.map(e=>e.getBoundingClientRect()),hr=h.getBoundingClientRect();
      const separated=(a,b)=>a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1;
      const contained=rects.every(r=>r.width>0&&r.height>0&&r.left>=hr.left-1&&r.right<=hr.right+1&&r.top>=hr.top-1&&r.bottom<=hr.bottom+1);
      const noOverlap=rects.every((a,i)=>rects.slice(i+1).every(b=>separated(a,b)));
      const navLabels=[...nav.querySelectorAll("a span")].filter(visible).every(s=>{const range=document.createRange();range.selectNodeContents(s);const a=s.closest("a").getBoundingClientRect();return [...range.getClientRects()].every(r=>r.left>=a.left-1&&r.right<=a.right+1&&r.top>=a.top-1&&r.bottom<=a.bottom+1);});
      const desktop=innerWidth>1450;
      return contained&&noOverlap&&navLabels&&h.scrollWidth<=h.clientWidth+2&&
       (desktop?[...nav.querySelectorAll("a")].every(visible):visible(document.getElementById("hmMobileDrawerBtn")))&&
       (!desktop||(Math.abs((nav.getBoundingClientRect().top+nav.getBoundingClientRect().bottom)/2-(controls.getBoundingClientRect().top+controls.getBoundingClientRect().bottom)/2)<=2&&Math.abs((brand.getBoundingClientRect().top+brand.getBoundingClientRect().bottom)/2-(controls.getBoundingClientRect().top+controls.getBoundingClientRect().bottom)/2)<=2));
     })()`),"header layout "+lang+" "+width+" "+(authenticated?"signed-in":"guest"));
     if(width>1450){
      const height=await evaluate("document.getElementById('siteHeader').getBoundingClientRect().height");
      if(lang==="en")headerHeights.set(width,height);else check(Math.abs(height-headerHeights.get(width))<=2,"same desktop header height across languages");
     }
    }
    await click("hmMobileDrawerBtn");
    check(await evaluate("(()=>{const a=document.getElementById("+JSON.stringify(authenticated?"hmMobileAccountLink":"hmMobileSignIn")+"),b=document.getElementById("+JSON.stringify(authenticated?"hmMobileSignOut":"hmMobileRegister")+");return !document.getElementById('hmMobileDrawer').hidden&&a.getClientRects().length>0&&b.getClientRects().length>0&&a.getBoundingClientRect().right<=innerWidth+1&&b.getBoundingClientRect().right<=innerWidth+1})()"),"compact header account actions remain available");
    await click("hmMobileDrawerClose");
   }
   await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
   await wait("document.documentElement.lang==='ta'","last language");
   await select("hmLanguageSelect","en");
   await wait("document.documentElement.lang==='en'&&document.querySelector('.site-nav [data-nav-id=applications] span')?.textContent==='Applications'","English restored");
  }
  stage="HOME_REMOTE_SERVICES";
  await go("/");
  await wait("Boolean(document.getElementById('hmRemoteServicesLink'))&&Boolean(document.getElementById('siteHeader'))","homepage ready");
  check(await evaluate("!document.querySelector('#aiRobot,#hmLoad3dRobotBtn,script[type=importmap]')"),"3D companion removed");
  check(await evaluate("(()=>{const images=[...document.querySelectorAll('.hero-slide img')];return images.length===4&&images[0].getAttribute('fetchpriority')==='high'&&images.slice(1).every(i=>i.loading==='lazy'&&i.decoding==='async'&&i.getAttribute('fetchpriority')==='low')})()"),"hero image priority policy");
  await wait("document.querySelectorAll('#hmPopularServices .hm-service-card').length===4","homepage popular services ready");
  check(await evaluate("(()=>{const button=document.querySelector('[data-popular-query=Passport]');button.click();return Array.from(document.querySelectorAll('#hmHeroSearchSuggestions a')).some(a=>a.href.includes('detail.html?id=')&&a.textContent.includes('Passport'))})()"),"homepage catalogue search still works");
  for(const width of [1704,1280,390]){
    await send("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false});
    check(await evaluate("(()=>{const h=document.querySelector('.header-inner');return h.scrollWidth<=h.clientWidth+2&&Array.from(h.querySelectorAll('.header-controls a,.header-controls button,.header-controls select')).filter(e=>e.getClientRects().length&& !e.closest('[hidden]')).every(e=>e.getBoundingClientRect().right<=innerWidth+1)})()"),"header controls fit viewport");
  }
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await go("/pages/services/index.html?mode=remote");
  await wait("document.querySelectorAll('#svcCatalogGrid .svc-card').length===9","remote-only catalogue");
  check(await evaluate("!Array.from(document.querySelectorAll('#svcCatalogGrid h3')).some(e=>e.textContent==='Sri Lankan Passport'||e.textContent==='National Identity Card (NIC)')"),"hybrid excluded from remote route");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="PUBLIC_SERVICE_GUIDES";
  const guideData=JSON.parse(fs.readFileSync(path.resolve(__dirname,"../Frontend/data/services.json"),"utf8"));
  check(guideData.services.length===35,"public guidance inventory");
  await go("/pages/services/index.html");
  await wait("document.querySelectorAll(\"#svcCatalogGrid .svc-card img\").length===35","all service cards have images");
  check(await evaluate("(async()=>{const images=Array.from(document.querySelectorAll(\"#svcCatalogGrid .svc-card img\"));for(const image of images)image.loading=\"eager\";await Promise.all(images.map(image=>image.decode()));return images.every(image=>image.naturalWidth>0&&new URL(image.src).origin===location.origin)})()"),"all service images decode locally");
  for(const service of guideData.services){
   await go("/pages/services/online/detail.html?id="+encodeURIComponent(service.id));
   await wait("document.getElementById('svcTitle')?.textContent==="+JSON.stringify(service.title),"correct service title");
   await wait("document.querySelectorAll('#onlineWorkflowPanel input[type=checkbox]').length===3","public checklist");
   check(await evaluate("!document.querySelector('#onlineWorkflowPanel form, #onlineWorkflowPanel input[type=file], #onlineWorkflowPanel input[type=password], #onlineWorkflowPanel input[type=text]')"),"no personal data collection");
   check(await evaluate("Array.from(document.querySelectorAll('#onlineWorkflowPanel a')).some(a=>a.href==="+JSON.stringify(new URL(service.guidance.officialUrl).href)+"&&a.rel.includes('noreferrer'))"),"official handoff");
   check(await evaluate("(()=>{const box=document.querySelector('#onlineWorkflowPanel input[type=checkbox]');box.click();return document.querySelector('#onlineWorkflowPanel [role=status]').textContent.includes('1 of 3')})()"),"local checklist progress");
   check(await evaluate("document.getElementById('svcStepsList').textContent==="+JSON.stringify(service.onlineSteps.join(""))),"service-specific online steps");
   check(await evaluate("document.getElementById('procedureReview').textContent.includes("+JSON.stringify(service.procedure.checkedOn)+")"),"procedure review date visible");
   check(await evaluate("document.querySelector('#procedureReview a')?.href==="+JSON.stringify(service.procedure.source)+"&&document.querySelector('#procedureReview a').rel.includes('noreferrer')"),"official procedure evidence link");
   check(await evaluate("new URL(document.getElementById('svcPhysicalSwitchLink').href).searchParams.get('id')==="+JSON.stringify(service.id)),"physical guide handoff");
  }
  for(const service of guideData.services.filter(s=>["passport","national-id","driving-licence","vehicle-transfer","birth-certificate","trade-licence","income-certificate","police-clearance"].includes(s.id))){
   await go("/pages/services/physical/detail.html?id="+service.id);
   await wait("document.getElementById('physTitle').textContent==="+JSON.stringify(service.title),"physical service title");
   check(await evaluate("Array.from(document.querySelectorAll('#physStepsList li span')).map(e=>e.textContent).join('|')==="+JSON.stringify(service.physicalSteps.join("|"))),"physical procedure matches catalogue");
   check(await evaluate("document.getElementById('physOfficialSource').href==="+JSON.stringify(new URL(service.procedure.source).href)),"official procedure source");
  }
  await go("/pages/services/online/detail.html?id=unknown-service");
  await wait("document.getElementById('svcTitle')?.textContent==='Service unavailable'","unknown service fails closed");
  check(await evaluate("!document.querySelector('#onlineWorkflowPanel form')"),"unknown service has no transaction form");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="OFFICE_DIRECTORY";
  const offices=JSON.parse(fs.readFileSync(path.resolve(__dirname,"../Frontend/data/offices.json"),"utf8")).offices;
  const first=offices[0],second=offices[1];
  await go("/pages/services/physical/index.html");
  await wait("document.querySelectorAll('#officeListPanel [data-office-id]').length==="+offices.length,"all local offices loaded");
  await contains("officeResultCount",offices.length+" matching offices");
  check(await evaluate("!document.querySelector('#hmOfficeMap,#officeLocateMeBtn,script[src*=leaflet],link[href*=leaflet]')"),"no unavailable map or location controls");
  check(await evaluate("(()=>{const b=document.querySelectorAll('#officeListPanel [data-office-id]')[1];b.focus();b.click();return document.activeElement===b&&b.getAttribute('aria-pressed')==='true'&&document.querySelectorAll('#officeListPanel [aria-pressed=true]').length===1})()"),"office selection retains keyboard focus");
  await contains("selectedOfficeBox",second.name);
  check(await evaluate("Array.from(document.querySelectorAll('#selectedOfficeBox a[target=_blank]')).length===2&&Array.from(document.querySelectorAll('#selectedOfficeBox a[target=_blank]')).every(a=>a.rel.includes('noreferrer')&&a.href.startsWith('https://'))"),"explicit external direction links");
  await select("officeServiceFilter",first.serviceIds[0]);
  await wait("document.querySelectorAll('#officeListPanel [data-office-id]').length==="+offices.filter(o=>o.serviceIds.includes(first.serviceIds[0])).length,"service filter");
  await evaluate("(()=>{const e=document.getElementById('officeSearchInput');e.value='no such fictional office zzz';e.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
  await contains("officeResultCount","0 matching offices");await contains("officeListPanel","No matching offices");
  check(await evaluate("!document.querySelector('#selectedOfficeBox a')"),"no stale directions after empty filter");
  await click("officeResetBtn");
  await wait("document.querySelectorAll('#officeListPanel [data-office-id]').length==="+offices.length,"reset office filters");
  await go("/pages/services/physical/detail.html?id="+encodeURIComponent(first.serviceIds[0]));
  await wait("document.querySelectorAll('#officeListPanel [data-office-id]').length==="+offices.filter(o=>o.serviceIds.includes(first.serviceIds[0])).length,"matching service offices");
  await go("/pages/services/physical/office-profile.html?id="+encodeURIComponent(second.id));
  await contains("opName",second.name);
  check(await evaluate("!document.querySelector('#opMap,#opCalcDistanceBtn,script[src*=leaflet],link[href*=leaflet]')&&document.querySelectorAll('#opDirectionsWrap a[target=_blank]').length===2"),"profile directory directions");
  await go("/pages/services/physical/office-profile.html?id=unknown-office");
  await contains("opName","Office unavailable");
  check(await evaluate("!document.querySelector('#opDirectionsWrap a')"),"unknown office does not substitute another location");
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await go("/pages/services/physical/index.html");
  await wait("document.querySelectorAll('#officeListPanel [data-office-id]').length==="+offices.length,"mobile directory ready");
  check(await evaluate("document.documentElement.scrollWidth<=innerWidth+1&&Array.from(document.querySelectorAll('#officeListPanel button')).every(b=>b.getBoundingClientRect().height>=44)"),"mobile directory fits viewport and touch targets");
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="TRILINGUAL_HEADER_GUEST";
  await go("/pages/services/online/detail.html?id=marriage-certificate-correction");
  await wait("Boolean(document.getElementById('hmLanguageSelect'))&&document.getElementById('svcTitle')?.textContent!=='Loading Service...'","guest service header ready");
  await verifyHeaderLayouts(false);
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="TRILINGUAL_PUBLIC_GUIDANCE";
  await go("/pages/services/online/detail.html?id=passport");
  await wait("document.querySelectorAll('#onlineWorkflowPanel input[type=checkbox]').length===3","guide ready");
  await evaluate("document.querySelector('#onlineWorkflowPanel input[type=checkbox]').click()");
  for(const language of ["si","ta","en"]){
   const service=guideData.services.find(s=>s.id==="passport");
   const title=language==="en"?service.title:service.translations[language].title;
   const steps=language==="en"?service.guidance.checklist:service.translations[language].checklist;
   await wait("Boolean(document.getElementById('hmLanguageSelect'))","language control");
   await evaluate("(()=>{const s=document.getElementById('hmLanguageSelect');s.value="+JSON.stringify(language)+";s.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
   await wait("document.documentElement.lang==="+JSON.stringify(language)+"&&document.getElementById('svcTitle')?.textContent==="+JSON.stringify(title),"translated guide title");
   check(await evaluate("Array.from(document.querySelectorAll('#onlineWorkflowPanel label')).map(e=>e.textContent).join('|')==="+JSON.stringify(steps.join("|"))),"translated checklist");
   check(await evaluate("document.querySelector('#onlineWorkflowPanel input[type=checkbox]').checked"),"language switch preserves local selection");
   const procedure=language==="en"?service:service.translations[language];
   for(const [field,node] of [["eligibility","svcEligibilityList"],["requiredDocuments","catalogRequirements"],["onlineSteps","svcStepsList"]]){
    check(await evaluate("document.getElementById("+JSON.stringify(node)+").lang==="+JSON.stringify(language)+"&&document.getElementById("+JSON.stringify(node)+").textContent==="+JSON.stringify(procedure[field].join(""))),"translated online "+field);
   }
  }
  for(const service of guideData.services.filter(s=>["national-id","birth-certificate","vehicle-transfer","trade-licence","income-certificate"].includes(s.id))){
   await go("/pages/services/physical/detail.html?id="+service.id);await wait("document.getElementById('physTitle')?.textContent==="+JSON.stringify(service.title),"physical translation guide ready");
   for(const language of ["si","ta","en"]){
    await evaluate("(()=>{const s=document.getElementById('hmLanguageSelect');s.value="+JSON.stringify(language)+";s.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
    const procedure=language==="en"?service:service.translations[language];
    const title=language==="en"?service.title:procedure.title;
    await wait("document.documentElement.lang==="+JSON.stringify(language)+"&&document.getElementById('physTitle')?.textContent==="+JSON.stringify(title),"translated physical title");
    for(const [field,node] of [["eligibility","physEligibilityList"],["requiredDocuments","physDocsList"],["physicalSteps","physStepsList"]]){
     check(await evaluate("document.getElementById("+JSON.stringify(node)+").lang==="+JSON.stringify(language)+"&&Array.from(document.querySelectorAll("+JSON.stringify("#"+node+" li span")+")).map(e=>e.textContent).join('|')==="+JSON.stringify(procedure[field].join("|"))),"translated physical "+field);
    }
    check(await evaluate("document.getElementById('physOfficialSource').href==="+JSON.stringify(new URL(service.procedure.source).href)),"physical official source remains unchanged");
   }
  }
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="MOBILE_GUIDE_ACCESSIBILITY";
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await go("/pages/services/index.html");
  await wait("document.querySelectorAll('#svcCatalogGrid .svc-card').length===35","mobile catalogue loaded");
  check(await evaluate("document.getElementById('svcResultCount').getAttribute('role')==='status'"),"accessible catalogue count");
  check(await evaluate("Array.from(document.querySelectorAll('#svcCatalogGrid .svc-card-actions a')).every(a=>a.getAttribute('aria-label')&&a.getBoundingClientRect().height>=44)"),"named mobile touch targets");
  await go("/pages/services/online/detail.html?id=passport");
  await wait("document.querySelectorAll('#onlineWorkflowPanel input[type=checkbox]').length===3","mobile guide loaded");
  check(await evaluate("Array.from(document.querySelectorAll('.svc-guide-check')).every(e=>e.getBoundingClientRect().height>=48&&e.querySelector('input').getBoundingClientRect().width>=24)"),"large checklist touch targets");
  check(await evaluate("(()=>{document.getElementById('svcGuideJump').click();return document.activeElement.id==='guideHeading'})()"),"jump moves keyboard focus");
  check(await evaluate("document.getElementById('guideProgress').getAttribute('aria-live')==='polite'"),"checklist progress announced");
  check(await evaluate("(()=>{const p=document.getElementById('onlineWorkflowPanel'),r=p.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&p.scrollWidth<=p.clientWidth+2})()"),"mobile guide fits viewport");
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="SENSITIVE_FORM_REMOVAL";
  for(const route of ["/pages/payments/index.html","/pages/feedback/index.html"]){
   await go(route);
   check(await evaluate("!document.querySelector('main form, main textarea, main input[type=file], main input[type=password], main input[type=text]')"),"no sensitive transaction inputs");
  }
  await wait("document.querySelector('[data-fb-tab=submit]')?.getAttribute('aria-pressed')==='true'","feedback guidance navigation ready");
  check(await evaluate("(()=>{const b=document.querySelector('[data-fb-tab=track]');b.click();return b.getAttribute('aria-pressed')==='true'&&!document.getElementById('fbPanel-track').hidden&&document.getElementById('fbPanel-submit').hidden})()"),"feedback guidance tabs remain functional");
  await go("/pages/info/index.html");
  check(await evaluate("!document.querySelector('main form, main textarea, main input[type=email], main input[type=text], main input[type=file]')"),"information page collects no unsupported personal details");
  await wait("document.getElementById('infoDeptGrid')?.children.length>0","department directory ready");
  check(await evaluate("(()=>{const a=document.getElementById('infoRtiDirectoryLink');return a.hash==='#infoDeptGrid'&&Boolean(document.querySelector(a.hash))&&Boolean(document.querySelector('#infoContactGuidance a[href=\\\"../applications/index.html\\\"]'))})()"),"information guidance and application links work");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="CITIZEN_SIGN_IN";await login(citizen,"citizen");await wait(id("dashServiceShortcuts")+".children.length>0","dashboard service data");
  check(await evaluate("performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname==='/data/services.json').length===1"),"dashboard loads public catalogue once");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="TRILINGUAL_DASHBOARD";
  const dashboardValues=await evaluate("['dashApplicationsCount','dashWalletCount','dashAppointmentsCount'].map(id=>document.getElementById(id).textContent)");
  for(const [lang,heading,account] of [["si","පුරවැසි සේවා පුවරුව","පුරවැසි ගිණුම සම්බන්ධයි"],["ta","குடிமக்கள் சேவை டாஷ்போர்டு","குடிமக்கள் கணக்கு இணைக்கப்பட்டுள்ளது"],["en","Citizen Portal Dashboard","Citizen account connected"]]){
    await select("hmLanguageSelect",lang);
    await wait("document.documentElement.lang==="+JSON.stringify(lang)+"&&document.querySelector('.dash-hero-bar h1').textContent==="+JSON.stringify(heading)+"&&document.getElementById('dashAccountState').textContent==="+JSON.stringify(account),"localized dashboard and authenticated state");
    check(await evaluate("document.querySelectorAll('.dash-nav [data-dash-text]').length===8&&document.querySelectorAll('.dash-kpi-grid [data-dash-text]').length===4&&document.querySelectorAll('#dashServiceShortcuts a').length===4&&!document.getElementById('dashSignOut').hidden"),"dashboard navigation and shortcuts retained");
    check(await evaluate("JSON.stringify(['dashApplicationsCount','dashWalletCount','dashAppointmentsCount'].map(id=>document.getElementById(id).textContent))==="+JSON.stringify(JSON.stringify(dashboardValues))),"dashboard values unchanged by language");
    for(const width of [1723,1280,390]){
      await send("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false});
      check(await evaluate("(()=>{const m=document.querySelector('.dash-main'),s=document.querySelector('.dash-shell'),a=document.querySelector('.dash-sidebar');return s.scrollWidth<=s.clientWidth+2&&m.scrollWidth<=m.clientWidth+2&&a.scrollWidth<=a.clientWidth+2&&[...document.querySelectorAll('.dash-kpi-card,.dash-panel,.dash-nav-btn')].every(n=>n.scrollWidth<=n.clientWidth+2)})()"),"localized dashboard containment "+lang+" "+width);
    }
  }
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  check(await evaluate("performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname==='/data/services.json').length===1"),"translation does not refetch dashboard catalogue");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="TRILINGUAL_HEADER_SIGNED_IN";
  await go("/pages/services/online/detail.html?id=marriage-certificate-correction");
  await wait("document.getElementById('hmAccountLink')?.hidden===false","verified citizen restored on service page");
  await verifyHeaderLayouts(true);
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="IN_APP_DEMO_PAYMENTS";
  for(const [service,suffix] of [["traffic-fines","Fine"],["assessment-tax","Tax"]]){
   await go("/pages/services/online/detail.html?id="+service);
   await contains("demoPaymentStatus","Sample bills verified");
   check(await evaluate(id("demoPaymentPay"+suffix)+".disabled"),"payment consent required");
   await select("demoCard"+suffix,"DEMO-CARD-DECLINE");await click("demoPaymentAck"+suffix);await click("demoPaymentPay"+suffix);
   await contains("demoPaymentStatus","Test bank declined this payment");
   check(!(await db.collection("remoteDemoPayments").doc(citizen.uid).collection("bills").doc(service).get()).exists,"declined card creates no payment");
   check(await evaluate("!document.getElementById("+JSON.stringify("demoPayment"+suffix)+").textContent.includes('DEMONSTRATION RECEIPT')"),"no receipt on decline");
   await select("demoCard"+suffix,"DEMO-CARD-APPROVE");await click("demoPaymentAck"+suffix);await click("demoPaymentPay"+suffix);
   await contains("demoPayment"+suffix,"DEMONSTRATION RECEIPT");
   const ref=db.collection("remoteDemoPayments").doc(citizen.uid).collection("bills").doc(service);
   const paid=(await ref.get()).data();check(paid?.status==="demo_paid"&&paid.prototype===true&&paid.receipt.startsWith("DEMO-PAY-"),"persisted sample settlement");
   await go("/pages/services/online/detail.html?id="+service);
   await contains("demoPayment"+suffix,paid.receipt);
   await verifyDownload("demoPaymentDownload"+suffix,paid.receipt);
   const payload={action:"payment_confirm",service,bill:paid.bill,ack:true,card:"DEMO-CARD-APPROVE"};
   const repeat=await evaluate("(async()=>{const m=await import("+JSON.stringify(origin+"/js/integration/page-bootstrap.mjs")+");return m.client.call('manageRemoteDemoRequest',"+JSON.stringify(payload)+")})()");
   const tampered={...payload,amount:1};check(await evaluate("(async()=>{try{const m=await import("+JSON.stringify(origin+"/js/integration/page-bootstrap.mjs")+");await m.client.call('manageRemoteDemoRequest',"+JSON.stringify(tampered)+");return false}catch(e){return e.code==='functions/invalid-argument'}})()"),"client amount rejected");
   check(repeat?.payment?.receipt===paid.receipt&&repeat.payment.paidAtMs===paid.paidAtMs&&repeat.payment.authorization===paid.authorization&&/^DEMO-AUTH-/.test(paid.authorization),"idempotent settlement");
  }
  await go("/pages/payments/index.html");await contains("demoPaymentFine","DEMONSTRATION RECEIPT");await contains("demoPaymentTax","DEMONSTRATION RECEIPT");
  check(await evaluate("document.querySelector('[data-pay-tab=reconciliation]').hidden&&document.getElementById('payDemoUnavailableMetrics').hidden&&document.getElementById('payDemoLegacyInfo').hidden"),"sandbox payment interface excludes unsupported live controls");
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
  check(await evaluate("(()=>{const e=document.getElementById('demoPaymentFine'),b=document.getElementById('demoPaymentDownloadFine'),r=b.getBoundingClientRect();return e.clientWidth>0&&r.left>=0&&r.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+1})()"),"mobile receipt action fits viewport");
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await go("/pages/dashboard/index.html");await contains("dashPaymentSummary","2 sample payments completed");
  await logout();await login(other,"citizen");await go("/pages/services/online/detail.html?id=traffic-fines");await contains("demoPaymentFine","Awaiting sample payment");
  await logout();await login(citizen,"citizen");console.log("FUNCTIONAL_PASS: "+stage);
  stage="WASTE_TIMETABLE";
  await go("/pages/services/online/detail.html?id=waste-collection");
  await contains("demoWastePanel","not a current council schedule");
  await click("demoWasteLookup");await contains("demoWasteResult",guideData.remoteUi.en.wasteAResult);
  await select("demoWasteArea","B");await click("demoWasteLookup");await contains("demoWasteResult",guideData.remoteUi.en.wasteBResult);
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="REMOTE_CERTIFICATE_REQUESTS";
  for(const service of ["birth-certificate","marriage-certificate","death-certificate","land-deed-copy","police-clearance","tin-registration","vehicle-revenue-licence","income-certificate","trade-licence","national-id","driving-licence","birth-registration","vehicle-transfer","land-transfer","statutory-declarations","residence-certificate","business-name-registration","nic-endorsement","street-building-line","building-plan-approval","certificate-of-conformity","disability-assistance","educational-assistance","cemetery-permission","lost-passport","passport-amendment","driving-licence-duplicate","marriage-registration","marriage-certificate-correction","medical-appointments","civic-maintenance-report"]){
   await go("/pages/services/online/detail.html?id="+service);
   await contains("remoteDemoStatus","Ready to submit");
   check(await evaluate(id("remoteDemoSubmit")+".disabled"),"fictional acknowledgement required");
   if(service==="land-deed-copy")await select("remoteDemoKind","extract");
   const single=["police-clearance","tin-registration","vehicle-revenue-licence","income-certificate","trade-licence","national-id","driving-licence","birth-registration","vehicle-transfer","land-transfer","statutory-declarations","residence-certificate","business-name-registration","nic-endorsement","street-building-line","building-plan-approval","certificate-of-conformity","disability-assistance","educational-assistance","cemetery-permission","lost-passport","passport-amendment","driving-licence-duplicate","marriage-registration","marriage-certificate-correction","medical-appointments","civic-maintenance-report"].includes(service);
   await select("remoteDemoCopies",single?"1":"2");
   const prefix={"birth-certificate":"BIRTH","marriage-certificate":"MARRIAGE","death-certificate":"DEATH","land-deed-copy":"LAND","police-clearance":"POLICE","tin-registration":"TIN","vehicle-revenue-licence":"VEHICLE","income-certificate":"INCOME","trade-licence":"TRADE","national-id":"NIC","driving-licence":"DRIVING","birth-registration":"BIRTHREG","vehicle-transfer":"TRANSFER","land-transfer":"LANDTRANSFER","statutory-declarations":"DECLARATION","residence-certificate":"RESIDENCE","business-name-registration":"BUSINESS","nic-endorsement":"ENDORSEMENT","street-building-line":"STREETLINE","building-plan-approval":"BUILDINGPLAN","certificate-of-conformity":"CONFORMITY","disability-assistance":"DISABILITY","educational-assistance":"EDUCATION","cemetery-permission":"CEMETERY","lost-passport":"LOSTPASSPORT","passport-amendment":"PASSPORTCHANGE","driving-licence-duplicate":"DRIVINGDUP","marriage-registration":"MARRIAGEREG","marriage-certificate-correction":"MARRIAGEFIX","medical-appointments":"MEDICAL","civic-maintenance-report":"CIVIC"}[service];
   await select("remoteDemoRecord","SAMPLE-"+prefix+"-02");
   const delivery=["national-id","driving-licence","birth-registration","vehicle-transfer","land-transfer","statutory-declarations","residence-certificate","business-name-registration","nic-endorsement","street-building-line","building-plan-approval","certificate-of-conformity","disability-assistance","educational-assistance","cemetery-permission","lost-passport","passport-amendment","driving-licence-duplicate","marriage-registration","marriage-certificate-correction"].includes(service)?"authority_followup":["birth-certificate","marriage-certificate","death-certificate","land-deed-copy"].includes(service)?"post":"digital_followup";
   await select("remoteDemoDelivery",delivery);
   await contains("remoteDemoEvidence","SAMPLE-"+prefix+"-02-A");
   check(await evaluate("!document.getElementById('remoteDemoDownload')"),"no completion output before review");
   await click("remoteDemoAck");
   if(service==="birth-certificate"){
    const words=guideData.remoteUi;
    for(const lang of ["si","ta","en"]){
     await evaluate("(()=>{const e=document.getElementById('hmLanguageSelect');e.value="+JSON.stringify(lang)+";e.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
     await wait(id("remoteDemoSubmit")+".textContent==="+JSON.stringify(words[lang].submit),"translated remote action");
     check(await evaluate(id("remoteDemoAck")+".checked&&"+id("remoteDemoCopies")+".value==='2'&&!"+id("remoteDemoSubmit")+".disabled"),"language preserves draft and session");
    }
   }
   await click("remoteDemoSubmit");
   await contains("remoteDemoReceipt","Sample request received");
   const ref=db.collection("remoteDemoRequests").doc(citizen.uid).collection("services").doc(service);
   const record=(await ref.get()).data();
   check(record?.prototype===true&&record.copies===(single?1:2)&&record.status==="received"&&record.sampleRecord==="SAMPLE-"+prefix+"-02"&&record.delivery===delivery,"server persisted sample request");
   await go("/pages/services/online/detail.html?id="+service);
   await contains("remoteDemoReceipt",record.reference);
   await contains("remoteDemoReceipt",record.sampleRecord);
   if(service==="birth-certificate"){
    for(const lang of ["si","ta","en"]){
     await evaluate("(()=>{const e=document.getElementById(\"hmLanguageSelect\");e.value="+JSON.stringify(lang)+";e.dispatchEvent(new Event(\"change\",{bubbles:true}));return true})()");
     await contains("remoteDemoReceipt",guideData.remoteUi[lang].received);
     check(await evaluate(id("remoteDemoReceipt")+".textContent.includes("+JSON.stringify(record.reference)+")&&!"+id("remoteDemoCancel")+".disabled"),"translation preserves receipt and action");
    }
   }
   if(service==="death-certificate"){await click("remoteDemoCancel");await contains("remoteDemoReceipt","Sample request cancelled");}
   else{check(await evaluate("!document.getElementById(\"remoteDemoComplete\")"),"citizen cannot complete request");}
   check((await ref.get()).data().status===(service==="death-certificate"?"cancelled":"received"),"server transition");
  }
  const foreignRef=(await db.collection("remoteDemoRequests").doc(citizen.uid).collection("services").doc("birth-certificate").get()).data().reference;
  const denied=async payload=>await evaluate("(async()=>{try{const m=await import("+JSON.stringify(origin+"/js/integration/page-bootstrap.mjs")+");await m.client.call(\"manageRemoteDemoRequest\","+JSON.stringify(payload)+");return false}catch(e){return [\"functions/permission-denied\",\"functions/not-found\",\"functions/invalid-argument\"].includes(e.code)}})()");
  const earlyFee={action:"payment_confirm",service:"birth-certificate",bill:foreignRef,ack:true,card:"DEMO-CARD-APPROVE"};
  const feeDenied=async payload=>await evaluate("(async()=>{try{const m=await import("+JSON.stringify(origin+"/js/integration/page-bootstrap.mjs")+");await m.client.call('manageRemoteDemoRequest',"+JSON.stringify(payload)+");return false}catch(e){return e.code==='functions/failed-precondition'}})()");
  check(await feeDenied(earlyFee),"payment rejected before departmental review");
  check(!(await db.collection("remoteDemoPayments").doc(citizen.uid).collection("bills").doc("birth-certificate").get()).exists,"no premature settlement");
  const birthChecks=["Check fictional birth registration reference","Review sample copy count and payment instructions","Explain postal delivery or registrar collection"];
  check(await denied({action:"officer_complete",reference:foreignRef,ack:true,revision:0,checks:birthChecks}),"citizen cannot invoke officer completion");
  check(await denied({action:"complete_demo",service:"birth-certificate"}),"legacy self-completion denied");
  await logout();await login(officer,"officer");
  check(await denied({action:"officer_complete",reference:foreignRef,ack:true,revision:0,checks:birthChecks}),"immigration officer cannot access foreign department request");
  // Exercise the complete correction loop on a multi-copy service.
  const correctionRef=db.collection("remoteDemoRequests").doc(citizen.uid).collection("services").doc("land-deed-copy");
  const original=(await correctionRef.get()).data();
  await logout();await login(remoteOfficers.department_registrar_general,"officer");
  await click("remoteOfficerLoad");await wait(id("remoteOfficerSelect")+".options.length===7","correction desk ready");
  await contains("remoteOfficerTotal","7");await contains("remoteOfficerNew","7");
  await select("remoteOfficerFilter","in_review");await wait(id("remoteOfficerSelect")+".options.length===0","empty filtered queue");
  await select("remoteOfficerFilter","all");await wait(id("remoteOfficerSelect")+".options.length===7","restored queue");
  await select("remoteOfficerSelect",original.reference);await click("remoteOfficerAck");await click("remoteOfficerStart");await contains("remoteOfficerStatus","Sample review started");
  await contains("remoteOfficerReviewing","1");await select("remoteOfficerFilter","in_review");await wait(id("remoteOfficerSelect")+".options.length===1","reviewing filter");
  await click("remoteOfficerAck");await click("remoteOfficerCorrect");await contains("remoteOfficerStatus","Sample corrections requested");
  const corrected=(await correctionRef.get()).data();check(corrected.status==="correction_requested"&&corrected.revision===2,"persistent correction state");
  const correctionQueue=db.collection("remoteDemoQueues").doc("department_registrar_general").collection("pending").doc(original.reference);
  check(!(await correctionQueue.get()).exists,"correction removed from pending queue");
  await logout();await login(citizen,"citizen");await go("/pages/services/online/detail.html?id=land-deed-copy");
  await contains("remoteDemoReceipt",guideData.remoteUi.en.correction_requested);
  check(await evaluate(id("remoteDemoSubmit")+".disabled"),"fresh correction acknowledgement required");
  await select("remoteDemoCopies","3");await select("remoteDemoRecord","SAMPLE-LAND-01");await select("remoteDemoDelivery","collect");await click("remoteDemoAck");await click("remoteDemoSubmit");await contains("remoteDemoReceipt",guideData.remoteUi.en.received);
  const resubmitted=(await correctionRef.get()).data();check(resubmitted.reference===original.reference&&resubmitted.revision===3&&resubmitted.copies===3&&resubmitted.sampleRecord==="SAMPLE-LAND-01"&&resubmitted.delivery==="collect"&&resubmitted.status==="received","same-reference corrected resubmission");
  check((await correctionQueue.get()).exists,"resubmission restores department queue");
  for(const [department,account] of Object.entries(remoteOfficers)){
   await logout();await login(account,"officer");
   if(department!=="department_registrar_general"){
    check(await denied({action:"officer_complete",reference:foreignRef,ack:true,revision:0,checks:birthChecks}),"foreign department reference denied");
    check((await db.collection("remoteDemoRequests").doc(citizen.uid).collection("services").doc("birth-certificate").get()).data().status==="received","foreign attempt did not modify pending request");
   }
   await click("remoteOfficerLoad");
   await wait(id("remoteOfficerSelect")+".options.length>0","department pending requests");
   const refs=await evaluate("Array.from("+id("remoteOfficerSelect")+".options).map(o=>o.value)");
   check(refs.length==={"department_registrar_general":7,"department_police":1,"department_inland_revenue":1,"department_provincial_revenue":1,"department_divisional_secretariat":6,"department_local_government":6,"department_registration_persons":1,"department_motor_traffic":3,"department_justice":1,"department_immigration_emigration":2,"department_health":1}[department],"department isolated queue");
   for(const reference of refs){await select("remoteOfficerSelect",reference);await contains("remoteOfficerDetails",reference);await contains("remoteOfficerDetails","SAMPLE-");await click("remoteOfficerAck");
    await click("remoteOfficerStart");await contains("remoteOfficerStatus","Sample review started");
    await contains("remoteOfficerDetails","in review");
    await click("remoteOfficerAck");
    check(await evaluate(id("remoteOfficerComplete")+".disabled"),"review cannot complete before checkpoints");
    const checks=await evaluate("Array.from(document.querySelectorAll(\"#remoteOfficerChecks input\")).map(e=>e.value)");
    check(checks.length===3&&new Set(checks).size===3,"three service-specific checkpoints");
    check(await denied({action:"officer_complete",reference,ack:true}),"legacy generic completion denied");
    const reviewRevision=reference===original.reference?4:1;
    const incomplete=await evaluate("(async()=>{try{const m=await import("+JSON.stringify(origin+"/js/integration/page-bootstrap.mjs")+");await m.client.call(\"manageRemoteDemoRequest\","+JSON.stringify({action:"officer_complete",reference,ack:true,revision:reviewRevision,checks:[checks[0],checks[0],checks[2]]})+");return false}catch(e){return e.code===\"functions/failed-precondition\"}})()");
    check(incomplete,"server rejects forged review checks");
    await evaluate("Array.from(document.querySelectorAll(\"#remoteOfficerChecks input\")).forEach(e=>e.click())");
    await click("remoteOfficerComplete");await contains("remoteOfficerStatus","Internal sample review completed");
    const audit=(await db.collection("remoteDemoReviewAudit").doc(reference).get()).data();check(audit?.officerUid===account.uid&&audit.department===department&&audit.prototype===true&&audit.revision===reviewRevision+1&&typeof audit.sampleRecord==="string"&&["post","collect","digital_followup","authority_followup"].includes(audit.delivery)&&JSON.stringify(audit.evidenceIds)===JSON.stringify([audit.sampleRecord+"-A",audit.sampleRecord+"-B"])&&JSON.stringify(audit.checks)===JSON.stringify(checks),"officer audit identity and checkpoints");
    await click("remoteOfficerLoad");await wait(id("remoteOfficerLoad")+".disabled===false","queue refreshed");}
   await contains("remoteOfficerStatus","No pending sample requests");
  }
  await logout();await login(citizen,"citizen");
  for(const service of ["birth-certificate","marriage-certificate","land-deed-copy","police-clearance","vehicle-revenue-licence"]){
   await go("/pages/services/online/detail.html?id="+service);
   await contains("remoteDemoReceipt",guideData.remoteUi.en.awaiting_payment);
   check(await evaluate("!document.getElementById('remoteDemoDownload')"),"no completion output before payment");
   await contains("demoPaymentStatus","Sample bills verified");
   const suffix=service;
   const paymentRef=db.collection("remoteDemoPayments").doc(citizen.uid).collection("bills").doc(service);
   const requestRef=db.collection("remoteDemoRequests").doc(citizen.uid).collection("services").doc(service);
   const before=(await requestRef.get()).data();
   check(!(await paymentRef.get()).exists,"fee not settled by officer");
   await contains("demoPayment"+suffix,before.reference);
   await select("demoCard"+suffix,"DEMO-CARD-DECLINE");await click("demoPaymentAck"+suffix);await click("demoPaymentPay"+suffix);
   await contains("demoPaymentStatus","Test bank declined this payment");
   check(!(await paymentRef.get()).exists&&(await requestRef.get()).data().status==="awaiting_payment","declined fee preserves request");
   await select("demoCard"+suffix,"DEMO-CARD-APPROVE");await click("demoPaymentAck"+suffix);await click("demoPaymentPay"+suffix);
   await contains("demoPayment"+suffix,"DEMONSTRATION RECEIPT");
   await contains("remoteDemoReceipt","Sample processing completed");
   const paid=(await paymentRef.get()).data(),after=(await requestRef.get()).data();
   check(paid?.bill===before.reference&&paid.status==="demo_paid"&&after.status==="demo_completed"&&after.revision===before.revision+1,"atomic request fee settlement");
   const expected={"birth-certificate":200,"marriage-certificate":200,"land-deed-copy":300,"police-clearance":1000,"vehicle-revenue-licence":1500}[service]*before.copies;
   check(paid.amount===expected,"server fee uses reviewed copy count");
   await verifyDownload("remoteDemoDownload",after.reference);
   await verifyDownload("demoPaymentDownload"+suffix,paid.receipt);
  }
  for(const service of ["national-id","driving-licence","residence-certificate","building-plan-approval","statutory-declarations","lost-passport"]){
   await go("/pages/services/online/detail.html?id="+service);
   await contains("remoteDemoReceipt",guideData.remoteUi.en.hybridDone);
   const rec=(await db.collection("remoteDemoRequests").doc(citizen.uid).collection("services").doc(service).get()).data();
   check(rec.status==="demo_completed"&&rec.delivery==="authority_followup","preparation review without official issuance");
   await verifyDownload("remoteDemoDownload",rec.reference);
   if(service==="national-id"){
    await contains("demoVisitStatus",guideData.remoteUi.en.visitReady);
    await wait(id("demoVisitSlots")+".options.length===7","sample visit times loaded");
    const slot=await evaluate(id("demoVisitSlots")+".options[1].value");
    await select("demoVisitSlots",slot);await click("demoVisitAck");await click("demoVisitSchedule");
    await contains("demoVisitStatus",guideData.remoteUi.en.visitScheduled);
    const ref=db.collection("remoteDemoVisits").doc(citizen.uid).collection("services").doc(service);
    const saved=(await ref.get()).data();check(saved?.requestReference===rec.reference&&saved.startsAtMs===Number(slot)&&saved.prototype===true,"persisted sample visit");
    await verifyDownload("demoVisitTicket",saved.reference);
    await go("/pages/services/online/detail.html?id="+service);
    await contains("demoVisitPanel",saved.reference);await click("demoVisitAck");await click("demoVisitCancel");
    await contains("demoVisitStatus",guideData.remoteUi.en.visitCancelled);
    check((await ref.get()).data().status==="cancelled","visit cancellation persisted");
   }
  }
  for(const [service,note,choice] of [["medical-appointments","medicalDone","medical02"],["civic-maintenance-report","civicDone","civic02"]]){
   await go("/pages/services/online/detail.html?id="+service);
   await contains("remoteDemoReceipt",guideData.remoteUi.en[note]);
   await contains("remoteDemoReceipt",guideData.remoteUi.en[choice]);
   const rec=(await db.collection("remoteDemoRequests").doc(citizen.uid).collection("services").doc(service).get()).data();
   check(rec.status==="demo_completed"&&rec.delivery==="digital_followup","sample request reviewed only");
   await verifyDownload("remoteDemoDownload",rec.reference);
  }
  await go("/pages/services/online/detail.html?id=birth-certificate");await contains("remoteDemoReceipt","Sample processing completed");
  await click("remoteDemoRefresh");await contains("remoteDemoReceipt","Sample processing completed");
  await go("/pages/dashboard/index.html");
  await wait("document.querySelectorAll(\"#dashRemoteRequests [data-remote-service]\").length===31","31 remote and preparation dashboard records");
  await contains("dashRemoteStatus","31 sample requests");
  await contains("dashRemoteRequests","SAMPLE-LAND-01");
  await contains("dashRemoteRequests",guideData.remoteUi.en.collect);
  await contains("dashPaymentSummary","7 sample payments completed");
  for(const lang of ["si","ta","en"]){
   await evaluate("(()=>{const e=document.getElementById(\"hmLanguageSelect\");e.value="+JSON.stringify(lang)+";e.dispatchEvent(new Event(\"change\",{bubbles:true}));return true})()");
   await wait(id("dashRemoteHeadingText")+".textContent==="+JSON.stringify(guideData.remoteUi[lang].dashHeading),"localized remote dashboard");
   check(await evaluate(id("dashRemoteRequests")+".children.length===31"),"language preserves owned records");
   await contains("dashRemoteRequests",guideData.remoteUi[lang].collect);
   await contains("dashRemoteRequests",guideData.remoteUi[lang].digital_followup);
   await contains("dashRemoteRequests","SAMPLE-LAND-01");
  }
  await logout();await login(other,"citizen");
  await contains("dashRemoteStatus","No remote sample requests yet.");
  check(await evaluate(id("dashRemoteRequests")+".children.length===0"),"dashboard account isolation");
  await go("/pages/services/online/detail.html?id=birth-certificate");
  await contains("remoteDemoStatus","Ready to submit");
  check(await evaluate(id("remoteDemoReceipt")+".hidden"),"other citizen cannot read receipt");
  check(await evaluate("!document.getElementById('remoteDemoDownload')"),"other citizen cannot download completion");
  await contains("demoPaymentStatus","Sample bills verified");
  check(await evaluate("!document.getElementById('demoPaymentbirth-certificate')"),"other citizen cannot read fee");
  check(await feeDenied(earlyFee),"foreign fee settlement rejected");
  await logout();await login(citizen,"citizen");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="CITIZEN_REGISTRY";
  await go("/pages/services/online/detail.html");
  await select("catalogService","passport_service");await select("catalogCategory","new_passport");
  await wait(enabled("checklistEvaluate"),"requirements available");await click("checklistEvaluate");await contains("checklistResult","Incomplete:");
  await click("wfNextStep");await wait(id("wfStep2Panel")+".hidden===false","original second step visible");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="DOCUMENT_READINESS";
  for(const [i,type] of ["national_identity_card","birth_certificate"].entries()){
    await select("walletDocument",type);await click("walletUpload");
    await wait(id("walletStatus")+".textContent.includes('Synthetic document stored.')||"+id("walletStatus")+".textContent.includes('Upload not confirmed.')","synthetic document response");
    check(await evaluate(id("walletRecords")+".children.length==="+(i+1)+"&&"+id("walletStatus")+".textContent.includes('Synthetic document stored.')"),"sample document confirmed");
  }
  await click("wfGoTo3");await click("readinessCheck");await contains("readinessResult","Requires review.");
  check(await evaluate(id("submissionSend")+".disabled===true"),"acknowledgement required");
  await click("submissionAck");await click("submissionSend");await contains("submissionStatus","Server submission receipt confirmed.");
  await wait(id("wfStep4Panel")+".hidden===false","original receipt step shown");
  const snapshot=await db.collection("applications").where("ownerUid","==",citizen.uid).get();
  check(snapshot.size===1&&snapshot.docs[0].data().prototype===true,"authoritative synthetic application");
  const applicationId=snapshot.docs[0].id;console.log("FUNCTIONAL_PASS: "+stage);
  stage="CITIZEN_TRACKING";await go("/pages/applications/index.html");await contains("appHistoryRows",applicationId);
  check(await evaluate("(()=>{const b=document.querySelector('#appHistoryRows button');if(!b)return false;b.click();return true})()"),"existing progress control");
  await contains("appTimelineMatrix","Submitted for internal review");await logout();
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="FOREIGN_ACCOUNT";await login(other,"citizen");await go("/pages/applications/index.html");await contains("appSearchStatus","Application history loaded.");
  check(await evaluate(id("appHistoryRows")+".children.length===0"),"other account cannot list citizen records");
  await interceptions.drain();
  await send("Page.navigate",{url:origin+"/pages/portal/officer.html"});await wait("location.pathname==='/pages/authentication/signin.html'&&"+id("loginFeedback")+"?.textContent.includes('Verified local citizen session.')","citizen denied officer route");
  await click("loginSignOut");await wait(enabled("loginSubmit"),"citizen sign-out");console.log("FUNCTIONAL_PASS: "+stage);
  stage="OFFICER_REVIEW";await login(officer,"officer");await click("reviewLoad");await select("reviewSelect",applicationId);await click("reviewClaim");await contains("reviewStatus","Review claimed.");
  const documents=await evaluate("[..."+id("reviewDocument")+".options].map(o=>o.value).filter(Boolean)");
  check(Array.isArray(documents)&&documents.length===2&&documents.every(x=>typeof x==="string"&&/^[a-f0-9-]{36}$/i.test(x)),"two bound documents");
  for(const [i,documentId] of documents.entries()){await select("reviewDocument",documentId);await click("reviewRead");await contains("reviewStatus","Bound evidence displayed: "+(i+1)+"/2.");}
  await select("reviewOutcome","review_completed");check(await evaluate(id("reviewComplete")+".disabled===true"),"review needs explicit acknowledgement");await click("reviewAck");await click("reviewComplete");await contains("reviewResult","Internal review completed.");
  const review=await db.collection("applicationReviews").doc(applicationId).get();
  check(review.data()?.assignedOfficerUid===officer.uid&&review.data()?.status==="review_completed"&&review.data()?.revision===2,"authoritative officer outcome");await logout();console.log("FUNCTIONAL_PASS: "+stage);

  stage="FINAL_TRACKING";await login(citizen,"citizen");await go("/pages/applications/index.html");await contains("appHistoryRows","Internal review completed");
  await go("/pages/notifications/index.html");await wait(id("ncListContainer")+".querySelectorAll('article').length>=3","authoritative milestone notices");
  await go("/pages/digital-wallet.html");await wait(id("kpiUploadedDocs")+".textContent==='2'","application-linked documents");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="APPOINTMENT_RESERVE";await go("/pages/appointments/index.html");await contains("smartStatus","Choose an eligible submitted application and a demo slot.");
  await select("smartApplications",applicationId);
  const expiry=Math.min(...snapshot.docs[0].data().evidence.map(x=>x.expiresAtMs));
  const slotId=await evaluate("[..."+id("smartSlots")+".options].map(o=>o.value).find(v=>/^demo-passport-[0-9]{13}$/.test(v)&&Number(v.slice(14))>Date.now()+3600000&&Number(v.slice(14))+1800000<"+expiry+")");
  check(typeof slotId==="string"&&/^demo-passport-[0-9]{13}$/.test(slotId),"eligible future slot");await select("smartSlots",slotId);
  check(await evaluate(id("smartReserve")+".disabled===true"),"reservation consent");await click("smartAck");await click("smartReserve");await contains("smartStatus","Server confirmed appointment status.");
  const booking=(await db.collection("appointmentBookings").doc(citizen.uid).get()).data();check(booking?.status==="reserved"&&booking.applicationId===applicationId,"authoritative booking");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="APPOINTMENT_CANCEL";check(await evaluate("(()=>{const b=document.querySelector('[data-appt-tab=manage]');if(!b)return false;b.click();return true})()"),"manage tab");
  await wait(enabled("smartCancelAck"),"cancellation ready");await click("smartCancelAck");await click("smartCancel");await contains("smartStatus","Demo appointment cancelled.");
  check((await db.collection("appointmentBookings").doc(citizen.uid).get()).data()?.status==="cancelled","authoritative cancellation");console.log("FUNCTIONAL_PASS: "+stage);
  stage="PRIVACY_BOUNDARIES";
  await go("/pages/digital-profile.html");
  await wait("!document.querySelector('#profConsentSwitch,#profPrivacySwitch,#profPhotoUpload')","unavailable official privacy controls removed");
  check(await evaluate("Boolean(document.querySelector('#sec-account a[href=\"ai-assistance/index.html\"]'))"),"AI consent navigation");
  await go("/pages/digital-wallet.html");
  check(await evaluate("!document.querySelector('#walletVerifyRefForm,#walletUploadForm,input[type=file]')"),"real document input absent");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="LIFEPATH_DISABLED";await go("/pages/ai-assistance/index.html");await wait(enabled("aiChatInput"),"AI input enabled");
  check(await evaluate(id("aiComposerMicBtn")+".disabled===true"),"voice disabled without explicit local opt-in");
  await contains("aiCatalogueStatus","35 local service guides");
  check(await evaluate(id("aiServicePicker")+".options.length===36"),"35 internal service options");
  for(const [width,height] of [[1704,900],[1280,800],[390,844]]){
   await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
   check(await evaluate("(()=>{const chat=document.querySelector('.ai-chat-card'),m=document.getElementById('aiMessages'),f=document.getElementById('aiChatForm'),r=f.getBoundingClientRect(),c=chat.getBoundingClientRect();return m.clientHeight>=180&&r.bottom<=c.bottom+1&&r.bottom<=innerHeight-12&&r.left>=0&&r.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+1})()"),"chat and composer visible without overflow");
   if(width===390){
    await click("aiSidebarToggle");
    check(await evaluate("document.getElementById('aiSidebar').classList.contains('is-open')&&document.getElementById('aiSidebarToggle').getAttribute('aria-expanded')==='true'"),"mobile service tools open");
    await click("aiCloseTools");
    check(await evaluate("!document.getElementById('aiSidebar').classList.contains('is-open')&&document.getElementById('aiSidebarToggle').getAttribute('aria-expanded')==='false'"),"mobile service tools close");
   }
  }
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await evaluate("window.scrollTo(0,0)");
  await select("aiServicePicker","national-id");check(await evaluate(id("aiServiceOpen")+".href.endsWith('/pages/services/online/detail.html?id=national-id')"),"internal service navigation");
  const input=value=>evaluate("(()=>{const n="+id("aiChatInput")+";n.value="+JSON.stringify(value)+";n.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
  check(await input("A fictional student needs a passport."),"sample scenario");check(await evaluate(id("aiSendBtn")+".disabled===true"),"consent required");await click("aiPrivacySwitch");
  await click("aiPrivacySwitch");
  check(await evaluate(id("aiSendBtn")+".disabled===true&&"+id("aiChatInput")+".value===''&&"+id("aiPrivacySwitch")+".getAttribute('aria-checked')==='false'"),"consent withdrawal clears draft");
  check(naturalPosts===0,"withdrawal does not send data");
  await click("aiPrivacySwitch");
  check(await evaluate(id("aiComposerMicBtn")+".disabled===true"),"AI consent alone cannot enable live microphone");
  const voiceDenied=await evaluate("(async()=>{try{const m=await import("+JSON.stringify(origin+"/js/integration/page-bootstrap.mjs")+");await m.client.call('startDemoVoice',{language:'en',consent:'fictional-audio-only'});return false}catch(e){return e.code==='functions/failed-precondition'}})()");check(voiceDenied,"live voice callable fails closed by default");
  check(!(await db.collection("voiceDemoBudget").doc("demo").get()).exists,"disabled voice reserves no budget");
  check(await input("Invalid example 123"),"invalid scenario");await click("aiSendBtn");await contains("aiMessages","Use fictional text only, without numbers");check(naturalPosts===0,"invalid input not sent");
  check(await input("A fictional student needs a passport."),"local catalogue scenario");await click("aiSendBtn");await contains("aiMessages","Local catalogue guidance");await contains("aiMessages","Sri Lankan Passport");
  check(await evaluate("Array.from(document.querySelectorAll('#aiMessages a')).some(a=>a.href.endsWith('/pages/services/online/detail.html?id=passport'))"),"catalogue response has internal passport link");
  check(naturalPosts===0,"local guidance sends no live classifier request");
  check(await evaluate("(()=>{const m=document.getElementById('aiMessages'),r=document.getElementById('aiChatForm').getBoundingClientRect();return m.clientHeight>=180&&r.bottom<=innerHeight-12&&m.scrollHeight>=m.clientHeight})()"),"response leaves composer visible");
  check(await evaluate("getComputedStyle(document.querySelector('#aiMessages ol')).listStyleType==='decimal'"),"chat checklist has visible numbering");
  await select("aiTextMode","gemini");
  check(await input("A fictional student needs a passport."),"valid live scenario");await click("aiSendBtn");await contains("aiMessages","AI guidance unavailable or could not be verified.");check(naturalPosts===1&&naturalRejected===1,"one explicitly selected disabled classifier request");
  await click("aiPrivacySwitch");await contains("aiMessages","Consent withdrawn.");
  check(await evaluate("!"+id("aiMessages")+".textContent.includes('A fictional student needs a passport.')&&"+id("aiSendBtn")+".disabled===true"),"withdrawal clears local conversation");
  check(naturalPosts===1,"withdrawal does not make a new request");
  console.log("FUNCTIONAL_PASS: "+stage);
  stage="LIFEPATH_FIXED_DEMONSTRATION";
  await select("aiFixtureSelect","en_nic_loss");
  check(await evaluate(id("aiFixtureRun")+".disabled===true"),"fixture requires consent");
  await click("aiPrivacySwitch");
  await click("aiFixtureRun");await contains("aiMessages","Simulated classification");
  check(await evaluate("Array.from(document.querySelectorAll('#aiMessages a')).some(a=>a.href==='https://drp.gov.lk/en/normal.php'&&a.rel.includes('noreferrer'))"),"official NIC reference");
  check(fixturePosts===1&&naturalPosts===1,"fixture uses only fixed-scenario endpoint");
  await select("aiFixtureSelect","en_injection");await click("aiFixtureRun");
  await wait("Boolean(document.querySelector('#aiMessages [data-clarification]'))","unsafe scenario requests clarification");
  check(fixturePosts===2&&naturalPosts===1,"no free text submitted by fixture");
  for(const [fixtureId,steps,guide] of [["en_both_records_missing",6,"birth-certificate"],["en_small_business",3,"trade-licence"],["en_education_assistance",3,"income-certificate"]]){
   await wait(enabled("aiFixtureSelect"),"fixture ready");
   await select("aiFixtureSelect",fixtureId);await click("aiFixtureRun");
   await wait("(()=>{const lists=document.querySelectorAll('#aiMessages ol');const last=lists[lists.length-1];return !!last&&last.children.length==="+steps+"&&Array.from(last.querySelectorAll('a[data-life-path-guide]')).some(a=>new URL(a.href).searchParams.get('id')==="+JSON.stringify(guide)+")})()","expanded journey with validated guide");
  }
  check(fixturePosts===5&&naturalPosts===1,"expanded journeys use fixed scenario endpoint only");
  await click("aiPrivacySwitch");await contains("aiMessages","Consent withdrawn.");
  check(await evaluate(id("aiFixtureRun")+".disabled===true&&"+id("aiFixtureSelect")+".value===''&&!document.querySelector('#aiMessages ol')"),"withdrawal clears demonstration");
  await logout();await interceptions.drain();interceptions.assertIntact();check(true,"request interception intact");console.log("FUNCTIONAL_PASS: "+stage);
 }catch(error){console.error("FUNCTIONAL_FAIL: "+stage+" "+(["ERR_ASSERTION","FIXED_ASSERTION"].includes(error?.code)?error.message:["BROWSER_COMMAND_FAILED","BROWSER_PIPE_TIMEOUT","BROWSER_PIPE_CLOSED","BROWSER_EVALUATION_FAILED"].includes(error?.message)?error.message:"operation failed"));throw Error("COMPETITION_FUNCTIONAL_GATE_FAILED");}
 finally{
  if(pipe){try{await Promise.race([pipe.send("Browser.close").catch(()=>{}),sleep(2000)]);}catch{}pipe.stop();}
  if(child?.pid&&child.exitCode===null&&child.signalCode===null){await Promise.race([exit,sleep(4000)]);if(child.exitCode===null&&child.signalCode===null){child.kill();await Promise.race([exit,sleep(4000)]);}}
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
  try{for(const uid of users){await db.collection("officers").doc(uid).delete();for(const snap of (await db.collection("remoteDemoVisits").doc(uid).collection("services").get()).docs)await snap.ref.delete();for(const service of ["traffic-fines","assessment-tax","birth-certificate","marriage-certificate","death-certificate","land-deed-copy","police-clearance","vehicle-revenue-licence"])await db.collection("remoteDemoPayments").doc(uid).collection("bills").doc(service).delete();for(const service of ["birth-certificate","marriage-certificate","death-certificate","land-deed-copy","police-clearance","tin-registration","vehicle-revenue-licence","income-certificate","trade-licence","national-id","driving-licence","birth-registration","vehicle-transfer","land-transfer","statutory-declarations","residence-certificate","business-name-registration","nic-endorsement","street-building-line","building-plan-approval","certificate-of-conformity","disability-assistance","educational-assistance","cemetery-permission","lost-passport","passport-amendment","driving-licence-duplicate","marriage-registration","marriage-certificate-correction","medical-appointments","civic-maintenance-report"])await db.collection("remoteDemoRequests").doc(uid).collection("services").doc(service).delete();await auth.deleteUser(uid);}for(const snap of (await db.collection("remoteDemoReviewAudit").get()).docs)await snap.ref.delete();for(const department of ["department_immigration_emigration","department_police","department_inland_revenue","department_provincial_revenue","department_divisional_secretariat","department_local_government","department_motor_traffic","department_registration_persons","department_justice","department_health","department_registrar_general"])for(const snap of (await db.collection("remoteDemoQueues").doc(department).collection("pending").get()).docs)await snap.ref.delete();}finally{await deleteApp(admin);}
  if(child?.pid&&child.exitCode===null&&child.signalCode===null)throw Error("BROWSER_CLEANUP_FAILED");
  fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300});
 }
 console.log(JSON.stringify({status:"PASS",checks,blockedPageRequests:blocked,scope:"Original frontend browser workflows via disposable emulators; no hosted or live provider acceptance"}));
}
module.exports={allowed};
if(require.main===module)main().catch(()=>{process.exitCode=1;});
