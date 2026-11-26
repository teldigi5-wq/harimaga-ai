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
  const uid = "review-api-" + randomUUID();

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
    "submitApplication",
    "claimApplicationReview",
    "getApplicationReviewEvidence",
    "completeApplicationReview"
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
      assert.ok(uid.startsWith("review-api-"));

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
        const review = db.collection("applicationReviews")
          .doc(application.id);

        const events = await review.collection("events").get();

        for (const event of events.docs) {
          await event.ref.delete();
        }

        await review.delete();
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

      await db.collection("reviewApiRateLimits")
        .doc(uid).delete();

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









const reviews = db.collection("applicationReviews");

const reviewRef = id => reviews.doc(id);

const applicationRef = id =>
  db.collection("applications").doc(id);

const reviewQuota = uid =>
  db.collection("reviewApiRateLimits").doc(uid);

const ref = metadata => ({
  documentId: metadata.documentId,
  version: metadata.version
});

const setup = async () => {
  const citizen = await makeUser();

  const nic = await upload(citizen);

  const birth = success(
    await call("uploadDocument", citizen, {
      ...input,
      documentTypeId: "birth_certificate"
    })
  );

  const application = success(
    await call("submitApplication", citizen, {
      serviceId: "passport_service",
      categoryId: "new_passport",
      documents: [ref(nic), ref(birth)],
      idempotencyKey: randomUUID(),
      acknowledgePrototype: true
    })
  );

  const officer = await makeUser("officer");

  return {citizen, nic, birth, application, officer};
};

const claim = (user, id) =>
  call("claimApplicationReview", user, {
    applicationId: id
  });

const evidence = (user, state, documentId) =>
  call("getApplicationReviewEvidence", user, {
    applicationId: state.applicationId,
    lockId: state.lockId,
    documentId
  });

const finish = (
  user,
  state,
  outcome = "review_completed"
) => call("completeApplicationReview", user, {
  applicationId: state.applicationId,
  lockId: state.lockId,
  outcome
});

const events = async id =>
  (await reviewRef(id).collection("events").get()).docs
    .map(item => item.data())
    .sort((a, b) => a.revision - b.revision);

// 01: Complete officer workflow.

test("authorized officer can inspect evidence and complete review",
  {timeout: 90000},
  async () => {
    const f = await setup();

    const id = f.application.applicationId;

    const original = (
      await applicationRef(id).get()
    ).data();

    const claimResponse = await claim(f.officer, id);

    const state = success(claimResponse);

    assert.match(
      claimResponse.cacheControl ?? "",
      /no-store/i
    );

    assert.equal(state.status, "under_review");
    assert.equal(state.revision, 1);

    assert.ok(state.lockExpiresAtMs > Date.now());

    assert.equal("assignedOfficerUid" in state, false);

    for (const document of [f.nic, f.birth]) {
      const response = await evidence(
        f.officer,
        state,
        document.documentId
      );

      const result = success(response);

      assert.match(
        response.cacheControl ?? "",
        /no-store/i
      );

      assert.equal(result.applicationId, id);

      assert.equal(
        result.metadata.documentId,
        document.documentId
      );

      validateMetadata(result.metadata);

      const bytes = Buffer.from(
        result.contentBase64,
        "base64"
      );

      assert.equal(bytes.length, result.metadata.sizeBytes);

      assert.deepEqual(
        [...bytes.subarray(0, 3)],
        [255, 216, 255]
      );
    }

    const result = success(
      await finish(f.officer, state)
    );

    assert.equal(result.status, "review_completed");
    assert.equal(result.revision, 2);
    assert.equal(result.lockId, null);
    assert.equal(result.lockExpiresAtMs, null);

    assert.equal(
      result.manualVerificationRequired,
      true
    );

    assert.deepEqual(
      (await applicationRef(id).get()).data(),
      original
    );

    assert.deepEqual(
      (await events(id)).map(item => item.status),
      ["under_review", "review_completed"]
    );
  }
);

// 02: Idempotent active claim.

test("claim retries preserve lease and do not duplicate audit events",
  async () => {
    const f = await setup();

    const id = f.application.applicationId;

    const first = success(await claim(f.officer, id));
    const second = success(await claim(f.officer, id));

    assert.deepEqual(first, second);

    assert.equal((await events(id)).length, 1);
  }
);

// 03: Transactional exclusivity.

test("concurrent officers cannot acquire the same active review",
  {timeout: 90000},
  async () => {
    const f = await setup();
    const other = await makeUser("officer");

    const id = f.application.applicationId;

    const responses = await Promise.all([
      claim(f.officer, id),
      claim(other, id)
    ]);

    assert.equal(
      responses.filter(item => item.status === 200).length,
      1
    );

    const rejected = responses.find(
      item => item.status !== 200
    );

    denied(rejected, 409, "ABORTED");

    assert.equal((await events(id)).length, 1);
  }
);

// 04: Role restrictions.

test("citizens administrators and anonymous callers cannot review",
  async () => {
    const f = await setup();
    const admin = await makeUser("admin");

    const id = f.application.applicationId;

    denied(await claim(null, id), 401, "UNAUTHENTICATED");

    for (const user of [f.citizen, admin]) {
      denied(await claim(user, id), 403, "PERMISSION_DENIED");

      assert.equal(
        (await reviewQuota(user.uid).get()).exists,
        false
      );
    }
  }
);

// 05: Department isolation.

test("officers belonging to another department cannot claim",
  async () => {
    const f = await setup();

    await db.collection("officers")
      .doc(f.officer.uid)
      .update({
        departmentId: "department_registrar_general"
      });

    denied(
      await claim(
        f.officer,
        f.application.applicationId
      ),
      403,
      "PERMISSION_DENIED"
    );
  }
);

// 06: Lock and evidence isolation.

test("unassigned officers stale lock IDs and unrelated evidence are denied",
  async () => {
    const f = await setup();
    const other = await makeUser("officer");

    const state = success(
      await claim(
        f.officer,
        f.application.applicationId
      )
    );

    denied(
      await evidence(
        other,
        state,
        f.nic.documentId
      ),
      403,
      "PERMISSION_DENIED"
    );

    denied(
      await evidence(
        f.officer,
        {...state, lockId: randomUUID()},
        f.nic.documentId
      ),
      403,
      "PERMISSION_DENIED"
    );

    denied(
      await evidence(f.officer, state, randomUUID()),
      404,
      "NOT_FOUND"
    );

    denied(
      await finish(other, state),
      403,
      "PERMISSION_DENIED"
    );

    assert.equal(
      (await events(state.applicationId)).length,
      1
    );
  }
);

// 07: Controlled terminal outcomes.

test("correction outcome closes review and prohibits further access",
  async () => {
    const f = await setup();

    const state = success(
      await claim(f.officer, f.application.applicationId)
    );

    const result = success(
      await finish(
        f.officer,
        state,
        "correction_requested"
      )
    );

    assert.equal(result.status, "correction_requested");
    assert.equal(result.lockId, null);

    denied(
      await finish(f.officer, state),
      403,
      "PERMISSION_DENIED"
    );

    denied(
      await evidence(f.officer, state, f.nic.documentId),
      403,
      "PERMISSION_DENIED"
    );

    denied(
      await claim(f.officer, state.applicationId),
      400,
      "FAILED_PRECONDITION"
    );

    assert.equal(
      (await events(state.applicationId)).length,
      2
    );
  }
);

// 08: Authorization version changes.

test("authorization changes invalidate an existing review lease",
  async () => {
    const f = await setup();

    const state = success(
      await claim(f.officer, f.application.applicationId)
    );

    await auth.setCustomUserClaims(f.officer.uid, {
      role: "officer",
      authorizationVersion: 2
    });

    await db.collection("officers")
      .doc(f.officer.uid)
      .update({
        authorizationVersion: 2
      });

    const fresh = {
      ...f.officer,
      token: await signIn(f.officer)
    };

    denied(
      await finish(f.officer, state),
      403,
      "PERMISSION_DENIED"
    );

    denied(
      await finish(fresh, state),
      403,
      "PERMISSION_DENIED"
    );
  }
);

// 09: Original submitted versions remain bound.

test("replacement upload cannot silently change officer evidence",
  async () => {
    const f = await setup();

    const replacement = success(
      await call("replaceDocument", f.citizen, {
        ...input,
        documentId: f.nic.documentId
      })
    );

    assert.equal(replacement.version, 2);

    const state = success(
      await claim(f.officer, f.application.applicationId)
    );

    const result = success(
      await evidence(f.officer, state, f.nic.documentId)
    );

    assert.equal(result.metadata.version, 1);

    assert.equal(
      success(await finish(f.officer, state)).status,
      "review_completed"
    );
  }
);

// 10: Evidence removal blocks completion.

test("missing bound evidence blocks disclosure and review completion",
  async () => {
    const f = await setup();

    const state = success(
      await claim(f.officer, f.application.applicationId)
    );

    const target = documents(f.citizen.uid)
      .doc(f.birth.documentId)
      .collection("versions")
      .doc(String(f.birth.version));

    const original = (await target.get()).data();

    await target.delete();

    try {
      denied(
        await evidence(f.officer, state, f.nic.documentId),
        404,
        "NOT_FOUND"
      );

      denied(
        await finish(f.officer, state),
        404,
        "NOT_FOUND"
      );

      assert.equal(
        (await reviewRef(state.applicationId).get())
          .data().status,
        "under_review"
      );

      assert.equal(
        (await events(state.applicationId)).length,
        1
      );
    } finally {
      await target.set(original);
    }
  }
);

// 11: Corruption and quota enforcement.

test("corrupted review state and quota records fail closed",
  async () => {
    const f = await setup();

    const state = success(
      await claim(f.officer, f.application.applicationId)
    );

    const target = reviewRef(state.applicationId);
    const original = (await target.get()).data();

    await target.update({manualVerificationRequired: false});

    try {
      denied(
        await finish(f.officer, state),
        500,
        "DATA_LOSS"
      );
    } finally {
      await target.set(original);
    }

    const remaining = 60000 - Date.now() % 60000;

    if (remaining < 20000) {
      await delay(remaining + 250);
    }

    const windowStartMs =
      Math.floor(Date.now() / 60000) * 60000;

    await reviewQuota(f.officer.uid).set({
      windowStartMs,
      count: -1
    });

    denied(
      await finish(f.officer, state),
      500,
      "DATA_LOSS"
    );

    await reviewQuota(f.officer.uid).set({
      windowStartMs,
      count: 20
    });

    // Avoid crossing the fixed-window boundary.

    assert.equal(
      Math.floor(Date.now() / 60000) * 60000,
      windowStartMs
    );

    denied(
      await finish(f.officer, state),
      429,
      "RESOURCE_EXHAUSTED"
    );

    assert.equal((await events(state.applicationId)).length, 1);
  }
);

// 12: Direct database access denial.

test("clients cannot access review records audit events or quotas",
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

    const f = await setup();
    const other = await makeUser("officer");
    const admin = await makeUser("admin");

    const state = success(
      await claim(f.officer, f.application.applicationId)
    );

    const targets = [
      reviewRef(state.applicationId),
      reviewRef(state.applicationId)
        .collection("events").doc("1"),
      reviewQuota(f.officer.uid)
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
        environment.authenticatedContext(f.citizen.uid),
        environment.authenticatedContext(f.officer.uid, {
          role: "officer",
          authorizationVersion: 1
        }),
        environment.authenticatedContext(other.uid, {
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

      assert.equal(checks, 75);

      for (const [index, target] of targets.entries()) {
        assert.deepEqual(
          (await target.get()).data(),
          originals[index]
        );
      }

      console.log(
        "PASS: 75 direct review access checks denied."
      );
    } finally {
      await environment.cleanup();
    }
  }
);

// 13: Expired evidence.

test("expired evidence blocks officer retrieval and completion",
  async () => {
    const f = await setup();

    const state = success(
      await claim(f.officer, f.application.applicationId)
    );

    const seriesRef = documents(f.citizen.uid)
      .doc(f.birth.documentId);

    const versionRef = seriesRef.collection("versions")
      .doc(String(f.birth.version));

    const series = (await seriesRef.get()).data();
    const version = (await versionRef.get()).data();

    const retention = 30 * 24 * 60 * 60 * 1000;
    const reservedAtMs = Date.now() - retention - 60000;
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
      expiresAtMs: reservedAtMs + retention
    });

    await batch.commit();

    try {
      denied(
        await evidence(f.officer, state, f.birth.documentId),
        404,
        "NOT_FOUND"
      );

      denied(
        await finish(f.officer, state),
        404,
        "NOT_FOUND"
      );

      assert.equal(
        (await reviewRef(state.applicationId).get())
          .data().status,
        "under_review"
      );

      assert.equal(
        (await events(state.applicationId)).length,
        1
      );
    } finally {
      const restore = db.batch();

      restore.set(seriesRef, series);
      restore.set(versionRef, version);

      await restore.commit();
    }
  }
);

// 14: Actual private binary corruption.

test("corrupted SQLite document bytes prevent review completion",
  {timeout: 90000},
  async () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const os = require("node:os");

    const {
      DatabaseSync
    } = require("node:sqlite");

    assert.equal(PROJECT, "demo-harimaga-ai");

    const directory = fs.realpathSync(
      process.env.HARIMAGA_PRIVATE_STORAGE_DIR
    );

    assert.equal(
      path.relative(
        fs.realpathSync(os.tmpdir()),
        path.dirname(directory)
      ),
      ""
    );

    assert.match(
      path.basename(directory),
      /^harimaga-private-[0-9a-f]{32}$/
    );

    const f = await setup();

    const state = success(
      await claim(f.officer, f.application.applicationId)
    );

    const stored = (
      await documents(f.citizen.uid)
        .doc(f.nic.documentId)
        .collection("versions")
        .doc(String(f.nic.version))
        .get()
    ).data();

    const filename = path.join(
      directory,
      "documents.sqlite"
    );

    assert.equal(
      fs.lstatSync(filename).isSymbolicLink(),
      false
    );

    let original;

    const connection = new DatabaseSync(filename, {
      timeout: 5000
    });

    try {
      const row = connection.prepare(
        "SELECT content FROM private_document_objects " +
        "WHERE object_key = ? AND generation = ?"
      ).get(
        stored.objectKey,
        stored.storageGeneration
      );

      assert.ok(row?.content instanceof Uint8Array);

      original = Buffer.from(row.content);

      assert.equal(original.length, stored.sizeBytes);

      const corrupted = Buffer.from(original);

      corrupted[corrupted.length - 1] ^= 1;

      const result = connection.prepare(
        "UPDATE private_document_objects SET content = ? " +
        "WHERE object_key = ? AND generation = ?"
      ).run(
        corrupted,
        stored.objectKey,
        stored.storageGeneration
      );

      assert.equal(Number(result.changes), 1);
    } finally {
      connection.close();
    }

    try {
      denied(
        await evidence(f.officer, state, f.nic.documentId),
        500,
        "DATA_LOSS"
      );

      denied(
        await finish(f.officer, state),
        500,
        "DATA_LOSS"
      );

      assert.equal(
        (await events(state.applicationId)).length,
        1
      );

      assert.equal(
        (await reviewRef(state.applicationId).get())
          .data().status,
        "under_review"
      );
    } finally {
      const restore = new DatabaseSync(filename, {
        timeout: 5000
      });

      try {
        const result = restore.prepare(
          "UPDATE private_document_objects SET content = ? " +
          "WHERE object_key = ? AND generation = ?"
        ).run(
          original,
          stored.objectKey,
          stored.storageGeneration
        );

        assert.equal(Number(result.changes), 1);
      } finally {
        restore.close();
      }
    }

    assert.equal(
      success(await finish(f.officer, state)).status,
      "review_completed"
    );
  }
);

// 15: Revoked and disabled officer sessions.

test("revoked and disabled officers cannot use an active lease",
  async () => {
    const f = await setup();

    const state = success(
      await claim(f.officer, f.application.applicationId)
    );

    await delay(1500);

    await auth.revokeRefreshTokens(f.officer.uid);

    denied(
      await evidence(f.officer, state, f.nic.documentId),
      401,
      "UNAUTHENTICATED"
    );

    denied(
      await finish(f.officer, state),
      401,
      "UNAUTHENTICATED"
    );

    const fresh = {
      ...f.officer,
      token: await signIn(f.officer)
    };

    assert.equal(
      success(
        await evidence(fresh, state, f.nic.documentId)
      ).metadata.documentId,
      f.nic.documentId
    );

    await auth.updateUser(f.officer.uid, {
      disabled: true
    });

    try {
      const response = await finish(fresh, state);

      assert.ok([401, 403].includes(response.status));

      assert.ok([
        "UNAUTHENTICATED",
        "PERMISSION_DENIED"
      ].includes(response.body.error?.status));

      assert.equal("result" in response.body, false);

      assert.equal(
        (await events(state.applicationId)).length,
        1
      );
    } finally {
      await auth.updateUser(f.officer.uid, {
        disabled: false
      });
    }
  }
);
