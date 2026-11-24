
import {
  AssessmentRequest,
  AssessmentResult,
} from "./assessmentTypes";

export const evaluateAssessment = (
  input: AssessmentRequest
): Omit<AssessmentResult, "assessmentId"> => {
  const missingDocuments: string[] = [];

  if (!input.hasBirthCertificate) {
    missingDocuments.push("birth_certificate");
  }

  if (!input.hasNationalIdentityCard) {
    missingDocuments.push("national_identity_card");
  }

  return {
    status: missingDocuments.length > 0 ?
      "incomplete" : "needs_review",
    missingDocuments,
    manualVerificationRequired: true,
    rulesVersion: "prototype-v1",
  };
};
