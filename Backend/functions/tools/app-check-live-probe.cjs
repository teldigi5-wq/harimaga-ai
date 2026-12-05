"use strict";

// Operator-only local live attestation acceptance. Never expose as an API route.
// Tokens arrive over stdin, not argv, environment variables or log output.
const fs=require("node:fs");
const {APP_ID,verifyHostedAppCheck}=require("../hosted/hostedAppCheck.cjs");
const PROJECT="harimaga-ai-2026";
const ACCOUNT="harimaga-hosted-backend@"+PROJECT+".iam.gserviceaccount.com";
const MAX_INPUT_BYTES=40000;
const valid=t=>typeof t==="string"&&t.length<=16384&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t);
function checkInput(input){
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||
    Reflect.ownKeys(input).length!==2||
    !["standardToken","limitedToken"].every(k=>Object.hasOwn(input,k)&&valid(Object.getOwnPropertyDescriptor(input,k).value))||
    input.standardToken===input.limitedToken)throw Error("Invalid probe input");
  return input;
}
async function runProbe(input,verifyToken,clock=Date.now){
  const {standardToken,limitedToken}=checkInput(input);
  if(typeof verifyToken!=="function")throw Error("Verifier required");
  const check=(t,consume)=>verifyHostedAppCheck(t,verifyToken,clock,consume);
  if(!await check(standardToken,false))throw Error("Standard verification failed");
  if(!await check(standardToken,false))throw Error("Standard repeat failed");
  if(!await check(limitedToken,true))throw Error("Limited first use failed");
  let consumed=false;
  const accepted=await verifyHostedAppCheck(limitedToken,async(t,o)=>{
    const verified=await verifyToken(t,o);
    consumed=verified?.appId===APP_ID&&verified.token?.sub===APP_ID&&verified.alreadyConsumed===true;
    return verified;
  },clock,true);
  if(accepted||!consumed)throw Error("Replay not independently confirmed");
  return Object.freeze({status:"PASS",standardVerification:true,standardRepeat:true,limitedFirstUse:true,replayRejected:true,providerConfirmedConsumed:true});
}
function readCredential(file){
  const key=JSON.parse(fs.readFileSync(file,"utf8"));
  if(key?.type!=="service_account"||key.project_id!==PROJECT||key.client_email!==ACCOUNT||
    typeof key.private_key!=="string"||!key.private_key.startsWith("-----BEGIN PRIVATE KEY-----\n"))throw Error("Unexpected credential identity");
  return {projectId:PROJECT,clientEmail:ACCOUNT,privateKey:key.private_key};
}
async function cli(){
  if(process.argv.length!==3)throw Error("Credential file required");
  for(const k of ["FIREBASE_AUTH_EMULATOR_HOST","FIRESTORE_EMULATOR_HOST","FIREBASE_STORAGE_EMULATOR_HOST","FIREBASE_APPCHECK_DEBUG_TOKEN","FUNCTIONS_EMULATOR"])if(process.env[k])throw Error("Emulator or debug mode forbidden");
  const chunks=[];let size=0;
  for await(const chunk of process.stdin){const b=Buffer.from(chunk);if((size+=b.length)>MAX_INPUT_BYTES)throw Error("Input too large");chunks.push(b);}
  const input=checkInput(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks,size))));
  const {initializeApp,cert,deleteApp}=require("firebase-admin/app");
  const {getAppCheck}=require("firebase-admin/app-check");
  const app=initializeApp({projectId:PROJECT,credential:cert(readCredential(process.argv[2]))},"harimaga-local-attestation-probe");
  try{
    const checker=getAppCheck(app);
    const result=await runProbe(input,(t,o)=>checker.verifyToken(t,o));
    console.log(JSON.stringify(result));
  }finally{await deleteApp(app);}
}
// Only fixed labels are emitted, never an SDK error, JWT, credential or stack.
function probeFailureCode(error){
 const codes=new Map([
 ["Standard verification failed","PROBE_STANDARD_VERIFY"],
 ["Standard repeat failed","PROBE_STANDARD_REPEAT"],
 ["Limited first use failed","PROBE_LIMITED_FIRST_USE"],
 ["Replay not independently confirmed","PROBE_REPLAY_NOT_CONFIRMED"],
 ["Unexpected credential identity","PROBE_CREDENTIAL"],
 ["Invalid probe input","PROBE_INPUT"]
 ]);
 return codes.get(error?.message)||"PROBE_SETUP_OR_CLEANUP";
}
module.exports={runProbe,checkInput,probeFailureCode};
if(require.main===module)cli().catch(error=>{console.error("FAIL_CODE: "+probeFailureCode(error));process.exitCode=1;});
