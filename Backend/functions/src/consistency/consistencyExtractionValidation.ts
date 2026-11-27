import {types} from "node:util";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  ComparableDocumentType,
} from "./consistencyTypes";
import {
  normalizeFullName,
  normalizeDateOfBirth,
} from "./evidenceNormalization";

export type ConsistencyExtractionStatus =
  "extracted" |
  "unreadable" |
  "type_mismatch" |
  "inconclusive";

export interface ValidatedConsistencyExtraction {
  readonly status: ConsistencyExtractionStatus;
  readonly fullName: string | null;
  readonly dateOfBirth: string | null;
}

const invalid = (): never => {
  throw new HttpsError(
    "internal",
    "Invalid consistency extraction response."
  );
};

const emptyResult = (
  status: ConsistencyExtractionStatus
): ValidatedConsistencyExtraction =>
  Object.freeze({
    status,
    fullName: null,
    dateOfBirth: null,
  });

export const validateConsistencyExtraction = (
  input: unknown,
  declaredType: ComparableDocumentType
): ValidatedConsistencyExtraction => {
  if (
    typeof input !== "object" ||
    input === null ||
    types.isProxy(input) ||
    Array.isArray(input)
  ) {
    return invalid();
  }

  const prototype = Object.getPrototypeOf(input);

  if (
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    return invalid();
  }

  const keys = [
    "detectedDocumentType",
    "isReadable",
    "fullName",
    "dateOfBirth",
  ];

  if (Reflect.ownKeys(input).length !== keys.length) {
    return invalid();
  }

  const fields: Record<string, unknown> = {};

  for (const key of keys) {
    const descriptor =
      Object.getOwnPropertyDescriptor(input, key);

    if (
      !descriptor ||
      !descriptor.enumerable ||
      !Object.prototype.hasOwnProperty.call(
        descriptor,
        "value"
      )
    ) {
      return invalid();
    }

    fields[key] = descriptor.value;
  }

  const {
    detectedDocumentType,
    isReadable,
    fullName,
    dateOfBirth,
  } = fields;

  if (
    detectedDocumentType !== "national_identity_card" &&
    detectedDocumentType !== "birth_certificate" &&
    detectedDocumentType !== "unknown"
  ) {
    return invalid();
  }

  if (
    isReadable !== null &&
    typeof isReadable !== "boolean"
  ) {
    return invalid();
  }

  if (
    fullName !== null &&
    (
      typeof fullName !== "string" ||
      fullName.length > 256
    )
  ) {
    return invalid();
  }

  if (
    dateOfBirth !== null &&
    (
      typeof dateOfBirth !== "string" ||
      dateOfBirth.length > 10
    )
  ) {
    return invalid();
  }

  if (isReadable === false) {
    return emptyResult("unreadable");
  }

  if (
    isReadable === null ||
    detectedDocumentType === "unknown"
  ) {
    return emptyResult("inconclusive");
  }

  if (detectedDocumentType !== declaredType) {
    return emptyResult("type_mismatch");
  }

  if (
    fullName !== null &&
    normalizeFullName(fullName).status !== "valid"
  ) {
    return invalid();
  }

  if (
    dateOfBirth !== null &&
    normalizeDateOfBirth(dateOfBirth).status !== "valid"
  ) {
    return invalid();
  }

  return Object.freeze({
    status: "extracted",
    fullName,
    dateOfBirth,
  });
};
