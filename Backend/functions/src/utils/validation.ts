
import {HttpsError} from "firebase-functions/v2/https";
import {AssessmentRequest} from "../assessments/assessmentTypes";

/**
 * Validates incoming passport assessment requests.
 * @param {unknown} data Incoming client request.
 * @return {AssessmentRequest} Validated assessment data.
 */
export function validateAssessmentRequest(
  data: unknown
): AssessmentRequest {
  if (
    typeof data !== "object" ||
    data === null ||
    Array.isArray(data)
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Invalid assessment request."
    );
  }

  const input = data as Record<string, unknown>;

  const allowedFields = [
    "applicationType",
    "hasBirthCertificate",
    "hasNationalIdentityCard",
  ];

  if (Object.keys(input).some(
    (key) => !allowedFields.includes(key)
  )) {
    throw new HttpsError(
      "invalid-argument",
      "Unexpected fields in assessment request."
    );
  }

  if (input.applicationType !== "new_passport") {
    throw new HttpsError(
      "invalid-argument",
      "Unsupported application type."
    );
  }

  if (
    typeof input.hasBirthCertificate !== "boolean" ||
    typeof input.hasNationalIdentityCard !== "boolean"
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Document availability must be true or false."
    );
  }

  return {
    applicationType: input.applicationType,
    hasBirthCertificate: input.hasBirthCertificate,
    hasNationalIdentityCard: input.hasNationalIdentityCard,
  };
}
