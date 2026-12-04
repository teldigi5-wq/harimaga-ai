"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {
  LIFE_PATH_INTENTS, parseLifePathIntent, buildLifePath
} = require("../lib/lifepath/lifePathEngine");
const {isServiceOperationAllowed} = require("../lib/registry/serviceSafetyPolicy");
const plan = journeyId => buildLifePath({journeyId});

test("catalog contains eleven supported journeys and one fallback", () => {
  assert.equal(LIFE_PATH_INTENTS.length, 12);
  assert.equal(new Set(LIFE_PATH_INTENTS).size, 12);
  assert.ok(Object.isFrozen(LIFE_PATH_INTENTS));
});
test("all catalog actions are authorized by government safety policy", () => {
  for (const id of LIFE_PATH_INTENTS) {
    for (const s of plan(id).steps) {
      assert.ok(isServiceOperationAllowed(s.serviceId, s.categoryId, s.operation));
    }
  }
});
test("new passport includes preparation review and demo appointment", () => {
  assert.deepEqual(plan("passport_new").steps.map(s => s.operation), [
    "guidance", "readiness_assessment", "submit_for_internal_review",
    "request_demo_appointment"
  ]);
});
test("NIC loss produces suggested cross-service sequence", () => {
  const p = plan("passport_after_nic_loss");
  assert.equal(p.steps.length, 5);
  assert.equal(p.steps[0].categoryId, "nic_replacement");
  assert.deepEqual(p.steps.slice(1).map(s => s.serviceId), Array(4).fill("passport_service"));
});
test("missing birth record produces distinct cross-service sequence", () => {
  assert.equal(plan("passport_after_birth_record_missing").steps[0].categoryId,
    "certified_birth_certificate_copy");
});
test("non-new-passport paths are guidance only", () => {
  for (const id of LIFE_PATH_INTENTS.filter(id => !id.startsWith("passport_") || id === "passport_renew")) {
    assert.ok(plan(id).steps.every(s => s.operation === "guidance"));
  }
});
test("unknown intent returns no operations and requests clarification", () => {
  assert.equal(plan("unknown").status, "needs_clarification");
  assert.deepEqual(plan("unknown").steps, []);
});
test("unrecognized intent and extra model fields fail closed", () => {
  for (const value of [null, [], {}, {journeyId: "constructor"},
    {journeyId: "__proto__"}, {journeyId: "approve_passport"},
    {journeyId: "passport_new", officialApprovalGranted: true},
    {journeyId: "passport_new", steps: []}]) {
    assert.throws(() => buildLifePath(value), {code: "invalid-argument"});
  }
});
test("accessors proxies and hidden fields cannot supply model intent", () => {
  const value = Object.defineProperty({}, "journeyId", {get() { throw new Error("accessor executed"); }, enumerable: true});
  for (const input of [value, new Proxy({journeyId: "passport_new"}, {}),
    Object.defineProperty({journeyId: "passport_new"}, "hidden", {value: true})]) {
    assert.throws(() => parseLifePathIntent(input), {code: "invalid-argument"});
  }
});
test("all journeys preserve confirmation and official verification boundaries", () => {
  for (const id of LIFE_PATH_INTENTS) {
    const p = plan(id);
    assert.equal(p.officialApprovalGranted, false);
    assert.equal(p.officialIssuanceAllowed, false);
    assert.equal(p.statutoryRequirementsVerified, false);
    assert.equal(p.automaticallyExecuted, false);
    assert.equal(p.requiresUserConfirmation, true);
    assert.equal(p.manualVerificationRequired, true);
    assert.ok(p.steps.every(s => s.completion === "not_verified" && s.requiresUserConfirmation));
  }
});
test("suggested ordering is deterministic and never claims legal prerequisites", () => {
  const p = plan("passport_after_nic_loss");
  assert.deepEqual(p, plan("passport_after_nic_loss"));
  assert.deepEqual(p.steps.map(s => s.suggestedPreviousStepId), [null, 1, 2, 3, 4]);
  assert.match(p.disclaimer, /not legal requirements/);
});
test("plans steps and parsed intent are immutable", () => {
  const p = plan("passport_new");
  assert.ok(Object.isFrozen(p));
  assert.ok(Object.isFrozen(p.steps));
  assert.ok(p.steps.every(Object.isFrozen));
  assert.ok(Object.isFrozen(parseLifePathIntent({journeyId: "passport_new"})));
  assert.throws(() => p.steps[0].operation = "approve", TypeError);
});
