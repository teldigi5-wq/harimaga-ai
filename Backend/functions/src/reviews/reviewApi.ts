import {
  HttpsError,
  onCall,
} from "firebase-functions/v2/https";
import type {
  CallableRequest,
} from "firebase-functions/v2/https";
import {db} from "../config/firebase";
import {
  isDocumentUuid,
} from "../storage/documentStorageValidation";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {
  openPrivateDocumentDatabase,
} from "../storage/openPrivateDocumentDatabase";
import {
  parseClaimReviewRequest,
  parseCompleteReviewRequest,
  readExactReviewRecord,
} from "./reviewValidation";
import {
  authorizeReviewOfficer,
  claimStoredReview,
  readStoredReviewEvidence,
  completeStoredReview,
  toPublicReview,
} from "./reviewPersistence";

export const REVIEW_API_WINDOW_MS = 60000;
export const REVIEW_API_REQUEST_LIMIT = 20;

const options = {
  region: "asia-south1",
  memory: "512MiB" as const,
  concurrency: 1,
  maxInstances: 1,
  timeoutSeconds: 60,
};

const authorizeAndLimit = async (
  request: CallableRequest
): Promise<void> => {
  await db.runTransaction(async (transaction) => {
    const actor = await authorizeReviewOfficer(
      request,
      transaction
    );

    const reference = db
      .collection("reviewApiRateLimits")
      .doc(actor.uid);

    const snapshot = await transaction.get(reference);

    const windowStartMs = Math.floor(
      Date.now() / REVIEW_API_WINDOW_MS
    ) * REVIEW_API_WINDOW_MS;

    let count = 0;

    if (snapshot.exists) {
      const data = readExactReviewRecord(
        snapshot.data(),
        ["windowStartMs", "count"]
      );

      if (
        !data ||
        typeof data.windowStartMs !== "number" ||
        !Number.isSafeInteger(data.windowStartMs) ||
        data.windowStartMs <= 0 ||
        data.windowStartMs % REVIEW_API_WINDOW_MS !== 0 ||
        data.windowStartMs > windowStartMs ||
        typeof data.count !== "number" ||
        !Number.isSafeInteger(data.count) ||
        data.count < 0 ||
        data.count > REVIEW_API_REQUEST_LIMIT
      ) {
        throw new HttpsError(
          "data-loss",
          "Review quota verification failed."
        );
      }

      if (data.windowStartMs === windowStartMs) {
        count = data.count;
      }
    }

    if (count >= REVIEW_API_REQUEST_LIMIT) {
      throw new HttpsError(
        "resource-exhausted",
        "Officer review rate limit reached."
      );
    }

    assertLocalDocumentStorageEnvironment();

    transaction.set(reference, {
      windowStartMs,
      count: count + 1,
    });
  });
};

const noStore = (request: CallableRequest): void => {
  request.rawRequest.res?.setHeader(
    "Cache-Control",
    "no-store"
  );
};

export const claimApplicationReview = onCall(
  options,
  async (request) => {
    await authorizeAndLimit(request);

    const input = parseClaimReviewRequest(request.data);

    const result = await claimStoredReview(
      request,
      input.applicationId
    );

    noStore(request);

    return toPublicReview(result);
  }
);

export const getApplicationReviewEvidence = onCall(
  options,
  async (request) => {
    await authorizeAndLimit(request);

    const input = readExactReviewRecord(
      request.data,
      ["applicationId", "lockId", "documentId"]
    );

    if (
      !input ||
      !isDocumentUuid(input.applicationId) ||
      !isDocumentUuid(input.lockId) ||
      !isDocumentUuid(input.documentId)
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Invalid review evidence request."
      );
    }

    const connection = openPrivateDocumentDatabase();

    try {
      const result = await readStoredReviewEvidence(
        request,
        connection.storage,
        input.applicationId,
        input.lockId,
        input.documentId
      );

      noStore(request);

      return result;
    } finally {
      connection.close();
    }
  }
);

export const completeApplicationReview = onCall(
  options,
  async (request) => {
    await authorizeAndLimit(request);

    const input = parseCompleteReviewRequest(request.data);

    const connection = openPrivateDocumentDatabase();

    try {
      const result = await completeStoredReview(
        request,
        connection.storage,
        input
      );

      noStore(request);

      return toPublicReview(result);
    } finally {
      connection.close();
    }
  }
);
