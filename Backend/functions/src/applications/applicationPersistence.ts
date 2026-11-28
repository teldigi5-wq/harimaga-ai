import {isServiceOperationAllowed} from "../registry/serviceSafetyPolicy";
import {randomUUID} from "node:crypto";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  CallableRequest,
} from "firebase-functions/v2/https";
import type {
  Transaction,
} from "firebase-admin/firestore";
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
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {
  isDocumentUuid,
  isDocumentSha256,
  isDocumentOwnerUid,
  isRetrievableDocumentVersion,
} from "../storage/documentStorageValidation";
import {
  createDocumentMetadataRepository,
} from "../storage/documentMetadataRepository";
import {
  verifyDocumentIntegrity,
} from "../storage/documentIntegrity";
import type {
  ReadyDocumentVersion,
} from "../storage/documentStorageTypes";
import type {
  CitizenDocumentAccess,
} from "../storage/citizenDocumentAccess";
import {
  sameReadyMetadata,
} from "../readiness/readinessEngine";
import {
  buildSubmissionFingerprint,
  parseApplicationSubmission,
} from "./applicationRequest";
import {
  buildApplicationSubmission,
} from "./applicationSubmission";
import type {
  ApplicationSubmissionRecord,
  ApplicationSubmissionRequest,
} from "./applicationTypes";

interface SubmissionReceipt {
  readonly schemaVersion: 1;
  readonly applicationId: string;
  readonly fingerprint: string;
}

const corrupted = (): never => {
  throw new HttpsError(
    "data-loss",
    "Application persistence verification failed."
  );
};

const unavailable = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Application evidence is no longer current."
  );
};

const exactKeys = (
  value: unknown,
  keys: readonly string[]
): boolean =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) =>
    Object.prototype.hasOwnProperty.call(value, key)
  );

const isReceipt = (
  value: unknown
): value is SubmissionReceipt => {
  if (
    !exactKeys(value, [
      "schemaVersion",
      "applicationId",
      "fingerprint",
    ])
  ) {
    return false;
  }

  const record = value as SubmissionReceipt;

  return record.schemaVersion === 1 &&
    isDocumentUuid(record.applicationId) &&
    isDocumentSha256(record.fingerprint);
};

export const validateStoredApplication = (
  input: unknown,
  ownerUid: string,
  applicationId: string,
  fingerprint: string,
  request: ApplicationSubmissionRequest
): ApplicationSubmissionRecord => {
  if (!exactKeys(input, [
    "schemaVersion",
    "applicationId",
    "ownerUid",
    "serviceId",
    "categoryId",
    "departmentId",
    "internalServiceCode",
    "configurationVersion",
    "verificationStatus",
    "status",
    "readinessStatus",
    "consistencyMode",
    "submittedAtMs",
    "requestFingerprint",
    "evidence",
    "prototype",
    "manualVerificationRequired",
    "acknowledgePrototype",
  ])) {
    return corrupted();
  }

  const record = input as ApplicationSubmissionRecord;

  if (
    record.schemaVersion !== 1 ||
    record.applicationId !== applicationId ||
    record.ownerUid !== ownerUid ||
    record.requestFingerprint !== fingerprint ||
    !isServiceOperationAllowed(
      record.serviceId,
      record.categoryId,
      "submit_for_internal_review"
    ) ||
    record.serviceId !== request.serviceId ||
    record.categoryId !== request.categoryId ||
    record.departmentId !==
      "department_immigration_emigration" ||
    record.internalServiceCode !== "INTERNAL-PP-01" ||
    typeof record.configurationVersion !== "string" ||
    /^prototype-v[1-9][0-9]{0,8}$/
      .exec(record.configurationVersion)?.[0] !==
      record.configurationVersion ||
    record.verificationStatus !== "unverified_prototype" ||
    record.status !== "submitted_for_review" ||
    record.readinessStatus !== "requires_review" ||
    record.consistencyMode !== "not_run" ||
    !Number.isSafeInteger(record.submittedAtMs) ||
    record.submittedAtMs <= 0 ||
    record.submittedAtMs > Date.now() ||
    record.prototype !== true ||
    record.manualVerificationRequired !== true ||
    record.acknowledgePrototype !== true ||
    !Array.isArray(record.evidence) ||
    record.evidence.length !== 2
  ) {
    return corrupted();
  }

  for (const [index, evidence] of record.evidence.entries()) {
    if (
      !exactKeys(evidence, [
        "documentId",
        "version",
        "documentTypeId",
        "contentSha256",
        "reservationId",
        "storageGeneration",
        "expiresAtMs",
      ]) ||
      !isDocumentUuid(evidence.documentId) ||
      !Number.isSafeInteger(evidence.version) ||
      evidence.version <= 0 ||
      evidence.documentTypeId !== (
        index === 0 ?
          "national_identity_card" :
          "birth_certificate"
      ) ||
      !isDocumentSha256(evidence.contentSha256) ||
      !isDocumentUuid(evidence.reservationId) ||
      typeof evidence.storageGeneration !== "string" ||
      /^[1-9][0-9]{0,19}$/
        .exec(evidence.storageGeneration)?.[0] !==
        evidence.storageGeneration ||
      !Number.isSafeInteger(evidence.expiresAtMs) ||
      evidence.expiresAtMs <= record.submittedAtMs
    ) {
      return corrupted();
    }
  }

  if (
    record.evidence[0].documentId ===
      record.evidence[1].documentId ||
    !request.documents.every((reference) =>
      record.evidence.some((evidence) =>
        evidence.documentId === reference.documentId &&
        evidence.version === reference.version
      )
    )
  ) {
    return corrupted();
  }

  return record;
};

export const verifySubmissionCitizen = async (
  request: CallableRequest,
  ownerUid: string,
  transaction: Transaction
): Promise<void> => {
  assertLocalDocumentStorageEnvironment();

  const identity =
    await verifyDemoCallableIdentity(request);

  if (
    !isDocumentOwnerUid(ownerUid) ||
    identity.uid !== ownerUid
  ) {
    throw new HttpsError(
      "permission-denied",
      "Application authorization denied."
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

  assertLocalDocumentStorageEnvironment();
};

const lookupSubmission = async (
  transaction: Transaction,
  ownerUid: string,
  request: ApplicationSubmissionRequest,
  fingerprint: string
): Promise<ApplicationSubmissionRecord | null> => {
  const user = db.collection("users").doc(ownerUid);

  const operationRef = user
    .collection("applicationOperations")
    .doc(request.idempotencyKey);

  const fingerprintRef = user
    .collection("applicationFingerprints")
    .doc(fingerprint);

  const operation = await transaction.get(operationRef);

  const index = await transaction.get(fingerprintRef);

  const operationData: unknown = operation.data();

  const indexData: unknown = index.data();

  if (operation.exists) {
    if (!isReceipt(operationData)) {
      return corrupted();
    }

    if (operationData.fingerprint !== fingerprint) {
      throw new HttpsError(
        "already-exists",
        "Submission key belongs to another request."
      );
    }

    if (!index.exists) {
      return corrupted();
    }
  }

  if (!index.exists) {
    return null;
  }

  if (
    !isReceipt(indexData) ||
    indexData.fingerprint !== fingerprint
  ) {
    return corrupted();
  }

  if (
    operation.exists &&
    (
      !isReceipt(operationData) ||
      operationData.applicationId !== indexData.applicationId
    )
  ) {
    return corrupted();
  }

  const snapshot = await transaction.get(
    db.collection("applications")
      .doc(indexData.applicationId)
  );

  if (!snapshot.exists) {
    return corrupted();
  }

  const record = validateStoredApplication(
    snapshot.data(),
    ownerUid,
    indexData.applicationId,
    fingerprint,
    request
  );

  // Bind an additional key to the existing application.
  // This cannot create another application.

  if (!operation.exists) {
    transaction.create(operationRef, indexData);
  }

  return record;
};

export const createApplicationPersistence = (
  access: CitizenDocumentAccess
) => {
  assertLocalDocumentStorageEnvironment();

  const repository =
    createDocumentMetadataRepository(db);

  return async (
    caller: CallableRequest,
    ownerUid: string,
    input: unknown
  ): Promise<ApplicationSubmissionRecord> => {
    assertLocalDocumentStorageEnvironment();

    if (
      !isDocumentOwnerUid(ownerUid) ||
      caller.auth?.uid !== ownerUid
    ) {
      throw new HttpsError(
        "permission-denied",
        "Application authorization denied."
      );
    }

    const request = parseApplicationSubmission(input);

    const fingerprint = buildSubmissionFingerprint(
      ownerUid,
      request
    );

    // Replays acknowledge an already committed submission.
    // They do not create a new submission or revalidate
    // old evidence as current.

    const previous = await db.runTransaction(
      async (transaction) => {
        await verifySubmissionCitizen(
          caller,
          ownerUid,
          transaction
        );

        return lookupSubmission(
          transaction,
          ownerUid,
          request,
          fingerprint
        );
      }
    );

    if (previous) {
      return previous;
    }

    const records: ReadyDocumentVersion[] = [];

    // Verify the actual private document binaries.

    for (const reference of request.documents) {
      const stored = await access.readOwnDocument(
        caller,
        reference.documentId,
        reference.version
      );

      if (
        stored.metadata.ownerUid !== ownerUid ||
        stored.metadata.documentId !== reference.documentId ||
        stored.metadata.version !== reference.version ||
        !isRetrievableDocumentVersion(
          stored.metadata,
          Date.now()
        )
      ) {
        return unavailable();
      }

      if (!verifyDocumentIntegrity(
        stored.content,
        stored.metadata.contentSha256,
        stored.metadata.sizeBytes
      )) {
        return corrupted();
      }

      records.push(Object.freeze({...stored.metadata}));
    }

    const applicationId = randomUUID();

    // Validate registry requirements before persistence.

    buildApplicationSubmission(
      ownerUid,
      applicationId,
      request,
      records
    );

    return db.runTransaction(async (transaction) => {
      await verifySubmissionCitizen(
        caller,
        ownerUid,
        transaction
      );

      // Recheck duplicate protection inside the
      // transaction to handle concurrent submissions.

      const replay = await lookupSubmission(
        transaction,
        ownerUid,
        request,
        fingerprint
      );

      if (replay) {
        return replay;
      }

      for (const original of records) {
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

      const application = buildApplicationSubmission(
        ownerUid,
        applicationId,
        request,
        records,
        Date.now()
      );

      const receipt: SubmissionReceipt = {
        schemaVersion: 1,
        applicationId,
        fingerprint,
      };

      const user = db.collection("users").doc(ownerUid);

      assertLocalDocumentStorageEnvironment();

      transaction.create(
        db.collection("applications").doc(applicationId),
        application
      );

      transaction.create(
        user.collection("applicationOperations")
          .doc(request.idempotencyKey),
        receipt
      );

      transaction.create(
        user.collection("applicationFingerprints")
          .doc(fingerprint),
        receipt
      );

      return application;
    });
  };
};

export const toPublicSubmission = (
  record: ApplicationSubmissionRecord
) => Object.freeze({
  schemaVersion: record.schemaVersion,
  applicationId: record.applicationId,
  serviceId: record.serviceId,
  categoryId: record.categoryId,
  configurationVersion: record.configurationVersion,
  verificationStatus: record.verificationStatus,
  status: record.status,
  readinessStatus: record.readinessStatus,
  consistencyMode: record.consistencyMode,
  submittedAtMs: record.submittedAtMs,
  documents: Object.freeze(
    record.evidence.map((evidence) => Object.freeze({
      documentId: evidence.documentId,
      version: evidence.version,
      documentTypeId: evidence.documentTypeId,
    }))
  ),
  prototype: true as const,
  manualVerificationRequired: true as const,
  disclaimer:
    "Prototype submission for internal human review only. " +
    "Not submitted to a government department.",
});
