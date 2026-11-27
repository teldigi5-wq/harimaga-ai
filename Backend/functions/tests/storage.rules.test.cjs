"use strict";

const {test, before, after} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {randomUUID, createHash} = require("node:crypto");

const PROJECT_ID = "demo-harimaga-ai";
const BUCKET_NAME = PROJECT_ID + ".appspot.com";

assert.equal(
  process.env.HARIMAGA_TEST_PROJECT,
  PROJECT_ID,
  "Dedicated demo project required."
);

assert.ok(
  ["127.0.0.1:9199", "localhost:9199"].includes(
    process.env.FIREBASE_STORAGE_EMULATOR_HOST
  ),
  "Local Storage Emulator required."
);

if (process.env.STORAGE_EMULATOR_HOST) {
  assert.ok(
    [
      "127.0.0.1:9199",
      "localhost:9199",
      "http://127.0.0.1:9199",
      "http://localhost:9199"
    ].includes(process.env.STORAGE_EMULATOR_HOST),
    "Unexpected Storage endpoint."
  );
}

const {
  initializeTestEnvironment,
  assertFails
} = require("@firebase/rules-unit-testing");

const {
  initializeApp,
  deleteApp,
  getApps
} = require("firebase-admin/app");

const {getStorage} = require("firebase-admin/storage");
const {getBytes} = require("firebase/storage");
const sharp = require("sharp");

const {
  sanitizeDocumentImage
} = require("../lib/documents/imageSanitization");

assert.equal(getApps().length, 0);

const runId = randomUUID();
const prefix = "security-tests/" + runId;

const ownerUid = "owner-" + runId;
const otherUid = "other-" + runId;

const objectPath = prefix + "/document.jpg";

let environment;
let adminApp;
let bucket;
let fixture;
let expectedHash;

const cleanupPaths = new Set([objectPath]);

const sha256 = content => createHash("sha256")
  .update(content)
  .digest("hex");

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    storage: {
      host: "127.0.0.1",
      port: 9199,
      rules: fs.readFileSync(
        path.resolve(__dirname, "../../storage.rules"),
        "utf8"
      )
    }
  });

  adminApp = initializeApp({
    projectId: PROJECT_ID,
    storageBucket: BUCKET_NAME
  });

  bucket = getStorage(adminApp).bucket(BUCKET_NAME);

  assert.equal(bucket.name, BUCKET_NAME);

  // Synthetic image containing no personal information.
  const input = await sharp({
    create: {
      width: 32,
      height: 32,
      channels: 3,
      background: "#315d82"
    }
  }).png().toBuffer();

  const sanitized = await sanitizeDocumentImage(
    input,
    "image/png"
  );

  assert.equal(sanitized.mimeType, "image/jpeg");
  assert.equal(sanitized.sizeBytes, sanitized.content.length);

  fixture = Buffer.from(sanitized.content);
  expectedHash = sha256(fixture);

  await bucket.file(objectPath).save(fixture, {
    resumable: false,
    metadata: {
      contentType: "image/jpeg",
      cacheControl: "private, no-store"
    }
  });
});

after(async () => {
  const failures = [];

  if (bucket) {
    for (const key of cleanupPaths) {
      try {
        await bucket.file(key).delete({
          ignoreNotFound: true
        });
      } catch (error) {
        failures.push(error);
      }
    }
  }

  if (environment) {
    try {
      await environment.cleanup();
    } catch (error) {
      failures.push(error);
    }
  }

  if (adminApp) {
    try {
      await deleteApp(adminApp);
    } catch (error) {
      failures.push(error);
    }
  }

  if (failures.length > 0) {
    throw new AggregateError(
      failures,
      "Storage test cleanup failed."
    );
  }
});

test("Storage Admin SDK: sanitized upload and byte integrity", async () => {
  const [exists] = await bucket.file(objectPath).exists();

  assert.equal(exists, true);

  const [downloaded] = await bucket.file(objectPath).download();

  assert.deepEqual(downloaded, fixture);
  assert.equal(sha256(downloaded), expectedHash);
});

test("Storage Admin SDK: trusted object metadata", async () => {
  const [metadata] = await bucket.file(objectPath).getMetadata();

  assert.equal(metadata.contentType, "image/jpeg");
  assert.equal(Number(metadata.size), fixture.length);
  assert.equal(metadata.cacheControl, "private, no-store");
});

const actors = [
  {
    name: "anonymous",
    context: () => environment.unauthenticatedContext()
  },
  {
    name: "owner-citizen",
    context: () => environment.authenticatedContext(
      ownerUid,
      {role: "citizen"}
    )
  },
  {
    name: "other-citizen",
    context: () => environment.authenticatedContext(
      otherUid,
      {role: "citizen"}
    )
  },
  {
    name: "officer",
    context: () => environment.authenticatedContext(
      "officer-" + runId,
      {
        role: "officer",
        authorizationVersion: 1
      }
    )
  },
  {
    name: "administrator",
    context: () => environment.authenticatedContext(
      "admin-" + runId,
      {
        role: "admin",
        authorizationVersion: 1
      }
    )
  }
];

for (const actor of actors) {
  test(
    "Storage rules: deny all direct operations for " + actor.name,
    async () => {
      const storage = actor.context().storage(
        "gs://" + BUCKET_NAME
      );

      storage.setMaxOperationRetryTime(10000);
      storage.setMaxUploadRetryTime(10000);

      const existing = storage.ref(objectPath);

      const newPath = prefix + "/" + actor.name + "-new.jpg";

      cleanupPaths.add(newPath);

      const incoming = storage.ref(newPath);

      await assertFails(
        getBytes(existing, 1024 * 1024)
      );

      await assertFails(
        existing.getMetadata()
      );

      await assertFails(
        existing.getDownloadURL()
      );

      await assertFails(
        incoming.put(new Uint8Array(fixture), {
          contentType: "image/jpeg"
        })
      );

      await assertFails(
        existing.put(new Uint8Array(fixture), {
          contentType: "image/jpeg"
        })
      );

      await assertFails(
        existing.updateMetadata({
          cacheControl: "public, max-age=3600"
        })
      );

      await assertFails(
        storage.ref(prefix).listAll()
      );

      await assertFails(
        existing.delete()
      );

      const [unexpectedObject] = await bucket.file(newPath).exists();

      assert.equal(unexpectedObject, false);

      console.log(
        "PASS: Eight direct operations denied for " + actor.name
      );
    }
  );
}

test("Storage Admin SDK: denied requests preserve stored document", async () => {
  const [downloaded] = await bucket.file(objectPath).download();
  const [metadata] = await bucket.file(objectPath).getMetadata();

  assert.deepEqual(downloaded, fixture);
  assert.equal(sha256(downloaded), expectedHash);
  assert.equal(metadata.cacheControl, "private, no-store");
  assert.equal(metadata.contentType, "image/jpeg");
});

test("Storage Admin SDK: trusted document deletion", async () => {
  await bucket.file(objectPath).delete();

  const [exists] = await bucket.file(objectPath).exists();

  assert.equal(exists, false);
});
