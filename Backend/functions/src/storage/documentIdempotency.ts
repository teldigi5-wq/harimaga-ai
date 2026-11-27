import {createHash} from "node:crypto";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  CallableRequest,
} from "firebase-functions/v2/https";
import type {Firestore} from "firebase-admin/firestore";
import type {
  CitizenDocumentAccess,
} from "./citizenDocumentAccess";
import type {
  DocumentReservationRecorder,
} from "./documentMetadataTransactions";
import type {
  DocumentApiWriteMode,
  ParsedDocumentWriteRequest,
} from "./documentApiContracts";
import {
  toPublicDocumentMetadata,
} from "./documentApiContracts";
import type {
  PublicDocumentMetadata,
} from "./documentStorageTypes";
import {
  createDocumentMetadataRepository,
} from "./documentMetadataRepository";
import {
  isDocumentOwnerUid,
  isDocumentUuid,
} from "./documentStorageValidation";
import {
  assertLocalDocumentStorageEnvironment,
} from "./storageEnvironment";

interface OperationReceipt {
  readonly schemaVersion: 1;
  readonly fingerprint: string;
  readonly documentId: string;
  readonly version: number;
  readonly reservationId: string;
  readonly contentSha256: string;
}

export interface DocumentOperation {
  readonly recordReservation: DocumentReservationRecorder;
  readonly replay: (
    request: CallableRequest,
    access: CitizenDocumentAccess
  ) => Promise<PublicDocumentMetadata | null>;
}

const corrupted = (): never => {
  throw new HttpsError(
    "data-loss",
    "Document operation verification failed."
  );
};

const isHash = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[a-f0-9]{64}$/.exec(value)?.[0] === value;

export const buildOperationFingerprint = (
  input: ParsedDocumentWriteRequest,
  mode: DocumentApiWriteMode
): string => {
  const canonical = JSON.stringify([
    1,
    mode,
    mode === "append" ? input.documentId : null,
    input.context.serviceId,
    input.context.categoryId,
    input.context.documentTypeId,
    input.context.declaredDocumentType,
    input.context.configurationVersion,
    input.payload.mimeType,
    input.payload.contentBase64,
  ]);

  return createHash("sha256")
    .update(canonical, "utf8")
    .digest("hex");
};

export const createDocumentOperation = (
  database: Firestore,
  ownerUid: string,
  input: ParsedDocumentWriteRequest,
  mode: DocumentApiWriteMode
): DocumentOperation => {
  assertLocalDocumentStorageEnvironment();

  if (
    !isDocumentOwnerUid(ownerUid) ||
    !isDocumentUuid(input.idempotencyKey)
  ) {
    throw new HttpsError(
      "failed-precondition",
      "Invalid document operation."
    );
  }

  const fingerprint =
    buildOperationFingerprint(input, mode);

  const reference = database
    .collection("users")
    .doc(ownerUid)
    .collection("documentOperations")
    .doc(input.idempotencyKey);

  const repository =
    createDocumentMetadataRepository(database);

  const recordReservation: DocumentReservationRecorder = (
    pending,
    transaction
  ) => {
    assertLocalDocumentStorageEnvironment();

    if (
      pending.ownerUid !== ownerUid ||
      pending.documentId !== input.documentId ||
      pending.status !== "pending"
    ) {
      return corrupted();
    }

    const receipt: OperationReceipt = {
      schemaVersion: 1,
      fingerprint,
      documentId: pending.documentId,
      version: pending.version,
      reservationId: pending.reservationId,
      contentSha256: pending.contentSha256,
    };

    // Create-only: a duplicate key cannot allocate
    // another version in this transaction.

    transaction.create(reference, receipt);
  };

  const replay = async (
    request: CallableRequest,
    access: CitizenDocumentAccess
  ): Promise<PublicDocumentMetadata | null> => {
    assertLocalDocumentStorageEnvironment();

    const snapshot = await reference.get();

    if (!snapshot.exists) {
      return null;
    }

    const receipt = snapshot.data();

    if (
      !receipt ||
      Object.keys(receipt).length !== 6 ||
      receipt.schemaVersion !== 1 ||
      !isHash(receipt.fingerprint) ||
      !isDocumentUuid(receipt.documentId) ||
      !isDocumentUuid(receipt.reservationId) ||
      !isHash(receipt.contentSha256) ||
      typeof receipt.version !== "number" ||
      !Number.isSafeInteger(receipt.version) ||
      receipt.version <= 0
    ) {
      return corrupted();
    }

    if (receipt.fingerprint !== fingerprint) {
      throw new HttpsError(
        "already-exists",
        "Operation key is bound to a different request."
      );
    }

    if (
      (
        mode === "append" &&
        receipt.documentId !== input.documentId
      ) ||
      (
        mode === "create" &&
        receipt.version !== 1
      )
    ) {
      return corrupted();
    }

    const series = await repository.readSeries(
      ownerUid,
      receipt.documentId
    );

    if (!series || receipt.version >= series.nextVersion) {
      return corrupted();
    }

    const version = await repository.readVersion(
      series,
      receipt.version
    );

    if (
      !version ||
      version.reservationId !== receipt.reservationId ||
      version.contentSha256 !== receipt.contentSha256 ||
      version.serviceId !== input.context.serviceId ||
      version.categoryId !== input.context.categoryId ||
      version.documentTypeId !== input.context.documentTypeId ||
      version.declaredDocumentType !==
        input.context.declaredDocumentType ||
      version.configurationVersion !==
        input.context.configurationVersion
    ) {
      return corrupted();
    }

    if (
      version.status === "pending" &&
      Date.now() < version.leaseExpiresAtMs
    ) {
      throw new HttpsError(
        "aborted",
        "Original document operation is incomplete. Retry the same key."
      );
    }

    if (
      version.status !== "ready" ||
      Date.now() >= version.expiresAtMs
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Original document operation is no longer available."
      );
    }

    // Never return cached success without checking
    // current authorization and actual binary integrity.

    const result = await access.readOwnDocument(
      request,
      receipt.documentId,
      receipt.version
    );

    if (
      result.metadata.reservationId !==
        receipt.reservationId ||
      result.metadata.contentSha256 !==
        receipt.contentSha256
    ) {
      return corrupted();
    }

    return toPublicDocumentMetadata(
      result.metadata
    );
  };

  return Object.freeze({
    recordReservation,
    replay,
  });
};
