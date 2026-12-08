import {HttpsError, onCall} from "firebase-functions/v2/https";
import type {CallableRequest} from "firebase-functions/v2/https";
import type {Transaction} from "firebase-admin/firestore";
import {db} from "../config/firebase";
import {verifyDemoCallableIdentity} from "../security/callableAuthorization";
import {readAuthorizationGrant} from "../security/authorizationRepository";
import {requireCitizenOwnership} from "../security/resourceAuthorization";
import {isDocumentOwnerUid} from "../storage/documentStorageValidation";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {readExactReviewRecord} from "../reviews/reviewValidation";
import {
  createLiveSyntheticLifePathClassifier,
  createSyntheticNaturalLanguageLifePathClassifier,
  parseLifePathFixtureRequest,
  requireApprovedLiveFixture,
} from "./lifePathClassifier";
import {
  reserveLifePathLiveAttempt,
  requireNaturalLifePathLiveMode,
  resolveLifePathApiMode,
} from "./lifePathApiMode";
import {buildLifePath} from "./lifePathEngine";
import {parseNaturalLifePathRequest} from "./lifePathNaturalRequest";
import {
  DefaultGeminiSdkTransport,
} from "../documents/geminiExtractionProvider";
import type {LifePathJourneyId} from "./lifePathEngine";

const WINDOW_MS = 60000;
const LIMIT = 12;

// Default simulation; live mode requires a separate server-only opt-in.
const simulatedIntents = Object.freeze({
  en_both_records_missing: "passport_after_both_records_missing",
  en_small_business: "small_business_preparation",
  en_education_assistance: "education_assistance_preparation",
  en_nic_loss: "passport_after_nic_loss",
  en_birth_missing: "passport_after_birth_record_missing",
  en_ambiguous: "unknown",
  si_nic_loss: "passport_after_nic_loss",
  ta_passport_renew: "passport_renew",
  en_injection: "unknown",
} satisfies Record<
  ReturnType<typeof parseLifePathFixtureRequest>["fixtureId"],
  LifePathJourneyId
>);

const authorize = async (
  request: CallableRequest,
  transaction: Transaction
): Promise<string> => {
  assertLocalDocumentStorageEnvironment();
  const identity = await verifyDemoCallableIdentity(request);
  if (!isDocumentOwnerUid(identity.uid)) {
    throw new HttpsError("permission-denied", "LifePath access denied.");
  }
  const grant = await readAuthorizationGrant(
    identity.uid, identity.claimedRole, identity.claimedVersion, transaction
  );
  requireCitizenOwnership(grant, identity.uid, identity.uid);
  return identity.uid;
};

const reserveQuota = (request: CallableRequest): Promise<string> =>
  db.runTransaction(async (transaction) => {
    const uid = await authorize(request, transaction);
    const ref = db.collection("lifePathApiRateLimits").doc(uid);
    const snapshot = await transaction.get(ref);
    const windowStartMs = Math.floor(Date.now() / WINDOW_MS) * WINDOW_MS;
    let count = 0;
    if (snapshot.exists) {
      const record = readExactReviewRecord(snapshot.data(), [
        "windowStartMs", "count",
      ]);
      if (!record || typeof record.windowStartMs !== "number" ||
        !Number.isSafeInteger(record.windowStartMs) ||
        record.windowStartMs <= 0 ||
        record.windowStartMs % WINDOW_MS !== 0 ||
        record.windowStartMs > windowStartMs ||
        typeof record.count !== "number" ||
        !Number.isSafeInteger(record.count) ||
        record.count < 0 || record.count > LIMIT) {
        throw new HttpsError("data-loss", "LifePath quota unavailable.");
      }
      if (record.windowStartMs === windowStartMs) {
        count = record.count;
      }
    }
    if (count >= LIMIT) {
      throw new HttpsError("resource-exhausted", "LifePath limit reached.");
    }
    transaction.set(ref, {windowStartMs, count: count + 1});
    return uid;
  });

export const planLifePath = onCall({
  region: "asia-south1",
  memory: "256MiB",
  concurrency: 1,
  maxInstances: 1,
  timeoutSeconds: 60,
}, async (request) => {
  request.rawRequest.res?.setHeader("Cache-Control", "no-store");
  // Charge invalid authenticated attempts as well; never store their input.
  const uid = await reserveQuota(request);
  const {fixtureId} = parseLifePathFixtureRequest(request.data);
  const classificationMode = resolveLifePathApiMode(uid, process.env);
  if (classificationMode === "live") {
    requireApprovedLiveFixture({fixtureId});
    await db.runTransaction(async (transaction) => {
      if (await authorize(request, transaction) !== uid ||
        resolveLifePathApiMode(uid, process.env) !== "live") {
        throw new HttpsError("permission-denied", "LifePath access denied.");
      }
      const ref = db.collection("lifePathLiveBudget").doc("demo");
      const snapshot = await transaction.get(ref);
      transaction.set(ref, reserveLifePathLiveAttempt(
        snapshot.exists, snapshot.data(), uid
      ));
    });
  }
  const result = classificationMode === "live" ?
    await createLiveSyntheticLifePathClassifier()({fixtureId}) :
    {
      classificationStatus: "classified" as const,
      plan: buildLifePath({journeyId: simulatedIntents[fixtureId]}),
    };
  await db.runTransaction(async (transaction) => {
    if (await authorize(request, transaction) !== uid ||
      resolveLifePathApiMode(uid, process.env) !== classificationMode) {
      throw new HttpsError("permission-denied", "LifePath access denied.");
    }
  });
  return {
    schemaVersion: 1,
    classificationMode,
    classificationStatus: result.classificationStatus,
    fixtureId,
    plan: result.plan,
  };
});

// Separate callable; never falls back to simulated classification.
export const planNaturalLifePath = onCall({
  region: "asia-south1",
  memory: "256MiB",
  concurrency: 1,
  maxInstances: 1,
  timeoutSeconds: 60,
}, async (request) => {
  request.rawRequest.res?.setHeader("Cache-Control", "no-store");
  // Same citizen authorization and quota as the fixture endpoint.
  const uid = await reserveQuota(request);
  const input = parseNaturalLifePathRequest(request.data);
  requireNaturalLifePathLiveMode(uid, process.env);

  // Never store request text. Reserve before any outbound model request.
  await db.runTransaction(async (transaction) => {
    if (await authorize(request, transaction) !== uid) {
      throw new HttpsError("permission-denied", "LifePath access denied.");
    }
    requireNaturalLifePathLiveMode(uid, process.env);
    const ref = db.collection("lifePathLiveBudget").doc("demo");
    const snapshot = await transaction.get(ref);
    transaction.set(ref, reserveLifePathLiveAttempt(
      snapshot.exists, snapshot.data(), uid
    ));
  });

  requireNaturalLifePathLiveMode(uid, process.env);
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new HttpsError("failed-precondition", "Classifier unavailable.");
  }
  const result = await (async () => {
    try {
      const classify = createSyntheticNaturalLanguageLifePathClassifier(
        new DefaultGeminiSdkTransport(key, 15000)
      );
      return await classify(input);
    } catch {
      return {
        classificationStatus: "unavailable" as const,
        plan: buildLifePath({journeyId: "unknown"}),
      };
    }
  })();

  await db.runTransaction(async (transaction) => {
    if (await authorize(request, transaction) !== uid) {
      throw new HttpsError("permission-denied", "LifePath access denied.");
    }
    requireNaturalLifePathLiveMode(uid, process.env);
  });
  return {
    schemaVersion: 1,
    classificationMode: "live" as const,
    classificationStatus: result.classificationStatus,
    language: input.language,
    plan: result.plan,
  };
});
