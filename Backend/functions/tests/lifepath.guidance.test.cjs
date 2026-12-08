"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {buildLifePath, LIFE_PATH_INTENTS} = require("../lib/lifepath/lifePathEngine");
const {getLifePathGuidance} = require("../lib/lifepath/lifePathGuidance");
const plans = () => LIFE_PATH_INTENTS.map(journeyId => buildLifePath({journeyId}));
const steps = () => plans().flatMap(p => p.steps);
const languages = value => {
  assert.deepEqual(Object.keys(value).sort(), ["en", "si", "ta"]);
  assert.ok(value.en.trim());
  assert.match(value.si, /[\u0D80-\u0DFF]/u);
  assert.match(value.ta, /[\u0B80-\u0BFF]/u);
  assert.ok(Object.isFrozen(value));
};
test("all fourteen journeys have localized server-owned steps", () => {
  assert.equal(plans().filter(p => p.status === "proposed").length, 14);
  for (const s of steps()) {
    languages(s.localizedTitle);
    assert.equal(s.localizedTitle.en, s.title);
    assert.equal(s.translationStatus, "draft_pending_review");
  }
});
test("all guidance steps link to a specific official source", () => {
  const allowed = new Set(["www.immigration.gov.lk", "drp.gov.lk", "rgd.gov.lk",
    "www.rgd.gov.lk", "dmt.gov.lk", "erl1.gov.lk", "www.colombo.mc.gov.lk",
    "tourism.cp.gov.lk", "www.ird.gov.lk", "www.haputale.ds.gov.lk", "www.presidentsfund.gov.lk"]);
  const refs = new Set();
  for (const s of steps().filter(s => s.operation === "guidance")) {
    const u = new URL(s.officialSource.url);
    assert.equal(u.protocol, "https:");
    assert.ok(allowed.has(u.hostname));
    assert.equal(u.username + u.password, "");
    assert.ok(["2026-11-28","2026-12-07"].includes(s.officialSource.checkedOn));
    assert.equal(s.officialSource.statutoryRequirementsVerified, false);
    refs.add(u.href);
  }
  assert.equal(refs.size, 12);
});
test("prototype operations are not represented as official services", () => {
  for (const s of steps().filter(s => s.operation !== "guidance")) {
    assert.equal(s.officialSource, null);
    assert.equal(s.serviceId, "passport_service");
    assert.equal(s.categoryId, "new_passport");
  }
});
test("review status distinguishes full-page review from indexed evidence", () => {
  const by = id => buildLifePath({journeyId: id}).steps[0].officialSource;
  for (const id of ["passport_new", "passport_renew", "driving_first", "driving_renew"]) {
    assert.equal(by(id).reviewStatus, "indexed_only");
  }
  for (const id of ["nic_first", "nic_replace", "birth_copy", "birth_record_search", "vehicle_guidance"]) {
    assert.equal(by(id).reviewStatus, "page_reviewed");
  }
});
test("clarification is localized and never suggests operations", () => {
  const p = buildLifePath({journeyId: "unknown"});
  languages(p.localizedClarification);
  assert.deepEqual(p.steps, []);
  for (const item of plans().filter(p => p.journeyId !== "unknown")) {
    assert.equal(item.localizedClarification, null);
  }
});
test("all localized plans retain the unverified safety boundaries", () => {
  for (const p of plans()) {
    languages(p.localizedDisclaimer);
    assert.equal(p.localizedDisclaimer.en, p.disclaimer);
    assert.equal(p.translationStatus, "draft_pending_review");
    for (const key of ["statutoryRequirementsVerified", "officialApprovalGranted",
      "officialIssuanceAllowed", "automaticallyExecuted"]) assert.equal(p[key], false);
    assert.equal(p.manualVerificationRequired, true);
    assert.equal(p.requiresUserConfirmation, true);
  }
});
test("guidance objects and official references are immutable", () => {
  for (const s of steps()) {
    assert.ok(Object.isFrozen(s));
    assert.ok(Object.isFrozen(s.localizedTitle));
    if (s.officialSource) {
      assert.ok(Object.isFrozen(s.officialSource));
      assert.throws(() => { s.officialSource.url = "https://example.com"; }, TypeError);
    }
  }
});
test("unmapped operation fails closed and cross-service sources remain distinct", () => {
  assert.throws(() => getLifePathGuidance("passport_service", "new_passport", "approve", "x"),
    {code: "failed-precondition"});
  const p = buildLifePath({journeyId: "passport_after_nic_loss"});
  assert.equal(new URL(p.steps[0].officialSource.url).hostname, "drp.gov.lk");
  assert.equal(new URL(p.steps[1].officialSource.url).hostname, "www.immigration.gov.lk");
  assert.equal(buildLifePath({journeyId: "passport_after_birth_record_missing"}).steps[0].officialSource.authority,
    "Registrar General's Department");
});
