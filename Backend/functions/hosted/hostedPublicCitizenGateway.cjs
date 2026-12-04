"use strict";

// Transport boundary only. The production adapter must supply all dependencies.
const {createHash} = require("node:crypto");
const {isHostedUid, createVerifiedCitizenAdmission} = require("./hostedCitizenAdmission.cjs");
const {COLLECTION, GLOBAL_LIMIT, ACCOUNT_LIMIT} = require("./hostedQuota.cjs");
const {ENDPOINTS: LEGACY_ENDPOINTS} = require("./hostedGateway.cjs");
const ENDPOINTS = Object.freeze([
  "verifyBackendAccess", "getAccessContext", "createAssessment", "listServices",
  "getServiceCategories", "getServiceRequirements", "evaluateServiceRequirements",
  "uploadDocument", "replaceDocument", "getDocument", "verifyDocumentConsistency",
  "assessApplicationReadiness", "submitApplication", "listMyApplications",
  "getMyApplicationStatus", "getMyApplicationNotifications", "listAppointmentSlots",
  "reserveAppointment", "getMyAppointment", "cancelAppointment", "getMyAppointmentQueue",
]);
if (!ENDPOINTS.every(name => LEGACY_ENDPOINTS.includes(name))) throw new Error("Endpoint contract mismatch");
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

// Existing competition accounts retain their exact counter IDs. The colon prefix
// cannot collide with an admitted Firebase UID or the legacy global document.
function accountCounterId(uid) {
  if (!isHostedUid(uid)) throw fault("permission-denied");
  return /^competition-[a-z0-9-]{1,80}$/.test(uid) ? uid :
    "public:" + createHash("sha256").update(uid, "utf8").digest("hex");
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
// SDKs and configuration must be supplied by trusted server composition only.
// No public route, initialization, or actual Firebase access occurs on import.
function createPublicCitizenGateway({configuration, guard, auth, database, invoke}) {
  if (![configuration,guard,invoke,auth?.verifyIdToken,auth?.getUser,
    database?.collection,database?.getAll,database?.runTransaction].every(fn=>typeof fn === "function")) {
    throw new TypeError("Missing public gateway dependency");
  }
  function admit(token, config, reader) {
    return createVerifiedCitizenAdmission({guard,
      verifyToken: (raw, revoked) => auth.verifyIdToken(raw, revoked),
      readUser: uid => auth.getUser(uid),
      async readAccountState(uid) {
        const refs = ["officers","administrators","competitionAccounts"].map(c=>database.collection(c).doc(uid));
        const snapshots = await reader.getAll(...refs);
        if (!Array.isArray(snapshots) || snapshots.length !== 3) throw fault("internal");
        const [officer,admin,competition] = snapshots.map(s=>{
          if (s?.exists === false) return null;
          if (s?.exists !== true || typeof s.data !== "function") throw fault("internal");
          const value=s.data();
          if (!value || Object.getPrototypeOf(value)!==Object.prototype) throw fault("internal");
          return value;
        });
        return {officer,admin,competition};
      }
    })(token,config);
  }
  function sameIdentity(a,b) {
    if (a.uid !== b.uid || a.token.email !== b.token.email || a.token.auth_time !== b.token.auth_time ||
        a.token.exp !== b.token.exp || a.token.role !== b.token.role) throw fault("permission-denied");
  }
  async function reserve(raw, initial, endpoint, config) {
    if (!ENDPOINTS.includes(endpoint)) throw fault("permission-denied");
    const c=database.collection(COLLECTION), global=c.doc("global"), account=c.doc(accountCounterId(initial.uid));
    return database.runTransaction(async tx=>{
      const identity=await admit(raw,config,tx);
      sameIdentity(initial,identity);
      const snapshots=await tx.getAll(global,account);
      if (!Array.isArray(snapshots) || snapshots.length!==2) throw fault("internal");
      const [g,a]=snapshots, gc=readCount(g,GLOBAL_LIMIT), ac=readCount(a,ACCOUNT_LIMIT);
      if (ac>gc) throw fault("internal");
      // Recheck expiry and current Auth state after the counter reads, before writing.
      sameIdentity(initial,await admit(raw,config,tx));
      guard(config);
      if (gc>=GLOBAL_LIMIT || ac>=ACCOUNT_LIMIT) return false;
      for (const [ref,snapshot,count] of [[global,g,gc],[account,a,ac]]) {
        const next={schemaVersion:1,count:count+1};
        if (snapshot.exists) tx.set(ref,next); else tx.create(ref,next);
      }
      return true;
    });
  }
  return async function gateway(request) {
    try {
      const supplied = configuration();
      const config = supplied && Object.freeze({...supplied});
      if (!config || config.projectId !== "harimaga-ai-2026" ||
          typeof config.origin !== "string" || !Number.isSafeInteger(config.expiresAtMs) ||
          config.expiresAtMs <= Date.now()) throw fault("failed-precondition");
      const allowed = new URL(config.origin);
      if (allowed.origin !== config.origin || allowed.protocol !== "https:" ||
          !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(allowed.hostname) ||
          allowed.port || allowed.username || allowed.password) throw fault("failed-precondition");
      const url = new URL(request.url);
      if (url.origin !== config.origin || request.headers.get("origin") !== config.origin) {
        throw fault("permission-denied");
      }
      const match = /^\/api\/call\/([A-Za-z]+)$/.exec(url.pathname);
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
      const initial = await admit(bearer[1], config, database);
      if (await reserve(bearer[1], initial, match[1], config) !== true) throw fault("resource-exhausted");
      // Never refund reservations. Revalidate immediately before dispatch; the
      // actual callable must also enforce ownership and transactional authorization.
      const identity = await admit(bearer[1], config, database);
      sameIdentity(initial,identity);
      const result = await invoke(match[1], {data, auth:identity, authorization:header, origin:config.origin});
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
module.exports = {createPublicCitizenGateway, ENDPOINTS, accountCounterId};
