import {isServiceOperationAllowed} from "../registry/serviceSafetyPolicy";
import {randomUUID} from "node:crypto";
import {isDeepStrictEqual} from "node:util";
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
  requireOfficerDepartment,
} from "../security/authorizationGuards";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {
  isDocumentUuid,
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
  PrivateDocumentStorage,
} from "../storage/privateDocumentStorage";
import {
  toPublicDocumentMetadata,
} from "../storage/documentApiContracts";
import {
  buildSubmissionFingerprint,
  parseApplicationSubmission,
} from "../applications/applicationRequest";
import {
  validateStoredApplication,
} from "../applications/applicationPersistence";
import type {
  ApplicationSubmissionRecord,
} from "../applications/applicationTypes";
import {
  readExactReviewRecord,
  isReviewState,
} from "./reviewValidation";
import {
  claimReview,
  completeReview,
  requireActiveReviewLock,
} from "./reviewLifecycle";
import type {
  ReviewState,
  CompleteReviewRequest,
} from "./reviewTypes";

const DEPARTMENT = "department_immigration_emigration";

const corrupted = (): never => {
  throw new HttpsError(
    "data-loss",
    "Authoritative review data is invalid."
  );
};

const unavailable = (): never => {
  throw new HttpsError(
    "not-found",
    "Application evidence is unavailable."
  );
};

const deny = (): never => {
  throw new HttpsError(
    "permission-denied",
    "Officer review authorization denied."
  );
};

const reviewReference = (applicationId: string) =>
  db.collection("applicationReviews").doc(applicationId);

export const authorizeReviewOfficer = async (
  request: CallableRequest,
  transaction: Transaction
) => {
  assertLocalDocumentStorageEnvironment();

  const identity =
    await verifyDemoCallableIdentity(request);

  if (!isDocumentOwnerUid(identity.uid)) {
    return deny();
  }

  const grant = await readAuthorizationGrant(
    identity.uid,
    identity.claimedRole,
    identity.claimedVersion,
    transaction
  );

  requireOfficerDepartment(grant, DEPARTMENT);

  if (grant.role !== "officer") {
    return deny();
  }

  return {uid: identity.uid, grant};
};

export const readApplication = async (
  applicationId: string,
  transaction: Transaction
): Promise<ApplicationSubmissionRecord> => {
  if (!isDocumentUuid(applicationId)) {
    return unavailable();
  }

  const snapshot = await transaction.get(
    db.collection("applications").doc(applicationId)
  );

  if (!snapshot.exists) {
    return unavailable();
  }

  const raw = snapshot.data();

  if (
    !raw ||
    !isDocumentOwnerUid(raw.ownerUid) ||
    !Array.isArray(raw.evidence) ||
    raw.evidence.length !== 2
  ) {
    return corrupted();
  }

  let record: ApplicationSubmissionRecord;

  try {
    const parsed = parseApplicationSubmission({
      serviceId: raw.serviceId,
      categoryId: raw.categoryId,
      documents: raw.evidence.map((item) => ({
        documentId: item.documentId,
        version: item.version,
      })),
      idempotencyKey: randomUUID(),
      acknowledgePrototype: raw.acknowledgePrototype,
    });

    const fingerprint = buildSubmissionFingerprint(
      raw.ownerUid,
      parsed
    );

    record = validateStoredApplication(
      raw,
      raw.ownerUid,
      applicationId,
      fingerprint,
      parsed
    );
  } catch {
    return corrupted();
  }

  if (!isServiceOperationAllowed(
    record.serviceId,
    record.categoryId,
    "internal_officer_review"
  )) {
    return corrupted();
  }

  const index = await transaction.get(
    db.collection("users")
      .doc(record.ownerUid)
      .collection("applicationFingerprints")
      .doc(record.requestFingerprint)
  );

  const receipt = readExactReviewRecord(
    index.data(),
    ["schemaVersion", "applicationId", "fingerprint"]
  );

  if (
    !receipt ||
    receipt.schemaVersion !== 1 ||
    receipt.applicationId !== applicationId ||
    receipt.fingerprint !== record.requestFingerprint
  ) {
    return corrupted();
  }

  return record;
};

export const readReview = async (
  application: ApplicationSubmissionRecord,
  transaction: Transaction
): Promise<ReviewState | null> => {
  const snapshot = await transaction.get(
    reviewReference(application.applicationId)
  );

  if (!snapshot.exists) {
    return null;
  }

  const record: unknown = snapshot.data();

  if (
    !isReviewState(record) ||
    record.applicationId !== application.applicationId ||
    record.departmentId !== application.departmentId ||
    record.updatedAtMs < application.submittedAtMs ||
    record.updatedAtMs > Date.now()
  ) {
    return corrupted();
  }

  return Object.freeze(record);
};

const readEvidence = async (
  application: ApplicationSubmissionRecord,
  transaction: Transaction
): Promise<readonly ReadyDocumentVersion[]> => {
  const repository =
    createDocumentMetadataRepository(db);

  const records: ReadyDocumentVersion[] = [];

  for (const evidence of application.evidence) {
    const series = await repository.readSeries(
      application.ownerUid,
      evidence.documentId,
      transaction
    );

    if (!series || evidence.version >= series.nextVersion) {
      return unavailable();
    }

    const record = await repository.readVersion(
      series,
      evidence.version,
      transaction
    );

    if (
      !record ||
      record.status !== "ready" ||
      !isRetrievableDocumentVersion(record, Date.now())
    ) {
      return unavailable();
    }

    if (
      record.serviceId !== application.serviceId ||
      record.categoryId !== application.categoryId ||
      record.configurationVersion !==
        application.configurationVersion ||
      record.documentTypeId !== evidence.documentTypeId ||
      record.declaredDocumentType !== evidence.documentTypeId ||
      record.contentSha256 !== evidence.contentSha256 ||
      record.reservationId !== evidence.reservationId ||
      record.storageGeneration !== evidence.storageGeneration ||
      record.expiresAtMs !== evidence.expiresAtMs ||
      record.readyAtMs > application.submittedAtMs
    ) {
      return corrupted();
    }

    records.push(record);
  }

  return Object.freeze(records);
};

const readVerifiedBinary = async (
  storage: PrivateDocumentStorage,
  record: ReadyDocumentVersion
): Promise<Buffer> => {
  assertLocalDocumentStorageEnvironment();

  if (!isRetrievableDocumentVersion(record, Date.now())) {
    return unavailable();
  }

  const content = await storage.readVerifiedObject(record);

  if (!verifyDocumentIntegrity(
    content,
    record.contentSha256,
    record.sizeBytes
  )) {
    return corrupted();
  }

  return content;
};

const writeTransition = (
  transaction: Transaction,
  previous: ReviewState | null,
  next: ReviewState
): void => {
  const reference = reviewReference(next.applicationId);

  const event = {
    schemaVersion: 1,
    applicationId: next.applicationId,
    revision: next.revision,
    previousStatus: previous?.status ??
      "submitted_for_review",
    status: next.status,
    actorUid: next.assignedOfficerUid,
    authorizationVersion:
      next.reviewerAuthorizationVersion,
    occurredAtMs: next.updatedAtMs,
    prototype: true,
  };

  assertLocalDocumentStorageEnvironment();

  if (previous) {
    transaction.set(reference, next);
  } else {
    transaction.create(reference, next);
  }

  transaction.create(
    reference.collection("events")
      .doc(String(next.revision)),
    event
  );
};

export const claimStoredReview = async (
  request: CallableRequest,
  applicationId: string
): Promise<ReviewState> => {
  const newLockId = randomUUID();

  return db.runTransaction(async (transaction) => {
    const actor = await authorizeReviewOfficer(
      request,
      transaction
    );

    const application = await readApplication(
      applicationId,
      transaction
    );

    const previous = await readReview(
      application,
      transaction
    );

    const records = await readEvidence(
      application,
      transaction
    );

    const now = Date.now();

    if (records.some((record) =>
      !isRetrievableDocumentVersion(record, now)
    )) {
      return unavailable();
    }

    const next = claimReview(
      application,
      previous,
      actor.grant,
      actor.uid,
      newLockId,
      now
    );

    if (!previous || next.revision !== previous.revision) {
      writeTransition(transaction, previous, next);
    }

    return next;
  });
};

const readLockedSnapshot = async (
  request: CallableRequest,
  applicationId: string,
  lockId: string,
  transaction: Transaction
) => {
  const actor = await authorizeReviewOfficer(
    request,
    transaction
  );

  const application = await readApplication(
    applicationId,
    transaction
  );

  const state = await readReview(
    application,
    transaction
  );

  if (!state) {
    return deny();
  }

  requireActiveReviewLock(
    application,
    state,
    actor.grant,
    actor.uid,
    lockId
  );

  const records = await readEvidence(
    application,
    transaction
  );

  const now = Date.now();

  requireActiveReviewLock(
    application,
    state,
    actor.grant,
    actor.uid,
    lockId,
    now
  );

  if (records.some((record) =>
    !isRetrievableDocumentVersion(record, now)
  )) {
    return unavailable();
  }

  return {actor, application, state, records};
};

type LockedSnapshot = Awaited<
  ReturnType<typeof readLockedSnapshot>
>;

const requireUnchangedSnapshot = (
  first: LockedSnapshot,
  second: LockedSnapshot
): void => {
  if (
    !isDeepStrictEqual(first.application, second.application) ||
    !isDeepStrictEqual(first.state, second.state) ||
    !isDeepStrictEqual(first.records, second.records) ||
    !isDeepStrictEqual(first.actor, second.actor)
  ) {
    throw new HttpsError(
      "aborted",
      "Review evidence or authorization has changed."
    );
  }
};

export const readStoredReviewEvidence = async (
  request: CallableRequest,
  storage: PrivateDocumentStorage,
  applicationId: string,
  lockId: string,
  documentId: string
) => {
  const before = await db.runTransaction(
    (transaction) => readLockedSnapshot(
      request,
      applicationId,
      lockId,
      transaction
    )
  );

  const selected = before.records.find((record) =>
    record.documentId === documentId
  );

  if (!selected) {
    return unavailable();
  }

  const content = await readVerifiedBinary(
    storage,
    selected
  );

  const after = await db.runTransaction(
    (transaction) => readLockedSnapshot(
      request,
      applicationId,
      lockId,
      transaction
    )
  );

  requireUnchangedSnapshot(before, after);

  requireActiveReviewLock(
    after.application,
    after.state,
    after.actor.grant,
    after.actor.uid,
    lockId
  );

  if (after.records.some((record) =>
    !isRetrievableDocumentVersion(record, Date.now())
  )) {
    return unavailable();
  }

  assertLocalDocumentStorageEnvironment();

  return Object.freeze({
    applicationId,
    metadata: toPublicDocumentMetadata(selected),
    contentBase64: content.toString("base64"),
    prototype: true as const,
    manualVerificationRequired: true as const,
  });
};

export const completeStoredReview = async (
  request: CallableRequest,
  storage: PrivateDocumentStorage,
  input: CompleteReviewRequest
): Promise<ReviewState> => {
  const before = await db.runTransaction(
    (transaction) => readLockedSnapshot(
      request,
      input.applicationId,
      input.lockId,
      transaction
    )
  );

  // Both bound binaries must pass integrity checks.

  for (const record of before.records) {
    await readVerifiedBinary(storage, record);
  }

  return db.runTransaction(async (transaction) => {
    const current = await readLockedSnapshot(
      request,
      input.applicationId,
      input.lockId,
      transaction
    );

    requireUnchangedSnapshot(before, current);

    const now = Date.now();

    if (current.records.some((record) =>
      !isRetrievableDocumentVersion(record, now)
    )) {
      return unavailable();
    }

    const result = completeReview(
      current.application,
      current.state,
      current.actor.grant,
      current.actor.uid,
      input.lockId,
      input.outcome,
      now
    );

    writeTransition(
      transaction,
      current.state,
      result
    );

    return result;
  });
};

export const toPublicReview = (
  state: ReviewState
) => Object.freeze({
  schemaVersion: state.schemaVersion,
  applicationId: state.applicationId,
  status: state.status,
  lockId: state.reviewLockId,
  lockExpiresAtMs: state.reviewLockExpiresAtMs,
  revision: state.revision,
  updatedAtMs: state.updatedAtMs,
  prototype: true as const,
  manualVerificationRequired: true as const,
  disclaimer:
    "Internal prototype review only. Not government approval.",
});
