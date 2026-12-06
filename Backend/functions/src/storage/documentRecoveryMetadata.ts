import {types} from "node:util";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  PendingDocumentVersion,
  PurgingDocumentVersion,
  ReadyDocumentVersion,
} from "./documentStorageTypes";
import {
  isDocumentVersion,
} from "./documentStorageValidation";

export type DocumentRecoverySource =
  | PendingDocumentVersion
  | ReadyDocumentVersion;

export interface DocumentRecoveryClaim {
  readonly schemaVersion: 1;
  readonly source: DocumentRecoverySource;
  readonly purgeStartedAtMs: number;
  readonly completedAtMs: number | null;
}

const invalidRecovery = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Invalid document recovery metadata."
  );
};

const isSafeTime = (
  value: unknown
): value is number => {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0;
};

const isRecoverySource = (
  value: unknown
): value is DocumentRecoverySource => {
  return isDocumentVersion(value) &&
    (
      value.status === "pending" ||
      value.status === "ready"
    );
};

const isEligible = (
  source: DocumentRecoverySource,
  nowMs: number
): boolean => {
  if (
    !isSafeTime(nowMs) ||
    nowMs < source.reservedAtMs
  ) {
    return false;
  }

  return source.status === "pending" ?
    nowMs >= source.leaseExpiresAtMs :
    nowMs >= source.expiresAtMs;
};

export const isDocumentRecoveryClaim = (
  value: unknown
): value is DocumentRecoveryClaim => {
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

  const requiredKeys = [
    "schemaVersion",
    "source",
    "purgeStartedAtMs",
    "completedAtMs",
  ];

  const keys = Reflect.ownKeys(value);

  if (keys.length !== requiredKeys.length) {
    return false;
  }

  for (const key of requiredKeys) {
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
      return false;
    }
  }

  const record = value as Record<string, unknown>;

  const source = record.source;
  const started = record.purgeStartedAtMs;
  const completed = record.completedAtMs;

  if (
    record.schemaVersion !== 1 ||
    !isRecoverySource(source) ||
    !isSafeTime(started) ||
    !isEligible(source, started)
  ) {
    return false;
  }

  return completed === null ||
    (
      isSafeTime(completed) &&
      completed >= started
    );
};

export const createDocumentRecoveryClaim = (
  source: DocumentRecoverySource,
  nowMs: number
): DocumentRecoveryClaim => {
  if (
    !isRecoverySource(source) ||
    !isEligible(source, nowMs)
  ) {
    return invalidRecovery();
  }

  return Object.freeze({
    schemaVersion: 1 as const,
    source: Object.freeze({...source}),
    purgeStartedAtMs: nowMs,
    completedAtMs: null,
  });
};

export const buildPurgingDocumentVersion = (
  claim: DocumentRecoveryClaim
): PurgingDocumentVersion => {
  if (!isDocumentRecoveryClaim(claim)) {
    return invalidRecovery();
  }

  const source = claim.source;

  const purging: PurgingDocumentVersion = {
    schemaVersion: source.schemaVersion,
    documentId: source.documentId,
    ownerUid: source.ownerUid,
    serviceId: source.serviceId,
    categoryId: source.categoryId,
    documentTypeId: source.documentTypeId,
    declaredDocumentType:
      source.declaredDocumentType,
    configurationVersion:
      source.configurationVersion,
    version: source.version,
    reservationId: source.reservationId,
    objectKey: source.objectKey,
    mimeType: source.mimeType,
    contentSha256: source.contentSha256,
    sizeBytes: source.sizeBytes,
    width: source.width,
    height: source.height,
    reservedAtMs: source.reservedAtMs,
    expiresAtMs: source.expiresAtMs,
    status: "purging",
    purgeStartedAtMs: claim.purgeStartedAtMs,
  };

  if (!isDocumentVersion(purging)) {
    return invalidRecovery();
  }

  return Object.freeze(purging);
};

export const isRecoveryClaimForVersion = (
  claim: unknown,
  version: unknown
): boolean => {
  if (
    !isDocumentRecoveryClaim(claim) ||
    !isDocumentVersion(version) ||
    version.status !== "purging"
  ) {
    return false;
  }

  const expected = buildPurgingDocumentVersion(claim);
  const keys = Object.keys(expected);

  return keys.length === Object.keys(version).length &&
    keys.every((key) =>
      Object.prototype.hasOwnProperty.call(version, key) &&
      Reflect.get(expected, key) === Reflect.get(version, key)
    );
};

export const completeDocumentRecoveryClaim = (
  claim: DocumentRecoveryClaim,
  nowMs: number
): DocumentRecoveryClaim => {
  if (
    !isDocumentRecoveryClaim(claim) ||
    !isSafeTime(nowMs) ||
    nowMs < claim.purgeStartedAtMs
  ) {
    return invalidRecovery();
  }

  if (
    claim.completedAtMs !== null &&
    nowMs < claim.completedAtMs
  ) {
    return invalidRecovery();
  }

  return Object.freeze({
    schemaVersion: 1 as const,
    source: Object.freeze({...claim.source}),
    purgeStartedAtMs: claim.purgeStartedAtMs,
    completedAtMs: claim.completedAtMs ?? nowMs,
  });
};
