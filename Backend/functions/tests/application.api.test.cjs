"use strict";

const {test, before, after} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {setTimeout: delay} = require("node:timers/promises");

const PROJECT = "demo-harimaga-ai";

assert.equal(
  process.env.HARIMAGA_TEST_PROJECT,
  PROJECT
);

for (const [key, port] of [
  ["FIREBASE_AUTH_EMULATOR_HOST", 9099],
  ["FIRESTORE_EMULATOR_HOST", 8080],
  ["FIREBASE_STORAGE_EMULATOR_HOST", 9199]
]) {
  assert.ok([
    "127.0.0.1:" + port,
    "localhost:" + port
  ].includes(process.env[key]), key);
}

for (const key of [
  "GCLOUD_PROJECT",
  "GOOGLE_CLOUD_PROJECT",
  "GCP_PROJECT"
]) {
  if (process.env[key] !== undefined) {
    assert.equal(process.env[key], PROJECT);
  }
}

assert.ok(
  process.env.HARIMAGA_PRIVATE_STORAGE_DIR
);

const {
  initializeApp,
  deleteApp
} = require("firebase-admin/app");

const {
  getFirestore
} = require("firebase-admin/firestore");

const {
  getAuth
} = require("firebase-admin/auth");

const sharp = require("sharp");

const app = initializeApp({projectId: PROJECT});
const auth = getAuth(app);
const db = getFirestore(app);

const users = new Set();

let input;

const publicFields = [
  "documentId",
  "version",
  "serviceId",
  "categoryId",
  "documentTypeId",
  "declaredDocumentType",
  "configurationVersion",
  "mimeType",
  "sizeBytes",
  "width",
  "height",
  "readyAtMs",
  "expiresAtMs",
  "manualVerificationRequired"
].sort();

const documents = uid =>
  db.collection("users")
    .doc(uid)
    .collection("documents");

const quota = uid =>
  db.collection("documentApiRateLimits").doc(uid);

before(async () => {
  const image = await sharp({
    create: {
      width: 64,
      height: 48,
      channels: 3,
      background: "#315d82"
    }
  }).png().toBuffer();

  input = Object.freeze({
    serviceId: "passport_service",
    categoryId: "new_passport",
    documentTypeId: "national_identity_card",
    mimeType: "image/png",
    contentBase64: image.toString("base64")
  });
});

const signIn = async user => {
  const response = await fetch(
    "http://127.0.0.1:9099/" +
    "identitytoolkit.googleapis.com/v1/" +
    "accounts:signInWithPassword?key=demo-key",
    {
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
    }
  );

  assert.equal(response.ok, true);

  const result = await response.json();

  assert.equal(result.localId, user.uid);
  assert.equal(typeof result.idToken, "string");

  return result.idToken;
};

const makeUser = async (role = "citizen") => {
  const uid = "application-api-" + randomUUID();

  const user = {
    uid,
    email: uid + "@example.com",
    password: randomUUID()
  };

  await auth.createUser({
    ...user,
    emailVerified: true
  });

  users.add(uid);

  if (role !== "citizen") {
    await auth.setCustomUserClaims(uid, {
      role,
      authorizationVersion: 1
    });

    const collection = role === "officer" ?
      "officers" :
      "administrators";

    await db.collection(collection).doc(uid).set({
      role,
      active: true,
      departmentId: role === "officer" ?
        "department_immigration_emigration" :
        null,
      authorizationVersion: 1
    });
  }

  return {
    ...user,
    token: await signIn(user)
  };
};

const call = async (endpoint, user, data) => {
  assert.ok([
    "uploadDocument",
    "replaceDocument",
    "getDocument",
    "submitApplication"
  ].includes(endpoint));

  const headers = {
    "Content-Type": "application/json"
  };

  if (user) {
    headers.Authorization = "Bearer " + user.token;
  }

  const url =
    "http://127.0.0.1:5001/" +
    PROJECT +
    "/asia-south1/" +
    endpoint;

  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    headers,
    body: JSON.stringify({
      data: ["uploadDocument", "replaceDocument"].includes(endpoint) &&
        !Object.hasOwn(data, "idempotencyKey") ?
        {...data, idempotencyKey: randomUUID()} :
        data
    }),
    signal: AbortSignal.timeout(60000)
  });

  return {
    status: response.status,
    cacheControl: response.headers.get("cache-control"),
    body: await response.json()
  };
};

const success = response => {
  assert.equal(
    response.status,
    200,
    JSON.stringify(response.body.error ?? {})
  );

  assert.equal("error" in response.body, false);
  assert.ok(Object.hasOwn(response.body, "result"));

  return response.body.result;
};

const denied = (response, status, code) => {
  assert.equal(response.status, status);
  assert.equal(response.body.error?.status, code);
  assert.equal("result" in response.body, false);
};

const validateMetadata = metadata => {
  assert.deepEqual(
    Object.keys(metadata).sort(),
    publicFields
  );

  assert.match(
    metadata.documentId,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  );

  assert.equal(metadata.mimeType, "image/jpeg");
  assert.equal(metadata.manualVerificationRequired, true);

  assert.equal(
    metadata.expiresAtMs > metadata.readyAtMs,
    true
  );

  for (const forbidden of [
    "ownerUid",
    "objectKey",
    "storageGeneration",
    "reservationId",
    "contentSha256",
    "leaseExpiresAtMs"
  ]) {
    assert.equal(forbidden in metadata, false);
  }
};

const upload = async user => {
  const metadata = success(
    await call("uploadDocument", user, input)
  );

  validateMetadata(metadata);

  return metadata;
};

after(async () => {
  try {
    for (const uid of users) {
      assert.ok(uid.startsWith("application-api-"));

      const snapshot = await documents(uid).get();

      for (const series of snapshot.docs) {
        const versions = await series.ref
          .collection("versions").get();

        for (const version of versions.docs) {
          await version.ref
            .collection("recovery")
            .doc("claim")
            .delete();

          await version.ref.delete();
        }

        await series.ref.delete();
      }

      const operations = await db.collection("users")
        .doc(uid)
        .collection("documentOperations")
        .get();

      for (const operation of operations.docs) {
        await operation.ref.delete();
      }

      const submitted = await db.collection("applications")
        .where("ownerUid", "==", uid).get();

      for (const application of submitted.docs) {
        assert.equal(application.data().ownerUid, uid);
        await application.ref.delete();
      }

      for (const name of [
        "applicationOperations",
        "applicationFingerprints"
      ]) {
        const entries = await db.collection("users")
          .doc(uid).collection(name).get();

        for (const entry of entries.docs) {
          await entry.ref.delete();
        }
      }

      await quota(uid).delete();

      await db.collection("applicationApiRateLimits")
        .doc(uid).delete();

      await db.collection("officers").doc(uid).delete();

      await db.collection("administrators")
        .doc(uid).delete();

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







const NIC = "national_identity_card";
const BIRTH = "birth_certificate";

const appCollection = db.collection("applications");

const userCollection = (uid, name) =>
  db.collection("users").doc(uid).collection(name);

const operations = uid =>
  userCollection(uid, "applicationOperations");

const fingerprints = uid =>
  userCollection(uid, "applicationFingerprints");

const submissionQuota = uid =>
  db.collection("applicationApiRateLimits").doc(uid);

const ref = metadata => ({
  documentId: metadata.documentId,
  version: metadata.version
});

const request = (documents, key = randomUUID()) => ({
  serviceId: "passport_service",
  categoryId: "new_passport",
  documents,
  idempotencyKey: key,
  acknowledgePrototype: true
});

const makePair = async user => {
  const first = await upload(user);

  const second = success(
    await call("uploadDocument", user, {
      ...input,
      documentTypeId: BIRTH
    })
  );

  return [ref(first), ref(second)];
};

const fakePair = () => [
  {documentId: randomUUID(), version: 1},
  {documentId: randomUUID(), version: 1}
];

const submit = (user, data) =>
  call("submitApplication", user, data);

const ownedApplications = uid =>
  appCollection.where("ownerUid", "==", uid).get();

const counts = async uid => ({
  applications: (await ownedApplications(uid)).size,
  operations: (await operations(uid).get()).size,
  fingerprints: (await fingerprints(uid).get()).size
});

const currentWindow = () =>
  Math.floor(Date.now() / 60000) * 60000;

const safeQuotaWindow = async () => {
  const remaining = 60000 - Date.now() % 60000;

  if (remaining < 20000) {
    await delay(remaining + 250);
  }

  return currentWindow();
};

// 01: Successful transactional submission.

test("complete evidence creates one internally routed application",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);
    const data = request(pair);

    const response = await submit(user, data);
    const result = success(response);

    assert.match(response.cacheControl ?? "", /no-store/i);

    assert.equal(result.status, "submitted_for_review");
    assert.equal(result.readinessStatus, "requires_review");
    assert.equal(result.consistencyMode, "not_run");
    assert.equal(result.prototype, true);
    assert.equal(result.manualVerificationRequired, true);
    assert.equal(result.documents.length, 2);

    assert.deepEqual(await counts(user.uid), {
      applications: 1,
      operations: 1,
      fingerprints: 1
    });

    const record = (
      await appCollection.doc(result.applicationId).get()
    ).data();

    assert.equal(record.ownerUid, user.uid);

    assert.equal(
      record.departmentId,
      "department_immigration_emigration"
    );

    assert.equal(
      record.internalServiceCode,
      "INTERNAL-PP-01"
    );

    for (const evidence of record.evidence) {
      const stored = (
        await documents(user.uid)
          .doc(evidence.documentId)
          .collection("versions")
          .doc(String(evidence.version))
          .get()
      ).data();

      assert.equal(
        evidence.contentSha256,
        stored.contentSha256
      );

      assert.equal(
        evidence.storageGeneration,
        stored.storageGeneration
      );

      assert.equal(
        evidence.reservationId,
        stored.reservationId
      );
    }

    const receipt = (
      await operations(user.uid)
        .doc(data.idempotencyKey).get()
    ).data();

    const index = (
      await fingerprints(user.uid)
        .doc(record.requestFingerprint).get()
    ).data();

    assert.deepEqual(receipt, index);
    assert.equal(receipt.applicationId, result.applicationId);

    const serialized = JSON.stringify(result);

    for (const forbidden of [
      user.uid,
      "ownerUid",
      "requestFingerprint",
      "contentSha256",
      "reservationId",
      "storageGeneration",
      "contentBase64",
      "objectKey"
    ]) {
      assert.equal(serialized.includes(forbidden), false);
    }
  }
);

// 02: Idempotent replay.

test("same key and reordered documents replay original submission",
  async () => {
    const user = await makeUser();
    const data = request(await makePair(user));

    const first = success(await submit(user, data));

    const second = success(await submit(user, {
      ...data,
      documents: [...data.documents].reverse()
    }));

    assert.deepEqual(first, second);

    assert.deepEqual(await counts(user.uid), {
      applications: 1,
      operations: 1,
      fingerprints: 1
    });
  }
);

// 03: Duplicate protection across different keys.

test("different keys cannot duplicate identical document selection",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const first = success(
      await submit(user, request(pair))
    );

    const second = success(
      await submit(user, request(pair))
    );

    assert.deepEqual(first, second);

    assert.deepEqual(await counts(user.uid), {
      applications: 1,
      operations: 2,
      fingerprints: 1
    });
  }
);

// 04: Conflicting key reuse.

test("same submission key cannot be reused for different evidence",
  async () => {
    const user = await makeUser();
    const data = request(await makePair(user));

    success(await submit(user, data));

    denied(await submit(user, {
      ...data,
      documents: [
        {...data.documents[0], version: 2},
        data.documents[1]
      ]
    }), 409, "ALREADY_EXISTS");

    assert.deepEqual(await counts(user.uid), {
      applications: 1,
      operations: 1,
      fingerprints: 1
    });
  }
);

// 05: Concurrent duplicate submissions.

test("concurrent submission requests produce one application",
  {timeout: 90000},
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);
    const data = request(pair);

    const responses = await Promise.all([
      submit(user, data),
      submit(user, data),
      submit(user, request(pair))
    ]);

    const results = responses.map(success);

    assert.deepEqual(results[0], results[1]);
    assert.deepEqual(results[0], results[2]);

    assert.deepEqual(await counts(user.uid), {
      applications: 1,
      operations: 2,
      fingerprints: 1
    });
  }
);

// 06: Authentication and role boundaries.

test("anonymous officers and administrators cannot submit",
  async () => {
    denied(
      await submit(null, request(fakePair())),
      401,
      "UNAUTHENTICATED"
    );

    for (const role of ["officer", "admin"]) {
      const user = await makeUser(role);

      denied(
        await submit(user, request(fakePair())),
        403,
        "PERMISSION_DENIED"
      );

      assert.equal(
        (await submissionQuota(user.uid).get()).exists,
        false
      );
    }
  }
);

// 07: Strict submission request validation.

test("injected fields missing acknowledgement and incomplete sets fail",
  async () => {
    const user = await makeUser();
    const data = request(fakePair());

    for (const invalid of [
      {...data, ownerUid: user.uid},
      {...data, status: "approved"},
      {...data, departmentId: "department_motor_traffic"},
      {...data, acknowledgePrototype: false}
    ]) {
      denied(
        await submit(user, invalid),
        400,
        "INVALID_ARGUMENT"
      );
    }

    denied(
      await submit(user, {...data, documents: []}),
      400,
      "FAILED_PRECONDITION"
    );

    assert.deepEqual(await counts(user.uid), {
      applications: 0,
      operations: 0,
      fingerprints: 0
    });
  }
);

// 08: Foreign evidence isolation.

test("foreign and mixed-owner evidence cannot be submitted",
  async () => {
    const owner = await makeUser();
    const other = await makeUser();

    const first = await makePair(owner);
    const second = await makePair(other);

    for (const pair of [
      second,
      [first[0], second[1]]
    ]) {
      denied(
        await submit(owner, request(pair)),
        404,
        "NOT_FOUND"
      );
    }

    assert.equal(
      (await ownedApplications(owner.uid)).size,
      0
    );
  }
);

// 09: Current-version enforcement.

test("superseded versions cannot create new applications",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const replacement = success(
      await call("replaceDocument", user, {
        ...input,
        documentId: pair[0].documentId
      })
    );

    denied(
      await submit(user, request(pair)),
      400,
      "FAILED_PRECONDITION"
    );

    assert.deepEqual(await counts(user.uid), {
      applications: 0,
      operations: 0,
      fingerprints: 0
    });

    const result = success(await submit(
      user,
      request([ref(replacement), pair[1]])
    ));

    assert.equal(
      result.documents.find(
        item => item.documentTypeId === NIC
      ).version,
      2
    );
  }
);

// 10: Corrupted document metadata.

test("corrupted authoritative evidence fails before persistence",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const versionRef = documents(user.uid)
      .doc(pair[0].documentId)
      .collection("versions")
      .doc(String(pair[0].version));

    const original = (await versionRef.get()).data();

    await versionRef.set({
      ...original,
      unauthorizedField: true
    });

    try {
      denied(
        await submit(user, request(pair)),
        500,
        "DATA_LOSS"
      );

      assert.deepEqual(await counts(user.uid), {
        applications: 0,
        operations: 0,
        fingerprints: 0
      });
    } finally {
      await versionRef.set(original);
    }
  }
);

// 11: Stable acknowledgement after document replacement.

test("committed submissions replay without changing bound evidence",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);
    const data = request(pair);

    const first = success(await submit(user, data));

    await call("replaceDocument", user, {
      ...input,
      documentId: pair[0].documentId
    }).then(success);

    const replay = success(await submit(user, data));

    assert.deepEqual(first, replay);

    assert.equal(
      replay.documents.find(
        item => item.documentTypeId === NIC
      ).version,
      1
    );

    assert.equal(
      (await ownedApplications(user.uid)).size,
      1
    );
  }
);

// 12: Independent quota enforcement.

test("concurrent submission requests respect transactional quota",
  {timeout: 90000},
  async () => {
    const user = await makeUser();
    const data = request(await makePair(user));

    const windowStartMs = await safeQuotaWindow();

    await submissionQuota(user.uid).set({
      windowStartMs,
      count: 5
    });

    const responses = await Promise.all([
      submit(user, data),
      submit(user, data),
      submit(user, data)
    ]);

    assert.equal(
      responses.filter(item => item.status === 200).length,
      1
    );

    const rejected = responses.filter(
      item => item.status !== 200
    );

    assert.equal(rejected.length, 2);

    for (const item of rejected) {
      denied(item, 429, "RESOURCE_EXHAUSTED");
    }

    assert.deepEqual(
      (await submissionQuota(user.uid).get()).data(),
      {windowStartMs, count: 6}
    );

    assert.equal(
      (await ownedApplications(user.uid)).size,
      1
    );
  }
);

// 13: Corrupted quota receipt and fingerprint protection.

test("corrupted persistence records fail closed",
  async () => {
    const user = await makeUser();
    const data = request(await makePair(user));

    await submissionQuota(user.uid).set({
      windowStartMs: currentWindow(),
      count: -1
    });

    denied(
      await submit(user, data),
      500,
      "DATA_LOSS"
    );

    await submissionQuota(user.uid).delete();

    const result = success(await submit(user, data));

    const operationRef = operations(user.uid)
      .doc(data.idempotencyKey);

    const original = (await operationRef.get()).data();

    await operationRef.set({
      ...original,
      applicationId: randomUUID()
    });

    denied(
      await submit(user, data),
      500,
      "DATA_LOSS"
    );

    await operationRef.set(original);

    const indexRef = fingerprints(user.uid)
      .doc(original.fingerprint);

    await indexRef.delete();

    denied(
      await submit(user, data),
      500,
      "DATA_LOSS"
    );

    await indexRef.set(original);

    const applicationRef =
      appCollection.doc(result.applicationId);

    await applicationRef.update({
      manualVerificationRequired: false
    });

    denied(
      await submit(user, data),
      500,
      "DATA_LOSS"
    );

    await applicationRef.update({
      manualVerificationRequired: true
    });

    assert.deepEqual(
      success(await submit(user, data)),
      result
    );
  }
);

// 14: Direct Firestore denial.

test("direct application and index operations are denied",
  {timeout: 90000},
  async () => {
    const {
      initializeTestEnvironment,
      assertFails
    } = require("@firebase/rules-unit-testing");

    const {
      doc,
      getDoc,
      getDocs,
      setDoc,
      updateDoc,
      deleteDoc
    } = require("firebase/firestore");

    const owner = await makeUser();
    const other = await makeUser();
    const officer = await makeUser("officer");
    const admin = await makeUser("admin");

    const data = request(await makePair(owner));

    const result = success(await submit(owner, data));

    const receiptRef = operations(owner.uid)
      .doc(data.idempotencyKey);

    const receipt = (await receiptRef.get()).data();

    const targets = [
      appCollection.doc(result.applicationId),
      receiptRef,
      fingerprints(owner.uid).doc(receipt.fingerprint),
      submissionQuota(owner.uid)
    ];

    const environment = await initializeTestEnvironment({
      projectId: PROJECT,
      firestore: {
        host: "127.0.0.1",
        port: 8080
      }
    });

    try {
      const clients = [
        environment.unauthenticatedContext(),
        environment.authenticatedContext(owner.uid),
        environment.authenticatedContext(other.uid),
        environment.authenticatedContext(officer.uid, {
          role: "officer",
          authorizationVersion: 1
        }),
        environment.authenticatedContext(admin.uid, {
          role: "admin",
          authorizationVersion: 1
        })
      ];

      const originals = await Promise.all(
        targets.map(async target => (await target.get()).data())
      );

      let checks = 0;

      for (const client of clients) {
        const firestore = client.firestore();

        for (const target of targets) {
          const existing = doc(firestore, target.path);

          const missing = doc(
            existing.parent,
            randomUUID()
          );

          await assertFails(getDoc(existing));
          await assertFails(getDocs(existing.parent));
          await assertFails(setDoc(missing, {injected: true}));
          await assertFails(updateDoc(existing, {injected: true}));
          await assertFails(deleteDoc(existing));

          checks += 5;
        }
      }

      assert.equal(checks, 100);

      for (const [index, target] of targets.entries()) {
        assert.deepEqual(
          (await target.get()).data(),
          originals[index]
        );
      }

      console.log(
        "PASS: 100 direct application access checks denied."
      );
    } finally {
      await environment.cleanup();
    }
  }
);

// 15: Current session enforcement.

test("revoked and disabled sessions cannot replay submissions",
  async () => {
    const user = await makeUser();
    const data = request(await makePair(user));

    const original = success(await submit(user, data));

    await delay(1500);
    await auth.revokeRefreshTokens(user.uid);

    denied(
      await submit(user, data),
      401,
      "UNAUTHENTICATED"
    );

    const fresh = {
      ...user,
      token: await signIn(user)
    };

    assert.deepEqual(
      success(await submit(fresh, data)),
      original
    );

    await auth.updateUser(user.uid, {disabled: true});

    try {
      const response = await submit(fresh, data);

      assert.ok([401, 403].includes(response.status));
      assert.equal("result" in response.body, false);
    } finally {
      await auth.updateUser(user.uid, {disabled: false});
    }
  }
);

// 16: Owner-scoped idempotency keys.

test("different citizens can independently use the same key",
  async () => {
    const first = await makeUser();
    const second = await makeUser();

    const key = randomUUID();

    const a = success(await submit(
      first,
      request(await makePair(first), key)
    ));

    const b = success(await submit(
      second,
      request(await makePair(second), key)
    ));

    assert.notEqual(a.applicationId, b.applicationId);

    for (const user of [first, second]) {
      assert.deepEqual(await counts(user.uid), {
        applications: 1,
        operations: 1,
        fingerprints: 1
      });
    }
  }
);
