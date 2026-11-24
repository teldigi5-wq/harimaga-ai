import {getApp} from "firebase-admin/app";
import {getAuth} from "firebase-admin/auth";
import {HttpsError} from "firebase-functions/v2/https";
import {db} from "../config/firebase";
import {
  ADMIN_COLLECTION,
  OFFICER_COLLECTION,
  resolveStoredAuthorizationGrant,
} from "./authorizationRepository";

export interface DemoStaffInput {
  email: string;
  password: string;
  role: "officer" | "admin";
  departmentId: string | null;
}

export interface ProvisionedStaff {
  uid: string;
  role: "officer" | "admin";
  departmentId: string | null;
  authorizationVersion: number;
}

/**
 * Restricts provisioning to the designated local demo environment.
 */
function requireDemoEnvironment(): void {
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;

  if (
    getApp().options.projectId !== "demo-harimaga-ai" ||
    process.env.HARIMAGA_TEST_PROJECT !== "demo-harimaga-ai" ||
    !["127.0.0.1:9099", "localhost:9099"].includes(authHost ?? "") ||
    !["127.0.0.1:8080", "localhost:8080"].includes(firestoreHost ?? "")
  ) {
    throw new HttpsError(
      "failed-precondition",
      "Staff provisioning requires the local demo environment."
    );
  }
}

/**
 * Creates a new synthetic staff account through trusted backend code.
 * This function must never be exported as a public callable.
 *
 * @param {DemoStaffInput} input Trusted operator provisioning input.
 * @return {Promise<ProvisionedStaff>} Provisioned staff metadata.
 */
export async function provisionDemoStaff(
  input: DemoStaffInput
): Promise<ProvisionedStaff> {
  requireDemoEnvironment();

  if (
    !input ||
    typeof input.email !== "string" ||
    input.email.length > 254 ||
    !/^[a-zA-Z0-9._+-]+@example\.com$/.test(input.email) ||
    typeof input.password !== "string" ||
    input.password.length < 12 ||
    input.password.length > 128 ||
    (input.role !== "officer" && input.role !== "admin")
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Invalid synthetic staff account details."
    );
  }

  const record = {
    role: input.role,
    active: true,
    departmentId: input.departmentId,
    authorizationVersion: 1,
  };

  // Validate the grant before creating an account.
  resolveStoredAuthorizationGrant(
    input.role,
    1,
    input.role === "officer" ? record : null,
    input.role === "admin" ? record : null
  );

  const auth = getAuth();

  try {
    const user = await auth.createUser({
      email: input.email,
      password: input.password,
      disabled: true,
      emailVerified: true,
    });

    const uid = user.uid;

    await auth.setCustomUserClaims(uid, {
      role: input.role,
      authorizationVersion: 1,
    });

    const officerRef = db.collection(OFFICER_COLLECTION).doc(uid);
    const adminRef = db.collection(ADMIN_COLLECTION).doc(uid);

    await db.runTransaction(async (transaction) => {
      const [officer, admin] = await transaction.getAll(
        officerRef,
        adminRef
      );

      if (officer.exists || admin.exists) {
        throw new HttpsError(
          "already-exists",
          "Staff authorization record already exists."
        );
      }

      const target = input.role === "officer" ?
        officerRef : adminRef;

      transaction.create(target, record);
    });

    // Enable only after claims and staff records are configured.
    await auth.updateUser(uid, {disabled: false});

    return {
      uid,
      role: input.role,
      departmentId: input.departmentId,
      authorizationVersion: 1,
    };
  } catch {
    throw new HttpsError(
      "internal",
      "Staff provisioning failed. Operator reconciliation required."
    );
  }
}

/**
 * Permanently deactivates a synthetic staff authorization.
 * This function must never be exported as a public callable.
 *
 * @param {string} uid Trusted operator-selected staff UID.
 */
export async function revokeDemoStaff(uid: string): Promise<void> {
  requireDemoEnvironment();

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
      "invalid-argument",
      "Invalid staff identifier."
    );
  }

  const officerRef = db.collection(OFFICER_COLLECTION).doc(uid);
  const adminRef = db.collection(ADMIN_COLLECTION).doc(uid);

  try {
    await db.runTransaction(async (transaction) => {
      const [officer, admin] = await transaction.getAll(
        officerRef,
        adminRef
      );

      if (officer.exists === admin.exists) {
        throw new HttpsError(
          "permission-denied",
          "Staff authorization cannot be resolved."
        );
      }

      const role = officer.exists ? "officer" : "admin";
      const snapshot = officer.exists ? officer : admin;
      const record = snapshot.data();

      if (!record || typeof record.active !== "boolean") {
        throw new HttpsError(
          "permission-denied",
          "Invalid staff authorization."
        );
      }

      const candidate = {...record, active: true};

      const grant = resolveStoredAuthorizationGrant(
        role,
        record.authorizationVersion,
        role === "officer" ? candidate : null,
        role === "admin" ? candidate : null
      );

      if (grant.role === "citizen") {
        throw new HttpsError(
          "permission-denied",
          "Staff authorization cannot be resolved."
        );
      }

      if (record.active) {
        const nextVersion = Math.min(
          grant.authorizationVersion + 1,
          Number.MAX_SAFE_INTEGER
        );

        transaction.update(snapshot.ref, {
          active: false,
          authorizationVersion: nextVersion,
        });
      }
    });
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }

    throw new HttpsError(
      "internal",
      "Unable to deactivate staff authorization."
    );
  }

  // Authorization is already inactive before Auth operations.
  const auth = getAuth();

  try {
    await auth.updateUser(uid, {disabled: true});
    await auth.revokeRefreshTokens(uid);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "auth/user-not-found"
    ) {
      return;
    }

    throw new HttpsError(
      "internal",
      "Staff grant is inactive. Authentication reconciliation required."
    );
  }
}
