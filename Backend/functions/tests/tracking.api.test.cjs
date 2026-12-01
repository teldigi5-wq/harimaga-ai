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
  const uid = "tracking-api-" + randomUUID();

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
    "listDepartmentApplications"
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
      assert.ok(uid.startsWith("tracking-api-"));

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

// 01: Empty citizen account.

test("empty citizen history returns an empty bounded page",
  async () => {
    const user = await makeUser();
    const response = await myApplications(user);

    assert.match(
      response.cacheControl ?? "",
      /no-store/i
    );

    assert.deepEqual(success(response), {
      schemaVersion: 1,
      items: [],
      nextCursor: null,
      prototype: true
    });
  }
);

// 02: Owner isolation and pagination.

test("citizen history paginates only owned applications",
  {timeout: 90000},
  async () => {
    const citizen = await makeUser();
    const other = await makeUser();

    const owned = [
      await submitFor(citizen),
      await submitFor(citizen),
      await submitFor(citizen)
    ];

    const foreign = await submitFor(other);

    const expectedIds = owned.map(
      item => item.applicationId
    ).sort();

    const received = [];
    let cursor = null;

    for (let page = 0; page < 3; page++) {
      const result = success(
        await myApplications(citizen, 1, cursor)
      );

      assert.equal(result.items.length, 1);

      const item = result.items[0];

      validateProjection(item, [], [
        citizen.uid,
        other.uid,
        foreign.applicationId
      ]);

      received.push(item.applicationId);

      if (page < 2) {
        assert.equal(
          result.nextCursor,
          item.applicationId
        );
      } else {
        assert.equal(result.nextCursor, null);
      }

      cursor = result.nextCursor;
    }

    assert.deepEqual(received, expectedIds);

    const foreignCursor = success(
      await myApplications(
        citizen,
        10,
        foreign.applicationId
      )
    );

    assert.deepEqual(
      foreignCursor.items.map(item => item.applicationId),
      expectedIds.filter(
        id => id > foreign.applicationId
      )
    );
  }
);

// 03: Individual ownership isolation.

test("foreign and nonexistent status requests are indistinguishable",
  async () => {
    const f = await setup();
    const other = await makeUser();

    const foreign = await myStatus(
      other,
      f.application.applicationId
    );

    const missing = await myStatus(other, randomUUID());

    denied(foreign, 404, "NOT_FOUND");
    denied(missing, 404, "NOT_FOUND");

    assert.deepEqual(
      foreign.body.error,
      missing.body.error
    );
  }
);

// 04: Complete public timeline.

test("citizen timeline reflects actual review transitions",
  {timeout: 90000},
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    const initial = success(
      await myStatus(f.citizen, id)
    );

    validateProjection(initial, ["milestones"], [
      f.citizen.uid,
      f.officer.uid
    ]);

    assert.equal(initial.status, "submitted_for_review");
    assert.equal(initial.reviewRevision, 0);

    assert.deepEqual(
      initial.milestones.map(item => item.status),
      ["submitted_for_review"]
    );

    const state = success(await claim(f.officer, id));

    const active = success(
      await myStatus(f.citizen, id)
    );

    assert.equal(active.status, "under_review");
    assert.equal(active.reviewRevision, 1);

    assert.deepEqual(
      active.milestones.map(item => item.status),
      ["submitted_for_review", "under_review"]
    );

    const completed = success(
      await finish(f.officer, state)
    );

    const final = success(
      await myStatus(f.citizen, id)
    );

    validateProjection(final, ["milestones"], [
      f.citizen.uid,
      f.officer.uid,
      state.lockId
    ]);

    assert.equal(final.status, "review_completed");
    assert.equal(final.reviewRevision, 2);

    assert.deepEqual(
      final.milestones.map(item => item.status),
      [
        "submitted_for_review",
        "under_review",
        "review_completed"
      ]
    );

    assert.equal(
      final.updatedAtMs,
      completed.updatedAtMs
    );

    for (const milestone of final.milestones) {
      assert.deepEqual(
        Object.keys(milestone).sort(),
        ["occurredAtMs", "status"]
      );
    }

    const times = final.milestones.map(
      item => item.occurredAtMs
    );

    assert.deepEqual(times, [...times].sort(
      (a, b) => a - b
    ));
  }
);

// 05: Correction outcome.

test("correction requests appear in citizen tracking",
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
      await myStatus(f.citizen, id)
    );

    assert.equal(result.status, "correction_requested");

    assert.equal(
      result.milestones.at(-1).status,
      "correction_requested"
    );

    const page = success(
      await myApplications(f.citizen)
    );

    assert.equal(
      page.items.find(item => item.applicationId === id)
        .status,
      "correction_requested"
    );
  }
);

// 06: Officer queue and assignment visibility.

test("officer queue exposes availability without lease credentials",
  {timeout: 90000},
  async () => {
    const f = await setup();
    const other = await makeUser("officer");

    const id = f.application.applicationId;

    const available = await findInQueue(f.officer, id);

    assert.equal(
      available.leaseAvailability,
      "available"
    );

    assert.equal(
      available.boundEvidenceExpired,
      false
    );

    const state = success(await claim(f.officer, id));

    const own = await findInQueue(f.officer, id);
    const locked = await findInQueue(other, id);

    assert.equal(
      own.leaseAvailability,
      "assigned_to_you"
    );

    assert.equal(
      locked.leaseAvailability,
      "locked"
    );

    for (const item of [own, locked]) {
      validateProjection(item, [
        "leaseAvailability",
        "boundEvidenceExpired"
      ], [
        f.citizen.uid,
        f.officer.uid,
        other.uid,
        state.lockId
      ]);
    }

    success(await finish(f.officer, state));

    const closed = await findInQueue(other, id);

    assert.equal(closed.leaseAvailability, "closed");
    assert.equal(closed.status, "review_completed");
  }
);

// 07: Authentication and role boundaries.

test("tracking endpoints enforce their authorized roles",
  async () => {
    const f = await setup();
    const admin = await makeUser("admin");

    const id = f.application.applicationId;

    denied(
      await myApplications(null),
      401,
      "UNAUTHENTICATED"
    );

    denied(
      await myStatus(null, id),
      401,
      "UNAUTHENTICATED"
    );

    denied(
      await departmentApplications(null),
      401,
      "UNAUTHENTICATED"
    );

    for (const user of [f.officer, admin]) {
      denied(
        await myApplications(user),
        403,
        "PERMISSION_DENIED"
      );

      denied(
        await myStatus(user, id),
        403,
        "PERMISSION_DENIED"
      );
    }

    for (const user of [f.citizen, admin]) {
      denied(
        await departmentApplications(user),
        403,
        "PERMISSION_DENIED"
      );
    }

    for (const user of [
      f.citizen,
      f.officer,
      admin
    ]) {
      assert.equal(
        (await trackingQuota(user.uid).get()).exists,
        false
      );
    }
  }
);

// 08: Department query isolation.

test("officer discovery cannot cross department boundaries",
  async () => {
    const officer = await makeUser("officer");
    const other = await makeUser("officer");

    await db.collection("officers")
      .doc(other.uid)
      .update({
        departmentId: "department_registrar_general"
      });

    denied(
      await departmentApplications(other),
      403,
      "PERMISSION_DENIED"
    );

    // Deliberately invalid synthetic record outside
    // the authorized query scope. It must not be read.

    const foreignId = randomUUID();

    const target = applicationRef(foreignId);

    await target.create({
      departmentId: "department_registrar_general",
      prototype: true
    });

    try {
      const items = await allDepartmentItems(officer);

      assert.equal(
        items.some(
          item => item.applicationId === foreignId
        ),
        false
      );
    } finally {
      await target.delete();
    }
  }
);

// 09: Request validation.

test("client-controlled scope and malformed tracking inputs fail",
  async () => {
    const f = await setup();

    for (const data of [
      {limit: 11, cursor: null},
      {limit: 0, cursor: null},
      {limit: 1, cursor: "../invalid"},
      {limit: 1, cursor: null, ownerUid: f.citizen.uid}
    ]) {
      denied(
        await call(
          "listMyApplications",
          f.citizen,
          data
        ),
        400,
        "INVALID_ARGUMENT"
      );
    }

    denied(
      await call(
        "listDepartmentApplications",
        f.officer,
        {
          limit: 10,
          cursor: null,
          departmentId: "department_registrar_general"
        }
      ),
      400,
      "INVALID_ARGUMENT"
    );

    denied(
      await call(
        "getMyApplicationStatus",
        f.citizen,
        {
          applicationId: f.application.applicationId,
          status: "approved"
        }
      ),
      400,
      "INVALID_ARGUMENT"
    );
  }
);

// 10: Current citizen session.

test("revoked and disabled citizens cannot access tracking",
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    await delay(1500);
    await auth.revokeRefreshTokens(f.citizen.uid);

    denied(
      await myStatus(f.citizen, id),
      401,
      "UNAUTHENTICATED"
    );

    const fresh = {
      ...f.citizen,
      token: await signIn(f.citizen)
    };

    assert.equal(
      success(await myStatus(fresh, id)).applicationId,
      id
    );

    await auth.updateUser(f.citizen.uid, {
      disabled: true
    });

    try {
      const response = await myApplications(fresh);

      assert.ok([401, 403].includes(response.status));

      assert.ok([
        "UNAUTHENTICATED",
        "PERMISSION_DENIED"
      ].includes(response.body.error?.status));

      assert.equal("result" in response.body, false);
    } finally {
      await auth.updateUser(f.citizen.uid, {
        disabled: false
      });
    }
  }
);

// 11: Current officer authorization version.

test("officer discovery rejects stale authorization versions",
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    success(await claim(f.officer, id));

    await auth.setCustomUserClaims(f.officer.uid, {
      role: "officer",
      authorizationVersion: 2
    });

    await db.collection("officers")
      .doc(f.officer.uid)
      .update({
        authorizationVersion: 2
      });

    denied(
      await departmentApplications(f.officer),
      403,
      "PERMISSION_DENIED"
    );

    const fresh = {
      ...f.officer,
      token: await signIn(f.officer)
    };

    const item = await findInQueue(fresh, id);

    assert.equal(item.status, "under_review");
    assert.equal(item.leaseAvailability, "locked");
  }
);

// 12: Review and audit corruption.

test("corrupted review state and audit milestones fail closed",
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    const state = success(await claim(f.officer, id));

    success(await finish(f.officer, state));

    const target = reviewRef(id);

    const original = (await target.get()).data();

    await target.update({prototype: false});

    try {
      denied(
        await myStatus(f.citizen, id),
        500,
        "DATA_LOSS"
      );
    } finally {
      await target.set(original);
    }

    const event = target.collection("events").doc("2");
    const saved = (await event.get()).data();

    await event.update({
      actorUid: "synthetic-incorrect-actor"
    });

    try {
      denied(
        await myStatus(f.citizen, id),
        500,
        "DATA_LOSS"
      );
    } finally {
      await event.set(saved);
    }

    await event.delete();

    try {
      denied(
        await myStatus(f.citizen, id),
        500,
        "DATA_LOSS"
      );
    } finally {
      await event.set(saved);
    }

    assert.equal(
      success(await myStatus(f.citizen, id)).status,
      "review_completed"
    );
  }
);

// 13: Submission and fingerprint corruption.

test("invalid authoritative submissions and indexes are rejected",
  async () => {
    const f = await setup();
    const id = f.application.applicationId;

    const target = applicationRef(id);
    const original = (await target.get()).data();

    await target.update({
      manualVerificationRequired: false
    });

    try {
      denied(
        await myStatus(f.citizen, id),
        500,
        "DATA_LOSS"
      );
    } finally {
      await target.set(original);
    }

    const index = db.collection("users")
      .doc(f.citizen.uid)
      .collection("applicationFingerprints")
      .doc(original.requestFingerprint);

    const saved = (await index.get()).data();

    await index.delete();

    try {
      denied(
        await myApplications(f.citizen),
        500,
        "DATA_LOSS"
      );
    } finally {
      await index.set(saved);
    }

    assert.equal(
      success(await myStatus(f.citizen, id)).applicationId,
      id
    );
  }
);

// 14: Transactional independent quota.

test("tracking quota rejects corruption and concurrent overflow",
  {timeout: 90000},
  async () => {
    const user = await makeUser();

    const remaining = 60000 - Date.now() % 60000;

    if (remaining < 20000) {
      await delay(remaining + 250);
    }

    const windowStartMs =
      Math.floor(Date.now() / 60000) * 60000;

    await trackingQuota(user.uid).set({
      windowStartMs,
      count: -1
    });

    denied(
      await myApplications(user),
      500,
      "DATA_LOSS"
    );

    await trackingQuota(user.uid).set({
      windowStartMs,
      count: 29
    });

    const responses = await Promise.all([
      myApplications(user),
      myApplications(user),
      myApplications(user)
    ]);

    assert.equal(
      responses.filter(item => item.status === 200).length,
      1
    );

    const rejected = responses.filter(
      item => item.status !== 200
    );

    assert.equal(rejected.length, 2);

    for (const response of rejected) {
      denied(response, 429, "RESOURCE_EXHAUSTED");
    }

    assert.deepEqual(
      (await trackingQuota(user.uid).get()).data(),
      {
        windowStartMs,
        count: 30
      }
    );
  }
);

// 15: Direct Firestore quota access.

test("direct client tracking quota operations are denied",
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

    success(await myApplications(owner));

    const target = trackingQuota(owner.uid);
    const original = (await target.get()).data();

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

        const existing = doc(firestore, target.path);

        const missing = doc(
          firestore,
          trackingQuota(other.uid).path
        );

        await assertFails(getDoc(existing));
        await assertFails(getDocs(existing.parent));
        await assertFails(setDoc(missing, original));

        await assertFails(
          updateDoc(existing, {count: 0})
        );

        await assertFails(deleteDoc(existing));

        checks += 5;
      }

      assert.equal(checks, 25);

      assert.deepEqual(
        (await target.get()).data(),
        original
      );

      assert.equal(
        (await trackingQuota(other.uid).get()).exists,
        false
      );

      console.log(
        "PASS: 25 direct tracking quota access checks denied."
      );
    } finally {
      await environment.cleanup();
    }
  }
);
