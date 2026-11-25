import {types} from "node:util";
import {DepartmentRoutingRequest} from "./departmentRoutingTypes";

export type ParsedDepartmentRoutingRequest =
  Omit<DepartmentRoutingRequest, "serviceId"> & {
    readonly serviceId: string;
  };

const isIdentifier = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length >= 1 &&
  value.length <= 64 &&
  value.trim() === value &&
  /^[a-z][a-z0-9_]{0,63}$/.test(value);

const readOwnValue = (
  value: object,
  key: string
): unknown => {
  const descriptor = Object.getOwnPropertyDescriptor(
    value,
    key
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

  return descriptor.value;
};

export const parseDepartmentRoutingRequest = (
  value: unknown
): ParsedDepartmentRoutingRequest | undefined => {
  if (
    typeof value !== "object" ||
    value === null ||
    types.isProxy(value) ||
    Array.isArray(value)
  ) {
    return undefined;
  }

  const prototype = Object.getPrototypeOf(value);

  if (
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    return undefined;
  }

  if (Reflect.ownKeys(value).length !== 2) {
    return undefined;
  }

  const serviceId = readOwnValue(value, "serviceId");
  const categoryId = readOwnValue(value, "categoryId");

  if (
    !isIdentifier(serviceId) ||
    !isIdentifier(categoryId)
  ) {
    return undefined;
  }

  return Object.freeze({
    serviceId,
    categoryId,
  });
};
