import {HttpsError} from "firebase-functions/v2/https";
import {
  configuredServiceRegistry,
} from "../registry/configuredRegistry";
import {
  evaluateRequirements,
} from "../registry/requirementsEngine";
import {
  isDocumentVersion,
  isDocumentOwnerUid,
  isRetrievableDocumentVersion,
} from "../storage/documentStorageValidation";
import type {
  ReadyDocumentVersion,
} from "../storage/documentStorageTypes";
import type {
  ConsistencyStatus,
} from "../consistency/consistencyTypes";
import {
  READINESS_SCHEMA_VERSION,
} from "./readinessTypes";
import type {
  ReadinessReport,
  ReadinessStatus,
  ReadinessAction,
  ReadinessDocumentFinding,
  ReadinessConsistencyFinding,
  ReadinessConsistencySignal,
} from "./readinessTypes";

const invalidEvidence = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Readiness evidence is not compatible."
  );
};

export const sameReadyMetadata = (
  first: ReadyDocumentVersion,
  second: ReadyDocumentVersion
): boolean => {
  const keys = Object.keys(first);

  return keys.length === Object.keys(second).length &&
    keys.every((key) =>
      Object.prototype.hasOwnProperty.call(second, key) &&
      Reflect.get(first, key) === Reflect.get(second, key)
    );
};

const isConsistencyStatus = (
  value: unknown
): value is ConsistencyStatus =>
  value === "match" ||
  value === "discrepancy" ||
  value === "insufficient_evidence" ||
  value === "invalid_evidence" ||
  value === "manual_review";

export const buildReadinessReport = (
  ownerUid: string,
  records: readonly ReadyDocumentVersion[],
  signal: ReadinessConsistencySignal,
  nowMs = Date.now()
): ReadinessReport => {
  if (
    !isDocumentOwnerUid(ownerUid) ||
    !Array.isArray(records) ||
    records.length > 2 ||
    !Number.isSafeInteger(nowMs) ||
    nowMs <= 0
  ) {
    return invalidEvidence();
  }

  const service = configuredServiceRegistry.getService(
    "passport_service"
  );

  const category = configuredServiceRegistry.getCategory(
    "passport_service",
    "new_passport"
  );

  if (
    !service ||
    service.serviceId !== "passport_service" ||
    service.availability !== "prototype_available" ||
    !category
  ) {
    throw new HttpsError(
      "internal",
      "Readiness configuration is unavailable."
    );
  }

  const byType = new Map<string, ReadyDocumentVersion>();
  const identifiers = new Set<string>();

  for (const record of records) {
    if (
      !isDocumentVersion(record) ||
      record.status !== "ready" ||
      !isRetrievableDocumentVersion(record, nowMs) ||
      record.ownerUid !== ownerUid ||
      record.serviceId !== service.serviceId ||
      record.categoryId !== category.categoryId ||
      record.configurationVersion !==
        service.configurationVersion ||
      record.documentTypeId !== record.declaredDocumentType ||
      byType.has(record.documentTypeId) ||
      identifiers.has(record.documentId)
    ) {
      return invalidEvidence();
    }

    byType.set(record.documentTypeId, record);
    identifiers.add(record.documentId);
  }

  const evaluation = evaluateRequirements({
    serviceId: service.serviceId,
    categoryId: category.categoryId,
    declaredPresentDocumentTypeIds: Array.from(
      byType.keys()
    ),
  });

  if (!evaluation.ok) {
    return invalidEvidence();
  }

  const bothDocumentsAvailable =
    byType.has("national_identity_card") &&
    byType.has("birth_certificate");

  if (
    !signal ||
    (
      signal.mode !== "not_run" &&
      signal.mode !== "simulated" &&
      signal.mode !== "advisory"
    ) ||
    (
      signal.mode !== "not_run" &&
      !bothDocumentsAvailable
    )
  ) {
    return invalidEvidence();
  }

  if (
    signal.mode === "advisory" &&
    (
      !isConsistencyStatus(signal.fullName) ||
      !isConsistencyStatus(signal.dateOfBirth)
    )
  ) {
    return invalidEvidence();
  }

  const actions: ReadinessAction[] = [];

  const addAction = (action: ReadinessAction): void => {
    actions.push(Object.freeze(action));
  };

  const documents: ReadinessDocumentFinding[] =
    category.documentRequirements.map((requirement) => {
      const record = byType.get(
        requirement.documentTypeId
      );

      let status: ReadinessDocumentFinding["status"];

      if (record) {
        status = "available";
      } else if (
        requirement.requirementLevel === "mandatory"
      ) {
        status = "missing_required";

        addAction({
          code: "upload_required_document",
          documentTypeId: requirement.documentTypeId,
        });
      } else if (
        requirement.requirementLevel === "conditional"
      ) {
        status = "conditional_unresolved";
      } else {
        status = "optional_not_provided";
      }

      return Object.freeze({
        documentTypeId: requirement.documentTypeId,
        title: requirement.title,
        requirementLevel: requirement.requirementLevel,
        status,
        reference: record ?
          Object.freeze({
            documentId: record.documentId,
            version: record.version,
          }) :
          null,
      });
    });

  for (
    const documentTypeId of
    evaluation.unresolvedConditionalDocumentTypeIds
  ) {
    addAction({
      code: "confirm_conditional_requirement",
      documentTypeId,
    });
  }

  const findings: ReadinessConsistencyFinding[] =
    category.crossValidationRules.map((rule) => {
      const field = rule.sourceField;

      if (
        rule.sourceDocument !== "national_identity_card" ||
        rule.targetDocument !== "birth_certificate" ||
        rule.targetField !== field ||
        (field !== "fullName" && field !== "dateOfBirth")
      ) {
        throw new HttpsError(
          "internal",
          "Unsupported readiness consistency rule."
        );
      }

      let status: ReadinessConsistencyFinding["status"];

      if (signal.mode === "not_run") {
        status = "not_assessed";
      } else if (signal.mode === "simulated") {
        status = "insufficient_evidence";
      } else if (signal.mode === "advisory") {
        status = signal[field];
      } else {
        return invalidEvidence();
      }

      if (status === "invalid_evidence") {
        addAction({
          code: "review_invalid_evidence",
          field,
        });
      } else if (
        status === "manual_review" ||
        status === "discrepancy"
      ) {
        addAction({
          code: field === "fullName" ?
            "review_name_difference" :
            "review_birth_date_difference",
          field,
        });
      }

      return Object.freeze({
        ruleId: rule.ruleId,
        field,
        severity: rule.severity,
        status,
      });
    });

  if (
    findings.length !== 2 ||
    new Set(findings.map((item) => item.field)).size !== 2
  ) {
    throw new HttpsError(
      "internal",
      "Incomplete readiness consistency configuration."
    );
  }

  if (
    bothDocumentsAvailable &&
    findings.some((finding) =>
      finding.status === "not_assessed" ||
      finding.status === "insufficient_evidence"
    )
  ) {
    addAction({
      code: "complete_consistency_verification",
    });
  }

  let status: ReadinessStatus;

  if (!evaluation.mandatoryDocumentsDeclaredPresent) {
    status = "incomplete";
  } else if (
    findings.some((finding) =>
      finding.status === "discrepancy" ||
      finding.status === "invalid_evidence"
    )
  ) {
    status = "requires_correction";
  } else if (
    evaluation.unresolvedConditionalDocumentTypeIds
      .length > 0 ||
    signal.mode !== "advisory" ||
    findings.some((finding) => finding.status !== "match")
  ) {
    status = "requires_review";
  } else {
    status = "prepared_for_review";
  }

  addAction({
    code: "human_verification_required",
  });

  return Object.freeze({
    schemaVersion: READINESS_SCHEMA_VERSION,
    serviceId: service.serviceId,
    categoryId: "new_passport",
    configurationVersion: service.configurationVersion,
    verificationStatus: service.verificationStatus,
    status,
    documents: Object.freeze(documents),
    consistency: Object.freeze({
      mode: signal.mode,
      findings: Object.freeze(findings),
    }),
    nextActions: Object.freeze(actions),
    manualVerificationRequired: true as const,
    disclaimer: service.disclaimer,
  });
};
