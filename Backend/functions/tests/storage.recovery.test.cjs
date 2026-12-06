"use strict";

const {test, before, after} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {DatabaseSync} = require("node:sqlite");

const PROJECT = "demo-harimaga-ai";

assert.equal(process.env.HARIMAGA_TEST_PROJECT, PROJECT);

for (const [key, port] of [
  ["FIRESTORE_EMULATOR_HOST", 8080],
  ["FIREBASE_AUTH_EMULATOR_HOST", 9099],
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

const sharp = require("sharp");

const {
  initializeApp,
  deleteApp
} = require("firebase-admin/app");

const {
  getFirestore
} = require("firebase-admin/firestore");

const {
  HttpsError
} = require("firebase-functions/v2/https");

const {
  createDocumentRecoveryCoordinator
} = require("../lib/storage/documentRecoveryCoordinator");

const {
  createDocumentMetadataRepository
} = require("../lib/storage/documentMetadataRepository");

const {
  createDocumentMetadataTransactions
} = require("../lib/storage/documentMetadataTransactions");

const {
  createSqlitePrivateDocumentStorage
} = require("../lib/storage/sqlitePrivateDocumentStorage");

const {
  initializeDocumentSeries,
  allocateDocumentVersion,
  buildReadyDocumentCandidate
} = require("../lib/storage/documentLifecycle");

const {
  prepareDocumentForStorage
} = require("../lib/storage/prepareDocumentForStorage");

const {
  DOCUMENT_RETENTION_MS
} = require("../lib/storage/documentStorageTypes");

const context = {
  serviceId: "passport_service",
  categoryId: "new_passport",
  documentTypeId: "national_identity_card",
  declaredDocumentType: "national_identity_card",
  configurationVersion: "prototype-v1"
};

let app;
let db;
let sqlite;
let storage;
let repository;
let coordinator;
let transactions;
let prepared;

const cleanup = new Map();

const track = ref => {
  cleanup.set(ref.path, ref);
  return ref;
};

before(async () => {
  app = initializeApp({projectId: PROJECT});
  db = getFirestore(app);
  sqlite = new DatabaseSync(":memory:");

  storage = createSqlitePrivateDocumentStorage(sqlite);
  repository = createDocumentMetadataRepository(db);

  coordinator = createDocumentRecoveryCoordinator(
    db, storage
  );

  transactions = createDocumentMetadataTransactions(db);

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

after(async () => {
  try {
    if (db && cleanup.size) {
      const batch = db.batch();

      for (const ref of cleanup.values()) {
        batch.delete(ref);
      }

      await batch.commit();
    }

    if (sqlite) {
      assert.equal(
        sqlite.prepare("PRAGMA integrity_check")
          .get().integrity_check,
        "ok"
      );
    }
  } finally {
    try {
      if (sqlite) sqlite.close();
    } finally {
      if (app) await deleteApp(app);
    }
  }
});

const fixture = async ({
  kind = "pending",
  active = false,
  binary = false,
  wrongGeneration = false
} = {}) => {
  const ownerUid = "recovery-test-" + randomUUID();
  const documentId = randomUUID();
  const now = Date.now();

  const reservedAt = active ?
    now :
    kind === "ready" ?
      now - DOCUMENT_RETENTION_MS - 600000 :
      now - 600000;

  const allocation = allocateDocumentVersion(
    initializeDocumentSeries(
      documentId, ownerUid, context, reservedAt
    ),
    randomUUID(),
    prepared.metadata,
    reservedAt
  );

  const pending = allocation.pending;

  // Synthetic active snapshot permits the fixture to insert
  // binary data before testing historically expired metadata.

  const activeSnapshot = {
    ...pending,
    reservedAtMs: now,
    leaseExpiresAtMs: now + 300000,
    expiresAtMs: now + DOCUMENT_RETENTION_MS
  };

  let stored = null;

  if (binary || kind === "ready") {
    stored = await storage.createObject(
      activeSnapshot,
      prepared.content
    );
  }

  let record = pending;
  let series = allocation.series;

  if (kind === "ready") {
    const generation = wrongGeneration ?
      stored.generation === "1" ? "2" : "1" :
      stored.generation;

    record = buildReadyDocumentCandidate(
      pending,
      {...stored, generation},
      reservedAt
    );

    series = {
      ...series,
      currentReadyVersion: 1
    };
  }

  const seriesRef = track(
    repository.seriesReference(ownerUid, documentId)
  );

  const versionRef = track(
    repository.versionReference(ownerUid, documentId, 1)
  );

  const claimRef = track(
    versionRef.collection("recovery").doc("claim")
  );

  const batch = db.batch();

  batch.create(seriesRef, series);
  batch.create(versionRef, record);

  await batch.commit();

  return {
    ownerUid,
    documentId,
    pending,
    activeSnapshot,
    record,
    stored,
    seriesRef,
    versionRef,
    claimRef
  };
};

const recover = (f, worker = coordinator) =>
  worker.recoverExpiredVersion(
    f.ownerUid, f.documentId, 1
  );

const row = f => sqlite.prepare(`
  SELECT generation, content
  FROM private_document_objects
  WHERE object_key = ?
`).get(f.record.objectKey);

// 01: Active reservation protection

test("active reservations and missing documents cannot be recovered",
  async () => {
    const f = await fixture({active: true});

    await assert.rejects(
      () => recover(f),
      {code: "failed-precondition"}
    );

    assert.equal((await f.claimRef.get()).exists, false);
    assert.equal(
      (await f.versionRef.get()).data().status,
      "pending"
    );

    assert.equal(row(f), undefined);

    await assert.rejects(
      () => coordinator.recoverExpiredVersion(
        f.ownerUid, randomUUID(), 1
      ),
      {code: "not-found"}
    );
  }
);

// 02: Concurrent recovery and stale writer protection

test("concurrent recovery creates one claim and blocks stale writes",
  {timeout: 60000},
  async () => {
    const f = await fixture();

    const [first, second] = await Promise.all([
      recover(f),
      recover(f)
    ]);

    assert.deepEqual(first, second);

    assert.ok(first.completedAtMs !== null);

    assert.deepEqual(
      (await f.claimRef.get()).data(),
      first
    );

    assert.equal(
      (await f.versionRef.get()).data().status,
      "purging"
    );

    assert.equal(row(f).content, null);

    await assert.rejects(
      () => storage.createObject(
        f.activeSnapshot,
        prepared.content
      ),
      {code: "already-exists"}
    );

    const generation = row(f).generation;

    assert.deepEqual(await recover(f), first);
    assert.equal(row(f).generation, generation);
  }
);

// 03: Recovery after storage failure

test("failed binary fencing leaves a resumable recovery claim",
  async () => {
    const f = await fixture({binary: true});

    const failingStorage = Object.freeze({
      ...storage,
      fenceExpiredObject: async () => {
        throw new HttpsError(
          "internal",
          "Synthetic pre-fence failure."
        );
      }
    });

    const worker = createDocumentRecoveryCoordinator(
      db, failingStorage
    );

    await assert.rejects(
      () => recover(f, worker),
      {code: "internal"}
    );

    assert.equal(
      (await f.claimRef.get()).data().completedAtMs,
      null
    );

    assert.equal(
      (await f.versionRef.get()).data().status,
      "purging"
    );

    assert.ok(row(f).content instanceof Uint8Array);

    const completed = await recover(f);

    assert.ok(completed.completedAtMs !== null);
    assert.equal(row(f).content, null);
    assert.equal(row(f).generation, f.stored.generation);
  }
);

// 04: Recovery after ambiguous fencing outcome

test("ambiguous post-fence failure can be recovered safely",
  async () => {
    const f = await fixture({binary: true});

    const ambiguousStorage = Object.freeze({
      ...storage,
      fenceExpiredObject: async version => {
        await storage.fenceExpiredObject(version);

        throw new HttpsError(
          "internal",
          "Synthetic post-fence failure."
        );
      }
    });

    const worker = createDocumentRecoveryCoordinator(
      db, ambiguousStorage
    );

    await assert.rejects(
      () => recover(f, worker),
      {code: "internal"}
    );

    assert.equal(row(f).content, null);

    assert.equal(
      (await f.claimRef.get()).data().completedAtMs,
      null
    );

    const generation = row(f).generation;
    const completed = await recover(f);

    assert.ok(completed.completedAtMs !== null);
    assert.equal(row(f).generation, generation);
  }
);

// 05: Expired current ready version

test("expired current ready version is fenced and pointer cleared",
  async () => {
    const f = await fixture({kind: "ready"});

    const completed = await recover(f);

    assert.equal(
      completed.source.storageGeneration,
      f.stored.generation
    );

    assert.equal(row(f).content, null);

    const series = (await f.seriesRef.get()).data();

    assert.equal(series.currentReadyVersion, null);
    assert.equal(series.nextVersion, 2);

    assert.equal(
      (await f.versionRef.get()).data().status,
      "purging"
    );

    await assert.rejects(
      () => transactions.finalizeVerifiedVersion(
        f.pending,
        f.stored
      ),
      {code: "failed-precondition"}
    );

    track(repository.versionReference(
      f.ownerUid, f.documentId, 2
    ));

    const next = await transactions.reserveDocumentVersion(
      f.ownerUid,
      f.documentId,
      context,
      prepared.metadata,
      randomUUID(),
      "append"
    );

    assert.equal(next.pending.version, 2);
  }
);

// 06: Preserve newer ready versions

test("older version cleanup preserves a newer ready document",
  async () => {
    const f = await fixture({kind: "ready"});

    track(repository.versionReference(
      f.ownerUid, f.documentId, 2
    ));

    const next = await transactions.reserveDocumentVersion(
      f.ownerUid,
      f.documentId,
      context,
      prepared.metadata,
      randomUUID(),
      "append"
    );

    const stored = await storage.createObject(
      next.pending,
      prepared.content
    );

    const candidate = buildReadyDocumentCandidate(
      next.pending,
      stored,
      Date.now()
    );

    assert.deepEqual(
      await storage.readVerifiedObject(candidate),
      prepared.content
    );

    const ready = await transactions.finalizeVerifiedVersion(
      next.pending,
      stored
    );

    await recover(f);

    const series = (await f.seriesRef.get()).data();

    assert.equal(series.currentReadyVersion, 2);
    assert.equal(row(f).content, null);

    assert.deepEqual(
      await storage.readVerifiedObject(ready),
      prepared.content
    );
  }
);

// 07: Incorrect storage generation protection

test("generation mismatch blocks completion without deleting binary",
  async () => {
    const f = await fixture({
      kind: "ready",
      wrongGeneration: true
    });

    await assert.rejects(
      () => recover(f),
      {code: "data-loss"}
    );

    assert.equal(
      (await f.claimRef.get()).data().completedAtMs,
      null
    );

    assert.equal(row(f).generation, f.stored.generation);

    assert.deepEqual(
      Buffer.from(row(f).content),
      prepared.content
    );
  }
);

// 08: Corrupted recovery claims and environment restrictions

test("corrupted recovery claims and forbidden environments fail closed",
  async () => {
    const f = await fixture({binary: true});

    const completed = await recover(f);

    await f.claimRef.set({
      ...completed,
      source: {
        ...completed.source,
        ownerUid: "different-citizen"
      }
    });

    await assert.rejects(
      () => recover(f),
      {code: "data-loss"}
    );

    await f.claimRef.set(completed);

    const other = await fixture();

    process.env.GCLOUD_PROJECT = "harimaga-ai-2026";

    try {
      await assert.rejects(
        () => recover(other),
        {code: "failed-precondition"}
      );
    } finally {
      process.env.GCLOUD_PROJECT = PROJECT;
    }

    assert.equal((await other.claimRef.get()).exists, false);
    assert.equal(row(other), undefined);
  }
);

// 09: Complete persistence coordinator integration.

test("complete document persistence publishes verified binary",
  async () => {
    const {
      createDocumentPersistenceCoordinator
    } = require("../lib/storage/documentPersistenceCoordinator");

    const persistence =
      createDocumentPersistenceCoordinator(db, storage);

    const ownerUid = "persistence-test-" + randomUUID();
    const documentId = randomUUID();

    const seriesRef = track(
      repository.seriesReference(ownerUid, documentId)
    );

    const versionRef = track(
      repository.versionReference(ownerUid, documentId, 1)
    );

    const png = await sharp({
      create: {
        width: 80,
        height: 60,
        channels: 3,
        background: "#315d82"
      }
    }).png().toBuffer();

    const request = {
      documentType: "national_identity_card",
      mimeType: "image/png",
      contentBase64: png.toString("base64")
    };

    const ready = await persistence.persistDocument(
      ownerUid,
      documentId,
      context,
      request,
      "create"
    );

    assert.equal(ready.status, "ready");
    assert.equal(ready.version, 1);
    assert.equal(ready.mimeType, "image/jpeg");

    const stored = await storage.readVerifiedObject(ready);
    const image = await sharp(stored).metadata();

    assert.equal(image.format, "jpeg");
    assert.equal(image.width, 80);
    assert.equal(image.height, 60);

    assert.deepEqual(
      (await versionRef.get()).data(),
      ready
    );

    assert.equal(
      (await seriesRef.get()).data().currentReadyVersion,
      1
    );

    await assert.rejects(
      () => persistence.persistDocument(
        ownerUid,
        documentId,
        context,
        request,
        "create"
      ),
      {code: "already-exists"}
    );
  }
);

// 10: Expired ready-version replay protection.

test("expired finalization replay cannot restore cleared pointer",
  async () => {
    const f = await fixture({kind: "ready"});

    const initialSeries =
      (await f.seriesRef.get()).data();

    const allocation = allocateDocumentVersion(
      initialSeries,
      randomUUID(),
      prepared.metadata,
      initialSeries.updatedAtMs + 1000
    );

    const second = buildReadyDocumentCandidate(
      allocation.pending,
      {
        generation: "9002",
        sizeBytes: prepared.metadata.sizeBytes,
        mimeType: prepared.metadata.mimeType
      },
      allocation.pending.reservedAtMs
    );

    const secondRef = track(
      repository.versionReference(
        f.ownerUid,
        f.documentId,
        2
      )
    );

    track(
      secondRef.collection("recovery").doc("claim")
    );

    const batch = db.batch();

    batch.create(secondRef, second);

    batch.set(f.seriesRef, {
      ...allocation.series,
      currentReadyVersion: 2
    });

    await batch.commit();

    await coordinator.recoverExpiredVersion(
      f.ownerUid,
      f.documentId,
      2
    );

    assert.equal(
      (await f.seriesRef.get()).data().currentReadyVersion,
      null
    );

    assert.equal(
      (await f.versionRef.get()).data().status,
      "ready"
    );

    await assert.rejects(
      () => transactions.finalizeVerifiedVersion(
        f.pending,
        f.stored
      ),
      {code: "failed-precondition"}
    );

    assert.equal(
      (await f.seriesRef.get()).data().currentReadyVersion,
      null
    );
  }
);

// 11: Independent SQLite connections and write-lock expiry.

test("lease expiry during write lock prevents late persistence",
  {timeout: 30000},
  async () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const os = require("node:os");
    const {Worker} = require("node:worker_threads");
    const {once} = require("node:events");

    const root = process.platform === "win32" ?
      process.env.HARIMAGA_PRIVATE_STORAGE_DIR :
      os.tmpdir();

    assert.ok(root);
    assert.equal(path.isAbsolute(root), true);

    if (process.platform === "win32") {
      assert.match(
        path.basename(root),
        /^harimaga-private-[0-9a-f]{32}$/
      );

      assert.equal(
        fs.realpathSync(path.dirname(root)),
        fs.realpathSync(os.tmpdir())
      );

      assert.equal(
        fs.lstatSync(root).isSymbolicLink(),
        false
      );
    }

    const directory = fs.mkdtempSync(
      path.join(root, "acceptance-")
    );

    const filename = path.join(
      directory,
      "acceptance.sqlite"
    );

    let connection;
    let worker;
    let reopened;

    try {
      connection = new DatabaseSync(
        filename,
        {timeout: 10000}
      );

      const provider =
        createSqlitePrivateDocumentStorage(connection);

      worker = new Worker(`
        const {
          parentPort,
          workerData
        } = require("node:worker_threads");

        const {
          DatabaseSync
        } = require("node:sqlite");

        const {
          createSqlitePrivateDocumentStorage
        } = require(workerData.module);

        const connection = new DatabaseSync(
          workerData.filename,
          {timeout: 10000}
        );

        const storage =
          createSqlitePrivateDocumentStorage(connection);

        parentPort.postMessage("ready");

        parentPort.once("message", async message => {
          const startedAt = Date.now();

          let result;

          try {
            await storage.createObject(
              message.pending,
              Buffer.from(message.content)
            );

            result = {code: "unexpected-success"};
          } catch (error) {
            result = {code: error.code};
          } finally {
            connection.close();
          }

          parentPort.postMessage({
            ...result,
            startedAt,
            finishedAt: Date.now()
          });
        });
      `, {
        eval: true,
        workerData: {
          filename,
          module: require.resolve(
            "../lib/storage/sqlitePrivateDocumentStorage"
          )
        }
      });

      const [ready] = await once(worker, "message");

      assert.equal(ready, "ready");

      const now = Date.now();

      const allocation = allocateDocumentVersion(
        initializeDocumentSeries(
          randomUUID(),
          "synthetic-lock-test",
          context,
          now
        ),
        randomUUID(),
        prepared.metadata,
        now
      );

      const pending = {
        ...allocation.pending,
        leaseExpiresAtMs: now + 2000
      };

      connection.exec("BEGIN IMMEDIATE");

      const resultPromise = once(worker, "message");

      worker.postMessage({
        pending,
        content: prepared.content
      });

      // Hold the independent write lock until expiry.

      await new Promise(resolve => {
        setTimeout(resolve, 2300);
      });

      connection.exec("COMMIT");

      const [result] = await resultPromise;

      assert.ok(
        result.startedAt < pending.leaseExpiresAtMs
      );

      assert.ok(
        result.finishedAt >= pending.leaseExpiresAtMs
      );

      assert.equal(
        result.code,
        "failed-precondition"
      );

      assert.equal(
        await provider.inspectObject(pending),
        null
      );

      await provider.fenceExpiredObject(pending);

      connection.close();
      connection = undefined;

      reopened = new DatabaseSync(filename);

      const reopenedStorage =
        createSqlitePrivateDocumentStorage(reopened);

      const freshTime = Date.now();

      const staleSnapshot = {
        ...pending,
        reservedAtMs: freshTime,
        leaseExpiresAtMs: freshTime + 300000,
        expiresAtMs: freshTime + DOCUMENT_RETENTION_MS
      };

      await assert.rejects(
        () => reopenedStorage.createObject(
          staleSnapshot,
          prepared.content
        ),
        {code: "already-exists"}
      );

      const tombstone = reopened.prepare(`
        SELECT generation, content
        FROM private_document_objects
        WHERE object_key = ?
      `).get(pending.objectKey);

      assert.equal(tombstone.content, null);

      assert.equal(
        reopened.prepare("PRAGMA integrity_check")
          .get().integrity_check,
        "ok"
      );
    } finally {
      if (connection) {
        if (connection.isTransaction) {
          connection.exec("ROLLBACK");
        }

        connection.close();
      }

      if (worker) await worker.terminate();
      if (reopened) reopened.close();

      const allowed = new Set([
        "acceptance.sqlite",
        "acceptance.sqlite-journal",
        "acceptance.sqlite-wal",
        "acceptance.sqlite-shm"
      ]);

      const entries = fs.readdirSync(
        directory,
        {withFileTypes: true}
      );

      for (const entry of entries) {
        assert.ok(allowed.has(entry.name));
        assert.equal(entry.isFile(), true);
        assert.equal(entry.isSymbolicLink(), false);
      }

      for (const entry of entries) {
        fs.unlinkSync(
          path.join(directory, entry.name)
        );
      }

      fs.rmdirSync(directory);
    }
  }
);
