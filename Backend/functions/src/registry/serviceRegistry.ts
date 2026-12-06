import {types} from "node:util";
import {
  ServiceDefinition,
  ServiceCategoryDefinition,
} from "./serviceTypes";
import {isServiceDefinition} from "./registryValidation";

const EXPECTED_SERVICE_COUNT = 3;

export interface ServiceRegistry {
  readonly listServices: () => readonly ServiceDefinition[];

  readonly getService: (
    serviceId: unknown
  ) => ServiceDefinition | undefined;

  readonly getCategory: (
    serviceId: unknown,
    categoryId: unknown
  ) => ServiceCategoryDefinition | undefined;
}

const invalidConfiguration = (): never => {
  throw new Error("Invalid service registry configuration.");
};

const deepFreeze = <T>(value: T): T => {
  if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }

    Object.freeze(value);
  }

  return value;
};

export const createServiceRegistry = (
  definitions: unknown
): ServiceRegistry => {
  if (
    types.isProxy(definitions) ||
    !Array.isArray(definitions) ||
    Object.getPrototypeOf(definitions) !== Array.prototype ||
    definitions.length !== EXPECTED_SERVICE_COUNT ||
    Reflect.ownKeys(definitions).length !==
      EXPECTED_SERVICE_COUNT + 1
  ) {
    return invalidConfiguration();
  }

  const validated: ServiceDefinition[] = [];

  for (
    let index = 0;
    index < EXPECTED_SERVICE_COUNT;
    index++
  ) {
    const descriptor = Object.getOwnPropertyDescriptor(
      definitions,
      String(index)
    );

    if (
      !descriptor ||
      !descriptor.enumerable ||
      !Object.prototype.hasOwnProperty.call(
        descriptor,
        "value"
      )
    ) {
      return invalidConfiguration();
    }

    const candidate: unknown = descriptor.value;

    if (!isServiceDefinition(candidate)) {
      return invalidConfiguration();
    }

    const snapshot = structuredClone(candidate);

    if (!isServiceDefinition(snapshot)) {
      return invalidConfiguration();
    }

    validated.push(deepFreeze(snapshot));
  }

  const serviceIds = new Set(
    validated.map((service) => service.serviceId)
  );

  if (
    serviceIds.size !== EXPECTED_SERVICE_COUNT ||
    !serviceIds.has("passport_service") ||
    !serviceIds.has("birth_certificate_service") ||
    !serviceIds.has("vehicle_licence_service")
  ) {
    return invalidConfiguration();
  }

  const services: readonly ServiceDefinition[] =
    Object.freeze(validated);

  const listServices = (): readonly ServiceDefinition[] =>
    services;

  const getService = (
    serviceId: unknown
  ): ServiceDefinition | undefined => {
    if (typeof serviceId !== "string") {
      return undefined;
    }

    return services.find(
      (service) => service.serviceId === serviceId
    );
  };

  const getCategory = (
    serviceId: unknown,
    categoryId: unknown
  ): ServiceCategoryDefinition | undefined => {
    if (typeof categoryId !== "string") {
      return undefined;
    }

    const service = getService(serviceId);

    if (
      !service ||
      service.availability !== "prototype_available"
    ) {
      return undefined;
    }

    return service.categories.find(
      (category) => category.categoryId === categoryId
    );
  };

  return Object.freeze({
    listServices,
    getService,
    getCategory,
  });
};
