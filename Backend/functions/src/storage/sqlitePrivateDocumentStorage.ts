import {
  fenceExpiredDocumentObject,
} from "./sqliteDocumentExpiryFence";
import {randomBytes} from "node:crypto";
import type {DatabaseSync} from "node:sqlite";
import {HttpsError} from "firebase-functions/v2/https";
import {
  MAX_DOCUMENT_BYTES,
  validateDocumentFile,
} from "../documents/documentValidation";
import {
  DOCUMENT_STORAGE_MIME_TYPE,
  DocumentVersion,
  PendingDocumentVersion,
  ReadyDocumentVersion,
} from "./documentStorageTypes";
import {
  isDocumentVersion,
  isRetrievableDocumentVersion,
} from "./documentStorageValidation";
import {
  verifyDocumentIntegrity,
} from "./documentIntegrity";
import {
  assertLocalDocumentStorageEnvironment,
} from "./storageEnvironment";
import type {
  DocumentObjectDeletionResult,
  PrivateDocumentStorage,
  StoredDocumentObject,
} from "./privateDocumentStorage";

const isGeneration = (
  value: unknown
): value is string => {
  return typeof value === "string" &&
    /^[1-9][0-9]{0,19}$/.exec(value)?.[0] === value;
};

const createGeneration = (): string => {
  return (
    randomBytes(8).readBigUInt64BE() + BigInt(1)
  ).toString(10);
};

const invalidVersion = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Invalid document storage version."
  );
};

const integrityFailure = (): never => {
  throw new HttpsError(
    "data-loss",
    "Document integrity verification failed."
  );
};

const requireVersion = (
  version: unknown
): DocumentVersion => {
  if (!isDocumentVersion(version)) {
    return invalidVersion();
  }

  return version;
};

const runStorageOperation = <T>(
  operation: () => T
): T => {
  assertLocalDocumentStorageEnvironment();

  try {
    return operation();
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }

    throw new HttpsError(
      "internal",
      "Private document storage operation failed."
    );
  }
};

const snapshotContent = (
  content: Buffer,
  version: PendingDocumentVersion
): Buffer => {
  if (
    !verifyDocumentIntegrity(
      content,
      version.contentSha256,
      version.sizeBytes
    )
  ) {
    return integrityFailure();
  }

  const backing: unknown = Reflect.get(
    Uint8Array.prototype,
    "buffer",
    content
  );

  const offset: unknown = Reflect.get(
    Uint8Array.prototype,
    "byteOffset",
    content
  );

  if (
    !(backing instanceof ArrayBuffer) ||
    typeof offset !== "number" ||
    !Number.isSafeInteger(offset) ||
    offset < 0
  ) {
    return integrityFailure();
  }

  const snapshot = Buffer.from(
    new Uint8Array(
      backing,
      offset,
      version.sizeBytes
    )
  );

  if (
    !verifyDocumentIntegrity(
      snapshot,
      version.contentSha256,
      version.sizeBytes
    )
  ) {
    return integrityFailure();
  }

  validateDocumentFile(
    snapshot,
    DOCUMENT_STORAGE_MIME_TYPE
  );

  return snapshot;
};

export const createSqlitePrivateDocumentStorage = (
  database: DatabaseSync
): PrivateDocumentStorage => {
  return runStorageOperation(() => {
    database.exec(`
      CREATE TABLE IF NOT EXISTS private_document_objects (
        object_key TEXT PRIMARY KEY NOT NULL,
        generation TEXT NOT NULL,
        content BLOB,
        CHECK (
          length(object_key) BETWEEN 1 AND 256
        ),
        CHECK (
          length(generation) BETWEEN 1 AND 20 AND
          generation GLOB '[1-9]*' AND
          generation NOT GLOB '*[^0-9]*'
        ),
        CHECK (
          content IS NULL OR
          length(content) BETWEEN 1 AND ${MAX_DOCUMENT_BYTES}
        )
      ) STRICT;
    `);

    const insert = database.prepare(`
      INSERT INTO private_document_objects (
        object_key,
        generation,
        content
      )
      VALUES (?, ?, ?)
      ON CONFLICT(object_key) DO NOTHING
    `);

    const inspect = database.prepare(`
      SELECT
        generation,
        length(content) AS size_bytes
      FROM private_document_objects
      WHERE object_key = ?
        AND content IS NOT NULL
    `);

    const read = database.prepare(`
      SELECT content
      FROM private_document_objects
      WHERE object_key = ?
        AND generation = ?
        AND content IS NOT NULL
        AND length(content) = ?
    `);

    const remove = database.prepare(`
      UPDATE private_document_objects
      SET content = NULL
      WHERE object_key = ?
        AND generation = ?
        AND content IS NOT NULL
    `);

    const provider: PrivateDocumentStorage = {
      providerId: "sqlite_local",

      fenceExpiredObject: async (version) =>
        runStorageOperation(() => {
          fenceExpiredDocumentObject(database, version);
        }),

      createObject: async (version, content) =>
        runStorageOperation(() => {
          const record = requireVersion(version);
          const now = Date.now();

          if (
            record.status !== "pending" ||
            database.isTransaction ||
            now < record.reservedAtMs ||
            now >= record.leaseExpiresAtMs ||
            now >= record.expiresAtMs
          ) {
            return invalidVersion();
          }

          const snapshot = snapshotContent(content, record);
          const generation = createGeneration();

          database.exec("BEGIN IMMEDIATE");

          try {
            assertLocalDocumentStorageEnvironment();

            // Recheck expiry after acquiring the write lock.
            const lockedNow = Date.now();

            if (
              lockedNow < record.reservedAtMs ||
              lockedNow >= record.leaseExpiresAtMs ||
              lockedNow >= record.expiresAtMs
            ) {
              return invalidVersion();
            }

            const result = insert.run(
              record.objectKey,
              generation,
              snapshot
            );

            if (Number(result.changes) !== 1) {
              throw new HttpsError(
                "already-exists",
                "Document object identifier already exists."
              );
            }

            database.exec("COMMIT");

            return Object.freeze({
              generation,
              sizeBytes: snapshot.length,
              mimeType: DOCUMENT_STORAGE_MIME_TYPE,
            });
          } finally {
            if (database.isTransaction) {
              database.exec("ROLLBACK");
            }
          }
        }),

      inspectObject: async (
        version: DocumentVersion
      ): Promise<StoredDocumentObject | null> => {
        return runStorageOperation(() => {
          const record = requireVersion(version);

          const row = inspect.get(
            record.objectKey
          );

          if (!row) {
            return null;
          }

          if (
            !isGeneration(row.generation) ||
            typeof row.size_bytes !== "number" ||
            !Number.isSafeInteger(row.size_bytes) ||
            row.size_bytes <= 0 ||
            row.size_bytes > MAX_DOCUMENT_BYTES
          ) {
            return integrityFailure();
          }

          return Object.freeze({
            generation: row.generation,
            sizeBytes: row.size_bytes,
            mimeType: DOCUMENT_STORAGE_MIME_TYPE,
          });
        });
      },

      readVerifiedObject: async (
        version: ReadyDocumentVersion
      ): Promise<Buffer> => {
        return runStorageOperation(() => {
          const record = requireVersion(version);

          if (
            record.status !== "ready" ||
            !isRetrievableDocumentVersion(
              record,
              Date.now()
            )
          ) {
            return invalidVersion();
          }

          const row = read.get(
            record.objectKey,
            record.storageGeneration,
            record.sizeBytes
          );

          if (
            !row ||
            !(row.content instanceof Uint8Array)
          ) {
            return integrityFailure();
          }

          const content = Buffer.from(
            row.content
          );

          if (
            !verifyDocumentIntegrity(
              content,
              record.contentSha256,
              record.sizeBytes
            )
          ) {
            return integrityFailure();
          }

          return content;
        });
      },

      deleteObject: async (
        version: DocumentVersion,
        generation: string
      ): Promise<DocumentObjectDeletionResult> => {
        return runStorageOperation(() => {
          const record = requireVersion(version);

          if (!isGeneration(generation)) {
            return invalidVersion();
          }

          if (
            record.status === "ready" &&
            record.storageGeneration !== generation
          ) {
            return "generation_not_found";
          }

          const result = remove.run(
            record.objectKey,
            generation
          );

          return Number(result.changes) === 1 ?
            "deleted" :
            "generation_not_found";
        });
      },
    };

    return Object.freeze(provider);
  });
};
