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
  const uid = "notification-api-" + randomUUID();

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
    "completeApplicationReview",
    "listMyApplications",
    "getMyApplicationStatus",
    "listDepartmentApplications",
    "getMyApplicationNotifications"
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
      assert.ok(uid.startsWith("notification-api-"));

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

      await db.collection("trackingApiRateLimits")
        .doc(uid).delete();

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



const trackingQuota = uid =>
  db.collection("trackingApiRateLimits").doc(uid);

const myApplications = (
  user,
  limit = 10,
  cursor = null
) => call("listMyApplications", user, {
  limit,
  cursor
});

const myStatus = (user, applicationId) =>
  call("getMyApplicationStatus", user, {
    applicationId
  });

const departmentApplications = (
  user,
  limit = 10,
  cursor = null
) => call("listDepartmentApplications", user, {
  limit,
  cursor
});

const submitFor = async citizen => {
  const nic = await upload(citizen);

  const birth = success(
    await call("uploadDocument", citizen, {
      ...input,
      documentTypeId: "birth_certificate"
    })
  );

  return success(
    await call("submitApplication", citizen, {
      serviceId: "passport_service",
      categoryId: "new_passport",
      documents: [ref(nic), ref(birth)],
      idempotencyKey: randomUUID(),
      acknowledgePrototype: true
    })
  );
};

const summaryKeys = [
  "schemaVersion",
  "applicationId",
  "serviceId",
  "categoryId",
  "configurationVersion",
  "verificationStatus",
  "status",
  "submittedAtMs",
  "updatedAtMs",
  "reviewRevision",
  "documents",
  "prototype",
  "manualVerificationRequired",
  "disclaimer"
];

const validateProjection = (
  item,
  extraKeys = [],
  forbiddenValues = []
) => {
  assert.deepEqual(
    Object.keys(item).sort(),
    [...summaryKeys, ...extraKeys].sort()
  );

  assert.equal(item.schemaVersion, 1);
  assert.equal(item.prototype, true);
  assert.equal(item.manualVerificationRequired, true);

  assert.equal(
    item.verificationStatus,
    "unverified_prototype"
  );

  assert.ok(item.updatedAtMs >= item.submittedAtMs);

  assert.equal(item.documents.length, 2);

  for (const document of item.documents) {
    assert.deepEqual(
      Object.keys(document).sort(),
      [
        "documentId",
        "documentTypeId",
        "version"
      ]
    );
  }

  const serialized = JSON.stringify(item);

  for (const forbidden of [
    "ownerUid",
    "assignedOfficerUid",
    "reviewLockId",
    "reviewLockOwnerUid",
    "authorizationVersion",
    "reviewerAuthorizationVersion",
    "actorUid",
    "requestFingerprint",
    "contentSha256",
    "storageGeneration",
    "reservationId",
    "contentBase64",
    "objectKey",
    ...forbiddenValues
  ]) {
    assert.equal(
      serialized.includes(forbidden),
      false,
      "Unexpected private tracking value"
    );
  }
};

const allDepartmentItems = async officer => {
  const items = [];
  const cursors = new Set();

  let cursor = null;

  for (let page = 0; page < 20; page++) {
    const result = success(
      await departmentApplications(
        officer,
        10,
        cursor
      )
    );

    assert.ok(result.items.length <= 10);

    items.push(...result.items);

    if (result.nextCursor === null) {
      assert.equal(
        new Set(items.map(item => item.applicationId)).size,
        items.length
      );

      return items;
    }

    assert.equal(
      cursors.has(result.nextCursor),
      false
    );

    cursors.add(result.nextCursor);
    cursor = result.nextCursor;
  }

  assert.fail("Department pagination did not terminate");
};

const findInQueue = async (officer, applicationId) => {
  const result = (await allDepartmentItems(officer))
    .find(item => item.applicationId === applicationId);

  assert.ok(result);

  return result;
};



const notifications = (
  user,
  applicationId,
  language = "en"
) => call("getMyApplicationNotifications", user, {
  applicationId,
  language
});

// 01

test("citizen receives localized notifications with stable identifiers",
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    const results = [];

    for (const language of ["en", "si", "ta"]) {
      const response = await notifications(
        f.citizen, id, language
      );

      assert.match(
        response.cacheControl ?? "",
        /no-store/i
      );

      const result = success(response);

      assert.equal(result.language, language);
      assert.equal(result.applicationId, id);
      assert.equal(result.items.length, 1);
      assert.equal(result.prototype, true);
      assert.equal(result.manualVerificationRequired, true);

      assert.equal(
        result.items[0].notificationId,
        id + ":submitted_for_review"
      );

      results.push(result);
    }

    assert.notEqual(
      results[0].items[0].title,
      results[1].items[0].title
    );

    assert.notEqual(
      results[1].items[0].title,
      results[2].items[0].title
    );
  }
);

// 02

test("notification history follows real review transitions",
  {timeout: 90000},
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    const initial = success(
      await notifications(f.citizen, id)
    );

    assert.equal(initial.items.length, 1);

    const state = success(await claim(f.officer, id));

    const active = success(
      await notifications(f.citizen, id)
    );

    assert.equal(active.items.length, 2);

    success(await finish(f.officer, state));

    const final = success(
      await notifications(f.citizen, id)
    );

    assert.deepEqual(
      final.items.map(item => item.status),
      [
        "submitted_for_review",
        "under_review",
        "review_completed"
      ]
    );

    const tracked = success(
      await myStatus(f.citizen, id)
    );

    assert.deepEqual(
      final.items.map(item => ({
        status: item.status,
        occurredAtMs: item.occurredAtMs
      })),
      tracked.milestones
    );

    assert.deepEqual(
      success(await notifications(f.citizen, id)),
      final
    );

    for (const privateValue of [
      f.citizen.uid,
      f.officer.uid,
      state.lockId,
      "actorUid",
      "contentSha256",
      "authorizationVersion"
    ]) {
      assert.equal(
        JSON.stringify(final).includes(privateValue),
        false
      );
    }
  }
);

// 03

test("correction requests produce correction notifications",
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    const state = success(await claim(f.officer, id));

    success(await finish(
      f.officer,
      state,
      "correction_requested"
    ));

    const result = success(
      await notifications(f.citizen, id, "si")
    );

    assert.equal(
      result.items.at(-1).status,
      "correction_requested"
    );

    assert.equal(
      result.items.some(
        item => item.status === "review_completed"
      ),
      false
    );
  }
);

// 04

test("foreign notifications and nonexistent applications are denied",
  async () => {
    const f = await setup();
    const other = await makeUser();

    const foreign = await notifications(
      other,
      f.application.applicationId
    );

    const missing = await notifications(
      other,
      randomUUID()
    );

    denied(foreign, 404, "NOT_FOUND");
    denied(missing, 404, "NOT_FOUND");

    assert.deepEqual(foreign.body.error, missing.body.error);
  }
);

// 05

test("anonymous and staff callers cannot retrieve citizen notifications",
  async () => {
    const f = await setup();
    const admin = await makeUser("admin");
    const id = f.application.applicationId;

    denied(
      await notifications(null, id),
      401,
      "UNAUTHENTICATED"
    );

    for (const user of [f.officer, admin]) {
      denied(
        await notifications(user, id),
        403,
        "PERMISSION_DENIED"
      );

      assert.equal(
        (await trackingQuota(user.uid).get()).exists,
        false
      );
    }
  }
);

// 06

test("notification requests reject unsupported languages and injected scope",
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    for (const data of [
      {applicationId: id, language: "fr"},
      {applicationId: id},
      {applicationId: "../invalid", language: "en"},
      {
        applicationId: id,
        language: "en",
        ownerUid: f.citizen.uid
      }
    ]) {
      denied(
        await call(
          "getMyApplicationNotifications",
          f.citizen,
          data
        ),
        400,
        "INVALID_ARGUMENT"
      );
    }
  }
);

// 07

test("revoked and disabled citizen sessions cannot retrieve notifications",
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    await delay(1500);
    await auth.revokeRefreshTokens(f.citizen.uid);

    denied(
      await notifications(f.citizen, id),
      401,
      "UNAUTHENTICATED"
    );

    const fresh = {
      ...f.citizen,
      token: await signIn(f.citizen)
    };

    success(await notifications(fresh, id));

    await auth.updateUser(f.citizen.uid, {
      disabled: true
    });

    try {
      const response = await notifications(fresh, id);

      assert.ok([401, 403].includes(response.status));
      assert.equal("result" in response.body, false);
    } finally {
      await auth.updateUser(f.citizen.uid, {
        disabled: false
      });
    }
  }
);

// 08

test("corrupted audit milestones prevent notification disclosure",
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    success(await claim(f.officer, id));

    const target = reviewRef(id)
      .collection("events").doc("1");

    const original = (await target.get()).data();

    await target.update({prototype: false});

    try {
      denied(
        await notifications(f.citizen, id),
        500,
        "DATA_LOSS"
      );
    } finally {
      await target.set(original);
    }

    assert.equal(
      success(await notifications(f.citizen, id))
        .items.length,
      2
    );
  }
);

// 09

test("notifications share the existing transactional tracking quota",
  {timeout: 90000},
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    const remaining = 60000 - Date.now() % 60000;

    if (remaining < 20000) {
      await delay(remaining + 250);
    }

    const windowStartMs =
      Math.floor(Date.now() / 60000) * 60000;

    await trackingQuota(f.citizen.uid).set({
      windowStartMs,
      count: 29
    });

    success(await notifications(f.citizen, id));

    denied(
      await myApplications(f.citizen),
      429,
      "RESOURCE_EXHAUSTED"
    );

    denied(
      await notifications(f.citizen, id),
      429,
      "RESOURCE_EXHAUSTED"
    );

    assert.deepEqual(
      (await trackingQuota(f.citizen.uid).get()).data(),
      {windowStartMs, count: 30}
    );
  }
);
