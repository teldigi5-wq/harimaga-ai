"use strict";

// Server-only activation saga. All provider dependencies are injected.
const {isDeepStrictEqual} = require("node:util");
const {isHostedUid} = require("./hostedCitizenAdmission.cjs");
const PROJECT = "harimaga-ai-2026";
const MAX_INVITATION_MS = 24 * 60 * 60 * 1000;
const DEPARTMENTS = new Set(["immigration_emigration", "registrar_general", "motor_traffic"]);
const fail = code => { throw Object.assign(new Error(code), {code}); };
const emailOk = value => typeof value === "string" && value.length <= 320 &&
  /^[^\s@]+@[^\s@]+$/.exec(value)?.[0] === value;
const timeOk = n => Number.isSafeInteger(n) && n > 0;
const versionOk = n => Number.isSafeInteger(n) && n > 0;
const roleOk = (role, departmentId) => role === "admin" ? departmentId === null :
  role === "officer" && DEPARTMENTS.has(departmentId);
function exact(value, keys) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Reflect.ownKeys(value).length !== keys.length) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  return keys.every(k => Object.hasOwn(descriptors, k) &&
    Object.hasOwn(descriptors[k], "value") && descriptors[k].enumerable);
}
const actorKeys = ["uid", "email", "authorizationVersion"];
const recordKeys = ["schemaVersion", "applicantUid", "applicantEmail", "role", "departmentId",
  "inviter", "createdAtMs", "expiresAtMs", "status", "acceptedAtMs", "approver", "approvedAtMs"];
function adminShape(actor) {
  return exact(actor, actorKeys) && isHostedUid(actor.uid) && emailOk(actor.email) &&
    versionOk(actor.authorizationVersion);
}
function validRecord(record, uid, config) {
  if (!exact(record, recordKeys) || record.schemaVersion !== 1 ||
      record.applicantUid !== uid || !isHostedUid(uid) || !emailOk(record.applicantEmail) ||
      !roleOk(record.role, record.departmentId) || !adminShape(record.inviter) ||
      record.inviter.uid === uid || record.inviter.email === record.applicantEmail ||
      !timeOk(record.createdAtMs) || !timeOk(record.expiresAtMs) ||
      record.expiresAtMs <= record.createdAtMs ||
      record.expiresAtMs - record.createdAtMs > MAX_INVITATION_MS ||
      record.expiresAtMs > config.expiresAtMs) return false;
  if (record.status === "invited") return record.acceptedAtMs === null &&
    record.approver === null && record.approvedAtMs === null;
  if (!timeOk(record.acceptedAtMs) || record.acceptedAtMs < record.createdAtMs ||
      record.acceptedAtMs >= record.expiresAtMs) return false;
  if (record.status === "accepted") return record.approver === null && record.approvedAtMs === null;
  return record.status === "approved" && adminShape(record.approver) &&
    record.approver.uid !== uid && record.approver.uid !== record.inviter.uid &&
    record.approver.email !== record.applicantEmail && record.approver.email !== record.inviter.email &&
    timeOk(record.approvedAtMs) && record.approvedAtMs >= record.acceptedAtMs &&
    record.approvedAtMs < record.expiresAtMs;
}

// Store reads return null for missing records. All store writes must be
// transactional and atomic, never perform Auth writes inside the transaction.
// Authorize administrators against current Auth state, active staff record,
// and independently verified approval/bootstrap provenance.
function createStaffActivation({guard, verifyAdministrator, authorizeAdministrator,
  readUser, readAccountState, readApproval, readActivation, runTransaction,
  createInactiveGrant, activateGrant, revokeGrant, setCustomClaims,
  revokeRefreshTokens, clock = Date.now}) {
  for (const fn of [guard, verifyAdministrator, authorizeAdministrator, readUser,
    readAccountState, readApproval, readActivation, runTransaction, createInactiveGrant,
    activateGrant, revokeGrant, setCustomClaims, revokeRefreshTokens, clock]) {
    if (typeof fn !== "function") throw new TypeError("Missing activation dependency.");
  }
  function now(config) {
    guard(config);
    const time = clock();
    if (config?.projectId !== PROJECT || !timeOk(time) || !timeOk(config.expiresAtMs) ||
        time >= config.expiresAtMs) fail("failed-precondition");
    return time;
  }
  async function safe(fn) {
    try {return await fn();} catch (e) {
      const codes = ["permission-denied", "unauthenticated", "invalid-argument",
        "failed-precondition", "already-exists", "resource-exhausted"];
      fail(codes.includes(e?.code) ? e.code : "internal");
    }
  }
  async function actorFor(token, input, config) {
    now(config);
    if (!exact(input,["applicantUid"]) || !isHostedUid(input.applicantUid)) fail("invalid-argument");
    const actor = await verifyAdministrator(token, config);
    if (!adminShape(actor) || actor.uid === input.applicantUid) fail("permission-denied");
    return Object.freeze({...actor});
  }
  async function requireAdmin(actor, tx, config) {
    if (await authorizeAdministrator(actor, tx, config) !== true) fail("permission-denied");
  }
  async function approval(uid, tx, config) {
    const record = await readApproval(uid, tx);
    const time = now(config);
    if (!validRecord(record, uid, config) || record.status !== "approved" ||
        record.approvedAtMs > time || time >= record.expiresAtMs) fail("failed-precondition");
    return record;
  }
  function grantFor(record, active, version = 1) {
    return {role:record.role, active, departmentId:record.role === "admin" ? null :
      `department_${record.departmentId}`, authorizationVersion:version};
  }
  function claimsFor(record) {return {role:record.role, authorizationVersion:1};}
  async function candidate(record, privileged) {
    const user = await readUser(record.applicantUid);
    if (!user || user.uid !== record.applicantUid || user.disabled !== false ||
        user.emailVerified !== true || user.email !== record.applicantEmail) fail("permission-denied");
    const claims = user.customClaims === undefined ? {} : user.customClaims;
    if (privileged ? !isDeepStrictEqual(claims, claimsFor(record)) :
      (!isDeepStrictEqual(claims,{}) && !isDeepStrictEqual(claims,{role:"citizen"}))) fail("permission-denied");
  }
  function matchesGrant(state, record, active, version = 1) {
    if (!state || state.competition !== null) return false;
    const expected = grantFor(record, active, version);
    return record.role === "admin" ? state.officer === null && isDeepStrictEqual(state.admin,expected) :
      state.admin === null && isDeepStrictEqual(state.officer,expected);
  }
  function emptyState(state) {
    return state && state.admin === null && state.officer === null && state.competition === null;
  }
  return Object.freeze({
    activate: (token,input,config) => safe(async () => {
      const actor = await actorFor(token,input,config);
      const uid = input.applicantUid;
      const staged = await runTransaction(async tx => {
        const record = await approval(uid,tx,config);
        if (!isDeepStrictEqual(actor,record.approver)) fail("permission-denied");
        await requireAdmin(actor,tx,config);
        await requireAdmin(record.inviter,tx,config);
        if (await readActivation(uid,tx) !== null) fail("already-exists");
        if (!emptyState(await readAccountState(uid,tx))) fail("permission-denied");
        await candidate(record,false);
        const startedAtMs = now(config);
        if (startedAtMs < record.approvedAtMs || startedAtMs >= record.expiresAtMs) fail("failed-precondition");
        const journal = {schemaVersion:1,status:"pending",approval:record,startedAtMs};
        await createInactiveGrant(uid,grantFor(record,false),journal,tx);
        return journal;
      });
      // An ambiguous external write or process crash leaves the grant inactive.
      // Never retry automatically or overwrite an existing pending journal.
      now(config);
      await candidate(staged.approval,false);
      await setCustomClaims(uid,claimsFor(staged.approval));
      await revokeRefreshTokens(uid);
      return runTransaction(async tx => {
        const record = await approval(uid,tx,config);
        if (!isDeepStrictEqual(record,staged.approval) ||
            !isDeepStrictEqual(await readActivation(uid,tx),staged) ||
            !matchesGrant(await readAccountState(uid,tx),record,false)) fail("failed-precondition");
        await requireAdmin(record.approver,tx,config);
        await requireAdmin(record.inviter,tx,config);
        await candidate(record,true);
        const activatedAtMs = now(config);
        if (activatedAtMs < staged.startedAtMs || activatedAtMs >= record.expiresAtMs) fail("failed-precondition");
        await activateGrant(uid,grantFor(record,true),{...staged,status:"active",activatedAtMs},tx);
        return Object.freeze({status:"active",role:record.role,departmentId:grantFor(record,true).departmentId,
          authorizationVersion:1,requiresFreshSignIn:true});
      });
    }),
    revoke: (token,input,config) => safe(async () => {
      const actor = await actorFor(token,input,config);
      const uid = input.applicantUid;
      await runTransaction(async tx => {
        await requireAdmin(actor,tx,config);
        const journal = await readActivation(uid,tx);
        const record = journal?.approval;
        if (!validRecord(record,uid,config) || record.status !== "approved" ||
            actor.email === record.applicantEmail || journal.schemaVersion !== 1 ||
            !timeOk(journal.startedAtMs) || journal.startedAtMs < record.approvedAtMs ||
            journal.startedAtMs >= record.expiresAtMs ||
            (journal.status !== "pending" && journal.status !== "active") ||
            !exact(journal,journal.status === "active" ?
              ["schemaVersion","status","approval","startedAtMs","activatedAtMs"] :
              ["schemaVersion","status","approval","startedAtMs"]) ||
            (journal.status === "active" && (!timeOk(journal.activatedAtMs) ||
              journal.activatedAtMs < journal.startedAtMs || journal.activatedAtMs >= record.expiresAtMs)) ||
            !matchesGrant(await readAccountState(uid,tx),record,journal.status === "active")) fail("failed-precondition");
        const revokedAtMs = now(config);
        if (revokedAtMs < (journal.activatedAtMs ?? journal.startedAtMs)) fail("failed-precondition");
        await revokeGrant(uid,grantFor(record,false,2),{...journal,status:"revoked",revokedAtMs,revokedBy:actor},tx);
      });
      // The server-side inactive record is authoritative even if token revocation fails.
      let tokenRevocationConfirmed = false;
      try { await revokeRefreshTokens(uid); tokenRevocationConfirmed = true; } catch { /* maintenance required */ }
      return Object.freeze({status:"revoked",authorizationVersion:2,tokenRevocationConfirmed});
    }),
  });
}
module.exports = {createStaffActivation};
