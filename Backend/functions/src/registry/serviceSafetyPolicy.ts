export type PrototypeOperation =
  | "guidance"
  | "readiness_assessment"
  | "request_demo_appointment"
  | "manage_demo_queue"
  | "submit_for_internal_review"
  | "internal_officer_review";

export type ServiceRisk =
  | "identity_high_assurance"
  | "regulated_service"
  | "official_record";

export interface ServiceSafetyPolicy {
  readonly serviceId: string;
  readonly categoryId: string;
  readonly risk: ServiceRisk;
  readonly allowedOperations: readonly PrototypeOperation[];
  readonly mandatoryOfficialVerification: true;
  readonly requiresOfficialIdentityInspection: boolean;
  readonly statutoryRequirementsVerified: false;
  readonly officialApprovalAllowed: false;
  readonly officialIssuanceAllowed: false;
  readonly prototype: true;
}

const createPolicy = (
  serviceId: string,
  categoryId: string,
  risk: ServiceRisk,
  inspection: boolean,
  operations: readonly PrototypeOperation[]
): ServiceSafetyPolicy => Object.freeze({
  serviceId,
  categoryId,
  risk,
  allowedOperations: Object.freeze([...operations]),
  mandatoryOfficialVerification: true,
  requiresOfficialIdentityInspection: inspection,
  statutoryRequirementsVerified: false,
  officialApprovalAllowed: false,
  officialIssuanceAllowed: false,
  prototype: true,
});

const POLICIES: readonly ServiceSafetyPolicy[] =
  Object.freeze([
    createPolicy(
      "passport_service",
      "new_passport",
      "identity_high_assurance",
      true,
      [
        "guidance",
        "readiness_assessment",
        "request_demo_appointment",
        "manage_demo_queue",
        "submit_for_internal_review",
        "internal_officer_review",
      ]
    ),
    createPolicy(
      "passport_service",
      "passport_renewal",
      "identity_high_assurance",
      true,
      ["guidance"]
    ),
    createPolicy(
      "national_identity_card_service",
      "first_time_nic",
      "identity_high_assurance",
      true,
      ["guidance"]
    ),
    createPolicy(
      "national_identity_card_service",
      "nic_replacement",
      "identity_high_assurance",
      true,
      ["guidance"]
    ),
    createPolicy(
      "birth_certificate_service",
      "certified_birth_certificate_copy",
      "official_record",
      false,
      ["guidance"]
    ),
    createPolicy(
      "birth_certificate_service",
      "historical_birth_record_search",
      "official_record",
      false,
      ["guidance"]
    ),
    createPolicy(
      "vehicle_licence_service",
      "general_guidance",
      "regulated_service",
      false,
      ["guidance"]
    ),
    createPolicy(
      "driving_licence_service",
      "first_time_driving_licence",
      "regulated_service",
      true,
      ["guidance"]
    ),
    createPolicy(
      "driving_licence_service",
      "driving_licence_renewal",
      "regulated_service",
      true,
      ["guidance"]
    ),
    createPolicy(
      "passport_service",
      "passport_preparation",
      "identity_high_assurance",
      true,
      ["guidance"]
    ),
    createPolicy(
      "civil_certificate_service",
      "marriage_copy",
      "official_record",
      false,
      ["guidance"]
    ),
    createPolicy(
      "police_clearance_service",
      "clearance_guidance",
      "official_record",
      false,
      ["guidance"]
    ),
    createPolicy(
      "tax_registration_service",
      "tin_guidance",
      "official_record",
      false,
      ["guidance"]
    ),
    createPolicy(
      "civil_registration_service",
      "birth_registration",
      "official_record",
      true,
      ["guidance"]
    ),
    createPolicy(
      "vehicle_transfer_service",
      "ownership_guidance",
      "regulated_service",
      true,
      ["guidance"]
    ),
    createPolicy(
      "land_transfer_service",
      "ownership_guidance",
      "official_record",
      true,
      ["guidance"]
    ),
    createPolicy(
      "civil_certificate_service",
      "death_copy",
      "official_record",
      false,
      ["guidance"]
    ),
    createPolicy(
      "land_records_service",
      "deed_copy",
      "official_record",
      false,
      ["guidance"]
    ),
    createPolicy(
      "traffic_fine_service",
      "payment_guidance",
      "regulated_service",
      false,
      ["guidance"]
    ),
    createPolicy(
      "medical_appointment_service",
      "appointment_guidance",
      "regulated_service",
      false,
      ["guidance"]
    ),
    createPolicy(
      "statutory_declaration_service",
      "declaration_guidance",
      "official_record",
      true,
      ["guidance"]
    ),
    createPolicy(
      "residence_certificate_service",
      "preparation_guidance",
      "official_record",
      true,
      ["guidance"]
    ),
    createPolicy(
      "income_certificate_service",
      "preparation_guidance",
      "official_record",
      true,
      ["guidance"]
    ),
    createPolicy(
      "business_name_registration_service",
      "preparation_guidance",
      "regulated_service",
      true,
      ["guidance"]
    ),
    createPolicy(
      "nic_endorsement_service",
      "preparation_guidance",
      "identity_high_assurance",
      true,
      ["guidance"]
    ),
    createPolicy(
      "assessment_tax_service",
      "preparation_guidance",
      "regulated_service",
      false,
      ["guidance"]
    ),
    createPolicy(
      "trade_licence_service",
      "preparation_guidance",
      "regulated_service",
      true,
      ["guidance"]
    ),
    createPolicy(
      "street_building_line_service",
      "preparation_guidance",
      "official_record",
      true,
      ["guidance"]
    ),
    createPolicy(
      "building_plan_approval_service",
      "preparation_guidance",
      "regulated_service",
      true,
      ["guidance"]
    ),
    createPolicy(
      "certificate_of_conformity_service",
      "preparation_guidance",
      "official_record",
      true,
      ["guidance"]
    ),
    createPolicy(
      "disability_assistance_service",
      "preparation_guidance",
      "regulated_service",
      true,
      ["guidance"]
    ),
    createPolicy(
      "educational_assistance_service",
      "preparation_guidance",
      "regulated_service",
      true,
      ["guidance"]
    ),
    createPolicy(
      "waste_collection_service",
      "preparation_guidance",
      "regulated_service",
      false,
      ["guidance"]
    ),
    createPolicy(
      "civic_maintenance_report_service",
      "preparation_guidance",
      "regulated_service",
      false,
      ["guidance"]
    ),
    createPolicy(
      "cemetery_permission_service",
      "preparation_guidance",
      "regulated_service",
      true,
      ["guidance"]
    ),
    createPolicy(
      "lost_passport_service",
      "preparation_guidance",
      "identity_high_assurance",
      true,
      ["guidance"]
    ),
    createPolicy(
      "passport_amendment_service",
      "preparation_guidance",
      "identity_high_assurance",
      true,
      ["guidance"]
    ),
    createPolicy(
      "driving_licence_duplicate_service",
      "preparation_guidance",
      "regulated_service",
      true,
      ["guidance"]
    ),
    createPolicy(
      "marriage_registration_service",
      "preparation_guidance",
      "official_record",
      true,
      ["guidance"]
    ),
    createPolicy(
      "marriage_certificate_correction_service",
      "preparation_guidance",
      "official_record",
      true,
      ["guidance"]
    ),
  ]);

// Guidance-only identifiers do not register new
// transactional government services.
//
// This policy is an upper bound on allowed prototype
// operations, not proof that an API is implemented.

export const getServiceSafetyPolicy = (
  serviceId: unknown,
  categoryId: unknown
): ServiceSafetyPolicy | null => {
  if (
    typeof serviceId !== "string" ||
    typeof categoryId !== "string"
  ) {
    return null;
  }

  return POLICIES.find((entry) =>
    entry.serviceId === serviceId &&
    entry.categoryId === categoryId
  ) ?? null;
};

export const isServiceOperationAllowed = (
  serviceId: unknown,
  categoryId: unknown,
  operation: unknown
): boolean => {
  if (typeof operation !== "string") {
    return false;
  }

  const entry = getServiceSafetyPolicy(
    serviceId,
    categoryId
  );

  return entry !== null &&
    entry.allowedOperations.some(
      (allowed) => allowed === operation
    );
};

export const listServiceSafetyPolicies = ():
  readonly ServiceSafetyPolicy[] => POLICIES;
