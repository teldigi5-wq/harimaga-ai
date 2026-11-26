"use strict";

const {test, before, after} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");

const {
  initializeApp,
  deleteApp,
  getApps
} = require("firebase-admin/app");

const {getAuth} = require("firebase-admin/auth");

const {
  getFirestore
} = require("firebase-admin/firestore");

// Fail closed outside the dedicated local test environment.

assert.equal(
  process.env.HARIMAGA_TEST_PROJECT,
  "demo-harimaga-ai"
);

assert.ok(
  ["127.0.0.1:9099", "localhost:9099"].includes(
    process.env.FIREBASE_AUTH_EMULATOR_HOST
  ),
  "Local Authentication emulator required."
);

assert.ok(
  ["127.0.0.1:8080", "localhost:8080"].includes(
    process.env.FIRESTORE_EMULATOR_HOST
  ),
  "Local Firestore emulator required."
);

assert.equal(getApps().length, 0);

const app = initializeApp({
  projectId: "demo-harimaga-ai"
});

const auth = getAuth(app);
const db = getFirestore(app);

const createdUsers = [];
const createdRefs = [];

const passport = "passport_service";
const birth = "birth_certificate_service";
const transport = "vehicle_licence_service";

const endpointData = Object.freeze({
  listServices: {},
  getServiceCategories: {
    serviceId: passport
  },
  getServiceRequirements: {
    serviceId: passport,
    categoryId: "new_passport"
  },
  evaluateServiceRequirements: {
    serviceId: passport,
    categoryId: "new_passport",
    declaredPresentDocumentTypeIds: [
      "national_identity_card",
      "birth_certificate"
    ]
  }
});

async function signIn(user) {
  const endpoint =
    "http://127.0.0.1:9099/" +
    "identitytoolkit.googleapis.com/v1/" +
    "accounts:signInWithPassword?key=demo-key";

  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email: user.email,
      password: user.password,
      returnSecureToken: true
    }),
    signal: AbortSignal.timeout(10000)
  });

  assert.equal(
    response.ok,
    true,
    `Emulator sign-in failed: HTTP ${response.status}`
  );

  const data = await response.json();

  assert.equal(typeof data.idToken, "string");
  assert.equal(data.localId, user.uid);

  return data.idToken;
}

async function createUser(claims) {
  const uid = `registry-test-${randomUUID()}`;
  const email = `${uid}@example.com`;
  const password = randomUUID();

  await auth.createUser({
    uid,
    email,
    password,
    emailVerified: true
  });

  createdUsers.push(uid);

  if (claims !== undefined) {
    await auth.setCustomUserClaims(uid, claims);
  }

  const user = {uid, email, password};

  return {
    ...user,
    token: await signIn(user)
  };
}

async function seedStaffRecord(collection, uid, record) {
  assert.ok(
    ["officers", "administrators"].includes(collection)
  );

  assert.ok(createdUsers.includes(uid));

  const ref = db.collection(collection).doc(uid);

  createdRefs.push(ref);

  await ref.set(record);

  return ref;
}

async function callRegistry(
  name,
  token,
  data = endpointData[name]
) {
  assert.ok(
    Object.hasOwn(endpointData, name),
    "Unknown registry endpoint"
  );

  const headers = {
    "Content-Type": "application/json"
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const url =
    "http://127.0.0.1:5001/demo-harimaga-ai/" +
    "asia-south1/" + name;

  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    headers,
    body: JSON.stringify({data}),
    signal: AbortSignal.timeout(30000)
  });

  return {
    status: response.status,
    body: await response.json()
  };
}

function assertDenied(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.body.error?.status, code);
  assert.equal("result" in response.body, false);
}

function assertSuccess(response) {
  assert.equal(response.status, 200);
  assert.equal("error" in response.body, false);

  assert.ok(
    Object.hasOwn(response.body, "result")
  );

  return response.body.result;
}

let citizen;

before(async () => {
  citizen = await createUser();
});

// Clean up only synthetic records created by this suite.

after(async () => {
  const errors = [];

  for (const ref of createdRefs) {
    try {
      await ref.delete();
    } catch (error) {
      errors.push(error);
    }
  }

  for (const uid of createdUsers) {
    try {
      await auth.deleteUser(uid);
    } catch (error) {
      if (error.code !== "auth/user-not-found") {
        errors.push(error);
      }
    }
  }

  try {
    await deleteApp(app);
  } catch (error) {
    errors.push(error);
  }

  if (errors.length > 0) {
    throw new AggregateError(
      errors,
      "Integration fixture cleanup failed."
    );
  }
});

// Four unauthenticated HTTP integration tests.

for (const name of Object.keys(endpointData)) {
  test(
    `Registry integration: ${name} denies anonymous requests`,
    async () => {
      const response = await callRegistry(name);

      assertDenied(
        response,
        401,
        "UNAUTHENTICATED"
      );
    }
  );
}

// Four authenticated citizen integration tests.

test("Registry integration: citizen lists services", async () => {
  const result = assertSuccess(
    await callRegistry(
      "listServices",
      citizen.token
    )
  );

  assert.equal(result.services.length, 3);

  assert.deepEqual(
    result.services.map(
      service => service.serviceId
    ).sort(),
    [passport, birth, transport].sort()
  );

  for (const service of result.services) {
    assert.equal(
      service.verificationStatus,
      "unverified_prototype"
    );

    assert.equal(
      service.configurationVersion,
      "prototype-v1"
    );

    assert.equal("departmentId" in service, false);
    assert.equal("internalServiceCode" in service, false);
    assert.equal("categories" in service, false);
  }

  assert.equal(
    result.services.find(
      service => service.serviceId === transport
    ).availability,
    "pending_scope_confirmation"
  );
});

test("Registry integration: citizen discovers categories", async () => {
  const expected = {
    [passport]: [
      "new_passport",
      "passport_renewal"
    ],
    [birth]: [
      "certified_birth_certificate_copy",
      "historical_birth_record_search"
    ]
  };

  for (const serviceId of [passport, birth]) {
    const result = assertSuccess(
      await callRegistry(
        "getServiceCategories",
        citizen.token,
        {serviceId}
      )
    );

    assert.equal(result.service.serviceId, serviceId);

    assert.deepEqual(
      result.categories.map(
        category => category.categoryId
      ),
      expected[serviceId]
    );

    for (const category of result.categories) {
      assert.equal(
        "crossValidationRules" in category,
        false
      );

      assert.equal(
        "documentRequirements" in category,
        false
      );
    }
  }
});

test("Registry integration: citizen reads document requirements", async () => {
  const result = assertSuccess(
    await callRegistry(
      "getServiceRequirements",
      citizen.token
    )
  );

  assert.equal(result.service.serviceId, passport);

  assert.equal(
    result.category.categoryId,
    "new_passport"
  );

  assert.deepEqual(
    result.documentRequirements.map(document => [
      document.documentTypeId,
      document.requirementLevel
    ]),
    [
      ["national_identity_card", "mandatory"],
      ["birth_certificate", "mandatory"],
      ["studio_photo_acknowledgement", "optional"]
    ]
  );

  for (const document of result.documentRequirements) {
    assert.equal(
      document.requiresSharpSanitization,
      true
    );

    assert.equal(
      document.maxSizeBytes,
      5 * 1024 * 1024
    );
  }
});

test("Registry integration: citizen evaluates requirements", async () => {
  const complete = assertSuccess(
    await callRegistry(
      "evaluateServiceRequirements",
      citizen.token
    )
  );

  assert.equal(complete.ok, true);
  assert.equal(complete.status, "needs_review");
  assert.equal(complete.manualVerificationRequired, true);

  assert.equal(
    complete.mandatoryDocumentsDeclaredPresent,
    true
  );

  assert.deepEqual(
    complete.missingMandatoryDocumentTypeIds,
    []
  );

  const incomplete = assertSuccess(
    await callRegistry(
      "evaluateServiceRequirements",
      citizen.token,
      {
        serviceId: passport,
        categoryId: "new_passport",
        declaredPresentDocumentTypeIds: []
      }
    )
  );

  assert.equal(incomplete.status, "incomplete");

  assert.equal(
    incomplete.manualVerificationRequired,
    true
  );

  assert.deepEqual(
    incomplete.missingMandatoryDocumentTypeIds,
    [
      "national_identity_card",
      "birth_certificate"
    ]
  );
});

// One scoped application-data integrity test.

test("Registry integration: read-only calls create no assessments or quotas", async () => {
  const user = await createUser();

  const assessments = db.collection("users")
    .doc(user.uid)
    .collection("assessments");

  const quota = db.collection("assessmentRateLimits")
    .doc(user.uid);

  assert.equal((await assessments.get()).size, 0);
  assert.equal((await quota.get()).exists, false);

  for (const name of Object.keys(endpointData)) {
    assertSuccess(
      await callRegistry(name, user.token)
    );
  }

  assert.equal((await assessments.get()).size, 0);
  assert.equal((await quota.get()).exists, false);
});

// REGISTRY RBAC INTEGRATION TESTS

const registryOfficerRecord = Object.freeze({
  role: "officer",
  active: true,
  departmentId: "department_immigration_emigration",
  authorizationVersion: 1
});

const registryAdminRecord = Object.freeze({
  role: "admin",
  active: true,
  departmentId: null,
  authorizationVersion: 1
});

async function createRegistryStaff(role) {
  assert.ok(
    ["officer", "admin"].includes(role)
  );

  const user = await createUser({
    role,
    authorizationVersion: 1
  });

  if (role === "officer") {
    await seedStaffRecord(
      "officers",
      user.uid,
      registryOfficerRecord
    );
  } else {
    await seedStaffRecord(
      "administrators",
      user.uid,
      registryAdminRecord
    );
  }

  return user;
}

async function assertRegistryAccessDenied(
  token,
  status = 403,
  code = "PERMISSION_DENIED"
) {
  for (const name of Object.keys(endpointData)) {
    const response = await callRegistry(
      name,
      token
    );

    assertDenied(response, status, code);
  }
}

// Six authorized staff discovery tests.

const discoveryEndpoints = [
  "listServices",
  "getServiceCategories",
  "getServiceRequirements"
];

for (const role of ["officer", "admin"]) {
  for (const name of discoveryEndpoints) {
    test(
      `Registry RBAC: active ${role} can call ${name}`,
      async () => {
        const user = await createRegistryStaff(role);

        const expected = assertSuccess(
          await callRegistry(
            name,
            citizen.token
          )
        );

        const actual = assertSuccess(
          await callRegistry(
            name,
            user.token
          )
        );

        assert.deepEqual(actual, expected);
      }
    );
  }
}

// Two citizen-only evaluation boundary tests.

for (const role of ["officer", "admin"]) {
  test(
    `Registry RBAC: ${role} cannot evaluate citizen requirements`,
    async () => {
      const user = await createRegistryStaff(role);

      assertSuccess(
        await callRegistry(
          "listServices",
          user.token
        )
      );

      const response = await callRegistry(
        "evaluateServiceRequirements",
        user.token
      );

      assertDenied(
        response,
        403,
        "PERMISSION_DENIED"
      );

      const manipulated = await callRegistry(
        "evaluateServiceRequirements",
        user.token,
        {
          ...endpointData.evaluateServiceRequirements,
          role: "citizen"
        }
      );

      assertDenied(
        manipulated,
        403,
        "PERMISSION_DENIED"
      );
    }
  );
}

// Two privileged claims without trusted records tests.

for (const role of ["officer", "admin"]) {
  test(
    `Registry RBAC: ${role} claims without staff record denied`,
    async () => {
      const user = await createUser({
        role,
        authorizationVersion: 1
      });

      await assertRegistryAccessDenied(
        user.token
      );
    }
  );
}

// Five inconsistent authorization state tests.

test("Registry RBAC: conflicting staff records denied", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1
  });

  await seedStaffRecord(
    "officers",
    user.uid,
    registryOfficerRecord
  );

  await seedStaffRecord(
    "administrators",
    user.uid,
    registryAdminRecord
  );

  await assertRegistryAccessDenied(
    user.token
  );
});

test("Registry RBAC: unsupported officer department denied", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1
  });

  await seedStaffRecord(
    "officers",
    user.uid,
    {
      ...registryOfficerRecord,
      departmentId: "department_unsupported"
    }
  );

  await assertRegistryAccessDenied(
    user.token
  );
});

test("Registry RBAC: citizen token cannot bypass staff record", async () => {
  const user = await createUser();

  await seedStaffRecord(
    "officers",
    user.uid,
    registryOfficerRecord
  );

  await assertRegistryAccessDenied(
    user.token
  );
});

test("Registry RBAC: admin claims with officer record denied", async () => {
  const user = await createUser({
    role: "admin",
    authorizationVersion: 1
  });

  await seedStaffRecord(
    "officers",
    user.uid,
    registryOfficerRecord
  );

  await assertRegistryAccessDenied(
    user.token
  );
});

test("Registry RBAC: officer claims with admin record denied", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1
  });

  await seedStaffRecord(
    "administrators",
    user.uid,
    registryAdminRecord
  );

  await assertRegistryAccessDenied(
    user.token
  );
});

// REGISTRY HTTP VALIDATION TESTS

const invalidRegistryMessage =
  "Invalid service registry request.";

async function expectRegistryHttpError(
  name,
  data,
  status,
  code,
  message
) {
  const response = await callRegistry(
    name,
    citizen.token,
    data
  );

  assertDenied(response, status, code);

  assert.equal(
    response.body.error.message,
    message
  );

  assert.deepEqual(
    Object.keys(response.body.error).sort(),
    ["message", "status"]
  );
}

// Four malformed payload validation tests.

for (const name of Object.keys(endpointData)) {
  test(
    `Registry HTTP: ${name} rejects malformed payloads`,
    async () => {
      const valid = endpointData[name];

      const invalid = [
        null,
        [],
        "",
        123,
        true,
        {...valid, role: "admin"},
        {...valid, departmentId: "department_motor_traffic"},
        {...valid, internalServiceCode: "INTERNAL-VL-01"},
        {...valid, status: "approved"},
        {...valid, authorizationVersion: 999},
        {...valid, verificationStatus: "verified_statutory"},
        {...valid, manualVerificationRequired: false}
      ];

      if (name !== "listServices") {
        invalid.push(
          {...valid, serviceId: ""},
          {...valid, serviceId: "PASSPORT_SERVICE"},
          {...valid, serviceId: " passport_service"},
          {...valid, serviceId: "passport_service\n"},
          {...valid, serviceId: "a".repeat(65)}
        );
      }

      if (
        name === "getServiceRequirements" ||
        name === "evaluateServiceRequirements"
      ) {
        invalid.push(
          {...valid, categoryId: ""},
          {...valid, categoryId: "new_passport\n"},
          {...valid, categoryId: "a".repeat(65)}
        );
      }

      if (name === "evaluateServiceRequirements") {
        invalid.push(
          {
            ...valid,
            declaredPresentDocumentTypeIds: null
          },
          {
            ...valid,
            declaredPresentDocumentTypeIds: "birth_certificate"
          },
          {
            ...valid,
            declaredPresentDocumentTypeIds: [
              "birth_certificate",
              "birth_certificate"
            ]
          },
          {
            ...valid,
            declaredPresentDocumentTypeIds: [123]
          },
          {
            ...valid,
            declaredPresentDocumentTypeIds: Array.from(
              {length: 33},
              (_, index) => `document_${index}`
            )
          }
        );
      }

      for (const data of invalid) {
        await expectRegistryHttpError(
          name,
          data,
          400,
          "INVALID_ARGUMENT",
          invalidRegistryMessage
        );
      }
    }
  );
}

// Three unknown service tests.

const serviceSpecificEndpoints = [
  "getServiceCategories",
  "getServiceRequirements",
  "evaluateServiceRequirements"
];

for (const name of serviceSpecificEndpoints) {
  test(
    `Registry HTTP: ${name} rejects unknown services`,
    async () => {
      for (const serviceId of [
        "unknown_service",
        "constructor",
        "tostring"
      ]) {
        await expectRegistryHttpError(
          name,
          {
            ...endpointData[name],
            serviceId
          },
          404,
          "NOT_FOUND",
          "Service not found."
        );
      }
    }
  );
}

// Three unavailable transport service tests.

for (const name of serviceSpecificEndpoints) {
  test(
    `Registry HTTP: ${name} rejects pending transport service`,
    async () => {
      await expectRegistryHttpError(
        name,
        {
          ...endpointData[name],
          serviceId: transport
        },
        400,
        "FAILED_PRECONDITION",
        "Service is currently unavailable."
      );
    }
  );
}

// Two unknown and cross-service category tests.

for (const name of [
  "getServiceRequirements",
  "evaluateServiceRequirements"
]) {
  test(
    `Registry HTTP: ${name} rejects foreign categories`,
    async () => {
      for (const categoryId of [
        "unknown_category",
        "certified_birth_certificate_copy",
        "historical_birth_record_search"
      ]) {
        await expectRegistryHttpError(
          name,
          {
            ...endpointData[name],
            categoryId
          },
          404,
          "NOT_FOUND",
          "Service category not found."
        );
      }

      await expectRegistryHttpError(
        name,
        {
          ...endpointData[name],
          serviceId: birth,
          categoryId: "new_passport"
        },
        404,
        "NOT_FOUND",
        "Service category not found."
      );
    }
  );
}

// One document injection test.

test("Registry HTTP: foreign and unknown document types denied", async () => {
  for (const documentTypeId of [
    "unknown_document",
    "applicant_identity_card",
    "hospital_birth_declaration",
    "constructor"
  ]) {
    await expectRegistryHttpError(
      "evaluateServiceRequirements",
      {
        ...endpointData.evaluateServiceRequirements,
        declaredPresentDocumentTypeIds: [
          "national_identity_card",
          documentTypeId
        ]
      },
      400,
      "INVALID_ARGUMENT",
      "Unknown document type for the selected category."
    );
  }
});

// One authentication precedence test.

test("Registry HTTP: authentication precedes application payload validation", async () => {
  for (const name of Object.keys(endpointData)) {
    const response = await callRegistry(
      name,
      undefined,
      {
        role: "admin",
        status: "approved",
        manualVerificationRequired: false
      }
    );

    assertDenied(
      response,
      401,
      "UNAUTHENTICATED"
    );
  }
});

// One callable transport envelope test.

test("Registry HTTP: invalid callable envelopes rejected", async () => {
  for (const name of Object.keys(endpointData)) {
    const url =
      "http://127.0.0.1:5001/demo-harimaga-ai/" +
      "asia-south1/" + name;

    for (const body of [
      {},
      {
        data: endpointData[name],
        unexpectedProperty: true
      }
    ]) {
      const response = await fetch(url, {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${citizen.token}`
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30000)
      });

      assertDenied(
        {
          status: response.status,
          body: await response.json()
        },
        400,
        "INVALID_ARGUMENT"
      );
    }
  }
});

// One application-data integrity test.

test("Registry HTTP: rejected requests preserve assessments and existing quotas", async () => {
  const user = await createUser();

  const quota = db.collection("assessmentRateLimits")
    .doc(user.uid);

  const assessments = db.collection("users")
    .doc(user.uid)
    .collection("assessments");

  const originalQuota = {
    count: 4,
    windowStartMs:
      Math.floor(Date.now() / 60000) * 60000
  };

  createdRefs.push(quota);

  await quota.set(originalQuota);

  assert.equal(
    (await assessments.get()).size,
    0
  );

  for (const name of Object.keys(endpointData)) {
    const response = await callRegistry(
      name,
      user.token,
      {
        ...endpointData[name],
        role: "admin",
        status: "approved"
      }
    );

    assertDenied(
      response,
      400,
      "INVALID_ARGUMENT"
    );
  }

  assert.deepEqual(
    (await quota.get()).data(),
    originalQuota
  );

  assert.equal(
    (await assessments.get()).size,
    0
  );
});

// REGISTRY ACCOUNT LIFECYCLE TESTS

const {setTimeout: delay} = require("node:timers/promises");

async function assertCurrentRegistryAccess(token, role) {
  for (const name of discoveryEndpoints) {
    assertSuccess(
      await callRegistry(name, token)
    );
  }

  const evaluation = await callRegistry(
    "evaluateServiceRequirements",
    token
  );

  if (role === "citizen") {
    const result = assertSuccess(evaluation);

    assert.equal(
      result.manualVerificationRequired,
      true
    );
  } else {
    assertDenied(
      evaluation,
      403,
      "PERMISSION_DENIED"
    );
  }
}

async function createLifecycleUser(role) {
  if (role === "citizen") {
    return createUser();
  }

  return createRegistryStaff(role);
}

function getLifecycleStaffRef(role, uid) {
  assert.ok(
    ["officer", "admin"].includes(role)
  );

  assert.ok(createdUsers.includes(uid));

  const collection = role === "officer" ?
    "officers" : "administrators";

  return db.collection(collection).doc(uid);
}

// One invalid token integration test.

test("Registry lifecycle: invalid identity tokens denied", async () => {
  await assertRegistryAccessDenied(
    "invalid-synthetic-token",
    401,
    "UNAUTHENTICATED"
  );
});

// Three session revocation and recovery tests.

for (const role of ["citizen", "officer", "admin"]) {
  test(
    `Registry lifecycle: revoked ${role} token denied everywhere`,
    async () => {
      const user = await createLifecycleUser(role);

      await assertCurrentRegistryAccess(
        user.token,
        role
      );

      const decoded = await auth.verifyIdToken(
        user.token
      );

      // Separate authentication and revocation timestamps.

      await delay(1500);

      await auth.revokeRefreshTokens(user.uid);

      const account = await auth.getUser(user.uid);

      const revokedAt = Math.floor(
        Date.parse(account.tokensValidAfterTime) / 1000
      );

      assert.ok(
        revokedAt > decoded.auth_time,
        "Revocation must occur after authentication."
      );

      await assertRegistryAccessDenied(
        user.token,
        401,
        "UNAUTHENTICATED"
      );

      const freshToken = await signIn(user);

      await assertCurrentRegistryAccess(
        freshToken,
        role
      );

      await assertRegistryAccessDenied(
        user.token,
        401,
        "UNAUTHENTICATED"
      );
    }
  );
}

// Two account lifecycle rejection tests.

test("Registry lifecycle: disabled citizen denied everywhere", async () => {
  const user = await createUser();

  await assertCurrentRegistryAccess(
    user.token,
    "citizen"
  );

  await auth.updateUser(user.uid, {
    disabled: true
  });

  const account = await auth.getUser(user.uid);

  assert.equal(account.disabled, true);

  await assertRegistryAccessDenied(
    user.token,
    401,
    "UNAUTHENTICATED"
  );
});

test("Registry lifecycle: deleted citizen denied everywhere", async () => {
  const user = await createUser();

  await assertCurrentRegistryAccess(
    user.token,
    "citizen"
  );

  await auth.deleteUser(user.uid);

  await assert.rejects(
    () => auth.getUser(user.uid),
    {code: "auth/user-not-found"}
  );

  await assertRegistryAccessDenied(
    user.token,
    401,
    "UNAUTHENTICATED"
  );
});

// Six dynamic staff authorization tests.

for (const role of ["officer", "admin"]) {
  test(
    `Registry lifecycle: deactivated ${role} denied everywhere`,
    async () => {
      const user = await createRegistryStaff(role);

      await assertCurrentRegistryAccess(
        user.token,
        role
      );

      const ref = getLifecycleStaffRef(
        role,
        user.uid
      );

      await ref.update({
        active: false
      });

      assert.equal(
        (await ref.get()).data().active,
        false
      );

      await assertRegistryAccessDenied(
        user.token
      );

      // A new token cannot bypass an inactive staff record.

      const freshToken = await signIn(user);

      await assertRegistryAccessDenied(
        freshToken
      );
    }
  );

  test(
    `Registry lifecycle: outdated ${role} authorization denied`,
    async () => {
      const user = await createRegistryStaff(role);

      await assertCurrentRegistryAccess(
        user.token,
        role
      );

      const ref = getLifecycleStaffRef(
        role,
        user.uid
      );

      await ref.update({
        authorizationVersion: 2
      });

      assert.equal(
        (await ref.get()).data().authorizationVersion,
        2
      );

      await assertRegistryAccessDenied(
        user.token
      );

      // Refreshing a token without updating its claims
      // must not restore authorization.

      const outdatedToken = await signIn(user);

      await assertRegistryAccessDenied(
        outdatedToken
      );

      // Restore access only when trusted claims and the
      // current Firestore authorization version match.

      await auth.setCustomUserClaims(user.uid, {
        role,
        authorizationVersion: 2
      });

      const freshToken = await signIn(user);

      await assertCurrentRegistryAccess(
        freshToken,
        role
      );

      // Previously issued tokens remain unauthorized.

      await assertRegistryAccessDenied(
        user.token
      );

      await assertRegistryAccessDenied(
        outdatedToken
      );
    }
  );

  test(
    `Registry lifecycle: removed ${role} record denies access`,
    async () => {
      const user = await createRegistryStaff(role);

      await assertCurrentRegistryAccess(
        user.token,
        role
      );

      const ref = getLifecycleStaffRef(
        role,
        user.uid
      );

      await ref.delete();

      assert.equal(
        (await ref.get()).exists,
        false
      );

      await assertRegistryAccessDenied(
        user.token
      );

      const freshToken = await signIn(user);

      await assertRegistryAccessDenied(
        freshToken
      );
    }
  );
}
