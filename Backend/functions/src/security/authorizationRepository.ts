import {HttpsError} from "firebase-functions/v2/https";
import {Transaction} from "firebase-admin/firestore";
import {db} from "../config/firebase";
import {parseClaimedRole} from "./authorizationRoles";
import {
  AuthorizationGrant,
  resolveAuthorizationGrant,
} from "./authorizationGuards";
import {
  assertCompetitionAccount,
  COMPETITION_ACCOUNTS,
} from "./hostedCompetition";
import {
  isCompetitionUid,
  requireHostedRuntime,
  resolveApplicationRuntimeMode,
} from "./runtimeMode";

import {
  publicCallableMode,
  readPublicCallableGrant,
} from "./hostedCallableAccess";

export const OFFICER_COLLECTION = "officers";
export const ADMIN_COLLECTION = "administrators";

const supportedDepartments = new Set([
  "department_immigration_emigration",
  "department_registrar_general",
  "department_motor_traffic",
]);

/**
 * Resolves authorization from trusted staff documents.
 * @param {unknown} claimedRole Verified token role.
 * @param {unknown} claimedVersion Verified token version.
 * @param {unknown} officerRecord Officer record or null.
 * @param {unknown} adminRecord Administrator record or null.
 * @return {AuthorizationGrant} Validated authorization grant.
 */
export function resolveStoredAuthorizationGrant(
  claimedRole: unknown,
  claimedVersion: unknown,
  officerRecord: unknown,
  adminRecord: unknown,
  localRemoteDepartments = false
): AuthorizationGrant {
  const role = parseClaimedRole(claimedRole);

  if (
    (officerRecord !== null && adminRecord !== null) ||
    (officerRecord !== null && role !== "officer") ||
    (adminRecord !== null && role !== "admin")
  ) {
    throw new HttpsError(
      "permission-denied",
      "Account authorization denied."
    );
  }

  const record = officerRecord !== null ?
    officerRecord : adminRecord;

  const grant = resolveAuthorizationGrant(
    claimedRole,
    claimedVersion,
    record
  );

  if (
    grant.role === "officer" &&
    !supportedDepartments.has(grant.departmentId) &&
    !(localRemoteDepartments && [
      "department_police", "department_inland_revenue",
      "department_provincial_revenue", "department_divisional_secretariat",
      "department_local_government", "department_registration_persons",
      "department_justice", "department_health",
    ].includes(grant.departmentId))
  ) {
    throw new HttpsError(
      "permission-denied",
      "Account authorization denied."
    );
  }

  return grant;
}

/**
 * Reads current staff records before resolving authorization.
 *
 * Sensitive mutations must provide their existing transaction.
 * All authorization reads must precede transaction writes.
 *
 * @param {string} uid Verified Firebase user ID.
 * @param {unknown} claimedRole Verified token role.
 * @param {unknown} claimedVersion Verified token version.
 * @param {Transaction} [transaction] Existing transaction.
 * @return {Promise<AuthorizationGrant>} Current authorization grant.
 */
export async function readAuthorizationGrant(
  uid: string,
  claimedRole: unknown,
  claimedVersion: unknown,
  transaction?: Transaction
): Promise<AuthorizationGrant> {
  if (
    typeof uid !== "string" ||
    uid.trim().length === 0 ||
    uid.length > 128 ||
    uid.includes("/") ||
    uid === "." ||
    uid === ".." ||
    /^__.*__$/.test(uid)
  ) {
    throw new HttpsError(
      "permission-denied",
      "Account authorization denied."
    );
  }

  const hosted = resolveApplicationRuntimeMode(process.env) === "hosted";
  if (hosted) {
    requireHostedRuntime();
    if (publicCallableMode()) {
      return readPublicCallableGrant(
        uid, claimedRole, claimedVersion, transaction
      );
    }
    if (!isCompetitionUid(uid) || parseClaimedRole(claimedRole) === "admin") {
      throw new HttpsError("permission-denied", "Competition access denied.");
    }
  }

  let officerRecord: unknown;
  let adminRecord: unknown;
  let competitionRecord: unknown = null;

  try {
    const officerRef = db.collection(OFFICER_COLLECTION).doc(uid);
    const adminRef = db.collection(ADMIN_COLLECTION).doc(uid);

    const references = [officerRef, adminRef];
    if (hosted) {
      references.push(db.collection(COMPETITION_ACCOUNTS).doc(uid));
    }
    const snapshots = transaction ?
      await transaction.getAll(...references) :
      await db.getAll(...references);

    const [officerSnapshot, adminSnapshot, accountSnapshot] = snapshots;
    if (hosted) {
      competitionRecord = accountSnapshot.exists ?
        accountSnapshot.data() : null;
    }

    officerRecord = officerSnapshot.exists ?
      officerSnapshot.data() : null;

    adminRecord = adminSnapshot.exists ?
      adminSnapshot.data() : null;
  } catch {
    throw new HttpsError(
      "internal",
      "Unable to verify account authorization."
    );
  }

  const grant = resolveStoredAuthorizationGrant(
    claimedRole,
    claimedVersion,
    officerRecord,
    adminRecord,
    !hosted && process.env.FUNCTIONS_EMULATOR === "true" &&
      process.env.GCLOUD_PROJECT === "demo-harimaga-ai"
  );
  if (hosted) {
    assertCompetitionAccount(
      uid, grant.role, competitionRecord, requireHostedRuntime()
    );
  }
  return grant;
}
