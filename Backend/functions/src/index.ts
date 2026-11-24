
import {HttpsError, onCall} from "firebase-functions/v2/https";

/**
 * Verifies that a user is authenticated with Firebase.
 */
export const verifyBackendAccess = onCall(
  {region: "asia-south1"},
  (request) => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in to access HARIMAGA AI."
      );
    }

    return {
      authenticated: true,
      uid: request.auth.uid,
      service: "HARIMAGA AI",
    };
  }
);
export {createAssessment} from "./assessments/createAssessment";
