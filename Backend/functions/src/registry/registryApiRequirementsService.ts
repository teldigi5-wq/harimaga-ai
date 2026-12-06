import {HttpsError} from "firebase-functions/v2/https";
import {configuredServiceRegistry} from "./configuredRegistry";
import {DocumentRequirement} from "./serviceTypes";
import {
  GetServiceRequirementsResponse,
} from "./registryApiTypes";
import {
  parseGetServiceRequirementsRequest,
} from "./registryApiValidation";
import {
  toServiceCatalogEntry,
  toTrilingualText,
} from "./registryApiService";
import {
  requireAvailableService,
  toServiceCategorySummary,
} from "./registryApiCategoryService";

export const toDocumentRequirement = (
  document: DocumentRequirement
): DocumentRequirement =>
  Object.freeze({
    documentTypeId: document.documentTypeId,
    requirementLevel: document.requirementLevel,
    title: toTrilingualText(document.title),
    description: toTrilingualText(document.description),
    allowedMimeTypes: Object.freeze([
      ...document.allowedMimeTypes,
    ]),
    maxSizeBytes: document.maxSizeBytes,
    requiresSharpSanitization:
      document.requiresSharpSanitization,
    expectedFieldsToExtract: Object.freeze([
      ...document.expectedFieldsToExtract,
    ]),
    maxDocumentAgeDays: document.maxDocumentAgeDays,
    issuingAuthority: document.issuingAuthority,
  });

export const getDocumentRequirements = (
  input: unknown
): GetServiceRequirementsResponse => {
  const request = parseGetServiceRequirementsRequest(
    input
  );

  if (!request) {
    throw new HttpsError(
      "invalid-argument",
      "Invalid service registry request."
    );
  }

  const service = requireAvailableService(
    request.serviceId
  );

  const category = configuredServiceRegistry.getCategory(
    service.serviceId,
    request.categoryId
  );

  if (!category) {
    throw new HttpsError(
      "not-found",
      "Service category not found."
    );
  }

  const documentRequirements =
    category.documentRequirements.map(
      toDocumentRequirement
    );

  return Object.freeze({
    service: toServiceCatalogEntry(service),
    category: toServiceCategorySummary(category),
    documentRequirements: Object.freeze(
      documentRequirements
    ),
  });
};
