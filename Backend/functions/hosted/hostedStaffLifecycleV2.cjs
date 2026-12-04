"use strict";

// Bootstrap-aware successor to hostedStaffFirebase; no public routes or live initialization.
// The older adapter remains frozen for regression comparison.
const {isDeepStrictEqual: equal} = require("node:util");
const {isHostedUid, createVerifiedCitizenAdmission} = require("./hostedCitizenAdmission.cjs");
const {createStaffApprovalWorkflow} = require("./hostedStaffApproval.cjs");
const {createStaffActivation} = require("./hostedStaffActivation.cjs");
const {createPublicKey,createHash,verify}=require("node:crypto");
const {manifestBytes}=require("./hostedStaffBootstrap.cjs");
const {BOOTSTRAP_COLLECTION,BOOTSTRAP_ID}=require("./hostedStaffMaintenanceFirebase.cjs");
const REVOCATIONS="hostedStaffBootstrapRevocations";
const PROJECT = "harimaga-ai-2026";
const COLLECTIONS = Object.freeze({officer:"officers", admin:"administrators",
  competition:"competitionAccounts", approval:"hostedStaffApprovals", activation:"hostedStaffActivations"});
const fail = code => { throw Object.assign(new Error(code), {code}); };
const emailOk = v => typeof v === "string" && v.length <= 320 && /^[^\s@]+@[^\s@]+$/.exec(v)?.[0] === v;
const positive = v => Number.isSafeInteger(v) && v > 0;
const exact = (v,keys) => !!v && Object.getPrototypeOf(v) === Object.prototype &&
  Reflect.ownKeys(v).length === keys.length && keys.every(k => {
    const d = Object.getOwnPropertyDescriptor(v,k); return d?.enumerable === true && Object.hasOwn(d,"value");
  });
const actorOk = a => exact(a,["uid","email","authorizationVersion"]) &&
  isHostedUid(a.uid) && emailOk(a.email) && positive(a.authorizationVersion);
const authErrors = new Set(["auth/id-token-revoked","auth/id-token-expired","auth/user-disabled",
  "auth/user-not-found","auth/invalid-id-token","auth/argument-error","auth/invalid-argument"]);
function provenance(journal, approval, actor, config, now) {
  if (!exact(journal,["schemaVersion","status","approval","startedAtMs","activatedAtMs"]) ||
      journal.schemaVersion !== 1 || journal.status !== "active" || !equal(journal.approval,approval) ||
      !exact(approval,["schemaVersion","applicantUid","applicantEmail","role","departmentId",
        "inviter","createdAtMs","expiresAtMs","status","acceptedAtMs","approver","approvedAtMs"])) return false;
  const a = approval;
  if (a.schemaVersion !== 1 || a.status !== "approved" || a.role !== "admin" || a.departmentId !== null ||
      a.applicantUid !== actor.uid || a.applicantEmail !== actor.email || !actorOk(a.inviter) || !actorOk(a.approver)) return false;
  const ids = [actor.uid,a.inviter.uid,a.approver.uid];
  const emails = [actor.email,a.inviter.email,a.approver.email].map(e=>e.toLowerCase());
  const times = [a.createdAtMs,a.acceptedAtMs,a.approvedAtMs,journal.startedAtMs,journal.activatedAtMs];
  return new Set(ids).size === 3 && new Set(emails).size === 3 && times.every(positive) &&
    times.every((t,i)=>i===0 || t>=times[i-1]) && positive(a.expiresAtMs) &&
    a.expiresAtMs-a.createdAtMs <= 86400000 && journal.activatedAtMs<a.expiresAtMs &&
    a.expiresAtMs<=config.expiresAtMs && journal.activatedAtMs<=now && actor.authorizationVersion===1;
}
function createBootstrapAwareStaffLifecycle({auth,database,guard,publicKeys,clock=Date.now}) {
  if(!Array.isArray(publicKeys)||publicKeys.length!==2)throw new TypeError("Two trusted public keys required");
  const keys=publicKeys.map(k=>createPublicKey(k));
  if(keys.some(k=>k.asymmetricKeyType!=="ed25519")||keys[0].equals(keys[1]))throw new TypeError("Distinct Ed25519 keys required");
  const fingerprints=keys.map(k=>createHash("sha256").update(k.export({type:"spki",format:"der"})).digest("hex"));
  const adminGrant=(active,authorizationVersion=1)=>({role:"admin",active,departmentId:null,authorizationVersion});
  function validBootstrap(j,config,now){
    try{
      if(!exact(j,["schemaVersion","status","manifest","digest","signatures","signerFingerprints","startedAtMs","activatedAtMs"])||j.schemaVersion!==1||j.status!=="active")return false;
      const b=manifestBytes(j.manifest),m=j.manifest;
      if(!positive(j.startedAtMs)||!positive(j.activatedAtMs)||j.startedAtMs<m.issuedAtMs||j.activatedAtMs<j.startedAtMs||j.activatedAtMs>=m.expiresAtMs||j.activatedAtMs>now||m.expiresAtMs>config.expiresAtMs)return false;
      return j.digest===createHash("sha256").update(b).digest("hex")&&equal(j.signerFingerprints,fingerprints)&&Array.isArray(j.signatures)&&j.signatures.length===2&&j.signatures.every((sig,i)=>{
        if(typeof sig!=="string"||! /^[A-Za-z0-9_-]{86}$/.test(sig))return false;
        const raw=Buffer.from(sig,"base64url");return raw.length===64&&raw.toString("base64url")===sig&&verify(null,b,keys[i],raw);
      });
    }catch{return false;}
  }
  const bootstrapRef=()=>database.collection(BOOTSTRAP_COLLECTION).doc(BOOTSTRAP_ID);
  const revocationRef=uid=>{if(!isHostedUid(uid))fail("invalid-argument");return database.collection(REVOCATIONS).doc(uid);};
  async function readBootstrapState(uid,tx){
    const rows=await tx.getAll(bootstrapRef(),revocationRef(uid));
    if(!Array.isArray(rows)||rows.length!==2)fail("internal");
    return rows.map(s=>{if(s?.exists===false)return null;if(s?.exists!==true||typeof s.data!=="function")fail("internal");const v=s.data();if(!v||Object.getPrototypeOf(v)!==Object.prototype)fail("internal");return v;});
  }
  if (!["verifyIdToken","getUser","setCustomUserClaims","revokeRefreshTokens"].every(k=>typeof auth?.[k]==="function") ||
      !["collection","getAll","runTransaction"].every(k=>typeof database?.[k]==="function") ||
      typeof guard!=="function" || typeof clock!=="function") throw new TypeError("Missing staff SDK dependency.");
  function checked(config) {
    guard(config);
    const now=clock();
    if (config?.projectId!==PROJECT || !positive(now) || !positive(config.expiresAtMs) || now>=config.expiresAtMs) fail("failed-precondition");
    return now;
  }
  function ref(kind,uid) {
    if (!isHostedUid(uid) || !Object.hasOwn(COLLECTIONS,kind)) fail("invalid-argument");
    return database.collection(COLLECTIONS[kind]).doc(uid);
  }
  async function readMany(uid,kinds,tx) {
    const refs=kinds.map(k=>ref(k,uid));
    const rows=await (tx ? tx.getAll(...refs) : database.getAll(...refs));
    if (!Array.isArray(rows) || rows.length!==refs.length) fail("internal");
    return Object.fromEntries(kinds.map((k,i)=>{
      const s=rows[i]; if (s?.exists===false) return [k,null];
      if (s?.exists!==true || typeof s.data!=="function") fail("internal");
      const value=s.data(); if (!value || typeof value!=="object" || Array.isArray(value)) fail("internal");
      return [k,value];
    }));
  }
  const readAccountState=(uid,tx)=>readMany(uid,["officer","admin","competition"],tx);
  const readApproval=async(uid,tx)=>(await readMany(uid,["approval"],tx)).approval;
  const readActivation=async(uid,tx)=>(await readMany(uid,["activation"],tx)).activation;
  const readUser=uid=>auth.getUser(uid);
  function userMatches(user,actor) {
    return user?.uid===actor.uid && user.disabled===false && user.emailVerified===true && user.email===actor.email &&
      equal(user.customClaims,{role:"admin",authorizationVersion:actor.authorizationVersion});
  }
  async function verifyAdministrator(token,config) {
    checked(config);
    if (typeof token!=="string" || token.length>16384 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) fail("unauthenticated");
    let d,user;
    try { d=await auth.verifyIdToken(token,true); } catch(e) { fail(authErrors.has(e?.code)?"unauthenticated":"internal"); }
    if (!d || !isHostedUid(d.uid) || d.uid!==d.sub || d.aud!==PROJECT || d.iss!==`https://securetoken.google.com/${PROJECT}`) fail("unauthenticated");
    const actor={uid:d.uid,email:d.email,authorizationVersion:d.authorizationVersion};
    if (!actorOk(actor) || d.role!=="admin" || d.email_verified!==true) fail("permission-denied");
    try { user=await readUser(actor.uid); } catch(e) { fail(authErrors.has(e?.code)?"unauthenticated":"internal"); }
    const now=checked(config);
    if (!positive(d.exp) || d.exp<=Math.floor(now/1000) || !positive(d.auth_time) || d.auth_time>Math.floor(now/1000)) fail("unauthenticated");
    if (user?.tokensValidAfterTime!==undefined) {
      const cutoff=Date.parse(user.tokensValidAfterTime);
      if (!Number.isFinite(cutoff) || d.auth_time*1000<cutoff) fail("unauthenticated");
    }
    if (!userMatches(user,actor)) fail("permission-denied");
    return Object.freeze(actor);
  }
  async function authorizeAdministrator(actor,tx,config) {
    checked(config);
    if (!actorOk(actor) || !tx) return false;
    const user=await readUser(actor.uid);
    if (!userMatches(user,actor)) return false;
    const r=await readMany(actor.uid,["officer","admin","competition","approval","activation"],tx);
    if(r.officer!==null||r.competition!==null||!equal(r.admin,adminGrant(true))||actor.authorizationVersion!==1)return false;
    const [journal,revoked]=await readBootstrapState(actor.uid,tx);
    if(revoked!==null)return false;
    if(journal!==null&&!validBootstrap(journal,config,checked(config)))return false;
    const member=journal?.manifest.accounts.find(a=>a.uid===actor.uid);
    if(member)return member.email===actor.email&&r.approval===null&&r.activation===null;
    return provenance(r.activation,r.approval,actor,config,checked(config));
  }
  function distinctEmails(record) {
    const values=[record.applicantEmail,record.inviter?.email];
    if (record.approver!==null) values.push(record.approver?.email);
    if (!values.every(emailOk) || new Set(values.map(e=>e.toLowerCase())).size!==values.length) fail("permission-denied");
  }
  function writePair(uid,grant,journal,tx,create) {
    distinctEmails(journal.approval);
    if (!tx || !["admin","officer"].includes(grant.role)) fail("internal");
    const method=create?"create":"set";
    // Domain state machines have already performed all reads and exact checks.
    // Both records commit atomically; Auth writes remain outside the transaction.
    tx[method](ref(grant.role,uid),grant);
    tx[method](ref("activation",uid),journal);
  }
  const verifyCitizen=createVerifiedCitizenAdmission({guard:checked,verifyToken:(token,revoked)=>auth.verifyIdToken(token,revoked),readUser,readAccountState,clock});
  // Bind caller's token to each workflow invocation and reverify on each
  // transactional authorization of the caller, including SDK transaction retries.
  function dependencies(token) {
    let caller=null;
    return {guard:checked,clock,readUser,readAccountState,readApproval,readActivation,
      runTransaction:fn=>database.runTransaction(fn),
      verifyAdministrator:async(t,c)=>{caller=await verifyAdministrator(t,c);return caller;},
      authorizeAdministrator:async(actor,tx,c)=>{
        if (caller?.uid===actor?.uid && !equal(await verifyAdministrator(token,c),caller)) return false;
        return authorizeAdministrator(actor,tx,c);
      },
      verifyCitizen:async(t,c)=>{const a=await verifyCitizen(t,c);caller={uid:a.uid};return a;},
      createApproval:(uid,value,tx)=>{distinctEmails(value);tx.create(ref("approval",uid),value);},
      updateApproval:(uid,value,tx)=>{distinctEmails(value);tx.set(ref("approval",uid),value);},
      createInactiveGrant:(uid,grant,journal,tx)=>writePair(uid,grant,journal,tx,true),
      activateGrant:(uid,grant,journal,tx)=>writePair(uid,grant,journal,tx,false),
      revokeGrant:(uid,grant,journal,tx)=>writePair(uid,grant,journal,tx,false),
      setCustomClaims:(uid,claims)=>auth.setCustomUserClaims(uid,claims),
      revokeRefreshTokens:uid=>auth.revokeRefreshTokens(uid)};
  }
  // The bootstrap journal remains historical evidence; revocations are per UID.
  // Only a distinct, currently authorized admin can revoke a bootstrap grant.
  async function revokeBootstrap(token,input,config){
    try{
      checked(config);
      if(!exact(input,["applicantUid"])||!isHostedUid(input.applicantUid))fail("invalid-argument");
      const uid=input.applicantUid,actor=await verifyAdministrator(token,config);
      if(uid===actor.uid)fail("permission-denied");
      await database.runTransaction(async tx=>{
        if(!equal(await verifyAdministrator(token,config),actor)||!await authorizeAdministrator(actor,tx,config))fail("permission-denied");
        const r=await readMany(uid,["officer","admin","competition","approval","activation"],tx);
        const [journal,revoked]=await readBootstrapState(uid,tx);
        if(!validBootstrap(journal,config,checked(config))||[r.officer,r.competition,r.approval,r.activation].some(v=>v!==null))fail("failed-precondition");
        const member=journal.manifest.accounts.find(a=>a.uid===uid);
        if(!member||member.email.toLowerCase()===actor.email.toLowerCase())fail("permission-denied");
        if(revoked!==null){
          if(!equal(r.admin,adminGrant(false,2))||!exact(revoked,["schemaVersion","status","uid","email","digest","revokedAtMs","revokedBy"])||revoked.schemaVersion!==1||revoked.status!=="revoked"||revoked.uid!==uid||revoked.email!==member.email||revoked.digest!==journal.digest||!positive(revoked.revokedAtMs)||revoked.revokedAtMs<journal.activatedAtMs||revoked.revokedAtMs>checked(config)||!actorOk(revoked.revokedBy)||revoked.revokedBy.uid===uid||revoked.revokedBy.email.toLowerCase()===member.email.toLowerCase())fail("failed-precondition");
          return;
        }
        if(!equal(r.admin,adminGrant(true)))fail("failed-precondition");
        const revokedAtMs=checked(config);if(revokedAtMs<journal.activatedAtMs)fail("failed-precondition");
        tx.set(ref("admin",uid),adminGrant(false,2));
        tx.create(revocationRef(uid),{schemaVersion:1,status:"revoked",uid,email:member.email,digest:journal.digest,revokedAtMs,revokedBy:actor});
      });
      let tokenRevocationConfirmed=false;
      try{await auth.revokeRefreshTokens(uid);tokenRevocationConfirmed=true;}catch{/* fenced; safe revocation-only retry */}
      return Object.freeze({status:"revoked",authorizationVersion:2,tokenRevocationConfirmed});
    }catch(e){fail(["permission-denied","unauthenticated","invalid-argument","failed-precondition","already-exists","resource-exhausted"].includes(e?.code)?e.code:"internal");}
  }
  return Object.freeze({
    revokeBootstrap,
    invite:(token,input,config)=>createStaffApprovalWorkflow(dependencies(token)).invite(token,input,config),
    accept:(token,config)=>createStaffApprovalWorkflow(dependencies(token)).accept(token,config),
    approve:(token,input,config)=>createStaffApprovalWorkflow(dependencies(token)).approve(token,input,config),
    activate:(token,input,config)=>createStaffActivation(dependencies(token)).activate(token,input,config),
    revoke:(token,input,config)=>createStaffActivation(dependencies(token)).revoke(token,input,config),
  });
}
module.exports={createBootstrapAwareStaffLifecycle,BOOTSTRAP_REVOCATION_COLLECTION:REVOCATIONS};
