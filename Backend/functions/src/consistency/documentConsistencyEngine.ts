import {types} from "node:util";
import {HttpsError} from "firebase-functions/v2/https";
import {
  isDocumentUuid,
} from "../storage/documentStorageValidation";
import {
  CONSISTENCY_SCHEMA_VERSION,
} from "./consistencyTypes";
import type {
  ComparableField,
  ConsistencyFinding,
  ConsistencyStatus,
  DocumentConsistencyEvidence,
  DocumentConsistencyResult,
  DocumentEvidenceReference,
  NormalizedEvidence,
} from "./consistencyTypes";
import {
  normalizeFullName,
  normalizeDateOfBirth,
} from "./evidenceNormalization";

const invalidInput = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid document consistency evidence."
  );
};

const validateEvidence = (
  value: unknown
): DocumentConsistencyEvidence => {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    types.isProxy(value)
  ) {
    return invalidInput();
  }

  const prototype = Object.getPrototypeOf(value);

  if (
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    return invalidInput();
  }

  const keys = [
    "documentId",
    "version",
    "documentType",
    "fullName",
    "dateOfBirth",
  ];

  if (Reflect.ownKeys(value).length !== keys.length) {
    return invalidInput();
  }

  const fields: Record<string, unknown> = {};

  for (const key of keys) {
    const descriptor =
      Object.getOwnPropertyDescriptor(value, key);

    if (
      !descriptor ||
      !descriptor.enumerable ||
      !Object.prototype.hasOwnProperty.call(
        descriptor,
        "value"
      )
    ) {
      return invalidInput();
    }

    fields[key] = descriptor.value;
  }

  const {
    documentId,
    version,
    documentType,
    fullName,
    dateOfBirth,
  } = fields;

  if (
    !isDocumentUuid(documentId) ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version <= 0 ||
    (
      documentType !== "national_identity_card" &&
      documentType !== "birth_certificate"
    )
  ) {
    return invalidInput();
  }

  return Object.freeze({
    documentId,
    version,
    documentType,
    fullName,
    dateOfBirth,
  });
};

const reference = (
  document: DocumentConsistencyEvidence
): DocumentEvidenceReference =>
  Object.freeze({
    documentId: document.documentId,
    version: document.version,
    documentType: document.documentType,
  });

const compare = (
  field: ComparableField,
  first: NormalizedEvidence,
  second: NormalizedEvidence
): ConsistencyFinding => {
  let finding: ConsistencyFinding;

  if (
    first.status === "invalid" ||
    second.status === "invalid"
  ) {
    finding = {
      field,
      status: "invalid_evidence",
      reason: "invalid_field",
    };
  } else if (
    first.status !== "valid" ||
    second.status !== "valid"
  ) {
    finding = {
      field,
      status: "insufficient_evidence",
      reason: "missing_field",
    };
  } else if (first.value === second.value) {
    finding = {
      field,
      status: "match",
      reason: "normalized_values_match",
    };
  } else if (field === "dateOfBirth") {
    finding = {
      field,
      status: "discrepancy",
      reason: "date_values_differ",
    };
  } else {
    finding = {
      field,
      status: "manual_review",
      reason: "name_variation_requires_review",
    };
  }

  return Object.freeze(finding);
};

const summarize = (
  findings: readonly ConsistencyFinding[]
): ConsistencyStatus => {
  const priority: readonly ConsistencyStatus[] = [
    "discrepancy",
    "invalid_evidence",
    "manual_review",
    "insufficient_evidence",
    "match",
  ];

  for (const status of priority) {
    if (findings.some((item) => item.status === status)) {
      return status;
    }
  }

  return "insufficient_evidence";
};

export const compareDocumentEvidence = (
  firstInput: unknown,
  secondInput: unknown,
  nowMs: number = Date.now()
): DocumentConsistencyResult => {
  const first = validateEvidence(firstInput);
  const second = validateEvidence(secondInput);

  if (
    first.documentId === second.documentId ||
    first.documentType === second.documentType ||
    !Number.isSafeInteger(nowMs) ||
    nowMs <= 0 ||
    Number.isNaN(new Date(nowMs).getTime())
  ) {
    return invalidInput();
  }

  const nic = first.documentType ===
    "national_identity_card" ? first : second;

  const birth = first.documentType ===
    "birth_certificate" ? first : second;

  const findings = Object.freeze([
    compare(
      "fullName",
      normalizeFullName(nic.fullName),
      normalizeFullName(birth.fullName)
    ),
    compare(
      "dateOfBirth",
      normalizeDateOfBirth(nic.dateOfBirth, nowMs),
      normalizeDateOfBirth(birth.dateOfBirth, nowMs)
    ),
  ]);

  return Object.freeze({
    schemaVersion: CONSISTENCY_SCHEMA_VERSION,
    documents: Object.freeze([
      reference(nic),
      reference(birth),
    ]),
    findings,
    overallStatus: summarize(findings),
    manualVerificationRequired: true as const,
  });
};
