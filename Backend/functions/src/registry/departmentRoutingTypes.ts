import {
  ConfiguredPrototypeService,
  ServiceId,
} from "./serviceTypes";

export interface DepartmentRoutingRequest {
  readonly serviceId: ServiceId;
  readonly categoryId: string;
}

export type DepartmentRoutingErrorCode =
  | "INVALID_REQUEST"
  | "UNKNOWN_SERVICE"
  | "SERVICE_UNAVAILABLE"
  | "UNKNOWN_CATEGORY";

export interface DepartmentRoutingSuccess {
  readonly ok: true;

  readonly serviceId:
    ConfiguredPrototypeService["serviceId"];

  readonly categoryId: string;

  readonly departmentId:
    ConfiguredPrototypeService["departmentId"];

  readonly internalServiceCode:
    ConfiguredPrototypeService["internalServiceCode"];

  readonly configurationVersion: string;

  readonly verificationStatus: "unverified_prototype";
}

export interface DepartmentRoutingFailure {
  readonly ok: false;
  readonly errorCode: DepartmentRoutingErrorCode;
}

export type DepartmentRoutingResult =
  | DepartmentRoutingSuccess
  | DepartmentRoutingFailure;
