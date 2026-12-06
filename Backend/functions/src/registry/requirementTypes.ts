import {ServiceId} from "./serviceTypes";

export interface RequirementEvaluationRequest {
  readonly serviceId: ServiceId;
  readonly categoryId: string;
  readonly declaredPresentDocumentTypeIds: readonly string[];
}

export type RequirementEvaluationStatus =
  | "incomplete"
  | "needs_review";

export type RequirementEvaluationErrorCode =
  | "INVALID_REQUEST"
  | "UNKNOWN_SERVICE"
  | "SERVICE_UNAVAILABLE"
  | "UNKNOWN_CATEGORY"
  | "UNKNOWN_DOCUMENT_TYPE";

export interface RequirementEvaluationSuccess {
  readonly ok: true;
  readonly serviceId: ServiceId;
  readonly categoryId: string;
  readonly configurationVersion: string;
  readonly verificationStatus: "unverified_prototype";
  readonly status: RequirementEvaluationStatus;

  readonly declaredPresentDocumentTypeIds:
    readonly string[];

  readonly mandatoryDocumentsDeclaredPresent: boolean;

  readonly missingMandatoryDocumentTypeIds:
    readonly string[];

  readonly unresolvedConditionalDocumentTypeIds:
    readonly string[];

  readonly manualVerificationRequired: true;
}

export interface RequirementEvaluationFailure {
  readonly ok: false;
  readonly errorCode: RequirementEvaluationErrorCode;
}

export type RequirementEvaluationResult =
  | RequirementEvaluationSuccess
  | RequirementEvaluationFailure;
