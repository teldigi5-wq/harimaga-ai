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

const createdUsers = [];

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

const callableUrl =
  "http://127.0.0.1:5001/demo-harimaga-ai/" +
  "asia-south1/getAccessContext";

async function createUser(claims) {
  const uid = `rbac-context-${randomUUID()}`;
  const email = `${uid}@example.com`;
  const password = randomUUID();

  await auth.createUser({
    uid,
    email,
    password,
    emailVerified: true,
  });

  createdUsers.push(uid);

  if (claims) {
    await auth.setCustomUserClaims(uid, claims);
  }

  const response = await fetch(
    "http://127.0.0.1:9099/" +
    "identitytoolkit.googleapis.com/v1/" +
    "accounts:signInWithPassword?key=demo-key",
    {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
      signal: AbortSignal.timeout(10000),
    }
  );

  assert.equal(response.ok, true);

  const data = await response.json();

  assert.equal(typeof data.idToken, "string");
  assert.equal(data.localId, uid);

  return {
    uid,
    token: data.idToken,
  };
}

async function callContext(token, data = {}) {
  const headers = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(callableUrl, {
    method: "POST",
    redirect: "error",
    headers,
    body: JSON.stringify({data}),
    signal: AbortSignal.timeout(30000),
  });

  return {
    status: response.status,
    body: await response.json(),
  };
}

function assertDenied(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.body.error?.status, code);
  assert.equal("result" in response.body, false);
}

after(async () => {
  try {
    for (const uid of createdUsers) {
      await db.collection("officers").doc(uid).delete();
      await db.collection("administrators").doc(uid).delete();

      try {
        await auth.deleteUser(uid);
      } catch (error) {
        if (error.code !== "auth/user-not-found") {
          throw error;
        }
      }
    }
  } finally {
    await deleteApp(app);
  }
});

test("Context API: anonymous requests are rejected", async () => {
  const response = await callContext();

  assertDenied(response, 401, "UNAUTHENTICATED");
});

test("Context API: citizen receives correct access context", async () => {
  const user = await createUser();

  const response = await callContext(user.token);

  assert.equal(response.status, 200);

  assert.deepEqual(response.body.result, {
    authenticated: true,
    uid: user.uid,
    role: "citizen",
    departmentId: null,
  });
});

test("Context API: forged client role and UID are ignored", async () => {
  const user = await createUser();

  const response = await callContext(user.token, {
    role: "admin",
    uid: "another-user",
    departmentId: "department_motor_traffic",
    authorizationVersion: 999,
  });

  assert.equal(response.status, 200);

  assert.deepEqual(response.body.result, {
    authenticated: true,
    uid: user.uid,
    role: "citizen",
    departmentId: null,
  });
});

test("Context API: authorized officer receives department scope", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1,
  });

  await db.collection("officers")
    .doc(user.uid).set(officerRecord);

  const response = await callContext(user.token);

  assert.equal(response.status, 200);

  assert.deepEqual(response.body.result, {
    authenticated: true,
    uid: user.uid,
    role: "officer",
    departmentId: officerRecord.departmentId,
  });
});

test("Context API: authorized administrator receives admin context", async () => {
  const user = await createUser({
    role: "admin",
    authorizationVersion: 1,
  });

  await db.collection("administrators")
    .doc(user.uid).set(adminRecord);

  const response = await callContext(user.token);

  assert.equal(response.status, 200);

  assert.deepEqual(response.body.result, {
    authenticated: true,
    uid: user.uid,
    role: "admin",
    departmentId: null,
  });
});

test("Context API: privileged claims without records are denied", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1,
  });

  const response = await callContext(user.token);

  assertDenied(response, 403, "PERMISSION_DENIED");
});

test("Context API: inactive officer is denied", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1,
  });

  await db.collection("officers").doc(user.uid).set({
    ...officerRecord,
    active: false,
  });

  const response = await callContext(user.token);

  assertDenied(response, 403, "PERMISSION_DENIED");
});

test("Context API: stale authorization versions are denied", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1,
  });

  await db.collection("officers").doc(user.uid).set({
    ...officerRecord,
    authorizationVersion: 2,
  });

  const response = await callContext(user.token);

  assertDenied(response, 403, "PERMISSION_DENIED");
});

test("Context API: stale citizen claims cannot bypass staff records", async () => {
  const user = await createUser();

  await db.collection("officers")
    .doc(user.uid).set(officerRecord);

  const response = await callContext(user.token);

  assertDenied(response, 403, "PERMISSION_DENIED");
});

test("Context API: disabled accounts cannot obtain access context", async () => {
  const user = await createUser();

  const initial = await callContext(user.token);

  assert.equal(initial.status, 200);

  await auth.updateUser(user.uid, {
    disabled: true,
  });

  const response = await callContext(user.token);

  assertDenied(response, 401, "UNAUTHENTICATED");
});

const validAssessmentInput = {
  applicationType: "new_passport",
  hasBirthCertificate: true,
  hasNationalIdentityCard: true,
};

async function callProtected(endpoint, token, data = {}) {
  const allowed = [
    "createAssessment",
    "verifyBackendAccess",
    "getAccessContext",
  ];

  assert.ok(allowed.includes(endpoint));

  const url =
    "http://127.0.0.1:5001/demo-harimaga-ai/" +
    `asia-south1/${endpoint}`;

  const headers = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    headers,
    body: JSON.stringify({data}),
    signal: AbortSignal.timeout(30000),
  });

  return {
    status: response.status,
    body: await response.json(),
  };
}

async function assertNoAssessmentWrites(uid) {
  const counter = await db.collection("assessmentRateLimits")
    .doc(uid).get();

  const assessments = await db.collection("users")
    .doc(uid).collection("assessments").get();

  assert.equal(counter.exists, false);
  assert.equal(assessments.size, 0);
}

async function assertAllEndpointsDenied(user, status, code) {
  for (const endpoint of [
    "verifyBackendAccess",
    "getAccessContext",
    "createAssessment",
  ]) {
    const response = await callProtected(
      endpoint,
      user.token,
      endpoint === "createAssessment" ?
        validAssessmentInput : {}
    );

    assertDenied(response, status, code);
  }

  await assertNoAssessmentWrites(user.uid);
}

test("Adversarial API: officers cannot create citizen assessments", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1,
  });

  await db.collection("officers")
    .doc(user.uid).set(officerRecord);

  const response = await callProtected(
    "createAssessment",
    user.token,
    validAssessmentInput
  );

  assertDenied(response, 403, "PERMISSION_DENIED");
  await assertNoAssessmentWrites(user.uid);
});

test("Adversarial API: administrators cannot bypass citizen permissions", async () => {
  const user = await createUser({
    role: "admin",
    authorizationVersion: 1,
  });

  await db.collection("administrators")
    .doc(user.uid).set(adminRecord);

  const response = await callProtected(
    "createAssessment",
    user.token,
    validAssessmentInput
  );

  assertDenied(response, 403, "PERMISSION_DENIED");
  await assertNoAssessmentWrites(user.uid);
});

test("Adversarial API: unregistered privileged claims fail everywhere", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1,
  });

  await assertAllEndpointsDenied(
    user, 403, "PERMISSION_DENIED"
  );
});

test("Adversarial API: stale citizen claims cannot create assessments", async () => {
  for (const active of [true, false]) {
    const user = await createUser();

    await db.collection("officers").doc(user.uid).set({
      ...officerRecord,
      active,
    });

    await assertAllEndpointsDenied(
      user, 403, "PERMISSION_DENIED"
    );
  }
});

test("Adversarial API: malformed authorization claims fail everywhere", async () => {
  for (const claims of [
    {role: "superadmin"},
    {role: "citizen", authorizationVersion: 1},
    {role: "officer", authorizationVersion: "1"},
  ]) {
    const user = await createUser(claims);

    await assertAllEndpointsDenied(
      user, 403, "PERMISSION_DENIED"
    );
  }
});

test("Adversarial API: disabled accounts fail at every endpoint", async () => {
  const user = await createUser();

  const initial = await callProtected(
    "verifyBackendAccess",
    user.token
  );

  assert.equal(initial.status, 200);

  await auth.updateUser(user.uid, {
    disabled: true,
  });

  await assertAllEndpointsDenied(
    user, 401, "UNAUTHENTICATED"
  );
});

test("Adversarial API: revoked sessions fail at every endpoint", async () => {
  const user = await createUser();

  const initial = await callProtected(
    "verifyBackendAccess",
    user.token
  );

  assert.equal(initial.status, 200);

  const decoded = await auth.verifyIdToken(user.token);

  await new Promise((resolve) => {
    setTimeout(resolve, 1500);
  });

  await auth.revokeRefreshTokens(user.uid);

  const account = await auth.getUser(user.uid);

  const revokedAt = Math.floor(
    Date.parse(account.tokensValidAfterTime) / 1000
  );

  assert.ok(revokedAt > decoded.auth_time);

  await assertAllEndpointsDenied(
    user, 401, "UNAUTHENTICATED"
  );
});

test("Adversarial API: legacy endpoint supports authorized roles", async () => {
  for (const role of ["citizen", "officer", "admin"]) {
    const user = await createUser(
      role === "citizen" ? undefined : {
        role,
        authorizationVersion: 1,
      }
    );

    if (role === "officer") {
      await db.collection("officers")
        .doc(user.uid).set(officerRecord);
    }

    if (role === "admin") {
      await db.collection("administrators")
        .doc(user.uid).set(adminRecord);
    }

    const response = await callProtected(
      "verifyBackendAccess",
      user.token
    );

    assert.equal(response.status, 200);

    assert.deepEqual(response.body.result, {
      authenticated: true,
      uid: user.uid,
      service: "HARIMAGA AI",
    });
  }
});

test("Adversarial API: outdated staff versions fail everywhere", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1,
  });

  await db.collection("officers").doc(user.uid).set({
    ...officerRecord,
    authorizationVersion: 2,
  });

  await assertAllEndpointsDenied(
    user, 403, "PERMISSION_DENIED"
  );
});

test("Adversarial API: rejected requests preserve existing quotas", async () => {
  const user = await createUser();

  const counter = db.collection("assessmentRateLimits")
    .doc(user.uid);

  const original = {
    count: 4,
    windowStartMs: Math.floor(Date.now() / 60000) * 60000,
  };

  await counter.set(original);

  try {
    await db.collection("officers").doc(user.uid).set({
      ...officerRecord,
      active: false,
    });

    const response = await callProtected(
      "createAssessment",
      user.token,
      validAssessmentInput
    );

    assertDenied(response, 403, "PERMISSION_DENIED");

    const current = await counter.get();

    assert.deepEqual(current.data(), original);

    const assessments = await db.collection("users")
      .doc(user.uid).collection("assessments").get();

    assert.equal(assessments.size, 0);
  } finally {
    await counter.delete();
  }
});
