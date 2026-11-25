import {onCall} from "firebase-functions/v2/https";
import {
  authorizeRegistryRequest,
} from "./registryApiAuthorization";
import {
  getServiceCategoryCatalog,
} from "./registryApiCategoryService";
import {
  GetServiceCategoriesResponse,
} from "./registryApiTypes";

export const getServiceCategories = onCall(
  {region: "asia-south1"},
  async (request): Promise<GetServiceCategoriesResponse> => {
    await authorizeRegistryRequest(request);

    return getServiceCategoryCatalog(request.data);
  }
);
