const {test, after} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");

const {
  initializeApp,
  deleteApp,
  getApps,
} = require("firebase-admin/app");

// Refuse to execute outside the local emulator.
assert.equal(
  process.env.HARIMAGA_TEST_PROJECT,
  "demo-harimaga-ai",
  "A dedicated demo project is required."
);

assert.ok(
  ["127.0.0.1:8080", "localhost:8080"].includes(
    process.env.FIRESTORE_EMULATOR_HOST
  ),
  "Local Firestore emulator is required."
);

assert.equal(getApps().length, 0);

const app = initializeApp({
  projectId: "demo-harimaga-ai",
});

const {db} = require("../lib/config/firebase");

const {
  readAuthorizationGrant,
} = require("../lib/security/authorizationRepository");

const denied = {code: "permission-denied"};
const createdRefs = [];

const officerRecord = {
  role: "officer",
  active: true,
  departmentId: "department_immigration_emigration",
  authorizationVersion: 1,
};

const adminRecord = {
  role: "admin",
  active: true,
  departmentId: null,
  authorizationVersion: 1,
};

function createUid() {
  return `rbac-test-${randomUUID()}`;
}

async function seedRecord(collection, uid, record) {
  const ref = db.collection(collection).doc(uid);
  createdRefs.push(ref);
  await ref.set(record);
  return ref;
}

after(async () => {
  try {
    for (const ref of createdRefs) {
      await ref.delete();
    }
  } finally {
    await deleteApp(app);
  }
});

test("Firestore RBAC: ordinary citizen without staff records", async () => {
  const grant = await readAuthorizationGrant(
    createUid(),
    undefined,
    undefined
  );

  assert.equal(grant.role, "citizen");
});

test("Firestore RBAC: active officer record is resolved", async () => {
  const uid = createUid();

  await seedRecord("officers", uid, officerRecord);

  const grant = await readAuthorizationGrant(
    uid, "officer", 1
  );

  assert.equal(grant.role, "officer");
  assert.equal(grant.departmentId, officerRecord.departmentId);
});

test("Firestore RBAC: active administrator is resolved", async () => {
  const uid = createUid();

  await seedRecord("administrators", uid, adminRecord);

  const grant = await readAuthorizationGrant(
    uid, "admin", 1
  );

  assert.equal(grant.role, "admin");
  assert.equal(grant.departmentId, null);
});

test("Firestore RBAC: missing privileged record is denied", async () => {
  await assert.rejects(
    () => readAuthorizationGrant(createUid(), "officer", 1),
    denied
  );
});

test("Firestore RBAC: staff deactivation denies old claims", async () => {
  const uid = createUid();

  const ref = await seedRecord(
    "officers", uid, officerRecord
  );

  await readAuthorizationGrant(uid, "officer", 1);

  await ref.update({active: false});

  await assert.rejects(
    () => readAuthorizationGrant(uid, "officer", 1),
    denied
  );
});

test("Firestore RBAC: outdated authorization versions fail", async () => {
  const uid = createUid();

  const ref = await seedRecord(
    "officers", uid, officerRecord
  );

  await ref.update({authorizationVersion: 2});

  await assert.rejects(
    () => readAuthorizationGrant(uid, "officer", 1),
    denied
  );

  const grant = await readAuthorizationGrant(
    uid, "officer", 2
  );

  assert.equal(grant.authorizationVersion, 2);
});

test("Firestore RBAC: conflicting staff records are denied", async () => {
  const uid = createUid();

  await seedRecord("officers", uid, officerRecord);
  await seedRecord("administrators", uid, adminRecord);

  await assert.rejects(
    () => readAuthorizationGrant(uid, "admin", 1),
    denied
  );
});

test("Firestore RBAC: stale citizen claims cannot bypass staff records", async () => {
  const uid = createUid();

  await seedRecord("officers", uid, officerRecord);

  await assert.rejects(
    () => readAuthorizationGrant(uid, undefined, undefined),
    denied
  );
});

test("Firestore RBAC: authorization reads work inside transactions", async () => {
  const uid = createUid();

  await seedRecord("officers", uid, officerRecord);

  const grant = await db.runTransaction(
    (transaction) => readAuthorizationGrant(
      uid, "officer", 1, transaction
    )
  );

  assert.equal(grant.role, "officer");
});

test("Firestore RBAC: denied authorization prevents transaction writes", async () => {
  const uid = createUid();

  await seedRecord("officers", uid, {
    ...officerRecord,
    active: false,
  });

  const marker = db.collection("rbacTestMarkers").doc(uid);
  createdRefs.push(marker);

  await assert.rejects(
    () => db.runTransaction(async (transaction) => {
      await readAuthorizationGrant(
        uid, "officer", 1, transaction
      );

      transaction.set(marker, {authorized: true});
    }),
    denied
  );

  const snapshot = await marker.get();

  assert.equal(snapshot.exists, false);
});

test("Firestore RBAC: database failures are sanitized", async (t) => {
  t.mock.method(db, "getAll", async () => {
    throw new Error("Synthetic internal database failure");
  });

  await assert.rejects(
    () => readAuthorizationGrant(createUid(), "officer", 1),
    {
      code: "internal",
      message: "Unable to verify account authorization.",
    }
  );
});

test("Firestore RBAC: invalid document identifiers are denied", async () => {
  for (const uid of [
    "",
    " ",
    "../officer",
    "officers/example",
    ".",
    "..",
    "__reserved__",
    "a".repeat(129),
  ]) {
    await assert.rejects(
      () => readAuthorizationGrant(uid, "officer", 1),
      denied
    );
  }
});
