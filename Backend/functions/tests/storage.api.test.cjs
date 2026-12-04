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
  const uid = "document-api-" + randomUUID();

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
    "getDocument"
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
      data: endpoint !== "getDocument" &&
        !Object.hasOwn(data, "idempotencyKey") ?
        {...data, idempotencyKey: randomUUID()} :
        data
    }),
    signal: AbortSignal.timeout(60000)
  });

  const cacheControl = response.headers.get("cache-control");

  assert.match(cacheControl ?? "", /(?:^|,\s*)no-store(?:\s*,|$)/i,
    endpoint + " HTTP " + response.status + " must prohibit caching");

  return {
    status: response.status,
    cacheControl,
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
      assert.ok(uid.startsWith("document-api-"));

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

// 01: Complete API lifecycle.

test("HTTP API uploads retrieves and replaces a document",
  {timeout: 90000},
  async () => {
    const user = await makeUser();

    const first = await upload(user);

    assert.equal(first.version, 1);
    assert.equal(first.width, 64);
    assert.equal(first.height, 48);

    const response = await call(
      "getDocument",
      user,
      {
        documentId: first.documentId,
        version: 1
      }
    );

    const result = success(response);

    assert.deepEqual(
      Object.keys(result).sort(),
      ["contentBase64", "metadata"]
    );

    assert.deepEqual(result.metadata, first);

    assert.match(
      response.cacheControl ?? "",
      /no-store/i
    );

    const content = Buffer.from(
      result.contentBase64,
      "base64"
    );

    assert.equal(content.length, first.sizeBytes);

    const image = await sharp(content).metadata();

    assert.equal(image.format, "jpeg");
    assert.equal(image.width, 64);
    assert.equal(image.height, 48);

    const second = success(
      await call("replaceDocument", user, {
        ...input,
        documentId: first.documentId
      })
    );

    validateMetadata(second);

    assert.equal(
      second.documentId,
      first.documentId
    );

    assert.equal(second.version, 2);

    const series = await documents(user.uid)
      .doc(first.documentId).get();

    assert.equal(
      series.data().currentReadyVersion,
      2
    );

    const latest = success(
      await call("getDocument", user, {
        documentId: first.documentId,
        version: 2
      })
    );

    assert.deepEqual(latest.metadata, second);
  }
);

// 02: Anonymous access prevention.

test("all document endpoints reject anonymous callers",
  async () => {
    const documentId = randomUUID();

    for (const [endpoint, payload] of [
      ["uploadDocument", input],
      ["replaceDocument", {...input, documentId}],
      ["getDocument", {documentId, version: 1}]
    ]) {
      denied(
        await call(endpoint, null, payload),
        401,
        "UNAUTHENTICATED"
      );
    }
  }
);

// 03: Staff role restrictions.

test("officers and administrators cannot use citizen APIs",
  async () => {
    for (const role of ["officer", "admin"]) {
      const user = await makeUser(role);
      const documentId = randomUUID();

      for (const [endpoint, payload] of [
        ["uploadDocument", input],
        ["replaceDocument", {...input, documentId}],
        ["getDocument", {documentId, version: 1}]
      ]) {
        denied(
          await call(endpoint, user, payload),
          403,
          "PERMISSION_DENIED"
        );
      }

      assert.equal(
        (await quota(user.uid).get()).exists,
        false
      );

      assert.equal(
        (await documents(user.uid).get()).size,
        0
      );
    }
  }
);

// 04: Cross-citizen ownership.

test("another citizen cannot retrieve or replace owner document",
  async () => {
    const owner = await makeUser();
    const other = await makeUser();

    const metadata = await upload(owner);

    const documentId = metadata.documentId;

    denied(
      await call("getDocument", other, {
        documentId,
        version: 1
      }),
      404,
      "NOT_FOUND"
    );

    denied(
      await call("replaceDocument", other, {
        ...input,
        documentId
      }),
      404,
      "NOT_FOUND"
    );

    assert.equal(
      (await documents(other.uid).get()).size,
      0
    );

    const original = await documents(owner.uid)
      .doc(documentId).get();

    assert.equal(
      original.data().currentReadyVersion,
      1
    );
  }
);

// 05: Client metadata injection.

test("API rejects unexpected ownership and storage fields",
  async () => {
    const user = await makeUser();

    for (const injection of [
      {ownerUid: "different-citizen"},
      {objectKey: "private-documents/injected"},
      {storageGeneration: "999"},
      {role: "admin"},
      {configurationVersion: "client-controlled"}
    ]) {
      denied(
        await call("uploadDocument", user, {
          ...input,
          ...injection
        }),
        400,
        "INVALID_ARGUMENT"
      );
    }

    denied(
      await call("getDocument", user, {
        documentId: randomUUID(),
        version: 1,
        ownerUid: "different-citizen"
      }),
      400,
      "INVALID_ARGUMENT"
    );

    assert.equal(
      (await documents(user.uid).get()).size,
      0
    );
  }
);

// 06: Registry validation.

test("API rejects invalid service context and unsupported types",
  async () => {
    const user = await makeUser();

    for (const [changes, status, code] of [
      [
        {serviceId: "unknown_service"},
        404,
        "NOT_FOUND"
      ],
      [
        {serviceId: "vehicle_licence_service"},
        400,
        "FAILED_PRECONDITION"
      ],
      [
        {categoryId: "unknown_category"},
        404,
        "NOT_FOUND"
      ],
      [
        {documentTypeId: "applicant_identity_card"},
        400,
        "INVALID_ARGUMENT"
      ],
      [
        {documentTypeId: "studio_photo_acknowledgement"},
        400,
        "FAILED_PRECONDITION"
      ]
    ]) {
      denied(
        await call("uploadDocument", user, {
          ...input,
          ...changes
        }),
        status,
        code
      );
    }

    assert.equal(
      (await documents(user.uid).get()).size,
      0
    );
  }
);

// 07: Invalid binary payload protection.

test("malformed images cannot create document metadata",
  async () => {
    const user = await makeUser();

    for (const changes of [
      {contentBase64: "!!!!"},
      {contentBase64: "aGVsbG8="},
      {mimeType: "application/pdf"},
      {contentBase64: ""}
    ]) {
      denied(
        await call("uploadDocument", user, {
          ...input,
          ...changes
        }),
        400,
        "INVALID_ARGUMENT"
      );
    }

    assert.equal(
      (await documents(user.uid).get()).size,
      0
    );
  }
);

// 08: Revoked identity protection.

test("revoked session cannot retrieve or upload documents",
  async () => {
    const user = await makeUser();

    const metadata = await upload(user);

    const decoded = await auth.verifyIdToken(
      user.token
    );

    await delay(1500);

    await auth.revokeRefreshTokens(user.uid);

    const account = await auth.getUser(user.uid);

    assert.ok(
      Math.floor(
        Date.parse(account.tokensValidAfterTime) / 1000
      ) > decoded.auth_time
    );

    denied(
      await call("getDocument", user, {
        documentId: metadata.documentId,
        version: 1
      }),
      401,
      "UNAUTHENTICATED"
    );

    denied(
      await call("uploadDocument", user, input),
      401,
      "UNAUTHENTICATED"
    );

    const fresh = {
      ...user,
      token: await signIn(user)
    };

    const result = success(
      await call("getDocument", fresh, {
        documentId: metadata.documentId,
        version: 1
      })
    );

    assert.deepEqual(result.metadata, metadata);
  }
);

// 09: Separate transactional request quotas.

const seedQuota = async (uid, writes, reads) => {
  const remaining = 60000 - Date.now() % 60000;

  // Avoid crossing a fixed-window boundary during assertions.
  if (remaining < 15000) {
    await delay(remaining + 250);
  }

  const windowStartMs =
    Math.floor(Date.now() / 60000) * 60000;

  await quota(uid).set({
    windowStartMs,
    writes,
    reads
  });

  return windowStartMs;
};

test("upload and retrieval quotas are enforced separately",
  {timeout: 90000},
  async () => {
    const user = await makeUser();

    const metadata = await upload(user);

    await seedQuota(user.uid, 8, 0);

    denied(
      await call("uploadDocument", user, input),
      429,
      "RESOURCE_EXHAUSTED"
    );

    denied(
      await call("replaceDocument", user, {
        ...input,
        documentId: metadata.documentId
      }),
      429,
      "RESOURCE_EXHAUSTED"
    );

    success(
      await call("getDocument", user, {
        documentId: metadata.documentId,
        version: 1
      })
    );

    let current = (await quota(user.uid).get()).data();

    assert.equal(current.writes, 8);
    assert.equal(current.reads, 1);

    await seedQuota(user.uid, 0, 20);

    denied(
      await call("getDocument", user, {
        documentId: metadata.documentId,
        version: 1
      }),
      429,
      "RESOURCE_EXHAUSTED"
    );

    const next = await upload(user);

    assert.notEqual(
      next.documentId,
      metadata.documentId
    );

    current = (await quota(user.uid).get()).data();

    assert.equal(current.writes, 1);
    assert.equal(current.reads, 20);
  }
);

// 10: Fail-closed quota metadata validation.

test("corrupted quota metadata blocks document API operations",
  async () => {
    const user = await makeUser();

    await quota(user.uid).set({
      windowStartMs:
        Math.floor(Date.now() / 60000) * 60000,
      writes: -1,
      reads: 0
    });

    denied(
      await call("uploadDocument", user, input),
      500,
      "DATA_LOSS"
    );

    denied(
      await call("getDocument", user, {
        documentId: randomUUID(),
        version: 1
      }),
      500,
      "DATA_LOSS"
    );

    assert.equal(
      (await documents(user.uid).get()).size,
      0
    );

    assert.equal(
      (await quota(user.uid).get()).data().writes,
      -1
    );
  }
);

const operations = uid =>
  db.collection("users")
    .doc(uid)
    .collection("documentOperations");

// 11: Upload retries return the original document.

test("identical upload retries allocate exactly one document",
  async () => {
    const user = await makeUser();

    const request = {
      ...input,
      idempotencyKey: randomUUID()
    };

    const first = success(
      await call("uploadDocument", user, request)
    );

    const second = success(
      await call("uploadDocument", user, request)
    );

    assert.deepEqual(first, second);

    assert.equal(
      (await documents(user.uid).get()).size,
      1
    );

    assert.equal(
      (await operations(user.uid).get()).size,
      1
    );

    const series = await documents(user.uid)
      .doc(first.documentId).get();

    assert.equal(series.data().nextVersion, 2);

    assert.equal(
      (await series.ref.collection("versions").get()).size,
      1
    );
  }
);

// 12: Replacement retries do not increment versions.

test("identical replacement retries allocate one new version",
  async () => {
    const user = await makeUser();
    const first = await upload(user);

    const request = {
      ...input,
      documentId: first.documentId,
      idempotencyKey: randomUUID()
    };

    const second = success(
      await call("replaceDocument", user, request)
    );

    const replay = success(
      await call("replaceDocument", user, request)
    );

    assert.equal(second.version, 2);
    assert.deepEqual(replay, second);

    const series = await documents(user.uid)
      .doc(first.documentId).get();

    assert.equal(series.data().nextVersion, 3);
    assert.equal(series.data().currentReadyVersion, 2);
  }
);

// 13: Keys cannot be reused with modified requests.

test("operation key reuse with changed content or mode is rejected",
  async () => {
    const user = await makeUser();

    const request = {
      ...input,
      idempotencyKey: randomUUID()
    };

    const first = success(
      await call("uploadDocument", user, request)
    );

    const changedImage = await sharp({
      create: {
        width: 64,
        height: 48,
        channels: 3,
        background: "#db8831"
      }
    }).png().toBuffer();

    denied(
      await call("uploadDocument", user, {
        ...request,
        contentBase64: changedImage.toString("base64")
      }),
      409,
      "ALREADY_EXISTS"
    );

    denied(
      await call("replaceDocument", user, {
        ...request,
        documentId: first.documentId
      }),
      409,
      "ALREADY_EXISTS"
    );

    assert.equal(
      (await documents(user.uid).get()).size,
      1
    );

    const series = await documents(user.uid)
      .doc(first.documentId).get();

    assert.equal(series.data().nextVersion, 2);
  }
);

// 14: Concurrent requests cannot allocate duplicate versions.

test("concurrent identical requests publish at most one version",
  {timeout: 90000},
  async () => {
    const user = await makeUser();

    const request = {
      ...input,
      idempotencyKey: randomUUID()
    };

    const responses = await Promise.all([
      call("uploadDocument", user, request),
      call("uploadDocument", user, request),
      call("uploadDocument", user, request)
    ]);

    for (const response of responses) {
      if (response.status !== 200) {
        denied(response, 409, "ABORTED");
      }
    }

    const successful = responses
      .filter(response => response.status === 200)
      .map(success);

    assert.ok(successful.length >= 1);

    const replay = success(
      await call("uploadDocument", user, request)
    );

    for (const metadata of successful) {
      assert.deepEqual(metadata, replay);
    }

    assert.equal(
      (await documents(user.uid).get()).size,
      1
    );

    assert.equal(
      (await operations(user.uid).get()).size,
      1
    );

    const series = await documents(user.uid)
      .doc(replay.documentId).get();

    assert.equal(series.data().nextVersion, 2);
  }
);

// 15: Operation keys remain isolated by owner.

test("different citizens may safely use the same operation key",
  async () => {
    const firstUser = await makeUser();
    const secondUser = await makeUser();

    const request = {
      ...input,
      idempotencyKey: randomUUID()
    };

    const first = success(
      await call("uploadDocument", firstUser, request)
    );

    const second = success(
      await call("uploadDocument", secondUser, request)
    );

    assert.notEqual(
      first.documentId,
      second.documentId
    );

    assert.equal(
      (await operations(firstUser.uid).get()).size,
      1
    );

    assert.equal(
      (await operations(secondUser.uid).get()).size,
      1
    );
  }
);

// 16: Missing and invalid operation keys are rejected.

test("write requests require a valid UUID operation key",
  async () => {
    const user = await makeUser();

    for (const key of [
      undefined,
      null,
      "",
      "../invalid",
      "not-a-uuid"
    ]) {
      denied(
        await call("uploadDocument", user, {
          ...input,
          idempotencyKey: key
        }),
        400,
        "INVALID_ARGUMENT"
      );
    }

    assert.equal(
      (await operations(user.uid).get()).size,
      0
    );

    assert.equal(
      (await documents(user.uid).get()).size,
      0
    );
  }
);

// 17: Corrupted receipt cannot trigger another allocation.

test("corrupted operation receipt fails closed",
  async () => {
    const user = await makeUser();

    const request = {
      ...input,
      idempotencyKey: randomUUID()
    };

    const first = success(
      await call("uploadDocument", user, request)
    );

    const reference = operations(user.uid)
      .doc(request.idempotencyKey);

    const original = (await reference.get()).data();

    try {
      await reference.update({
        reservationId: randomUUID()
      });

      denied(
        await call("uploadDocument", user, request),
        500,
        "DATA_LOSS"
      );

      const series = await documents(user.uid)
        .doc(first.documentId).get();

      assert.equal(series.data().nextVersion, 2);

      assert.equal(
        (await documents(user.uid).get()).size,
        1
      );
    } finally {
      await reference.set(original);
    }
  }
);

// 18: Incomplete operation reservations fail closed.

test("incomplete operation cannot allocate a duplicate version",
  async () => {
    const user = await makeUser();

    const request = {
      ...input,
      idempotencyKey: randomUUID()
    };

    const first = success(
      await call("uploadDocument", user, request)
    );

    const seriesRef = documents(user.uid)
      .doc(first.documentId);

    const versionRef = seriesRef
      .collection("versions").doc("1");

    const series = (await seriesRef.get()).data();
    const ready = (await versionRef.get()).data();

    const {
      readyAtMs,
      storageGeneration,
      ...base
    } = ready;

    // Synthetic fixture representing interrupted persistence.

    const pending = {
      ...base,
      status: "pending",
      leaseExpiresAtMs: ready.reservedAtMs + 300000
    };

    const batch = db.batch();

    batch.set(seriesRef, {
      ...series,
      currentReadyVersion: null
    });

    batch.set(versionRef, pending);

    await batch.commit();

    denied(
      await call("uploadDocument", user, request),
      409,
      "ABORTED"
    );

    assert.equal(
      (await seriesRef.get()).data().nextVersion,
      2
    );

    assert.equal(
      (await documents(user.uid).get()).size,
      1
    );

    assert.equal(
      (await operations(user.uid).get()).size,
      1
    );

    assert.deepEqual(
      (await versionRef.get()).data(),
      pending
    );
  }
);

// 19: Expired operations cannot return cached success.

test("expired operation cannot be replayed or reallocated",
  async () => {
    const user = await makeUser();

    const request = {
      ...input,
      idempotencyKey: randomUUID()
    };

    const first = success(
      await call("uploadDocument", user, request)
    );

    const seriesRef = documents(user.uid)
      .doc(first.documentId);

    const versionRef = seriesRef
      .collection("versions").doc("1");

    const series = (await seriesRef.get()).data();
    const ready = (await versionRef.get()).data();

    const retentionMs = 30 * 24 * 60 * 60 * 1000;
    const reservedAtMs =
      Date.now() - retentionMs - 600000;

    const expired = {
      ...ready,
      reservedAtMs,
      readyAtMs: reservedAtMs + 1000,
      expiresAtMs: reservedAtMs + retentionMs
    };

    const batch = db.batch();

    batch.set(versionRef, expired);

    batch.set(seriesRef, {
      ...series,
      createdAtMs: reservedAtMs,
      updatedAtMs: expired.readyAtMs
    });

    await batch.commit();

    denied(
      await call("uploadDocument", user, request),
      400,
      "FAILED_PRECONDITION"
    );

    assert.equal(
      (await seriesRef.get()).data().nextVersion,
      2
    );

    assert.equal(
      (await documents(user.uid).get()).size,
      1
    );

    assert.equal(
      (await operations(user.uid).get()).size,
      1
    );
  }
);

// 20: Replacement target and historical replay protection.

test("historical replay preserves latest pointer and target binding",
  async () => {
    const user = await makeUser();

    const originalRequest = {
      ...input,
      idempotencyKey: randomUUID()
    };

    const first = success(
      await call(
        "uploadDocument",
        user,
        originalRequest
      )
    );

    const other = await upload(user);

    const replacementRequest = {
      ...input,
      documentId: first.documentId,
      idempotencyKey: randomUUID()
    };

    const second = success(
      await call(
        "replaceDocument",
        user,
        replacementRequest
      )
    );

    const third = success(
      await call("replaceDocument", user, {
        ...replacementRequest,
        idempotencyKey: randomUUID()
      })
    );

    assert.equal(second.version, 2);
    assert.equal(third.version, 3);

    const replay = success(
      await call(
        "replaceDocument",
        user,
        replacementRequest
      )
    );

    assert.deepEqual(replay, second);

    denied(
      await call("replaceDocument", user, {
        ...replacementRequest,
        documentId: other.documentId
      }),
      409,
      "ALREADY_EXISTS"
    );

    const originalReplay = success(
      await call(
        "uploadDocument",
        user,
        originalRequest
      )
    );

    assert.deepEqual(originalReplay, first);

    const firstSeries = await documents(user.uid)
      .doc(first.documentId).get();

    const otherSeries = await documents(user.uid)
      .doc(other.documentId).get();

    assert.equal(
      firstSeries.data().currentReadyVersion,
      3
    );

    assert.equal(
      firstSeries.data().nextVersion,
      4
    );

    assert.equal(
      otherSeries.data().currentReadyVersion,
      1
    );

    assert.equal(
      otherSeries.data().nextVersion,
      2
    );
  }
);

// 21: Direct operation receipt and quota access denial.

test("Firestore denies direct operation and quota record access",
  {timeout: 90000},
  async () => {
    const {
      initializeTestEnvironment,
      assertFails
    } = require("@firebase/rules-unit-testing");

    const {
      doc,
      getDoc,
      setDoc,
      updateDoc,
      deleteDoc
    } = require("firebase/firestore");

    const owner = await makeUser();
    const other = await makeUser();
    const officer = await makeUser("officer");
    const admin = await makeUser("admin");

    const request = {
      ...input,
      idempotencyKey: randomUUID()
    };

    await call("uploadDocument", owner, request)
      .then(success);

    const receiptRef = operations(owner.uid)
      .doc(request.idempotencyKey);

    const quotaRef = quota(owner.uid);

    const originalReceipt =
      (await receiptRef.get()).data();

    const originalQuota =
      (await quotaRef.get()).data();

    assert.ok(originalReceipt);
    assert.ok(originalQuota);

    const environment =
      await initializeTestEnvironment({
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

        environment.authenticatedContext(
          officer.uid,
          {
            role: "officer",
            authorizationVersion: 1
          }
        ),

        environment.authenticatedContext(
          admin.uid,
          {
            role: "admin",
            authorizationVersion: 1
          }
        )
      ];

      const targets = [
        {
          existing: receiptRef,
          missing: operations(owner.uid)
            .doc(randomUUID())
        },
        {
          existing: quotaRef,
          missing: quota(other.uid)
        }
      ];

      let checks = 0;

      for (const target of targets) {
        for (const client of clients) {
          const firestore = client.firestore();

          const existing = doc(
            firestore,
            target.existing.path
          );

          const missing = doc(
            firestore,
            target.missing.path
          );

          await assertFails(getDoc(existing));

          await assertFails(
            setDoc(missing, {injected: true})
          );

          await assertFails(
            updateDoc(existing, {injected: true})
          );

          await assertFails(deleteDoc(existing));

          checks += 4;
        }

        assert.equal(
          (await target.missing.get()).exists,
          false
        );
      }

      assert.equal(checks, 40);

      assert.deepEqual(
        (await receiptRef.get()).data(),
        originalReceipt
      );

      assert.deepEqual(
        (await quotaRef.get()).data(),
        originalQuota
      );

      console.log(
        "PASS: 40 direct operation and quota access checks denied."
      );
    } finally {
      await environment.cleanup();
    }
  }
);

// 22: Transactional quota saturation under concurrency.

test("concurrent distinct requests cannot exceed write quota",
  {timeout: 90000},
  async () => {
    const user = await makeUser();

    await seedQuota(user.uid, 7, 0);

    const requests = Array.from(
      {length: 3},
      () => ({
        ...input,
        idempotencyKey: randomUUID()
      })
    );

    const responses = await Promise.all(
      requests.map(request =>
        call("uploadDocument", user, request)
      )
    );

    const successful = responses.filter(
      response => response.status === 200
    );

    const blocked = responses.filter(
      response => response.status !== 200
    );

    assert.equal(successful.length, 1);
    assert.equal(blocked.length, 2);

    validateMetadata(success(successful[0]));

    for (const response of blocked) {
      denied(
        response,
        429,
        "RESOURCE_EXHAUSTED"
      );
    }

    const current = (await quota(user.uid).get()).data();

    assert.equal(current.writes, 8);
    assert.equal(current.reads, 0);

    assert.equal(
      (await documents(user.uid).get()).size,
      1
    );

    assert.equal(
      (await operations(user.uid).get()).size,
      1
    );
  }
);
