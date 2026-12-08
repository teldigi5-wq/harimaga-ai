import {HttpsError, onCall} from "firebase-functions/v2/https";
import {db} from "../config/firebase";
import {verifyDemoCallableIdentity} from "../security/callableAuthorization";
import {readAuthorizationGrant} from "../security/authorizationRepository";
import {requireCitizenOwnership} from "../security/resourceAuthorization";
import {assertLocalDocumentStorageEnvironment} from
  "../storage/storageEnvironment";
import {
  parseVoiceConsent, requireVoiceMode, nextVoiceBudget,
  voiceTokenRequest, VOICE_DURATION_MS, VOICE_MODEL, VOICE_LIMIT,
} from "./voiceModel";

export const startDemoVoice = onCall({
  region: "asia-south1",
  memory: "256MiB",
  concurrency: 1,
  maxInstances: 1,
  timeoutSeconds: 30,
}, async (request) => {
  request.rawRequest.res?.setHeader("Cache-Control", "no-store");
  assertLocalDocumentStorageEnvironment();
  const identity = await verifyDemoCallableIdentity(request);
  requireVoiceMode(identity.uid, process.env);
  const language = parseVoiceConsent(request.data);
  const remaining = await db.runTransaction(async (tx) => {
    const grant = await readAuthorizationGrant(identity.uid,
      identity.claimedRole, identity.claimedVersion, tx);
    requireCitizenOwnership(grant, identity.uid, identity.uid);
    const ref = db.collection("voiceDemoBudget").doc("demo");
    const snapshot = await tx.get(ref);
    const next = nextVoiceBudget(
      snapshot.exists ? snapshot.data() : null, identity.uid
    );
    tx.set(ref, next);
    return VOICE_LIMIT - next.count;
  });
  const apiKey = process.env.HARIMAGA_VOICE_API_KEY?.trim();
  if (!apiKey) throw new HttpsError("unavailable", "Voice unavailable.");
  const now = Date.now();
  const body = voiceTokenRequest(language, now);
  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!response.ok) throw Error();
    const token = await response.json() as {name?: unknown};
    if (typeof token.name !== "string" || token.name.length > 4096 ||
        !/^auth_tokens\/[A-Za-z0-9_./=+-]+$/.test(token.name)) throw Error();
    const grant = await readAuthorizationGrant(identity.uid,
      identity.claimedRole, identity.claimedVersion);
    requireCitizenOwnership(grant, identity.uid, identity.uid);
    requireVoiceMode(identity.uid, process.env);
    return {prototype: true, token: token.name, model: VOICE_MODEL,
      remaining, expiresAtMs: now + VOICE_DURATION_MS,
      setup: body.bidiGenerateContentSetup};
  } catch {
    throw new HttpsError("unavailable", "Voice session unavailable.");
  }
});
