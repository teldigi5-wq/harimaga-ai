const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  resolveAuthorizationGrant,
  requireAuthorizedRole,
  requireOfficerDepartment,
} = require("../lib/security/authorizationGuards");

const officerRecord = {
  role: "officer",
  active: true,
  departmentId: "immigration",
  authorizationVersion: 1,
};

const adminRecord = {
  role: "admin",
  active: true,
  departmentId: null,
  authorizationVersion: 1,
};

const denied = {code: "permission-denied"};

test("Guard: ordinary citizen receives citizen grant", () => {
  assert.deepEqual(
    resolveAuthorizationGrant(undefined, undefined, null),
    {
      role: "citizen",
      departmentId: null,
      authorizationVersion: null,
    }
  );
});

test("Guard: citizen cannot provide privileged version", () => {
  assert.throws(
    () => resolveAuthorizationGrant("citizen", 1, null),
    denied
  );
});

test("Guard: inconsistent citizen and staff record is denied", () => {
  assert.throws(
    () => resolveAuthorizationGrant(
      "citizen",
      undefined,
      officerRecord
    ),
    denied
  );
});

test("Guard: valid active officer grant is accepted", () => {
  assert.deepEqual(
    resolveAuthorizationGrant("officer", 1, officerRecord),
    {
      role: "officer",
      departmentId: "immigration",
      authorizationVersion: 1,
    }
  );
});

test("Guard: valid active admin grant is accepted", () => {
  assert.deepEqual(
    resolveAuthorizationGrant("admin", 1, adminRecord),
    {
      role: "admin",
      departmentId: null,
      authorizationVersion: 1,
    }
  );
});

test("Guard: privileged claims without staff records fail", () => {
  for (const role of ["officer", "admin"]) {
    assert.throws(
      () => resolveAuthorizationGrant(role, 1, null),
      denied
    );

    assert.throws(
      () => resolveAuthorizationGrant(role, 1, undefined),
      denied
    );
  }
});

test("Guard: inactive staff are denied", () => {
  assert.throws(
    () => resolveAuthorizationGrant(
      "officer",
      1,
      {...officerRecord, active: false}
    ),
    denied
  );
});

test("Guard: privilege escalation through role mismatch fails", () => {
  assert.throws(
    () => resolveAuthorizationGrant("admin", 1, officerRecord),
    denied
  );

  assert.throws(
    () => resolveAuthorizationGrant("officer", 1, adminRecord),
    denied
  );
});

test("Guard: outdated or malformed authorization versions fail", () => {
  for (const version of [
    undefined,
    null,
    0,
    -1,
    1.5,
    2,
    "1",
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.throws(
      () => resolveAuthorizationGrant(
        "officer",
        version,
        officerRecord
      ),
      denied
    );
  }

  assert.throws(
    () => resolveAuthorizationGrant(
      "officer",
      1,
      {...officerRecord, authorizationVersion: "1"}
    ),
    denied
  );
});

test("Guard: invalid department assignments fail", () => {
  for (const departmentId of [
    undefined,
    null,
    "",
    "../immigration",
    "Immigration",
    "department name",
    123,
    "a".repeat(65),
  ]) {
    assert.throws(
      () => resolveAuthorizationGrant(
        "officer",
        1,
        {...officerRecord, departmentId}
      ),
      denied
    );
  }

  assert.throws(
    () => resolveAuthorizationGrant(
      "admin",
      1,
      {...adminRecord, departmentId: "immigration"}
    ),
    denied
  );
});

test("Guard: malformed staff authorization records fail", () => {
  for (const record of [
    {},
    [],
    true,
    "officer",
    {role: "officer"},
    Object.create(officerRecord),
    {...officerRecord, active: "true"},
  ]) {
    assert.throws(
      () => resolveAuthorizationGrant("officer", 1, record),
      denied
    );
  }
});

test("Guard: role permissions are exact with no admin bypass", () => {
  const citizen = resolveAuthorizationGrant(
    undefined,
    undefined,
    null
  );

  const officer = resolveAuthorizationGrant(
    "officer",
    1,
    officerRecord
  );

  const admin = resolveAuthorizationGrant(
    "admin",
    1,
    adminRecord
  );

  assert.doesNotThrow(
    () => requireAuthorizedRole(officer, "officer")
  );

  assert.doesNotThrow(
    () => requireAuthorizedRole(admin, "admin")
  );

  assert.throws(
    () => requireAuthorizedRole(citizen, "officer"),
    denied
  );

  assert.throws(
    () => requireAuthorizedRole(officer, "admin"),
    denied
  );

  assert.throws(
    () => requireAuthorizedRole(admin, "officer"),
    denied
  );
});

test("Guard: officers cannot cross department boundaries", () => {
  const officer = resolveAuthorizationGrant(
    "officer",
    1,
    officerRecord
  );

  const admin = resolveAuthorizationGrant(
    "admin",
    1,
    adminRecord
  );

  assert.doesNotThrow(
    () => requireOfficerDepartment(officer, "immigration")
  );

  assert.throws(
    () => requireOfficerDepartment(officer, "civil_registration"),
    denied
  );

  assert.throws(
    () => requireOfficerDepartment(admin, "immigration"),
    denied
  );
});
