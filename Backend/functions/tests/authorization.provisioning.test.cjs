const {test, after} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");

const {
  initializeApp,
  deleteApp,
  getApps,
} = require("firebase-admin/app");

const {getAuth} = require("firebase-admin/auth");

assert.equal(
  process.env.HARIMAGA_TEST_PROJECT,
  "demo-harimaga-ai"
);

assert.ok(
  ["127.0.0.1:9099", "localhost:9099"].includes(
    process.env.FIREBASE_AUTH_EMULATOR_HOST
  )
);

assert.ok(
  ["127.0.0.1:8080", "localhost:8080"].includes(
    process.env.FIRESTORE_EMULATOR_HOST
  )
);

assert.equal(getApps().length, 0);

const app = initializeApp({
  projectId: "demo-harimaga-ai",
});

const auth = getAuth(app);
const {db} = require("../lib/config/firebase");

const {
  provisionDemoStaff,
} = require("../lib/security/staffProvisioning");

const {
  readAuthorizationGrant,
} = require("../lib/security/authorizationRepository");

const createdEmails = [];

function createInput(overrides = {}) {
  const email = `staff-${randomUUID()}@example.com`;

  createdEmails.push(email);

  return {
    email,
    password: randomUUID(),
    role: "officer",
    departmentId: "department_immigration_emigration",
    ...overrides,
  };
}

after(async () => {
  try {
    for (const email of createdEmails) {
      let user;

      try {
        user = await auth.getUserByEmail(email);
      } catch (error) {
        if (error.code === "auth/user-not-found") {
          continue;
        }

        throw error;
      }

      await auth.updateUser(user.uid, {disabled: true});

      await db.collection("officers").doc(user.uid).delete();
      await db.collection("administrators").doc(user.uid).delete();

      await auth.deleteUser(user.uid);
    }
  } finally {
    await deleteApp(app);
  }
});

test("Provisioning: officer receives valid staff authorization", async () => {
  const input = createInput();
  const result = await provisionDemoStaff(input);

  const user = await auth.getUser(result.uid);

  assert.equal(user.disabled, false);

  assert.deepEqual(user.customClaims, {
    role: "officer",
    authorizationVersion: 1,
  });

  const grant = await readAuthorizationGrant(
    result.uid,
    "officer",
    1
  );

  assert.equal(grant.role, "officer");
  assert.equal(grant.departmentId, input.departmentId);

  const admin = await db.collection("administrators")
    .doc(result.uid).get();

  assert.equal(admin.exists, false);
  assert.equal("password" in result, false);
});

test("Provisioning: administrator receives isolated privileges", async () => {
  const input = createInput({
    role: "admin",
    departmentId: null,
  });

  const result = await provisionDemoStaff(input);

  const user = await auth.getUser(result.uid);

  assert.equal(user.disabled, false);

  assert.deepEqual(user.customClaims, {
    role: "admin",
    authorizationVersion: 1,
  });

  const grant = await readAuthorizationGrant(
    result.uid,
    "admin",
    1
  );

  assert.equal(grant.role, "admin");
  assert.equal(grant.departmentId, null);

  const officer = await db.collection("officers")
    .doc(result.uid).get();

  assert.equal(officer.exists, false);
});

test("Provisioning: unsupported roles are rejected", async () => {
  const input = createInput({
    role: "superadmin",
  });

  await assert.rejects(
    () => provisionDemoStaff(input),
    {code: "invalid-argument"}
  );

  await assert.rejects(
    () => auth.getUserByEmail(input.email),
    {code: "auth/user-not-found"}
  );
});

test("Provisioning: unknown departments are rejected", async () => {
  const input = createInput({
    departmentId: "unregistered_department",
  });

  await assert.rejects(
    () => provisionDemoStaff(input),
    {code: "permission-denied"}
  );

  await assert.rejects(
    () => auth.getUserByEmail(input.email),
    {code: "auth/user-not-found"}
  );
});

test("Provisioning: admin department assignments are rejected", async () => {
  const input = createInput({
    role: "admin",
  });

  await assert.rejects(
    () => provisionDemoStaff(input),
    {code: "permission-denied"}
  );

  await assert.rejects(
    () => auth.getUserByEmail(input.email),
    {code: "auth/user-not-found"}
  );
});

test("Provisioning: short passwords are rejected", async () => {
  const input = createInput({
    password: "short",
  });

  await assert.rejects(
    () => provisionDemoStaff(input),
    {code: "invalid-argument"}
  );
});

test("Provisioning: existing accounts cannot be promoted", async () => {
  const input = createInput();

  const existing = await auth.createUser({
    email: input.email,
    password: input.password,
  });

  await assert.rejects(
    () => provisionDemoStaff(input),
    {code: "internal"}
  );

  const user = await auth.getUser(existing.uid);

  assert.deepEqual(user.customClaims ?? {}, {});

  const grant = await readAuthorizationGrant(
    existing.uid,
    undefined,
    undefined
  );

  assert.equal(grant.role, "citizen");
});

test("Provisioning: environment restrictions fail closed", async () => {
  const input = createInput();

  const original = process.env.HARIMAGA_TEST_PROJECT;

  try {
    process.env.HARIMAGA_TEST_PROJECT = "production-project";

    await assert.rejects(
      () => provisionDemoStaff(input),
      {code: "failed-precondition"}
    );
  } finally {
    process.env.HARIMAGA_TEST_PROJECT = original;
  }

  await assert.rejects(
    () => auth.getUserByEmail(input.email),
    {code: "auth/user-not-found"}
  );
});

test("Provisioning: failed claim assignment leaves account disabled", async (t) => {
  const input = createInput();

  t.mock.method(auth, "setCustomUserClaims", async () => {
    throw new Error("Synthetic claims assignment failure");
  });

  await assert.rejects(
    () => provisionDemoStaff(input),
    {code: "internal"}
  );

  const user = await auth.getUserByEmail(input.email);

  assert.equal(user.disabled, true);

  const officer = await db.collection("officers")
    .doc(user.uid).get();

  assert.equal(officer.exists, false);
});

const {
  revokeDemoStaff,
} = require("../lib/security/staffProvisioning");

test("Revocation: officer authorization is invalidated", async () => {
  const staff = await provisionDemoStaff(createInput());

  await revokeDemoStaff(staff.uid);

  const snapshot = await db.collection("officers")
    .doc(staff.uid).get();

  const record = snapshot.data();

  assert.equal(snapshot.exists, true);
  assert.equal(record.active, false);
  assert.equal(record.authorizationVersion, 2);

  const user = await auth.getUser(staff.uid);

  assert.equal(user.disabled, true);

  for (const version of [1, 2]) {
    await assert.rejects(
      () => readAuthorizationGrant(
        staff.uid, "officer", version
      ),
      {code: "permission-denied"}
    );
  }
});

test("Revocation: administrator privileges are invalidated", async () => {
  const staff = await provisionDemoStaff(createInput({
    role: "admin",
    departmentId: null,
  }));

  await revokeDemoStaff(staff.uid);

  const snapshot = await db.collection("administrators")
    .doc(staff.uid).get();

  assert.equal(snapshot.data().active, false);
  assert.equal(snapshot.data().authorizationVersion, 2);

  const user = await auth.getUser(staff.uid);

  assert.equal(user.disabled, true);

  await assert.rejects(
    () => readAuthorizationGrant(staff.uid, "admin", 1),
    {code: "permission-denied"}
  );
});

test("Revocation: repeated revocation preserves the version", async () => {
  const staff = await provisionDemoStaff(createInput());

  await revokeDemoStaff(staff.uid);
  await revokeDemoStaff(staff.uid);

  const snapshot = await db.collection("officers")
    .doc(staff.uid).get();

  assert.equal(snapshot.data().active, false);
  assert.equal(snapshot.data().authorizationVersion, 2);

  await assert.rejects(
    () => readAuthorizationGrant(
      staff.uid, undefined, undefined
    ),
    {code: "permission-denied"}
  );
});

test("Revocation: ordinary citizens cannot be revoked as staff", async () => {
  const input = createInput();

  const citizen = await auth.createUser({
    email: input.email,
    password: input.password,
  });

  await assert.rejects(
    () => revokeDemoStaff(citizen.uid),
    {code: "permission-denied"}
  );

  const current = await auth.getUser(citizen.uid);

  assert.equal(current.disabled, false);
});

test("Revocation: conflicting staff records are rejected", async () => {
  const staff = await provisionDemoStaff(createInput());

  await db.collection("administrators").doc(staff.uid).set({
    role: "admin",
    active: true,
    departmentId: null,
    authorizationVersion: 1,
  });

  await assert.rejects(
    () => revokeDemoStaff(staff.uid),
    {code: "permission-denied"}
  );

  const officer = await db.collection("officers")
    .doc(staff.uid).get();

  assert.equal(officer.data().authorizationVersion, 1);
});

test("Revocation: account-disable failure leaves grant inactive", async (t) => {
  const staff = await provisionDemoStaff(createInput());

  const mock = t.mock.method(auth, "updateUser", async () => {
    throw new Error("Synthetic authentication service failure");
  });

  await assert.rejects(
    () => revokeDemoStaff(staff.uid),
    {
      code: "internal",
      message:
        "Staff grant is inactive. Authentication reconciliation required.",
    }
  );

  const ref = db.collection("officers").doc(staff.uid);
  const snapshot = await ref.get();

  assert.equal(snapshot.data().active, false);
  assert.equal(snapshot.data().authorizationVersion, 2);

  await assert.rejects(
    () => readAuthorizationGrant(staff.uid, "officer", 1),
    {code: "permission-denied"}
  );

  mock.mock.restore();

  await revokeDemoStaff(staff.uid);

  const user = await auth.getUser(staff.uid);

  assert.equal(user.disabled, true);

  const retried = await ref.get();

  assert.equal(retried.data().authorizationVersion, 2);
});

test("Revocation: refresh-token failure permits safe retry", async (t) => {
  const staff = await provisionDemoStaff(createInput());

  const mock = t.mock.method(
    auth,
    "revokeRefreshTokens",
    async () => {
      throw new Error("Synthetic token revocation failure");
    }
  );

  await assert.rejects(
    () => revokeDemoStaff(staff.uid),
    {code: "internal"}
  );

  const user = await auth.getUser(staff.uid);

  assert.equal(user.disabled, true);

  const ref = db.collection("officers").doc(staff.uid);
  const snapshot = await ref.get();

  assert.equal(snapshot.data().active, false);

  mock.mock.restore();

  await revokeDemoStaff(staff.uid);

  const retried = await ref.get();

  assert.equal(retried.data().authorizationVersion, 2);
});

test("Revocation: environment restrictions are enforced", async () => {
  const staff = await provisionDemoStaff(createInput());

  const original = process.env.HARIMAGA_TEST_PROJECT;

  try {
    process.env.HARIMAGA_TEST_PROJECT = "production-project";

    await assert.rejects(
      () => revokeDemoStaff(staff.uid),
      {code: "failed-precondition"}
    );
  } finally {
    process.env.HARIMAGA_TEST_PROJECT = original;
  }

  const snapshot = await db.collection("officers")
    .doc(staff.uid).get();

  assert.equal(snapshot.data().active, true);
});

test("Revocation: maximum version does not overflow", async () => {
  const staff = await provisionDemoStaff(createInput());

  const ref = db.collection("officers").doc(staff.uid);

  await ref.update({
    authorizationVersion: Number.MAX_SAFE_INTEGER,
  });

  await revokeDemoStaff(staff.uid);

  const snapshot = await ref.get();

  assert.equal(snapshot.data().active, false);

  assert.equal(
    snapshot.data().authorizationVersion,
    Number.MAX_SAFE_INTEGER
  );

  await assert.rejects(
    () => readAuthorizationGrant(
      staff.uid,
      "officer",
      Number.MAX_SAFE_INTEGER
    ),
    {code: "permission-denied"}
  );
});
