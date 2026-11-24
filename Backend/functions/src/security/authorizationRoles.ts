import {HttpsError} from "firebase-functions/v2/https";

export type ApplicationRole =
  "citizen" |
  "officer" |
  "admin";

/**
 * Parses a role from a verified Firebase authentication token.
 * Missing role claims represent ordinary citizen accounts.
 *
 * This function does not authorize privileged operations.
 * @param {unknown} role Server-issued role claim.
 * @return {ApplicationRole} Validated claimed role.
 */
export function parseClaimedRole(role: unknown): ApplicationRole {
  if (role === undefined || role === "citizen") {
    return "citizen";
  }

  if (role === "officer" || role === "admin") {
    return role;
  }

  throw new HttpsError(
    "permission-denied",
    "Invalid account authorization."
  );
}
