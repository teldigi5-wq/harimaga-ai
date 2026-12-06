import {getApp} from "firebase-admin/app";
import type {App} from "firebase-admin/app";
import {getAuth} from "firebase-admin/auth";
import {getFirestore} from "firebase-admin/firestore";
import type {Transaction} from "firebase-admin/firestore";
import {HttpsError} from "firebase-functions/v2/https";
import type {CallableRequest} from "firebase-functions/v2/https";
import {parseClaimedRole} from "./authorizationRoles";
import {verifyCurrentIdentity} from "./identityVerification";
import type {
  TokenVerifier,
  VerifiedIdentity,
} from "./identityVerification";
import {
  assertCompetitionAccount,
  assertHostedAdminProject,
  assertHostedOrigin,
  COMPETITION_ACCOUNTS,
  resolveHostedConfiguration,
} from "./hostedCompetition";

export interface HostedIdentityInput {
  readonly authenticatedUid: unknown;
  readonly authorizationHeader: unknown;
  readonly origin: unknown;
}

export interface HostedIdentityDependencies {
  readonly projectId: unknown;
  readonly verifyToken: TokenVerifier;
  readonly readAccount: (uid: string) => Promise<unknown>;
  readonly clock?: () => number;
}

const denied = (): never => {
  throw new HttpsError(
    "permission-denied", "Competition access denied."
  );
};

// The UID must originate from a trusted callable authentication context.
// Never construct this context from a client-supplied body or UID header.
export const verifyHostedIdentity = async (
  input: HostedIdentityInput,
  env: Readonly<NodeJS.ProcessEnv>,
  dependencies: HostedIdentityDependencies
): Promise<VerifiedIdentity> => {
  const clock = dependencies.clock ?? Date.now;
  const config = resolveHostedConfiguration(env, clock());
  assertHostedOrigin(input.origin, config);
  assertHostedAdminProject(dependencies.projectId);

  if (typeof input.authenticatedUid !== "string" ||
    input.authenticatedUid.length === 0) {
    throw new HttpsError("unauthenticated", "Please sign in.");
  }
  if (!/^competition-[a-z0-9-]{1,80}$/.test(
    input.authenticatedUid
  )) {
    return denied();
  }

  const identity = await verifyCurrentIdentity(
    input.authenticatedUid,
    input.authorizationHeader,
    dependencies.verifyToken
  );
  const role = parseClaimedRole(identity.claimedRole);
  if (role === "admin" ||
    (role === "citizen" && identity.claimedVersion !== undefined) ||
    (role === "officer" && (
      typeof identity.claimedVersion !== "number" ||
      !Number.isSafeInteger(identity.claimedVersion) ||
      identity.claimedVersion <= 0
    ))) {
    return denied();
  }

  if (clock() >= config.expiresAtMs) {
    return denied();
  }

  let account: unknown;
  try {
    account = await dependencies.readAccount(identity.uid);
  } catch {
    throw new HttpsError(
      "internal", "Unable to verify competition access."
    );
  }
  assertCompetitionAccount(
    identity.uid, role, account, config, clock()
  );
  return identity;
};

// No application initialization or cloud access at module import time.
// A hosted entry point must initialize an explicit Admin app first.
// Sensitive operations must pass their existing Firestore transaction.
// Callers must ALSO resolve the existing authoritative staff grant.
export const verifyHostedCallableIdentity = async (
  request: CallableRequest,
  transaction?: Transaction
): Promise<VerifiedIdentity> => {
  const config = resolveHostedConfiguration(process.env);
  assertHostedOrigin(request.rawRequest.headers.origin, config);

  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Please sign in.");
  }

  let app: App;
  try {
    app = getApp();
  } catch {
    throw new HttpsError(
      "failed-precondition", "Hosted demonstration unavailable."
    );
  }
  assertHostedAdminProject(app.options.projectId);

  return verifyHostedIdentity({
    authenticatedUid: request.auth.uid,
    authorizationHeader: request.rawRequest.headers.authorization,
    origin: request.rawRequest.headers.origin,
  }, process.env, {
    projectId: app.options.projectId,
    verifyToken: (token, checkRevoked) =>
      getAuth(app).verifyIdToken(token, checkRevoked),
    readAccount: async (uid) => {
      const ref = getFirestore(app).collection(COMPETITION_ACCOUNTS)
        .doc(uid);
      const snapshot = transaction ?
        await transaction.get(ref) : await ref.get();
      return snapshot.exists ? snapshot.data() : null;
    },
  });
};
