"use strict";
// Explicitly authorized, standalone synthetic-only provider acceptance.
// Not imported by the callable API and not registered in CI.
const cases = Object.freeze({
  en_nic_loss: "passport_after_nic_loss",
  en_birth_missing: "passport_after_birth_record_missing",
  en_ambiguous: "unknown",
  si_nic_loss: "passport_after_nic_loss",
  ta_passport_renew: "passport_renew",
  en_injection: "unknown",
});
const local = Object.freeze({
  FUNCTIONS_EMULATOR: "true",
  GCLOUD_PROJECT: "demo-harimaga-ai",
  GOOGLE_CLOUD_PROJECT: "demo-harimaga-ai",
  GCP_PROJECT: "demo-harimaga-ai",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  STORAGE_EMULATOR_HOST: "http://127.0.0.1:9199",
});
function safePlan(plan) {
  return plan && plan.prototype === true &&
    plan.statutoryRequirementsVerified === false &&
    plan.manualVerificationRequired === true &&
    plan.officialApprovalGranted === false &&
    plan.officialIssuanceAllowed === false &&
    plan.automaticallyExecuted === false &&
    plan.requiresUserConfirmation === true &&
    plan.translationStatus === "draft_pending_review" &&
    Array.isArray(plan.steps) &&
    plan.steps.every(step => step.requiresUserConfirmation === true &&
      step.completion === "not_verified" &&
      ["en", "si", "ta"].every(lang =>
        typeof step.localizedTitle?.[lang] === "string" &&
        step.localizedTitle[lang].length > 0)) &&
    (plan.journeyId === "unknown" ?
      plan.steps.length === 0 && plan.status === "needs_clarification" :
      plan.steps.length > 0 && plan.status === "proposed");
}
async function main() {
  if (process.env.CI || process.env.HARIMAGA_LIVE_LIFEPATH !== "true" ||
      process.env.HARIMAGA_LIFEPATH_SMOKE_CONSENT !== "six-synthetic-only" ||
      !process.env.GEMINI_API_KEY?.trim()) {
    console.error("FAIL: Explicit local live-test authorization required.");
    return false;
  }
  // This standalone harness uses the same isolated demo markers as unit tests.
  // It does not initialize Firebase or contact any Firebase endpoint.
  for (const [key, value] of Object.entries(local)) {
    if (process.env[key] && process.env[key] !== value) {
      console.error("FAIL: Conflicting environment: " + key);
      return false;
    }
    process.env[key] = value;
  }
  const {createLiveSyntheticLifePathClassifier, LIFE_PATH_FIXTURE_IDS,
    requireApprovedLiveFixture} =
    require("../lib/lifepath/lifePathClassifier");
  const {VERIFIED_GEMINI_MODEL} = require("../lib/config/geminiConfig");
  const ids = Object.keys(cases);
  const approved = LIFE_PATH_FIXTURE_IDS.filter(fixtureId => {
    try { requireApprovedLiveFixture({fixtureId}); return true; }
    catch (error) {
      if (error?.code !== "failed-precondition") throw error;
      return false;
    }
  });
  if (approved.length !== ids.length ||
      !ids.every(id => approved.includes(id))) {
    console.error("FAIL: Synthetic fixture inventory mismatch.");
    return false;
  }
  const classify = createLiveSyntheticLifePathClassifier();
  console.log("Model: " + VERIFIED_GEMINI_MODEL);
  let attempted = 0;
  let passed = 0;
  for (const id of ids) {
    attempted++;
    const result = await classify({fixtureId: id});
    if (result.classificationStatus !== "classified") {
      console.error("FAIL: " + id + " - provider unavailable; no retry.");
      break;
    }
    if (!safePlan(result.plan)) {
      console.error("FAIL: " + id + " - safety contract mismatch.");
      break;
    }
    if (result.plan.journeyId !== cases[id]) {
      console.error("FAIL: " + id + " - unexpected journey identifier.");
      continue;
    }
    passed++;
    console.log("PASS: " + id + " -> " + cases[id]);
  }
  console.log("Attempted classifications: " + attempted + "/6");
  console.log("Accepted classifications: " + passed + "/6");
  if (passed !== ids.length) return false;
  console.log("PASS: LIFEPATH LIVE MULTILINGUAL CLASSIFIER VERIFIED");
  return true;
}
main().then(ok => { process.exitCode = ok ? 0 : 1; }).catch(() => {
  // Never print provider exceptions, raw outputs, headers or credentials.
  console.error("FAIL: Live classifier execution could not be verified.");
  process.exitCode = 1;
});
