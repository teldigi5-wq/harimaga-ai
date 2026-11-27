"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");

const {
  parseNotificationRequest,
  buildApplicationNotifications
} = require("../lib/notifications/notificationContracts");

const ID = randomUUID();
const NOW = 1800000000000;

const submitted = {
  status: "submitted_for_review",
  occurredAtMs: NOW - 2000
};

const active = {
  status: "under_review",
  occurredAtMs: NOW - 1000
};

const completed = {
  status: "review_completed",
  occurredAtMs: NOW
};

const correction = {
  ...completed,
  status: "correction_requested"
};

const build = (
  milestones = [submitted, active, completed],
  language = "en"
) => buildApplicationNotifications(
  ID, language, milestones, NOW
);

// 01

test("notification requests accept only supported languages", () => {
  for (const language of ["en", "si", "ta"]) {
    const data = {applicationId: ID, language};

    const parsed = parseNotificationRequest(data);

    assert.deepEqual(parsed, data);
    assert.ok(Object.isFrozen(parsed));
  }
});

// 02

test("injected fields invalid languages and accessors fail closed", () => {
  let invoked = false;

  const getter = {applicationId: ID};

  Object.defineProperty(getter, "language", {
    enumerable: true,
    get() {
      invoked = true;
      return "en";
    }
  });

  for (const invalid of [
    {applicationId: ID, language: "fr"},
    {applicationId: ID, language: "EN"},
    {applicationId: ID},
    {applicationId: "../bad", language: "en"},
    {applicationId: ID, language: "en", ownerUid: "other"},
    getter,
    new Proxy({applicationId: ID, language: "en"}, {}),
    null,
    []
  ]) {
    assert.throws(
      () => parseNotificationRequest(invalid),
      {code: "invalid-argument"}
    );
  }

  assert.equal(invoked, false);
});

// 03

test("notification IDs are stable across language changes", () => {
  const en = build();
  const si = build(undefined, "si");
  const ta = build(undefined, "ta");

  assert.deepEqual(
    en.items.map(item => item.notificationId),
    si.items.map(item => item.notificationId)
  );

  assert.deepEqual(
    en.items.map(item => item.notificationId),
    ta.items.map(item => item.notificationId)
  );

  assert.match(si.items[0].title, /[\u0D80-\u0DFF]/);
  assert.match(ta.items[0].title, /[\u0B80-\u0BFF]/);

  assert.notEqual(en.items[0].title, si.items[0].title);
  assert.notEqual(si.items[0].title, ta.items[0].title);
});

// 04

test("notifications represent only actual application milestones", () => {
  assert.equal(build([submitted]).items.length, 1);

  assert.deepEqual(
    build([submitted, active]).items.map(item => item.status),
    ["submitted_for_review", "under_review"]
  );

  assert.deepEqual(
    build([submitted, active, correction])
      .items.map(item => item.status),
    [
      "submitted_for_review",
      "under_review",
      "correction_requested"
    ]
  );
});

// 05

test("duplicate reversed and unsupported milestones are denied", () => {
  for (const milestones of [
    [],
    [active],
    [submitted, submitted],
    [submitted, completed],
    [submitted, active, active],
    [submitted, active, completed, correction],
    [submitted, active, {...completed, status: "approved"}]
  ]) {
    assert.throws(
      () => build(milestones),
      {code: "data-loss"}
    );
  }
});

// 06

test("corrupted timestamps and private milestone fields are denied", () => {
  for (const milestones of [
    [{...submitted, occurredAtMs: 0}],
    [{...submitted, occurredAtMs: NOW + 1}],
    [submitted, {...active, occurredAtMs: NOW - 3000}],
    [{...submitted, actorUid: "officer"}],
    [null],
    new Array(1)
  ]) {
    assert.throws(
      () => build(milestones),
      {code: "data-loss"}
    );
  }
});

// 07

test("notification projections are deterministic and immutable", () => {
  const first = build();
  const second = build();

  assert.deepEqual(first, second);

  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(first.items));

  for (const item of first.items) {
    assert.ok(Object.isFrozen(item));
  }
});

// 08

test("notifications contain restricted public fields only", () => {
  for (const language of ["en", "si", "ta"]) {
    const result = build(undefined, language);

    assert.equal(result.prototype, true);
    assert.equal(result.manualVerificationRequired, true);

    for (const item of result.items) {
      assert.deepEqual(
        Object.keys(item).sort(),
        [
          "applicationId",
          "message",
          "notificationId",
          "occurredAtMs",
          "status",
          "title"
        ]
      );
    }

    for (const forbidden of [
      "ownerUid",
      "actorUid",
      "lockId",
      "contentBase64",
      "contentSha256",
      "authorizationVersion"
    ]) {
      assert.equal(
        JSON.stringify(result).includes(forbidden),
        false
      );
    }

    assert.ok(result.disclaimer.length > 0);
  }
});
