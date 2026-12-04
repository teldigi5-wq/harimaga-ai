"use strict";
// Offline-authorized, one-time bootstrap contract. No route or production SDK wiring.
const {createPublicKey,verify,createHash}=require("node:crypto");
const {isDeepStrictEqual:equal}=require("node:util");
const {isHostedUid}=require("./hostedCitizenAdmission.cjs");
const PROJECT="harimaga-ai-2026";
const fail=code=>{throw Object.assign(new Error(code),{code});};
const positive=v=>Number.isSafeInteger(v)&&v>0;
const exact=(v,keys)=>!!v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable===true&&Object.hasOwn(d,"value");});
const emailOk=v=>typeof v==="string"&&v.length<=320&&/^[^\s@]+@[^\s@]+$/.exec(v)?.[0]===v;
const grant=active=>({role:"admin",active,departmentId:null,authorizationVersion:1});
const claims={role:"admin",authorizationVersion:1};
function manifestBytes(m){
  if(!exact(m,["schemaVersion","projectId","nonce","issuedAtMs","expiresAtMs","accounts"])||m.schemaVersion!==1||m.projectId!==PROJECT||typeof m.nonce!=="string"||!/^[a-f0-9]{64}$/.test(m.nonce)||!positive(m.issuedAtMs)||!positive(m.expiresAtMs)||m.expiresAtMs<=m.issuedAtMs||m.expiresAtMs-m.issuedAtMs>900000||!Array.isArray(m.accounts)||m.accounts.length!==2||!m.accounts.every(a=>exact(a,["uid","email"])&&isHostedUid(a.uid)&&emailOk(a.email))||new Set(m.accounts.map(a=>a.uid)).size!==2||new Set(m.accounts.map(a=>a.email.toLowerCase())).size!==2)fail("invalid-argument");
  return Buffer.from(JSON.stringify(["HARIMAGA_STAFF_BOOTSTRAP_V1",m.projectId,m.nonce,m.issuedAtMs,m.expiresAtMs,m.accounts.map(a=>[a.uid,a.email])]),"utf8");
}
function createStaffBootstrap({guard,publicKeys,readUser,readBootstrap,readAnyAdministrator,readAccountState,runTransaction,createPending,finalizePair,setCustomClaims,revokeRefreshTokens,clock=Date.now}){
  if(![guard,readUser,readBootstrap,readAnyAdministrator,readAccountState,runTransaction,createPending,finalizePair,setCustomClaims,revokeRefreshTokens,clock].every(f=>typeof f==="function")||!Array.isArray(publicKeys)||publicKeys.length!==2)throw new TypeError("Missing bootstrap dependency");
  const keys=publicKeys.map(k=>createPublicKey(k));
  if(keys.some(k=>k.asymmetricKeyType!=="ed25519")||keys[0].equals(keys[1]))throw new TypeError("Two distinct Ed25519 public keys required");
  function checked(m,c){guard(c);const now=clock();if(c?.projectId!==PROJECT||!positive(now)||!positive(c.expiresAtMs)||now>=c.expiresAtMs||m.issuedAtMs>now||m.expiresAtMs<=now||m.expiresAtMs>c.expiresAtMs)fail("failed-precondition");return now;}
  async function candidate(a,privileged){const u=await readUser(a.uid);if(u?.uid!==a.uid||u.disabled!==false||u.emailVerified!==true||u.email!==a.email||!(privileged?equal(u.customClaims,claims):equal(u.customClaims??{},{})||equal(u.customClaims,{role:"citizen"})))fail("permission-denied");}
  const empty=s=>exact(s,["admin","officer","competition","approval","activation"])&&Object.values(s).every(v=>v===null);
  const pending=s=>exact(s,["admin","officer","competition","approval","activation"])&&equal(s.admin,grant(false))&&[s.officer,s.competition,s.approval,s.activation].every(v=>v===null);
  return Object.freeze({bootstrap:async(manifest,signatures,config)=>{
    try{
      const bytes=manifestBytes(manifest);const m=structuredClone(manifest);checked(m,config);
      if(!Array.isArray(signatures)||signatures.length!==2||!signatures.every(s=>typeof s==="string"&&/^[A-Za-z0-9_-]{86}$/.test(s)))fail("permission-denied");
      if(!signatures.every((s,i)=>{const b=Buffer.from(s,"base64url");return b.length===64&&b.toString("base64url")===s&&verify(null,bytes,keys[i],b);}))fail("permission-denied");
      const signedProof=[...signatures];
      const digest=createHash("sha256").update(bytes).digest("hex");
      const fingerprints=keys.map(k=>createHash("sha256").update(k.export({type:"spki",format:"der"})).digest("hex"));
      const journal=await runTransaction(async tx=>{
        checked(m,config);if(await readBootstrap(tx)!==null)fail("already-exists");
        if(await readAnyAdministrator(tx)!==false)fail("failed-precondition");
        for(const a of m.accounts){if(!empty(await readAccountState(a.uid,tx)))fail("permission-denied");await candidate(a,false);}
        const value={schemaVersion:1,status:"pending",manifest:m,digest,signatures:signedProof,signerFingerprints:fingerprints,startedAtMs:checked(m,config)};
        await createPending(m.accounts.map(a=>a.uid),grant(false),value,tx);return value;
      });
      // Any failure leaves both grants inactive. Never auto-retry an ambiguous write.
      for(const a of m.accounts){checked(m,config);await candidate(a,false);await setCustomClaims(a.uid,{...claims});await revokeRefreshTokens(a.uid);}
      return await runTransaction(async tx=>{
        checked(m,config);if(!equal(await readBootstrap(tx),journal))fail("failed-precondition");
        for(const a of m.accounts){if(!pending(await readAccountState(a.uid,tx)))fail("failed-precondition");await candidate(a,true);}
        const activatedAtMs=checked(m,config);if(activatedAtMs<journal.startedAtMs)fail("failed-precondition");
        await finalizePair(m.accounts.map(a=>a.uid),grant(true),{...journal,status:"active",activatedAtMs},tx);
        return {status:"active",accountCount:2,requiresFreshSignIn:true};
      });
    }catch(e){fail(["invalid-argument","permission-denied","failed-precondition","already-exists"].includes(e?.code)?e.code:"internal");}
  }});
}
module.exports={createStaffBootstrap,manifestBytes};
