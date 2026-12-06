"use strict";
const {ENDPOINTS} = require("./hostedGateway.cjs");
const COLLECTION = "competitionApiQuota";
const GLOBAL_LIMIT = 600;
const ACCOUNT_LIMIT = 120;
const fault = (code) => Object.assign(new Error(code), {code});
const validUid = (uid) => typeof uid === "string" &&
  /^competition-[a-z0-9-]{1,80}$/.exec(uid)?.[0] === uid;

function readCount(snapshot, limit) {
  if (snapshot.exists === false) return 0;
  if (snapshot.exists !== true) throw fault("internal");
  const value = snapshot.data();
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).length !== 2 || value.schemaVersion !== 1 ||
      !Object.hasOwn(value, "count") || !Object.hasOwn(value, "schemaVersion") ||
      !Number.isSafeInteger(value.count) || value.count < 1 || value.count > limit) {
    throw fault("internal");
  }
  return value.count;
}

// Reservation is nonrefundable, even when subsequent dispatch fails.
// Only the trusted gateway may supply an authenticated identity.
function createFirestoreQuotaReservation({database, guard, authorize}) {
  if (typeof database?.runTransaction !== "function" ||
      typeof database?.collection !== "function" ||
      typeof guard !== "function" || typeof authorize !== "function") {
    throw new TypeError("Missing quota dependency.");
  }
  return async function reserve(auth, endpoint, config) {
    guard(config);
    if (!validUid(auth?.uid) || !ENDPOINTS.includes(endpoint)) {
      throw fault("permission-denied");
    }
    const uid = auth.uid;
    const collection = database.collection(COLLECTION);
    const global = collection.doc("global");
    const account = collection.doc(uid);
    return database.runTransaction(async (tx) => {
      guard(config);
      // Authorization is rechecked on each retry and before any writes.
      await authorize(auth, tx);
      const [g, a] = await tx.getAll(global, account);
      const globalCount = readCount(g, GLOBAL_LIMIT);
      const accountCount = readCount(a, ACCOUNT_LIMIT);
      if (accountCount > globalCount) throw fault("internal");
      if (globalCount >= GLOBAL_LIMIT || accountCount >= ACCOUNT_LIMIT) return false;
      guard(config);
      const nextGlobal = {schemaVersion: 1, count: globalCount + 1};
      const nextAccount = {schemaVersion: 1, count: accountCount + 1};
      if (g.exists) tx.set(global, nextGlobal);
      else tx.create(global, nextGlobal);
      if (a.exists) tx.set(account, nextAccount);
      else tx.create(account, nextAccount);
      return true;
    });
  };
}

// Initialize the explicit hosted Admin app before calling this factory.
function createProductionQuotaReservation() {
  const {requireHostedRuntime} = require("../lib/security/runtimeMode.js");
  requireHostedRuntime();
  const {db} = require("../lib/config/firebase.js");
  const {readAuthorizationGrant} = require("../lib/security/authorizationRepository.js");
  return createFirestoreQuotaReservation({
    database: db,
    guard(config) {
      const current = requireHostedRuntime();
      if (!config || current.projectId !== config.projectId ||
          current.origin !== config.origin || current.expiresAtMs !== config.expiresAtMs) {
        throw fault("failed-precondition");
      }
    },
    async authorize(auth, tx) {
      if (auth.token?.uid !== auth.uid) throw fault("permission-denied");
      // The gateway adapter must provide a verified Firebase DecodedIdToken.
      const grant = await readAuthorizationGrant(auth.uid, auth.token.role,
        auth.token.authorizationVersion, tx);
      if (grant.role !== "citizen" && grant.role !== "officer") {
        throw fault("permission-denied");
      }
    },
  });
}
module.exports = {COLLECTION, GLOBAL_LIMIT, ACCOUNT_LIMIT,
  createFirestoreQuotaReservation, createProductionQuotaReservation};
