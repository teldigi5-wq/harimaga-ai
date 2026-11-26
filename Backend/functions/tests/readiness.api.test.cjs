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
  const uid = "readiness-api-" + randomUUID();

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
    "assessApplicationReadiness"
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
      assert.ok(uid.startsWith("readiness-api-"));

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

      await quota(uid).delete();

      await db.collection("readinessApiRateLimits")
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

const readinessQuota = uid =>
  db.collection("readinessApiRateLimits").doc(uid);

const ref = metadata => ({
  documentId: metadata.documentId,
  version: metadata.version
});

const request = (documents = []) => ({
  serviceId: "passport_service",
  categoryId: "new_passport",
  documents
});

const assess = (user, data = request()) =>
  call("assessApplicationReadiness", user, data);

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

const currentWindow = () =>
  Math.floor(Date.now() / 60000) * 60000;

const safeQuotaWindow = async () => {
  const remaining = 60000 - Date.now() % 60000;

  if (remaining < 20000) {
    await delay(remaining + 250);
  }

  return currentWindow();
};

// 01: Empty readiness assessment.

test("empty evidence returns an incomplete checklist",
  async () => {
    const user = await makeUser();
    const response = await assess(user);
    const result = success(response);

    assert.match(
      response.cacheControl ?? "",
      /no-store/i
    );

    assert.equal(result.status, "incomplete");
    assert.equal(result.consistency.mode, "not_run");

    assert.equal(
      result.documents.filter(
        item => item.status === "missing_required"
      ).length,
      2
    );

    assert.equal(
      result.manualVerificationRequired,
      true
    );

    assert.equal(
      result.verificationStatus,
      "unverified_prototype"
    );
  }
);

// 02: Partial evidence.

test("single current document produces a specific upload action",
  async () => {
    const user = await makeUser();
    const first = await upload(user);

    const result = success(
      await assess(user, request([ref(first)]))
    );

    assert.equal(result.status, "incomplete");

    assert.equal(
      result.documents.find(
        item => item.documentTypeId === NIC
      ).status,
      "available"
    );

    assert.equal(
      result.documents.find(
        item => item.documentTypeId === BIRTH
      ).status,
      "missing_required"
    );

    assert.ok(result.nextActions.some(
      item =>
        item.code === "upload_required_document" &&
        item.documentTypeId === BIRTH
    ));
  }
);

// 03: Complete current evidence.

test("complete stored evidence remains under simulated review",
  {timeout: 90000},
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const result = success(
      await assess(user, request(pair))
    );

    assert.equal(result.status, "requires_review");
    assert.equal(result.consistency.mode, "simulated");

    assert.equal(
      result.manualVerificationRequired,
      true
    );

    assert.ok(result.consistency.findings.every(
      item => item.status === "insufficient_evidence"
    ));

    assert.equal(
      result.documents.filter(
        item => item.status === "available"
      ).length,
      2
    );

    assert.deepEqual(
      Object.keys(result).sort(),
      [
        "schemaVersion",
        "serviceId",
        "categoryId",
        "configurationVersion",
        "verificationStatus",
        "status",
        "documents",
        "consistency",
        "nextActions",
        "manualVerificationRequired",
        "disclaimer"
      ].sort()
    );

    const serialized = JSON.stringify(result);

    for (const forbidden of [
      user.uid,
      "ownerUid",
      "contentBase64",
      "contentSha256",
      "storageGeneration",
      "reservationId",
      "objectKey"
    ]) {
      assert.equal(
        serialized.includes(forbidden),
        false
      );
    }
  }
);

// 04: Anonymous access.

test("anonymous readiness assessment is denied",
  async () => {
    denied(
      await assess(null),
      401,
      "UNAUTHENTICATED"
    );
  }
);

// 05: Staff role restrictions.

test("officers and administrators cannot assess as citizens",
  async () => {
    for (const role of ["officer", "admin"]) {
      const user = await makeUser(role);

      denied(
        await assess(user),
        403,
        "PERMISSION_DENIED"
      );

      assert.equal(
        (await readinessQuota(user.uid).get()).exists,
        false
      );
    }
  }
);

// 06: Client-controlled evidence.

test("client readiness claims and injected fields are rejected",
  async () => {
    const user = await makeUser();

    for (const data of [
      {...request(), status: "prepared_for_review"},
      {...request(), ownerUid: user.uid},
      {...request(), consistency: {mode: "advisory"}},
      request([{
        documentId: randomUUID(),
        version: 1,
        fullName: "Injected Name"
      }]),
      request([{
        documentId: "../invalid",
        version: 1
      }])
    ]) {
      denied(
        await assess(user, data),
        400,
        "INVALID_ARGUMENT"
      );
    }
  }
);

// 07: Unsupported service scope.

test("unsupported service and category scopes fail closed",
  async () => {
    const user = await makeUser();

    for (const data of [
      {...request(), categoryId: "passport_renewal"},
      {...request(), serviceId: "vehicle_licence_service"}
    ]) {
      denied(
        await assess(user, data),
        400,
        "FAILED_PRECONDITION"
      );
    }
  }
);

// 08: Foreign documents.

test("foreign and mixed-owner evidence cannot produce a report",
  async () => {
    const owner = await makeUser();
    const other = await makeUser();

    const owned = await makePair(owner);
    const foreign = await makePair(other);

    for (const records of [
      foreign,
      [owned[0], foreign[1]],
      [foreign[0], owned[1]]
    ]) {
      denied(
        await assess(owner, request(records)),
        404,
        "NOT_FOUND"
      );
    }
  }
);

// 09: Historical-version rejection.

test("superseded versions cannot participate in readiness",
  {timeout: 90000},
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const replacement = success(
      await call("replaceDocument", user, {
        ...input,
        documentId: pair[0].documentId
      })
    );

    assert.equal(replacement.version, 2);

    denied(
      await assess(user, request(pair)),
      400,
      "FAILED_PRECONDITION"
    );

    const result = success(
      await assess(user, request([
        ref(replacement),
        pair[1]
      ]))
    );

    assert.equal(result.status, "requires_review");

    assert.equal(
      result.documents.find(
        item => item.documentTypeId === NIC
      ).reference.version,
      2
    );
  }
);

// 10: Duplicate and incompatible evidence.

test("duplicate IDs types and mismatched categories are denied",
  async () => {
    const user = await makeUser();

    const first = ref(await upload(user));
    const second = ref(await upload(user));

    denied(
      await assess(user, request([first, first])),
      400,
      "INVALID_ARGUMENT"
    );

    denied(
      await assess(user, request([first, second])),
      400,
      "FAILED_PRECONDITION"
    );

    const renewal = ref(success(
      await call("uploadDocument", user, {
        ...input,
        categoryId: "passport_renewal",
        documentTypeId: BIRTH
      })
    ));

    denied(
      await assess(user, request([first, renewal])),
      400,
      "FAILED_PRECONDITION"
    );
  }
);

// 11: Current authentication.

test("revoked and disabled sessions cannot assess readiness",
  async () => {
    const user = await makeUser();

    await delay(1500);
    await auth.revokeRefreshTokens(user.uid);

    denied(
      await assess(user),
      401,
      "UNAUTHENTICATED"
    );

    const fresh = {
      ...user,
      token: await signIn(user)
    };

    assert.equal(
      success(await assess(fresh)).status,
      "incomplete"
    );

    await auth.updateUser(user.uid, {
      disabled: true
    });

    try {
      const result = await assess(fresh);

      assert.ok([401, 403].includes(result.status));
      assert.equal("result" in result.body, false);

      assert.ok([
        "UNAUTHENTICATED",
        "PERMISSION_DENIED"
      ].includes(result.body.error?.status));
    } finally {
      await auth.updateUser(user.uid, {
        disabled: false
      });
    }
  }
);

// 12: Expired stored evidence.

test("expired evidence cannot participate in readiness",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const seriesRef = documents(user.uid)
      .doc(pair[1].documentId);

    const versionRef = seriesRef.collection("versions")
      .doc(String(pair[1].version));

    const series = (await seriesRef.get()).data();
    const version = (await versionRef.get()).data();

    const retention = 30 * 24 * 60 * 60 * 1000;
    const reserved = Date.now() - retention - 60000;

    const batch = db.batch();

    batch.set(seriesRef, {
      ...series,
      createdAtMs: reserved,
      updatedAtMs: reserved + 1000
    });

    batch.set(versionRef, {
      ...version,
      reservedAtMs: reserved,
      readyAtMs: reserved + 1000,
      expiresAtMs: reserved + retention
    });

    await batch.commit();

    denied(
      await assess(user, request(pair)),
      404,
      "NOT_FOUND"
    );
  }
);

// 13: Corrupted authoritative metadata.

test("corrupted document metadata fails closed",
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
        await assess(user, request(pair)),
        500,
        "DATA_LOSS"
      );
    } finally {
      await versionRef.set(original);
    }

    assert.equal(
      success(await assess(user, request(pair))).status,
      "requires_review"
    );
  }
);

// 14: Concurrent independent quota.

test("concurrent readiness requests respect the independent quota",
  {timeout: 90000},
  async () => {
    const user = await makeUser();
    const first = ref(await upload(user));

    const windowStartMs = await safeQuotaWindow();

    await readinessQuota(user.uid).set({
      windowStartMs,
      count: 5
    });

    const responses = await Promise.all([
      assess(user),
      assess(user),
      assess(user)
    ]);

    const accepted = responses.filter(
      item => item.status === 200
    );

    const rejected = responses.filter(
      item => item.status !== 200
    );

    assert.equal(accepted.length, 1);
    assert.equal(rejected.length, 2);

    for (const item of rejected) {
      denied(item, 429, "RESOURCE_EXHAUSTED");
    }

    assert.deepEqual(
      (await readinessQuota(user.uid).get()).data(),
      {
        windowStartMs,
        count: 6
      }
    );

    success(await call("getDocument", user, first));
  }
);

// 15: Corrupted quota.

test("corrupted readiness quota prevents assessment",
  async () => {
    const user = await makeUser();

    await readinessQuota(user.uid).set({
      windowStartMs: currentWindow(),
      count: -1
    });

    denied(
      await assess(user),
      500,
      "DATA_LOSS"
    );
  }
);

// 16: Direct quota access denial.

test("clients cannot read list create update or delete readiness quotas",
  {timeout: 90000},
  async () => {
    const {
      initializeTestEnvironment,
      assertFails
    } = require("@firebase/rules-unit-testing");

    const {
      doc,
      collection,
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

    const original = {
      windowStartMs: currentWindow(),
      count: 1
    };

    await readinessQuota(owner.uid).set(original);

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

      let checks = 0;

      for (const client of clients) {
        const firestore = client.firestore();

        const existing = doc(
          firestore,
          readinessQuota(owner.uid).path
        );

        const missing = doc(
          firestore,
          readinessQuota(other.uid).path
        );

        await assertFails(getDoc(existing));

        await assertFails(getDocs(
          collection(firestore, "readinessApiRateLimits")
        ));

        await assertFails(setDoc(missing, original));

        await assertFails(
          updateDoc(existing, {count: 0})
        );

        await assertFails(deleteDoc(existing));

        checks += 5;
      }

      assert.equal(checks, 25);

      assert.deepEqual(
        (await readinessQuota(owner.uid).get()).data(),
        original
      );

      assert.equal(
        (await readinessQuota(other.uid).get()).exists,
        false
      );

      console.log(
        "PASS: 25 direct readiness quota access checks denied."
      );
    } finally {
      await environment.cleanup();
    }
  }
);
