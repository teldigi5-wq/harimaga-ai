import type {
  DocumentReference,
  DocumentSnapshot,
  Firestore,
  Transaction,
} from "firebase-admin/firestore";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  DocumentSeries,
  DocumentVersion,
} from "./documentStorageTypes";
import {
  isDocumentOwnerUid,
  isDocumentSeries,
  isDocumentUuid,
  isDocumentVersion,
  isVersionForSeries,
} from "./documentStorageValidation";
import {
  assertLocalDocumentStorageEnvironment,
} from "./storageEnvironment";

export interface DocumentMetadataRepository {
  readonly seriesReference: (
    ownerUid: string,
    documentId: string
  ) => DocumentReference;

  readonly versionReference: (
    ownerUid: string,
    documentId: string,
    version: number
  ) => DocumentReference;

  readonly readSeries: (
    ownerUid: string,
    documentId: string,
    transaction?: Transaction
  ) => Promise<DocumentSeries | null>;

  readonly readVersion: (
    series: DocumentSeries,
    version: number,
    transaction?: Transaction
  ) => Promise<DocumentVersion | null>;
}

const invalidReference = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Invalid document metadata reference."
  );
};

const corruptedMetadata = (): never => {
  throw new HttpsError(
    "data-loss",
    "Document metadata verification failed."
  );
};

const isVersionNumber = (
  value: unknown
): value is number => {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0;
};

const readSnapshot = (
  reference: DocumentReference,
  transaction?: Transaction
): Promise<DocumentSnapshot> => {
  return transaction ?
    transaction.get(reference) :
    reference.get();
};

export const createDocumentMetadataRepository = (
  database: Firestore
): DocumentMetadataRepository => {
  assertLocalDocumentStorageEnvironment();

  const seriesReference = (
    ownerUid: string,
    documentId: string
  ): DocumentReference => {
    assertLocalDocumentStorageEnvironment();

    if (
      !isDocumentOwnerUid(ownerUid) ||
      !isDocumentUuid(documentId)
    ) {
      return invalidReference();
    }

    return database
      .collection("users")
      .doc(ownerUid)
      .collection("documents")
      .doc(documentId);
  };

  const versionReference = (
    ownerUid: string,
    documentId: string,
    version: number
  ): DocumentReference => {
    assertLocalDocumentStorageEnvironment();

    if (!isVersionNumber(version)) {
      return invalidReference();
    }

    return seriesReference(
      ownerUid,
      documentId
    )
      .collection("versions")
      .doc(String(version));
  };

  const readSeries = async (
    ownerUid: string,
    documentId: string,
    transaction?: Transaction
  ): Promise<DocumentSeries | null> => {
    const reference = seriesReference(
      ownerUid,
      documentId
    );

    const snapshot = await readSnapshot(
      reference,
      transaction
    );

    assertLocalDocumentStorageEnvironment();

    if (!snapshot.exists) {
      return null;
    }

    const record: unknown = snapshot.data();

    if (
      !isDocumentSeries(record) ||
      record.ownerUid !== ownerUid ||
      record.documentId !== documentId
    ) {
      return corruptedMetadata();
    }

    return Object.freeze(record);
  };

  const readVersion = async (
    series: DocumentSeries,
    version: number,
    transaction?: Transaction
  ): Promise<DocumentVersion | null> => {
    assertLocalDocumentStorageEnvironment();

    if (
      !isDocumentSeries(series) ||
      !isVersionNumber(version) ||
      version >= series.nextVersion
    ) {
      return invalidReference();
    }

    const expectedSeries = Object.freeze({
      ...series,
    });

    const reference = versionReference(
      expectedSeries.ownerUid,
      expectedSeries.documentId,
      version
    );

    const snapshot = await readSnapshot(
      reference,
      transaction
    );

    assertLocalDocumentStorageEnvironment();

    if (!snapshot.exists) {
      return null;
    }

    const record: unknown = snapshot.data();

    if (
      !isDocumentVersion(record) ||
      record.version !== version ||
      !isVersionForSeries(
        expectedSeries,
        record
      )
    ) {
      return corruptedMetadata();
    }

    return Object.freeze(record);
  };

  return Object.freeze({
    seriesReference,
    versionReference,
    readSeries,
    readVersion,
  });
};
