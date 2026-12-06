import type {
  Firestore,
  Transaction,
} from "firebase-admin/firestore";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  DocumentSeries,
} from "./documentStorageTypes";
import {
  isDocumentSeries,
  isVersionForSeries,
} from "./documentStorageValidation";
import {
  createDocumentMetadataRepository,
} from "./documentMetadataRepository";
import {
  buildPurgingDocumentVersion,
  completeDocumentRecoveryClaim,
  createDocumentRecoveryClaim,
  isDocumentRecoveryClaim,
  isRecoveryClaimForVersion,
} from "./documentRecoveryMetadata";
import type {
  DocumentRecoveryClaim,
} from "./documentRecoveryMetadata";
import type {
  PrivateDocumentStorage,
} from "./privateDocumentStorage";
import {
  assertLocalDocumentStorageEnvironment,
} from "./storageEnvironment";

export interface DocumentRecoveryCoordinator {
  readonly recoverExpiredVersion: (
    ownerUid: string,
    documentId: string,
    version: number
  ) => Promise<DocumentRecoveryClaim>;
}

const invalidRecovery = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Document is not eligible for recovery."
  );
};

const corruptedRecovery = (): never => {
  throw new HttpsError(
    "data-loss",
    "Document recovery consistency verification failed."
  );
};

const freezeClaim = (
  claim: DocumentRecoveryClaim
): DocumentRecoveryClaim => {
  return Object.freeze({
    ...claim,
    source: Object.freeze({...claim.source}),
  });
};

const sameSource = (
  first: DocumentRecoveryClaim,
  second: DocumentRecoveryClaim
): boolean => {
  const keys = Object.keys(first.source);

  return first.purgeStartedAtMs === second.purgeStartedAtMs &&
    keys.length === Object.keys(second.source).length &&
    keys.every((key) =>
      Object.prototype.hasOwnProperty.call(second.source, key) &&
      Reflect.get(first.source, key) ===
        Reflect.get(second.source, key)
    );
};

export const createDocumentRecoveryCoordinator = (
  database: Firestore,
  storage: PrivateDocumentStorage
): DocumentRecoveryCoordinator => {
  assertLocalDocumentStorageEnvironment();

  const repository =
    createDocumentMetadataRepository(database);

  const readState = async (
    ownerUid: string,
    documentId: string,
    version: number,
    transaction: Transaction
  ) => {
    assertLocalDocumentStorageEnvironment();

    const series = await repository.readSeries(
      ownerUid,
      documentId,
      transaction
    );

    if (!series) {
      throw new HttpsError(
        "not-found",
        "Document series not found."
      );
    }

    const record = await repository.readVersion(
      series,
      version,
      transaction
    );

    if (!record) {
      throw new HttpsError(
        "not-found",
        "Document version not found."
      );
    }

    const seriesRef = repository.seriesReference(
      ownerUid,
      documentId
    );

    const versionRef = repository.versionReference(
      ownerUid,
      documentId,
      version
    );

    const claimRef = versionRef
      .collection("recovery")
      .doc("claim");

    const snapshot = await transaction.get(claimRef);

    let claim: DocumentRecoveryClaim | null = null;

    if (snapshot.exists) {
      const value: unknown = snapshot.data();

      if (
        !isDocumentRecoveryClaim(value) ||
        !isRecoveryClaimForVersion(value, record) ||
        !isVersionForSeries(series, value.source)
      ) {
        return corruptedRecovery();
      }

      claim = freezeClaim(value);
    }

    if (
      (record.status === "purging") !== (claim !== null)
    ) {
      return corruptedRecovery();
    }

    if (series.currentReadyVersion !== null) {
      const current = series.currentReadyVersion === version ?
        record :
        await repository.readVersion(
          series,
          series.currentReadyVersion,
          transaction
        );

      if (!current || current.status !== "ready") {
        return corruptedRecovery();
      }
    }

    assertLocalDocumentStorageEnvironment();

    return {
      series,
      record,
      claim,
      seriesRef,
      versionRef,
      claimRef,
    };
  };

  const recoverExpiredVersion = async (
    ownerUid: string,
    documentId: string,
    version: number
  ): Promise<DocumentRecoveryClaim> => {
    assertLocalDocumentStorageEnvironment();

    // Claim recovery before any binary side effects.

    const claimed = await database.runTransaction(
      async (transaction) => {
        const state = await readState(
          ownerUid,
          documentId,
          version,
          transaction
        );

        if (state.claim) {
          return state.claim;
        }

        if (
          state.record.status !== "pending" &&
          state.record.status !== "ready"
        ) {
          return invalidRecovery();
        }

        const nowMs = Date.now();

        if (nowMs < state.series.updatedAtMs) {
          return invalidRecovery();
        }

        const claim = createDocumentRecoveryClaim(
          state.record,
          nowMs
        );

        const purging =
          buildPurgingDocumentVersion(claim);

        const updatedSeries: DocumentSeries = {
          ...state.series,
          currentReadyVersion:
            state.series.currentReadyVersion === version ?
              null :
              state.series.currentReadyVersion,
          updatedAtMs: nowMs,
        };

        if (
          !isDocumentSeries(updatedSeries) ||
          !isVersionForSeries(updatedSeries, purging)
        ) {
          return corruptedRecovery();
        }

        assertLocalDocumentStorageEnvironment();

        transaction.create(state.claimRef, claim);
        transaction.set(state.versionRef, purging);
        transaction.set(state.seriesRef, updatedSeries);

        return claim;
      }
    );

    // Binary fencing must remain outside Firestore
    // transactions. Retry is safe even after completion.

    assertLocalDocumentStorageEnvironment();

    await storage.fenceExpiredObject(claimed.source);

    assertLocalDocumentStorageEnvironment();

    // Complete only after the provider confirms fencing.

    return database.runTransaction(
      async (transaction) => {
        const state = await readState(
          ownerUid,
          documentId,
          version,
          transaction
        );

        if (
          !state.claim ||
          !sameSource(state.claim, claimed)
        ) {
          return corruptedRecovery();
        }

        if (state.claim.completedAtMs !== null) {
          return state.claim;
        }

        const completed = completeDocumentRecoveryClaim(
          state.claim,
          Date.now()
        );

        assertLocalDocumentStorageEnvironment();

        transaction.set(
          state.claimRef,
          completed
        );

        return completed;
      }
    );
  };

  return Object.freeze({
    recoverExpiredVersion,
  });
};
