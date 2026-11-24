import {getAuth} from "firebase-admin/auth";
import {HttpsError} from "firebase-functions/v2/https";

export interface VerifiedIdentity {
  uid: string;
  claimedRole: unknown;
  claimedVersion: unknown;
}

export interface VerifiedToken {
  uid: string;
  role?: unknown;
  authorizationVersion?: unknown;
}

export type TokenVerifier = (
  token: string,
  checkRevoked: boolean
) => Promise<VerifiedToken>;

const authenticationErrors = new Set([
  "auth/id-token-revoked",
  "auth/id-token-expired",
  "auth/user-disabled",
  "auth/user-not-found",
  "auth/invalid-id-token",
  "auth/argument-error",
  "auth/invalid-argument",
]);

/**
 * Revalidates an authenticated identity against Firebase Authentication.
 * The default verifier requires an initialized Firebase Admin app.
 *
 * @param {unknown} authenticatedUid UID from verified callable auth.
 * @param {unknown} authorizationHeader HTTP Authorization header.
 * @param {TokenVerifier} verifyToken Injectable Firebase token verifier.
 * @return {Promise<VerifiedIdentity>} Revalidated identity and claims.
 */
export async function verifyCurrentIdentity(
  authenticatedUid: unknown,
  authorizationHeader: unknown,
  verifyToken: TokenVerifier = (token, checkRevoked) =>
    getAuth().verifyIdToken(token, checkRevoked)
): Promise<VerifiedIdentity> {
  if (
    typeof authenticatedUid !== "string" ||
    authenticatedUid.trim().length === 0 ||
    typeof authorizationHeader !== "string" ||
    authorizationHeader.length > 16384
  ) {
    throw new HttpsError(
      "unauthenticated",
      "Please sign in again."
    );
  }

  const match = /^Bearer ([A-Za-z0-9._-]+)$/i.exec(
    authorizationHeader
  );

  if (!match || match[0] !== authorizationHeader) {
    throw new HttpsError(
      "unauthenticated",
      "Please sign in again."
    );
  }

  let decoded: VerifiedToken;

  try {
    decoded = await verifyToken(match[1], true);
  } catch (error) {
    const code = typeof error === "object" &&
      error !== null &&
      "code" in error ? error.code : undefined;

    if (
      typeof code === "string" &&
      authenticationErrors.has(code)
    ) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in again."
      );
    }

    throw new HttpsError(
      "internal",
      "Unable to verify account identity."
    );
  }

  if (!decoded || decoded.uid !== authenticatedUid) {
    throw new HttpsError(
      "unauthenticated",
      "Please sign in again."
    );
  }

  return {
    uid: decoded.uid,
    claimedRole: decoded.role,
    claimedVersion: decoded.authorizationVersion,
  };
}
