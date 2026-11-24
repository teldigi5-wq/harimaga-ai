const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  requireCitizenOwnership,
  requireAssignedOfficer,
} = require("../lib/security/resourceAuthorization");

const citizen = {
  role: "citizen",
  departmentId: null,
  authorizationVersion: null,
};

const officer = {
  role: "officer",
  departmentId: "department_immigration_emigration",
  authorizationVersion: 1,
};

const admin = {
  role: "admin",
  departmentId: null,
  authorizationVersion: 1,
};

const now = 1700000000000;

const application = {
  departmentId: "department_immigration_emigration",
  assignedOfficerUid: "officer-a",
  reviewLockOwnerUid: "officer-a",
  reviewLockExpiresAtMs: now + 60000,
};

const denied = {code: "permission-denied"};

test("Resource: citizen can access their own resource", () => {
  assert.doesNotThrow(
    () => requireCitizenOwnership(
      citizen, "citizen-a", "citizen-a"
    )
  );
});

test("Resource: citizen cannot access another citizen's resource", () => {
  assert.throws(
    () => requireCitizenOwnership(
      citizen, "citizen-a", "citizen-b"
    ),
    denied
  );
});

test("Resource: privileged roles cannot bypass citizen ownership", () => {
  for (const grant of [officer, admin]) {
    assert.throws(
      () => requireCitizenOwnership(
        grant, "citizen-a", "citizen-a"
      ),
      denied
    );
  }
});

test("Resource: malformed ownership identifiers are rejected", () => {
  for (const uid of [
    undefined,
    null,
    "",
    " ",
    123,
    {},
    "users/another-user",
  ]) {
    assert.throws(
      () => requireCitizenOwnership(citizen, "citizen-a", uid),
      denied
    );
  }

  assert.throws(
    () => requireCitizenOwnership(citizen, "", ""),
    denied
  );
});

test("Resource: assigned officer with active review lock is accepted", () => {
  assert.doesNotThrow(
    () => requireAssignedOfficer(
      officer, "officer-a", application, now
    )
  );
});

test("Resource: cross-department officer access is denied", () => {
  assert.throws(
    () => requireAssignedOfficer(
      officer,
      "officer-a",
      {
        ...application,
        departmentId: "department_registrar_general",
      },
      now
    ),
    denied
  );
});

test("Resource: same-department unassigned officer is denied", () => {
  assert.throws(
    () => requireAssignedOfficer(
      officer, "officer-b", application, now
    ),
    denied
  );
});

test("Resource: missing or inconsistent review lock is denied", () => {
  for (const reviewLockOwnerUid of [
    undefined,
    null,
    "",
    "officer-b",
  ]) {
    assert.throws(
      () => requireAssignedOfficer(
        officer,
        "officer-a",
        {...application, reviewLockOwnerUid},
        now
      ),
      denied
    );
  }
});

test("Resource: expired and malformed review locks are denied", () => {
  for (const reviewLockExpiresAtMs of [
    undefined,
    null,
    now - 1,
    now,
    "1700000060000",
    NaN,
    Infinity,
    now + 0.5,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.throws(
      () => requireAssignedOfficer(
        officer,
        "officer-a",
        {...application, reviewLockExpiresAtMs},
        now
      ),
      denied
    );
  }
});

test("Resource: citizens and administrators cannot act as officers", () => {
  for (const grant of [citizen, admin]) {
    assert.throws(
      () => requireAssignedOfficer(
        grant, "officer-a", application, now
      ),
      denied
    );
  }
});

test("Resource: malformed resource data fails closed", () => {
  for (const resource of [
    undefined,
    null,
    {},
    {...application, departmentId: null},
    {...application, assignedOfficerUid: null},
  ]) {
    assert.throws(
      () => requireAssignedOfficer(
        officer, "officer-a", resource, now
      ),
      denied
    );
  }
});

test("Resource: invalid server clock values are rejected", () => {
  for (const clock of [
    NaN,
    Infinity,
    -1,
    0,
    1.5,
    "1700000000000",
  ]) {
    assert.throws(
      () => requireAssignedOfficer(
        officer, "officer-a", application, clock
      ),
      denied
    );
  }
});
