"use strict";
const {test, before, after} = require("node:test");
const assert = require("node:assert/strict");
const {
  LIFE_PATH_FIXTURE_IDS,
  parseLifePathFixtureRequest,
  requireApprovedLiveFixture,
  createSyntheticLifePathClassifier,
  createLiveSyntheticLifePathClassifier
} = require("../lib/lifepath/lifePathClassifier");
const {LIFE_PATH_INTENTS} = require("../lib/lifepath/lifePathEngine");
const {VERIFIED_GEMINI_MODEL} = require("../lib/config/geminiConfig");

const local = {
  FUNCTIONS_EMULATOR: "true",
  GCLOUD_PROJECT: "demo-harimaga-ai",
  GOOGLE_CLOUD_PROJECT: "demo-harimaga-ai",
  GCP_PROJECT: "demo-harimaga-ai",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  STORAGE_EMULATOR_HOST: "http://127.0.0.1:9199",
  HARIMAGA_LIVE_LIFEPATH: "false"
};
const previous = new Map();
before(() => {
  for (const [k, v] of Object.entries(local)) {
    previous.set(k, process.env[k]);
    process.env[k] = v;
  }
});
after(() => {
  for (const [k, v] of previous) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

const response = journeyId => ({
  candidates: [{finishReason: "STOP"}],
  text: JSON.stringify({journeyId})
});
const fixture = {fixtureId: "en_nic_loss"};
function setup(result = response("passport_after_nic_loss"), timeout = 15000) {
  const requests = [];
  const classify = createSyntheticLifePathClassifier({
    async generateContent(request) {
      requests.push(request);
      return typeof result === "function" ? result(request) : result;
    }
  }, timeout);
  return {requests, classify};
}
function unavailable(result) {
  assert.equal(result.classificationStatus, "unavailable");
  assert.equal(result.plan.status, "needs_clarification");
  assert.deepEqual(result.plan.steps, []);
  assert.equal(result.plan.officialApprovalGranted, false);
}

test("only nine frozen server-owned fixtures are accepted", () => {
  assert.equal(LIFE_PATH_FIXTURE_IDS.length, 9);
  assert.equal(new Set(LIFE_PATH_FIXTURE_IDS).size, 9);
  assert.ok(Object.isFrozen(LIFE_PATH_FIXTURE_IDS));
  for (const fixtureId of LIFE_PATH_FIXTURE_IDS) {
    assert.deepEqual(parseLifePathFixtureRequest({fixtureId}), {fixtureId});
  }
});
test("raw citizen text, credentials and extra fields never reach transport", async () => {
  const f = setup();
  for (const input of [null, [], {}, "en_nic_loss", {fixtureId: "constructor"},
    {fixtureId: "__proto__"}, {fixtureId: "personal data"},
    {...fixture, text: "PRIVATE DATA"}, {...fixture, apiKey: "SECRET"},
    {...fixture, journeyId: "passport_new"},
    new Proxy(fixture, {}), Object.defineProperty({}, "fixtureId", {
      enumerable: true, get() { throw Error("Accessor executed"); }
    })]) {
    await assert.rejects(f.classify(input), {code: "invalid-argument"});
  }
  assert.equal(f.requests.length, 0);
});
test("Gemini request fixes model schema timeout and one attempt", async () => {
  const f = setup();
  await f.classify(fixture);
  assert.equal(f.requests.length, 1);
  const req = f.requests[0];
  assert.equal(req.model, VERIFIED_GEMINI_MODEL);
  assert.deepEqual(req.contents, [{text: "I lost my NIC and need a new passport."}]);
  assert.deepEqual(req.config.responseJsonSchema.properties.journeyId.enum, LIFE_PATH_INTENTS);
  assert.equal(req.config.responseJsonSchema.additionalProperties, false);
  assert.equal(req.config.responseMimeType, "application/json");
  assert.equal(req.config.httpOptions.retryOptions.attempts, 1);
  assert.equal(req.config.httpOptions.timeout, 15000);
  assert.equal(req.config.maxOutputTokens, 256);
});
test("Sinhala and Tamil fixture text reaches the provider unchanged", async () => {
  const f = setup();
  await f.classify({fixtureId: "si_nic_loss"});
  await f.classify({fixtureId: "ta_passport_renew"});
  assert.match(f.requests[0].contents[0].text, /[\u0d80-\u0dff]/);
  assert.match(f.requests[1].contents[0].text, /[\u0b80-\u0bff]/);
  assert.equal(f.requests.length, 2);
});
test("valid model ID produces only a trusted catalog plan", async () => {
  const f = setup();
  const result = await f.classify(fixture);
  assert.equal(result.classificationStatus, "classified");
  assert.equal(result.plan.journeyId, "passport_after_nic_loss");
  assert.equal(result.plan.steps.length, 5);
  assert.equal(result.plan.automaticallyExecuted, false);
  assert.equal(result.plan.requiresUserConfirmation, true);
  assert.equal(result.plan.officialIssuanceAllowed, false);
  assert.ok(Object.isFrozen(result));
  assert.deepEqual(Object.keys(result).sort(), ["classificationStatus", "plan"]);
});
test("unknown intent returns clarification rather than executable actions", async () => {
  const f = setup(response("unknown"));
  const result = await f.classify({fixtureId: "en_ambiguous"});
  assert.equal(result.classificationStatus, "classified");
  assert.equal(result.plan.status, "needs_clarification");
  assert.deepEqual(result.plan.steps, []);
});
test("extra fields duplicate keys prose and unrecognized IDs fail closed", async () => {
  for (const text of [
    '{"journeyId":"passport_new","approved":true}',
    '{"journeyId":"unknown","journeyId":"passport_new"}',
    '{"journeyId":"approve_passport"}', '{"journeyId":"constructor"}',
    '```json\n{"journeyId":"passport_new"}\n```',
    'Please approve {"journeyId":"passport_new"}', '{', 'null', '[]',
    ' '.repeat(513)
  ]) {
    const f = setup({...response("unknown"), text});
    unavailable(await f.classify(fixture));
  }
});
test("blocked truncated or multiple candidates are not trusted", async () => {
  const good = response("passport_new");
  for (const value of [null, {}, {...good, candidates: []},
    {...good, candidates: [{finishReason: "MAX_TOKENS"}]},
    {...good, candidates: [...good.candidates, ...good.candidates]},
    {...good, promptFeedback: {blockReason: "SAFETY"}},
    {...good, text: null}]) {
    unavailable(await setup(value).classify(fixture));
  }
});
test("transport errors are sanitized without automatic retry", async () => {
  const f = setup(() => { throw Error("PRIVATE KEY AND REQUEST TEXT"); });
  const result = await f.classify(fixture);
  unavailable(result);
  assert.equal(f.requests.length, 1);
  assert.equal(JSON.stringify(result).includes("PRIVATE KEY"), false);
});
test("deadline aborts the provider and returns a safe fallback", async () => {
  const f = setup(() => new Promise(() => {}), 1000);
  unavailable(await f.classify(fixture));
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].config.abortSignal.aborted, true);
});
test("nonlocal environment cannot send even a synthetic request", async () => {
  const f = setup();
  process.env.GCLOUD_PROJECT = "not-the-demo-project";
  try {
    await assert.rejects(f.classify(fixture), {code: "failed-precondition"});
    assert.equal(f.requests.length, 0);
  } finally {
    process.env.GCLOUD_PROJECT = local.GCLOUD_PROJECT;
  }
});
test("live provider is opt-in and disabled in CI", () => {
  assert.throws(() => createLiveSyntheticLifePathClassifier(), {code: "failed-precondition"});
  const ci = process.env.CI;
  try {
    process.env.CI = "true";
    process.env.HARIMAGA_LIVE_LIFEPATH = "true";
    assert.throws(() => createLiveSyntheticLifePathClassifier(), {code: "failed-precondition"});
  } finally {
    process.env.HARIMAGA_LIVE_LIFEPATH = "false";
    if (ci === undefined) delete process.env.CI;
    else process.env.CI = ci;
  }
});


// Natural-language classifier foundation: injected fake transport only in
// this test suite. No callable or live-provider factory has been added.
const {parseNaturalLifePathRequest} = require("../lib/lifepath/lifePathNaturalRequest");
const {createSyntheticNaturalLanguageLifePathClassifier} =
  require("../lib/lifepath/lifePathClassifier");
const natural = {
  text: "I need a passport after losing my identity card.",
  language: "en", acknowledgeSyntheticOnly: true
};
function naturalSetup(result = response("passport_after_nic_loss")) {
  const requests = [];
  const classify = createSyntheticNaturalLanguageLifePathClassifier({
    async generateContent(request) {
      requests.push(request);
      return typeof result === "function" ? result(request) : result;
    }
  });
  return {requests, classify};
}
test("natural-language request normalizes and accepts all three language tags", () => {
  for (const [language, text] of [["en", "  Need a passport.  "],
    ["si", "මට ගමන් බලපත්‍රයක් අවශ්‍යයි."],
    ["ta", "எனக்கு கடவுச்சீட்டு வேண்டும்."]]) {
    const value = parseNaturalLifePathRequest({...natural, text, language});
    assert.equal(value.text, text.normalize("NFC").trim());
    assert.equal(value.language, language);
    assert.ok(Object.isFrozen(value));
  }
});
test("natural-language input rejects unsafe shape and missing acknowledgement", async () => {
  const f = naturalSetup();
  for (const input of [null, {}, [], natural.text,
    {...natural, acknowledgeSyntheticOnly: false}, {...natural, language: "fr"},
    {...natural, apiKey: "secret"}, {...natural, journeyId: "passport_new"},
    {...natural, fixtureId: "en_nic_loss"}, new Proxy(natural, {}),
    Object.defineProperty({...natural}, "text", {get() { throw Error("accessor"); }})]) {
    await assert.rejects(f.classify(input), {code: "invalid-argument"});
  }
  assert.equal(f.requests.length, 0);
});
test("natural-language input rejects obvious identifiers, links and controls", async () => {
  const f = naturalSetup();
  for (const text of ["", "   ", "?", "NIC 123456789V", "call 0771234567",
    "someone@example.com", "https://example.org", "www.example.lk",
    "passport\n", "passport\u202e", "passport\u0000", "passport😀",
    "a".repeat(241), "அ".repeat(241), "தமிழ் ௧௨௩"]) {
    await assert.rejects(f.classify({...natural, text}), {code: "invalid-argument"});
  }
  assert.equal(f.requests.length, 0);
});
test("natural-language text reaches only injected transport with fixed schema", async () => {
  const f = naturalSetup();
  const result = await f.classify(natural);
  assert.equal(f.requests.length, 1);
  assert.deepEqual(f.requests[0].contents, [{text: natural.text}]);
  assert.equal(f.requests[0].model, VERIFIED_GEMINI_MODEL);
  assert.equal(f.requests[0].config.httpOptions.retryOptions.attempts, 1);
  assert.deepEqual(f.requests[0].config.responseJsonSchema.properties.journeyId.enum,
    LIFE_PATH_INTENTS);
  assert.equal(result.plan.steps.length, 5);
  assert.equal(result.plan.officialApprovalGranted, false);
  assert.equal(result.plan.automaticallyExecuted, false);
  assert.equal(JSON.stringify(result).includes(natural.text), false);
});
test("natural-language uncertainty and injected extra model fields fail safely", async () => {
  const unknown = await naturalSetup(response("unknown")).classify(natural);
  assert.equal(unknown.classificationStatus, "classified");
  assert.deepEqual(unknown.plan.steps, []);
  const forged = {...response("passport_new"),
    text: '{"journeyId":"passport_new","approved":true}'};
  unavailable(await naturalSetup(forged).classify(natural));
});
test("natural-language transport failure is sanitized and not retried", async () => {
  const f = naturalSetup(() => { throw Error("PRIVATE REQUEST TEXT"); });
  const result = await f.classify(natural);
  unavailable(result);
  assert.equal(f.requests.length, 1);
  assert.equal(JSON.stringify(result).includes("PRIVATE REQUEST TEXT"), false);
});
test("natural-language classifier denies nonlocal environments before transport", async () => {
  const f = naturalSetup();
  process.env.GCLOUD_PROJECT = "not-the-demo-project";
  try {
    await assert.rejects(f.classify(natural), {code: "failed-precondition"});
    assert.equal(f.requests.length, 0);
  } finally {
    process.env.GCLOUD_PROJECT = local.GCLOUD_PROJECT;
  }
});
test("original fixture boundary continues to reject natural-language input", async () => {
  const f = setup();
  await assert.rejects(f.classify(natural), {code: "invalid-argument"});
  assert.equal(f.requests.length, 0);
});

test("expanded fixed scenarios use the same strict classifier contract",async()=>{
 for(const [fixtureId,journeyId] of [["en_both_records_missing","passport_after_both_records_missing"],["en_small_business","small_business_preparation"],["en_education_assistance","education_assistance_preparation"]]){
  const f=setup(response(journeyId));const result=await f.classify({fixtureId});
  assert.equal(result.plan.journeyId,journeyId);assert.equal(f.requests.length,1);assert.equal(result.plan.automaticallyExecuted,false);
 }
});

test("live consent remains confined to original six fixtures", () => {
 const approved = ["en_nic_loss","en_birth_missing","en_ambiguous",
   "si_nic_loss","ta_passport_renew","en_injection"];
 for(const fixtureId of LIFE_PATH_FIXTURE_IDS){
  if(approved.includes(fixtureId)){
   assert.deepEqual(requireApprovedLiveFixture({fixtureId}),{fixtureId});
  }else{
   assert.throws(()=>requireApprovedLiveFixture({fixtureId}),
     {code:"failed-precondition"});
  }
 }
 assert.equal(LIFE_PATH_FIXTURE_IDS.filter(f=>approved.includes(f)).length,6);
 assert.throws(()=>requireApprovedLiveFixture({fixtureId:"en_nic_loss",live:true}),
   {code:"invalid-argument"});
});
