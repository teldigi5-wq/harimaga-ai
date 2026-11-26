import {HttpsError} from "firebase-functions/v2/https";
import {
  requireOfficerDepartment,
} from "../security/authorizationGuards";
import type {
  AuthorizationGrant,
} from "../security/authorizationGuards";
import {
  requireAssignedOfficer,
} from "../security/resourceAuthorization";
import {
  isDocumentUuid,
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";
import {
  REVIEW_LOCK_DURATION_MS,
  REVIEW_SCHEMA_VERSION,
} from "./reviewTypes";
import type {
  ReviewTarget,
  ReviewState,
  ReviewOutcome,
} from "./reviewTypes";
import {
  isReviewState,
  isReviewPositiveInteger,
  isReviewOutcome,
} from "./reviewValidation";

const deny = (): never => {
  throw new HttpsError(
    "permission-denied",
    "Officer review authorization denied."
  );
};

const invalidState = (): never => {
  throw new HttpsError(
    "data-loss",
    "Invalid authoritative review state."
  );
};

const unavailable = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Application review is unavailable."
  );
};

const validateTarget = (
  target: ReviewTarget,
  previous: ReviewState | null,
  nowMs: number
): void => {
  if (
    !target ||
    !isDocumentUuid(target.applicationId) ||
    target.departmentId !==
      "department_immigration_emigration" ||
    !isReviewPositiveInteger(nowMs) ||
    !Number.isSafeInteger(
      nowMs + REVIEW_LOCK_DURATION_MS
    )
  ) {
    return invalidState();
  }

  if (previous !== null) {
    if (
      !isReviewState(previous) ||
      previous.applicationId !== target.applicationId ||
      previous.departmentId !== target.departmentId ||
      previous.updatedAtMs > nowMs
    ) {
      return invalidState();
    }
  }
};

const nextRevision = (
  previous: ReviewState | null
): number => {
  const revision = previous ?
    previous.revision + 1 : 1;

  if (!isReviewPositiveInteger(revision)) {
    return invalidState();
  }

  return revision;
};

export const claimReview = (
  target: ReviewTarget,
  previous: ReviewState | null,
  grant: AuthorizationGrant,
  officerUid: string,
  newLockId: string,
  nowMs = Date.now()
): ReviewState => {
  validateTarget(target, previous, nowMs);

  requireOfficerDepartment(
    grant,
    target.departmentId
  );

  if (
    grant.role !== "officer" ||
    !isDocumentOwnerUid(officerUid) ||
    !isReviewPositiveInteger(
      grant.authorizationVersion
    ) ||
    !isDocumentUuid(newLockId)
  ) {
    return deny();
  }

  if (previous !== null) {
    if (previous.status !== "under_review") {
      return unavailable();
    }

    const expiresAt = previous.reviewLockExpiresAtMs;

    if (!isReviewPositiveInteger(expiresAt)) {
      return invalidState();
    }

    if (expiresAt > nowMs) {
      if (
        previous.assignedOfficerUid === officerUid &&
        previous.reviewerAuthorizationVersion ===
          grant.authorizationVersion
      ) {
        // Idempotent claim; does not renew the lease.

        return Object.freeze({...previous});
      }

      throw new HttpsError(
        "aborted",
        "Application is already under review."
      );
    }

    if (newLockId === previous.reviewLockId) {
      return invalidState();
    }
  }

  const result: ReviewState = {
    schemaVersion: REVIEW_SCHEMA_VERSION,
    applicationId: target.applicationId,
    departmentId: target.departmentId,
    status: "under_review",
    assignedOfficerUid: officerUid,
    reviewerAuthorizationVersion:
      grant.authorizationVersion,
    reviewLockOwnerUid: officerUid,
    reviewLockId: newLockId,
    reviewLockExpiresAtMs:
      nowMs + REVIEW_LOCK_DURATION_MS,
    revision: nextRevision(previous),
    updatedAtMs: nowMs,
    prototype: true,
    manualVerificationRequired: true,
  };

  return Object.freeze(result);
};

export const requireActiveReviewLock = (
  target: ReviewTarget,
  current: ReviewState,
  grant: AuthorizationGrant,
  officerUid: string,
  lockId: string,
  nowMs = Date.now()
): void => {
  validateTarget(target, current, nowMs);

  if (
    !current ||
    current.status !== "under_review" ||
    grant.role !== "officer" ||
    !isDocumentOwnerUid(officerUid) ||
    !isDocumentUuid(lockId) ||
    current.reviewLockId !== lockId ||
    current.reviewerAuthorizationVersion !==
      grant.authorizationVersion
  ) {
    return deny();
  }

  requireAssignedOfficer(
    grant,
    officerUid,
    current,
    nowMs
  );
};

// Pure state transition only.
// The persistence layer must verify stored evidence
// before executing and committing this transition.

export const completeReview = (
  target: ReviewTarget,
  current: ReviewState,
  grant: AuthorizationGrant,
  officerUid: string,
  lockId: string,
  outcome: ReviewOutcome,
  nowMs = Date.now()
): ReviewState => {
  requireActiveReviewLock(
    target,
    current,
    grant,
    officerUid,
    lockId,
    nowMs
  );

  if (!isReviewOutcome(outcome)) {
    throw new HttpsError(
      "invalid-argument",
      "Unsupported review outcome."
    );
  }

  return Object.freeze({
    ...current,
    status: outcome,
    reviewLockOwnerUid: null,
    reviewLockId: null,
    reviewLockExpiresAtMs: null,
    revision: nextRevision(current),
    updatedAtMs: nowMs,
  });
};
