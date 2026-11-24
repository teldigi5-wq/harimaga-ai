
import {HttpsError, onCall} from "firebase-functions/v2/https";
import {FieldValue} from "firebase-admin/firestore";
import {db} from "../config/firebase";
import {validateAssessmentRequest} from "../utils/validation";
import {evaluateAssessment} from "./assessmentService";
import {AssessmentResult} from "./assessmentTypes";

export const createAssessment = onCall(
  {region: "asia-south1"},
  async (request): Promise<AssessmentResult> => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in to continue."
      );
    }

    // Prevent this prototype from writing to production.
    if (
      process.env.FUNCTIONS_EMULATOR !== "true" ||
      !process.env.FIRESTORE_EMULATOR_HOST
    ) {
      throw new HttpsError(
        "failed-precondition",
        "This prototype is restricted to local testing."
      );
    }

    const uid = request.auth.uid;

    const input = validateAssessmentRequest(request.data);

    const result = evaluateAssessment(input);

    const assessmentRef = db
      .collection("users")
      .doc(uid)
      .collection("assessments")
      .doc();

    await assessmentRef.set({
      applicationType: input.applicationType,
      ...result,
      createdAt: FieldValue.serverTimestamp(),
    });

    return {
      assessmentId: assessmentRef.id,
      ...result,
    };
  }
);
