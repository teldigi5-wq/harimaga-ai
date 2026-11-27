"use strict";

if (
  process.env.CI ||
  process.env.GITHUB_ACTIONS ||
  process.env.RUN_GEMINI_READINESS_LIVE !== "true" ||
  process.env.HARIMAGA_LIVE_READINESS !== "true" ||
  !process.env.GEMINI_API_KEY?.trim() ||
  !/^live-readiness-[0-9a-f-]{36}$/.test(
    process.env.HARIMAGA_LIVE_READINESS_UID ?? ""
  )
) {
  throw new Error("Live readiness execution is not authorized.");
}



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

const makeUser = async (role = "citizen", explicitUid) => {
  const uid = explicitUid ?? ("live-readiness-" + randomUUID());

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
      assert.ok(uid.startsWith("live-readiness-"));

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



// Local synthetic fixture generation only.
// Actual Firebase access remains emulator-restricted.

process.env.FUNCTIONS_EMULATOR = "true";

const {
  makeSyntheticReadinessFixture
} = require("../lib/readiness/syntheticLiveReadiness");

const uploadFixture = async (
  user,
  type,
  conflicting = false
) => {
  const {png, prepared} =
    await makeSyntheticReadinessFixture(
      type,
      conflicting
    );

  const result = success(
    await call("uploadDocument", user, {
      serviceId: "passport_service",
      categoryId: "new_passport",
      documentTypeId: type,
      mimeType: "image/png",
      contentBase64: png.toString("base64"),
      idempotencyKey: randomUUID()
    })
  );

  validateMetadata(result);

  assert.equal(
    result.sizeBytes,
    prepared.metadata.sizeBytes
  );

  return ref(result);
};

const validatePrivacy = result => {
  assert.equal(
    result.manualVerificationRequired,
    true
  );

  assert.equal(
    result.verificationStatus,
    "unverified_prototype"
  );

  const serialized = JSON.stringify(result)
    .toUpperCase();

  for (const forbidden of [
    "SYNTHETIC TEST PERSON",
    "2000-02-29",
    "2000-03-01",
    '"ownerUid"',
    '"contentBase64"',
    '"contentSha256"',
    '"reservationId"',
    '"storageGeneration"'
  ]) {
    assert.equal(
      serialized.includes(forbidden.toUpperCase()),
      false
    );
  }

  assert.equal("approved" in result, false);
  assert.equal("eligible" in result, false);
};

test(
  "Live Gemini readiness callable acceptance",
  {timeout: 180000},
  async () => {
    const owner = await makeUser(
      "citizen",
      process.env.HARIMAGA_LIVE_READINESS_UID
    );

    const other = await makeUser();

    // Ordinary accounts must remain in simulated mode.

    const ordinaryPair = await makePair(other);

    const ordinary = success(
      await assess(other, request(ordinaryPair))
    );

    assert.equal(
      ordinary.consistency.mode,
      "simulated"
    );

    assert.equal(
      ordinary.status,
      "requires_review"
    );

    console.log(
      "PASS: Ordinary accounts remain simulated."
    );

    // The selected account cannot send arbitrary images.

    const arbitraryPair = await makePair(owner);

    denied(
      await assess(owner, request(arbitraryPair)),
      400,
      "FAILED_PRECONDITION"
    );

    console.log(
      "PASS: Nonfixture documents rejected."
    );

    const nic = await uploadFixture(
      owner,
      NIC
    );

    const matchingBirth = await uploadFixture(
      owner,
      BIRTH
    );

    const conflictingBirth = await uploadFixture(
      owner,
      BIRTH,
      true
    );

    // A different citizen must not access these fixtures.

    denied(
      await assess(
        other,
        request([nic, matchingBirth])
      ),
      404,
      "NOT_FOUND"
    );

    console.log(
      "PASS: Cross-account evidence access denied."
    );

    // Live assessment 1: exactly two model requests.

    const matchResponse = await assess(
      owner,
      request([nic, matchingBirth])
    );

    const matching = success(matchResponse);

    assert.match(
      matchResponse.cacheControl ?? "",
      /no-store/i
    );

    assert.equal(
      matching.consistency.mode,
      "advisory"
    );

    assert.equal(
      matching.status,
      "prepared_for_review"
    );

    assert.ok(
      matching.consistency.findings.every(
        item => item.status === "match"
      )
    );

    validatePrivacy(matching);

    console.log(
      "PASS: Live matching readiness verified."
    );

    // Live assessment 2: exactly two model requests.

    const conflictResponse = await assess(
      owner,
      request([nic, conflictingBirth])
    );

    const conflicting = success(conflictResponse);

    assert.match(
      conflictResponse.cacheControl ?? "",
      /no-store/i
    );

    assert.equal(
      conflicting.consistency.mode,
      "advisory"
    );

    assert.equal(
      conflicting.status,
      "requires_correction"
    );

    assert.equal(
      conflicting.consistency.findings.find(
        item => item.field === "dateOfBirth"
      )?.status,
      "discrepancy"
    );

    assert.ok(
      conflicting.nextActions.some(
        item =>
          item.code === "review_birth_date_difference"
      )
    );

    validatePrivacy(conflicting);

    console.log(
      "PASS: Live conflicting readiness verified."
    );

    console.log(
      "PASS: Public response privacy verified."
    );

    console.log(
      "PASS: Manual verification remains mandatory."
    );

    console.log(
      "PASS: LIVE GEMINI READINESS API VERIFIED"
    );
  }
);
