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
  const uid = "frontend-sdk-" + randomUUID();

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
      assert.ok(uid.startsWith("frontend-sdk-"));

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

      await db.collection("readinessApiRateLimits")
        .doc(uid).delete();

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



const sdkModules = Promise.all([
  import("firebase/app"),
  import("firebase/auth"),
  import("firebase/functions"),
  import(
    "../../../Frontend/js/integration/harimaga-client.mjs"
  )
]);

const withClient = async operation => {
  const [
    appSdk,
    authSdk,
    functionsSdk,
    integration
  ] = await sdkModules;

  const client = integration.createHarimagaClient({
    appSdk,
    authSdk,
    functionsSdk,
    origin: "http://127.0.0.1:8000"
  });

  try {
    return await operation(client);
  } finally {
    try {
      await client.signOut();
    } finally {
      const instance = appSdk.getApps().find(
        item =>
          item.name === "harimaga-local-integration"
      );

      if (instance) {
        await appSdk.deleteApp(instance);
      }
    }
  }
};

const login = (client, user) =>
  client.signIn(user.email, user.password);

const passportRequest = documents => ({
  serviceId: "passport_service",
  categoryId: "new_passport",
  documents
});

const sdkUpload = (client, documentTypeId) =>
  client.call("uploadDocument", {
    ...input,
    documentTypeId,
    idempotencyKey: randomUUID()
  });

const sdkSubmit = (client, documents) =>
  client.call("submitApplication", {
    ...passportRequest(documents),
    idempotencyKey: randomUUID(),
    acknowledgePrototype: true
  });

const page = {
  limit: 10,
  cursor: null
};

// 01: Real citizen authentication.

test("real Firebase SDK verifies citizen login and logout",
  {timeout: 90000},
  async () => {
    const user = await makeUser();

    await withClient(async client => {
      assert.equal(client.getSession(), null);

      await assert.rejects(
        client.call("listMyApplications", page),
        {code: "client/unauthenticated"}
      );

      const context = await login(client, user);

      assert.deepEqual(context, {
        authenticated: true,
        uid: user.uid,
        role: "citizen",
        departmentId: null
      });

      const verified = await client.call(
        "verifyBackendAccess"
      );

      assert.equal(verified.authenticated, true);
      assert.equal(verified.uid, user.uid);

      const result = await client.call(
        "listMyApplications",
        page
      );

      assert.deepEqual(result.items, []);
      assert.equal(result.nextCursor, null);

      await client.signOut();

      assert.equal(client.getSession(), null);

      await assert.rejects(
        client.call("listMyApplications", page),
        {code: "client/unauthenticated"}
      );
    });
  }
);

// 02: Invalid credentials.

test("invalid Firebase credentials cannot establish a session",
  {timeout: 90000},
  async () => {
    const user = await makeUser();

    await withClient(async client => {
      await assert.rejects(
        client.signIn(
          user.email,
          randomUUID()
        ),
        error => {
          assert.equal(
            error.message,
            "The HARIMAGA request could not be completed."
          );

          assert.equal(
            error.message.includes(user.email),
            false
          );

          return true;
        }
      );

      assert.equal(client.getSession(), null);

      const context = await login(client, user);

      assert.equal(context.uid, user.uid);
      assert.equal(context.role, "citizen");
    });
  }
);

// 03: Real staff authorization.

test("Firebase SDK respects authoritative officer and admin roles",
  {timeout: 90000},
  async () => {
    const officer = await makeUser("officer");
    const admin = await makeUser("admin");

    await withClient(async client => {
      const officerContext =
        await login(client, officer);

      assert.equal(officerContext.role, "officer");

      assert.equal(
        officerContext.departmentId,
        "department_immigration_emigration"
      );

      const queue = await client.call(
        "listDepartmentApplications",
        page
      );

      assert.ok(Array.isArray(queue.items));

      await assert.rejects(
        client.call("listMyApplications", page),
        {code: "functions/permission-denied"}
      );

      await client.signOut();

      const adminContext = await login(client, admin);

      assert.equal(adminContext.role, "admin");
      assert.equal(adminContext.departmentId, null);

      for (const endpoint of [
        "listMyApplications",
        "listDepartmentApplications"
      ]) {
        await assert.rejects(
          client.call(endpoint, page),
          {code: "functions/permission-denied"}
        );
      }
    });
  }
);

// 04: Complete real SDK application lifecycle.

test("real SDK completes document submission review and notification workflow",
  {timeout: 120000},
  async () => {
    const citizen = await makeUser();
    const officer = await makeUser("officer");

    await withClient(async client => {
      await login(client, citizen);

      const empty = await client.call(
        "assessApplicationReadiness",
        passportRequest([])
      );

      assert.equal(empty.status, "incomplete");

      const nic = await sdkUpload(
        client,
        "national_identity_card"
      );

      const birth = await sdkUpload(
        client,
        "birth_certificate"
      );

      validateMetadata(nic);
      validateMetadata(birth);

      const documents = [ref(nic), ref(birth)];

      const readiness = await client.call(
        "assessApplicationReadiness",
        passportRequest(documents)
      );

      assert.equal(
        readiness.manualVerificationRequired,
        true
      );

      assert.equal(
        readiness.status,
        "requires_review"
      );

      const application = await sdkSubmit(
        client,
        documents
      );

      const id = application.applicationId;

      assert.equal(
        application.status,
        "submitted_for_review"
      );

      const history = await client.call(
        "listMyApplications",
        page
      );

      assert.equal(history.items.length, 1);

      assert.equal(
        history.items[0].applicationId,
        id
      );

      const initial = await client.call(
        "getMyApplicationNotifications",
        {applicationId: id, language: "en"}
      );

      assert.equal(initial.items.length, 1);

      await assert.rejects(
        client.call(
          "claimApplicationReview",
          {applicationId: id}
        ),
        {code: "functions/permission-denied"}
      );

      await client.signOut();

      await login(client, officer);

      const queue = await client.call(
        "listDepartmentApplications",
        page
      );

      assert.ok(queue.items.some(
        item => item.applicationId === id
      ));

      const state = await client.call(
        "claimApplicationReview",
        {applicationId: id}
      );

      assert.equal(state.status, "under_review");

      for (const document of documents) {
        const evidence = await client.call(
          "getApplicationReviewEvidence",
          {
            applicationId: id,
            lockId: state.lockId,
            documentId: document.documentId
          }
        );

        assert.equal(
          evidence.metadata.documentId,
          document.documentId
        );

        const bytes = Buffer.from(
          evidence.contentBase64,
          "base64"
        );

        assert.equal(
          bytes.length,
          evidence.metadata.sizeBytes
        );

        assert.deepEqual(
          [...bytes.subarray(0, 3)],
          [255, 216, 255]
        );
      }

      const completed = await client.call(
        "completeApplicationReview",
        {
          applicationId: id,
          lockId: state.lockId,
          outcome: "review_completed"
        }
      );

      assert.equal(
        completed.status,
        "review_completed"
      );

      assert.equal(completed.lockId, null);

      await client.signOut();

      await login(client, citizen);

      const status = await client.call(
        "getMyApplicationStatus",
        {applicationId: id}
      );

      assert.equal(status.status, "review_completed");

      assert.equal(
        status.manualVerificationRequired,
        true
      );

      let identifiers;

      for (const language of ["en", "si", "ta"]) {
        const result = await client.call(
          "getMyApplicationNotifications",
          {applicationId: id, language}
        );

        assert.equal(result.language, language);

        assert.deepEqual(
          result.items.map(item => item.status),
          [
            "submitted_for_review",
            "under_review",
            "review_completed"
          ]
        );

        const current = result.items.map(
          item => item.notificationId
        );

        if (identifiers) {
          assert.deepEqual(current, identifiers);
        } else {
          identifiers = current;
        }

        assert.equal(result.prototype, true);
        assert.equal(
          result.manualVerificationRequired,
          true
        );
      }

      console.log(
        "PASS: Real Firebase SDK citizen-to-officer workflow."
      );
    });
  }
);

// 05: Cross-account isolation and revoked authentication.

test("real SDK rejects foreign data access and revoked sessions",
  {timeout: 120000},
  async () => {
    const owner = await makeUser();
    const other = await makeUser();

    await withClient(async client => {
      await login(client, owner);

      const nic = await sdkUpload(
        client,
        "national_identity_card"
      );

      const birth = await sdkUpload(
        client,
        "birth_certificate"
      );

      const application = await sdkSubmit(
        client,
        [ref(nic), ref(birth)]
      );

      const id = application.applicationId;

      await client.signOut();

      await login(client, other);

      for (const [endpoint, data] of [
        [
          "getMyApplicationStatus",
          {applicationId: id}
        ],
        [
          "getMyApplicationNotifications",
          {applicationId: id, language: "en"}
        ]
      ]) {
        await assert.rejects(
          client.call(endpoint, data),
          {code: "functions/not-found"}
        );
      }

      const history = await client.call(
        "listMyApplications",
        page
      );

      assert.deepEqual(history.items, []);

      await client.signOut();

      await login(client, owner);

      await delay(1500);

      await auth.revokeRefreshTokens(owner.uid);

      await assert.rejects(
        client.call(
          "getMyApplicationStatus",
          {applicationId: id}
        ),
        {code: "functions/unauthenticated"}
      );

      assert.equal(client.getSession(), null);

      await assert.rejects(
        client.call("listMyApplications", page),
        {code: "client/unauthenticated"}
      );
    });
  }
);
