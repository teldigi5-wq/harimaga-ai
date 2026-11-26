import {HttpsError} from "firebase-functions/v2/https";
import {configuredServiceRegistry} from "./configuredRegistry";
import {
  ListServicesResponse,
  ServiceCatalogEntry,
} from "./registryApiTypes";
import {
  ServiceDefinition,
  TrilingualText,
} from "./serviceTypes";
import {
  parseListServicesRequest,
} from "./registryApiValidation";

export const toTrilingualText = (
  value: TrilingualText
): TrilingualText =>
  Object.freeze({
    en: value.en,
    si: value.si,
    ta: value.ta,
  });

export const toServiceCatalogEntry = (
  service: ServiceDefinition
): ServiceCatalogEntry =>
  Object.freeze({
    serviceId: service.serviceId,
    title: toTrilingualText(service.title),
    description: toTrilingualText(service.description),
    disclaimer: toTrilingualText(service.disclaimer),
    availability: service.availability,
    configurationVersion: service.configurationVersion,
    verificationStatus: service.verificationStatus,
  });

export const listServiceCatalog = (
  input: unknown
): ListServicesResponse => {
  if (!parseListServicesRequest(input)) {
    throw new HttpsError(
      "invalid-argument",
      "Invalid service registry request."
    );
  }

  const services = configuredServiceRegistry
    .listServices()
    .map(toServiceCatalogEntry);

  return Object.freeze({
    services: Object.freeze(services),
  });
};
