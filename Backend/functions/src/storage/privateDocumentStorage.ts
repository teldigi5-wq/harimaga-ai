import type {
  DocumentVersion,
  PendingDocumentVersion,
  ReadyDocumentVersion,
} from "./documentStorageTypes";

export interface StoredDocumentObject {
  readonly generation: string;
  readonly sizeBytes: number;
  readonly mimeType: "image/jpeg";
}

export type DocumentObjectDeletionResult =
  | "deleted"
  | "generation_not_found";

export interface PrivateDocumentStorage {
  readonly providerId:
    | "firebase_storage_emulator"
    | "sqlite_local"
    | "firestore_hosted";

  readonly createObject: (
    version: PendingDocumentVersion,
    content: Buffer
  ) => Promise<StoredDocumentObject>;

  readonly inspectObject: (
    version: DocumentVersion
  ) => Promise<StoredDocumentObject | null>;

  readonly readVerifiedObject: (
    version: ReadyDocumentVersion
  ) => Promise<Buffer>;

  readonly fenceExpiredObject: (
    version: PendingDocumentVersion | ReadyDocumentVersion
  ) => Promise<void>;

  readonly deleteObject: (
    version: DocumentVersion,
    generation: string
  ) => Promise<DocumentObjectDeletionResult>;
}
