"use strict";

const {test, before, after} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {setTimeout: delay} = require("node:timers/promises");
const {postJson} = require("./helpers/queue-http.cjs");
let requestSequence = 0;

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
const testSlots = new Set();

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
  const label = "auth-" + (++requestSequence);
  console.log("QUEUE_TEST_BEGIN " + label);
  const response = await postJson(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/" +
    "accounts:signInWithPassword?key=demo-key",
    {email: user.email, password: user.password, returnSecureToken: true},
    {"Content-Type": "application/json"}, label, 10000
  );
  console.log("QUEUE_TEST_END " + label + " HTTP " + response.status);
  assert.equal(response.status, 200);
  const result = response.body;

  assert.equal(result.localId, user.uid);
  assert.equal(typeof result.idToken, "string");

  return result.idToken;
};

const makeUser = async (role = "citizen") => {
  const uid = "appointment-queue-api-" + randomUUID();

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
    "listAppointmentSlots",
    "reserveAppointment",
    "getMyAppointment",
    "cancelAppointment",
    "getMyAppointmentQueue",
    "getDepartmentAppointmentQueue",
    "advanceAppointmentQueue"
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

  const label = endpoint + "-" + (++requestSequence);
  console.log("QUEUE_TEST_BEGIN " + label);
  const response = await postJson(url, {
    data: ["uploadDocument", "replaceDocument"].includes(endpoint) &&
      !Object.hasOwn(data, "idempotencyKey") ?
      {...data, idempotencyKey: randomUUID()} : data
  }, headers, label);
  console.log("QUEUE_TEST_END " + label + " HTTP " + response.status);
  return response;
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
  console.log("QUEUE_TEST_BEGIN cleanup");
  try {
    const reservationIds = new Set();

    for (const uid of users) {
      const reference = db
        .collection("appointmentBookings").doc(uid);

      const receipts = await reference
        .collection("requests").get();

      for (const receipt of receipts.docs) {
        reservationIds.add(
          receipt.data().reservationId
        );
      }
    }

    for (const slotId of testSlots) {
      const reference = db
        .collection("appointmentSlots").doc(slotId);

      const snapshot = await reference.get();

      if (snapshot.exists) {
        const tickets = snapshot.data().tickets;

        assert.ok(Array.isArray(tickets));

        assert.ok(tickets.every(ticket =>
          reservationIds.has(ticket.reservationId)
        ));

        await db.collection("appointmentQueues").doc(slotId).delete();
        await reference.delete();
      }
    }

    for (const uid of users) {
      assert.ok(uid.startsWith("appointment-queue-api-"));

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

      const booking = db
        .collection("appointmentBookings").doc(uid);

      const receipts = await booking
        .collection("requests").get();

      for (const receipt of receipts.docs) {
        await receipt.ref.delete();
      }

      await booking.delete();

      await db.collection("appointmentApiRateLimits")
        .doc(uid).delete();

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
    console.log("QUEUE_TEST_END cleanup");
  }
}, {timeout: 120000});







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



test("queue HTTP authorization and clock-injected transaction acceptance",
  {timeout: 360000}, async () => {
    // Only this isolated node test process sets the emulator flag.
    // The callable still verifies real Auth emulator tokens and staff records.
    process.env.FUNCTIONS_EMULATOR = "true";
    process.env.GCLOUD_PROJECT = PROJECT;
    const {createAppointmentQueueCallables} = require("../lib/appointments/appointmentApi");
    const a = await makeUser();
    const b = await makeUser();
    const c = await makeUser();
    const officer = await makeUser("officer");
    const otherOfficer = await makeUser("officer");
    const admin = await makeUser("admin");
    await db.collection("officers").doc(otherOfficer.uid).update({
      departmentId: "department_registrar_general"
    });
    const appA = success(await submit(a, request(await makePair(a))));
    const appB = success(await submit(b, request(await makePair(b))));
    const listing = success(await call("listAppointmentSlots", a, {}));
    const slot = listing.items.find(item =>
      item.remainingCapacity === 4 && item.startsAtMs > Date.now() + 3600000);
    assert.ok(slot);
    const slotId = slot.slotId;
    const slotRef = db.collection("appointmentSlots").doc(slotId);
    const queueRef = db.collection("appointmentQueues").doc(slotId);
    assert.equal((await slotRef.get()).exists, false);
    assert.equal((await queueRef.get()).exists, false);
    testSlots.add(slotId);
    const book = async (user, applicationId) => success(await call(
      "reserveAppointment", user, {applicationId, slotId, idempotencyKey: randomUUID()}
    ));
    // Real shared Firebase SDK; no fabricated auth or network transport.
    const [appSdk, authSdk, functionsSdk, integration] = await Promise.all([
      import("firebase/app"), import("firebase/auth"), import("firebase/functions"),
      import("../../../Frontend/js/integration/harimaga-client.mjs")
    ]);
    const withSdk = async (user, operation) => {
      const client = integration.createHarimagaClient({appSdk, authSdk, functionsSdk,
        origin: "http://127.0.0.1:8000"});
      console.log("QUEUE_TEST_BEGIN sdk-" + (++requestSequence));
      try {
        const session = await client.signIn(user.email, user.password);
        assert.equal(session.uid, user.uid);
        return await operation(client);
      } finally {
        try { await client.signOut(); }
        finally {
          const instance = appSdk.getApps().find(item => item.name === "harimaga-local-integration");
          if (instance) await appSdk.deleteApp(instance);
          console.log("QUEUE_TEST_END sdk");
        }
      }
    };
    // Use a second fresh slot to exercise booking and cancellation without
    // changing the existing FIFO test's capacity or ticket sequence.
    const alternate = listing.items.find(item => item.slotId !== slotId &&
      item.remainingCapacity === 4 && item.startsAtMs > Date.now() + 3600000);
    assert.ok(alternate);
    assert.equal((await db.collection("appointmentSlots").doc(alternate.slotId).get()).exists, false);
    assert.equal((await db.collection("appointmentQueues").doc(alternate.slotId).get()).exists, false);
    testSlots.add(alternate.slotId);
    await withSdk(a, async client => {
      const available = await client.call("listAppointmentSlots", {});
      assert.ok(available.items.some(item => item.slotId === alternate.slotId && item.remainingCapacity === 4));
      const data = {applicationId: appA.applicationId, slotId: alternate.slotId, idempotencyKey: randomUUID()};
      const reserved = await client.call("reserveAppointment", data);
      assert.equal(reserved.status, "reserved");
      assert.equal(reserved.manualVerificationRequired, true);
      assert.equal(reserved.officialApprovalGranted, false);
      assert.deepEqual(await client.call("getMyAppointment", {}), reserved);
      const position = await client.call("getMyAppointmentQueue", {});
      assert.equal(position.status, "scheduled");
      assert.equal(position.ticketNumber, reserved.ticketNumber);
      const cancelled = await client.call("cancelAppointment", {reservationId: reserved.reservationId});
      assert.equal(cancelled.status, "cancelled");
      assert.equal(await client.call("getMyAppointmentQueue", {}), null);
      assert.equal((await client.call("getMyAppointment", {})).status, "cancelled");
      await assert.rejects(client.call("getDepartmentAppointmentQueue", {slotId}),
        {code: "functions/permission-denied"});
    });
    const bookingA = await book(a, appA.applicationId);
    const bookingB = await book(b, appB.applicationId);
    assert.equal(bookingA.ticketNumber, 1);
    assert.equal(bookingB.ticketNumber, 2);
    const before = (await slotRef.get()).data();
    const appRef = db.collection("applications").doc(appA.applicationId);
    const appBefore = (await appRef.get()).data();
    const queue = (user) => call("getDepartmentAppointmentQueue", user, {slotId});
    const advance = (user, expectedRevision = 0) => call(
      "advanceAppointmentQueue", user, {slotId, expectedRevision}
    );
    const scheduled = success(await queue(officer));
    assert.equal(scheduled.phase, "scheduled");
    assert.equal(scheduled.revision, 0);
    const mine = success(await call("getMyAppointmentQueue", a, {}));
    assert.equal(mine.status, "scheduled");
    assert.equal(mine.ticketNumber, 1);
    assert.equal(mine.nominalMinutesUntilCall, null);
    assert.equal("ticketNumbers" in mine, false);
    assert.equal(success(await call("getMyAppointmentQueue", c, {})), null);
    denied(await queue(null), 401, "UNAUTHENTICATED");
    for (const user of [a, otherOfficer, admin]) {
      denied(await queue(user), 403, "PERMISSION_DENIED");
      denied(await advance(user), 403, "PERMISSION_DENIED");
    }
    denied(await advance(officer), 400, "FAILED_PRECONDITION");
    denied(await call("advanceAppointmentQueue", officer, {
      slotId, expectedRevision: 0, nowMs: slot.startsAtMs
    }), 400, "INVALID_ARGUMENT");
    assert.equal((await queueRef.get()).exists, false);
    console.log("PASS: Queue HTTP authorization and opening-time restrictions.");
    await withSdk(officer, async client => {
      assert.equal(client.getSession().role, "officer");
      const result = await client.call("getDepartmentAppointmentQueue", {slotId});
      assert.equal(result.phase, "scheduled");
      assert.equal(result.revision, 0);
      await assert.rejects(client.call("advanceAppointmentQueue", {slotId, expectedRevision: 0}),
        {code: "functions/failed-precondition"});
      await assert.rejects(client.call("listAppointmentSlots", {}), {code: "functions/permission-denied"});
    });
    console.log("PASS: Real shared Firebase SDK Smart Access workflow.");

    // In-process callable handlers with a test-owned clock. No public
    // endpoint accepts this value. Firebase Auth time remains unchanged.
    let clock = slot.startsAtMs + 1;
    const handlers = createAppointmentQueueCallables(() => clock);
    const invoke = async (name, user, data) => {
      assert.equal(typeof handlers[name].run, "function");
      const headers = new Map();
      const result = await handlers[name].run({
        data,
        auth: {uid: user.uid},
        rawRequest: {
          headers: {authorization: "Bearer " + user.token},
          res: {setHeader: (key, value) => headers.set(key, value)}
        }
      });
      assert.equal(headers.get("Cache-Control"), "no-store");
      return result;
    };
    const next = (user, expectedRevision) => invoke(
      "advanceAppointmentQueue", user, {slotId, expectedRevision}
    );
    const view = user => invoke("getMyAppointmentQueue", user, {});
    const open = await invoke("getDepartmentAppointmentQueue", officer, {slotId});
    assert.equal(open.phase, "open");
    assert.equal(open.revision, 0);
    assert.equal((await view(b)).ticketsAhead, 1);
    await assert.rejects(next(otherOfficer, 0), {code: "permission-denied"});
    console.log("QUEUE_TEST_BEGIN concurrent-advance");
    const races = await Promise.allSettled([next(officer, 0), next(officer, 0)]);
    console.log("QUEUE_TEST_END concurrent-advance");
    assert.equal(races.filter(r => r.status === "fulfilled").length, 1);
    const rejected = races.find(r => r.status === "rejected");
    assert.equal(rejected.reason.code, "failed-precondition");
    assert.equal((await queueRef.get()).data().revision, 1);
    assert.equal((await view(a)).status, "called");
    assert.equal((await view(b)).nominalMinutesUntilCall, 8);
    const second = await next(officer, 1);
    assert.equal(second.nowCallingTicketNumber, 2);
    assert.equal((await view(a)).status, "previously_called");
    assert.equal((await view(b)).status, "called");
    await assert.rejects(next(officer, 2), {code: "failed-precondition"});
    assert.equal(second.manualVerificationRequired, true);
    assert.equal(second.officialApprovalGranted, false);
    assert.deepEqual((await slotRef.get()).data(), before);
    assert.deepEqual((await appRef.get()).data(), appBefore);
    assert.equal((await db.collection("applicationReviews").doc(appA.applicationId).get()).exists, false);
    console.log("PASS: Clock-injected queue transactions preserve FIFO, revision and inspection boundaries.");

    // Verify the new queue collection remains denied to all client roles.
    const {initializeTestEnvironment, assertFails} = require("@firebase/rules-unit-testing");
    const {doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc} = require("firebase/firestore");
    console.log("QUEUE_TEST_BEGIN direct-rules");
    const environment = await initializeTestEnvironment({projectId: PROJECT,
      firestore: {host: "127.0.0.1", port: 8080}});
    const queueBefore = (await queueRef.get()).data();
    try {
      for (const context of [environment.unauthenticatedContext(),
        environment.authenticatedContext(a.uid),
        environment.authenticatedContext(c.uid),
        environment.authenticatedContext(officer.uid, {role: "officer", authorizationVersion: 1}),
        environment.authenticatedContext(admin.uid, {role: "admin", authorizationVersion: 1})]) {
        const target = doc(context.firestore(), queueRef.path);
        await assertFails(getDoc(target));
        await assertFails(getDocs(target.parent));
        await assertFails(setDoc(doc(target.parent, randomUUID()), {revision: 0}));
        await assertFails(updateDoc(target, {revision: 0}));
        await assertFails(deleteDoc(target));
      }
    } finally {
      await environment.cleanup();
    }
    assert.deepEqual((await queueRef.get()).data(), queueBefore);
    console.log("QUEUE_TEST_END direct-rules");
    console.log("PASS: 25 direct queue access checks denied.");
    await auth.updateUser(officer.uid, {disabled: true});
    try {
      denied(await queue(officer), 401, "UNAUTHENTICATED");
      await assert.rejects(next(officer, 2), {code: "unauthenticated"});
    } finally {
      await auth.updateUser(officer.uid, {disabled: false});
    }
    clock = slot.endsAtMs;
    assert.equal(await view(a), null);
    await assert.rejects(next(officer, 2), {code: "failed-precondition"});
    assert.deepEqual((await queueRef.get()).data(), queueBefore);
    console.log("PASS: Disabled officer and expired queue access denied.");
    console.log("PASS: COMPLETE SMART ACCESS QUEUE ACCEPTANCE");
  });
