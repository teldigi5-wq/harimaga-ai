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
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {
  openPrivateDocumentDatabase,
} from "../storage/openPrivateDocumentDatabase";
import {
  createCitizenDocumentAccess,
} from "../storage/citizenDocumentAccess";
import {
  parseReadinessRequest,
} from "./readinessRequest";
import {
  createStoredReadiness,
} from "./storedReadiness";
import {
  verifyReadinessCurrentSnapshot,
} from "./readinessSnapshot";

export const READINESS_WINDOW_MS = 60000;
export const READINESS_REQUEST_LIMIT = 6;

const authorizeAndLimit = async (
  request: CallableRequest
): Promise<string> => {
  const identity =
    await verifyDemoCallableIdentity(request);

  assertLocalDocumentStorageEnvironment();

  if (!isDocumentOwnerUid(identity.uid)) {
    throw new HttpsError(
      "permission-denied",
      "Readiness authorization denied."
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
      .collection("readinessApiRateLimits")
      .doc(identity.uid);

    const snapshot = await transaction.get(reference);

    const windowStartMs = Math.floor(
      Date.now() / READINESS_WINDOW_MS
    ) * READINESS_WINDOW_MS;

    let count = 0;

    if (snapshot.exists) {
      const data = snapshot.data();

      if (
        !data ||
        Object.keys(data).length !== 2 ||
        typeof data.windowStartMs !== "number" ||
        !Number.isSafeInteger(data.windowStartMs) ||
        data.windowStartMs <= 0 ||
        data.windowStartMs % READINESS_WINDOW_MS !== 0 ||
        data.windowStartMs > windowStartMs ||
        typeof data.count !== "number" ||
        !Number.isSafeInteger(data.count) ||
        data.count < 0 ||
        data.count > READINESS_REQUEST_LIMIT
      ) {
        throw new HttpsError(
          "data-loss",
          "Readiness quota verification failed."
        );
      }

      if (data.windowStartMs === windowStartMs) {
        count = data.count;
      }
    }

    if (count >= READINESS_REQUEST_LIMIT) {
      throw new HttpsError(
        "resource-exhausted",
        "Readiness assessment rate limit reached."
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

export const assessApplicationReadiness = onCall(
  {
    region: "asia-south1",
    memory: "512MiB",
    concurrency: 1,
    maxInstances: 1,
    timeoutSeconds: 60,
  },
  async (request) => {
    const ownerUid = await authorizeAndLimit(request);

    const input = parseReadinessRequest(request.data);

    assertLocalDocumentStorageEnvironment();

    if (request.auth?.uid !== ownerUid) {
      throw new HttpsError(
        "permission-denied",
        "Readiness authorization denied."
      );
    }

    const connection = openPrivateDocumentDatabase();

    try {
      const access = createCitizenDocumentAccess(
        connection.storage
      );

      const assess = createStoredReadiness(
        access,
        verifyReadinessCurrentSnapshot
      );

      const result = await assess(request, input);

      assertLocalDocumentStorageEnvironment();

      request.rawRequest.res?.setHeader(
        "Cache-Control",
        "no-store"
      );

      return result;
    } finally {
      connection.close();
    }
  }
);
