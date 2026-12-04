"use strict";

// Server-only SDK adapter. No routes, credentials, user creation or bootstrap.
const {isDeepStrictEqual: equal} = require("node:util");
const {isHostedUid, createVerifiedCitizenAdmission} = require("./hostedCitizenAdmission.cjs");
const {createStaffApprovalWorkflow} = require("./hostedStaffApproval.cjs");
const {createStaffActivation} = require("./hostedStaffActivation.cjs");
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
function createFirebaseStaffLifecycle({auth,database,guard,clock=Date.now}) {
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
    return r.officer===null && r.competition===null && equal(r.admin,{role:"admin",active:true,
      departmentId:null,authorizationVersion:actor.authorizationVersion}) &&
      provenance(r.activation,r.approval,actor,config,checked(config));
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
  return Object.freeze({
    invite:(token,input,config)=>createStaffApprovalWorkflow(dependencies(token)).invite(token,input,config),
    accept:(token,config)=>createStaffApprovalWorkflow(dependencies(token)).accept(token,config),
    approve:(token,input,config)=>createStaffApprovalWorkflow(dependencies(token)).approve(token,input,config),
    activate:(token,input,config)=>createStaffActivation(dependencies(token)).activate(token,input,config),
    revoke:(token,input,config)=>createStaffActivation(dependencies(token)).revoke(token,input,config),
  });
}
function createProductionStaffLifecycle() {
  const {requireHostedRuntime}=require("../lib/security/runtimeMode.js");
  requireHostedRuntime();
  const {getApp}=require("firebase-admin/app");
  const {getAuth}=require("firebase-admin/auth");
  const {getFirestore}=require("firebase-admin/firestore");
  const app=getApp();
  if (app.options.projectId!==PROJECT) fail("failed-precondition");
  return createFirebaseStaffLifecycle({auth:getAuth(app),database:getFirestore(app),guard(config){
    const current=requireHostedRuntime();
    if (!config || current.projectId!==config.projectId || current.origin!==config.origin ||
        current.expiresAtMs!==config.expiresAtMs) fail("failed-precondition");
  }});
}
module.exports={createFirebaseStaffLifecycle,createProductionStaffLifecycle,COLLECTIONS};
