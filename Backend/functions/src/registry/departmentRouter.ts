import {configuredServiceRegistry} from "./configuredRegistry";
import {
  parseDepartmentRoutingRequest,
} from "./departmentRoutingValidation";
import {
  DepartmentRoutingErrorCode,
  DepartmentRoutingFailure,
  DepartmentRoutingResult,
  DepartmentRoutingSuccess,
} from "./departmentRoutingTypes";

const failure = (
  errorCode: DepartmentRoutingErrorCode
): DepartmentRoutingFailure =>
  Object.freeze({
    ok: false,
    errorCode,
  });

export const resolveDepartmentRoute = (
  input: unknown
): DepartmentRoutingResult => {
  const request = parseDepartmentRoutingRequest(input);

  if (!request) {
    return failure("INVALID_REQUEST");
  }

  const service = configuredServiceRegistry.getService(
    request.serviceId
  );

  if (!service) {
    return failure("UNKNOWN_SERVICE");
  }

  if (service.availability !== "prototype_available") {
    return failure("SERVICE_UNAVAILABLE");
  }

  const category = configuredServiceRegistry.getCategory(
    service.serviceId,
    request.categoryId
  );

  if (!category) {
    return failure("UNKNOWN_CATEGORY");
  }

  const result: DepartmentRoutingSuccess = {
    ok: true,
    serviceId: service.serviceId,
    categoryId: category.categoryId,
    departmentId: service.departmentId,
    internalServiceCode: service.internalServiceCode,
    configurationVersion: service.configurationVersion,
    verificationStatus: service.verificationStatus,
  };

  return Object.freeze(result);
};
