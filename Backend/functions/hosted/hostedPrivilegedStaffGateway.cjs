"use strict";

// Transport boundary only. The production adapter must supply all dependencies.
const {createHash,createPublicKey,verify} = require("node:crypto");
const {isDeepStrictEqual: equal} = require("node:util");
const {manifestBytes}=require("./hostedStaffBootstrap.cjs");
const {createBootstrapAwareStaffLifecycle}=require("./hostedStaffLifecycleV2.cjs");
const {accountCounterId}=require("./hostedPublicCitizenGateway.cjs");
const {isHostedUid, createVerifiedCitizenAdmission} = require("./hostedCitizenAdmission.cjs");
const {COLLECTION, GLOBAL_LIMIT, ACCOUNT_LIMIT} = require("./hostedQuota.cjs");
const {ENDPOINTS: LEGACY_ENDPOINTS} = require("./hostedGateway.cjs");
const OFFICER_ENDPOINTS=Object.freeze(["claimApplicationReview","getApplicationReviewEvidence","completeApplicationReview","listDepartmentApplications","getDepartmentAppointmentQueue","advanceAppointmentQueue"]);
const ADMIN_OPERATIONS=Object.freeze({inviteStaff:"invite",approveStaff:"approve",activateStaff:"activate",revokeStaff:"revoke",revokeBootstrapAdministrator:"revokeBootstrap"});
const ENDPOINTS=Object.freeze([...OFFICER_ENDPOINTS,...Object.keys(ADMIN_OPERATIONS),"acceptStaffInvitation","getStaffAccessContext"]);
const DEPARTMENTS=new Set(["department_immigration_emigration","department_registrar_general","department_motor_traffic"]);
const QUEUE_ENDPOINTS=new Set(["getDepartmentAppointmentQueue","advanceAppointmentQueue"]);
const REVIEW_ENDPOINTS=new Set(["claimApplicationReview","getApplicationReviewEvidence","completeApplicationReview"]);
if(!OFFICER_ENDPOINTS.every(n=>LEGACY_ENDPOINTS.includes(n)))throw new Error("Endpoint contract mismatch");
const MAX_REQUEST_BYTES = 512 * 1024;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const ERRORS = Object.freeze({
  "invalid-argument": [400, "INVALID_ARGUMENT", "Invalid request."],
  "unauthenticated": [401, "UNAUTHENTICATED", "Please sign in again."],
  "permission-denied": [403, "PERMISSION_DENIED", "Access denied."],
  "not-found": [404, "NOT_FOUND", "Resource unavailable."],
  "already-exists": [409, "ALREADY_EXISTS", "Resource already exists."],
  "aborted": [409, "ABORTED", "Operation conflict."],
  "failed-precondition": [400, "FAILED_PRECONDITION", "Operation unavailable."],
  "resource-exhausted": [429, "RESOURCE_EXHAUSTED", "Demonstration limit reached."],
  "deadline-exceeded": [504, "DEADLINE_EXCEEDED", "Request deadline exceeded."],
  "unavailable": [503, "UNAVAILABLE", "Service unavailable."],
  "data-loss": [500, "DATA_LOSS", "Evidence unavailable."],
  "internal": [500, "INTERNAL", "Unable to complete request."],
});
const fault = (code) => Object.assign(new Error(code), {code});
const reply = (status, value) => new Response(JSON.stringify(value), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  },
});
const failure = (code, override) => {
  const [status, label, message] = Object.hasOwn(ERRORS, code) ? ERRORS[code] : ERRORS.internal;
  return reply(override ?? status, {error: {status: label, message}});
};

async function readEnvelope(request) {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d{1,9}$/.test(length) || Number(length) > MAX_REQUEST_BYTES)) {
    throw fault("invalid-argument");
  }
  if (!request.body) throw fault("invalid-argument");
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw fault("invalid-argument");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  if (length !== null && Number(length) !== size) throw fault("invalid-argument");
  let envelope;
  try {
    envelope = JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(Buffer.concat(chunks)));
  } catch {
    throw fault("invalid-argument");
  }
  if (!envelope || Object.getPrototypeOf(envelope) !== Object.prototype ||
      Object.keys(envelope).length !== 1 || !Object.hasOwn(envelope, "data")) {
    throw fault("invalid-argument");
  }
  return envelope.data;
}

function readCount(snapshot, limit) {
  if (snapshot?.exists === false) return 0;
  if (snapshot?.exists !== true || typeof snapshot.data !== "function") throw fault("internal");
  const v = snapshot.data();
  if (!v || Object.getPrototypeOf(v) !== Object.prototype || Reflect.ownKeys(v).length !== 2 ||
      !Object.hasOwn(v,"schemaVersion") || !Object.hasOwn(v,"count") || v.schemaVersion !== 1 ||
      !Number.isSafeInteger(v.count) || v.count < 1 || v.count > limit) throw fault("internal");
  return v.count;
}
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
  if (a.schemaVersion !== 1 || a.status !== "approved" || a.role !== actor.role || (actor.role === "admin" ? a.departmentId !== null : typeof a.departmentId !== "string" || `department_${a.departmentId}` !== actor.departmentId) ||
      a.applicantUid !== actor.uid || a.applicantEmail !== actor.email || !actorOk(a.inviter) || !actorOk(a.approver)) return false;
  const ids = [actor.uid,a.inviter.uid,a.approver.uid];
  const emails = [actor.email,a.inviter.email,a.approver.email].map(e=>e.toLowerCase());
  const times = [a.createdAtMs,a.acceptedAtMs,a.approvedAtMs,journal.startedAtMs,journal.activatedAtMs];
  return new Set(ids).size === 3 && new Set(emails).size === 3 && times.every(positive) &&
    times.every((t,i)=>i===0 || t>=times[i-1]) && positive(a.expiresAtMs) &&
    a.expiresAtMs-a.createdAtMs <= 86400000 && journal.activatedAtMs<a.expiresAtMs &&
    a.expiresAtMs<=config.expiresAtMs && journal.activatedAtMs<=now && actor.authorizationVersion===1;
}
function createStaffIdentityAuthorizer({guard,auth,database,publicKeys,clock=Date.now}) {
  if (![guard,clock,auth?.verifyIdToken,auth?.getUser,database?.collection,database?.getAll].every(fn=>typeof fn==="function")) throw new TypeError("Missing identity dependency");
  if(!Array.isArray(publicKeys)||publicKeys.length!==2)throw new TypeError("Two trusted public keys required");
  const keys=publicKeys.map(k=>createPublicKey(k));
  if(keys.some(k=>k.asymmetricKeyType!=="ed25519")||keys[0].equals(keys[1]))throw new TypeError("Distinct Ed25519 keys required");
  const fingerprints=keys.map(k=>createHash("sha256").update(k.export({type:"spki",format:"der"})).digest("hex"));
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

  function checked(config) {
    guard(config);const now=clock();
    if(config?.projectId!==PROJECT||!positive(now)||!positive(config.expiresAtMs)||now>=config.expiresAtMs)fail("failed-precondition");
    return now;
  }
  async function records(uid,reader){
    const paths=["officers","administrators","competitionAccounts","hostedStaffApprovals","hostedStaffActivations","hostedStaffBootstrapRevocations"].map(c=>database.collection(c).doc(uid));
    paths.push(database.collection("hostedStaffBootstrap").doc("initial"));
    const snaps=await reader.getAll(...paths);
    if(!Array.isArray(snaps)||snaps.length!==paths.length)fail("internal");
    const [officer,admin,competition,approval,activation,revoked,bootstrap]=snaps.map(s=>{
      if(s?.exists===false)return null;
      if(s?.exists!==true||typeof s.data!=="function")fail("internal");
      const v=s.data();if(!v||Object.getPrototypeOf(v)!==Object.prototype)fail("internal");return v;
    });return {officer,admin,competition,approval,activation,revoked,bootstrap};
  }
  async function citizen(raw,config,reader){
    const a=await createVerifiedCitizenAdmission({guard:checked,clock,verifyToken:(t,r)=>auth.verifyIdToken(t,r),readUser:u=>auth.getUser(u),readAccountState:u=>records(u,reader)})(raw,config);
    return Object.freeze({uid:a.uid,role:"citizen",departmentId:null,authorizationVersion:null,token:a.token});
  }
  async function staff(raw,config,reader){
    checked(config);let d,u;
    try{d=await auth.verifyIdToken(raw,true);}catch(e){fail(authErrors.has(e?.code)?"unauthenticated":"internal");}
    if(!d||!isHostedUid(d.uid)||d.uid!==d.sub||d.aud!==PROJECT||d.iss!==`https://securetoken.google.com/${PROJECT}`)fail("unauthenticated");
    if(!["admin","officer"].includes(d.role)||d.authorizationVersion!==1||d.email_verified!==true||!emailOk(d.email))fail("permission-denied");
    try{u=await auth.getUser(d.uid);}catch(e){fail(authErrors.has(e?.code)?"unauthenticated":"internal");}
    const now=checked(config);
    if(!positive(d.exp)||d.exp<=Math.floor(now/1000)||!positive(d.auth_time)||d.auth_time>Math.floor(now/1000))fail("unauthenticated");
    if(!u||u.uid!==d.uid||u.disabled!==false)fail("unauthenticated");
    if(u.emailVerified!==true||u.email!==d.email||!equal(u.customClaims,{role:d.role,authorizationVersion:1}))fail("permission-denied");
    if(u.tokensValidAfterTime!==undefined){const cutoff=Date.parse(u.tokensValidAfterTime);if(!Number.isFinite(cutoff)||d.auth_time*1000<cutoff)fail("unauthenticated");}
    const r=await records(d.uid,reader),grant=d.role==="admin"?r.admin:r.officer;
    if(r.competition!==null||r.revoked!==null||(d.role==="admin"?r.officer:r.admin)!==null||!exact(grant,["role","active","departmentId","authorizationVersion"])||grant.active!==true||grant.role!==d.role||grant.authorizationVersion!==1||(d.role==="admin"?grant.departmentId!==null:!DEPARTMENTS.has(grant.departmentId)))fail("permission-denied");
    const after=checked(config);if(d.exp<=Math.floor(after/1000))fail("unauthenticated");
    if(r.bootstrap!==null&&!validBootstrap(r.bootstrap,config,after))fail("permission-denied");
    const member=r.bootstrap?.manifest.accounts.find(a=>a.uid===d.uid);
    const actor={uid:d.uid,email:d.email,authorizationVersion:1,role:d.role,departmentId:grant.departmentId};
    if(member){if(d.role!=="admin"||member.email!==d.email||r.approval!==null||r.activation!==null)fail("permission-denied");}
    else if(!provenance(r.activation,r.approval,actor,config,after))fail("permission-denied");
    return Object.freeze({uid:d.uid,role:d.role,departmentId:grant.departmentId,authorizationVersion:1,token:Object.freeze({...d})});
  }
  return Object.freeze({staff,citizen});
}
function createPrivilegedStaffGateway({configuration,guard,auth,database,publicKeys,invokeOfficer,clock=Date.now}) {
  if (![configuration,guard,invokeOfficer,clock,auth?.verifyIdToken,auth?.getUser,auth?.setCustomUserClaims,auth?.revokeRefreshTokens,database?.collection,database?.getAll,database?.runTransaction].every(fn=>typeof fn==="function")) throw new TypeError("Missing staff gateway dependency");
  const lifecycle=createBootstrapAwareStaffLifecycle({auth,database,guard,publicKeys,clock});
  const {staff,citizen}=createStaffIdentityAuthorizer({guard,auth,database,publicKeys,clock});
  function checked(config) {
    guard(config);const now=clock();
    if(config?.projectId!==PROJECT||!positive(now)||!positive(config.expiresAtMs)||now>=config.expiresAtMs)fail("failed-precondition");
    return now;
  }
  async function admit(raw,config,reader,endpoint,data){
    const a=endpoint==="acceptStaffInvitation"?await citizen(raw,config,reader):await staff(raw,config,reader);
    if(!exact(data,Object.keys(data??{})))fail("invalid-argument");
    if(Object.hasOwn(ADMIN_OPERATIONS,endpoint)&&a.role!=="admin")fail("permission-denied");
    if(OFFICER_ENDPOINTS.includes(endpoint)&&a.role!=="officer")fail("permission-denied");
    if((endpoint==="acceptStaffInvitation"||endpoint==="getStaffAccessContext")&&Object.keys(data).length!==0)fail("invalid-argument");
    if(QUEUE_ENDPOINTS.has(endpoint)&&a.departmentId!=="department_immigration_emigration")fail("permission-denied");
    // Department and identity fields are always derived from the grant, not request data.
    if(OFFICER_ENDPOINTS.includes(endpoint)&&["uid","ownerUid","role","authorizationVersion","departmentId","auth","token"].some(k=>Object.hasOwn(data,k)))fail("invalid-argument");
    if(REVIEW_ENDPOINTS.has(endpoint)){
      if(typeof data.applicationId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.applicationId))fail("invalid-argument");
      const s=await reader.getAll(database.collection("applications").doc(data.applicationId));
      if(!Array.isArray(s)||s.length!==1||![true,false].includes(s[0]?.exists))fail("internal");
      if(!s[0].exists||typeof s[0].data!=="function"||s[0].data()?.departmentId!==a.departmentId)fail("not-found");
    }
    checked(config);return a;
  }
  function sameIdentity(a,b){
    if(a.uid!==b.uid||a.role!==b.role||a.departmentId!==b.departmentId||a.authorizationVersion!==b.authorizationVersion||a.token.email!==b.token.email||a.token.auth_time!==b.token.auth_time||a.token.exp!==b.token.exp)fail("permission-denied");
  }
  async function reserve(raw,initial,endpoint,config,data){
    const c=database.collection(COLLECTION),global=c.doc("global"),account=c.doc(accountCounterId(initial.uid));
    return database.runTransaction(async tx=>{
      sameIdentity(initial,await admit(raw,config,tx,endpoint,data));
      const rows=await tx.getAll(global,account);if(!Array.isArray(rows)||rows.length!==2)fail("internal");
      const [g,a]=rows,gc=readCount(g,GLOBAL_LIMIT),ac=readCount(a,ACCOUNT_LIMIT);if(ac>gc)fail("internal");
      sameIdentity(initial,await admit(raw,config,tx,endpoint,data));checked(config);
      if(gc>=GLOBAL_LIMIT||ac>=ACCOUNT_LIMIT)return false;
      for(const [ref,s,count] of [[global,g,gc],[account,a,ac]]){const next={schemaVersion:1,count:count+1};if(s.exists)tx.set(ref,next);else tx.create(ref,next);}
      return true;
    });
  }
  return async function gateway(request) {
    try {
      const supplied = configuration();
      const config = supplied && Object.freeze({...supplied});
      if (!config || config.projectId !== "harimaga-ai-2026" ||
          typeof config.origin !== "string" || !Number.isSafeInteger(config.expiresAtMs) ||
          config.expiresAtMs <= clock()) throw fault("failed-precondition");
      const allowed = new URL(config.origin);
      if (allowed.origin !== config.origin || allowed.protocol !== "https:" ||
          !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(allowed.hostname) ||
          allowed.port || allowed.username || allowed.password) throw fault("failed-precondition");
      const url = new URL(request.url);
      if (url.origin !== config.origin || request.headers.get("origin") !== config.origin) {
        throw fault("permission-denied");
      }
      const match = /^\/api\/staff\/([A-Za-z]+)$/.exec(url.pathname);
      if (url.search || url.hash || !match || !ENDPOINTS.includes(match[1])) {
        throw fault("not-found");
      }
      if (request.method !== "POST") return failure("invalid-argument", 405);
      const contentType = request.headers.get("content-type") ?? "";
      if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(contentType) ||
          request.headers.has("content-encoding")) throw fault("invalid-argument");
      const header = request.headers.get("authorization") ?? "";
      const bearer = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
      if (header.length > 16384 || !bearer || bearer[0] !== header) throw fault("unauthenticated");
      const data = await readEnvelope(request);
      const initial = await admit(bearer[1], config, database, match[1], data);
      if (await reserve(bearer[1], initial, match[1], config, data) !== true) throw fault("resource-exhausted");
      // Never refund reservations. Revalidate immediately before dispatch; the
      // actual callable must also enforce ownership and transactional authorization.
      const identity = await admit(bearer[1], config, database, match[1], data);
      sameIdentity(initial,identity);
      let result;
      const endpoint=match[1];
      if(endpoint==="acceptStaffInvitation")result=await lifecycle.accept(bearer[1],config);
      else if(Object.hasOwn(ADMIN_OPERATIONS,endpoint))result=await lifecycle[ADMIN_OPERATIONS[endpoint]](bearer[1],data,config);
      else if(endpoint==="getStaffAccessContext")result={uid:identity.uid,role:identity.role,departmentId:identity.departmentId,authorizationVersion:identity.authorizationVersion};
      else {
        // The real callable must independently check resource scope, locks and live grant
        // inside its own transaction. This gateway does not authorize the mutation itself.
        result=await invokeOfficer(endpoint,{data,auth:identity,authorization:header,origin:config.origin});
        // Do not disclose evidence or other results after loss of authorization.
        sameIdentity(identity,await admit(bearer[1],config,database,endpoint,data));
      }
      const encoded = JSON.stringify({result});
      if (result === undefined || Buffer.byteLength(encoded, "utf8") > MAX_RESPONSE_BYTES) {
        throw fault("internal");
      }
      return new Response(encoded, {status: 200, headers: {
        "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
      }});
    } catch (error) {
      // Never reflect a provider message, stack trace, token or error details.
      return failure(typeof error?.code === "string" ? error.code : "internal");
    }
  };
}
module.exports={createPrivilegedStaffGateway,createStaffIdentityAuthorizer,ENDPOINTS,OFFICER_ENDPOINTS,ADMIN_OPERATIONS};
