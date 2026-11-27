"use strict";

const {test, before, after} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {randomUUID} = require("node:crypto");
const {DatabaseSync} = require("node:sqlite");
const {Worker} = require("node:worker_threads");
const sharp = require("sharp");

const {
  createSqlitePrivateDocumentStorage
} = require("../lib/storage/sqlitePrivateDocumentStorage");

const {
  openPrivateDocumentDatabase,
  PRIVATE_DATABASE_APPLICATION_ID,
  PRIVATE_DATABASE_SCHEMA_VERSION,
  PRIVATE_DATABASE_FILENAME
} = require("../lib/storage/openPrivateDocumentDatabase");

const {
  prepareDocumentForStorage
} = require("../lib/storage/prepareDocumentForStorage");

const {
  buildDocumentObjectKey
} = require("../lib/storage/documentStorageValidation");

const {
  DOCUMENT_RETENTION_MS
} = require("../lib/storage/documentStorageTypes");

const environment = {
  FUNCTIONS_EMULATOR: "true",
  GCLOUD_PROJECT: "demo-harimaga-ai",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199"
};

const managedKeys = [
  ...Object.keys(environment),
  "GOOGLE_CLOUD_PROJECT",
  "GCP_PROJECT",
  "STORAGE_EMULATOR_HOST",
  "HARIMAGA_PRIVATE_STORAGE_DIR"
];

const previous = new Map(
  managedKeys.map(key => [key, process.env[key]])
);

let prepared;
let directory;
let ownsDirectory = false;

before(async () => {
  for (const key of managedKeys) {
    if (key !== "HARIMAGA_PRIVATE_STORAGE_DIR") {
      delete process.env[key];
    }
  }

  Object.assign(process.env, environment);

  directory = process.env.HARIMAGA_PRIVATE_STORAGE_DIR;

  if (!directory) {
    assert.notEqual(
      process.platform,
      "win32",
      "Windows tests require an ACL-provisioned directory."
    );

    directory = path.join(
      os.tmpdir(),
      "harimaga-private-" +
        randomUUID().replace(/-/g, "")
    );

    fs.mkdirSync(directory, {mode: 0o700});

    ownsDirectory = true;
  }

  assert.ok(path.isAbsolute(directory));

  const info = fs.lstatSync(directory);

  assert.equal(info.isDirectory(), true);
  assert.equal(info.isSymbolicLink(), false);

  directory = fs.realpathSync.native(directory);

  assert.equal(
    path.relative(
      fs.realpathSync.native(os.tmpdir()),
      path.dirname(directory)
    ),
    ""
  );

  assert.match(
    path.basename(directory),
    /^harimaga-private-[0-9a-f]{32}$/
  );

  assert.deepEqual(
    fs.readdirSync(directory),
    [],
    "Tests require a fresh isolated database directory."
  );

  process.env.HARIMAGA_PRIVATE_STORAGE_DIR = directory;

  const png = await sharp({
    create: {
      width: 64,
      height: 48,
      channels: 3,
      background: "#315d82"
    }
  }).png().toBuffer();

  prepared = await prepareDocumentForStorage({
    documentType: "national_identity_card",
    mimeType: "image/png",
    contentBase64: png.toString("base64")
  });
});

after(() => {
  try {
    if (ownsDirectory) {
      const allowed = new Set([
        PRIVATE_DATABASE_FILENAME,
        PRIVATE_DATABASE_FILENAME + "-journal",
        PRIVATE_DATABASE_FILENAME + "-wal",
        PRIVATE_DATABASE_FILENAME + "-shm"
      ]);

      const entries = fs.readdirSync(
        directory,
        {withFileTypes: true}
      );

      for (const entry of entries) {
        assert.ok(
          allowed.has(entry.name) && entry.isFile()
        );
      }

      for (const entry of entries) {
        fs.unlinkSync(path.join(directory, entry.name));
      }

      fs.rmdirSync(directory);
    }
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
});

const makePending = () => {
  const documentId = randomUUID();
  const reservationId = randomUUID();
  const now = Date.now();

  return {
    schemaVersion: 1,
    documentId,
    ownerUid: "synthetic-citizen",
    serviceId: "passport_service",
    categoryId: "new_passport",
    documentTypeId: "national_identity_card",
    declaredDocumentType: "national_identity_card",
    configurationVersion: "prototype-v1",
    version: 1,
    reservationId,
    objectKey: buildDocumentObjectKey(
      documentId, 1, reservationId
    ),
    reservedAtMs: now,
    expiresAtMs: now + DOCUMENT_RETENTION_MS,
    leaseExpiresAtMs: now + 300000,
    status: "pending",
    ...prepared.metadata
  };
};

const makeReady = (pending, stored) => {
  const {leaseExpiresAtMs, ...base} = pending;

  return {
    ...base,
    status: "ready",
    storageGeneration: stored.generation,
    readyAtMs: Date.now()
  };
};

const wrongGeneration = generation =>
  generation === "1" ? "2" : "1";

const withMemory = async operation => {
  const db = new DatabaseSync(":memory:");

  try {
    const storage =
      createSqlitePrivateDocumentStorage(db);

    await operation(storage, db);
  } finally {
    db.close();
  }
};

// 01

test("rejects initialization outside demo environment", () => {
  const db = new DatabaseSync(":memory:");

  process.env.GCLOUD_PROJECT = "harimaga-ai-2026";

  try {
    assert.throws(
      () => createSqlitePrivateDocumentStorage(db),
      {code: "failed-precondition"}
    );

    assert.equal(
      db.prepare(
        "SELECT COUNT(*) AS total FROM sqlite_schema"
      ).get().total,
      0
    );
  } finally {
    process.env.GCLOUD_PROJECT = "demo-harimaga-ai";
    db.close();
  }
});

// 02

test("atomic creation rejects duplicate without overwrite", async () => {
  await withMemory(async storage => {
    const pending = makePending();

    assert.equal(
      await storage.inspectObject(pending),
      null
    );

    const stored = await storage.createObject(
      pending, prepared.content
    );

    assert.equal(storage.providerId, "sqlite_local");

    assert.match(stored.generation, /^[1-9][0-9]{0,19}$/);

    assert.deepEqual(
      await storage.inspectObject(pending),
      stored
    );

    await assert.rejects(
      () => storage.createObject(
        pending, prepared.content
      ),
      {code: "already-exists"}
    );

    assert.deepEqual(
      await storage.readVerifiedObject(
        makeReady(pending, stored)
      ),
      prepared.content
    );
  });
});

// 03

test("rejects malformed storage records without writing", async () => {
  await withMemory(async (storage, db) => {
    const pending = makePending();

    const invalid = [
      {...pending, ownerUid: "../foreign"},
      {...pending, objectKey: "../unsafe.jpg"},
      {...pending, contentSha256: "invalid"},
      {...pending, sizeBytes: 0},
      {...pending, version: 0},
      {...pending, approved: true},
      {...pending, mimeType: "image/png"},
      new Proxy(pending, {})
    ];

    for (const record of invalid) {
      await assert.rejects(
        () => storage.createObject(
          record, prepared.content
        ),
        {code: "failed-precondition"}
      );
    }

    assert.equal(
      db.prepare(
        "SELECT COUNT(*) AS total FROM private_document_objects"
      ).get().total,
      0
    );
  });
});

// 04

test("rejects tampered upload before persistence", async () => {
  await withMemory(async storage => {
    const pending = makePending();
    const content = Buffer.from(prepared.content);

    content[content.length - 1] ^= 0xff;

    await assert.rejects(
      () => storage.createObject(pending, content),
      {code: "data-loss"}
    );

    assert.equal(
      await storage.inspectObject(pending),
      null
    );
  });
});

// 05

test("verified reads enforce generation, digest and size", async () => {
  await withMemory(async storage => {
    const pending = makePending();

    const stored = await storage.createObject(
      pending, prepared.content
    );

    const ready = makeReady(pending, stored);

    const downloaded =
      await storage.readVerifiedObject(ready);

    assert.deepEqual(downloaded, prepared.content);

    downloaded[0] ^= 0xff;

    assert.deepEqual(
      await storage.readVerifiedObject(ready),
      prepared.content
    );

    for (const mutation of [
      {storageGeneration: wrongGeneration(stored.generation)},
      {contentSha256: "0".repeat(64)},
      {sizeBytes: ready.sizeBytes + 1}
    ]) {
      await assert.rejects(
        () => storage.readVerifiedObject({
          ...ready, ...mutation
        }),
        {code: "data-loss"}
      );
    }
  });
});

// 06

test("rejects pending reads and expired lifecycle operations", async () => {
  await withMemory(async storage => {
    const pending = makePending();

    const stored = await storage.createObject(
      pending, prepared.content
    );

    const ready = makeReady(pending, stored);
    const past = Date.now() - 600000;

    await assert.rejects(
      () => storage.readVerifiedObject(pending),
      {code: "failed-precondition"}
    );

    await assert.rejects(
      () => storage.createObject({
        ...pending,
        reservedAtMs: past,
        leaseExpiresAtMs: past + 60000,
        expiresAtMs: past + DOCUMENT_RETENTION_MS
      }, prepared.content),
      {code: "failed-precondition"}
    );

    const expiry = Date.now() - 1000;
    const reservation = expiry - DOCUMENT_RETENTION_MS;

    await assert.rejects(
      () => storage.readVerifiedObject({
        ...ready,
        reservedAtMs: reservation,
        expiresAtMs: expiry,
        readyAtMs: reservation + 1
      }),
      {code: "failed-precondition"}
    );
  });
});

// 07

test("rechecks environment before every storage operation", async () => {
  await withMemory(async storage => {
    const pending = makePending();

    const stored = await storage.createObject(
      pending, prepared.content
    );

    const ready = makeReady(pending, stored);

    process.env.GCLOUD_PROJECT = "harimaga-ai-2026";

    try {
      for (const operation of [
        () => storage.createObject(pending, prepared.content),
        () => storage.inspectObject(pending),
        () => storage.readVerifiedObject(ready),
        () => storage.deleteObject(ready, stored.generation)
      ]) {
        await assert.rejects(
          operation,
          {code: "failed-precondition"}
        );
      }
    } finally {
      process.env.GCLOUD_PROJECT = "demo-harimaga-ai";
    }

    assert.deepEqual(
      await storage.readVerifiedObject(ready),
      prepared.content
    );
  });
});

// 08

test("detects corruption of persisted binary content", async () => {
  await withMemory(async (storage, db) => {
    const pending = makePending();

    const stored = await storage.createObject(
      pending, prepared.content
    );

    const ready = makeReady(pending, stored);
    const corrupt = Buffer.from(prepared.content);

    corrupt[corrupt.length - 1] ^= 0xff;

    db.prepare(`
      UPDATE private_document_objects
      SET content = ?
      WHERE object_key = ?
    `).run(corrupt, ready.objectKey);

    await assert.rejects(
      () => storage.readVerifiedObject(ready),
      {code: "data-loss"}
    );
  });
});

// 09

test("conditional deletion preserves wrong generation and tombstones", async () => {
  await withMemory(async (storage, db) => {
    const pending = makePending();

    const stored = await storage.createObject(
      pending, prepared.content
    );

    const ready = makeReady(pending, stored);

    assert.equal(
      await storage.deleteObject(
        pending, wrongGeneration(stored.generation)
      ),
      "generation_not_found"
    );

    assert.deepEqual(
      await storage.readVerifiedObject(ready),
      prepared.content
    );

    assert.equal(
      await storage.deleteObject(
        ready, stored.generation
      ),
      "deleted"
    );

    assert.equal(
      await storage.deleteObject(
        ready, stored.generation
      ),
      "generation_not_found"
    );

    assert.equal(await storage.inspectObject(ready), null);

    await assert.rejects(
      () => storage.createObject(
        pending, prepared.content
      ),
      {code: "already-exists"}
    );

    const row = db.prepare(`
      SELECT generation, content
      FROM private_document_objects
      WHERE object_key = ?
    `).get(pending.objectKey);

    assert.equal(row.generation, stored.generation);
    assert.equal(row.content, null);
  });
});

// 10

test("persistent objects and tombstones survive reopening", async () => {
  let connection = openPrivateDocumentDatabase();

  try {
    const pending = makePending();

    const stored = await connection.storage.createObject(
      pending, prepared.content
    );

    const ready = makeReady(pending, stored);

    connection.close();
    connection = openPrivateDocumentDatabase();

    assert.deepEqual(
      await connection.storage.readVerifiedObject(ready),
      prepared.content
    );

    assert.equal(
      await connection.storage.deleteObject(
        ready, stored.generation
      ),
      "deleted"
    );

    connection.close();
    connection = openPrivateDocumentDatabase();

    await assert.rejects(
      () => connection.storage.createObject(
        pending, prepared.content
      ),
      {code: "already-exists"}
    );

    assert.equal(
      await connection.storage.inspectObject(ready),
      null
    );
  } finally {
    connection.close();
  }
});

// 11

test("concurrent adapter writers produce exactly one winner", {
  timeout: 30000
}, async t => {
  const pending = makePending();

  const gate = new SharedArrayBuffer(4);
  const state = new Int32Array(gate);

  const workers = [];

  t.after(async () => {
    Atomics.store(state, 0, 1);
    Atomics.notify(state, 0);

    await Promise.allSettled(
      workers.map(worker => worker.terminate())
    );
  });

  const source = `
    const {
      workerData,
      parentPort
    } = require("node:worker_threads");

    const {
      openPrivateDocumentDatabase
    } = require(workerData.modulePath);

    const main = async () => {
      const connection = openPrivateDocumentDatabase();
      let result;

      try {
        const state = new Int32Array(workerData.gate);

        parentPort.postMessage({ready: true});

        Atomics.wait(state, 0, 0, 15000);

        if (Atomics.load(state, 0) !== 1) {
          throw new Error("Writer synchronization timeout.");
        }

        try {
          const stored = await connection.storage.createObject(
            workerData.pending,
            Buffer.from(workerData.content)
          );

          result = {ok: true, stored};
        } catch (error) {
          result = {ok: false, code: error.code};
        }
      } finally {
        connection.close();
      }

      parentPort.postMessage({result});
    };

    main().catch(error => {
      throw error;
    });
  `;

  let readyCount = 0;

  const startWriter = () => new Promise((resolve, reject) => {
    const worker = new Worker(source, {
      eval: true,
      workerData: {
        modulePath: require.resolve(
          "../lib/storage/openPrivateDocumentDatabase"
        ),
        gate,
        pending,
        content: prepared.content
      }
    });

    workers.push(worker);

    let result;

    worker.on("message", message => {
      if (message.ready) {
        readyCount++;

        if (readyCount === 2) {
          Atomics.store(state, 0, 1);
          Atomics.notify(state, 0);
        }
      }

      if (message.result) {
        result = message.result;
      }
    });

    worker.once("error", reject);

    worker.once("exit", code => {
      if (code !== 0 || !result) {
        reject(new Error("SQLite writer failed."));
      } else {
        resolve(result);
      }
    });
  });

  const results = await Promise.all([
    startWriter(),
    startWriter()
  ]);

  const winners = results.filter(result => result.ok);
  const losers = results.filter(result => !result.ok);

  assert.equal(winners.length, 1);
  assert.equal(losers.length, 1);
  assert.equal(losers[0].code, "already-exists");

  const connection = openPrivateDocumentDatabase();

  try {
    const ready = makeReady(
      pending, winners[0].stored
    );

    assert.deepEqual(
      await connection.storage.readVerifiedObject(ready),
      prepared.content
    );

    assert.equal(
      await connection.storage.deleteObject(
        ready, winners[0].stored.generation
      ),
      "deleted"
    );
  } finally {
    connection.close();
  }
});

// 12

test("rejects altered database identity and schema", () => {
  const filename = path.join(
    directory,
    PRIVATE_DATABASE_FILENAME
  );

  const connection = openPrivateDocumentDatabase();
  connection.close();

  const audit = new DatabaseSync(filename);

  try {
    assert.equal(
      audit.prepare("PRAGMA application_id")
        .get().application_id,
      PRIVATE_DATABASE_APPLICATION_ID
    );

    audit.exec("PRAGMA user_version = 999");

    assert.throws(
      () => openPrivateDocumentDatabase(),
      {code: "failed-precondition"}
    );

    audit.exec(
      "PRAGMA user_version = " +
      PRIVATE_DATABASE_SCHEMA_VERSION
    );

    audit.exec("PRAGMA application_id = 12345");

    assert.throws(
      () => openPrivateDocumentDatabase(),
      {code: "failed-precondition"}
    );

    audit.exec(
      "PRAGMA application_id = " +
      PRIVATE_DATABASE_APPLICATION_ID
    );

    audit.exec(`
      CREATE TABLE unexpected_table (
        value TEXT
      ) STRICT
    `);

    assert.throws(
      () => openPrivateDocumentDatabase(),
      {code: "failed-precondition"}
    );

    audit.exec("DROP TABLE unexpected_table");

    assert.equal(
      audit.prepare("PRAGMA integrity_check")
        .get().integrity_check,
      "ok"
    );
  } finally {
    audit.close();
  }

  const restored = openPrivateDocumentDatabase();
  restored.close();
});
