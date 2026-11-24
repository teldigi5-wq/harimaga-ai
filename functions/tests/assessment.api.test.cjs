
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

test("Assessment owner can retrieve stored result", async () => {
  const response = await readAssessment(
    userA,
    assessmentId,
    userA
  );

  assert.equal(response.status, 200);

  const fields = response.body.fields;

  assert.equal(fields.status.stringValue, "incomplete");
  assert.equal(fields.rulesVersion.stringValue, "prototype-v1");
  assert.equal(
    fields.manualVerificationRequired.booleanValue,
    true
  );
  assert.ok(fields.createdAt.timestampValue);

  assert.deepEqual(
    fields.missingDocuments.arrayValue.values.map(
      (value) => value.stringValue
    ),
    ["national_identity_card"]
  );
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
