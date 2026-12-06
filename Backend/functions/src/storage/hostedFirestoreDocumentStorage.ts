import {createHash, randomBytes} from "node:crypto";
import {getApp} from "firebase-admin/app";
import {getFirestore} from "firebase-admin/firestore";
import type {Firestore} from "firebase-admin/firestore";
import {HttpsError} from "firebase-functions/v2/https";
import {validateDocumentFile} from "../documents/documentValidation";
import {
  assertHostedAdminProject,
  resolveHostedConfiguration,
} from "../security/hostedCompetition";
import {verifyDocumentIntegrity} from "./documentIntegrity";
import {
  isDocumentVersion,
  isRetrievableDocumentVersion,
} from "./documentStorageValidation";
import type {DocumentVersion} from "./documentStorageTypes";
import type {
  DocumentObjectDeletionResult,
  PrivateDocumentStorage,
  StoredDocumentObject,
} from "./privateDocumentStorage";

export const HOSTED_MAX_OBJECT_BYTES = 256 * 1024;
export const HOSTED_MAX_VERSION = 3;
export const HOSTED_MAX_OBJECT_KEYS = 64;
export const HOSTED_OBJECTS = "competitionDocumentObjects";
export const HOSTED_BUDGET = "competitionStorageBudget";

interface StoredRow {
  readonly schemaVersion: 1;
  readonly objectKey: string;
  readonly ownerUid: string;
  readonly generation: string;
  readonly content: Buffer | null;
}

interface ObjectTransaction {
  readonly readObject: () => Promise<unknown>;
  readonly readBudget: () => Promise<unknown>;
  readonly writeObject: (row: StoredRow) => void;
  readonly writeBudget: (count: number) => void;
}

export interface HostedObjectStore {
  readonly read: (key: string) => Promise<unknown>;
  readonly transact: <T>(
    key: string,
    operation: (tx: ObjectTransaction) => Promise<T>
  ) => Promise<T>;
}

interface StorageDependencies {
  readonly store: HostedObjectStore;
  readonly guard: () => void;
  readonly clock?: () => number;
}

const invalid = (): never => {
  throw new HttpsError("failed-precondition", "Invalid hosted document.");
};
const corrupt = (): never => {
  throw new HttpsError("data-loss", "Document integrity verification failed.");
};
const isGeneration = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[1-9][0-9]{0,19}$/.exec(value)?.[0] === value;
const newGeneration = (): string =>
  (randomBytes(8).readBigUInt64BE() + BigInt(1)).toString(10);

const requireVersion = (input: unknown): DocumentVersion => {
  if (!isDocumentVersion(input) ||
    !/^competition-[a-z0-9-]{1,80}$/.test(input.ownerUid) ||
    input.version > HOSTED_MAX_VERSION ||
    input.sizeBytes > HOSTED_MAX_OBJECT_BYTES) {
    return invalid();
  }
  return input;
};

const keyOf = (version: DocumentVersion): string =>
  createHash("sha256").update(version.objectKey).digest("hex");

const exact = (value: unknown, keys: string[]): boolean =>
  typeof value === "object" && value !== null &&
  Object.getPrototypeOf(value) === Object.prototype &&
  Reflect.ownKeys(value).length === keys.length &&
  keys.every((key) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor !== undefined && "value" in descriptor;
  });

const readRow = (
  value: unknown, version: DocumentVersion
): StoredRow | null => {
  if (value === null) {
    return null;
  }
  if (!exact(value, [
    "schemaVersion", "objectKey", "ownerUid", "generation", "content",
  ])) {
    return corrupt();
  }
  const row = value as StoredRow;
  if (row.schemaVersion !== 1 || row.objectKey !== version.objectKey ||
    row.ownerUid !== version.ownerUid || !isGeneration(row.generation) ||
    (row.content !== null && !verifyDocumentIntegrity(
      row.content, version.contentSha256, version.sizeBytes
    ))) {
    return corrupt();
  }
  return row;
};

const nextBudget = (value: unknown): number => {
  let count = 0;
  if (value !== null) {
    if (!exact(value, ["schemaVersion", "count"])) {
      return corrupt();
    }
    const record = value as {schemaVersion: unknown; count: unknown};
    if (record.schemaVersion !== 1 || typeof record.count !== "number" ||
      !Number.isSafeInteger(record.count) || record.count < 1 ||
      record.count > HOSTED_MAX_OBJECT_KEYS) {
      return corrupt();
    }
    count = record.count;
  }
  if (count >= HOSTED_MAX_OBJECT_KEYS) {
    throw new HttpsError("resource-exhausted", "Demo storage limit reached.");
  }
  return count + 1;
};

const makeRow = (
  v: DocumentVersion, generation: string, content: Buffer | null
): StoredRow => ({
  schemaVersion: 1, objectKey: v.objectKey, ownerUid: v.ownerUid,
  generation, content,
});

const metadata = (row: StoredRow): StoredDocumentObject => {
  if (!row.content) {
    return corrupt();
  }
  return Object.freeze({
    generation: row.generation, sizeBytes: row.content.length,
    mimeType: "image/jpeg",
  });
};

// Structurally compatible with the existing storage lifecycle. The provider
// is not selected by any endpoint until the hosted routing phase.
export const createHostedObjectStorage = (
  deps: StorageDependencies
): PrivateDocumentStorage => {
  const clock = deps.clock ?? Date.now;
  const run = async <T>(operation: () => Promise<T>): Promise<T> => {
    deps.guard();
    try {
      return await operation();
    } catch (error) {
      if (error instanceof HttpsError) {
        throw error;
      }
      throw new HttpsError("internal", "Private document storage failed.");
    }
  };
  const provider: PrivateDocumentStorage = {
    providerId: "firestore_hosted",
    createObject: (version, content) => run(async () => {
      const v = requireVersion(version);
      if (v.status !== "pending" || !verifyDocumentIntegrity(
        content, v.contentSha256, v.sizeBytes
      )) {
        return invalid();
      }
      const snapshot = Buffer.from(content);
      if (!verifyDocumentIntegrity(
        snapshot, v.contentSha256, v.sizeBytes
      )) {
        return corrupt();
      }
      validateDocumentFile(snapshot, "image/jpeg");
      const generation = newGeneration();
      return deps.store.transact(keyOf(v), async (tx) => {
        const existing = readRow(await tx.readObject(), v);
        if (existing !== null) {
          throw new HttpsError("already-exists", "Object already exists.");
        }
        const count = nextBudget(await tx.readBudget());
        deps.guard();
        const now = clock();
        if (now < v.reservedAtMs || now >= v.leaseExpiresAtMs ||
          now >= v.expiresAtMs) {
          return invalid();
        }
        const row = makeRow(v, generation, snapshot);
        tx.writeBudget(count);
        tx.writeObject(row);
        return metadata(row);
      });
    }),
    inspectObject: (version) => run(async () => {
      const v = requireVersion(version);
      const row = readRow(await deps.store.read(keyOf(v)), v);
      deps.guard();
      return row?.content ? metadata(row) : null;
    }),
    readVerifiedObject: (version) => run(async () => {
      const v = requireVersion(version);
      if (v.status !== "ready" ||
        !isRetrievableDocumentVersion(v, clock())) {
        return invalid();
      }
      const row = readRow(await deps.store.read(keyOf(v)), v);
      deps.guard();
      if (!isRetrievableDocumentVersion(v, clock())) {
        return invalid();
      }
      if (!row?.content || row.generation !== v.storageGeneration) {
        return corrupt();
      }
      return Buffer.from(row.content);
    }),
    deleteObject: (version, generation) =>
      run<DocumentObjectDeletionResult>(async () => {
        const v = requireVersion(version);
        if (!isGeneration(generation)) {
          return invalid();
        }
        if (v.status === "ready" && v.storageGeneration !== generation) {
          return "generation_not_found";
        }
        return deps.store.transact(keyOf(v), async (tx) => {
          const row = readRow(await tx.readObject(), v);
          deps.guard();
          if (!row?.content || row.generation !== generation) {
            return "generation_not_found";
          }
          tx.writeObject(makeRow(v, generation, null));
          return "deleted";
        });
      }),
    fenceExpiredObject: (version) => run(async () => {
      const v = requireVersion(version);
      if (v.status !== "pending" && v.status !== "ready") {
        return invalid();
      }
      return deps.store.transact(keyOf(v), async (tx) => {
        const row = readRow(await tx.readObject(), v);
        const count = row === null ?
          nextBudget(await tx.readBudget()) : null;
        deps.guard();
        const now = clock();
        if (now < v.reservedAtMs || now < (v.status === "pending" ?
          v.leaseExpiresAtMs : v.expiresAtMs)) {
          return invalid();
        }
        if (v.status === "ready" && row !== null &&
          row.generation !== v.storageGeneration) {
          return corrupt();
        }
        const generation = v.status === "ready" ? v.storageGeneration :
          (row?.generation ?? newGeneration());
        if (count !== null) {
          tx.writeBudget(count);
        }
        tx.writeObject(makeRow(v, generation, null));
      });
    }),
  };
  return Object.freeze(provider);
};

// Internal adapter; callers must supply an explicit environment guard.
// The hosted entry point below retains its original production checks.
export const createFirestoreHostedObjectStore = (
  db: Firestore, guard: () => void
): HostedObjectStore => {
  guard();
  const budget = db.collection(HOSTED_BUDGET).doc("global");
  const store: HostedObjectStore = {
    read: async (key) => {
      guard();
      const snapshot = await db.collection(HOSTED_OBJECTS).doc(key).get();
      return snapshot.exists ? snapshot.data() : null;
    },
    transact: (key, operation) => {
      guard();
      const ref = db.collection(HOSTED_OBJECTS).doc(key);
      return db.runTransaction(async (transaction) => operation({
        readObject: async () => {
          const snapshot = await transaction.get(ref);
          return snapshot.exists ? snapshot.data() : null;
        },
        readBudget: async () => {
          const snapshot = await transaction.get(budget);
          return snapshot.exists ? snapshot.data() : null;
        },
        writeObject: (row) => {
          transaction.set(ref, {...row});
        },
        writeBudget: (count) => {
          transaction.set(budget, {schemaVersion: 1, count});
        },
      }), {maxAttempts: 3});
    },
  };
  return Object.freeze(store);
};

// No Admin initialization or Firestore access at import time.
export const openHostedFirestoreDocumentStorage =
  (): PrivateDocumentStorage => {
    resolveHostedConfiguration(process.env);
    const app = getApp();
    const guard = (): void => {
      resolveHostedConfiguration(process.env);
      assertHostedAdminProject(app.options.projectId);
    };
    guard();
    const store = createFirestoreHostedObjectStore(
      getFirestore(app), guard
    );
    return createHostedObjectStorage({store, guard});
  };
