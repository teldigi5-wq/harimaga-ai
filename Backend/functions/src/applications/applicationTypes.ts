import type {
  ReadinessDocumentReference,
  ReadinessRequest,
} from "../readiness/readinessTypes";

export const APPLICATION_SCHEMA_VERSION = 1 as const;

export interface ApplicationSubmissionRequest
  extends ReadinessRequest {
  readonly idempotencyKey: string;
  readonly acknowledgePrototype: true;
}

export interface ApplicationEvidenceReference
  extends ReadinessDocumentReference {
  readonly documentTypeId:
    "national_identity_card" | "birth_certificate";
  readonly contentSha256: string;
  readonly reservationId: string;
  readonly storageGeneration: string;
  readonly expiresAtMs: number;
}

export interface ApplicationSubmissionRecord {
  readonly schemaVersion:
    typeof APPLICATION_SCHEMA_VERSION;
  readonly applicationId: string;
  readonly ownerUid: string;
  readonly serviceId: "passport_service";
  readonly categoryId: "new_passport";
  readonly departmentId:
    "department_immigration_emigration";
  readonly internalServiceCode: "INTERNAL-PP-01";
  readonly configurationVersion: string;
  readonly verificationStatus: "unverified_prototype";
  readonly status: "submitted_for_review";
  readonly readinessStatus: "requires_review";
  readonly consistencyMode: "not_run";
  readonly submittedAtMs: number;
  readonly requestFingerprint: string;
  readonly evidence:
    readonly ApplicationEvidenceReference[];
  readonly prototype: true;
  readonly manualVerificationRequired: true;
  readonly acknowledgePrototype: true;
}
