"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");

const {
  parseTrackingPage,
  parseTrackingApplicationId,
  projectTrackingSummary,
  projectOfficerQueueItem
} = require("../lib/tracking/trackingContracts");

const {
  claimReview,
  completeReview
} = require("../lib/reviews/reviewLifecycle");

const NOW = 1800000000000;

const OFFICER = "synthetic-tracking-officer";
const OTHER = "synthetic-tracking-other";

const grant = {
  role: "officer",
  departmentId: "department_immigration_emigration",
  authorizationVersion: 1
};

const application = Object.freeze({
  schemaVersion: 1,
  applicationId: randomUUID(),
  ownerUid: "synthetic-tracking-citizen",
  serviceId: "passport_service",
  categoryId: "new_passport",
  departmentId: grant.departmentId,
  internalServiceCode: "INTERNAL-PP-01",
  configurationVersion: "prototype-v1",
  verificationStatus: "unverified_prototype",
  status: "submitted_for_review",
  readinessStatus: "requires_review",
  consistencyMode: "not_run",
  submittedAtMs: NOW - 1000,
  requestFingerprint: "a".repeat(64),
  evidence: [
    "national_identity_card",
    "birth_certificate"
  ].map(documentTypeId => ({
    documentId: randomUUID(),
    version: 1,
    documentTypeId,
    contentSha256: "b".repeat(64),
    reservationId: randomUUID(),
    storageGeneration: "123456789",
    expiresAtMs: NOW + 86400000
  })),
  prototype: true,
  manualVerificationRequired: true,
  acknowledgePrototype: true
});

const state = claimReview(
  application,
  null,
  grant,
  OFFICER,
  randomUUID(),
  NOW
);

const summary = (review = null, now = NOW) =>
  projectTrackingSummary(
    application,
    review,
    now
  );

const queue = (
  review = null,
  uid = OFFICER,
  version = 1,
  now = NOW
) => projectOfficerQueueItem(
  application,
  review,
  uid,
  version,
  now
);

// 01

test("tracking pagination accepts bounded immutable requests", () => {
  const first = {limit: 10, cursor: null};

  const next = {
    limit: 1,
    cursor: randomUUID()
  };

  assert.deepEqual(parseTrackingPage(first), first);
  assert.deepEqual(parseTrackingPage(next), next);

  assert.ok(Object.isFrozen(
    parseTrackingPage(first)
  ));
});

// 02

test("oversized malformed and client-scoped requests fail closed",
  () => {
    for (const invalid of [
      {limit: 11, cursor: null},
      {limit: 0, cursor: null},
      {limit: 1.5, cursor: null},
      {limit: "10", cursor: null},
      {limit: 1, cursor: "../invalid"},
      {limit: 1},
      {limit: 1, cursor: null, ownerUid: "other"},
      {limit: 1, cursor: null, departmentId: "other"},
      null,
      []
    ]) {
      assert.throws(
        () => parseTrackingPage(invalid),
        {code: "invalid-argument"}
      );
    }
  }
);

// 03

test("status lookup accepts only an application UUID", () => {
  assert.equal(
    parseTrackingApplicationId({
      applicationId: application.applicationId
    }),
    application.applicationId
  );

  for (const invalid of [
    {applicationId: "../invalid"},
    {applicationId: application.applicationId, ownerUid: "other"},
    {applicationId: application.applicationId, lockId: randomUUID()}
  ]) {
    assert.throws(
      () => parseTrackingApplicationId(invalid),
      {code: "invalid-argument"}
    );
  }
});

// 04

test("accessors and proxy tracking requests are rejected", () => {
  let invoked = false;

  const malicious = {cursor: null};

  Object.defineProperty(malicious, "limit", {
    enumerable: true,
    get() {
      invoked = true;
      return 10;
    }
  });

  assert.throws(
    () => parseTrackingPage(malicious),
    {code: "invalid-argument"}
  );

  assert.throws(
    () => parseTrackingPage(
      new Proxy({limit: 10, cursor: null}, {})
    ),
    {code: "invalid-argument"}
  );

  assert.equal(invoked, false);
});

// 05

test("unreviewed applications expose submission status", () => {
  const result = summary();

  assert.equal(result.status, "submitted_for_review");
  assert.equal(result.reviewRevision, 0);

  assert.equal(
    result.updatedAtMs,
    application.submittedAtMs
  );

  assert.equal(result.prototype, true);
  assert.equal(result.manualVerificationRequired, true);
});

// 06

test("active and expired review leases preserve persisted status",
  () => {
    const active = summary(state);

    assert.equal(active.status, "under_review");
    assert.equal(active.reviewRevision, 1);

    const expired = summary(
      state,
      state.reviewLockExpiresAtMs
    );

    assert.equal(expired.status, "under_review");

    assert.equal(
      queue(null).leaseAvailability,
      "available"
    );

    assert.equal(
      queue(state).leaseAvailability,
      "assigned_to_you"
    );

    assert.equal(
      queue(state, OTHER).leaseAvailability,
      "locked"
    );

    assert.equal(
      queue(state, OFFICER, 2).leaseAvailability,
      "locked"
    );

    assert.equal(
      queue(
        state,
        OTHER,
        1,
        state.reviewLockExpiresAtMs
      ).leaseAvailability,
      "available"
    );
  }
);

// 07

test("terminal review outcomes remain visible without approval",
  () => {
    for (const outcome of [
      "review_completed",
      "correction_requested"
    ]) {
      const completed = completeReview(
        application,
        state,
        grant,
        OFFICER,
        state.reviewLockId,
        outcome,
        NOW + 1000
      );

      const result = summary(
        completed,
        NOW + 1000
      );

      assert.equal(result.status, outcome);
      assert.equal(result.reviewRevision, 2);
      assert.equal(result.manualVerificationRequired, true);
      assert.equal("approved" in result, false);

      assert.equal(
        queue(
          completed,
          OFFICER,
          1,
          NOW + 1000
        ).leaseAvailability,
        "closed"
      );
    }
  }
);

// 08

test("public projections exclude private authorization and storage data",
  () => {
    for (const result of [
      summary(state),
      queue(state)
    ]) {
      const serialized = JSON.stringify(result);

      for (const forbidden of [
        application.ownerUid,
        OFFICER,
        state.reviewLockId,
        application.requestFingerprint,
        application.evidence[0].contentSha256,
        "ownerUid",
        "assignedOfficerUid",
        "reviewLockId",
        "authorizationVersion",
        "reservationId",
        "storageGeneration",
        "contentBase64"
      ]) {
        assert.equal(
          serialized.includes(forbidden),
          false
        );
      }

      assert.ok(Object.isFrozen(result));
      assert.ok(Object.isFrozen(result.documents));
      assert.ok(Object.isFrozen(result.documents[0]));
    }
  }
);

// 09

test("corrupted and cross-application review records are denied",
  () => {
    for (const review of [
      {...state, applicationId: randomUUID()},
      {...state, revision: 0},
      {...state, updatedAtMs: NOW + 1},
      {...state, prototype: false},
      {...state, unexpected: true}
    ]) {
      assert.throws(
        () => summary(review),
        {code: "data-loss"}
      );
    }

    assert.throws(
      () => summary(null, application.submittedAtMs - 1),
      {code: "data-loss"}
    );
  }
);

// 10

test("officer queue identifies expired bound evidence independently",
  () => {
    assert.equal(
      queue().boundEvidenceExpired,
      false
    );

    assert.equal(
      queue(
        null,
        OFFICER,
        1,
        application.evidence[0].expiresAtMs
      ).boundEvidenceExpired,
      true
    );
  }
);
