import {types} from "node:util";
import {
  MAX_DOCUMENT_BYTES,
} from "../documents/documentValidation";
import {
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_PIXELS,
} from "../documents/imageSanitization";
import {
  DOCUMENT_RETENTION_MS,
  DOCUMENT_STORAGE_MIME_TYPE,
  DOCUMENT_STORAGE_PREFIX,
  DOCUMENT_STORAGE_SCHEMA_VERSION,
  DocumentSeries,
  DocumentVersion,
  DocumentVersionReference,
} from "./documentStorageTypes";

type DataRecord = Record<string, unknown>;

const contextFields = [
  "serviceId",
  "categoryId",
  "documentTypeId",
  "declaredDocumentType",
  "configurationVersion",
];

const seriesFields = [
  ...contextFields,
  "schemaVersion",
  "documentId",
  "ownerUid",
  "nextVersion",
  "currentReadyVersion",
  "createdAtMs",
  "updatedAtMs",
];

const versionFields = [
  ...contextFields,
  "schemaVersion",
  "documentId",
  "ownerUid",
  "version",
  "reservationId",
  "objectKey",
  "mimeType",
  "contentSha256",
  "sizeBytes",
  "width",
  "height",
  "reservedAtMs",
  "expiresAtMs",
  "status",
];

const isDataRecord = (
  value: unknown
): value is DataRecord => {
  if (
    typeof value !== "object" ||
    value === null ||
    types.isProxy(value) ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  if (
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    return false;
  }

  return Reflect.ownKeys(value).every((key) => {
    const descriptor = Object.getOwnPropertyDescriptor(
      value,
      key
    );

    return typeof key === "string" &&
      descriptor !== undefined &&
      descriptor.enumerable === true &&
      Object.prototype.hasOwnProperty.call(
        descriptor,
        "value"
      );
  });
};

const hasExactFields = (
  value: DataRecord,
  fields: readonly string[]
): boolean => {
  const keys = Reflect.ownKeys(value);

  return keys.length === fields.length &&
    fields.every((key) =>
      Object.prototype.hasOwnProperty.call(value, key)
    );
};

const matchesExactly = (
  value: unknown,
  pattern: RegExp
): value is string => {
  return typeof value === "string" &&
    pattern.exec(value)?.[0] === value;
};

const isPositiveInteger = (
  value: unknown
): value is number => {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0;
};

export const isDocumentUuid = (
  value: unknown
): value is string => {
  return matchesExactly(
    value,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  );
};

export const isDocumentSha256 = (
  value: unknown
): value is string => {
  return matchesExactly(value, /^[0-9a-f]{64}$/);
};

export const isDocumentOwnerUid = (
  value: unknown
): value is string => {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= 128 &&
    value.trim() === value &&
    !value.includes("/") &&
    !value.includes("\\") &&
    value !== "." &&
    value !== ".." &&
    !/^__.*__$/.test(value) &&
    !Array.from(value).some((character) =>
      character.charCodeAt(0) < 32 ||
      character.charCodeAt(0) === 127
    );
};

const isContext = (value: DataRecord): boolean => {
  return (
    value.serviceId === "passport_service" ||
    value.serviceId === "birth_certificate_service"
  ) &&
    matchesExactly(
      value.categoryId,
      /^[a-z][a-z0-9_]{0,63}$/
    ) &&
    matchesExactly(
      value.documentTypeId,
      /^[a-z][a-z0-9_]{0,63}$/
    ) &&
    (
      value.declaredDocumentType === "national_identity_card" ||
      value.declaredDocumentType === "birth_certificate"
    ) &&
    matchesExactly(
      value.configurationVersion,
      /^prototype-v[1-9][0-9]{0,8}$/
    );
};

export const buildDocumentObjectKey = (
  documentId: unknown,
  version: unknown,
  reservationId: unknown
): string => {
  if (
    !isDocumentUuid(documentId) ||
    !isPositiveInteger(version) ||
    !isDocumentUuid(reservationId)
  ) {
    throw new RangeError("Invalid document object identity.");
  }

  return [
    DOCUMENT_STORAGE_PREFIX,
    documentId,
    String(version),
    reservationId + ".jpg",
  ].join("/");
};

export const isDocumentSeries = (
  value: unknown
): value is DocumentSeries => {
  if (
    !isDataRecord(value) ||
    !hasExactFields(value, seriesFields) ||
    !isContext(value) ||
    value.schemaVersion !== DOCUMENT_STORAGE_SCHEMA_VERSION ||
    !isDocumentUuid(value.documentId) ||
    !isDocumentOwnerUid(value.ownerUid) ||
    !isPositiveInteger(value.nextVersion) ||
    !isPositiveInteger(value.createdAtMs) ||
    !isPositiveInteger(value.updatedAtMs) ||
    value.updatedAtMs < value.createdAtMs
  ) {
    return false;
  }

  return value.currentReadyVersion === null ||
    (
      isPositiveInteger(value.currentReadyVersion) &&
      value.currentReadyVersion < value.nextVersion
    );
};

const isVersionBase = (value: DataRecord): boolean => {
  if (
    !isContext(value) ||
    value.schemaVersion !== DOCUMENT_STORAGE_SCHEMA_VERSION ||
    !isDocumentUuid(value.documentId) ||
    !isDocumentOwnerUid(value.ownerUid) ||
    !isPositiveInteger(value.version) ||
    !isDocumentUuid(value.reservationId) ||
    value.mimeType !== DOCUMENT_STORAGE_MIME_TYPE ||
    !isDocumentSha256(value.contentSha256) ||
    !isPositiveInteger(value.sizeBytes) ||
    value.sizeBytes > MAX_DOCUMENT_BYTES ||
    !isPositiveInteger(value.width) ||
    !isPositiveInteger(value.height) ||
    value.width > MAX_IMAGE_DIMENSION ||
    value.height > MAX_IMAGE_DIMENSION ||
    value.width * value.height > MAX_IMAGE_PIXELS ||
    !isPositiveInteger(value.reservedAtMs) ||
    !isPositiveInteger(value.expiresAtMs)
  ) {
    return false;
  }

  return value.expiresAtMs ===
    value.reservedAtMs + DOCUMENT_RETENTION_MS &&
    value.objectKey === buildDocumentObjectKey(
      value.documentId,
      value.version,
      value.reservationId
    );
};

export const isDocumentVersion = (
  value: unknown
): value is DocumentVersion => {
  if (
    !isDataRecord(value) ||
    !isVersionBase(value) ||
    !isPositiveInteger(value.reservedAtMs) ||
    !isPositiveInteger(value.expiresAtMs)
  ) {
    return false;
  }

  switch (value.status) {
  case "pending":
    return hasExactFields(value, [
      ...versionFields,
      "leaseExpiresAtMs",
    ]) &&
      isPositiveInteger(value.leaseExpiresAtMs) &&
      value.leaseExpiresAtMs > value.reservedAtMs &&
      value.leaseExpiresAtMs <= value.expiresAtMs;

  case "ready":
    return hasExactFields(value, [
      ...versionFields,
      "storageGeneration",
      "readyAtMs",
    ]) &&
      matchesExactly(
        value.storageGeneration,
        /^[1-9][0-9]{0,19}$/
      ) &&
      isPositiveInteger(value.readyAtMs) &&
      value.readyAtMs >= value.reservedAtMs &&
      value.readyAtMs < value.expiresAtMs;

  case "failed":
    return hasExactFields(value, [
      ...versionFields,
      "failureCode",
      "failedAtMs",
    ]) &&
      (
        value.failureCode === "storage_write_failed" ||
        value.failureCode === "integrity_check_failed" ||
        value.failureCode === "reservation_expired"
      ) &&
      isPositiveInteger(value.failedAtMs) &&
      value.failedAtMs >= value.reservedAtMs;

  case "purging":
    return hasExactFields(value, [
      ...versionFields,
      "purgeStartedAtMs",
    ]) &&
      isPositiveInteger(value.purgeStartedAtMs) &&
      value.purgeStartedAtMs >= value.reservedAtMs;

  default:
    return false;
  }
};

export const isDocumentVersionReference = (
  value: unknown
): value is DocumentVersionReference => {
  return isDataRecord(value) &&
    hasExactFields(value, [
      "documentId",
      "version",
      "contentSha256",
    ]) &&
    isDocumentUuid(value.documentId) &&
    isPositiveInteger(value.version) &&
    isDocumentSha256(value.contentSha256);
};

export const isVersionForSeries = (
  series: unknown,
  version: unknown
): boolean => {
  if (
    !isDocumentSeries(series) ||
    !isDocumentVersion(version)
  ) {
    return false;
  }

  return series.documentId === version.documentId &&
    series.ownerUid === version.ownerUid &&
    series.serviceId === version.serviceId &&
    series.categoryId === version.categoryId &&
    series.documentTypeId === version.documentTypeId &&
    series.declaredDocumentType ===
      version.declaredDocumentType &&
    series.configurationVersion ===
      version.configurationVersion &&
    version.version < series.nextVersion &&
    version.reservedAtMs >= series.createdAtMs;
};

export const isRetrievableDocumentVersion = (
  value: unknown,
  nowMs: unknown
): boolean => {
  return isDocumentVersion(value) &&
    value.status === "ready" &&
    isPositiveInteger(nowMs) &&
    nowMs >= value.readyAtMs &&
    nowMs < value.expiresAtMs;
};
