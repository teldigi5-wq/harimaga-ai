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
  const uid = "consistency-api-" + randomUUID();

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
    "verifyDocumentConsistency"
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
      assert.ok(uid.startsWith("consistency-api-"));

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

      await db.collection("consistencyApiRateLimits")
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



const verificationQuota = uid =>
  db.collection("consistencyApiRateLimits").doc(uid);

const reference = metadata => ({
  documentId: metadata.documentId,
  version: metadata.version
});

const makePair = async user => {
  const first = await upload(user);

  const second = success(
    await call("uploadDocument", user, {
      ...input,
      documentTypeId: "birth_certificate"
    })
  );

  return {
    firstDocument: reference(first),
    secondDocument: reference(second)
  };
};

const fakePair = () => ({
  firstDocument: {
    documentId: randomUUID(),
    version: 1
  },
  secondDocument: {
    documentId: randomUUID(),
    version: 1
  }
});

const verify = (user, data) =>
  call("verifyDocumentConsistency", user, data);

const currentWindow = () =>
  Math.floor(Date.now() / 60000) * 60000;

const safeQuotaWindow = async () => {
  const remaining = 60000 - Date.now() % 60000;

  if (remaining < 15000) {
    await delay(remaining + 250);
  }

  return currentWindow();
};

// 01: End-to-end authorized verification.

test("owner receives explicitly simulated advisory findings",
  {timeout: 90000},
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const response = await verify(user, pair);
    const result = success(response);

    assert.match(response.cacheControl ?? "", /no-store/i);

    assert.equal(result.provider, "mock");
    assert.equal(result.simulated, true);
    assert.equal(result.manualVerificationRequired, true);

    assert.equal(
      result.consistency.overallStatus,
      "insufficient_evidence"
    );

    assert.equal(
      result.consistency.manualVerificationRequired,
      true
    );

    assert.equal(result.extraction.length, 2);

    assert.ok(result.extraction.every(
      item => item.status === "inconclusive"
    ));

    assert.ok(result.consistency.findings.every(
      item => item.status === "insufficient_evidence"
    ));

    assert.deepEqual(
      Object.keys(result).sort(),
      [
        "consistency",
        "disclaimer",
        "extraction",
        "manualVerificationRequired",
        "provider",
        "simulated"
      ].sort()
    );

    const serialized = JSON.stringify(result);

    for (const forbidden of [
      user.uid,
      "contentBase64",
      "objectKey",
      "storageGeneration",
      "contentSha256",
      "reservationId"
    ]) {
      assert.equal(serialized.includes(forbidden), false);
    }
  }
);

// 02: Anonymous access.

test("anonymous verification is denied", async () => {
  denied(
    await verify(null, fakePair()),
    401,
    "UNAUTHENTICATED"
  );
});

// 03: Staff role restrictions.

test("officers and administrators cannot verify as citizens",
  async () => {
    for (const role of ["officer", "admin"]) {
      const user = await makeUser(role);

      denied(
        await verify(user, fakePair()),
        403,
        "PERMISSION_DENIED"
      );

      assert.equal(
        (await verificationQuota(user.uid).get()).exists,
        false
      );
    }
  }
);

// 04: Cross-owner document isolation.

test("foreign document references cannot be verified",
  async () => {
    const owner = await makeUser();
    const other = await makeUser();

    const pair = await makePair(owner);

    denied(
      await verify(other, pair),
      404,
      "NOT_FOUND"
    );
  }
);

// 05: Reject client-controlled evidence.

test("verification rejects client evidence and ownership injection",
  async () => {
    const user = await makeUser();
    const pair = fakePair();

    for (const invalid of [
      {...pair, fullName: "Injected Name"},
      {...pair, ownerUid: user.uid},
      {
        ...pair,
        firstDocument: {
          ...pair.firstDocument,
          dateOfBirth: "2000-01-01"
        }
      },
      {
        ...pair,
        secondDocument: {
          documentId: "../invalid",
          version: 1
        }
      }
    ]) {
      denied(
        await verify(user, invalid),
        400,
        "INVALID_ARGUMENT"
      );
    }
  }
);

// 06: Reject duplicate references and same-type pairs.

test("duplicate and incompatible document pairs are rejected",
  async () => {
    const user = await makeUser();

    const first = reference(await upload(user));
    const second = reference(await upload(user));

    denied(
      await verify(user, {
        firstDocument: first,
        secondDocument: first
      }),
      400,
      "INVALID_ARGUMENT"
    );

    denied(
      await verify(user, {
        firstDocument: first,
        secondDocument: second
      }),
      400,
      "FAILED_PRECONDITION"
    );
  }
);

// 07: Revocation enforcement.

test("revoked sessions cannot verify stored documents",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    await delay(1500);
    await auth.revokeRefreshTokens(user.uid);

    denied(
      await verify(user, pair),
      401,
      "UNAUTHENTICATED"
    );

    const fresh = {
      ...user,
      token: await signIn(user)
    };

    assert.equal(
      success(await verify(fresh, pair)).simulated,
      true
    );
  }
);

// 08: Concurrent quota enforcement.

test("concurrent verification requests cannot exceed quota",
  {timeout: 90000},
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const windowStartMs = await safeQuotaWindow();

    await verificationQuota(user.uid).set({
      windowStartMs,
      count: 3
    });

    const responses = await Promise.all([
      verify(user, pair),
      verify(user, pair),
      verify(user, pair)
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
      (await verificationQuota(user.uid).get()).data(),
      {
        windowStartMs,
        count: 4
      }
    );

    // Verification quota does not block document retrieval.

    success(
      await call(
        "getDocument",
        user,
        pair.firstDocument
      )
    );
  }
);

// 09: Corrupted quota metadata.

test("corrupted consistency quota fails closed",
  async () => {
    const user = await makeUser();

    await verificationQuota(user.uid).set({
      windowStartMs: currentWindow(),
      count: -1
    });

    denied(
      await verify(user, fakePair()),
      500,
      "DATA_LOSS"
    );
  }
);

// 10: Direct quota record access denial.

test("clients cannot read list or mutate consistency quotas",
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

    await verificationQuota(owner.uid).set(original);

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
          verificationQuota(owner.uid).path
        );

        const missing = doc(
          firestore,
          verificationQuota(other.uid).path
        );

        await assertFails(getDoc(existing));

        await assertFails(getDocs(
          collection(
            firestore,
            "consistencyApiRateLimits"
          )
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
        (await verificationQuota(owner.uid).get()).data(),
        original
      );

      assert.equal(
        (await verificationQuota(other.uid).get()).exists,
        false
      );

      console.log(
        "PASS: 25 direct consistency quota access checks denied."
      );
    } finally {
      await environment.cleanup();
    }
  }
);

// 11: Mixed-owner pairs must be rejected.

test("owned and foreign documents cannot form a verification pair",
  async () => {
    const owner = await makeUser();
    const other = await makeUser();

    const ownPair = await makePair(owner);
    const foreignPair = await makePair(other);

    denied(
      await verify(owner, {
        firstDocument: ownPair.firstDocument,
        secondDocument: foreignPair.secondDocument
      }),
      404,
      "NOT_FOUND"
    );

    denied(
      await verify(owner, {
        firstDocument: foreignPair.firstDocument,
        secondDocument: ownPair.secondDocument
      }),
      404,
      "NOT_FOUND"
    );
  }
);

// 12: Disabled citizen accounts.

test("disabled accounts cannot verify previously owned documents",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    await auth.updateUser(user.uid, {
      disabled: true
    });

    try {
      const result = await verify(user, pair);

      assert.ok(
        [401, 403].includes(result.status)
      );

      assert.ok([
        "UNAUTHENTICATED",
        "PERMISSION_DENIED"
      ].includes(result.body.error?.status));

      assert.equal("result" in result.body, false);
    } finally {
      await auth.updateUser(user.uid, {
        disabled: false
      });
    }
  }
);

// 13: Expired evidence cannot participate in verification.

test("expired stored document prevents consistency verification",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const seriesRef = documents(user.uid)
      .doc(pair.secondDocument.documentId);

    const versionRef = seriesRef
      .collection("versions")
      .doc(String(pair.secondDocument.version));

    const series = (await seriesRef.get()).data();
    const version = (await versionRef.get()).data();

    const retentionMs = 30 * 24 * 60 * 60 * 1000;

    const reservedAtMs =
      Date.now() - retentionMs - 60000;

    const readyAtMs = reservedAtMs + 1000;

    const batch = db.batch();

    batch.set(seriesRef, {
      ...series,
      createdAtMs: reservedAtMs,
      updatedAtMs: readyAtMs
    });

    batch.set(versionRef, {
      ...version,
      reservedAtMs,
      readyAtMs,
      expiresAtMs: reservedAtMs + retentionMs
    });

    await batch.commit();

    denied(
      await verify(user, pair),
      404,
      "NOT_FOUND"
    );
  }
);

// 14: Corrupted authoritative metadata.

test("corrupted document metadata cannot produce advisory findings",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const versionRef = documents(user.uid)
      .doc(pair.firstDocument.documentId)
      .collection("versions")
      .doc(String(pair.firstDocument.version));

    const original = (await versionRef.get()).data();

    await versionRef.set({
      ...original,
      unauthorizedField: true
    });

    try {
      denied(
        await verify(user, pair),
        500,
        "DATA_LOSS"
      );
    } finally {
      await versionRef.set(original);
    }

    assert.equal(
      success(await verify(user, pair)).simulated,
      true
    );
  }
);

// 15: Historical-version verification does not change pointers.

test("historical verification preserves current document version",
  async () => {
    const user = await makeUser();
    const pair = await makePair(user);

    const replacement = success(
      await call("replaceDocument", user, {
        ...input,
        documentId: pair.firstDocument.documentId
      })
    );

    assert.equal(replacement.version, 2);

    const historical = success(
      await verify(user, pair)
    );

    const current = success(
      await verify(user, {
        ...pair,
        firstDocument: reference(replacement)
      })
    );

    assert.equal(historical.simulated, true);
    assert.equal(current.simulated, true);

    assert.equal(
      historical.consistency.documents[0].version,
      1
    );

    assert.equal(
      current.consistency.documents[0].version,
      2
    );

    const series = await documents(user.uid)
      .doc(pair.firstDocument.documentId)
      .get();

    assert.equal(
      series.data().currentReadyVersion,
      2
    );

    assert.equal(
      series.data().nextVersion,
      3
    );
  }
);
