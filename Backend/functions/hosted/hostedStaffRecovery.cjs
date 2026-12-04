"use strict";
// Maintenance-only cancellation contract. No public route or SDK wiring.
// Store callbacks must use the SAME Firestore transaction; no Auth calls in it.
const {isDeepStrictEqual:equal}=require("node:util");
const {createHash}=require("node:crypto");
const {isHostedUid}=require("./hostedCitizenAdmission.cjs");
const {manifestBytes}=require("./hostedStaffBootstrap.cjs");
const PROJECT="harimaga-ai-2026";
const fail=code=>{throw Object.assign(new Error(code),{code});};
const positive=n=>Number.isSafeInteger(n)&&n>0;
const exact=(v,keys)=>!!v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable===true&&Object.hasOwn(d,"value");});
const email=v=>typeof v==="string"&&v.length<=320&&/^[^\s@]+@[^\s@]+$/.exec(v)?.[0]===v;
const actor=a=>exact(a,["uid","email","authorizationVersion"])&&isHostedUid(a.uid)&&email(a.email)&&positive(a.authorizationVersion);
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const departments=new Set(["immigration_emigration","registrar_general","motor_traffic"]);
function staffRecord(a,uid){
 return exact(a,["schemaVersion","applicantUid","applicantEmail","role","departmentId","inviter","createdAtMs","expiresAtMs","status","acceptedAtMs","approver","approvedAtMs"])&&
 a.schemaVersion===1&&a.status==="approved"&&a.applicantUid===uid&&email(a.applicantEmail)&&actor(a.inviter)&&actor(a.approver)&&
 new Set([uid,a.inviter.uid,a.approver.uid]).size===3&&new Set([a.applicantEmail,a.inviter.email,a.approver.email].map(e=>e.toLowerCase())).size===3&&
 (a.role==="admin"?a.departmentId===null:a.role==="officer"&&departments.has(a.departmentId))&&
 [a.createdAtMs,a.acceptedAtMs,a.approvedAtMs,a.expiresAtMs].every(positive)&&a.createdAtMs<=a.acceptedAtMs&&a.acceptedAtMs<=a.approvedAtMs&&a.approvedAtMs<a.expiresAtMs&&a.expiresAtMs-a.createdAtMs<=86400000;
}
function grant(role,department,version){return {role,active:false,departmentId:department,authorizationVersion:version};}
function createStaffRecovery({guardMaintenance,authorizeMaintenance,runTransaction,readAccountState,readApproval,readActivation,readBootstrap,writeGrant,writeActivation,writeBootstrap,revokeRefreshTokens,clock=Date.now}){
 if(![guardMaintenance,authorizeMaintenance,runTransaction,readAccountState,readApproval,readActivation,readBootstrap,writeGrant,writeActivation,writeBootstrap,revokeRefreshTokens,clock].every(f=>typeof f==="function"))throw new TypeError("Missing maintenance dependency");
 function checked(config){guardMaintenance(config);const n=clock();if(config?.projectId!==PROJECT||!positive(n))fail("failed-precondition");return n;}
 function checkJournal(j,keys,now){
   const aborted=j?.status==="aborted";
   if(!exact(j,aborted?[...keys,"abortedAtMs","abortedBy"]:keys)||j.schemaVersion!==1||(!aborted&&j.status!=="pending")||!positive(j.startedAtMs)||j.startedAtMs>now||
      (aborted&&(!positive(j.abortedAtMs)||j.abortedAtMs<j.startedAtMs||j.abortedAtMs>now||!isHostedUid(j.abortedBy))))fail("failed-precondition");
   return aborted;
 }
 function checkState(s,role,g){if(!exact(s,["admin","officer","competition"])||s.competition!==null||s[role==="admin"?"officer":"admin"]!==null||!equal(s[role],g))fail("failed-precondition");}
 return Object.freeze({cancel:async(credential,input,config)=>{
  try{
   checked(config);
   if(!(exact(input,["kind","uid"])&&input.kind==="staff"&&isHostedUid(input.uid))&&!(exact(input,["kind"])&&input.kind==="bootstrap"))fail("invalid-argument");
   const request=Object.freeze({...input});
   const ids=await runTransaction(async tx=>{
    if(!tx)fail("internal");
    checked(config);
    // Credential validation is a trusted, out-of-band operator policy. It must
    // not accept a public user token or a caller-provided operator identity.
    const operator=await authorizeMaintenance(credential,request,tx,config);
    if(!isHostedUid(operator))fail("permission-denied");
    const now=checked(config);
    if(request.kind==="staff"){
      const uid=request.uid,j=await readActivation(uid,tx),a=await readApproval(uid,tx);
      const aborted=checkJournal(j,["schemaVersion","status","approval","startedAtMs"],now);
      if(!staffRecord(a,uid)||!equal(j.approval,a)||j.startedAtMs<a.approvedAtMs||j.startedAtMs>=a.expiresAtMs||operator===uid)fail("failed-precondition");
      const dept=a.role==="admin"?null:`department_${a.departmentId}`;
      checkState(await readAccountState(uid,tx),a.role,grant(a.role,dept,aborted?2:1));
      const at=checked(config);if(at<now)fail("failed-precondition");
      if(!aborted){await writeGrant(uid,grant(a.role,dept,2),tx);await writeActivation(uid,{...j,status:"aborted",abortedAtMs:at,abortedBy:operator},tx);}
      return [uid];
    }
    const j=await readBootstrap(tx);
    const aborted=checkJournal(j,["schemaVersion","status","manifest","digest","signatures","signerFingerprints","startedAtMs"],now);
    // No signature can confer authority here: this path only cancels grants.
    let bytes;try{bytes=manifestBytes(j.manifest);}catch{fail("failed-precondition");}
    if(createHash("sha256").update(bytes).digest("hex")!==j.digest||!Array.isArray(j.signatures)||j.signatures.length!==2||!j.signatures.every(s=>typeof s==="string"&&/^[A-Za-z0-9_-]{86}$/.test(s))||!Array.isArray(j.signerFingerprints)||j.signerFingerprints.length!==2||!j.signerFingerprints.every(hex)||new Set(j.signerFingerprints).size!==2||j.startedAtMs<j.manifest.issuedAtMs||j.startedAtMs>=j.manifest.expiresAtMs)fail("failed-precondition");
    const uids=j.manifest.accounts.map(a=>a.uid);
    if(uids.includes(operator))fail("permission-denied");
    for(const uid of uids){checkState(await readAccountState(uid,tx),"admin",grant("admin",null,aborted?2:1));if(await readApproval(uid,tx)!==null||await readActivation(uid,tx)!==null)fail("failed-precondition");}
    const at=checked(config);if(at<now)fail("failed-precondition");
    if(!aborted){for(const uid of uids)await writeGrant(uid,grant("admin",null,2),tx);await writeBootstrap({...j,status:"aborted",abortedAtMs:at,abortedBy:operator},tx);}
    return uids;
   });
   // The committed inactive v2 tombstones fence delayed v1 claims writes.
   // Never clear claims, delete tombstones, restart activation or report a
   // successful token revocation if the provider failed. Retry is revocation only.
   let unconfirmed=0;
   for(const uid of ids){try{await revokeRefreshTokens(uid);}catch{unconfirmed++;}}
   return Object.freeze({status:"aborted",accountCount:ids.length,authorizationVersion:2,tokenRevocationConfirmed:unconfirmed===0,unconfirmedCount:unconfirmed});
  }catch(e){fail(["invalid-argument","permission-denied","unauthenticated","failed-precondition"].includes(e?.code)?e.code:"internal");}
 }});
}
module.exports={createStaffRecovery};
