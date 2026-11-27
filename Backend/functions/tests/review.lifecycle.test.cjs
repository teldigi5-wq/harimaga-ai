"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");

const {
  REVIEW_LOCK_DURATION_MS
} = require("../lib/reviews/reviewTypes");

const {
  parseClaimReviewRequest,
  parseCompleteReviewRequest,
  isReviewState
} = require("../lib/reviews/reviewValidation");

const {
  claimReview,
  requireActiveReviewLock,
  completeReview
} = require("../lib/reviews/reviewLifecycle");

const NOW = 1800000000000;

const target = Object.freeze({
  applicationId: randomUUID(),
  departmentId: "department_immigration_emigration"
});

const officer = Object.freeze({
  role: "officer",
  departmentId: target.departmentId,
  authorizationVersion: 1
});

const citizen = Object.freeze({
  role: "citizen",
  departmentId: null,
  authorizationVersion: null
});

const admin = Object.freeze({
  role: "admin",
  departmentId: null,
  authorizationVersion: 1
});

const foreignOfficer = Object.freeze({
  ...officer,
  departmentId: "department_registrar_general"
});

const A = "synthetic-officer-a";
const B = "synthetic-officer-b";

const claim = (
  previous = null,
  grant = officer,
  uid = A,
  now = NOW,
  lock = randomUUID()
) => claimReview(
  target,
  previous,
  grant,
  uid,
  lock,
  now
);

const finish = (
  state,
  outcome = "review_completed",
  grant = officer,
  uid = A,
  lock = state.reviewLockId,
  now = NOW + 1000
) => completeReview(
  target,
  state,
  grant,
  uid,
  lock,
  outcome,
  now
);

// 01

test("claim request accepts only application identifier",
  () => {
    const data = {
      applicationId: target.applicationId
    };

    const parsed = parseClaimReviewRequest(data);

    assert.deepEqual(parsed, data);
    assert.ok(Object.isFrozen(parsed));

    for (const value of [
      {...data, officerUid: A},
      {...data, departmentId: target.departmentId},
      {...data, expiresAtMs: NOW},
      {applicationId: "../invalid"}
    ]) {
      assert.throws(
        () => parseClaimReviewRequest(value),
        {code: "invalid-argument"}
      );
    }
  }
);

// 02

test("completion request permits only controlled outcomes",
  () => {
    const data = {
      applicationId: target.applicationId,
      lockId: randomUUID(),
      outcome: "review_completed"
    };

    assert.deepEqual(
      parseCompleteReviewRequest(data),
      data
    );

    assert.ok(Object.isFrozen(
      parseCompleteReviewRequest(data)
    ));

    for (const value of [
      {...data, outcome: "approved"},
      {...data, outcome: "rejected"},
      {...data, evidenceVerified: true},
      {...data, officerUid: A},
      {...data, lockId: "../invalid"}
    ]) {
      assert.throws(
        () => parseCompleteReviewRequest(value),
        {code: "invalid-argument"}
      );
    }
  }
);

// 03

test("malicious accessors proxies and hidden fields are rejected",
  () => {
    let invoked = false;

    const malicious = {};

    Object.defineProperty(malicious, "applicationId", {
      enumerable: true,
      get() {
        invoked = true;
        return target.applicationId;
      }
    });

    const hidden = {
      applicationId: target.applicationId
    };

    Object.defineProperty(hidden, "ownerUid", {
      value: A,
      enumerable: false
    });

    for (const data of [
      malicious,
      hidden,
      new Proxy({
        applicationId: target.applicationId
      }, {}),
      null,
      []
    ]) {
      assert.throws(
        () => parseClaimReviewRequest(data),
        {code: "invalid-argument"}
      );
    }

    assert.equal(invoked, false);
  }
);

// 04

test("same-department officer obtains exclusive review lease",
  () => {
    const state = claim();

    assert.equal(state.status, "under_review");
    assert.equal(state.assignedOfficerUid, A);
    assert.equal(state.reviewLockOwnerUid, A);
    assert.equal(state.reviewerAuthorizationVersion, 1);
    assert.equal(state.revision, 1);

    assert.equal(
      state.reviewLockExpiresAtMs,
      NOW + REVIEW_LOCK_DURATION_MS
    );

    assert.equal(isReviewState(state), true);
    assert.ok(Object.isFrozen(state));
  }
);

// 05

test("citizens administrators and other departments cannot claim",
  () => {
    for (const grant of [
      citizen,
      admin,
      foreignOfficer
    ]) {
      assert.throws(
        () => claim(null, grant),
        {code: "permission-denied"}
      );
    }
  }
);

// 06

test("active officer claim retries do not renew lease",
  () => {
    const state = claim();

    const retry = claim(
      state,
      officer,
      A,
      NOW + 1000
    );

    assert.deepEqual(retry, state);

    assert.equal(
      retry.reviewLockExpiresAtMs,
      state.reviewLockExpiresAtMs
    );
  }
);

// 07

test("another officer cannot acquire an active lock",
  () => {
    const state = claim();

    assert.throws(
      () => claim(
        state,
        officer,
        B,
        NOW + 1000
      ),
      {code: "aborted"}
    );
  }
);

// 08

test("expired locks can be acquired by another authorized officer",
  () => {
    const state = claim();

    const next = claim(
      state,
      officer,
      B,
      state.reviewLockExpiresAtMs
    );

    assert.equal(next.assignedOfficerUid, B);
    assert.equal(next.reviewLockOwnerUid, B);
    assert.equal(next.revision, 2);

    assert.notEqual(
      next.reviewLockId,
      state.reviewLockId
    );

    assert.equal(isReviewState(next), true);
  }
);

// 09

test("stale lock identifiers cannot authorize a new lease",
  () => {
    const state = claim();

    const next = claim(
      state,
      officer,
      A,
      state.reviewLockExpiresAtMs
    );

    assert.throws(
      () => requireActiveReviewLock(
        target,
        next,
        officer,
        A,
        state.reviewLockId,
        next.updatedAtMs
      ),
      {code: "permission-denied"}
    );
  }
);

// 10

test("expired leases cannot record review outcomes",
  () => {
    const state = claim();

    assert.throws(
      () => finish(
        state,
        "review_completed",
        officer,
        A,
        state.reviewLockId,
        state.reviewLockExpiresAtMs
      ),
      {code: "permission-denied"}
    );
  }
);

// 11

test("unassigned officers and unauthorized roles cannot finish",
  () => {
    const state = claim();

    for (const grant of [
      citizen,
      admin,
      foreignOfficer
    ]) {
      assert.throws(
        () => finish(state, "review_completed", grant),
        {code: "permission-denied"}
      );
    }

    assert.throws(
      () => finish(
        state,
        "review_completed",
        officer,
        B
      ),
      {code: "permission-denied"}
    );
  }
);

// 12

test("changed authorization versions invalidate existing review locks",
  () => {
    const state = claim();

    const changed = {
      ...officer,
      authorizationVersion: 2
    };

    assert.throws(
      () => finish(
        state,
        "review_completed",
        changed
      ),
      {code: "permission-denied"}
    );

    assert.throws(
      () => claim(
        state,
        changed,
        A,
        NOW + 1000
      ),
      {code: "aborted"}
    );
  }
);

// 13

test("review completion clears the lease without establishing approval",
  () => {
    const original = claim();

    const result = finish(original);

    assert.equal(result.status, "review_completed");
    assert.equal(result.reviewLockId, null);
    assert.equal(result.reviewLockOwnerUid, null);
    assert.equal(result.reviewLockExpiresAtMs, null);
    assert.equal(result.revision, 2);

    assert.equal(result.prototype, true);
    assert.equal(result.manualVerificationRequired, true);
    assert.equal("approved" in result, false);

    assert.equal(original.status, "under_review");
    assert.ok(Object.isFrozen(result));
    assert.equal(isReviewState(result), true);
  }
);

// 14

test("correction requests are supported and final states cannot reopen",
  () => {
    const initial = claim();

    const correction = finish(
      initial,
      "correction_requested"
    );

    assert.equal(
      correction.status,
      "correction_requested"
    );

    assert.equal(isReviewState(correction), true);

    assert.throws(
      () => claim(
        correction,
        officer,
        A,
        NOW + REVIEW_LOCK_DURATION_MS
      ),
      {code: "failed-precondition"}
    );

    assert.throws(
      () => finish(
        correction,
        "review_completed",
        officer,
        A,
        initial.reviewLockId
      ),
      {code: "permission-denied"}
    );

    assert.throws(
      () => claim(
        finish(initial),
        officer,
        A,
        NOW + REVIEW_LOCK_DURATION_MS
      ),
      {code: "failed-precondition"}
    );
  }
);

// 15

test("corrupted or cross-application review state fails closed",
  () => {
    const state = claim();

    for (const malformed of [
      {...state, revision: 0},
      {...state, reviewLockOwnerUid: B},
      {...state, applicationId: randomUUID()},
      {...state, reviewLockExpiresAtMs: NOW},
      {...state, manualVerificationRequired: false},
      {...state, unexpected: true}
    ]) {
      assert.throws(
        () => claim(
          malformed,
          officer,
          A,
          NOW + 1000
        ),
        {code: "data-loss"}
      );
    }
  }
);

// 16

test("invalid clocks and unsupported final outcomes fail closed",
  () => {
    const state = claim();

    assert.throws(
      () => claim(
        state,
        officer,
        A,
        NOW - 1
      ),
      {code: "data-loss"}
    );

    assert.throws(
      () => claim(
        null,
        officer,
        A,
        Number.MAX_SAFE_INTEGER
      ),
      {code: "data-loss"}
    );

    assert.throws(
      () => finish(state, "approved"),
      {code: "invalid-argument"}
    );
  }
);
