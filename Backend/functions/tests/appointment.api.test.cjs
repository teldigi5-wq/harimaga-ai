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
  const uid = "appointment-api-" + randomUUID();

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
    "cancelAppointment"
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

        await reference.delete();
      }
    }

    for (const uid of users) {
      assert.ok(uid.startsWith("appointment-api-"));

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


test("secure appointment API end-to-end acceptance",
  {timeout: 360000},
  async () => {
    const citizens = [];

    // Create five real authenticated synthetic citizens,
    // each with a backend-submitted passport application.

    for (let i = 0; i < 5; i++) {
      const user = await makeUser();

      const application = success(
        await submit(
          user,
          request(await makePair(user))
        )
      );

      assert.equal(
        application.status,
        "submitted_for_review"
      );

      citizens.push({
        user,
        applicationId: application.applicationId
      });
    }

    const officer = await makeUser("officer");
    const admin = await makeUser("admin");

    const first = citizens[0];

    const listing = success(
      await call(
        "listAppointmentSlots",
        first.user,
        {}
      )
    );

    assert.equal(listing.prototype, true);

    const slots = listing.items.filter(slot =>
      slot.startsAtMs > Date.now() + 3600000 &&
      slot.remainingCapacity === 4
    );

    assert.ok(slots.length >= 2);

    const selected = slots[0];
    const alternative = slots[1];

    for (const slot of [selected, alternative]) {
      const snapshot = await db
        .collection("appointmentSlots")
        .doc(slot.slotId).get();

      // Only fresh synthetic slots may be used.
      assert.equal(snapshot.exists, false);

      testSlots.add(slot.slotId);
    }

    const reserveData = (
      citizen,
      slotId = selected.slotId,
      key = randomUUID()
    ) => ({
      applicationId: citizen.applicationId,
      slotId,
      idempotencyKey: key
    });

    const reserve = (citizen, data) =>
      call(
        "reserveAppointment",
        citizen.user,
        data
      );

    const getBooking = citizen =>
      call("getMyAppointment", citizen.user, {});

    const cancel = (citizen, reservationId) =>
      call(
        "cancelAppointment",
        citizen.user,
        {reservationId}
      );

    const requirePrivate = response => {
      const result = success(response);

      assert.ok(
        response.cacheControl?.includes("no-store")
      );

      return result;
    };

    const validatePublic = booking => {
      assert.equal(booking.prototype, true);
      assert.equal(
        booking.manualVerificationRequired,
        true
      );
      assert.equal(
        booking.officialApprovalGranted,
        false
      );

      for (const forbidden of [
        "ownerUid",
        "idempotencyKey",
        "contentBase64",
        "contentSha256",
        "authorizationVersion"
      ]) {
        assert.equal(
          Object.hasOwn(booking, forbidden),
          false
        );
      }
    };

    // 01: Authentication and role restrictions.

    denied(
      await call("listAppointmentSlots", null, {}),
      401,
      "UNAUTHENTICATED"
    );

    for (const user of [officer, admin]) {
      denied(
        await call("reserveAppointment", user, {
          ...reserveData(first)
        }),
        403,
        "PERMISSION_DENIED"
      );
    }

    denied(
      await reserve(first, {
        ...reserveData(first),
        ownerUid: citizens[1].user.uid
      }),
      400,
      "INVALID_ARGUMENT"
    );

    assert.equal(
      requirePrivate(await getBooking(first)),
      null
    );

    console.log(
      "PASS: Appointment authentication and role restrictions."
    );

    // 02: Application ownership.

    denied(
      await reserve(first, {
        ...reserveData(first),
        applicationId: citizens[1].applicationId
      }),
      404,
      "NOT_FOUND"
    );

    denied(
      await reserve(first, {
        ...reserveData(first),
        applicationId: randomUUID()
      }),
      404,
      "NOT_FOUND"
    );

    denied(
      await reserve(first, {
        ...reserveData(first),
        slotId: "demo-passport-" + (Date.now() - 86400000)
      }),
      400,
      "FAILED_PRECONDITION"
    );

    console.log(
      "PASS: Foreign, missing and expired appointment inputs denied."
    );

    // 03: Five concurrent attempts for four places.

    const attempts = citizens.map(citizen => ({
      citizen,
      data: reserveData(citizen)
    }));

    const responses = await Promise.all(
      attempts.map(attempt =>
        reserve(attempt.citizen, attempt.data)
      )
    );

    const winners = [];
    const losers = [];

    responses.forEach((response, index) => {
      if (response.status === 200) {
        const booking = requirePrivate(response);

        validatePublic(booking);

        winners.push({
          ...attempts[index],
          booking
        });
      } else {
        denied(
          response,
          429,
          "RESOURCE_EXHAUSTED"
        );

        losers.push(attempts[index]);
      }
    });

    assert.equal(winners.length, 4);
    assert.equal(losers.length, 1);

    assert.deepEqual(
      winners.map(item =>
        item.booking.ticketNumber
      ).sort((a, b) => a - b),
      [1, 2, 3, 4]
    );

    const slotRef = db
      .collection("appointmentSlots")
      .doc(selected.slotId);

    const full = (await slotRef.get()).data();

    assert.equal(full.tickets.length, 4);
    assert.equal(full.nextTicketNumber, 5);

    assert.deepEqual(
      full.tickets.map(ticket =>
        ticket.reservationId
      ).sort(),
      winners.map(item =>
        item.booking.reservationId
      ).sort()
    );

    assert.equal(
      requirePrivate(
        await getBooking(losers[0].citizen)
      ),
      null
    );

    console.log(
      "PASS: Five concurrent requests produced exactly four reservations."
    );

    // 04: Same-key replay and booking hoarding.

    const winner = winners[0];
    const loser = losers[0];

    const replay = requirePrivate(
      await reserve(winner.citizen, winner.data)
    );

    assert.deepEqual(replay, winner.booking);

    denied(
      await reserve(winner.citizen, {
        ...winner.data,
        slotId: alternative.slotId
      }),
      400,
      "FAILED_PRECONDITION"
    );

    denied(
      await reserve(
        winner.citizen,
        reserveData(
          winner.citizen,
          alternative.slotId
        )
      ),
      400,
      "FAILED_PRECONDITION"
    );

    assert.deepEqual(
      (await slotRef.get()).data(),
      full
    );

    console.log(
      "PASS: Idempotency and one-active-booking limit verified."
    );

    // 05: Foreign cancellation cannot release capacity.

    denied(
      await cancel(
        loser.citizen,
        winner.booking.reservationId
      ),
      404,
      "NOT_FOUND"
    );

    assert.deepEqual(
      (await slotRef.get()).data(),
      full
    );

    // Authorized cancellation releases one place.

    const cancelled = requirePrivate(
      await cancel(
        winner.citizen,
        winner.booking.reservationId
      )
    );

    validatePublic(cancelled);
    assert.equal(cancelled.status, "cancelled");

    assert.deepEqual(
      requirePrivate(
        await cancel(
          winner.citizen,
          winner.booking.reservationId
        )
      ),
      cancelled
    );

    assert.equal(
      (await slotRef.get()).data().tickets.length,
      3
    );

    console.log(
      "PASS: Ownership-bound and idempotent cancellation."
    );

    // 06: Same citizen submits two different booking keys.

    const racingRequests = [
      reserveData(loser.citizen),
      reserveData(loser.citizen)
    ];

    const racingResponses = await Promise.all(
      racingRequests.map(data =>
        reserve(loser.citizen, data)
      )
    );

    const successful = racingResponses.filter(
      response => response.status === 200
    );

    const unsuccessful = racingResponses.filter(
      response => response.status !== 200
    );

    assert.equal(successful.length, 1);
    assert.equal(unsuccessful.length, 1);

    denied(
      unsuccessful[0],
      400,
      "FAILED_PRECONDITION"
    );

    const replacement = requirePrivate(
      successful[0]
    );

    validatePublic(replacement);

    assert.equal(replacement.ticketNumber, 5);

    const filledAgain = (await slotRef.get()).data();

    assert.equal(filledAgain.tickets.length, 4);
    assert.equal(filledAgain.nextTicketNumber, 6);

    console.log(
      "PASS: Concurrent duplicate bookings blocked; ticket numbers not reused."
    );

    // 07: Cancelled booking replay cannot resurrect it.

    assert.deepEqual(
      requirePrivate(
        await reserve(winner.citizen, winner.data)
      ),
      cancelled
    );

    const newBooking = requirePrivate(
      await reserve(
        winner.citizen,
        reserveData(
          winner.citizen,
          alternative.slotId
        )
      )
    );

    assert.notEqual(
      newBooking.reservationId,
      winner.booking.reservationId
    );

    denied(
      await reserve(winner.citizen, winner.data),
      400,
      "FAILED_PRECONDITION"
    );

    denied(
      await cancel(
        winner.citizen,
        winner.booking.reservationId
      ),
      404,
      "NOT_FOUND"
    );

    console.log(
      "PASS: Stale reservation and cancellation replays denied."
    );

    // 08: Direct Firestore access is prohibited,
    // including for the booking owner and staff.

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

    const owner = winner.citizen.user;

    const bookingRef = db
      .collection("appointmentBookings").doc(owner.uid);

    const targets = [
      bookingRef,
      slotRef,
      bookingRef.collection("requests")
        .doc(winner.data.idempotencyKey),
      db.collection("appointmentApiRateLimits")
        .doc(owner.uid)
    ];

    const environment = await initializeTestEnvironment({
      projectId: PROJECT,
      firestore: {
        host: "127.0.0.1",
        port: 8080
      }
    });

    try {
      const contexts = [
        environment.unauthenticatedContext(),
        environment.authenticatedContext(owner.uid),
        environment.authenticatedContext(
          loser.citizen.user.uid
        ),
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
        targets.map(async target =>
          (await target.get()).data()
        )
      );

      let checks = 0;

      for (const context of contexts) {
        const firestore = context.firestore();

        for (const target of targets) {
          const existing = doc(
            firestore,
            target.path
          );

          await assertFails(getDoc(existing));
          await assertFails(getDocs(existing.parent));

          await assertFails(setDoc(
            doc(existing.parent, randomUUID()),
            {injected: true}
          ));

          await assertFails(updateDoc(
            existing,
            {officialApprovalGranted: true}
          ));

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
        "PASS: 100 direct appointment access checks denied."
      );
    } finally {
      await environment.cleanup();
    }

    // 09: Disabled accounts cannot retrieve bookings.

    await auth.updateUser(owner.uid, {
      disabled: true
    });

    try {
      const response = await call(
        "getMyAppointment",
        owner,
        {}
      );

      denied(response, 401, "UNAUTHENTICATED");
    } finally {
      await auth.updateUser(owner.uid, {
        disabled: false
      });
    }

    console.log(
      "PASS: Disabled-account appointment access denied."
    );

    console.log(
      "PASS: COMPLETE SMART ACCESS API ACCEPTANCE"
    );
  }
);
