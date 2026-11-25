import {types} from "node:util";
import {
  CrossValidationRule,
  DocumentRequirement,
  ServiceCategoryDefinition,
  ServiceDefinition,
  TrilingualText,
} from "./serviceTypes";

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

const hasShape = (
  value: unknown,
  keys: readonly string[]
): value is Record<string, unknown> => {
  if (types.isProxy(value)) {
    return false;
  }

  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  if (prototype !== Object.prototype && prototype !== null) {
    return false;
  }

  const ownKeys = Reflect.ownKeys(value);

  if (ownKeys.length !== keys.length) {
    return false;
  }

  return keys.every((key) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);

    return descriptor !== undefined &&
      descriptor.enumerable === true &&
      Object.prototype.hasOwnProperty.call(descriptor, "value");
  });
};

const isText = (value: unknown): value is string =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.length <= 2000;

const isIdentifier = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[a-z][a-z0-9_]{0,63}$/.test(value);

const isFieldName = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(value);

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value > 0;

const isList = <T>(
  value: unknown,
  predicate: (item: unknown) => item is T,
  min = 0,
  max = 32
): value is T[] => {
  if (types.isProxy(value)) {
    return false;
  }

  if (
    !Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Array.prototype ||
    value.length < min ||
    value.length > max ||
    Reflect.ownKeys(value).length !== value.length + 1
  ) {
    return false;
  }

  for (let index = 0; index < value.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(
      value,
      String(index)
    );

    if (
      !descriptor ||
      !descriptor.enumerable ||
      !Object.prototype.hasOwnProperty.call(descriptor, "value") ||
      !predicate(descriptor.value)
    ) {
      return false;
    }
  }

  return true;
};

const isUnique = (values: readonly string[]): boolean =>
  new Set(values).size === values.length;

const isTrilingualText = (
  value: unknown
): value is TrilingualText =>
  hasShape(value, ["en", "si", "ta"]) &&
  isText(value.en) &&
  isText(value.si) &&
  isText(value.ta);

const isMimeType = (
  value: unknown
): value is "image/jpeg" | "image/png" =>
  value === "image/jpeg" || value === "image/png";

const isDocumentRequirement = (
  value: unknown
): value is DocumentRequirement => {
  if (!hasShape(value, [
    "documentTypeId",
    "requirementLevel",
    "title",
    "description",
    "allowedMimeTypes",
    "maxSizeBytes",
    "requiresSharpSanitization",
    "expectedFieldsToExtract",
    "maxDocumentAgeDays",
    "issuingAuthority",
  ])) {
    return false;
  }

  return isIdentifier(value.documentTypeId) &&
    (
      value.requirementLevel === "mandatory" ||
      value.requirementLevel === "optional" ||
      value.requirementLevel === "conditional"
    ) &&
    isTrilingualText(value.title) &&
    isTrilingualText(value.description) &&
    isList(value.allowedMimeTypes, isMimeType, 1, 2) &&
    isUnique(value.allowedMimeTypes) &&
    isPositiveInteger(value.maxSizeBytes) &&
    value.maxSizeBytes <= MAX_DOCUMENT_BYTES &&
    value.requiresSharpSanitization === true &&
    isList(value.expectedFieldsToExtract, isFieldName) &&
    isUnique(value.expectedFieldsToExtract) &&
    value.maxDocumentAgeDays === null &&
    value.issuingAuthority === null;
};

const isCrossValidationRule = (
  value: unknown
): value is CrossValidationRule => {
  if (!hasShape(value, [
    "ruleId",
    "sourceDocument",
    "targetDocument",
    "sourceField",
    "targetField",
    "matchType",
    "severity",
    "missingFieldOutcome",
    "discrepancyMessage",
  ])) {
    return false;
  }

  return isIdentifier(value.ruleId) &&
    isIdentifier(value.sourceDocument) &&
    isIdentifier(value.targetDocument) &&
    value.sourceDocument !== value.targetDocument &&
    isFieldName(value.sourceField) &&
    isFieldName(value.targetField) &&
    (
      value.matchType === "exact" ||
      value.matchType === "normalized_date" ||
      value.matchType === "fuzzy_string"
    ) &&
    (
      value.severity === "advisory" ||
      value.severity === "blocking"
    ) &&
    (
      value.matchType !== "fuzzy_string" ||
      value.severity === "advisory"
    ) &&
    value.missingFieldOutcome === "inconclusive" &&
    isTrilingualText(value.discrepancyMessage);
};

const isCategory = (
  value: unknown
): value is ServiceCategoryDefinition => {
  if (!hasShape(value, [
    "categoryId",
    "title",
    "description",
    "documentRequirements",
    "crossValidationRules",
  ])) {
    return false;
  }

  if (
    !isIdentifier(value.categoryId) ||
    !isTrilingualText(value.title) ||
    !isTrilingualText(value.description) ||
    !isList(value.documentRequirements, isDocumentRequirement, 1) ||
    !isList(value.crossValidationRules, isCrossValidationRule)
  ) {
    return false;
  }

  const documents = value.documentRequirements;
  const rules = value.crossValidationRules;

  if (
    !isUnique(documents.map((item) => item.documentTypeId)) ||
    !isUnique(rules.map((item) => item.ruleId)) ||
    !documents.some((item) => item.requirementLevel === "mandatory")
  ) {
    return false;
  }

  return rules.every((rule) => {
    const source = documents.find(
      (item) => item.documentTypeId === rule.sourceDocument
    );

    const target = documents.find(
      (item) => item.documentTypeId === rule.targetDocument
    );

    return source !== undefined &&
      target !== undefined &&
      source.expectedFieldsToExtract.includes(rule.sourceField) &&
      target.expectedFieldsToExtract.includes(rule.targetField);
  });
};

export const isServiceDefinition = (
  value: unknown
): value is ServiceDefinition => {
  if (!hasShape(value, [
    "serviceId",
    "internalServiceCode",
    "departmentId",
    "configurationVersion",
    "verificationStatus",
    "title",
    "description",
    "disclaimer",
    "statutorySources",
    "availability",
    "categories",
  ])) {
    return false;
  }

  if (
    typeof value.configurationVersion !== "string" ||
    !/^prototype-v[1-9][0-9]{0,8}$/.test(
      value.configurationVersion
    ) ||
    value.verificationStatus !== "unverified_prototype" ||
    !isTrilingualText(value.title) ||
    !isTrilingualText(value.description) ||
    !isTrilingualText(value.disclaimer) ||
    !isList(value.statutorySources, isText, 0, 0) ||
    !isList(value.categories, isCategory)
  ) {
    return false;
  }

  if (value.serviceId === "vehicle_licence_service") {
    return value.internalServiceCode === "INTERNAL-VL-01" &&
      value.departmentId === "department_motor_traffic" &&
      value.availability === "pending_scope_confirmation" &&
      value.categories.length === 0;
  }

  if (
    value.availability !== "prototype_available" ||
    value.categories.length === 0 ||
    !isUnique(value.categories.map((item) => item.categoryId))
  ) {
    return false;
  }

  switch (value.serviceId) {
  case "passport_service":
    return value.internalServiceCode === "INTERNAL-PP-01" &&
      value.departmentId === "department_immigration_emigration";

  case "birth_certificate_service":
    return value.internalServiceCode === "INTERNAL-BC-01" &&
      value.departmentId === "department_registrar_general";

  default:
    return false;
  }
};
