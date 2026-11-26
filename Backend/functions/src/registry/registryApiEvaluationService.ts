import {HttpsError} from "firebase-functions/v2/https";
import {evaluateRequirements} from "./requirementsEngine";
import {
  RequirementEvaluationErrorCode,
} from "./requirementTypes";
import {
  EvaluateServiceRequirementsResponse,
} from "./registryApiTypes";

const toEvaluationError = (
  errorCode: RequirementEvaluationErrorCode
): HttpsError => {
  switch (errorCode) {
  case "INVALID_REQUEST":
    return new HttpsError(
      "invalid-argument",
      "Invalid service registry request."
    );

  case "UNKNOWN_SERVICE":
    return new HttpsError(
      "not-found",
      "Service not found."
    );

  case "SERVICE_UNAVAILABLE":
    return new HttpsError(
      "failed-precondition",
      "Service is currently unavailable."
    );

  case "UNKNOWN_CATEGORY":
    return new HttpsError(
      "not-found",
      "Service category not found."
    );

  case "UNKNOWN_DOCUMENT_TYPE":
    return new HttpsError(
      "invalid-argument",
      "Unknown document type for the selected category."
    );

  default: {
    const exhaustiveCheck: never = errorCode;

    void exhaustiveCheck;

    return new HttpsError(
      "internal",
      "Unable to evaluate service requirements."
    );
  }
  }
};

export const evaluateServiceDocumentRequirements = (
  input: unknown
): EvaluateServiceRequirementsResponse => {
  const result = evaluateRequirements(input);

  if (!result.ok) {
    throw toEvaluationError(result.errorCode);
  }

  return Object.freeze({
    ok: true,
    serviceId: result.serviceId,
    categoryId: result.categoryId,
    configurationVersion: result.configurationVersion,
    verificationStatus: result.verificationStatus,
    status: result.status,
    declaredPresentDocumentTypeIds: Object.freeze([
      ...result.declaredPresentDocumentTypeIds,
    ]),
    mandatoryDocumentsDeclaredPresent:
      result.mandatoryDocumentsDeclaredPresent,
    missingMandatoryDocumentTypeIds: Object.freeze([
      ...result.missingMandatoryDocumentTypeIds,
    ]),
    unresolvedConditionalDocumentTypeIds: Object.freeze([
      ...result.unresolvedConditionalDocumentTypeIds,
    ]),
    manualVerificationRequired: true,
  });
};
