const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  parseClaimedRole,
} = require("../lib/security/authorizationRoles");

test("RBAC: missing role defaults to citizen", () => {
  assert.equal(parseClaimedRole(undefined), "citizen");
});

test("RBAC: explicit citizen role is accepted", () => {
  assert.equal(parseClaimedRole("citizen"), "citizen");
});

test("RBAC: officer claim is recognized", () => {
  assert.equal(parseClaimedRole("officer"), "officer");
});

test("RBAC: admin claim is recognized", () => {
  assert.equal(parseClaimedRole("admin"), "admin");
});

test("RBAC: unsupported roles are rejected", () => {
  for (const role of [
    "superadmin",
    "owner",
    "developer",
    "root",
    "",
    "ADMIN",
    " admin ",
  ]) {
    assert.throws(
      () => parseClaimedRole(role),
      {code: "permission-denied"}
    );
  }
});

test("RBAC: malformed claims fail closed", () => {
  for (const role of [
    null,
    true,
    false,
    1,
    {},
    [],
    ["admin"],
    {role: "admin"},
  ]) {
    assert.throws(
      () => parseClaimedRole(role),
      {code: "permission-denied"}
    );
  }
});
