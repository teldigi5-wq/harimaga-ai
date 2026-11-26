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
  parseApplicationSubmission,
} from "./applicationRequest";
import {
  createApplicationPersistence,
  toPublicSubmission,
  verifySubmissionCitizen,
} from "./applicationPersistence";

export const APPLICATION_WINDOW_MS = 60000;
export const APPLICATION_REQUEST_LIMIT = 6;

const authorizeAndLimit = async (
  request: CallableRequest
): Promise<string> => {
  const identity =
    await verifyDemoCallableIdentity(request);

  assertLocalDocumentStorageEnvironment();

  if (!isDocumentOwnerUid(identity.uid)) {
    throw new HttpsError(
      "permission-denied",
      "Application authorization denied."
    );
  }

  await db.runTransaction(async (transaction) => {
    await verifySubmissionCitizen(
      request,
      identity.uid,
      transaction
    );

    const reference = db
      .collection("applicationApiRateLimits")
      .doc(identity.uid);

    const snapshot = await transaction.get(reference);

    const windowStartMs = Math.floor(
      Date.now() / APPLICATION_WINDOW_MS
    ) * APPLICATION_WINDOW_MS;

    let count = 0;

    if (snapshot.exists) {
      const data = snapshot.data();

      if (
        !data ||
        Object.keys(data).length !== 2 ||
        typeof data.windowStartMs !== "number" ||
        !Number.isSafeInteger(data.windowStartMs) ||
        data.windowStartMs <= 0 ||
        data.windowStartMs % APPLICATION_WINDOW_MS !== 0 ||
        data.windowStartMs > windowStartMs ||
        typeof data.count !== "number" ||
        !Number.isSafeInteger(data.count) ||
        data.count < 0 ||
        data.count > APPLICATION_REQUEST_LIMIT
      ) {
        throw new HttpsError(
          "data-loss",
          "Application quota verification failed."
        );
      }

      if (data.windowStartMs === windowStartMs) {
        count = data.count;
      }
    }

    if (count >= APPLICATION_REQUEST_LIMIT) {
      throw new HttpsError(
        "resource-exhausted",
        "Application submission rate limit reached."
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

export const submitApplication = onCall(
  {
    region: "asia-south1",
    memory: "512MiB",
    concurrency: 1,
    maxInstances: 1,
    timeoutSeconds: 60,
  },
  async (request) => {
    const ownerUid = await authorizeAndLimit(request);

    const input = parseApplicationSubmission(request.data);

    assertLocalDocumentStorageEnvironment();

    const connection = openPrivateDocumentDatabase();

    try {
      const access = createCitizenDocumentAccess(
        connection.storage
      );

      const submit = createApplicationPersistence(access);

      const record = await submit(
        request,
        ownerUid,
        input
      );

      // Recheck current identity before returning
      // the immutable submission acknowledgement.

      await db.runTransaction(async (transaction) => {
        await verifySubmissionCitizen(
          request,
          ownerUid,
          transaction
        );
      });

      assertLocalDocumentStorageEnvironment();

      request.rawRequest.res?.setHeader(
        "Cache-Control",
        "no-store"
      );

      return toPublicSubmission(record);
    } finally {
      connection.close();
    }
  }
);
