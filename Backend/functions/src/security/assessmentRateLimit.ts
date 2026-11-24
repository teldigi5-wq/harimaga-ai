
import {HttpsError} from "firebase-functions/v2/https";
import {FieldValue} from "firebase-admin/firestore";
import {db} from "../config/firebase";
import {VerifiedIdentity} from "./identityVerification";
import {readAuthorizationGrant} from "./authorizationRepository";
import {requireAuthorizedRole} from "./authorizationGuards";
import {
  AssessmentRequest,
  AssessmentResult,
} from "../assessments/assessmentTypes";

export const ASSESSMENT_RATE_LIMIT = 10;
export const ASSESSMENT_WINDOW_MS = 60_000;

export const saveRateLimitedAssessment = async (
  identity: VerifiedIdentity,
  input: AssessmentRequest,
  result: Omit<AssessmentResult, "assessmentId">
): Promise<string> => {
  const uid = identity.uid;

  const limitRef = db
    .collection("assessmentRateLimits")
    .doc(uid);

  const assessmentRef = db
    .collection("users")
    .doc(uid)
    .collection("assessments")
    .doc();

  await db.runTransaction(async (transaction) => {
    const grant = await readAuthorizationGrant(
      uid,
      identity.claimedRole,
      identity.claimedVersion,
      transaction
    );

    requireAuthorizedRole(grant, "citizen");

    const snapshot = await transaction.get(limitRef);

    const windowStartMs =
      Math.floor(Date.now() / ASSESSMENT_WINDOW_MS) *
      ASSESSMENT_WINDOW_MS;

    const previous = snapshot.data();

    const count = previous?.windowStartMs === windowStartMs ?
      previous.count : 0;

    if (count >= ASSESSMENT_RATE_LIMIT) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many assessments. Please try again shortly."
      );
    }

    transaction.set(limitRef, {
      windowStartMs,
      count: count + 1,
      updatedAt: FieldValue.serverTimestamp(),
    });

    transaction.set(assessmentRef, {
      applicationType: input.applicationType,
      ...result,
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  return assessmentRef.id;
};
