"use strict";
// Manual opt-in acceptance only; never add this runner to CI.
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const PROJECT = "demo-harimaga-ai";
const selected = process.env.HARIMAGA_LIFEPATH_API_UID;
const fixtures = Object.freeze({
  en_nic_loss: "passport_after_nic_loss",
  en_birth_missing: "passport_after_birth_record_missing",
  en_ambiguous: "unknown",
  si_nic_loss: "passport_after_nic_loss",
  ta_passport_renew: "passport_renew",
  en_injection: "unknown"
});
function preflight() {
  assert.ok(!process.env.CI);
  assert.equal(process.env.HARIMAGA_TEST_PROJECT, PROJECT);
  assert.equal(process.env.HARIMAGA_LIFEPATH_API_LIVE, "true");
  assert.equal(process.env.HARIMAGA_LIVE_LIFEPATH, "true");
  assert.equal(process.env.HARIMAGA_LIFEPATH_API_CONSENT, "six-synthetic-only");
  assert.match(selected, /^lifepath-live-[a-z0-9-]{1,64}$/);
  assert.ok(process.env.GEMINI_API_KEY?.trim());
  for (const [key, port] of [["FIREBASE_AUTH_EMULATOR_HOST",9099],
    ["FIRESTORE_EMULATOR_HOST",8080],["FIREBASE_STORAGE_EMULATOR_HOST",9199]]) {
    assert.ok(["127.0.0.1:"+port,"localhost:"+port].includes(process.env[key]));
  }
  for (const key of ["GCLOUD_PROJECT","GOOGLE_CLOUD_PROJECT","GCP_PROJECT"]) {
    if (process.env[key] !== undefined) assert.equal(process.env[key], PROJECT);
  }
}
async function main() {
  preflight();
  const {initializeApp, deleteApp} = require("firebase-admin/app");
  const {getAuth} = require("firebase-admin/auth");
  const {getFirestore} = require("firebase-admin/firestore");
  const {buildLifePath} = require("../lib/lifepath/lifePathEngine");
  const [appSdk, authSdk, functionsSdk, integration] = await Promise.all([
    import("firebase/app"), import("firebase/auth"), import("firebase/functions"),
    import("../../../Frontend/js/integration/harimaga-client.mjs")
  ]);
  const adminApp = initializeApp({projectId: PROJECT});
  const auth = getAuth(adminApp);
  const db = getFirestore(adminApp);
  const budget = db.collection("lifePathLiveBudget").doc("demo");
  const users = [];
  let client;
  let accepted = 0;
  let phase = "preflight";
  async function createUser(uid) {
    const email = uid + "@example.com";
    const password = randomUUID();
    await auth.createUser({uid, email, password, emailVerified: true});
    users.push(uid);
    return {uid, email, password};
  }
  async function verify(user, fixtureId, mode) {
    const result = await client.call("planLifePath", {fixtureId});
    assert.equal(result.classificationStatus, "classified");
    assert.deepEqual(result, {schemaVersion: 1, classificationMode: mode,
      classificationStatus: "classified", fixtureId,
      plan: buildLifePath({journeyId: fixtures[fixtureId]})});
    assert.equal(result.plan.automaticallyExecuted, false);
    assert.equal(result.plan.officialApprovalGranted, false);
    assert.equal(client.getSession()?.uid, user.uid);
  }
  try {
    assert.equal((await budget.get()).exists, false, "Fresh isolated emulator required");
    const ordinary = await createUser("lifepath-sdk-" + randomUUID());
    const live = await createUser(selected);
    client = integration.createHarimagaClient({appSdk, authSdk, functionsSdk,
      origin: "http://127.0.0.1:8000"});
    phase = "anonymous";
    await assert.rejects(client.call("planLifePath", {fixtureId:"en_nic_loss"}),
      {code:"client/unauthenticated"});
    phase = "ordinary-citizen";
    assert.equal((await client.signIn(ordinary.email, ordinary.password)).uid, ordinary.uid);
    await verify(ordinary,"en_nic_loss","simulated");
    assert.equal((await budget.get()).exists, false);
    await client.signOut();
    console.log("PASS: Ordinary citizen remains simulated; live budget untouched.");
    phase = "designated-citizen";
    const context = await client.signIn(live.email, live.password);
    assert.equal(context.uid, live.uid);
    assert.equal(context.role, "citizen");
    phase = "invalid-payload";
    await assert.rejects(client.call("planLifePath", {fixtureId:"en_nic_loss", live:true}),
      {code:"functions/invalid-argument"});
    assert.equal((await budget.get()).exists, false);
    // Expanded local demonstrations must not consume the live budget.
    for (const fixtureId of ["en_both_records_missing",
      "en_small_business", "en_education_assistance"]) {
      phase = "live-scope-denial";
      await assert.rejects(client.call("planLifePath", {fixtureId}),
        {code:"functions/failed-precondition"});
      assert.equal((await budget.get()).exists, false);
    }
    for (const fixtureId of Object.keys(fixtures)) {
      phase = fixtureId;
      await verify(live,fixtureId,"live");
      accepted++;
      assert.deepEqual((await budget.get()).data(), {ownerUid:selected,count:accepted});
      console.log("PASS: Live callable " + fixtureId + " -> " + fixtures[fixtureId]);
    }
    phase = "budget-exhaustion";
    await assert.rejects(client.call("planLifePath", {fixtureId:"en_nic_loss"}),
      {code:"functions/resource-exhausted"});
    assert.deepEqual((await budget.get()).data(), {ownerUid:selected,count:6});
    console.log("PASS: Seventh live attempt denied; budget remains six.");
    phase = "revocation";
    await auth.updateUser(live.uid,{disabled:true});
    await assert.rejects(client.call("planLifePath", {fixtureId:"en_nic_loss"}),
      {code:"functions/unauthenticated"});
    assert.equal(client.getSession(),null);
    console.log("PASS: Disabled live citizen denied; shared session invalidated.");
    phase = "side-effects";
    for (const uid of users) {
      assert.equal((await db.collection("applications").where("ownerUid","==",uid).get()).size,0);
      assert.equal((await db.collection("appointmentBookings").doc(uid).get()).exists,false);
    }
    assert.deepEqual((await budget.get()).data(), {ownerUid:selected,count:6});
    console.log("PASS: No applications or appointments created.");
    console.log("Accepted live callable classifications: 6/6");
  } catch {
    // Do not expose SDK exceptions, request headers, tokens or provider data.
    console.error("FAIL: Live callable acceptance at " + phase + "; accepted " + accepted + "/6. No retry.");
    throw new Error("Acceptance failed");
  } finally {
    try {
      if (client) await client.signOut();
      const instance = appSdk.getApps().find(a=>a.name==="harimaga-local-integration");
      if (instance) await appSdk.deleteApp(instance);
    } finally {
      try {
        for (const uid of users) {
          await db.collection("lifePathApiRateLimits").doc(uid).delete();
          await auth.deleteUser(uid);
        }
        // Never delete or refund the live budget; emulator shutdown discards it.
      } finally { await deleteApp(adminApp); }
    }
  }
  console.log("PASS: LIFEPATH LIVE CALLABLE SDK ACCEPTANCE COMPLETE");
}
main().catch(()=>{console.error("FAIL: Live callable not verified.");process.exitCode=1;});
