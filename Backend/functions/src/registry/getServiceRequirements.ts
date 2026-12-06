import {onCall} from "firebase-functions/v2/https";
import {
  authorizeRegistryRequest,
} from "./registryApiAuthorization";
import {
  getDocumentRequirements,
} from "./registryApiRequirementsService";
import {
  GetServiceRequirementsResponse,
} from "./registryApiTypes";

export const getServiceRequirements = onCall(
  {region: "asia-south1"},
  async (request): Promise<GetServiceRequirementsResponse> => {
    await authorizeRegistryRequest(request);

    return getDocumentRequirements(request.data);
  }
);
