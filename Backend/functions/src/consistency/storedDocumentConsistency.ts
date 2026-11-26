import type {
  CallableRequest,
} from "firebase-functions/v2/https";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  CitizenDocumentAccess,
} from "../storage/citizenDocumentAccess";
import type {
  ReadyDocumentVersion,
} from "../storage/documentStorageTypes";
import {
  isDocumentUuid,
  isDocumentVersion,
  isRetrievableDocumentVersion,
} from "../storage/documentStorageValidation";
import {
  verifyDocumentIntegrity,
} from "../storage/documentIntegrity";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import type {
  DocumentConsistencyResult,
} from "./consistencyTypes";
import type {
  ConsistencyExtractor,
} from "./geminiConsistencyExtractor";
import {
  validateConsistencyExtraction,
} from "./consistencyExtractionValidation";
import type {
  ConsistencyExtractionStatus,
} from "./consistencyExtractionValidation";
import {
  compareDocumentEvidence,
} from "./documentConsistencyEngine";

export interface ConsistencyDocumentReference {
  readonly documentId: string;
  readonly version: number;
}

export interface StoredConsistencyResult {
  readonly consistency: DocumentConsistencyResult;
  readonly extraction: readonly {
    readonly documentId: string;
    readonly version: number;
    readonly status: ConsistencyExtractionStatus;
  }[];
  readonly manualVerificationRequired: true;
}

const unavailable = (): never => {
  throw new HttpsError(
    "not-found",
    "Document evidence is not available."
  );
};

const validateReference = (
  reference: ConsistencyDocumentReference
): void => {
  if (
    !reference ||
    !isDocumentUuid(reference.documentId) ||
    !Number.isSafeInteger(reference.version) ||
    reference.version <= 0
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Invalid document reference."
    );
  }
};

const sameMetadata = (
  first: ReadyDocumentVersion,
  second: ReadyDocumentVersion
): boolean => {
  const keys = Object.keys(first);

  return keys.length === Object.keys(second).length &&
    keys.every((key) =>
      Object.prototype.hasOwnProperty.call(second, key) &&
      Reflect.get(first, key) === Reflect.get(second, key)
    );
};

export const createStoredDocumentConsistency = (
  access: CitizenDocumentAccess,
  extract: ConsistencyExtractor
) => {
  assertLocalDocumentStorageEnvironment();

  const read = async (
    request: CallableRequest,
    reference: ConsistencyDocumentReference
  ) => {
    const stored = await access.readOwnDocument(
      request,
      reference.documentId,
      reference.version
    );

    if (
      !isDocumentVersion(stored.metadata) ||
      stored.metadata.status !== "ready" ||
      !isRetrievableDocumentVersion(
        stored.metadata,
        Date.now()
      ) ||
      stored.metadata.documentId !== reference.documentId ||
      stored.metadata.version !== reference.version ||
      stored.metadata.ownerUid !== request.auth?.uid
    ) {
      return unavailable();
    }

    if (
      !verifyDocumentIntegrity(
        stored.content,
        stored.metadata.contentSha256,
        stored.metadata.sizeBytes
      )
    ) {
      throw new HttpsError(
        "data-loss",
        "Document evidence integrity failed."
      );
    }

    return stored;
  };

  return async (
    request: CallableRequest,
    firstRef: ConsistencyDocumentReference,
    secondRef: ConsistencyDocumentReference
  ): Promise<StoredConsistencyResult> => {
    assertLocalDocumentStorageEnvironment();

    validateReference(firstRef);
    validateReference(secondRef);

    if (firstRef.documentId === secondRef.documentId) {
      throw new HttpsError(
        "invalid-argument",
        "Two distinct documents are required."
      );
    }

    // Snapshot references before asynchronous execution.

    const firstReference = Object.freeze({
      documentId: firstRef.documentId,
      version: firstRef.version,
    });

    const secondReference = Object.freeze({
      documentId: secondRef.documentId,
      version: secondRef.version,
    });

    const first = await read(request, firstReference);
    const second = await read(request, secondReference);

    const a = first.metadata;
    const b = second.metadata;

    if (
      a.ownerUid !== b.ownerUid ||
      a.serviceId !== "passport_service" ||
      a.serviceId !== b.serviceId ||
      a.categoryId !== b.categoryId ||
      a.configurationVersion !== b.configurationVersion ||
      a.declaredDocumentType === b.declaredDocumentType
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Documents are not compatible for consistency checking."
      );
    }

    const extractedFirst = validateConsistencyExtraction(
      await extract(
        Buffer.from(first.content),
        a.declaredDocumentType
      ),
      a.declaredDocumentType
    );

    const extractedSecond = validateConsistencyExtraction(
      await extract(
        Buffer.from(second.content),
        b.declaredDocumentType
      ),
      b.declaredDocumentType
    );

    // Recheck current identity, authorization, metadata,
    // expiration and binary integrity after extraction.

    const currentFirst = await read(
      request,
      firstReference
    );

    const currentSecond = await read(
      request,
      secondReference
    );

    if (
      !sameMetadata(a, currentFirst.metadata) ||
      !sameMetadata(b, currentSecond.metadata) ||
      !isRetrievableDocumentVersion(a, Date.now()) ||
      !isRetrievableDocumentVersion(b, Date.now())
    ) {
      return unavailable();
    }

    assertLocalDocumentStorageEnvironment();

    const consistency = compareDocumentEvidence(
      {
        documentId: a.documentId,
        version: a.version,
        documentType: a.declaredDocumentType,
        fullName: extractedFirst.fullName,
        dateOfBirth: extractedFirst.dateOfBirth,
      },
      {
        documentId: b.documentId,
        version: b.version,
        documentType: b.declaredDocumentType,
        fullName: extractedSecond.fullName,
        dateOfBirth: extractedSecond.dateOfBirth,
      }
    );

    const extraction = Object.freeze([
      Object.freeze({
        documentId: a.documentId,
        version: a.version,
        status: extractedFirst.status,
      }),
      Object.freeze({
        documentId: b.documentId,
        version: b.version,
        status: extractedSecond.status,
      }),
    ]);

    return Object.freeze({
      consistency,
      extraction,
      manualVerificationRequired: true as const,
    });
  };
};
