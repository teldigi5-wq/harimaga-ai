import {HttpsError} from "firebase-functions/v2/https";
import {
  ApplicationRole,
  parseClaimedRole,
} from "./authorizationRoles";

export type AuthorizationGrant =
  | {
      role: "citizen";
      departmentId: null;
      authorizationVersion: null;
    }
  | {
      role: "officer";
      departmentId: string;
      authorizationVersion: number;
    }
  | {
      role: "admin";
      departmentId: null;
      authorizationVersion: number;
    };

/**
 * Rejects invalid authorization without exposing internal details.
 * @throws {HttpsError} Always denies authorization.
 */
function deny(): never {
  throw new HttpsError(
    "permission-denied",
    "Account authorization denied."
  );
}

/**
 * Validates an authorization version.
 * @param {unknown} value Version to validate.
 * @return {boolean} Whether the version is valid.
 */
function isValidVersion(value: unknown): value is number {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0;
}

/**
 * Resolves a grant from verified claims and a trusted staff record.
 * Account status and token revocation checks are separate.
 *
 * @param {unknown} claimedRole Verified token role claim.
 * @param {unknown} claimedVersion Verified token version claim.
 * @param {unknown} staffRecord Trusted staff record or null if absent.
 * @return {AuthorizationGrant} Validated authorization grant.
 */
export function resolveAuthorizationGrant(
  claimedRole: unknown,
  claimedVersion: unknown,
  staffRecord: unknown
): AuthorizationGrant {
  const role = parseClaimedRole(claimedRole);

  if (role === "citizen") {
    if (claimedVersion !== undefined || staffRecord !== null) {
      return deny();
    }

    return {
      role: "citizen",
      departmentId: null,
      authorizationVersion: null,
    };
  }

  if (
    typeof staffRecord !== "object" ||
    staffRecord === null ||
    Array.isArray(staffRecord)
  ) {
    return deny();
  }

  const prototype = Object.getPrototypeOf(staffRecord);

  if (prototype !== Object.prototype && prototype !== null) {
    return deny();
  }

  const record = staffRecord as Record<string, unknown>;

  const requiredFields = [
    "role",
    "active",
    "departmentId",
    "authorizationVersion",
  ];

  if (!requiredFields.every((key) =>
    Object.prototype.hasOwnProperty.call(record, key)
  )) {
    return deny();
  }

  if (
    record.active !== true ||
    record.role !== role ||
    !isValidVersion(claimedVersion) ||
    !isValidVersion(record.authorizationVersion) ||
    claimedVersion !== record.authorizationVersion
  ) {
    return deny();
  }

  if (role === "officer") {
    if (
      typeof record.departmentId !== "string" ||
      !/^[a-z][a-z0-9_-]{0,63}$/.test(record.departmentId)
    ) {
      return deny();
    }

    return {
      role: "officer",
      departmentId: record.departmentId,
      authorizationVersion: claimedVersion,
    };
  }

  if (record.departmentId !== null) {
    return deny();
  }

  return {
    role: "admin",
    departmentId: null,
    authorizationVersion: claimedVersion,
  };
}

/**
 * Requires an exact role from a trusted authorization grant.
 * @param {AuthorizationGrant} grant Resolved server-side grant.
 * @param {ApplicationRole} expectedRole Required role.
 */
export function requireAuthorizedRole(
  grant: AuthorizationGrant,
  expectedRole: ApplicationRole
): void {
  if (grant.role !== expectedRole) {
    deny();
  }
}

/**
 * Requires an officer to belong to the resource department.
 * Resource department must come from trusted backend data.
 *
 * @param {AuthorizationGrant} grant Resolved server-side grant.
 * @param {string} departmentId Resource department.
 */
export function requireOfficerDepartment(
  grant: AuthorizationGrant,
  departmentId: string
): void {
  if (
    grant.role !== "officer" ||
    grant.departmentId !== departmentId
  ) {
    deny();
  }
}
