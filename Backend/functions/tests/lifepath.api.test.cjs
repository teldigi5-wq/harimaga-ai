"use strict";
const {test, after} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {setTimeout: delay} = require("node:timers/promises");
const PROJECT = "demo-harimaga-ai";
assert.equal(process.env.HARIMAGA_TEST_PROJECT, PROJECT);
for (const [key, port] of [
  ["FIREBASE_AUTH_EMULATOR_HOST", 9099],
  ["FIRESTORE_EMULATOR_HOST", 8080],
  ["FIREBASE_STORAGE_EMULATOR_HOST", 9199]
]) {
  assert.ok(["127.0.0.1:" + port, "localhost:" + port].includes(process.env[key]));
}
for (const key of ["GCLOUD_PROJECT", "GOOGLE_CLOUD_PROJECT", "GCP_PROJECT"]) {
  if (process.env[key] !== undefined) assert.equal(process.env[key], PROJECT);
}
const {initializeApp, deleteApp} = require("firebase-admin/app");
const {getAuth} = require("firebase-admin/auth");
const {getFirestore} = require("firebase-admin/firestore");
const app = initializeApp({projectId: PROJECT});
const auth = getAuth(app);
const db = getFirestore(app);
const users = new Set();
const quota = uid => db.collection("lifePathApiRateLimits").doc(uid);
const fixture = {fixtureId: "en_nic_loss"};
async function makeUser(role = "citizen", department = "department_immigration_emigration") {
  const uid = "lifepath-api-" + randomUUID();
  const email = uid + "@example.com";
  const password = randomUUID();
  await auth.createUser({uid, email, password, emailVerified: true});
  users.add(uid);
  if (role !== "citizen") {
    await auth.setCustomUserClaims(uid, {role, authorizationVersion: 1});
    await db.collection(role === "officer" ? "officers" : "administrators").doc(uid).set({
      role, active: true, authorizationVersion: 1,
      departmentId: role === "officer" ? department : null
    });
  }
  const response = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key", {
    method: "POST", redirect: "error", headers: {"Content-Type": "application/json"},
    body: JSON.stringify({email, password, returnSecureToken: true}),
    signal: AbortSignal.timeout(10000)
  });
  assert.equal(response.ok, true);
  const result = await response.json();
  assert.equal(result.localId, uid);
  assert.equal(typeof result.idToken, "string");
  return {uid, token: result.idToken};
}
async function call(user, data, endpoint = "planLifePath") {
  const headers = {"Content-Type": "application/json"};
  if (user) headers.Authorization = "Bearer " + user.token;
  const response = await fetch("http://127.0.0.1:5001/" + PROJECT + "/asia-south1/" + endpoint, {
    method: "POST", redirect: "error", headers,
    body: JSON.stringify({data}), signal: AbortSignal.timeout(60000)
  });
  return {status: response.status, cache: response.headers.get("cache-control"), body: await response.json()};
}
function success(response) {
  assert.equal(response.status, 200, JSON.stringify(response.body.error ?? {}));
  assert.ok(response.cache?.includes("no-store"));
  assert.equal("error" in response.body, false);
  return response.body.result;
}
function denied(response, status, code) {
  assert.equal(response.status, status, JSON.stringify(response.body));
  assert.equal(response.body.error?.status, code);
  assert.equal("result" in response.body, false);
}
after(async () => {
  try {
    for (const uid of users) {
      assert.ok(uid.startsWith("lifepath-api-"));
      await quota(uid).delete();
      await db.collection("officers").doc(uid).delete();
      await db.collection("administrators").doc(uid).delete();
      await auth.deleteUser(uid);
    }
  } finally { await deleteApp(app); }
});
test("LifePath authenticated HTTP orchestration and adversarial acceptance", {timeout: 240000}, async () => {
  const owner = await makeUser();
  const other = await makeUser();
  const officer = await makeUser("officer");
  const admin = await makeUser("admin");
  denied(await call(null, fixture), 401, "UNAUTHENTICATED");
  for (const user of [officer, admin]) {
    denied(await call(user, fixture), 403, "PERMISSION_DENIED");
    assert.equal((await quota(user.uid).get()).exists, false);
  }
  const {buildLifePath} = require("../lib/lifepath/lifePathEngine");
  for (const [fixtureId, journeyId] of Object.entries({
    en_both_records_missing: "passport_after_both_records_missing",
    en_small_business: "small_business_preparation",
    en_education_assistance: "education_assistance_preparation",
    en_nic_loss: "passport_after_nic_loss", en_birth_missing: "passport_after_birth_record_missing",
    en_ambiguous: "unknown", si_nic_loss: "passport_after_nic_loss",
    ta_passport_renew: "passport_renew", en_injection: "unknown"
  })) {
    const result = success(await call(owner, {fixtureId}));
    assert.deepEqual(result, {schemaVersion: 1, classificationMode: "simulated",
      classificationStatus: "classified", fixtureId, plan: buildLifePath({journeyId})});
    assert.equal(result.plan.automaticallyExecuted, false);
    assert.equal(result.plan.officialApprovalGranted, false);
  }
  console.log("PASS: Nine synthetic pathways and citizen-only authorization.");
  for (const data of [{}, {fixtureId: "constructor"}, {fixtureId: "__proto__"},
    {...fixture, text: "SYNTHETIC_PRIVATE_TEST_TEXT"}, {...fixture, ownerUid: owner.uid},
    {...fixture, journeyId: "passport_new"}, {...fixture, live: true}, {...fixture, apiKey: "NOT_A_REAL_KEY"}]) {
    const response = await call(other, data);
    denied(response, 400, "INVALID_ARGUMENT");
    assert.equal(JSON.stringify(response.body).includes("SYNTHETIC_PRIVATE_TEST_TEXT"), false);
    assert.equal(JSON.stringify(response.body).includes("NOT_A_REAL_KEY"), false);
  }
  console.log("PASS: Raw text, client-selected authority and injected fields denied.");
  const wait = 60000 - Date.now() % 60000;
  if (wait < 20000) await delay(wait + 300);
  const windowStartMs = Math.floor(Date.now() / 60000) * 60000;
  await quota(other.uid).set({windowStartMs, count: 11});
  const results = await Promise.all([call(other, fixture), call(other, fixture)]);
  assert.equal(results.filter(r => r.status === 200).length, 1);
  denied(results.find(r => r.status !== 200), 429, "RESOURCE_EXHAUSTED");
  assert.deepEqual((await quota(other.uid).get()).data(), {windowStartMs, count: 12});
  await quota(other.uid).set({windowStartMs, count: -1});
  denied(await call(other, fixture), 500, "DATA_LOSS");
  await quota(other.uid).set({windowStartMs, count: 12});
  console.log("PASS: Transactional quota overflow and corruption rejected.");
  const {initializeTestEnvironment, assertFails} = require("@firebase/rules-unit-testing");
  const {doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc} = require("firebase/firestore");
  const env = await initializeTestEnvironment({projectId: PROJECT, firestore: {host: "127.0.0.1", port: 8080}});
  try {
    const contexts = [env.unauthenticatedContext(), env.authenticatedContext(owner.uid),
      env.authenticatedContext(other.uid), env.authenticatedContext(officer.uid, {role: "officer", authorizationVersion: 1}),
      env.authenticatedContext(admin.uid, {role: "admin", authorizationVersion: 1})];
    const original = (await quota(owner.uid).get()).data();
    assert.deepEqual(Object.keys(original).sort(), ["count", "windowStartMs"]);
    let checks = 0;
    for (const context of contexts) {
      const ref = doc(context.firestore(), quota(owner.uid).path);
      await assertFails(getDoc(ref));
      await assertFails(getDocs(ref.parent));
      await assertFails(setDoc(doc(ref.parent, randomUUID()), {count: 0}));
      await assertFails(updateDoc(ref, {count: 0}));
      await assertFails(deleteDoc(ref));
      checks += 5;
    }
    assert.equal(checks, 25);
    const budget = db.collection("lifePathLiveBudget").doc("demo");
    assert.equal((await budget.get()).exists, false);
    let budgetChecks = 0;
    const budgetSeed = {ownerUid: owner.uid, count: 1};
    await budget.set(budgetSeed);
    try {
    for (const context of contexts) {
      const ref = doc(context.firestore(), budget.path);
      await assertFails(getDoc(ref));
      await assertFails(getDocs(ref.parent));
      await assertFails(setDoc(doc(ref.parent, randomUUID()), budgetSeed));
      await assertFails(updateDoc(ref, {count: 0}));
      await assertFails(deleteDoc(ref));
      budgetChecks += 5;
    }
    assert.equal(budgetChecks, 25);
    assert.deepEqual((await budget.get()).data(), budgetSeed);
    } finally { await budget.delete(); }
    assert.equal((await budget.get()).exists, false);
    console.log("PASS: 25 direct live budget access checks denied.");
    assert.deepEqual((await quota(owner.uid).get()).data(), original);
    console.log("PASS: 25 direct LifePath quota access checks denied.");
  } finally { await env.cleanup(); }
  await auth.updateUser(owner.uid, {disabled: true});
  denied(await call(owner, fixture), 401, "UNAUTHENTICATED");
  console.log("PASS: Disabled citizen cannot retrieve LifePath plans.");
  for (const user of [owner, other]) {
    assert.equal((await db.collection("applications").where("ownerUid", "==", user.uid).get()).size, 0);
    assert.equal((await db.collection("appointmentBookings").doc(user.uid).get()).exists, false);
  }
  console.log("PASS: COMPLETE LIFEPATH API ACCEPTANCE");
});

test("natural callable denies unauthorized and disabled requests without live budget", {timeout: 120000}, async () => {
  const owner = await makeUser();
  const officer = await makeUser("officer");
  const admin = await makeUser("admin");
  const endpoint = "planNaturalLifePath";
  const input = {text: "I need a new passport.", language: "en", acknowledgeSyntheticOnly: true};
  const budget = db.collection("lifePathLiveBudget").doc("demo");
  assert.equal((await budget.get()).exists, false);
  denied(await call(null, input, endpoint), 401, "UNAUTHENTICATED");
  for (const user of [officer, admin]) {
    denied(await call(user, input, endpoint), 403, "PERMISSION_DENIED");
    assert.equal((await quota(user.uid).get()).exists, false);
  }
  for (const data of [{...input, acknowledgeSyntheticOnly: false},
    {...input, ownerUid: owner.uid}, {...input, live: true},
    {...input, apiKey: "NOT_A_REAL_KEY"}, {...input, text: "123456"}]) {
    const response = await call(owner, data, endpoint);
    denied(response, 400, "INVALID_ARGUMENT");
    assert.equal(JSON.stringify(response.body).includes("NOT_A_REAL_KEY"), false);
  }
  denied(await call(owner, input, endpoint), 400, "FAILED_PRECONDITION");
  const record = (await quota(owner.uid).get()).data();
  assert.deepEqual(Object.keys(record).sort(), ["count", "windowStartMs"]);
  assert.equal((await budget.get()).exists, false);
  assert.equal((await db.collection("applications").where("ownerUid", "==", owner.uid).get()).size, 0);
  assert.equal((await db.collection("appointmentBookings").doc(owner.uid).get()).exists, false);
  await auth.updateUser(owner.uid, {disabled: true});
  denied(await call(owner, input, endpoint), 401, "UNAUTHENTICATED");
  console.log("PASS: Natural callable disabled, no model request or live reservation.");
});
