import {onCall} from "firebase-functions/v2/https";
import {validateAssessmentRequest} from "../utils/validation";
import {evaluateAssessment} from "./assessmentService";
import {AssessmentResult} from "./assessmentTypes";
import {
  saveRateLimitedAssessment,
} from "../security/assessmentRateLimit";
import {
  verifyDemoCallableIdentity,
} from "../security/callableAuthorization";

export const createAssessment = onCall(
  {region: "asia-south1"},
  async (request): Promise<AssessmentResult> => {
    const identity = await verifyDemoCallableIdentity(request);

    const input = validateAssessmentRequest(request.data);

    const result = evaluateAssessment(input);

    const assessmentId = await saveRateLimitedAssessment(
      identity,
      input,
      result
    );

    return {
      assessmentId,
      ...result,
    };
  }
);
