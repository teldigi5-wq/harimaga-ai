import type {
  DeclaredDocumentType,
} from "../documents/extractionTypes";
import type {
  ServiceId,
} from "../registry/serviceTypes";

export const DOCUMENT_STORAGE_SCHEMA_VERSION = 1 as const;

export const DOCUMENT_RETENTION_DAYS = 30;

export const DOCUMENT_RETENTION_MS =
  DOCUMENT_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export const DOCUMENT_STORAGE_MIME_TYPE =
  "image/jpeg" as const;

export const DOCUMENT_STORAGE_PREFIX =
  "private-documents" as const;

export const DOCUMENT_STORAGE_BUCKET =
  "demo-harimaga-ai.appspot.com" as const;

export type DocumentPersistenceStatus =
  | "pending"
  | "ready"
  | "failed"
  | "purging";

export type DocumentPersistenceFailure =
  | "storage_write_failed"
  | "integrity_check_failed"
  | "reservation_expired";

export interface DocumentContext {
  readonly serviceId: ServiceId;
  readonly categoryId: string;
  readonly documentTypeId: string;
  readonly declaredDocumentType: DeclaredDocumentType;
  readonly configurationVersion: string;
}

export interface DocumentSeries extends DocumentContext {
  readonly schemaVersion:
    typeof DOCUMENT_STORAGE_SCHEMA_VERSION;
  readonly documentId: string;
  readonly ownerUid: string;
  readonly nextVersion: number;
  readonly currentReadyVersion: number | null;
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
}

export interface SanitizedDocumentMetadata {
  readonly mimeType: typeof DOCUMENT_STORAGE_MIME_TYPE;
  readonly contentSha256: string;
  readonly sizeBytes: number;
  readonly width: number;
  readonly height: number;
}

export interface DocumentVersionBase
  extends DocumentContext, SanitizedDocumentMetadata {
  readonly schemaVersion:
    typeof DOCUMENT_STORAGE_SCHEMA_VERSION;
  readonly documentId: string;
  readonly ownerUid: string;
  readonly version: number;
  readonly reservationId: string;
  readonly objectKey: string;
  readonly reservedAtMs: number;
  readonly expiresAtMs: number;
}

export interface PendingDocumentVersion
  extends DocumentVersionBase {
  readonly status: "pending";
  readonly leaseExpiresAtMs: number;
}

export interface ReadyDocumentVersion
  extends DocumentVersionBase {
  readonly status: "ready";
  readonly storageGeneration: string;
  readonly readyAtMs: number;
}

export interface FailedDocumentVersion
  extends DocumentVersionBase {
  readonly status: "failed";
  readonly failureCode: DocumentPersistenceFailure;
  readonly failedAtMs: number;
}

export interface PurgingDocumentVersion
  extends DocumentVersionBase {
  readonly status: "purging";
  readonly purgeStartedAtMs: number;
}

export type DocumentVersion =
  | PendingDocumentVersion
  | ReadyDocumentVersion
  | FailedDocumentVersion
  | PurgingDocumentVersion;

export interface DocumentVersionReference {
  readonly documentId: string;
  readonly version: number;
  readonly contentSha256: string;
}

export interface PublicDocumentMetadata
  extends DocumentContext {
  readonly documentId: string;
  readonly version: number;
  readonly mimeType: typeof DOCUMENT_STORAGE_MIME_TYPE;
  readonly sizeBytes: number;
  readonly width: number;
  readonly height: number;
  readonly readyAtMs: number;
  readonly expiresAtMs: number;
  readonly manualVerificationRequired: true;
}
