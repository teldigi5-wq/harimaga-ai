
export type ApplicationType = "new_passport";

export type AssessmentStatus =
  "needs_review" | "incomplete" | "ready";

export interface AssessmentRequest {
  applicationType: ApplicationType;
  hasBirthCertificate: boolean;
  hasNationalIdentityCard: boolean;
}

export interface AssessmentResult {
  assessmentId: string;
  status: AssessmentStatus;
  missingDocuments: string[];
  manualVerificationRequired: boolean;
  rulesVersion: string;
}
