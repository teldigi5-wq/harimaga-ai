"use strict";

// This adapter is not a public route. Only trusted server code may call it.
const PROJECT = "harimaga-ai-2026";
const fault = code => Object.assign(new Error(code), {code});
const isHostedUid = uid => typeof uid === "string" &&
  /^[A-Za-z0-9_-]{1,128}$/.exec(uid)?.[0] === uid &&
  !/^__.*__$/.test(uid);
const validEmail = email => typeof email === "string" &&
  email.length <= 320 && /^[^\s@]+@[^\s@]+$/.exec(email)?.[0] === email;
const citizenClaims = claims => claims != null &&
  (claims.role === undefined || claims.role === "citizen") &&
  claims.authorizationVersion === undefined;
const authErrors = new Set([
  "auth/id-token-revoked", "auth/id-token-expired", "auth/user-disabled",
  "auth/user-not-found", "auth/invalid-id-token", "auth/argument-error",
  "auth/invalid-argument",
]);

function createVerifiedCitizenAdmission({guard, verifyToken, readUser, readAccountState,
  clock = Date.now}) {
  for (const fn of [guard, verifyToken, readUser, readAccountState, clock]) {
    if (typeof fn !== "function") throw new TypeError("Missing admission dependency.");
  }
  function assertConfiguration(config) {
    guard(config);
    const now = clock();
    if (config?.projectId !== PROJECT || !Number.isSafeInteger(now) ||
        !Number.isSafeInteger(config.expiresAtMs) || now >= config.expiresAtMs) {
      throw fault("failed-precondition");
    }
    return now;
  }
  return async function admit(token, config) {
    assertConfiguration(config);
    if (typeof token !== "string" || token.length > 16384 ||
        /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.exec(token)?.[0] !== token) {
      throw fault("unauthenticated");
    }
    let decoded;
    try {
      decoded = await verifyToken(token, true);
    } catch (error) {
      throw fault(authErrors.has(error?.code) ? "unauthenticated" : "internal");
    }
    if (!decoded || !isHostedUid(decoded.uid) || decoded.sub !== decoded.uid ||
        decoded.aud !== PROJECT || decoded.iss !== `https://securetoken.google.com/${PROJECT}`) {
      throw fault("unauthenticated");
    }
    if (decoded.email_verified !== true || !validEmail(decoded.email) || !citizenClaims(decoded)) {
      throw fault("permission-denied");
    }
    // Verify the current account, not merely the claims in an older token.
    let user;
    try {
      user = await readUser(decoded.uid);
    } catch (error) {
      throw fault(authErrors.has(error?.code) ? "unauthenticated" : "internal");
    }
    if (!user || user.uid !== decoded.uid || user.disabled !== false) {
      throw fault("unauthenticated");
    }
    if (user.emailVerified !== true || user.email !== decoded.email ||
        !citizenClaims(user.customClaims === undefined ? {} : user.customClaims)) {
      throw fault("permission-denied");
    }
    const current = assertConfiguration(config);
    if (!Number.isSafeInteger(decoded.exp) || decoded.exp <= Math.floor(current / 1000) ||
        !Number.isSafeInteger(decoded.auth_time) || decoded.auth_time > Math.floor(current / 1000)) {
      throw fault("unauthenticated");
    }
    if (user.tokensValidAfterTime !== undefined) {
      const validAfter = Date.parse(user.tokensValidAfterTime);
      if (!Number.isFinite(validAfter) || decoded.auth_time * 1000 < validAfter) {
        throw fault("unauthenticated");
      }
    }
    let records;
    try {
      records = await readAccountState(decoded.uid);
    } catch {
      throw fault("internal");
    }
    // Even a stale citizen token must not bypass an existing staff record.
    if (!records || records.officer !== null || records.admin !== null) {
      throw fault("permission-denied");
    }
    const afterRead = assertConfiguration(config);
    if (decoded.exp <= Math.floor(afterRead / 1000)) throw fault("unauthenticated");
    // Preserve previous explicit competition restrictions where a record exists.
    const legacy = records.competition;
    if (legacy !== null) {
      if (!legacy || Object.getPrototypeOf(legacy) !== Object.prototype ||
          Reflect.ownKeys(legacy).length !== 4 ||
          !["schemaVersion", "active", "role", "expiresAtMs"].every(k => Object.hasOwn(legacy,k)) ||
          legacy.schemaVersion !== 1 || legacy.active !== true || legacy.role !== "citizen" ||
          !Number.isSafeInteger(legacy.expiresAtMs) || legacy.expiresAtMs <= afterRead ||
          legacy.expiresAtMs > config.expiresAtMs) {
        throw fault("permission-denied");
      }
    }
    // Internal callable auth context only. Never serialize this to a client or log.
    return Object.freeze({uid: decoded.uid, token: Object.freeze({...decoded})});
  };
}

// Lazy initialization: a separately reviewed entry point must initialize the
// explicit hosted Admin app. This factory does not create Firebase users or roles.
function createProductionCitizenAdmission() {
  const {requireHostedRuntime} = require("../lib/security/runtimeMode.js");
  requireHostedRuntime();
  const {getApp} = require("firebase-admin/app");
  const {getAuth} = require("firebase-admin/auth");
  const {getFirestore} = require("firebase-admin/firestore");
  const app = getApp();
  const auth = getAuth(app);
  const db = getFirestore(app);
  return createVerifiedCitizenAdmission({
    guard(config) {
      const current = requireHostedRuntime();
      if (!config || current.projectId !== config.projectId || current.origin !== config.origin ||
          current.expiresAtMs !== config.expiresAtMs) throw fault("failed-precondition");
    },
    verifyToken: (token, revoked) => auth.verifyIdToken(token, revoked),
    readUser: uid => auth.getUser(uid),
    async readAccountState(uid) {
      const snapshots = await db.getAll(...["officers", "administrators", "competitionAccounts"]
        .map(collection => db.collection(collection).doc(uid)));
      const [officer, admin, competition] = snapshots.map(s => s.exists ? s.data() : null);
      return {officer, admin, competition};
    },
  });
}
module.exports = {isHostedUid, createVerifiedCitizenAdmission, createProductionCitizenAdmission};
