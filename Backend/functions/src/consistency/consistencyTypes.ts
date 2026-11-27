export const CONSISTENCY_SCHEMA_VERSION = 1 as const;

export type ComparableDocumentType =
  "national_identity_card" |
  "birth_certificate";

export type ComparableField =
  "fullName" |
  "dateOfBirth";

export type ConsistencyStatus =
  "match" |
  "discrepancy" |
  "insufficient_evidence" |
  "invalid_evidence" |
  "manual_review";

export type ConsistencyReason =
  "normalized_values_match" |
  "date_values_differ" |
  "name_variation_requires_review" |
  "missing_field" |
  "invalid_field";

export interface DocumentEvidenceReference {
  readonly documentId: string;
  readonly version: number;
  readonly documentType: ComparableDocumentType;
}

export interface DocumentConsistencyEvidence
  extends DocumentEvidenceReference {
  readonly fullName: unknown;
  readonly dateOfBirth: unknown;
}

export interface ConsistencyFinding {
  readonly field: ComparableField;
  readonly status: ConsistencyStatus;
  readonly reason: ConsistencyReason;
}

export interface DocumentConsistencyResult {
  readonly schemaVersion:
    typeof CONSISTENCY_SCHEMA_VERSION;
  readonly documents:
    readonly DocumentEvidenceReference[];
  readonly findings:
    readonly ConsistencyFinding[];
  readonly overallStatus: ConsistencyStatus;
  readonly manualVerificationRequired: true;
}

export type NormalizedEvidence =
  | {
      readonly status: "valid";
      readonly value: string;
    }
  | {
      readonly status: "missing" | "invalid";
    };
