import {types} from "node:util";
import {createHash} from "node:crypto";
import {HttpsError} from "firebase-functions/v2/https";
import {
  isDocumentUuid,
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";
import {
  parseReadinessRequest,
} from "../readiness/readinessRequest";
import type {
  ApplicationSubmissionRequest,
} from "./applicationTypes";

const invalidRequest = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid application submission request."
  );
};

export const parseApplicationSubmission = (
  input: unknown
): ApplicationSubmissionRequest => {
  if (
    typeof input !== "object" ||
    input === null ||
    types.isProxy(input) ||
    Array.isArray(input)
  ) {
    return invalidRequest();
  }

  const prototype = Object.getPrototypeOf(input);

  if (
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    return invalidRequest();
  }

  const keys = [
    "serviceId",
    "categoryId",
    "documents",
    "idempotencyKey",
    "acknowledgePrototype",
  ];

  if (Reflect.ownKeys(input).length !== keys.length) {
    return invalidRequest();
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
      return invalidRequest();
    }

    fields[key] = descriptor.value;
  }

  if (
    !isDocumentUuid(fields.idempotencyKey) ||
    fields.acknowledgePrototype !== true
  ) {
    return invalidRequest();
  }

  const request = parseReadinessRequest({
    serviceId: fields.serviceId,
    categoryId: fields.categoryId,
    documents: fields.documents,
  });

  if (request.documents.length !== 2) {
    throw new HttpsError(
      "failed-precondition",
      "Both mandatory documents are required."
    );
  }

  const documents = [...request.documents].sort(
    (first, second) =>
      first.documentId < second.documentId ? -1 :
        first.documentId > second.documentId ? 1 : 0
  );

  return Object.freeze({
    serviceId: request.serviceId,
    categoryId: request.categoryId,
    documents: Object.freeze(documents),
    idempotencyKey: fields.idempotencyKey,
    acknowledgePrototype: true as const,
  });
};

export const buildSubmissionFingerprint = (
  ownerUid: string,
  input: unknown
): string => {
  if (!isDocumentOwnerUid(ownerUid)) {
    return invalidRequest();
  }

  const request = parseApplicationSubmission(input);

  // The idempotency key is intentionally excluded.
  // Equivalent document selections produce the same hash.

  const canonical = [
    1,
    ownerUid,
    request.serviceId,
    request.categoryId,
    request.acknowledgePrototype,
    request.documents.map((document) => [
      document.documentId,
      document.version,
    ]),
  ];

  return createHash("sha256")
    .update(JSON.stringify(canonical), "utf8")
    .digest("hex");
};
