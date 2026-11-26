import {HttpsError} from "firebase-functions/v2/https";
import {db} from "../config/firebase";
import {
  verifyDemoCallableIdentity,
} from "../security/callableAuthorization";
import {
  readAuthorizationGrant,
} from "../security/authorizationRepository";
import {
  requireCitizenOwnership,
} from "../security/resourceAuthorization";
import {
  createDocumentMetadataRepository,
} from "../storage/documentMetadataRepository";
import {
  isRetrievableDocumentVersion,
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {
  sameReadyMetadata,
} from "./readinessEngine";
import type {
  ReadinessSnapshotGuard,
} from "./storedReadiness";

const unavailable = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "A selected document is no longer current or available."
  );
};

export const verifyReadinessCurrentSnapshot:
  ReadinessSnapshotGuard = async (
    request,
    ownerUid,
    records
  ): Promise<void> => {
    assertLocalDocumentStorageEnvironment();

    if (
      !isDocumentOwnerUid(ownerUid) ||
      records.length > 2
    ) {
      return unavailable();
    }

    const repository =
      createDocumentMetadataRepository(db);

    await db.runTransaction(async (transaction) => {
      const identity =
        await verifyDemoCallableIdentity(request);

      if (identity.uid !== ownerUid) {
        throw new HttpsError(
          "permission-denied",
          "Readiness authorization denied."
        );
      }

      const grant = await readAuthorizationGrant(
        identity.uid,
        identity.claimedRole,
        identity.claimedVersion,
        transaction
      );

      requireCitizenOwnership(
        grant,
        identity.uid,
        ownerUid
      );

      for (const original of records) {
        if (
          original.ownerUid !== ownerUid ||
          !isRetrievableDocumentVersion(original, Date.now())
        ) {
          return unavailable();
        }

        const series = await repository.readSeries(
          ownerUid,
          original.documentId,
          transaction
        );

        if (
          !series ||
          series.currentReadyVersion !== original.version
        ) {
          return unavailable();
        }

        const current = await repository.readVersion(
          series,
          original.version,
          transaction
        );

        if (
          !current ||
          current.status !== "ready" ||
          !sameReadyMetadata(original, current) ||
          !isRetrievableDocumentVersion(current, Date.now())
        ) {
          return unavailable();
        }
      }
    });

    if (
      records.some((record) =>
        !isRetrievableDocumentVersion(record, Date.now())
      )
    ) {
      return unavailable();
    }

    assertLocalDocumentStorageEnvironment();
  };
