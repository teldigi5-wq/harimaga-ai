import {types} from "node:util";
import {HttpsError} from "firebase-functions/v2/https";
import {
  isDocumentUuid,
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";
import {
  REVIEW_LOCK_DURATION_MS,
} from "./reviewTypes";
import type {
  ClaimReviewRequest,
  CompleteReviewRequest,
  ReviewState,
  ReviewOutcome,
} from "./reviewTypes";

export const readExactReviewRecord = (
  input: unknown,
  keys: readonly string[]
): Record<string, unknown> | null => {
  if (
    typeof input !== "object" ||
    input === null ||
    types.isProxy(input) ||
    Array.isArray(input)
  ) {
    return null;
  }

  const prototype = Object.getPrototypeOf(input);

  if (
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    return null;
  }

  if (Reflect.ownKeys(input).length !== keys.length) {
    return null;
  }

  const record: Record<string, unknown> = {};

  for (const key of keys) {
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
      return null;
    }

    record[key] = descriptor.value;
  }

  return record;
};

export const isReviewPositiveInteger = (
  input: unknown
): input is number =>
  typeof input === "number" &&
  Number.isSafeInteger(input) &&
  input > 0;

export const isReviewOutcome = (
  input: unknown
): input is ReviewOutcome =>
  input === "review_completed" ||
  input === "correction_requested";

const invalid = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid officer review request."
  );
};

export const parseClaimReviewRequest = (
  input: unknown
): ClaimReviewRequest => {
  const record = readExactReviewRecord(
    input,
    ["applicationId"]
  );

  if (!record || !isDocumentUuid(record.applicationId)) {
    return invalid();
  }

  return Object.freeze({
    applicationId: record.applicationId,
  });
};

export const parseCompleteReviewRequest = (
  input: unknown
): CompleteReviewRequest => {
  const record = readExactReviewRecord(
    input,
    ["applicationId", "lockId", "outcome"]
  );

  if (
    !record ||
    !isDocumentUuid(record.applicationId) ||
    !isDocumentUuid(record.lockId) ||
    !isReviewOutcome(record.outcome)
  ) {
    return invalid();
  }

  return Object.freeze({
    applicationId: record.applicationId,
    lockId: record.lockId,
    outcome: record.outcome,
  });
};

export const isReviewState = (
  input: unknown
): input is ReviewState => {
  const record = readExactReviewRecord(input, [
    "schemaVersion",
    "applicationId",
    "departmentId",
    "status",
    "assignedOfficerUid",
    "reviewerAuthorizationVersion",
    "reviewLockOwnerUid",
    "reviewLockId",
    "reviewLockExpiresAtMs",
    "revision",
    "updatedAtMs",
    "prototype",
    "manualVerificationRequired",
  ]);

  if (
    !record ||
    record.schemaVersion !== 1 ||
    !isDocumentUuid(record.applicationId) ||
    record.departmentId !==
      "department_immigration_emigration" ||
    !isDocumentOwnerUid(record.assignedOfficerUid) ||
    !isReviewPositiveInteger(
      record.reviewerAuthorizationVersion
    ) ||
    !isReviewPositiveInteger(record.revision) ||
    !isReviewPositiveInteger(record.updatedAtMs) ||
    record.prototype !== true ||
    record.manualVerificationRequired !== true
  ) {
    return false;
  }

  if (record.status === "under_review") {
    return (
      record.reviewLockOwnerUid ===
        record.assignedOfficerUid &&
      isDocumentUuid(record.reviewLockId) &&
      isReviewPositiveInteger(
        record.reviewLockExpiresAtMs
      ) &&
      record.reviewLockExpiresAtMs ===
        record.updatedAtMs + REVIEW_LOCK_DURATION_MS
    );
  }

  return isReviewOutcome(record.status) &&
    record.reviewLockOwnerUid === null &&
    record.reviewLockId === null &&
    record.reviewLockExpiresAtMs === null;
};
