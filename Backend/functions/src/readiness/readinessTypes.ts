import type {
  ComparableField,
  ConsistencyStatus,
} from "../consistency/consistencyTypes";
import type {
  RequirementLevel,
  TrilingualText,
} from "../registry/serviceTypes";

export const READINESS_SCHEMA_VERSION = 1 as const;

export interface ReadinessDocumentReference {
  readonly documentId: string;
  readonly version: number;
}

export interface ReadinessRequest {
  readonly serviceId: "passport_service";
  readonly categoryId: "new_passport";
  readonly documents:
    readonly ReadinessDocumentReference[];
}

export type ReadinessStatus =
  "incomplete" |
  "requires_correction" |
  "requires_review" |
  "prepared_for_review";

export type ReadinessConsistencySignal =
  | {
      readonly mode: "not_run" | "simulated";
    }
  | {
      readonly mode: "advisory";
      readonly fullName: ConsistencyStatus;
      readonly dateOfBirth: ConsistencyStatus;
    };

export type ReadinessActionCode =
  "upload_required_document" |
  "confirm_conditional_requirement" |
  "review_name_difference" |
  "review_birth_date_difference" |
  "review_invalid_evidence" |
  "complete_consistency_verification" |
  "human_verification_required";

export interface ReadinessAction {
  readonly code: ReadinessActionCode;
  readonly documentTypeId?: string;
  readonly field?: ComparableField;
}

export interface ReadinessDocumentFinding {
  readonly documentTypeId: string;
  readonly title: TrilingualText;
  readonly requirementLevel: RequirementLevel;
  readonly status:
    "available" |
    "missing_required" |
    "optional_not_provided" |
    "conditional_unresolved";
  readonly reference: ReadinessDocumentReference | null;
}

export interface ReadinessConsistencyFinding {
  readonly ruleId: string;
  readonly field: ComparableField;
  readonly severity: "blocking" | "advisory";
  readonly status: ConsistencyStatus | "not_assessed";
}

export interface ReadinessReport {
  readonly schemaVersion: typeof READINESS_SCHEMA_VERSION;
  readonly serviceId: "passport_service";
  readonly categoryId: "new_passport";
  readonly configurationVersion: string;
  readonly verificationStatus: "unverified_prototype";
  readonly status: ReadinessStatus;
  readonly documents: readonly ReadinessDocumentFinding[];
  readonly consistency: {
    readonly mode: ReadinessConsistencySignal["mode"];
    readonly findings: readonly ReadinessConsistencyFinding[];
  };
  readonly nextActions: readonly ReadinessAction[];
  readonly manualVerificationRequired: true;
  readonly disclaimer: TrilingualText;
}
