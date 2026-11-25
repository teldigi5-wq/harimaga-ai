import {
  DocumentRequirement,
  ServiceCategoryDefinition,
  ServiceDefinition,
  ServiceId,
} from "./serviceTypes";
import {
  RequirementEvaluationRequest,
  RequirementEvaluationSuccess,
} from "./requirementTypes";
import {
  DepartmentRoutingRequest,
} from "./departmentRoutingTypes";

export type ListServicesRequest = Record<string, never>;

export interface GetServiceCategoriesRequest {
  readonly serviceId: ServiceId;
}

export type GetServiceRequirementsRequest =
  DepartmentRoutingRequest;

export type EvaluateServiceRequirementsRequest =
  RequirementEvaluationRequest;

export type ServiceCatalogEntry = Pick<
  ServiceDefinition,
  | "serviceId"
  | "title"
  | "description"
  | "disclaimer"
  | "availability"
  | "configurationVersion"
  | "verificationStatus"
>;

export type ServiceCategorySummary = Pick<
  ServiceCategoryDefinition,
  | "categoryId"
  | "title"
  | "description"
>;

export interface ListServicesResponse {
  readonly services: readonly ServiceCatalogEntry[];
}

export interface GetServiceCategoriesResponse {
  readonly service: ServiceCatalogEntry;
  readonly categories: readonly ServiceCategorySummary[];
}

export interface GetServiceRequirementsResponse {
  readonly service: ServiceCatalogEntry;
  readonly category: ServiceCategorySummary;
  readonly documentRequirements: readonly DocumentRequirement[];
}

export type EvaluateServiceRequirementsResponse =
  RequirementEvaluationSuccess;
