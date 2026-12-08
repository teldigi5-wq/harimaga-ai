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

const {requireNaturalLifePathLiveMode: naturalMode} =
  require("../lib/lifepath/lifePathApiMode");
const naturalLocal = Object.freeze({
  ...local,
  HARIMAGA_LIFEPATH_API_LIVE: "false",
  HARIMAGA_NATURAL_LIFEPATH_LIVE: "true",
  HARIMAGA_NATURAL_LIFEPATH_CONSENT: "fictional-text-only"
});
test("natural callable disabled by default and rejects invalid flag", () => {
  for (const flag of [undefined, "", "false", "TRUE"]) {
    assert.throws(() => naturalMode(uid, {...naturalLocal,
      HARIMAGA_NATURAL_LIFEPATH_LIVE: flag}), {code: "failed-precondition"});
  }
});
test("natural live mode admits only designated synthetic citizen", () => {
  assert.doesNotThrow(() => naturalMode(uid, naturalLocal));
  assert.throws(() => naturalMode("other-citizen", naturalLocal),
    {code: "permission-denied"});
  assert.throws(() => naturalMode("ordinary-citizen", {...naturalLocal,
    HARIMAGA_LIFEPATH_API_UID: "ordinary-citizen"}),
    {code: "failed-precondition"});
});
test("natural live mode requires explicit server consent and key", () => {
  for (const [key, value] of [
    ["HARIMAGA_LIVE_LIFEPATH", "false"],
    ["HARIMAGA_NATURAL_LIFEPATH_CONSENT", "six-synthetic-only"],
    ["GEMINI_API_KEY", " "], ["HARIMAGA_LIFEPATH_API_UID", undefined]
  ]) assert.throws(() => naturalMode(uid, {...naturalLocal, [key]: value}),
    {code: "failed-precondition"});
});
test("natural live mode rejects CI and conflicting project configuration", () => {
  for (const [key, value] of [["CI", "true"],
    ["FUNCTIONS_EMULATOR", "false"], ["GCLOUD_PROJECT", "real-project"],
    ["GOOGLE_CLOUD_PROJECT", "real-project"],
    ["FIRESTORE_EMULATOR_HOST", "remote:8080"]]) {
    assert.throws(() => naturalMode(uid, {...naturalLocal, [key]: value}),
      {code: "failed-precondition"});
  }
});
test("fixture and natural live modes cannot both be enabled", () => {
  for (const flag of ["true", "TRUE", "1"]) {
    assert.throws(() => naturalMode(uid, {...naturalLocal,
      HARIMAGA_LIFEPATH_API_LIVE: flag}), {code: "failed-precondition"});
  }
  assert.equal(mode(uid, naturalLocal), "simulated");
});

test("combined rehearsal admits exactly one explicitly selected citizen", () => {
  const citizen = "competition-rehearsal-12345678-1234-1234-1234-123456789abc";
  const env = {...naturalLocal, HARIMAGA_NATURAL_REHEARSAL: "true",
    HARIMAGA_LIFEPATH_API_UID: citizen};
  assert.doesNotThrow(() => naturalMode(citizen, env));
  assert.equal(mode(citizen, env), "simulated");
  assert.throws(() => naturalMode("competition-rehearsal-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", env),
    {code: "permission-denied"});
  for (const extra of [
    {HARIMAGA_NATURAL_REHEARSAL: undefined},
    {HARIMAGA_NATURAL_REHEARSAL: "false"},
    {HARIMAGA_LIFEPATH_API_UID: "competition-rehearsal-abc"},
    {GITHUB_ACTIONS: "true"},
    {HARIMAGA_RUNTIME_MODE: "hosted-competition"},
    {HARIMAGA_LIFEPATH_API_LIVE: "true"},
    {GEMINI_API_KEY: ""},
    {FIREBASE_AUTH_EMULATOR_HOST: "remote:9099"}
  ]) assert.throws(() => naturalMode(citizen, {...env, ...extra}),
    {code: "failed-precondition"});
});
