import {assertRuntimeVersionLimit} from "./hostedEvidencePolicy";
import type {
  Firestore,
  Transaction,
} from "firebase-admin/firestore";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  DocumentContext,
  DocumentSeries,
  PendingDocumentVersion,
  ReadyDocumentVersion,
  SanitizedDocumentMetadata,
} from "./documentStorageTypes";
import {
  isDocumentSeries,
  isDocumentVersion,
  isVersionForSeries,
} from "./documentStorageValidation";
import {
  allocateDocumentVersion,
  buildReadyDocumentCandidate,
  initializeDocumentSeries,
} from "./documentLifecycle";
import type {
  DocumentVersionReservation,
} from "./documentLifecycle";
import {
  createDocumentMetadataRepository,
} from "./documentMetadataRepository";
import type {
  StoredDocumentObject,
} from "./privateDocumentStorage";
import {
  assertRuntimeDocumentEnvironment,
} from "./runtimeDocumentDatabase";

export type DocumentOwnerGuard = (
  ownerUid: string,
  transaction: Transaction
) => Promise<void>;

export type DocumentReservationRecorder = (
  pending: PendingDocumentVersion,
  transaction: Transaction
) => void;

export type DocumentReservationMode =
  | "create"
  | "append";

export interface DocumentMetadataTransactions {
  readonly reserveDocumentVersion: (
    ownerUid: string,
    documentId: string,
    context: DocumentContext,
    metadata: SanitizedDocumentMetadata,
    reservationId: string,
    mode: DocumentReservationMode
  ) => Promise<DocumentVersionReservation>;

  readonly finalizeVerifiedVersion: (
    expectedPending: PendingDocumentVersion,
    verifiedObject: StoredDocumentObject
  ) => Promise<ReadyDocumentVersion>;
}

const invalidTransition = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Invalid document persistence transition."
  );
};

const corruptedMetadata = (): never => {
  throw new HttpsError(
    "data-loss",
    "Document metadata consistency verification failed."
  );
};

const sameContext = (
  first: DocumentContext,
  second: DocumentContext
): boolean => {
  return first.serviceId === second.serviceId &&
    first.categoryId === second.categoryId &&
    first.documentTypeId === second.documentTypeId &&
    first.declaredDocumentType ===
      second.declaredDocumentType &&
    first.configurationVersion ===
      second.configurationVersion;
};

const sameRecord = (
  first: object,
  second: object
): boolean => {
  const keys = Object.keys(first);

  return keys.length === Object.keys(second).length &&
    keys.every((key) =>
      Object.prototype.hasOwnProperty.call(second, key) &&
      Reflect.get(first, key) === Reflect.get(second, key)
    );
};

export const createDocumentMetadataTransactions = (
  database: Firestore,
  authorizeOwner?: DocumentOwnerGuard,
  recordReservation?: DocumentReservationRecorder
): DocumentMetadataTransactions => {
  assertRuntimeDocumentEnvironment();

  const repository =
    createDocumentMetadataRepository(database);

  const verifyReadyPointer = async (
    series: DocumentSeries,
    transaction: Transaction
  ): Promise<void> => {
    if (series.currentReadyVersion === null) {
      return;
    }

    const current = await repository.readVersion(
      series,
      series.currentReadyVersion,
      transaction
    );

    if (!current || current.status !== "ready") {
      return corruptedMetadata();
    }
  };

  const reserveDocumentVersion = async (
    ownerUid: string,
    documentId: string,
    context: DocumentContext,
    metadata: SanitizedDocumentMetadata,
    reservationId: string,
    mode: DocumentReservationMode
  ): Promise<DocumentVersionReservation> => {
    assertRuntimeDocumentEnvironment();

    if (mode !== "create" && mode !== "append") {
      return invalidTransition();
    }

    const requestedContext = Object.freeze({
      ...context,
    });

    const requestedMetadata = Object.freeze({
      ...metadata,
    });

    const seriesRef = repository.seriesReference(
      ownerUid,
      documentId
    );

    return database.runTransaction(async (transaction) => {
      assertRuntimeDocumentEnvironment();

      await authorizeOwner?.(ownerUid, transaction);

      const existing = await repository.readSeries(
        ownerUid,
        documentId,
        transaction
      );

      let series: DocumentSeries;

      if (mode === "create") {
        if (existing) {
          throw new HttpsError(
            "already-exists",
            "Document series already exists."
          );
        }

        series = initializeDocumentSeries(
          documentId,
          ownerUid,
          requestedContext,
          Date.now()
        );
      } else {
        if (!existing) {
          throw new HttpsError(
            "not-found",
            "Document series not found."
          );
        }

        if (!sameContext(existing, requestedContext)) {
          return invalidTransition();
        }

        await verifyReadyPointer(
          existing,
          transaction
        );

        series = existing;
      }

      assertRuntimeVersionLimit(series.nextVersion);

      const reservation = allocateDocumentVersion(
        series,
        reservationId,
        requestedMetadata,
        Date.now()
      );

      const versionRef = repository.versionReference(
        ownerUid,
        documentId,
        reservation.pending.version
      );

      assertRuntimeDocumentEnvironment();

      // All reads precede transaction writes.
      // No SQLite or other external side effects occur here.

      if (mode === "create") {
        transaction.create(
          seriesRef,
          reservation.series
        );
      } else {
        transaction.set(
          seriesRef,
          reservation.series
        );
      }

      recordReservation?.(reservation.pending, transaction);
      transaction.create(
        versionRef,
        reservation.pending
      );

      return reservation;
    });
  };

  const finalizeVerifiedVersion = async (
    expectedPending: PendingDocumentVersion,
    verifiedObject: StoredDocumentObject
  ): Promise<ReadyDocumentVersion> => {
    assertRuntimeDocumentEnvironment();

    if (
      !isDocumentVersion(expectedPending) ||
      expectedPending.status !== "pending"
    ) {
      return invalidTransition();
    }

    const expected = Object.freeze({
      ...expectedPending,
    });

    const stored = Object.freeze({
      generation: verifiedObject.generation,
      sizeBytes: verifiedObject.sizeBytes,
      mimeType: verifiedObject.mimeType,
    });

    // The caller must verify binary integrity before calling
    // this function. Provider metadata alone is not proof.

    return database.runTransaction(async (transaction) => {
      assertRuntimeDocumentEnvironment();

      await authorizeOwner?.(
        expected.ownerUid,
        transaction
      );

      const series = await repository.readSeries(
        expected.ownerUid,
        expected.documentId,
        transaction
      );

      if (!series) {
        throw new HttpsError(
          "not-found",
          "Document series not found."
        );
      }

      if (!isVersionForSeries(series, expected)) {
        return invalidTransition();
      }

      const actual = await repository.readVersion(
        series,
        expected.version,
        transaction
      );

      if (!actual) {
        throw new HttpsError(
          "not-found",
          "Document version not found."
        );
      }

      await verifyReadyPointer(
        series,
        transaction
      );

      // A repeated finalization must identify exactly the
      // same reservation, metadata and storage generation.

      if (actual.status === "ready") {
        const replayTime = Date.now();

        if (
          replayTime < actual.readyAtMs ||
          replayTime >= actual.expiresAtMs
        ) {
          return invalidTransition();
        }

        const replay = buildReadyDocumentCandidate(
          expected,
          stored,
          actual.readyAtMs
        );

        if (!sameRecord(actual, replay)) {
          return invalidTransition();
        }

        if (
          series.currentReadyVersion === null ||
          series.currentReadyVersion < actual.version
        ) {
          return corruptedMetadata();
        }

        return actual;
      }

      if (
        actual.status !== "pending" ||
        !sameRecord(actual, expected)
      ) {
        return invalidTransition();
      }

      const nowMs = Date.now();

      if (nowMs < series.updatedAtMs) {
        return invalidTransition();
      }

      const ready = buildReadyDocumentCandidate(
        actual,
        stored,
        nowMs
      );

      const updatedSeries: DocumentSeries = {
        ...series,
        currentReadyVersion: Math.max(
          series.currentReadyVersion ?? 0,
          ready.version
        ),
        updatedAtMs: nowMs,
      };

      if (
        !isDocumentSeries(updatedSeries) ||
        !isVersionForSeries(updatedSeries, ready)
      ) {
        return corruptedMetadata();
      }

      const seriesRef = repository.seriesReference(
        series.ownerUid,
        series.documentId
      );

      const versionRef = repository.versionReference(
        series.ownerUid,
        series.documentId,
        ready.version
      );

      assertRuntimeDocumentEnvironment();

      transaction.set(versionRef, ready);
      transaction.set(seriesRef, updatedSeries);

      return ready;
    });
  };

  return Object.freeze({
    reserveDocumentVersion,
    finalizeVerifiedVersion,
  });
};
