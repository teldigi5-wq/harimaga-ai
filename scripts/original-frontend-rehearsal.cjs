"use strict";
// Manual competition rehearsal in fresh, disposable emulators only.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createRequire}=require("node:module"),{randomUUID}=require("node:crypto"),{once}=require("node:events");
const {createCompetitionDemoServer}=require("./original-frontend-server.cjs");
const PROJECT="demo-harimaga-ai";
function preflight(mode){
 assert.ok(["--manual","--smoke"].includes(mode)&&process.argv.length===3,"explicit rehearsal mode required");
 if(mode==="--manual")assert.ok(!process.env.CI&&!process.env.GITHUB_ACTIONS,"manual credentials must never be printed in CI");
 assert.equal(process.env.HARIMAGA_TEST_PROJECT,PROJECT);
 for(const [key,port] of [["FIREBASE_AUTH_EMULATOR_HOST",9099],["FIRESTORE_EMULATOR_HOST",8080],["FIREBASE_STORAGE_EMULATOR_HOST",9199]])assert.ok(["127.0.0.1:"+port,"localhost:"+port].includes(process.env[key]),key);
 for(const key of ["GCLOUD_PROJECT","GOOGLE_CLOUD_PROJECT","GCP_PROJECT"])if(process.env[key]!==undefined)assert.equal(process.env[key],PROJECT);
 for(const key of ["GOOGLE_APPLICATION_CREDENTIALS","GOOGLE_API_KEY"])assert.ok(!process.env[key],"cloud credentials not permitted");
 const textEnabled=process.env.HARIMAGA_NATURAL_REHEARSAL==="true";
 if(textEnabled){
  assert.equal(mode,"--manual");
  assert.ok(!process.env.HARIMAGA_RUNTIME_MODE);
  assert.equal(process.env.HARIMAGA_NATURAL_LIFEPATH_LIVE,"true");
  assert.equal(process.env.HARIMAGA_LIVE_LIFEPATH,"true");
  assert.equal(process.env.HARIMAGA_NATURAL_LIFEPATH_CONSENT,"fictional-text-only");
  assert.ok(/^competition-rehearsal-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(process.env.HARIMAGA_LIFEPATH_API_UID||""));
  assert.ok(process.env.GEMINI_API_KEY?.trim());
 }else{
  for(const key of ["HARIMAGA_NATURAL_REHEARSAL","HARIMAGA_NATURAL_LIFEPATH_CONSENT","HARIMAGA_LIFEPATH_API_UID","GEMINI_API_KEY"])assert.ok(!process.env[key],"unexpected live text configuration");
  for(const key of ["HARIMAGA_LIVE_LIFEPATH","HARIMAGA_NATURAL_LIFEPATH_LIVE"])assert.ok(!process.env[key]||process.env[key]==="false","live classifier disabled");
 }
 if(process.env.HARIMAGA_VOICE_LIVE==="true"){assert.equal(mode,"--manual");assert.equal(process.env.HARIMAGA_VOICE_CONSENT,"fictional-audio-only");assert.ok(process.env.HARIMAGA_VOICE_API_KEY?.trim());}else assert.ok(!process.env.HARIMAGA_VOICE_API_KEY&&!process.env.HARIMAGA_VOICE_CONSENT,"unexpected voice credentials");
 assert.ok(!process.env.HARIMAGA_LIFEPATH_API_LIVE||process.env.HARIMAGA_LIFEPATH_API_LIVE==="false","live fixture classifier disabled");
 const configured=process.env.HARIMAGA_PRIVATE_STORAGE_DIR;
 assert.ok(configured&&path.isAbsolute(configured),"private storage path");
 const info=fs.lstatSync(configured),canonical=fs.realpathSync.native(configured);
 assert.ok(info.isDirectory()&&!info.isSymbolicLink(),"private storage directory");
 assert.equal(path.relative(fs.realpathSync.native(os.tmpdir()),path.dirname(canonical)),"","private storage parent");
 assert.match(path.basename(canonical),/^harimaga-private-[0-9a-f]{32}$/);
 if(process.platform!=="win32"){assert.equal(info.mode&0o777,0o700);assert.equal(info.uid,process.getuid());}
 assert.equal(fs.readdirSync(canonical).length,0,"fresh private storage required");
}
async function main(){
 const mode=process.argv[2];preflight(mode);
 const req=createRequire(path.resolve(__dirname,"../Backend/functions/package.json"));
 const {initializeApp,deleteApp}=req("firebase-admin/app"),{getAuth}=req("firebase-admin/auth"),{getFirestore}=req("firebase-admin/firestore");
 const app=initializeApp({projectId:PROJECT}),auth=getAuth(app),db=getFirestore(app);
 const users=[];let server,phase="FRESHNESS",cleanupOK=false;
 try{
  assert.equal((await auth.listUsers(1)).users.length,0,"fresh Auth emulator required");
  for(const name of ["applications","officers","administrators","appointmentBookings","appointmentSlots","lifePathLiveBudget","remoteDemoReviewAudit"]){
   assert.equal((await db.collection(name).limit(1).get()).size,0,"fresh Firestore emulator required");
  }
  assert.equal((await db.collection("voiceDemoBudget").limit(1).get()).size,0,"fresh voice quota required");
  phase="SOURCE_INTEGRITY";
  server=createCompetitionDemoServer();
  server.listen(mode==="--smoke"?0:8768,"127.0.0.1");await once(server,"listening");
  const origin="http://127.0.0.1:"+server.address().port;
  const page=await fetch(origin+"/",{redirect:"error",signal:AbortSignal.timeout(5000)});
  assert.equal(page.status,200);assert.equal(page.headers.get("cache-control"),"no-store");
  assert.ok((await page.text()).includes("scripts/pages/home.js"));
  phase="ACCOUNTS";
  async function create(role,departmentId="department_immigration_emigration"){
   const uid=role==="citizen"&&process.env.HARIMAGA_NATURAL_REHEARSAL==="true"?process.env.HARIMAGA_LIFEPATH_API_UID:"competition-rehearsal-"+randomUUID();
   const email=uid+"@example.com",password=randomUUID();
   await auth.createUser({uid,email,password,emailVerified:true});users.push(uid);
   if(role==="officer"){
    await auth.setCustomUserClaims(uid,{role:"officer",authorizationVersion:1});
    await db.collection("officers").doc(uid).set({role:"officer",active:true,departmentId,authorizationVersion:1});
   }
   const record=await auth.getUser(uid);
   assert.equal(record.emailVerified,true);
   if(role==="officer")assert.equal(record.customClaims?.role,"officer");
   return {email,password};
  }
  const citizen=await create("citizen"),officer=await create("officer");
  const remoteOfficers=[];
  for(const department of ["department_police","department_inland_revenue","department_provincial_revenue","department_divisional_secretariat","department_local_government","department_motor_traffic","department_registration_persons","department_justice","department_health","department_registrar_general"])remoteOfficers.push({department,...await create("officer",department)});
  if(mode==="--smoke"){
   console.log("REHEARSAL_SMOKE: PASS (pinned source, fresh emulators, twelve synthetic accounts; no credentials displayed)");
  }else{
   phase="MANUAL_REHEARSAL";
   console.log("\nHARIMAGA AI — LOCAL REHEARSAL ONLY\nOpen "+origin+"/ in a fresh private browser window.");
   console.log("Do not share or paste these disposable local credentials. No real data or official transactions.");
   console.log("Gemini text: "+(process.env.HARIMAGA_NATURAL_REHEARSAL==="true"?"enabled for designated synthetic citizen":"disabled")+"; Gemini voice: "+(process.env.HARIMAGA_VOICE_LIVE==="true"?"enabled with consent":"disabled"));
   console.log("\nCitizen email: "+citizen.email+"\nCitizen password: "+citizen.password);
   console.log("\nOfficer email: "+officer.email+"\nOfficer password: "+officer.password);
   for(const account of remoteOfficers)console.log("\n"+account.department+" officer email: "+account.email+"\nOfficer password: "+account.password);
   console.log("\nSign out before switching accounts. Press Enter here to finish, or the session expires after 45 minutes.");
   await new Promise(resolve=>{
    let done=false;
    const timer=setTimeout(finish,45*60*1000);
    function finish(){if(done)return;done=true;clearTimeout(timer);process.removeListener("SIGINT",finish);process.removeListener("SIGTERM",finish);process.stdin.removeListener("data",finish);process.stdin.pause();resolve();}
    process.once("SIGINT",finish);process.once("SIGTERM",finish);
    process.stdin.once("data",finish);process.stdin.resume();
   });
  }
 }catch(e){console.error("REHEARSAL_FAIL: "+phase);throw e;}
 finally{
  if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  try{
   for(const uid of users){assert.ok(uid.startsWith("competition-rehearsal-"));for(const snapshot of (await db.collection("remoteDemoRequests").doc(uid).collection("services").get()).docs)await snapshot.ref.delete();for(const snapshot of (await db.collection("remoteDemoVisits").doc(uid).collection("services").get()).docs)await snapshot.ref.delete();for(const service of ["traffic-fines","assessment-tax","birth-certificate","marriage-certificate","death-certificate","land-deed-copy","police-clearance","vehicle-revenue-licence"])await db.collection("remoteDemoPayments").doc(uid).collection("bills").doc(service).delete();await db.collection("officers").doc(uid).delete();await auth.deleteUser(uid);}
   for(const department of ["department_immigration_emigration","department_police","department_inland_revenue","department_provincial_revenue","department_divisional_secretariat","department_local_government","department_motor_traffic","department_registration_persons","department_justice","department_health","department_registrar_general"])for(const snapshot of (await db.collection("remoteDemoQueues").doc(department).collection("pending").get()).docs)await snapshot.ref.delete();
   for(const snapshot of (await db.collection("remoteDemoReviewAudit").get()).docs)await snapshot.ref.delete();
   await db.collection("voiceDemoBudget").doc("demo").delete();
   // The live text budget remains in this disposable emulator until shutdown.
   assert.equal((await auth.listUsers(1)).users.length,0,"synthetic accounts cleaned");
   cleanupOK=true;
  }finally{await deleteApp(app);}
 }
 if(cleanupOK)console.log("REHEARSAL_CLEANUP: PASS");
}
main().catch(()=>{console.error("Rehearsal not accepted. Stop the disposable emulator session.");process.exitCode=1;});
