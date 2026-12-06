import {types} from "node:util";
import {HttpsError} from "firebase-functions/v2/https";
import {
  parseDocumentReadRequest,
} from "../storage/documentApiContracts";
import type {
  ReadinessRequest,
  ReadinessDocumentReference,
} from "./readinessTypes";

export const MAX_READINESS_DOCUMENTS = 2;

const invalid = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid readiness assessment request."
  );
};

const ownValue = (
  object: object,
  key: string
): unknown => {
  const descriptor = Object.getOwnPropertyDescriptor(
    object,
    key
  );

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

  return descriptor.value;
};

export const parseReadinessRequest = (
  input: unknown
): ReadinessRequest => {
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

  if (Reflect.ownKeys(input).length !== 3) {
    return invalid();
  }

  const serviceId = ownValue(input, "serviceId");
  const categoryId = ownValue(input, "categoryId");
  const documents = ownValue(input, "documents");

  if (
    serviceId !== "passport_service" ||
    categoryId !== "new_passport"
  ) {
    throw new HttpsError(
      "failed-precondition",
      "Readiness assessment scope is not supported."
    );
  }

  if (
    types.isProxy(documents) ||
    !Array.isArray(documents) ||
    Object.getPrototypeOf(documents) !== Array.prototype ||
    documents.length > MAX_READINESS_DOCUMENTS ||
    Reflect.ownKeys(documents).length !==
      documents.length + 1
  ) {
    return invalid();
  }

  const references: ReadinessDocumentReference[] = [];
  const identifiers = new Set<string>();

  for (let index = 0; index < documents.length; index++) {
    const reference = parseDocumentReadRequest(
      ownValue(documents, String(index))
    );

    if (identifiers.has(reference.documentId)) {
      return invalid();
    }

    identifiers.add(reference.documentId);
    references.push(reference);
  }

  return Object.freeze({
    serviceId,
    categoryId,
    documents: Object.freeze(references),
  });
};
