
const {test, before} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");

const PROJECT =
  process.env.HARIMAGA_TEST_PROJECT || "harimaga-ai-2026";

const AUTH_URL =
  "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";

const API_URL =
  `http://127.0.0.1:5001/${PROJECT}/asia-south1/createAssessment`;

const DB_URL =
  `http://127.0.0.1:8080/v1/projects/${PROJECT}` +
  "/databases/(default)/documents";

let userA;
let userB;
let assessmentId;

const validInput = {
  applicationType: "new_passport",
  hasBirthCertificate: true,
  hasNationalIdentityCard: true,
};

async function createTestUser() {
  const response = await fetch(
    `${AUTH_URL}/accounts:signUp?key=local-test`,
    {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        email: `test-${randomUUID()}@example.com`,
        password: "LocalTestOnly!2026",
        returnSecureToken: true,
      }),
    }
  );

  assert.equal(response.status, 200);
  return response.json();
}

async function callAssessment(data, user = null) {
  const headers = {
    "Content-Type": "application/json",
  };

  if (user) {
    headers.Authorization = `Bearer ${user.idToken}`;
  }

  const response = await fetch(API_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({data}),
  });

  return {
    status: response.status,
    body: await response.json(),
  };
}

async function readAssessment(owner, id, requester) {
  const headers = {};

  if (requester) {
    headers.Authorization = `Bearer ${requester.idToken}`;
  }

  const response = await fetch(
    `${DB_URL}/users/${owner.localId}/assessments/${id}`,
    {headers}
  );

  return {
    status: response.status,
    body: await response.json(),
  };
}

before(async () => {
  userA = await createTestUser();
  userB = await createTestUser();

  const response = await callAssessment(
    {
      ...validInput,
      hasNationalIdentityCard: false,
    },
    userA
  );

  assert.equal(response.status, 200);

  assessmentId = response.body.result.assessmentId;
  assert.ok(assessmentId);
});

test("Both documents available requires review", async () => {
  const response = await callAssessment(validInput, userA);

  assert.equal(response.status, 200);
  assert.equal(response.body.result.status, "needs_review");
  assert.deepEqual(response.body.result.missingDocuments, []);
  assert.equal(response.body.result.manualVerificationRequired, true);
});

test("Missing NIC is identified", async () => {
  const response = await callAssessment(
    {...validInput, hasNationalIdentityCard: false},
    userA
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.result.status, "incomplete");
  assert.deepEqual(
    response.body.result.missingDocuments,
    ["national_identity_card"]
  );
});

test("Missing birth certificate is identified", async () => {
  const response = await callAssessment(
    {...validInput, hasBirthCertificate: false},
    userA
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.result.status, "incomplete");
  assert.deepEqual(
    response.body.result.missingDocuments,
    ["birth_certificate"]
  );
});

test("Both missing documents are identified", async () => {
  const response = await callAssessment(
    {
      ...validInput,
      hasBirthCertificate: false,
      hasNationalIdentityCard: false,
    },
    userA
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.result.status, "incomplete");
  assert.deepEqual(
    response.body.result.missingDocuments,
    ["birth_certificate", "national_identity_card"]
  );
});

test("Unauthenticated request is rejected", async () => {
  const response = await callAssessment(validInput);
  assert.equal(response.status, 401);
});

test("Invalid data type is rejected", async () => {
  const response = await callAssessment(
    {...validInput, hasBirthCertificate: "yes"},
    userA
  );

  assert.equal(response.status, 400);
});

test("Unsupported application type is rejected", async () => {
  const response = await callAssessment(
    {...validInput, applicationType: "invalid_type"},
    userA
  );

  assert.equal(response.status, 400);
});

test("User ID manipulation is rejected", async () => {
  const response = await callAssessment(
    {...validInput, uid: userB.localId},
    userA
  );

  assert.equal(response.status, 400);
});

test("Missing required fields are rejected", async () => {
  const response = await callAssessment(
    {applicationType: "new_passport"},
    userA
  );

  assert.equal(response.status, 400);
});

test("Null request is rejected", async () => {
  const response = await callAssessment(null, userA);
  assert.equal(response.status, 400);
});

test("Assessment owner cannot directly retrieve stored result", async () => {
  const response = await readAssessment(
    userA,
    assessmentId,
    userA
  );

  assert.equal(response.status, 403);
});

test("Trusted emulator backend persists the assessment result", async () => {
  assert.equal(PROJECT, "demo-harimaga-ai");
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");

  const snapshot = await testDb
    .collection("users")
    .doc(userA.localId)
    .collection("assessments")
    .doc(assessmentId)
    .get();

  assert.equal(snapshot.exists, true);
  const fields = snapshot.data();

  assert.equal(fields.applicationType, "new_passport");
  assert.equal(fields.status, "incomplete");
  assert.equal(fields.rulesVersion, "prototype-v1");
  assert.equal(fields.manualVerificationRequired, true);
  assert.ok(Number.isFinite(fields.createdAt.toMillis()));
  assert.deepEqual(fields.missingDocuments, ["national_identity_card"]);
});

test("Another authenticated user cannot read assessment", async () => {
  const response = await readAssessment(
    userA,
    assessmentId,
    userB
  );

  assert.equal(response.status, 403);
});

test("Anonymous user cannot read assessment", async () => {
  const response = await readAssessment(
    userA,
    assessmentId,
    null
  );

  assert.equal(response.status, 403);
});

/* =========================================
   ASSESSMENT RATE-LIMIT SECURITY TESTS
   ========================================= */

const {after} = require("node:test");
const {
  initializeApp,
  deleteApp,
} = require("firebase-admin/app");
const {
  getFirestore,
} = require("firebase-admin/firestore");
const {
  setTimeout: sleep,
} = require("node:timers/promises");

// Force administrative test operations to the local emulator.
// Never connect these test fixtures to production Firestore.
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";

const rateLimitApp = initializeApp(
  {projectId: PROJECT},
  "rate-limit-tests"
);

const testDb = getFirestore(rateLimitApp);

const RATE_LIMIT = 10;
const WINDOW_MS = 60_000;

function currentWindow() {
  return Math.floor(Date.now() / WINDOW_MS) * WINDOW_MS;
}

async function startTestWindow() {
  const remaining = WINDOW_MS - (Date.now() % WINDOW_MS);

  // Avoid starting a test close to a quota-window boundary.
  if (remaining < 15_000) {
    await sleep(remaining + 100);
  }

  return currentWindow();
}

function counterRef(user) {
  return testDb
    .collection("assessmentRateLimits")
    .doc(user.localId);
}

async function countAssessments(user) {
  const snapshot = await testDb
    .collection("users")
    .doc(user.localId)
    .collection("assessments")
    .get();

  return snapshot.size;
}

after(async () => {
  await deleteApp(rateLimitApp);
});

test("Rate limiter accepts 10 assessments and rejects the 11th", async () => {
  const user = await createTestUser();
  const window = await startTestWindow();

  for (let i = 0; i < RATE_LIMIT; i++) {
    const response = await callAssessment(validInput, user);
    assert.equal(response.status, 200);
  }

  const rejected = await callAssessment(validInput, user);

  assert.equal(currentWindow(), window, "Test crossed a quota window");
  assert.equal(rejected.status, 429);
  assert.equal(
    rejected.body.error.status,
    "RESOURCE_EXHAUSTED"
  );

  const counter = await counterRef(user).get();

  assert.equal(counter.data().count, RATE_LIMIT);
  assert.equal(await countAssessments(user), RATE_LIMIT);
});

test("Different users have independent assessment quotas", async () => {
  const firstUser = await createTestUser();
  const otherUser = await createTestUser();
  const window = await startTestWindow();

  await counterRef(firstUser).set({
    windowStartMs: window,
    count: RATE_LIMIT,
  });

  const blocked = await callAssessment(
    validInput,
    firstUser
  );

  const accepted = await callAssessment(
    validInput,
    otherUser
  );

  assert.equal(currentWindow(), window, "Test crossed a quota window");
  assert.equal(blocked.status, 429);
  assert.equal(accepted.status, 200);

  const counter = await counterRef(otherUser).get();

  assert.equal(counter.data().count, 1);
});

test("Invalid requests do not consume assessment quota", async () => {
  const user = await createTestUser();

  const invalid = await callAssessment(
    {
      ...validInput,
      hasBirthCertificate: "invalid",
    },
    user
  );

  assert.equal(invalid.status, 400);

  const before = await counterRef(user).get();

  assert.equal(before.exists, false);
  assert.equal(await countAssessments(user), 0);

  const valid = await callAssessment(validInput, user);

  assert.equal(valid.status, 200);

  const afterRequest = await counterRef(user).get();

  assert.equal(afterRequest.data().count, 1);
  assert.equal(await countAssessments(user), 1);
});

test("Concurrent requests cannot bypass the rate limit", async () => {
  const user = await createTestUser();
  const window = await startTestWindow();

  // Simulate a user with only two remaining quota slots.
  await counterRef(user).set({
    windowStartMs: window,
    count: 8,
  });

  const responses = await Promise.all(
    Array.from(
      {length: 4},
      () => callAssessment(validInput, user)
    )
  );

  const accepted = responses.filter(
    (response) => response.status === 200
  );

  const rejected = responses.filter(
    (response) => response.status === 429
  );

  assert.equal(currentWindow(), window, "Test crossed a quota window");
  assert.equal(accepted.length, 2);
  assert.equal(rejected.length, 2);

  const counter = await counterRef(user).get();

  assert.equal(counter.data().count, RATE_LIMIT);
  assert.equal(await countAssessments(user), 2);
});

test("Expired rate-limit window automatically resets", async () => {
  const user = await createTestUser();
  const window = await startTestWindow();

  // Simulate a fully consumed quota from a previous window.
  await counterRef(user).set({
    windowStartMs: window - WINDOW_MS,
    count: RATE_LIMIT,
  });

  const response = await callAssessment(validInput, user);

  assert.equal(response.status, 200);

  const counter = await counterRef(user).get();

  assert.equal(counter.data().count, 1);
  assert.equal(counter.data().windowStartMs, window);
});

test("Clients cannot read or manipulate rate-limit counters", async () => {
  const user = await createTestUser();

  const created = await callAssessment(validInput, user);

  assert.equal(created.status, 200);

  const url =
    `${DB_URL}/assessmentRateLimits/${user.localId}`;

  const headers = {
    Authorization: `Bearer ${user.idToken}`,
    "Content-Type": "application/json",
  };

  const read = await fetch(url, {headers});

  assert.equal(read.status, 403);

  const modify = await fetch(url, {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      fields: {
        count: {integerValue: "0"},
      },
    }),
  });

  assert.equal(modify.status, 403);

  const remove = await fetch(url, {
    method: "DELETE",
    headers,
  });

  assert.equal(remove.status, 403);

  const otherUser = await createTestUser();

  const create = await fetch(
    `${DB_URL}/assessmentRateLimits/${otherUser.localId}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${otherUser.idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fields: {
          count: {integerValue: "0"},
        },
      }),
    }
  );

  assert.equal(create.status, 403);

  const counter = await counterRef(user).get();

  assert.equal(counter.exists, true);
  assert.equal(counter.data().count, 1);
});
