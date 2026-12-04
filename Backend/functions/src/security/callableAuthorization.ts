import {
  CallableRequest,
  HttpsError,
} from "firebase-functions/v2/https";
import {
  VerifiedIdentity,
  verifyCurrentIdentity,
} from "./identityVerification";
import {
  publicCallableMode,
  verifyPublicCallableIdentity,
} from "./hostedCallableAccess";
import {verifyHostedCallableIdentity} from "./hostedIdentity";
import {resolveApplicationRuntimeMode} from "./runtimeMode";

/**
 * Verifies identity for a protected prototype callable.
 * @param {CallableRequest} request Firebase callable request.
 * @return {Promise<VerifiedIdentity>} Current verified identity.
 */
export async function verifyDemoCallableIdentity(
  request: CallableRequest
): Promise<VerifiedIdentity> {
  if (resolveApplicationRuntimeMode(process.env) === "hosted") {
    return publicCallableMode() ?
      verifyPublicCallableIdentity(request) :
      verifyHostedCallableIdentity(request);
  }
  if (!request.auth) {
    throw new HttpsError(
      "unauthenticated",
      "Please sign in to continue."
    );
  }

  if (
    process.env.FUNCTIONS_EMULATOR !== "true" ||
    process.env.GCLOUD_PROJECT !== "demo-harimaga-ai" ||
    !["127.0.0.1:9099", "localhost:9099"].includes(
      process.env.FIREBASE_AUTH_EMULATOR_HOST ?? ""
    ) ||
    !["127.0.0.1:8080", "localhost:8080"].includes(
      process.env.FIRESTORE_EMULATOR_HOST ?? ""
    )
  ) {
    throw new HttpsError(
      "failed-precondition",
      "This prototype is restricted to local testing."
    );
  }

  return verifyCurrentIdentity(
    request.auth.uid,
    request.rawRequest.headers.authorization
  );
}
