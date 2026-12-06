import {HttpsError, onCall} from "firebase-functions/v2/https";
import {db} from "../config/firebase";
import {verifyDemoCallableIdentity} from "../security/callableAuthorization";
import {readAuthorizationGrant} from "../security/authorizationRepository";
import {requireAuthorizedRole} from "../security/authorizationGuards";
import {resolveApplicationRuntimeMode} from "../security/runtimeMode";
import {
  advanceRemoteRequest, parseRemoteInput, validateRemoteRecord,
} from "./remoteRequestModel";

export const manageRemoteDemoRequest = onCall({
  region: "asia-south1",
  maxInstances: 1,
  timeoutSeconds: 30,
}, async (request) => {
  // Never operate in a real government or hosted production environment.
  if (resolveApplicationRuntimeMode(process.env) !== "local" ||
      process.env.FUNCTIONS_EMULATOR !== "true" ||
      process.env.GCLOUD_PROJECT !== "demo-harimaga-ai" ||
      !["127.0.0.1:8080", "localhost:8080"].includes(
        process.env.FIRESTORE_EMULATOR_HOST ?? ""
      )) {
    throw new HttpsError("failed-precondition", "Local demonstration only.");
  }
  const identity = await verifyDemoCallableIdentity(request);
  const input = parseRemoteInput(request.data);
  const record = await db.runTransaction(async (transaction) => {
    const grant = await readAuthorizationGrant(
      identity.uid, identity.claimedRole, identity.claimedVersion, transaction
    );
    requireAuthorizedRole(grant, "citizen");
    const ref = db.collection("remoteDemoRequests").doc(identity.uid)
      .collection("services").doc(input.service);
    const snapshot = await transaction.get(ref);
    const previous = snapshot.exists ?
      validateRemoteRecord(snapshot.data(), input.service) : null;
    const next = advanceRemoteRequest(input, previous);
    if (next && next !== previous) transaction.set(ref, next);
    return next;
  });
  request.rawRequest.res?.setHeader("Cache-Control", "no-store");
  return {prototype: true, record};
});
