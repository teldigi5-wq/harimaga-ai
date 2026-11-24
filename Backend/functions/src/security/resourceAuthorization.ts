import {HttpsError} from "firebase-functions/v2/https";
import {
  AuthorizationGrant,
  requireAuthorizedRole,
  requireOfficerDepartment,
} from "./authorizationGuards";

export interface OfficerReviewFacts {
  departmentId: string;
  assignedOfficerUid: unknown;
  reviewLockOwnerUid: unknown;
  reviewLockExpiresAtMs: unknown;
}

/**
 * Validates an account identifier.
 * @param {unknown} value Identifier to validate.
 * @return {boolean} Whether the identifier is valid.
 */
function isValidUid(value: unknown): value is string {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 128 &&
    !value.includes("/");
}

/**
 * Requires a citizen to own the protected resource.
 * All identity and ownership data must come from trusted sources.
 *
 * @param {AuthorizationGrant} grant Current authorization grant.
 * @param {string} actorUid Verified caller UID.
 * @param {unknown} ownerUid Resource owner from trusted storage.
 */
export function requireCitizenOwnership(
  grant: AuthorizationGrant,
  actorUid: string,
  ownerUid: unknown
): void {
  requireAuthorizedRole(grant, "citizen");

  if (
    !isValidUid(actorUid) ||
    !isValidUid(ownerUid) ||
    actorUid !== ownerUid
  ) {
    throw new HttpsError(
      "permission-denied",
      "Resource authorization denied."
    );
  }
}

/**
 * Requires an assigned officer with a current review lock.
 *
 * Resource facts must be loaded by the backend.
 * The clock value must never come from client request data.
 *
 * @param {AuthorizationGrant} grant Current authorization grant.
 * @param {string} actorUid Verified officer UID.
 * @param {OfficerReviewFacts} resource Trusted resource facts.
 * @param {number} nowMs Trusted server time in milliseconds.
 */
export function requireAssignedOfficer(
  grant: AuthorizationGrant,
  actorUid: string,
  resource: OfficerReviewFacts,
  nowMs: number = Date.now()
): void {
  requireAuthorizedRole(grant, "officer");

  if (!resource || typeof resource.departmentId !== "string") {
    throw new HttpsError(
      "permission-denied",
      "Resource authorization denied."
    );
  }

  requireOfficerDepartment(grant, resource.departmentId);

  const expiresAt = resource.reviewLockExpiresAtMs;

  if (
    !isValidUid(actorUid) ||
    resource.assignedOfficerUid !== actorUid ||
    resource.reviewLockOwnerUid !== actorUid ||
    typeof expiresAt !== "number" ||
    !Number.isSafeInteger(expiresAt) ||
    !Number.isSafeInteger(nowMs) ||
    nowMs <= 0 ||
    expiresAt <= nowMs
  ) {
    throw new HttpsError(
      "permission-denied",
      "Resource authorization denied."
    );
  }
}
