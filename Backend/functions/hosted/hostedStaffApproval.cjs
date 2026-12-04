"use strict";

// Server-only approval state machine. No Firebase role mutations or HTTP route.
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

// Trusted dependency contracts:
// verifyAdministrator: verifies fresh/revocation-checked token and verified email,
// returns exact {uid,email,authorizationVersion} only for an administrator.
// authorizeAdministrator: rechecks current Auth user AND independently authorized
// admin grant (including bootstrap provenance) in the supplied transaction.
// verifyCitizen: existing verified-email admission adapter, returning {uid,token}.
// readUser: current Firebase Admin user; readAccountState: transactionally read
// {officer,admin,competition} (null for missing records).
// Store operations must be transactional; create must fail if already present.
function createStaffApprovalWorkflow({guard, verifyAdministrator, authorizeAdministrator,
  verifyCitizen, readUser, readAccountState, runTransaction, readApproval, createApproval,
  updateApproval, clock = Date.now}) {
  for (const fn of [guard, verifyAdministrator, authorizeAdministrator, verifyCitizen,
    readUser, readAccountState, runTransaction, readApproval, createApproval, updateApproval, clock]) {
    if (typeof fn !== "function") throw new TypeError("Missing staff approval dependency.");
  }
  function now(config) {
    guard(config);
    const value = clock();
    if (config?.projectId !== PROJECT || !timeOk(value) || !timeOk(config.expiresAtMs) ||
        value >= config.expiresAtMs) fail("failed-precondition");
    return value;
  }
  async function admin(token, config) {
    now(config);
    const actor = await verifyAdministrator(token, config);
    if (!adminShape(actor)) fail("permission-denied");
    return Object.freeze({...actor});
  }
  async function requireAdmin(actor, tx, config) {
    if (await authorizeAdministrator(actor, tx, config) !== true) fail("permission-denied");
  }
  async function candidate(uid, email, tx, config) {
    const user = await readUser(uid);
    if (!user || user.uid !== uid || user.disabled !== false || user.emailVerified !== true ||
        !emailOk(user.email) || (email !== null && user.email !== email)) fail("permission-denied");
    const claims = user.customClaims === undefined ? {} : user.customClaims;
    if (!claims || (claims.role !== undefined && claims.role !== "citizen") ||
        claims.authorizationVersion !== undefined) fail("permission-denied");
    const records = await readAccountState(uid, tx);
    // Staff records, including inactive ones, must never be overwritten by this workflow.
    // Legacy competition accounts are deliberately excluded from elevation.
    if (!records || records.officer !== null || records.admin !== null ||
        records.competition !== null) fail("permission-denied");
    now(config);
    return user.email;
  }
  async function pending(uid, tx, config, expected) {
    const record = await readApproval(uid, tx);
    if (!validRecord(record, uid, config)) fail("failed-precondition");
    const current = now(config);
    if (record.createdAtMs > current || record.expiresAtMs <= current ||
        (record.acceptedAtMs !== null && record.acceptedAtMs > current) ||
        record.status !== expected) fail("failed-precondition");
    return record;
  }
  // Only sanitized domain errors cross the adapter boundary.
  async function safe(action) {
    try { return await action(); }
    catch (error) {
      const codes = new Set(["permission-denied", "unauthenticated", "invalid-argument",
        "failed-precondition", "already-exists", "resource-exhausted"]);
      fail(codes.has(error?.code) ? error.code : "internal");
    }
  }
  function result(record) {
    return Object.freeze({status: record.status, role: record.role,
      departmentId: record.departmentId, expiresAtMs: record.expiresAtMs,
      privilegesGranted: false});
  }
  return Object.freeze({
    invite: (token, input, config) => safe(async () => {
      const actor = await admin(token, config);
      if (!exact(input, ["applicantUid", "role", "departmentId"]) ||
          !isHostedUid(input.applicantUid) || !roleOk(input.role, input.departmentId)) fail("invalid-argument");
      const {applicantUid, role, departmentId} = input;
      if (actor.uid === applicantUid) fail("permission-denied");
      return runTransaction(async tx => {
        await requireAdmin(actor, tx, config);
        if (await readApproval(applicantUid, tx) !== null) fail("already-exists");
        const applicantEmail = await candidate(applicantUid, null, tx, config);
        if (applicantEmail === actor.email) fail("permission-denied");
        const createdAtMs = now(config);
        const record = {schemaVersion:1, applicantUid, applicantEmail, role, departmentId,
          inviter:actor, createdAtMs, expiresAtMs:Math.min(createdAtMs + MAX_INVITATION_MS, config.expiresAtMs),
          status:"invited", acceptedAtMs:null, approver:null, approvedAtMs:null};
        await createApproval(applicantUid, record, tx);
        return result(record);
      });
    }),
    accept: (token, config) => safe(async () => {
      now(config);
      const actor = await verifyCitizen(token, config);
      if (!isHostedUid(actor?.uid) || actor.token?.uid !== actor.uid ||
          actor.token?.email_verified !== true || !emailOk(actor.token.email)) fail("permission-denied");
      const uid = actor.uid, email = actor.token.email;
      return runTransaction(async tx => {
        const record = await pending(uid, tx, config, "invited");
        if (record.applicantEmail !== email) fail("permission-denied");
        await requireAdmin(record.inviter, tx, config);
        await candidate(uid, email, tx, config);
        const acceptedAtMs = now(config);
        if (acceptedAtMs >= record.expiresAtMs || acceptedAtMs < record.createdAtMs) fail("failed-precondition");
        const next = {...record,status:"accepted",acceptedAtMs};
        await updateApproval(uid, next, tx);
        return result(next);
      });
    }),
    approve: (token, input, config) => safe(async () => {
      const actor = await admin(token, config);
      if (!exact(input,["applicantUid"]) || !isHostedUid(input.applicantUid)) fail("invalid-argument");
      const uid = input.applicantUid;
      if (actor.uid === uid) fail("permission-denied");
      return runTransaction(async tx => {
        const record = await pending(uid, tx, config, "accepted");
        if (actor.uid === record.inviter.uid || actor.email === record.inviter.email ||
            actor.email === record.applicantEmail) fail("permission-denied");
        await requireAdmin(actor, tx, config);
        await requireAdmin(record.inviter, tx, config);
        await candidate(uid, record.applicantEmail, tx, config);
        const approvedAtMs = now(config);
        if (approvedAtMs >= record.expiresAtMs || approvedAtMs < record.acceptedAtMs) fail("failed-precondition");
        const next = {...record,status:"approved",approver:actor,approvedAtMs};
        await updateApproval(uid, next, tx);
        return result(next);
      });
    }),
  });
}
module.exports = {createStaffApprovalWorkflow, MAX_INVITATION_MS};
