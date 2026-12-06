import {HttpsError} from "firebase-functions/v2/https";
import {
  isDocumentUuid,
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";
import type {
  ApplicationSubmissionRecord,
} from "../applications/applicationTypes";
import type {
  ReviewState,
  ReviewStatus,
} from "../reviews/reviewTypes";
import {
  readExactReviewRecord,
  isReviewState,
  isReviewPositiveInteger,
} from "../reviews/reviewValidation";

export const TRACKING_SCHEMA_VERSION = 1 as const;
export const MAX_TRACKING_PAGE_SIZE = 10;

export type TrackingStatus =
  "submitted_for_review" |
  ReviewStatus;

export interface TrackingPageRequest {
  readonly limit: number;
  readonly cursor: string | null;
}

export type LeaseAvailability =
  "available" |
  "assigned_to_you" |
  "locked" |
  "closed";

const invalid = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid application tracking request."
  );
};

const corrupted = (): never => {
  throw new HttpsError(
    "data-loss",
    "Application tracking data is invalid."
  );
};

export const parseTrackingPage = (
  input: unknown
): TrackingPageRequest => {
  const record = readExactReviewRecord(
    input,
    ["limit", "cursor"]
  );

  if (
    !record ||
    !isReviewPositiveInteger(record.limit) ||
    record.limit > MAX_TRACKING_PAGE_SIZE ||
    (
      record.cursor !== null &&
      !isDocumentUuid(record.cursor)
    )
  ) {
    return invalid();
  }

  return Object.freeze({
    limit: record.limit,
    cursor: record.cursor,
  });
};

export const parseTrackingApplicationId = (
  input: unknown
): string => {
  const record = readExactReviewRecord(
    input,
    ["applicationId"]
  );

  if (!record || !isDocumentUuid(record.applicationId)) {
    return invalid();
  }

  return record.applicationId;
};

// Application records must first pass the authoritative
// submission validator in the persistence layer.

export const projectTrackingSummary = (
  application: ApplicationSubmissionRecord,
  review: ReviewState | null,
  nowMs = Date.now()
) => {
  if (
    !isReviewPositiveInteger(nowMs) ||
    !isDocumentUuid(application.applicationId) ||
    !isReviewPositiveInteger(application.submittedAtMs) ||
    application.submittedAtMs > nowMs
  ) {
    return corrupted();
  }

  if (
    review !== null &&
    (
      !isReviewState(review) ||
      review.applicationId !== application.applicationId ||
      review.departmentId !== application.departmentId ||
      review.updatedAtMs < application.submittedAtMs ||
      review.updatedAtMs > nowMs
    )
  ) {
    return corrupted();
  }

  const status: TrackingStatus =
    review?.status ?? "submitted_for_review";

  return Object.freeze({
    schemaVersion: TRACKING_SCHEMA_VERSION,
    applicationId: application.applicationId,
    serviceId: application.serviceId,
    categoryId: application.categoryId,
    configurationVersion: application.configurationVersion,
    verificationStatus: application.verificationStatus,
    status,
    submittedAtMs: application.submittedAtMs,
    updatedAtMs:
      review?.updatedAtMs ?? application.submittedAtMs,
    reviewRevision: review?.revision ?? 0,
    documents: Object.freeze(
      application.evidence.map((item) => Object.freeze({
        documentId: item.documentId,
        version: item.version,
        documentTypeId: item.documentTypeId,
      }))
    ),
    prototype: true as const,
    manualVerificationRequired: true as const,
    disclaimer:
      "Internal prototype status only. Not government approval.",
  });
};

export const projectOfficerQueueItem = (
  application: ApplicationSubmissionRecord,
  review: ReviewState | null,
  officerUid: string,
  authorizationVersion: number,
  nowMs = Date.now()
) => {
  if (
    !isDocumentOwnerUid(officerUid) ||
    !isReviewPositiveInteger(authorizationVersion)
  ) {
    return corrupted();
  }

  const summary = projectTrackingSummary(
    application,
    review,
    nowMs
  );

  let leaseAvailability: LeaseAvailability = "available";

  if (review !== null) {
    if (review.status !== "under_review") {
      leaseAvailability = "closed";
    } else {
      const expiresAt = review.reviewLockExpiresAtMs;

      if (!isReviewPositiveInteger(expiresAt)) {
        return corrupted();
      }

      if (expiresAt > nowMs) {
        if (
          review.assignedOfficerUid === officerUid &&
          review.reviewerAuthorizationVersion ===
            authorizationVersion
        ) {
          leaseAvailability = "assigned_to_you";
        } else {
          leaseAvailability = "locked";
        }
      }
    }
  }

  return Object.freeze({
    ...summary,
    leaseAvailability,
    boundEvidenceExpired: application.evidence.some(
      (item) => item.expiresAtMs <= nowMs
    ),
  });
};
