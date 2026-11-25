import {types} from "node:util";
import {randomUUID} from "node:crypto";
import {HttpsError} from "firebase-functions/v2/https";
import {
  configuredServiceRegistry,
} from "../registry/configuredRegistry";
import {
  MAX_BASE64_LENGTH,
} from "../documents/documentRequestValidation";
import type {
  DocumentContext,
  PublicDocumentMetadata,
  ReadyDocumentVersion,
} from "./documentStorageTypes";
import {
  isDocumentUuid,
  isDocumentVersion,
  isRetrievableDocumentVersion,
} from "./documentStorageValidation";

export type DocumentApiWriteMode = "create" | "append";

export interface ParsedDocumentWriteRequest {
  readonly idempotencyKey: string;
  readonly documentId: string;
  readonly context: DocumentContext;
  readonly payload: {
    readonly documentType:
      DocumentContext["declaredDocumentType"];
    readonly mimeType: "image/jpeg" | "image/png";
    readonly contentBase64: string;
  };
}

export interface ParsedDocumentReadRequest {
  readonly documentId: string;
  readonly version: number;
}

export interface DocumentReadResponse {
  readonly metadata: PublicDocumentMetadata;
  readonly contentBase64: string;
}

const invalidRequest = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid document API request."
  );
};

const exactRecord = (
  value: unknown,
  keys: readonly string[]
): Record<string, unknown> => {
  if (
    typeof value !== "object" ||
    value === null ||
    types.isProxy(value) ||
    Array.isArray(value)
  ) {
    return invalidRequest();
  }

  const prototype = Object.getPrototypeOf(value);

  if (
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    return invalidRequest();
  }

  if (Reflect.ownKeys(value).length !== keys.length) {
    return invalidRequest();
  }

  const result: Record<string, unknown> = {};

  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(
      value,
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
      return invalidRequest();
    }

    result[key] = descriptor.value;
  }

  return result;
};

const isIdentifier = (
  value: unknown
): value is string => {
  return typeof value === "string" &&
    /^[a-z][a-z0-9_]{0,63}$/.exec(value)?.[0] === value;
};

export const parseDocumentWriteRequest = (
  value: unknown,
  mode: DocumentApiWriteMode
): ParsedDocumentWriteRequest => {
  if (mode !== "create" && mode !== "append") {
    return invalidRequest();
  }

  const fields = [
    "idempotencyKey",
    "serviceId",
    "categoryId",
    "documentTypeId",
    "mimeType",
    "contentBase64",
  ];

  if (mode === "append") {
    fields.push("documentId");
  }

  const record = exactRecord(value, fields);

  const idempotencyKey = record.idempotencyKey;

  if (!isDocumentUuid(idempotencyKey)) {
    return invalidRequest();
  }

  const serviceId = record.serviceId;
  const categoryId = record.categoryId;
  const documentTypeId = record.documentTypeId;
  const mimeType = record.mimeType;
  const contentBase64 = record.contentBase64;

  if (
    !isIdentifier(serviceId) ||
    !isIdentifier(categoryId) ||
    !isIdentifier(documentTypeId) ||
    (
      mimeType !== "image/jpeg" &&
      mimeType !== "image/png"
    ) ||
    typeof contentBase64 !== "string" ||
    contentBase64.length === 0 ||
    contentBase64.length > MAX_BASE64_LENGTH
  ) {
    return invalidRequest();
  }

  const service = configuredServiceRegistry
    .listServices()
    .find((entry) => entry.serviceId === serviceId);

  if (!service) {
    throw new HttpsError(
      "not-found",
      "Service not found."
    );
  }

  if (service.availability !== "prototype_available") {
    throw new HttpsError(
      "failed-precondition",
      "Service is currently unavailable."
    );
  }

  const category = configuredServiceRegistry
    .getCategory(service.serviceId, categoryId);

  if (!category) {
    throw new HttpsError(
      "not-found",
      "Service category not found."
    );
  }

  const requirement = category.documentRequirements
    .find((entry) =>
      entry.documentTypeId === documentTypeId
    );

  if (!requirement) {
    return invalidRequest();
  }

  let declaredDocumentType:
    DocumentContext["declaredDocumentType"];

  switch (documentTypeId) {
  case "national_identity_card":
  case "applicant_identity_card":
    declaredDocumentType = "national_identity_card";
    break;

  case "birth_certificate":
    declaredDocumentType = "birth_certificate";
    break;

  default:
    throw new HttpsError(
      "failed-precondition",
      "Document type is not supported for upload."
    );
  }

  const padding = contentBase64.endsWith("==") ?
    2 :
    contentBase64.endsWith("=") ? 1 : 0;

  const estimatedBytes =
    Math.floor(contentBase64.length * 3 / 4) -
    padding;

  if (
    !requirement.allowedMimeTypes.includes(mimeType) ||
    contentBase64.length % 4 !== 0 ||
    estimatedBytes <= 0 ||
    estimatedBytes > requirement.maxSizeBytes
  ) {
    return invalidRequest();
  }

  const documentId = mode === "create" ?
    randomUUID() :
    record.documentId;

  if (!isDocumentUuid(documentId)) {
    return invalidRequest();
  }

  const context: DocumentContext = Object.freeze({
    serviceId: service.serviceId,
    categoryId: category.categoryId,
    documentTypeId,
    declaredDocumentType,
    configurationVersion:
      service.configurationVersion,
  });

  return Object.freeze({
    documentId,
    idempotencyKey,
    context,
    payload: Object.freeze({
      documentType: declaredDocumentType,
      mimeType,
      contentBase64,
    }),
  });
};

export const parseDocumentReadRequest = (
  value: unknown
): ParsedDocumentReadRequest => {
  const record = exactRecord(
    value,
    ["documentId", "version"]
  );

  const documentId = record.documentId;
  const version = record.version;

  if (
    !isDocumentUuid(documentId) ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version <= 0
  ) {
    return invalidRequest();
  }

  return Object.freeze({
    documentId,
    version,
  });
};

export const toPublicDocumentMetadata = (
  record: ReadyDocumentVersion
): PublicDocumentMetadata => {
  if (
    !isDocumentVersion(record) ||
    !isRetrievableDocumentVersion(
      record,
      Date.now()
    )
  ) {
    throw new HttpsError(
      "not-found",
      "Document is not available."
    );
  }

  return Object.freeze({
    documentId: record.documentId,
    version: record.version,
    serviceId: record.serviceId,
    categoryId: record.categoryId,
    documentTypeId: record.documentTypeId,
    declaredDocumentType:
      record.declaredDocumentType,
    configurationVersion:
      record.configurationVersion,
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
    width: record.width,
    height: record.height,
    readyAtMs: record.readyAtMs,
    expiresAtMs: record.expiresAtMs,
    manualVerificationRequired: true as const,
  });
};
