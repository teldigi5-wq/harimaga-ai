
import {HttpsError, onCall} from "firebase-functions/v2/https";
import {validateAssessmentRequest} from "../utils/validation";
import {evaluateAssessment} from "./assessmentService";
import {AssessmentResult} from "./assessmentTypes";
import {
  saveRateLimitedAssessment,
} from "../security/assessmentRateLimit";

export const createAssessment = onCall(
  {region: "asia-south1"},
  async (request): Promise<AssessmentResult> => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in to continue."
      );
    }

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

    const assessmentId = await saveRateLimitedAssessment(
      uid,
      input,
      result
    );

    return {
      assessmentId,
      ...result,
    };
  }
);
