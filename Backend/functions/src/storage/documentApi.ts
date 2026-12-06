import {assertRuntimeEvidencePayload} from "./hostedEvidencePolicy";
import {createDocumentOperation} from "./documentIdempotency";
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
  createCitizenDocumentAccess,
} from "./citizenDocumentAccess";

import {
  assertRuntimeDocumentEnvironment,
  openRuntimeDocumentDatabase,
} from "./runtimeDocumentDatabase";
import {
  isDocumentOwnerUid,
} from "./documentStorageValidation";
import type {
  PublicDocumentMetadata,
} from "./documentStorageTypes";
import {
  parseDocumentReadRequest,
  parseDocumentWriteRequest,
  toPublicDocumentMetadata,
} from "./documentApiContracts";
import type {
  DocumentApiWriteMode,
  DocumentReadResponse,
} from "./documentApiContracts";

export const DOCUMENT_API_WINDOW_MS = 60000;
export const DOCUMENT_API_WRITE_LIMIT = 8;
export const DOCUMENT_API_READ_LIMIT = 20;

type DocumentApiOperation = "read" | "write";

const authorizeAndLimit = async (
  request: CallableRequest,
  operation: DocumentApiOperation
): Promise<string> => {
  const identity =
    await verifyDemoCallableIdentity(request);

  assertRuntimeDocumentEnvironment();

  if (!isDocumentOwnerUid(identity.uid)) {
    throw new HttpsError(
      "permission-denied",
      "Document authorization denied."
    );
  }

  await db.runTransaction(async (transaction) => {
    assertRuntimeDocumentEnvironment();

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
      .collection("documentApiRateLimits")
      .doc(identity.uid);

    const snapshot = await transaction.get(reference);

    const now = Date.now();

    const windowStartMs = Math.floor(
      now / DOCUMENT_API_WINDOW_MS
    ) * DOCUMENT_API_WINDOW_MS;

    let writes = 0;
    let reads = 0;

    if (snapshot.exists) {
      const current = snapshot.data();

      if (
        !current ||
        Object.keys(current).length !== 3 ||
        typeof current.windowStartMs !== "number" ||
        !Number.isSafeInteger(current.windowStartMs) ||
        current.windowStartMs <= 0 ||
        current.windowStartMs %
          DOCUMENT_API_WINDOW_MS !== 0 ||
        current.windowStartMs > windowStartMs ||
        typeof current.writes !== "number" ||
        !Number.isSafeInteger(current.writes) ||
        current.writes < 0 ||
        current.writes > DOCUMENT_API_WRITE_LIMIT ||
        typeof current.reads !== "number" ||
        !Number.isSafeInteger(current.reads) ||
        current.reads < 0 ||
        current.reads > DOCUMENT_API_READ_LIMIT
      ) {
        throw new HttpsError(
          "data-loss",
          "Document quota verification failed."
        );
      }

      if (current.windowStartMs === windowStartMs) {
        writes = current.writes;
        reads = current.reads;
      }
    }

    if (operation === "write") {
      if (writes >= DOCUMENT_API_WRITE_LIMIT) {
        throw new HttpsError(
          "resource-exhausted",
          "Document upload rate limit reached."
        );
      }

      writes++;
    } else {
      if (reads >= DOCUMENT_API_READ_LIMIT) {
        throw new HttpsError(
          "resource-exhausted",
          "Document retrieval rate limit reached."
        );
      }

      reads++;
    }

    assertRuntimeDocumentEnvironment();

    transaction.set(reference, {
      windowStartMs,
      writes,
      reads,
    });
  });

  return identity.uid;
};

const writeDocument = async (
  request: CallableRequest,
  mode: DocumentApiWriteMode
): Promise<PublicDocumentMetadata> => {
  request.rawRequest.res?.setHeader(
    "Cache-Control",
    "no-store"
  );

  const ownerUid = await authorizeAndLimit(request, "write");

  const input = parseDocumentWriteRequest(
    request.data,
    mode
  );

  assertRuntimeEvidencePayload(input.payload);

  assertRuntimeDocumentEnvironment();

  const connection = openRuntimeDocumentDatabase();

  try {
    const operation = createDocumentOperation(
      db,
      ownerUid,
      input,
      mode
    );

    const access = createCitizenDocumentAccess(
      connection.storage,
      operation.recordReservation
    );

    const existing = await operation.replay(
      request,
      access
    );

    if (existing) {
      return existing;
    }

    try {
      const ready = await access.persistOwnDocument(
        request,
        input.documentId,
        input.context,
        input.payload,
        mode
      );

      return toPublicDocumentMetadata(ready);
    } catch (error) {
      // A concurrent transaction or lost commit response
      // may have created the operation record.

      const replayed = await operation.replay(
        request,
        access
      );

      if (replayed) {
        return replayed;
      }

      throw error;
    }
  } finally {
    connection.close();
  }
};

const readDocument = async (
  request: CallableRequest
): Promise<DocumentReadResponse> => {
  request.rawRequest.res?.setHeader(
    "Cache-Control",
    "no-store"
  );

  await authorizeAndLimit(request, "read");

  const input = parseDocumentReadRequest(
    request.data
  );

  assertRuntimeDocumentEnvironment();

  const connection = openRuntimeDocumentDatabase();

  try {
    const access = createCitizenDocumentAccess(
      connection.storage
    );

    const result = await access.readOwnDocument(
      request,
      input.documentId,
      input.version
    );

    return Object.freeze({
      metadata: toPublicDocumentMetadata(
        result.metadata
      ),
      contentBase64:
        result.content.toString("base64"),
    });
  } finally {
    connection.close();
  }
};

const options = {
  region: "asia-south1",
  memory: "512MiB" as const,
  concurrency: 1,
  maxInstances: 1,
  timeoutSeconds: 60,
};

export const uploadDocument = onCall(
  options,
  async (request) =>
    writeDocument(request, "create")
);

export const replaceDocument = onCall(
  options,
  async (request) =>
    writeDocument(request, "append")
);

export const getDocument = onCall(
  options,
  readDocument
);
