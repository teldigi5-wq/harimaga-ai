export const REVIEW_SCHEMA_VERSION = 1 as const;

export const REVIEW_LOCK_DURATION_MS = 5 * 60 * 1000;

export type ReviewOutcome =
  "review_completed" |
  "correction_requested";

export type ReviewStatus =
  "under_review" |
  ReviewOutcome;

export interface ReviewTarget {
  readonly applicationId: string;
  readonly departmentId:
    "department_immigration_emigration";
}

export interface ReviewState extends ReviewTarget {
  readonly schemaVersion: typeof REVIEW_SCHEMA_VERSION;
  readonly status: ReviewStatus;
  readonly assignedOfficerUid: string;
  readonly reviewerAuthorizationVersion: number;
  readonly reviewLockOwnerUid: string | null;
  readonly reviewLockId: string | null;
  readonly reviewLockExpiresAtMs: number | null;
  readonly revision: number;
  readonly updatedAtMs: number;
  readonly prototype: true;
  readonly manualVerificationRequired: true;
}

export interface ClaimReviewRequest {
  readonly applicationId: string;
}

export interface CompleteReviewRequest {
  readonly applicationId: string;
  readonly lockId: string;
  readonly outcome: ReviewOutcome;
}
