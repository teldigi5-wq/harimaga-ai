import {HttpsError} from "firebase-functions/v2/https";
import {configuredServiceRegistry} from "./configuredRegistry";
import {
  ConfiguredPrototypeService,
  ServiceCategoryDefinition,
} from "./serviceTypes";
import {
  GetServiceCategoriesResponse,
  ServiceCategorySummary,
} from "./registryApiTypes";
import {
  parseGetServiceCategoriesRequest,
} from "./registryApiValidation";
import {
  toServiceCatalogEntry,
  toTrilingualText,
} from "./registryApiService";

export const requireAvailableService = (
  serviceId: string
): ConfiguredPrototypeService => {
  const service = configuredServiceRegistry.getService(
    serviceId
  );

  if (!service) {
    throw new HttpsError(
      "not-found",
      "Service not found."
    );
  }

  if (service.availability !== "prototype_available") {
    throw new HttpsError(
      "failed-precondition",
      "Service is currently unavailable."
    );
  }

  return service;
};

export const toServiceCategorySummary = (
  category: ServiceCategoryDefinition
): ServiceCategorySummary =>
  Object.freeze({
    categoryId: category.categoryId,
    title: toTrilingualText(category.title),
    description: toTrilingualText(category.description),
  });

export const getServiceCategoryCatalog = (
  input: unknown
): GetServiceCategoriesResponse => {
  const request = parseGetServiceCategoriesRequest(input);

  if (!request) {
    throw new HttpsError(
      "invalid-argument",
      "Invalid service registry request."
    );
  }

  const service = requireAvailableService(
    request.serviceId
  );

  const categories = service.categories.map(
    toServiceCategorySummary
  );

  return Object.freeze({
    service: toServiceCatalogEntry(service),
    categories: Object.freeze(categories),
  });
};
