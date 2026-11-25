import {types} from "node:util";
import {
  ListServicesRequest,
  GetServiceCategoriesRequest,
} from "./registryApiTypes";
import {
  parseDepartmentRoutingRequest,
} from "./departmentRoutingValidation";
import {
  parseRequirementEvaluationRequest,
} from "./requirementValidation";

export type ParsedGetServiceCategoriesRequest =
  Omit<GetServiceCategoriesRequest, "serviceId"> & {
    readonly serviceId: string;
  };

const isPlainDataObject = (
  value: unknown
): value is object => {
  if (
    typeof value !== "object" ||
    value === null ||
    types.isProxy(value) ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype ||
    prototype === null;
};

const isIdentifier = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length >= 1 &&
  value.length <= 64 &&
  value.trim() === value &&
  /^[a-z][a-z0-9_]{0,63}$/.test(value);

export const parseListServicesRequest = (
  value: unknown
): ListServicesRequest | undefined => {
  if (
    !isPlainDataObject(value) ||
    Reflect.ownKeys(value).length !== 0
  ) {
    return undefined;
  }

  return Object.freeze({});
};

export const parseGetServiceCategoriesRequest = (
  value: unknown
): ParsedGetServiceCategoriesRequest | undefined => {
  if (
    !isPlainDataObject(value) ||
    Reflect.ownKeys(value).length !== 1
  ) {
    return undefined;
  }

  const descriptor = Object.getOwnPropertyDescriptor(
    value,
    "serviceId"
  );

  if (
    !descriptor ||
    descriptor.enumerable !== true ||
    !Object.prototype.hasOwnProperty.call(
      descriptor,
      "value"
    )
  ) {
    return undefined;
  }

  const serviceId: unknown = descriptor.value;

  if (!isIdentifier(serviceId)) {
    return undefined;
  }

  return Object.freeze({
    serviceId,
  });
};

export const parseGetServiceRequirementsRequest =
  parseDepartmentRoutingRequest;

export const parseEvaluateServiceRequirementsRequest =
  parseRequirementEvaluationRequest;
