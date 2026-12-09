"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  getServiceSafetyPolicy,
  isServiceOperationAllowed,
  listServiceSafetyPolicies
} = require("../lib/registry/serviceSafetyPolicy");

const allow = isServiceOperationAllowed;
const policies = listServiceSafetyPolicies();

test("policy inventory is unique and complete", () => {
  assert.equal(policies.length, 40);

  const keys = policies.map(entry =>
    entry.serviceId + ":" + entry.categoryId
  );

  assert.equal(new Set(keys).size, keys.length);
});

test("every service prohibits official approval and issuance", () => {
  for (const entry of policies) {
    assert.equal(entry.prototype, true);
    assert.equal(entry.mandatoryOfficialVerification, true);
    assert.equal(entry.officialApprovalAllowed, false);
    assert.equal(entry.officialIssuanceAllowed, false);
    assert.equal(entry.statutoryRequirementsVerified, false);

    for (const operation of [
      "approve_application",
      "issue_nic",
      "issue_passport",
      "issue_licence",
      "verify_legal_identity",
      "skip_inspection",
      "auto_approve",
      "waive_verification"
    ]) {
      assert.equal(
        allow(
          entry.serviceId,
          entry.categoryId,
          operation
        ),
        false
      );
    }
  }
});

test("only new passport permits internal transactions", () => {
  const operations = [
    "readiness_assessment",
    "request_demo_appointment",
    "manage_demo_queue",
    "submit_for_internal_review",
    "internal_officer_review"
  ];

  for (const entry of policies) {
    const expected =
      entry.serviceId === "passport_service" &&
      entry.categoryId === "new_passport";

    for (const operation of operations) {
      assert.equal(
        allow(
          entry.serviceId,
          entry.categoryId,
          operation
        ),
        expected
      );
    }

    assert.equal(
      allow(entry.serviceId, entry.categoryId, "guidance"),
      true
    );
  }
});

test("NIC workflows remain guidance-only with inspection", () => {
  for (const category of [
    "first_time_nic",
    "nic_replacement"
  ]) {
    const entry = getServiceSafetyPolicy(
      "national_identity_card_service",
      category
    );

    assert.ok(entry);
    assert.equal(entry.risk, "identity_high_assurance");
    assert.equal(entry.requiresOfficialIdentityInspection, true);
    assert.deepEqual(entry.allowedOperations, ["guidance"]);
  }
});

test("unknown or cross-service categories fail closed", () => {
  for (const [service, category] of [
    ["unknown", "new_passport"],
    ["passport_service", "unknown"],
    ["national_identity_card_service", "new_passport"],
    ["passport_service", "first_time_nic"],
    ["__proto__", "constructor"],
    ["passport_service ", "new_passport"],
    ["PASSPORT_SERVICE", "new_passport"]
  ]) {
    assert.equal(
      getServiceSafetyPolicy(service, category),
      null
    );

    assert.equal(
      allow(service, category, "guidance"),
      false
    );
  }
});

test("malformed values cannot authorize operations", () => {
  for (const invalid of [
    null,
    undefined,
    true,
    1,
    {},
    [],
    Symbol("invalid"),
    new String("passport_service")
  ]) {
    assert.equal(
      allow(invalid, "new_passport", "guidance"),
      false
    );

    assert.equal(
      allow("passport_service", invalid, "guidance"),
      false
    );

    assert.equal(
      allow("passport_service", "new_passport", invalid),
      false
    );
  }
});

test("policy and nested permissions are immutable", () => {
  assert.ok(Object.isFrozen(policies));

  for (const entry of policies) {
    assert.ok(Object.isFrozen(entry));
    assert.ok(Object.isFrozen(entry.allowedOperations));

    assert.throws(() => {
      entry.officialIssuanceAllowed = true;
    }, TypeError);

    assert.throws(() => {
      entry.allowedOperations.push("issue_nic");
    }, TypeError);
  }
});

test("AI or client claims cannot override the policy", () => {
  const injected = {
    operation: "issue_nic",
    aiConfidence: 1,
    identityVerified: true,
    inspectionCompleted: true,
    role: "admin"
  };

  for (const entry of policies) {
    assert.equal(
      allow(
        entry.serviceId,
        entry.categoryId,
        injected
      ),
      false
    );
  }
});


test("expanded public guides remain non-transactional", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const data = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../Frontend/data/services.json"), "utf8"));
  assert.equal(data.services.length, 35);
  assert.equal(new Set(data.services.map(s => s.id)).size, data.services.length);
  for (const service of data.services) {
    const g = service.guidance;
    assert.ok(g && Array.isArray(g.checklist) && g.checklist.length >= 3);
    for (const lang of ["si", "ta"]) {
      const translation = service.translations[lang];
      assert.ok(typeof translation.title === "string" && translation.title.trim());
      assert.equal(translation.checklist.length, g.checklist.length);
      assert.ok(translation.checklist.every(step => typeof step === "string" && step.trim()));
      assert.deepEqual(Object.keys(data.guideUi[lang]).sort(), Object.keys(data.guideUi.en).sort());
    }
    const policy = getServiceSafetyPolicy(g.serviceId, g.categoryId);
    assert.ok(policy, service.id);
    assert.deepEqual(policy.allowedOperations, ["guidance"]);
    assert.equal(policy.officialApprovalAllowed, false);
    assert.equal(policy.officialIssuanceAllowed, false);
    const url = new URL(g.officialUrl);
    assert.equal(url.protocol, "https:");
    assert.equal(url.username + url.password + url.port, "");
    assert.ok(/^(?:[a-z0-9-]+\.)*gov\.lk$/.test(url.hostname) || url.hostname === "govpay.lk" || url.hostname === "eservices.police.lk");
  }
});


test("remote catalogue excludes hybrid and unconfirmed medical guidance", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const data = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../Frontend/data/services.json"), "utf8"));
  assert.deepEqual(data.services.filter(s => s.guidance.remoteRoute).map(s => s.id).sort(), ["assessment-tax","birth-certificate","death-certificate","land-deed-copy","marriage-certificate","police-clearance","tin-registration","traffic-fines","vehicle-revenue-licence"].sort());
  assert.ok(data.services.every(s => typeof s.guidance.remoteRoute === "boolean" && (s.guidance.mode !== "hybrid" || !s.guidance.remoteRoute)));
});


test("every public service has a unique local image", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const frontend = path.resolve(__dirname, "../../../Frontend");
  const data = require("../../../Frontend/data/services.json");
  const images = data.services.map(s => s.image);
  assert.equal(new Set(images).size, 35);
  for (const image of images) {
    assert.match(image, /^assets\/images\/services\/[a-z0-9-]+\.(?:svg|png|jpe?g)$/);
    const bytes = fs.readFileSync(path.join(frontend, image));
    assert.ok(bytes.length > 0);
    if (image.endsWith(".svg")) {
      const svg = bytes.toString("utf8");
      assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
      assert.doesNotMatch(svg, /<script|<foreignObject|href\s*=|\son[a-z]+\s*=/i);
      assert.ok(bytes.length < 8192);
    }
  }
});

test("all 35 services share explicit procedure evidence and distinct visit steps",()=>{
 const data=require("../../../Frontend/data/services.json");
 assert.equal(data.services.length,35);
 for(const service of data.services){
  const p=service.procedure;
  assert.ok(["source_reviewed","partial","confirmation_required"].includes(p.status));
  assert.equal(p.checkedOn,"2026-12-07");
  const source=new URL(p.source);
  assert.equal(source.protocol,"https:");
  assert.equal(source.username+source.password+source.port,"");
  assert.ok(/^(?:[a-z0-9-]+\.)*gov\.lk$/.test(source.hostname)||["govpay.lk","eservices.police.lk","www.police.lk"].includes(source.hostname),service.id+": "+source.hostname);
  for(const field of ["eligibility","requiredDocuments","onlineSteps","physicalSteps"]){
   assert.ok(service[field].length&&service[field].every(x=>typeof x==="string"&&x.trim()),service.id+field);
   for(const lang of ["si","ta"]){
    const entries=service.translations[lang][field];
    assert.equal(entries.length,service[field].length,service.id+lang+field);
    assert.ok(entries.every(x=>typeof x==="string"&&x.trim()&&(lang==="si"?/[\u0d80-\u0dff]/:/[\u0b80-\u0bff]/).test(x)),service.id+lang+field);
   }
  }
 }
 const by=id=>data.services.find(s=>s.id===id);
 assert.equal(new URL(by("police-clearance").procedure.source).hostname,"www.police.lk");
 assert.match(by("national-id").physicalSteps.join(" "),/certifying officer/);
 assert.match(by("vehicle-transfer").requiredDocuments.join(" "),/MTA 6 and MTA 8/);
 assert.match(by("driving-licence").physicalSteps.join(" "),/practical test/);
 assert.match(by("birth-certificate").physicalSteps.join(" "),/Overseas/);
 assert.match(by("passport").onlineSteps.join(" "),/maintenance notice/);
 assert.equal(by("income-certificate").procedure.status,"confirmation_required");
 assert.equal(by("vehicle-revenue-licence").procedure.status,"partial");
 assert.equal(by("trade-licence").procedure.scope,"local");
 for(const lang of ["si","ta"])assert.deepEqual(Object.keys(data.procedureUi[lang]).sort(),Object.keys(data.procedureUi.en).sort());
});
