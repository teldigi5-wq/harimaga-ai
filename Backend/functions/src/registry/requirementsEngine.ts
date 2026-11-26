import {configuredServiceRegistry} from "./configuredRegistry";
import {parseRequirementEvaluationRequest} from "./requirementValidation";
import {
  RequirementEvaluationErrorCode,
  RequirementEvaluationFailure,
  RequirementEvaluationResult,
  RequirementEvaluationSuccess,
} from "./requirementTypes";

const failure = (
  errorCode: RequirementEvaluationErrorCode
): RequirementEvaluationFailure =>
  Object.freeze({
    ok: false,
    errorCode,
  });

export const evaluateRequirements = (
  input: unknown
): RequirementEvaluationResult => {
  const request = parseRequirementEvaluationRequest(input);

  if (!request) {
    return failure("INVALID_REQUEST");
  }

  const service = configuredServiceRegistry.getService(
    request.serviceId
  );

  if (!service) {
    return failure("UNKNOWN_SERVICE");
  }

  if (service.availability !== "prototype_available") {
    return failure("SERVICE_UNAVAILABLE");
  }

  const category = configuredServiceRegistry.getCategory(
    service.serviceId,
    request.categoryId
  );

  if (!category) {
    return failure("UNKNOWN_CATEGORY");
  }

  const allowedDocumentIds = new Set(
    category.documentRequirements.map(
      (document) => document.documentTypeId
    )
  );

  const declaredDocumentIds = new Set(
    request.declaredPresentDocumentTypeIds
  );

  for (const documentId of declaredDocumentIds) {
    if (!allowedDocumentIds.has(documentId)) {
      return failure("UNKNOWN_DOCUMENT_TYPE");
    }
  }

  const declaredPresentDocumentTypeIds: string[] = [];
  const missingMandatoryDocumentTypeIds: string[] = [];
  const unresolvedConditionalDocumentTypeIds: string[] = [];

  for (const document of category.documentRequirements) {
    const documentId = document.documentTypeId;

    const isDeclaredPresent = declaredDocumentIds.has(
      documentId
    );

    if (isDeclaredPresent) {
      declaredPresentDocumentTypeIds.push(documentId);
    }

    if (
      document.requirementLevel === "mandatory" &&
      !isDeclaredPresent
    ) {
      missingMandatoryDocumentTypeIds.push(documentId);
    }

    if (document.requirementLevel === "conditional") {
      unresolvedConditionalDocumentTypeIds.push(documentId);
    }
  }

  const mandatoryDocumentsDeclaredPresent =
    missingMandatoryDocumentTypeIds.length === 0;

  const result: RequirementEvaluationSuccess = {
    ok: true,
    serviceId: service.serviceId,
    categoryId: category.categoryId,
    configurationVersion: service.configurationVersion,
    verificationStatus: service.verificationStatus,
    status: mandatoryDocumentsDeclaredPresent ?
      "needs_review" : "incomplete",
    declaredPresentDocumentTypeIds: Object.freeze(
      declaredPresentDocumentTypeIds
    ),
    mandatoryDocumentsDeclaredPresent,
    missingMandatoryDocumentTypeIds: Object.freeze(
      missingMandatoryDocumentTypeIds
    ),
    unresolvedConditionalDocumentTypeIds: Object.freeze(
      unresolvedConditionalDocumentTypeIds
    ),
    manualVerificationRequired: true,
  };

  return Object.freeze(result);
};
