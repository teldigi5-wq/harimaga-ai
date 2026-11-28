"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {resolveLifePathApiMode: mode, reserveLifePathLiveAttempt: reserve} =
  require("../lib/lifepath/lifePathApiMode");
const uid = "lifepath-live-test";
const local = Object.freeze({
  FUNCTIONS_EMULATOR: "true", GCLOUD_PROJECT: "demo-harimaga-ai",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  HARIMAGA_LIFEPATH_API_LIVE: "true", HARIMAGA_LIVE_LIFEPATH: "true",
  HARIMAGA_LIFEPATH_API_CONSENT: "six-synthetic-only",
  HARIMAGA_LIFEPATH_API_UID: uid, GEMINI_API_KEY: "FAKE_TEST_KEY"
});
test("callable defaults to simulated even with standalone smoke opt-in", () => {
  for (const flag of [undefined, "", "false"]) {
    assert.equal(mode(uid, {...local, HARIMAGA_LIFEPATH_API_LIVE: flag}), "simulated");
  }
});
test("only selected synthetic citizen resolves to live mode", () => {
  assert.equal(mode(uid, local), "live");
  assert.equal(mode("another-citizen", local), "simulated");
});
test("live callable rejects invalid authorization and missing credentials", () => {
  for (const [key, value] of [
    ["HARIMAGA_LIFEPATH_API_LIVE", "TRUE"],
    ["HARIMAGA_LIVE_LIFEPATH", "false"],
    ["HARIMAGA_LIFEPATH_API_CONSENT", ""],
    ["HARIMAGA_LIFEPATH_API_UID", "ordinary-citizen"],
    ["GEMINI_API_KEY", " "], ["CI", "true"]
  ]) assert.throws(() => mode(uid, {...local, [key]: value}), {code: "failed-precondition"});
});
test("live callable rejects nonlocal or conflicting project configuration", () => {
  for (const [key, value] of [["FUNCTIONS_EMULATOR", "false"],
    ["GCLOUD_PROJECT", "real-project"], ["GOOGLE_CLOUD_PROJECT", "real-project"],
    ["FIRESTORE_EMULATOR_HOST", "remote:8080"]]) {
    assert.throws(() => mode(uid, {...local, [key]: value}), {code: "failed-precondition"});
  }
});
test("global budget admits six reservations and never refunds attempts", () => {
  let record = reserve(false, undefined, uid);
  assert.deepEqual(record, {ownerUid: uid, count: 1});
  assert.ok(Object.isFrozen(record));
  for (let count = 2; count <= 6; count++) {
    record = reserve(true, record, uid);
    assert.equal(record.count, count);
  }
  assert.throws(() => reserve(true, record, uid), {code: "resource-exhausted"});
});
test("budget corruption and owner changes fail closed", () => {
  for (const record of [null, undefined, {}, {ownerUid: uid, count: 0},
    {ownerUid: uid, count: 7}, {ownerUid: uid, count: 1.5},
    {ownerUid: uid, count: "1"}, {ownerUid: "another", count: 1},
    {ownerUid: uid, count: 1, reset: true}]) {
    assert.throws(() => reserve(true, record, uid), {code: "data-loss"});
  }
});
