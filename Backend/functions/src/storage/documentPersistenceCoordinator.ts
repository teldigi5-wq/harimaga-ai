import {assertRuntimePreparedSize} from "./hostedEvidencePolicy";
import {randomUUID} from "node:crypto";
import type {Firestore} from "firebase-admin/firestore";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  DocumentContext,
  ReadyDocumentVersion,
} from "./documentStorageTypes";
import {
  isDocumentOwnerUid,
  isDocumentUuid,
} from "./documentStorageValidation";
import {
  buildReadyDocumentCandidate,
} from "./documentLifecycle";
import {
  createDocumentMetadataTransactions,
} from "./documentMetadataTransactions";
import type {
  DocumentOwnerGuard,
  DocumentReservationRecorder,
  DocumentReservationMode,
} from "./documentMetadataTransactions";
import {
  prepareDocumentForStorage,
} from "./prepareDocumentForStorage";
import {
  verifyDocumentIntegrity,
} from "./documentIntegrity";
import type {
  PrivateDocumentStorage,
} from "./privateDocumentStorage";
import {
  assertRuntimeDocumentEnvironment,
} from "./runtimeDocumentDatabase";

export interface DocumentPersistenceCoordinator {
  readonly persistDocument: (
    ownerUid: string,
    documentId: string,
    context: DocumentContext,
    request: unknown,
    mode: DocumentReservationMode
  ) => Promise<ReadyDocumentVersion>;
}

const integrityFailure = (): never => {
  throw new HttpsError(
    "data-loss",
    "Persisted document integrity verification failed."
  );
};

export const createDocumentPersistenceCoordinator = (
  database: Firestore,
  storage: PrivateDocumentStorage,
  authorizeOwner?: DocumentOwnerGuard,
  recordReservation?: DocumentReservationRecorder
): DocumentPersistenceCoordinator => {
  assertRuntimeDocumentEnvironment();

  const transactions =
    createDocumentMetadataTransactions(
      database,
      authorizeOwner,
      recordReservation
    );

  const persistDocument = async (
    ownerUid: string,
    documentId: string,
    context: DocumentContext,
    request: unknown,
    mode: DocumentReservationMode
  ): Promise<ReadyDocumentVersion> => {
    assertRuntimeDocumentEnvironment();

    if (
      !isDocumentOwnerUid(ownerUid) ||
      !isDocumentUuid(documentId) ||
      (mode !== "create" && mode !== "append")
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Invalid document persistence context."
      );
    }

    const trustedContext = Object.freeze({
      serviceId: context.serviceId,
      categoryId: context.categoryId,
      documentTypeId: context.documentTypeId,
      declaredDocumentType:
        context.declaredDocumentType,
      configurationVersion:
        context.configurationVersion,
    });

    // Validate and sanitize before reserving any version.

    const prepared =
      await prepareDocumentForStorage(request);

    assertRuntimePreparedSize(prepared.metadata.sizeBytes);

    if (
      prepared.declaredDocumentType !==
      trustedContext.declaredDocumentType
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Document type does not match its context."
      );
    }

    if (
      !verifyDocumentIntegrity(
        prepared.content,
        prepared.metadata.contentSha256,
        prepared.metadata.sizeBytes
      )
    ) {
      return integrityFailure();
    }

    assertRuntimeDocumentEnvironment();

    const reservation =
      await transactions.reserveDocumentVersion(
        ownerUid,
        documentId,
        trustedContext,
        prepared.metadata,
        randomUUID(),
        mode
      );

    const pending = reservation.pending;

    // Binary writes must never execute inside a retryable
    // Firestore transaction.

    const result = await storage.createObject(
      pending,
      prepared.content
    );

    const stored = Object.freeze({
      generation: result.generation,
      sizeBytes: result.sizeBytes,
      mimeType: result.mimeType,
    });

    const candidate = buildReadyDocumentCandidate(
      pending,
      stored,
      Date.now()
    );

    // Independently read the persisted bytes before
    // publishing the ready version.

    const verifiedContent =
      await storage.readVerifiedObject(candidate);

    if (
      !verifyDocumentIntegrity(
        verifiedContent,
        pending.contentSha256,
        pending.sizeBytes
      )
    ) {
      return integrityFailure();
    }

    assertRuntimeDocumentEnvironment();

    // Do not automatically delete content when a write or
    // finalization has an ambiguous outcome.
    // Recovery will reconcile the authoritative records.

    return transactions.finalizeVerifiedVersion(
      pending,
      stored
    );
  };

  return Object.freeze({
    persistDocument,
  });
};
