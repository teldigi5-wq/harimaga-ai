import {types} from "node:util";
import {
  HttpsError,
  onCall,
} from "firebase-functions/v2/https";
import type {
  CallableRequest,
} from "firebase-functions/v2/https";
import {db} from "../config/firebase";
import {
  verifyDemoCallableIdentity,
} from "../security/callableAuthorization";
import {
  readAuthorizationGrant,
} from "../security/authorizationRepository";
import {
  requireCitizenOwnership,
} from "../security/resourceAuthorization";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {
  isDocumentOwnerUid,
  isRetrievableDocumentVersion,
} from "../storage/documentStorageValidation";
import {
  parseDocumentReadRequest,
} from "../storage/documentApiContracts";
import {
  createCitizenDocumentAccess,
} from "../storage/citizenDocumentAccess";
import {
  createDocumentMetadataRepository,
} from "../storage/documentMetadataRepository";
import {
  openPrivateDocumentDatabase,
} from "../storage/openPrivateDocumentDatabase";
import type {
  ReadyDocumentVersion,
} from "../storage/documentStorageTypes";
import {
  createGeminiConsistencyExtractor,
} from "./geminiConsistencyExtractor";
import {
  createStoredDocumentConsistency,
} from "./storedDocumentConsistency";

export const CONSISTENCY_WINDOW_MS = 60000;
export const CONSISTENCY_REQUEST_LIMIT = 4;

const invalidRequest = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid consistency verification request."
  );
};

export const parseConsistencyRequest = (
  input: unknown
) => {
  if (
    typeof input !== "object" ||
    input === null ||
    types.isProxy(input) ||
    Array.isArray(input)
  ) {
    return invalidRequest();
  }

  const prototype = Object.getPrototypeOf(input);

  if (
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    return invalidRequest();
  }

  if (Reflect.ownKeys(input).length !== 2) {
    return invalidRequest();
  }

  const fields: Record<string, unknown> = {};

  for (const key of ["firstDocument", "secondDocument"]) {
    const descriptor =
      Object.getOwnPropertyDescriptor(input, key);

    if (
      !descriptor ||
      !descriptor.enumerable ||
      !Object.prototype.hasOwnProperty.call(
        descriptor,
        "value"
      )
    ) {
      return invalidRequest();
    }

    fields[key] = descriptor.value;
  }

  const firstDocument = parseDocumentReadRequest(
    fields.firstDocument
  );

  const secondDocument = parseDocumentReadRequest(
    fields.secondDocument
  );

  if (
    firstDocument.documentId === secondDocument.documentId
  ) {
    return invalidRequest();
  }

  return Object.freeze({
    firstDocument,
    secondDocument,
  });
};

const authorizeAndLimit = async (
  request: CallableRequest
): Promise<string> => {
  const identity = await verifyDemoCallableIdentity(request);

  assertLocalDocumentStorageEnvironment();

  if (!isDocumentOwnerUid(identity.uid)) {
    throw new HttpsError(
      "permission-denied",
      "Consistency authorization denied."
    );
  }

  await db.runTransaction(async (transaction) => {
    assertLocalDocumentStorageEnvironment();

    const grant = await readAuthorizationGrant(
      identity.uid,
      identity.claimedRole,
      identity.claimedVersion,
      transaction
    );

    requireCitizenOwnership(
      grant,
      identity.uid,
      identity.uid
    );

    const reference = db
      .collection("consistencyApiRateLimits")
      .doc(identity.uid);

    const snapshot = await transaction.get(reference);

    const windowStartMs = Math.floor(
      Date.now() / CONSISTENCY_WINDOW_MS
    ) * CONSISTENCY_WINDOW_MS;

    let count = 0;

    if (snapshot.exists) {
      const data = snapshot.data();

      if (
        !data ||
        Object.keys(data).length !== 2 ||
        typeof data.windowStartMs !== "number" ||
        !Number.isSafeInteger(data.windowStartMs) ||
        data.windowStartMs <= 0 ||
        data.windowStartMs % CONSISTENCY_WINDOW_MS !== 0 ||
        data.windowStartMs > windowStartMs ||
        typeof data.count !== "number" ||
        !Number.isSafeInteger(data.count) ||
        data.count < 0 ||
        data.count > CONSISTENCY_REQUEST_LIMIT
      ) {
        throw new HttpsError(
          "data-loss",
          "Consistency quota verification failed."
        );
      }

      if (data.windowStartMs === windowStartMs) {
        count = data.count;
      }
    }

    if (count >= CONSISTENCY_REQUEST_LIMIT) {
      throw new HttpsError(
        "resource-exhausted",
        "Consistency verification rate limit reached."
      );
    }

    assertLocalDocumentStorageEnvironment();

    transaction.set(reference, {
      windowStartMs,
      count: count + 1,
    });
  });

  return identity.uid;
};

const sameMetadata = (
  original: ReadyDocumentVersion,
  current: ReadyDocumentVersion
): boolean => {
  const keys = Object.keys(original);

  return keys.length === Object.keys(current).length &&
    keys.every((key) =>
      Object.prototype.hasOwnProperty.call(current, key) &&
      Reflect.get(original, key) === Reflect.get(current, key)
    );
};

const verifyPairSnapshot = async (
  request: CallableRequest,
  ownerUid: string,
  records: readonly ReadyDocumentVersion[]
): Promise<void> => {
  assertLocalDocumentStorageEnvironment();

  if (records.length !== 2) {
    throw new HttpsError(
      "internal",
      "Consistency evidence snapshot is incomplete."
    );
  }

  const repository = createDocumentMetadataRepository(db);

  await db.runTransaction(async (transaction) => {
    const identity = await verifyDemoCallableIdentity(request);

    if (identity.uid !== ownerUid) {
      throw new HttpsError(
        "permission-denied",
        "Consistency authorization denied."
      );
    }

    const grant = await readAuthorizationGrant(
      identity.uid,
      identity.claimedRole,
      identity.claimedVersion,
      transaction
    );

    requireCitizenOwnership(
      grant,
      identity.uid,
      ownerUid
    );

    for (const original of records) {
      const series = await repository.readSeries(
        ownerUid,
        original.documentId,
        transaction
      );

      if (!series || original.version >= series.nextVersion) {
        throw new HttpsError(
          "not-found",
          "Document evidence is no longer available."
        );
      }

      const current = await repository.readVersion(
        series,
        original.version,
        transaction
      );

      if (
        !current ||
        current.status !== "ready" ||
        !sameMetadata(original, current) ||
        !isRetrievableDocumentVersion(current, Date.now())
      ) {
        throw new HttpsError(
          "not-found",
          "Document evidence is no longer available."
        );
      }
    }
  });

  if (
    records.some((record) =>
      !isRetrievableDocumentVersion(record, Date.now())
    )
  ) {
    throw new HttpsError(
      "not-found",
      "Document evidence is no longer available."
    );
  }
};

export const verifyDocumentConsistency = onCall(
  {
    region: "asia-south1",
    memory: "512MiB",
    concurrency: 1,
    maxInstances: 1,
    timeoutSeconds: 60,
  },
  async (request) => {
    const ownerUid = await authorizeAndLimit(request);

    const input = parseConsistencyRequest(request.data);

    assertLocalDocumentStorageEnvironment();

    const connection = openPrivateDocumentDatabase();

    try {
      const access = createCitizenDocumentAccess(
        connection.storage
      );

      const snapshots = new Map<string, ReadyDocumentVersion>();

      // Capture only metadata returned by authorized reads.

      const trackedAccess = {
        ...access,
        readOwnDocument: async (
          caller: CallableRequest,
          documentId: string,
          version: number
        ) => {
          const result = await access.readOwnDocument(
            caller,
            documentId,
            version
          );

          snapshots.set(documentId, result.metadata);

          return result;
        },
      };

      // No external model calls are permitted in this endpoint.
      // Simulated extraction must never fabricate positive evidence.

      const extract = createGeminiConsistencyExtractor({
        generateContent: async () => ({
          text: JSON.stringify({
            detectedDocumentType: "unknown",
            isReadable: null,
            fullName: null,
            dateOfBirth: null,
          }),
          candidates: [{finishReason: "STOP"}],
        }),
      });

      const verify = createStoredDocumentConsistency(
        trackedAccess,
        extract
      );

      const result = await verify(
        request,
        input.firstDocument,
        input.secondDocument
      );

      await verifyPairSnapshot(
        request,
        ownerUid,
        Array.from(snapshots.values())
      );

      assertLocalDocumentStorageEnvironment();

      request.rawRequest.res?.setHeader(
        "Cache-Control",
        "no-store"
      );

      return Object.freeze({
        ...result,
        provider: "mock" as const,
        simulated: true as const,
        disclaimer:
          "Simulated extraction. No AI analysis occurred. " +
          "Manual verification required.",
      });
    } finally {
      connection.close();
    }
  }
);
