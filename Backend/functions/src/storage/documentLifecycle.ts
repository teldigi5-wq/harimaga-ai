import {HttpsError} from "firebase-functions/v2/https";
import {
  DOCUMENT_RETENTION_MS,
  DOCUMENT_STORAGE_SCHEMA_VERSION,
  DocumentContext,
  DocumentSeries,
  PendingDocumentVersion,
  ReadyDocumentVersion,
  SanitizedDocumentMetadata,
} from "./documentStorageTypes";
import {
  buildDocumentObjectKey,
  isDocumentSeries,
  isDocumentUuid,
  isDocumentVersion,
  isVersionForSeries,
} from "./documentStorageValidation";
import type {
  StoredDocumentObject,
} from "./privateDocumentStorage";

export const DOCUMENT_RESERVATION_LEASE_MS =
  5 * 60 * 1000;

export interface DocumentVersionReservation {
  readonly series: DocumentSeries;
  readonly pending: PendingDocumentVersion;
}

const invalidTransition = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Invalid document lifecycle transition."
  );
};

const isSafeTime = (
  value: unknown
): value is number => {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0;
};

export const initializeDocumentSeries = (
  documentId: string,
  ownerUid: string,
  context: DocumentContext,
  nowMs: number
): DocumentSeries => {
  const series: DocumentSeries = {
    schemaVersion: DOCUMENT_STORAGE_SCHEMA_VERSION,
    documentId,
    ownerUid,
    serviceId: context.serviceId,
    categoryId: context.categoryId,
    documentTypeId: context.documentTypeId,
    declaredDocumentType: context.declaredDocumentType,
    configurationVersion: context.configurationVersion,
    nextVersion: 1,
    currentReadyVersion: null,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  if (!isDocumentSeries(series)) {
    return invalidTransition();
  }

  return Object.freeze(series);
};

export const allocateDocumentVersion = (
  series: DocumentSeries,
  reservationId: string,
  metadata: SanitizedDocumentMetadata,
  nowMs: number
): DocumentVersionReservation => {
  if (
    !isDocumentSeries(series) ||
    !isDocumentUuid(reservationId) ||
    !isSafeTime(nowMs) ||
    nowMs < series.updatedAtMs ||
    !Number.isSafeInteger(series.nextVersion + 1) ||
    !Number.isSafeInteger(
      nowMs + DOCUMENT_RETENTION_MS
    )
  ) {
    return invalidTransition();
  }

  const pending: PendingDocumentVersion = {
    schemaVersion: DOCUMENT_STORAGE_SCHEMA_VERSION,
    documentId: series.documentId,
    ownerUid: series.ownerUid,
    serviceId: series.serviceId,
    categoryId: series.categoryId,
    documentTypeId: series.documentTypeId,
    declaredDocumentType: series.declaredDocumentType,
    configurationVersion: series.configurationVersion,
    version: series.nextVersion,
    reservationId,
    objectKey: buildDocumentObjectKey(
      series.documentId,
      series.nextVersion,
      reservationId
    ),
    mimeType: metadata.mimeType,
    contentSha256: metadata.contentSha256,
    sizeBytes: metadata.sizeBytes,
    width: metadata.width,
    height: metadata.height,
    reservedAtMs: nowMs,
    expiresAtMs: nowMs + DOCUMENT_RETENTION_MS,
    leaseExpiresAtMs:
      nowMs + DOCUMENT_RESERVATION_LEASE_MS,
    status: "pending",
  };

  const updatedSeries: DocumentSeries = {
    ...series,
    nextVersion: series.nextVersion + 1,
    updatedAtMs: nowMs,
  };

  if (
    !isDocumentSeries(updatedSeries) ||
    !isDocumentVersion(pending) ||
    !isVersionForSeries(updatedSeries, pending)
  ) {
    return invalidTransition();
  }

  return Object.freeze({
    series: Object.freeze(updatedSeries),
    pending: Object.freeze(pending),
  });
};

/**
 * Constructs an unpublished ready candidate.
 *
 * @param {PendingDocumentVersion} pending Reserved version.
 * @param {StoredDocumentObject} stored Provider metadata.
 * @param {number} nowMs Trusted backend time.
 * @return {ReadyDocumentVersion} Unpublished candidate.
 */
export const buildReadyDocumentCandidate = (
  pending: PendingDocumentVersion,
  stored: StoredDocumentObject,
  nowMs: number
): ReadyDocumentVersion => {
  if (
    !isDocumentVersion(pending) ||
    pending.status !== "pending" ||
    !isSafeTime(nowMs) ||
    nowMs < pending.reservedAtMs ||
    nowMs >= pending.leaseExpiresAtMs ||
    nowMs >= pending.expiresAtMs ||
    stored.sizeBytes !== pending.sizeBytes ||
    stored.mimeType !== pending.mimeType
  ) {
    return invalidTransition();
  }

  const candidate: ReadyDocumentVersion = {
    schemaVersion: pending.schemaVersion,
    documentId: pending.documentId,
    ownerUid: pending.ownerUid,
    serviceId: pending.serviceId,
    categoryId: pending.categoryId,
    documentTypeId: pending.documentTypeId,
    declaredDocumentType: pending.declaredDocumentType,
    configurationVersion: pending.configurationVersion,
    version: pending.version,
    reservationId: pending.reservationId,
    objectKey: pending.objectKey,
    mimeType: pending.mimeType,
    contentSha256: pending.contentSha256,
    sizeBytes: pending.sizeBytes,
    width: pending.width,
    height: pending.height,
    reservedAtMs: pending.reservedAtMs,
    expiresAtMs: pending.expiresAtMs,
    status: "ready",
    storageGeneration: stored.generation,
    readyAtMs: nowMs,
  };

  if (!isDocumentVersion(candidate)) {
    return invalidTransition();
  }

  return Object.freeze(candidate);
};
