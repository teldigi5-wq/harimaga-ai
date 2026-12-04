import {HttpsError} from "firebase-functions/v2/https";
import type {CallableRequest} from "firebase-functions/v2/https";
import type {Transaction} from "firebase-admin/firestore";
import type {VerifiedIdentity} from "./identityVerification";
import type {AuthorizationGrant} from "./authorizationGuards";
import {requireHostedRuntime} from "./runtimeMode";
import {
  verifyScopedIdentity,
  readScopedGrant,
} from "../../hosted/hostedCallableScope.cjs";

// The opt-in is server configuration only. Unknown values fail closed.
export const publicCallableMode = (): boolean => {
  const mode = process.env.HARIMAGA_HOSTED_PUBLIC_ACCESS;
  if (mode === undefined || mode === "false") return false;
  if (mode === "true") return true;
  throw new HttpsError("failed-precondition", "Unknown public access mode.");
};

const deny = (error: unknown): never => {
  const code = (error as {code?: unknown} | null)?.code;
  switch (code) {
  case "permission-denied":
  case "unauthenticated":
  case "failed-precondition":
    throw new HttpsError(code, "Hosted authorization denied.");
  default:
    throw new HttpsError("internal", "Unable to verify hosted authorization.");
  }
};

export const verifyPublicCallableIdentity = async (
  request: CallableRequest
): Promise<VerifiedIdentity> => {
  const config = requireHostedRuntime();
  if (!publicCallableMode()) {
    throw new HttpsError("failed-precondition", "Public access disabled.");
  }
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Please sign in.");
  }
  try {
    return await verifyScopedIdentity(
      request.auth.uid,
      request.rawRequest.headers.authorization,
      request.rawRequest.headers.origin,
      config
    );
  } catch (error) {
    return deny(error);
  }
};

export const readPublicCallableGrant = async (
  uid: string,
  claimedRole: unknown,
  claimedVersion: unknown,
  transaction?: Transaction
): Promise<AuthorizationGrant> => {
  const config = requireHostedRuntime();
  if (!publicCallableMode()) {
    throw new HttpsError("failed-precondition", "Public access disabled.");
  }
  try {
    return await readScopedGrant(
      uid, claimedRole, claimedVersion, config, transaction
    );
  } catch (error) {
    return deny(error);
  }
};
