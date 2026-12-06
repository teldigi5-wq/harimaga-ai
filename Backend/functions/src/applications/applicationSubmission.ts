import {isServiceOperationAllowed} from "../registry/serviceSafetyPolicy";
import {HttpsError} from "firebase-functions/v2/https";
import {
  resolveDepartmentRoute,
} from "../registry/departmentRouter";
import {
  isDocumentUuid,
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";
import type {
  ReadyDocumentVersion,
} from "../storage/documentStorageTypes";
import {
  buildReadinessReport,
} from "../readiness/readinessEngine";
import {
  APPLICATION_SCHEMA_VERSION,
} from "./applicationTypes";
import type {
  ApplicationSubmissionRecord,
  ApplicationEvidenceReference,
} from "./applicationTypes";
import {
  parseApplicationSubmission,
  buildSubmissionFingerprint,
} from "./applicationRequest";

const invalidEvidence = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Application evidence is incomplete or incompatible."
  );
};

export const buildApplicationSubmission = (
  ownerUid: string,
  applicationId: string,
  input: unknown,
  records: readonly ReadyDocumentVersion[],
  nowMs = Date.now()
): ApplicationSubmissionRecord => {
  if (
    !isDocumentOwnerUid(ownerUid) ||
    !isDocumentUuid(applicationId) ||
    !Array.isArray(records) ||
    records.length !== 2 ||
    !Number.isSafeInteger(nowMs) ||
    nowMs <= 0
  ) {
    return invalidEvidence();
  }

  const request = parseApplicationSubmission(input);

  const route = resolveDepartmentRoute({
    serviceId: request.serviceId,
    categoryId: request.categoryId,
  });

  if (
    !isServiceOperationAllowed(
      request.serviceId,
      request.categoryId,
      "submit_for_internal_review"
    ) ||
    !route.ok ||
    route.serviceId !== "passport_service" ||
    route.categoryId !== "new_passport" ||
    route.departmentId !==
      "department_immigration_emigration" ||
    route.internalServiceCode !== "INTERNAL-PP-01"
  ) {
    return invalidEvidence();
  }

  // Recompute preparation status from server-side records.
  // No external extraction is executed here.

  const readiness = buildReadinessReport(
    ownerUid,
    records,
    {mode: "not_run"},
    nowMs
  );

  if (
    readiness.status !== "requires_review" ||
    readiness.configurationVersion !==
      route.configurationVersion ||
    readiness.verificationStatus !==
      route.verificationStatus
  ) {
    return invalidEvidence();
  }

  for (const reference of request.documents) {
    if (
      !records.some((record) =>
        record.documentId === reference.documentId &&
        record.version === reference.version
      )
    ) {
      return invalidEvidence();
    }
  }

  const evidence: ApplicationEvidenceReference[] = [];

  for (const record of records) {
    const documentTypeId = record.documentTypeId;

    if (
      documentTypeId !== "national_identity_card" &&
      documentTypeId !== "birth_certificate"
    ) {
      return invalidEvidence();
    }

    evidence.push(Object.freeze({
      documentId: record.documentId,
      version: record.version,
      documentTypeId,
      contentSha256: record.contentSha256,
      reservationId: record.reservationId,
      storageGeneration: record.storageGeneration,
      expiresAtMs: record.expiresAtMs,
    }));
  }

  // Keep evidence order deterministic: NIC, then birth record.

  evidence.sort((first, second) =>
    first.documentTypeId === second.documentTypeId ? 0 :
      first.documentTypeId === "national_identity_card" ?
        -1 : 1
  );

  return Object.freeze({
    schemaVersion: APPLICATION_SCHEMA_VERSION,
    applicationId,
    ownerUid,
    serviceId: route.serviceId,
    categoryId: "new_passport",
    departmentId: route.departmentId,
    internalServiceCode: route.internalServiceCode,
    configurationVersion: route.configurationVersion,
    verificationStatus: route.verificationStatus,
    status: "submitted_for_review",
    readinessStatus: "requires_review",
    consistencyMode: "not_run",
    submittedAtMs: nowMs,
    requestFingerprint: buildSubmissionFingerprint(
      ownerUid,
      request
    ),
    evidence: Object.freeze(evidence),
    prototype: true,
    manualVerificationRequired: true,
    acknowledgePrototype: true,
  });
};
