import {onCall} from "firebase-functions/v2/https";
import {
  authorizeRegistryRequest,
} from "./registryApiAuthorization";
import {listServiceCatalog} from "./registryApiService";
import {ListServicesResponse} from "./registryApiTypes";

export const listServices = onCall(
  {region: "asia-south1"},
  async (request): Promise<ListServicesResponse> => {
    await authorizeRegistryRequest(request);

    return listServiceCatalog(request.data);
  }
);
