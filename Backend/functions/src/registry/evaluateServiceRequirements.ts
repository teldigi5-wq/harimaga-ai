import {onCall} from "firebase-functions/v2/https";
import {
  requireAuthorizedRole,
} from "../security/authorizationGuards";
import {
  authorizeRegistryRequest,
} from "./registryApiAuthorization";
import {
  evaluateServiceDocumentRequirements,
} from "./registryApiEvaluationService";
import {
  EvaluateServiceRequirementsResponse,
} from "./registryApiTypes";

export const evaluateServiceRequirements = onCall(
  {region: "asia-south1"},
  async (request): Promise<EvaluateServiceRequirementsResponse> => {
    const grant = await authorizeRegistryRequest(request);

    requireAuthorizedRole(grant, "citizen");

    return evaluateServiceDocumentRequirements(request.data);
  }
);
