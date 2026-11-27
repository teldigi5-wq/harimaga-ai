"use strict";

const {test, before, after} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {DatabaseSync} = require("node:sqlite");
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

process.env.FUNCTIONS_EMULATOR = "true";
process.env.GCLOUD_PROJECT = PROJECT;

const {
  initializeApp,
  deleteApp,
  getApps
} = require("firebase-admin/app");

const {getAuth} = require("firebase-admin/auth");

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

assert.equal(getApps().length, 0);

const app = initializeApp({projectId: PROJECT});
const auth = getAuth(app);

const {db} = require("../lib/config/firebase");
const sharp = require("sharp");

const {
  createCitizenDocumentAccess
} = require("../lib/storage/citizenDocumentAccess");

const {
  createDocumentMetadataRepository
} = require("../lib/storage/documentMetadataRepository");

const {
  createSqlitePrivateDocumentStorage
} = require("../lib/storage/sqlitePrivateDocumentStorage");

const {
  verifyDocumentIntegrity
} = require("../lib/storage/documentIntegrity");

const sqlite = new DatabaseSync(":memory:");
const storage = createSqlitePrivateDocumentStorage(sqlite);
const access = createCitizenDocumentAccess(storage);

const repository =
  createDocumentMetadataRepository(db);

const users = new Set();
const refs = new Map();

const track = ref => {
  refs.set(ref.path, ref);
  return ref;
};

const context = Object.freeze({
  serviceId: "passport_service",
  categoryId: "new_passport",
  documentTypeId: "national_identity_card",
  declaredDocumentType: "national_identity_card",
  configurationVersion: "prototype-v1"
});

const denied = {code: "permission-denied"};
const unauthenticated = {code: "unauthenticated"};

let payload;
let rulesEnvironment;

const rowCount = () => sqlite.prepare(`
  SELECT COUNT(*) AS total
  FROM private_document_objects
`).get().total;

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

const seedStaff = async (uid, role, active = true) => {
  const collection = role === "officer" ?
    "officers" :
    "administrators";

  const reference = track(
    db.collection(collection).doc(uid)
  );

  await reference.set({
    role,
    active,
    departmentId: role === "officer" ?
      "department_immigration_emigration" :
      null,
    authorizationVersion: 1
  });

  return reference;
};

const makeUser = async (role = "citizen") => {
  const uid = "document-rbac-" + randomUUID();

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

    await seedStaff(uid, role);
  }

  return {
    ...user,
    token: await signIn(user)
  };
};

const requestFor = user => ({
  auth: {
    uid: user.uid
  },
  rawRequest: {
    headers: {
      authorization: "Bearer " + user.token
    }
  },
  data: {}
});

const anonymous = {
  rawRequest: {headers: {}},
  data: {}
};

const allocateTestDocument = uid => {
  const documentId = randomUUID();

  const seriesRef = track(
    repository.seriesReference(uid, documentId)
  );

  for (let version = 1; version <= 3; version++) {
    track(repository.versionReference(
      uid, documentId, version
    ));
  }

  return {documentId, seriesRef};
};

const persist = (
  user,
  documentId,
  mode = "create",
  service = access
) => service.persistOwnDocument(
  requestFor(user),
  documentId,
  context,
  payload,
  mode
);

const upload = async user => {
  const target = allocateTestDocument(user.uid);

  const ready = await persist(
    user,
    target.documentId
  );

  return {...target, ready};
};

before(async () => {
  const png = await sharp({
    create: {
      width: 64,
      height: 48,
      channels: 3,
      background: "#315d82"
    }
  }).png().toBuffer();

  payload = Object.freeze({
    documentType: "national_identity_card",
    mimeType: "image/png",
    contentBase64: png.toString("base64")
  });

  rulesEnvironment = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: {
      host: "127.0.0.1",
      port: 8080
    }
  });
});

after(async () => {
  try {
    if (rulesEnvironment) {
      await rulesEnvironment.cleanup();
    }

    if (refs.size) {
      const batch = db.batch();

      for (const ref of refs.values()) {
        batch.delete(ref);
      }

      await batch.commit();
    }

    for (const uid of users) {
      try {
        await auth.deleteUser(uid);
      } catch (error) {
        if (error.code !== "auth/user-not-found") {
          throw error;
        }
      }
    }

    assert.equal(
      sqlite.prepare("PRAGMA integrity_check")
        .get().integrity_check,
      "ok"
    );
  } finally {
    try {
      sqlite.close();
    } finally {
      await deleteApp(app);
    }
  }
});

// 01

test("owner can upload read and replace own document",
  async () => {
    const user = await makeUser();
    const target = await upload(user);

    assert.equal(target.ready.ownerUid, user.uid);
    assert.equal(target.ready.version, 1);

    const first = await access.readOwnDocument(
      requestFor(user),
      target.documentId,
      1
    );

    assert.deepEqual(
      first.metadata,
      target.ready
    );

    assert.equal(
      verifyDocumentIntegrity(
        first.content,
        target.ready.contentSha256,
        target.ready.sizeBytes
      ),
      true
    );

    const replacement = await persist(
      user,
      target.documentId,
      "append"
    );

    assert.equal(replacement.version, 2);

    assert.equal(
      (await target.seriesRef.get())
        .data().currentReadyVersion,
      2
    );
  }
);

// 02

test("another citizen cannot read or replace owner document",
  async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const target = await upload(owner);

    const otherRef = track(
      repository.seriesReference(
        other.uid,
        target.documentId
      )
    );

    const beforeSeries =
      (await target.seriesRef.get()).data();

    const beforeCount = rowCount();

    await assert.rejects(
      () => access.readOwnDocument(
        requestFor(other),
        target.documentId,
        1
      ),
      {code: "not-found"}
    );

    await assert.rejects(
      () => persist(
        other,
        target.documentId,
        "append"
      ),
      {code: "not-found"}
    );

    assert.equal((await otherRef.get()).exists, false);
    assert.equal(rowCount(), beforeCount);

    assert.deepEqual(
      (await target.seriesRef.get()).data(),
      beforeSeries
    );
  }
);

// 03

test("anonymous callers cannot upload or retrieve documents",
  async () => {
    const documentId = randomUUID();
    const count = rowCount();

    await assert.rejects(
      () => access.persistOwnDocument(
        anonymous,
        documentId,
        context,
        payload,
        "create"
      ),
      unauthenticated
    );

    await assert.rejects(
      () => access.readOwnDocument(
        anonymous,
        documentId,
        1
      ),
      unauthenticated
    );

    assert.equal(rowCount(), count);
  }
);

// 04

test("forged caller UID and invalid identity token are rejected",
  async () => {
    const user = await makeUser();
    const other = await makeUser();
    const target = await upload(user);

    const forged = requestFor(user);
    forged.auth.uid = other.uid;

    const invalidToken = requestFor(user);

    invalidToken.rawRequest.headers.authorization =
      "Bearer invalid-synthetic-token";

    for (const request of [forged, invalidToken]) {
      await assert.rejects(
        () => access.readOwnDocument(
          request,
          target.documentId,
          1
        ),
        unauthenticated
      );
    }
  }
);

// 05 and 06

for (const role of ["officer", "admin"]) {
  test(`${role} cannot use citizen document access`,
    async () => {
      const staff = await makeUser(role);

      const target = allocateTestDocument(staff.uid);
      const count = rowCount();

      await assert.rejects(
        () => persist(staff, target.documentId),
        denied
      );

      await assert.rejects(
        () => access.readOwnDocument(
          requestFor(staff),
          target.documentId,
          1
        ),
        denied
      );

      assert.equal(rowCount(), count);
      assert.equal(
        (await target.seriesRef.get()).exists,
        false
      );
    }
  );
}

// 07

test("citizen token cannot bypass existing staff authorization record",
  async () => {
    const user = await makeUser();
    const target = await upload(user);

    await seedStaff(user.uid, "officer", false);

    const count = rowCount();

    await assert.rejects(
      () => persist(
        user,
        target.documentId,
        "append"
      ),
      denied
    );

    await assert.rejects(
      () => access.readOwnDocument(
        requestFor(user),
        target.documentId,
        1
      ),
      denied
    );

    assert.equal(rowCount(), count);
  }
);

// 08

test("disabled citizen cannot retrieve or replace documents",
  async () => {
    const user = await makeUser();
    const target = await upload(user);

    await auth.updateUser(user.uid, {
      disabled: true
    });

    await assert.rejects(
      () => access.readOwnDocument(
        requestFor(user),
        target.documentId,
        1
      ),
      unauthenticated
    );

    await assert.rejects(
      () => persist(
        user,
        target.documentId,
        "append"
      ),
      unauthenticated
    );
  }
);

// 09

test("revoked citizen session denied and fresh session accepted",
  async () => {
    const user = await makeUser();
    const target = await upload(user);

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

    await assert.rejects(
      () => access.readOwnDocument(
        requestFor(user),
        target.documentId,
        1
      ),
      unauthenticated
    );

    const fresh = {
      ...user,
      token: await signIn(user)
    };

    const result = await access.readOwnDocument(
      requestFor(fresh),
      target.documentId,
      1
    );

    assert.deepEqual(
      result.metadata,
      target.ready
    );
  }
);

// 10

test("authorization change after binary write blocks finalization",
  async () => {
    const user = await makeUser();
    const target = allocateTestDocument(user.uid);

    const changingStorage = Object.freeze({
      ...storage,

      createObject: async (pending, content) => {
        const result = await storage.createObject(
          pending,
          content
        );

        await seedStaff(user.uid, "officer", false);

        return result;
      }
    });

    const restrictedAccess =
      createCitizenDocumentAccess(changingStorage);

    await assert.rejects(
      () => persist(
        user,
        target.documentId,
        "create",
        restrictedAccess
      ),
      denied
    );

    const series = await repository.readSeries(
      user.uid,
      target.documentId
    );

    assert.equal(series.currentReadyVersion, null);
    assert.equal(series.nextVersion, 2);

    const pending = await repository.readVersion(
      series,
      1
    );

    assert.equal(pending.status, "pending");
    assert.ok(await storage.inspectObject(pending));

    // The unpublished object remains recoverable.
    await assert.rejects(
      () => access.readOwnDocument(
        requestFor(user),
        target.documentId,
        1
      ),
      denied
    );
  }
);

// 11

test("identity disabled during binary read prevents disclosure",
  async () => {
    const user = await makeUser();
    const target = await upload(user);

    const changingStorage = Object.freeze({
      ...storage,

      readVerifiedObject: async metadata => {
        const content =
          await storage.readVerifiedObject(metadata);

        await auth.updateUser(user.uid, {
          disabled: true
        });

        return content;
      }
    });

    const restrictedAccess =
      createCitizenDocumentAccess(changingStorage);

    await assert.rejects(
      () => restrictedAccess.readOwnDocument(
        requestFor(user),
        target.documentId,
        1
      ),
      unauthenticated
    );
  }
);

// 12

test("corrupted provider content cannot be disclosed",
  async () => {
    const user = await makeUser();
    const target = await upload(user);

    const corruptStorage = Object.freeze({
      ...storage,

      readVerifiedObject: async metadata => {
        const content =
          await storage.readVerifiedObject(metadata);

        content[content.length - 1] ^= 0xff;

        return content;
      }
    });

    const restrictedAccess =
      createCitizenDocumentAccess(corruptStorage);

    await assert.rejects(
      () => restrictedAccess.readOwnDocument(
        requestFor(user),
        target.documentId,
        1
      ),
      {code: "data-loss"}
    );

    const original = await access.readOwnDocument(
      requestFor(user),
      target.documentId,
      1
    );

    assert.deepEqual(
      original.metadata,
      target.ready
    );
  }
);

// 13

test("Firestore rules deny all direct document metadata access",
  async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const officer = await makeUser("officer");
    const admin = await makeUser("admin");

    const target = await upload(owner);

    const versionRef = repository.versionReference(
      owner.uid,
      target.documentId,
      1
    );

    const claimRef = track(
      versionRef.collection("recovery").doc("claim")
    );

    await claimRef.set({syntheticFixture: true});

    const clients = [
      rulesEnvironment.unauthenticatedContext(),
      rulesEnvironment.authenticatedContext(owner.uid),
      rulesEnvironment.authenticatedContext(other.uid),
      rulesEnvironment.authenticatedContext(
        officer.uid,
        {
          role: "officer",
          authorizationVersion: 1
        }
      ),
      rulesEnvironment.authenticatedContext(
        admin.uid,
        {
          role: "admin",
          authorizationVersion: 1
        }
      )
    ];

    let checks = 0;

    for (const reference of [
      target.seriesRef,
      versionRef,
      claimRef
    ]) {
      const original = (await reference.get()).data();

      const missingRef = track(
        reference.parent.doc(randomUUID())
      );

      for (const client of clients) {
        const firestore = client.firestore();

        const clientRef = doc(
          firestore,
          reference.path
        );

        const clientMissing = doc(
          firestore,
          missingRef.path
        );

        await assertFails(getDoc(clientRef));

        await assertFails(
          setDoc(clientMissing, {injected: true})
        );

        await assertFails(
          updateDoc(clientRef, {injected: true})
        );

        await assertFails(deleteDoc(clientRef));

        checks += 4;
      }

      assert.deepEqual(
        (await reference.get()).data(),
        original
      );

      assert.equal(
        (await missingRef.get()).exists,
        false
      );
    }

    assert.equal(checks, 60);

    console.log(
      "PASS: 60 direct Firestore document operations denied."
    );
  }
);

// 14

test("document authorization fails closed outside local environment",
  async () => {
    const user = await makeUser();
    const target = await upload(user);
    const count = rowCount();

    process.env.GCLOUD_PROJECT = "harimaga-ai-2026";

    try {
      await assert.rejects(
        () => persist(
          user,
          target.documentId,
          "append"
        ),
        {code: "failed-precondition"}
      );

      await assert.rejects(
        () => access.readOwnDocument(
          requestFor(user),
          target.documentId,
          1
        ),
        {code: "failed-precondition"}
      );
    } finally {
      process.env.GCLOUD_PROJECT = PROJECT;
    }

    assert.equal(rowCount(), count);

    assert.equal(
      (await target.seriesRef.get()).data().nextVersion,
      2
    );
  }
);
