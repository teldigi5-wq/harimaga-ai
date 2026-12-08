import {onCall} from "firebase-functions/v2/https";
import {
  verifyDemoCallableIdentity,
} from "./security/callableAuthorization";
import {
  readAuthorizationGrant,
} from "./security/authorizationRepository";

/**
 * Verifies current identity and account authorization.
 */
export const verifyBackendAccess = onCall(
  {region: "asia-south1"},
  async (request) => {
    const identity = await verifyDemoCallableIdentity(request);

    await readAuthorizationGrant(
      identity.uid,
      identity.claimedRole,
      identity.claimedVersion
    );

    return {
      authenticated: true,
      uid: identity.uid,
      service: "HARIMAGA AI",
    };
  }
);

export {createAssessment} from "./assessments/createAssessment";
export {getAccessContext} from "./security/getAccessContext";

export {listServices} from "./registry/listServices";
export {getServiceCategories} from "./registry/getServiceCategories";
export {getServiceRequirements} from "./registry/getServiceRequirements";
export {
  evaluateServiceRequirements,
} from "./registry/evaluateServiceRequirements";

export {
  uploadDocument,
  replaceDocument,
  getDocument,
} from "./storage/documentApi";

export {
  verifyDocumentConsistency,
} from "./consistency/consistencyApi";

export {
  assessApplicationReadiness,
} from "./readiness/readinessApi";

export {
  submitApplication,
} from "./applications/applicationApi";

export {
  claimApplicationReview,
  getApplicationReviewEvidence,
  completeApplicationReview,
} from "./reviews/reviewApi";

export {
  listMyApplications,
  getMyApplicationStatus,
  listDepartmentApplications,
  getMyApplicationNotifications,
} from "./tracking/trackingApi";

export {
  listAppointmentSlots,
  reserveAppointment,
  getMyAppointment,
  cancelAppointment,
  getMyAppointmentQueue,
  getDepartmentAppointmentQueue,
  advanceAppointmentQueue,
} from "./appointments/appointmentApi";

export {planLifePath, planNaturalLifePath} from "./lifepath/lifePathApi";

export {manageRemoteDemoRequest} from "./remote/remoteRequestApi";

export {startDemoVoice} from "./voice/voiceApi";
