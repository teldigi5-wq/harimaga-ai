export type ServiceId =
  | "passport_service"
  | "birth_certificate_service"
  | "vehicle_licence_service";

export type DepartmentId =
  | "department_immigration_emigration"
  | "department_registrar_general"
  | "department_motor_traffic";

export type InternalServiceCode =
  | "INTERNAL-PP-01"
  | "INTERNAL-BC-01"
  | "INTERNAL-VL-01";

export type VerificationStatus =
  | "unverified_prototype"
  | "verified_statutory";

export type SupportedLanguage = "en" | "si" | "ta";

export type SupportedMimeType =
  | "image/jpeg"
  | "image/png";

export type RequirementLevel =
  | "mandatory"
  | "optional"
  | "conditional";

export interface TrilingualText {
  readonly en: string;
  readonly si: string;
  readonly ta: string;
}

export interface DocumentRequirement {
  readonly documentTypeId: string;
  readonly requirementLevel: RequirementLevel;
  readonly title: TrilingualText;
  readonly description: TrilingualText;
  readonly allowedMimeTypes: readonly SupportedMimeType[];
  readonly maxSizeBytes: number;
  readonly requiresSharpSanitization: boolean;
  readonly expectedFieldsToExtract: readonly string[];
  readonly maxDocumentAgeDays: number | null;
  readonly issuingAuthority: string | null;
}

export type CrossValidationMatchType =
  | "exact"
  | "normalized_date"
  | "fuzzy_string";

export type CrossValidationSeverity =
  | "blocking"
  | "advisory";

export interface CrossValidationRule {
  readonly ruleId: string;
  readonly sourceDocument: string;
  readonly targetDocument: string;
  readonly sourceField: string;
  readonly targetField: string;
  readonly matchType: CrossValidationMatchType;
  readonly severity: CrossValidationSeverity;
  readonly missingFieldOutcome: "inconclusive";
  readonly discrepancyMessage: TrilingualText;
}

export interface ServiceCategoryDefinition {
  readonly categoryId: string;
  readonly title: TrilingualText;
  readonly description: TrilingualText;
  readonly documentRequirements: readonly DocumentRequirement[];
  readonly crossValidationRules: readonly CrossValidationRule[];
}

export type ServiceIdentity =
  | {
    readonly serviceId: "passport_service";
    readonly internalServiceCode: "INTERNAL-PP-01";
    readonly departmentId: "department_immigration_emigration";
  }
  | {
    readonly serviceId: "birth_certificate_service";
    readonly internalServiceCode: "INTERNAL-BC-01";
    readonly departmentId: "department_registrar_general";
  }
  | {
    readonly serviceId: "vehicle_licence_service";
    readonly internalServiceCode: "INTERNAL-VL-01";
    readonly departmentId: "department_motor_traffic";
  };

export interface ServiceMetadata {
  readonly configurationVersion: string;
  readonly verificationStatus: "unverified_prototype";
  readonly title: TrilingualText;
  readonly description: TrilingualText;
  readonly disclaimer: TrilingualText;
  readonly statutorySources: readonly string[];
}

export type ConfiguredPrototypeService =
  Exclude<ServiceIdentity, {
    readonly serviceId: "vehicle_licence_service";
  }> &
  ServiceMetadata & {
    readonly availability: "prototype_available";
    readonly categories: readonly ServiceCategoryDefinition[];
  };

export type PendingTransportService =
  Extract<ServiceIdentity, {
    readonly serviceId: "vehicle_licence_service";
  }> &
  ServiceMetadata & {
    readonly availability: "pending_scope_confirmation";
    readonly categories: readonly [];
  };

export type ServiceDefinition =
  | ConfiguredPrototypeService
  | PendingTransportService;
