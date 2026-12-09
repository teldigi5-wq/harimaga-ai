const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  resolveStoredAuthorizationGrant,
} = require("../lib/security/authorizationRepository");

const officer = {
  role: "officer",
  active: true,
  departmentId: "department_immigration_emigration",
  authorizationVersion: 1,
};

const admin = {
  role: "admin",
  active: true,
  departmentId: null,
  authorizationVersion: 1,
};

const denied = {code: "permission-denied"};

test("Repository: citizen without staff records is accepted", () => {
  const grant = resolveStoredAuthorizationGrant(
    undefined, undefined, null, null
  );

  assert.equal(grant.role, "citizen");
});

test("Repository: valid officer record is accepted", () => {
  const grant = resolveStoredAuthorizationGrant(
    "officer", 1, officer, null
  );

  assert.equal(grant.role, "officer");
  assert.equal(grant.departmentId, officer.departmentId);
});

test("Repository: valid administrator record is accepted", () => {
  const grant = resolveStoredAuthorizationGrant(
    "admin", 1, null, admin
  );

  assert.equal(grant.role, "admin");
  assert.equal(grant.departmentId, null);
});

test("Repository: conflicting staff records are rejected", () => {
  for (const role of ["officer", "admin"]) {
    assert.throws(
      () => resolveStoredAuthorizationGrant(
        role, 1, officer, admin
      ),
      denied
    );
  }
});

test("Repository: staff records in wrong collections fail", () => {
  assert.throws(
    () => resolveStoredAuthorizationGrant(
      "admin", 1, admin, null
    ),
    denied
  );

  assert.throws(
    () => resolveStoredAuthorizationGrant(
      "officer", 1, null, officer
    ),
    denied
  );
});

test("Repository: privileged roles without records fail", () => {
  for (const role of ["officer", "admin"]) {
    assert.throws(
      () => resolveStoredAuthorizationGrant(
        role, 1, null, null
      ),
      denied
    );
  }
});

test("Repository: stale citizen claims cannot bypass staff records", () => {
  assert.throws(
    () => resolveStoredAuthorizationGrant(
      undefined, undefined, officer, null
    ),
    denied
  );

  assert.throws(
    () => resolveStoredAuthorizationGrant(
      undefined, undefined, null, admin
    ),
    denied
  );
});

test("Repository: revoked or outdated officer grants fail", () => {
  assert.throws(
    () => resolveStoredAuthorizationGrant(
      "officer", 1, {...officer, active: false}, null
    ),
    denied
  );

  assert.throws(
    () => resolveStoredAuthorizationGrant(
      "officer", 1,
      {...officer, authorizationVersion: 2}, null
    ),
    denied
  );
});

test("Repository: unsupported departments are rejected", () => {
  assert.throws(
    () => resolveStoredAuthorizationGrant(
      "officer", 1,
      {...officer, departmentId: "unregistered_department"},
      null
    ),
    denied
  );
});

test("Repository: all three internal departments are recognized", () => {
  for (const departmentId of [
    "department_immigration_emigration",
    "department_registrar_general",
    "department_motor_traffic",
  ]) {
    const grant = resolveStoredAuthorizationGrant(
      "officer", 1, {...officer, departmentId}, null
    );

    assert.equal(grant.departmentId, departmentId);
  }
});


test("Repository: extra departments require explicit local-demo scope",()=>{
 for(const departmentId of ["department_police","department_inland_revenue","department_provincial_revenue","department_divisional_secretariat","department_local_government","department_registration_persons","department_justice","department_health"]){
  const record={role:"officer",active:true,departmentId,authorizationVersion:1};
  assert.throws(()=>resolveStoredAuthorizationGrant("officer",1,record,null));
  assert.equal(resolveStoredAuthorizationGrant("officer",1,record,null,true).departmentId,departmentId);
 }
 assert.throws(()=>resolveStoredAuthorizationGrant("officer",1,{role:"officer",active:true,departmentId:"other",authorizationVersion:1},null,true));
});
