import {types} from "node:util";
import {RequirementEvaluationRequest} from "./requirementTypes";

const MAX_DOCUMENT_TYPES = 32;

const REQUEST_KEYS = [
  "serviceId",
  "categoryId",
  "declaredPresentDocumentTypeIds",
] as const;

export type ParsedRequirementEvaluationRequest =
  Omit<RequirementEvaluationRequest, "serviceId"> & {
    readonly serviceId: string;
  };

const isIdentifier = (value: unknown): value is string =>
  typeof value === "string" &&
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

const parseDocumentIdentifiers = (
  value: unknown
): readonly string[] | undefined => {
  if (
    types.isProxy(value) ||
    !Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Array.prototype ||
    value.length > MAX_DOCUMENT_TYPES ||
    Reflect.ownKeys(value).length !== value.length + 1
  ) {
    return undefined;
  }

  const identifiers: string[] = [];
  const seen = new Set<string>();

  for (let index = 0; index < value.length; index++) {
    const identifier = readOwnValue(value, String(index));

    if (
      !isIdentifier(identifier) ||
      seen.has(identifier)
    ) {
      return undefined;
    }

    seen.add(identifier);
    identifiers.push(identifier);
  }

  return Object.freeze(identifiers);
};

export const parseRequirementEvaluationRequest = (
  value: unknown
): ParsedRequirementEvaluationRequest | undefined => {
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

  if (Reflect.ownKeys(value).length !== REQUEST_KEYS.length) {
    return undefined;
  }

  const serviceId = readOwnValue(value, "serviceId");

  const categoryId = readOwnValue(value, "categoryId");

  const documentIdentifiers = parseDocumentIdentifiers(
    readOwnValue(value, "declaredPresentDocumentTypeIds")
  );

  if (
    !isIdentifier(serviceId) ||
    !isIdentifier(categoryId) ||
    documentIdentifiers === undefined
  ) {
    return undefined;
  }

  return Object.freeze({
    serviceId,
    categoryId,
    declaredPresentDocumentTypeIds: documentIdentifiers,
  });
};
