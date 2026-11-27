import type {
  CallableRequest,
} from "firebase-functions/v2/https";
import type {
  Transaction,
} from "firebase-admin/firestore";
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
import type {
  DocumentContext,
  ReadyDocumentVersion,
} from "./documentStorageTypes";
import type {
  DocumentOwnerGuard,
  DocumentReservationRecorder,
  DocumentReservationMode,
} from "./documentMetadataTransactions";
import type {
  PrivateDocumentStorage,
} from "./privateDocumentStorage";
import {
  createDocumentPersistenceCoordinator,
} from "./documentPersistenceCoordinator";
import {
  createDocumentMetadataRepository,
} from "./documentMetadataRepository";
import {
  isDocumentOwnerUid,
  isRetrievableDocumentVersion,
} from "./documentStorageValidation";
import {
  verifyDocumentIntegrity,
} from "./documentIntegrity";
import {
  assertLocalDocumentStorageEnvironment,
} from "./storageEnvironment";

export interface CitizenDocumentAccess {
  readonly persistOwnDocument: (
    request: CallableRequest,
    documentId: string,
    context: DocumentContext,
    payload: unknown,
    mode: DocumentReservationMode
  ) => Promise<ReadyDocumentVersion>;

  readonly readOwnDocument: (
    request: CallableRequest,
    documentId: string,
    version: number
  ) => Promise<{
    readonly metadata: ReadyDocumentVersion;
    readonly content: Buffer;
  }>;
}

const deny = (): never => {
  throw new HttpsError(
    "permission-denied",
    "Document authorization denied."
  );
};

const unavailable = (): never => {
  throw new HttpsError(
    "not-found",
    "Document is not available."
  );
};

const verifyCitizen = async (
  request: CallableRequest,
  expectedUid?: string,
  transaction?: Transaction
): Promise<string> => {
  const identity =
    await verifyDemoCallableIdentity(request);

  assertLocalDocumentStorageEnvironment();

  if (
    !isDocumentOwnerUid(identity.uid) ||
    (
      expectedUid !== undefined &&
      expectedUid !== identity.uid
    )
  ) {
    return deny();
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
    expectedUid ?? identity.uid
  );

  assertLocalDocumentStorageEnvironment();

  return identity.uid;
};

export const createCitizenDocumentAccess = (
  storage: PrivateDocumentStorage,
  recordReservation?: DocumentReservationRecorder
): CitizenDocumentAccess => {
  assertLocalDocumentStorageEnvironment();

  const repository =
    createDocumentMetadataRepository(db);

  const persistOwnDocument = async (
    request: CallableRequest,
    documentId: string,
    context: DocumentContext,
    payload: unknown,
    mode: DocumentReservationMode
  ): Promise<ReadyDocumentVersion> => {
    const ownerUid = await verifyCitizen(request);

    const guard: DocumentOwnerGuard = async (
      requestedOwner,
      transaction
    ) => {
      if (requestedOwner !== ownerUid) {
        return deny();
      }

      await verifyCitizen(
        request,
        ownerUid,
        transaction
      );
    };

    const persistence =
      createDocumentPersistenceCoordinator(
        db,
        storage,
        guard,
        recordReservation
      );

    const ready = await persistence.persistDocument(
      ownerUid,
      documentId,
      context,
      payload,
      mode
    );

    await verifyCitizen(request, ownerUid);

    return ready;
  };

  const readOwnDocument = async (
    request: CallableRequest,
    documentId: string,
    version: number
  ): Promise<{
    readonly metadata: ReadyDocumentVersion;
    readonly content: Buffer;
  }> => {
    const ownerUid = await verifyCitizen(request);

    const readAuthorizedVersion = async (
      transaction: Transaction
    ): Promise<ReadyDocumentVersion> => {
      await verifyCitizen(
        request,
        ownerUid,
        transaction
      );

      const series = await repository.readSeries(
        ownerUid,
        documentId,
        transaction
      );

      if (!series) {
        return unavailable();
      }

      const record = await repository.readVersion(
        series,
        version,
        transaction
      );

      if (
        !record ||
        record.status !== "ready" ||
        !isRetrievableDocumentVersion(
          record,
          Date.now()
        )
      ) {
        return unavailable();
      }

      return record;
    };

    const metadata = await db.runTransaction(
      readAuthorizedVersion
    );

    const content =
      await storage.readVerifiedObject(metadata);

    if (
      !verifyDocumentIntegrity(
        content,
        metadata.contentSha256,
        metadata.sizeBytes
      )
    ) {
      throw new HttpsError(
        "data-loss",
        "Document integrity verification failed."
      );
    }

    // Recheck authorization and authoritative metadata
    // after reading binary content.

    const current = await db.runTransaction(
      readAuthorizedVersion
    );

    const keys = Object.keys(metadata);

    if (
      keys.length !== Object.keys(current).length ||
      !keys.every((key) =>
        Object.prototype.hasOwnProperty.call(current, key) &&
        Reflect.get(metadata, key) ===
          Reflect.get(current, key)
      )
    ) {
      return unavailable();
    }

    if (
      !isRetrievableDocumentVersion(
        current,
        Date.now()
      )
    ) {
      return unavailable();
    }

    assertLocalDocumentStorageEnvironment();

    return Object.freeze({
      metadata: current,
      content: Buffer.from(content),
    });
  };

  return Object.freeze({
    persistOwnDocument,
    readOwnDocument,
  });
};
