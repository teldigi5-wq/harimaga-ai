import {HttpsError} from "firebase-functions/v2/https";
import {readExactReviewRecord} from "../reviews/reviewValidation";
import {
  isLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";

export const LIFE_PATH_LIVE_LIMIT = 6;

const invalid = (): never => {
  throw new HttpsError("failed-precondition", "Live LifePath unavailable.");
};

export const resolveLifePathApiMode = (
  uid: string, env: Readonly<NodeJS.ProcessEnv>
): "simulated" | "live" => {
  const flag = env.HARIMAGA_LIFEPATH_API_LIVE;
  if (flag === undefined || flag === "" || flag === "false") {
    return "simulated";
  }
  const selected = env.HARIMAGA_LIFEPATH_API_UID;
  if (flag !== "true" || env.CI ||
    !isLocalDocumentStorageEnvironment(env) ||
    env.HARIMAGA_LIVE_LIFEPATH !== "true" ||
    env.HARIMAGA_LIFEPATH_API_CONSENT !== "six-synthetic-only" ||
    !selected || !/^lifepath-live-[a-z0-9-]{1,64}$/.test(selected) ||
    !env.GEMINI_API_KEY?.trim()) {
    return invalid();
  }
  return selected === uid ? "live" : "simulated";
};

// Caller must persist this reservation in a Firestore transaction
// BEFORE invoking Gemini. There are no refunds, resets or retries.
export const reserveLifePathLiveAttempt = (
  exists: boolean, value: unknown, uid: string
) => {
  let count = 0;
  if (exists) {
    const record = readExactReviewRecord(value, ["ownerUid", "count"]);
    if (!record || record.ownerUid !== uid ||
      typeof record.count !== "number" ||
      !Number.isSafeInteger(record.count) ||
      record.count < 1 || record.count > LIFE_PATH_LIVE_LIMIT) {
      throw new HttpsError("data-loss", "Live LifePath budget unavailable.");
    }
    count = record.count;
  }
  if (count >= LIFE_PATH_LIVE_LIMIT) {
    throw new HttpsError("resource-exhausted", "Live LifePath budget reached.");
  }
  return Object.freeze({ownerUid: uid, count: count + 1});
};

// Free-text live calls require a separate server-controlled opt-in.
// Both live callables share the existing emulator-lifetime budget.
export const requireNaturalLifePathLiveMode = (
  uid: string, env: Readonly<NodeJS.ProcessEnv>
): void => {
  const selected = env.HARIMAGA_LIFEPATH_API_UID;
  const fixtureFlag = env.HARIMAGA_LIFEPATH_API_LIVE;
  const rehearsalFlag = env.HARIMAGA_NATURAL_REHEARSAL;
  const selectedIsAllowed = typeof selected === "string" &&
    (rehearsalFlag === "true" ?
      /^competition-rehearsal-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
        .test(selected) :
      (rehearsalFlag === undefined || rehearsalFlag === "") &&
      /^lifepath-live-[a-z0-9-]{1,64}$/.test(selected));
  if (env.HARIMAGA_NATURAL_LIFEPATH_LIVE !== "true" || env.CI ||
    env.GITHUB_ACTIONS || env.HARIMAGA_RUNTIME_MODE ||
    !isLocalDocumentStorageEnvironment(env) ||
    env.HARIMAGA_LIVE_LIFEPATH !== "true" ||
    env.HARIMAGA_NATURAL_LIFEPATH_CONSENT !== "fictional-text-only" ||
    (fixtureFlag !== undefined && fixtureFlag !== "" &&
      fixtureFlag !== "false") ||
    !selectedIsAllowed || !env.GEMINI_API_KEY?.trim()) {
    return invalid();
  }
  if (uid !== selected) {
    throw new HttpsError("permission-denied", "LifePath access denied.");
  }
};
