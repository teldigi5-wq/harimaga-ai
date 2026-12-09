import {HttpsError} from "firebase-functions/v2/https";
import {readExactReviewRecord} from "../reviews/reviewValidation";
import {isServiceOperationAllowed} from "../registry/serviceSafetyPolicy";
import type {PrototypeOperation} from "../registry/serviceSafetyPolicy";
import {
  getLifePathGuidance,
  LIFE_PATH_LOCALIZED_DISCLAIMER,
  LIFE_PATH_LOCALIZED_CLARIFICATION,
} from "./lifePathGuidance";

const step = (
  serviceId: string,
  categoryId: string,
  operation: PrototypeOperation,
  title: string
) => Object.freeze({serviceId, categoryId, operation, title});

type Step = ReturnType<typeof step>;

const passportSteps: readonly Step[] = Object.freeze([
  step("passport_service", "new_passport", "guidance",
    "Confirm current passport requirements with the issuing authority."),
  step("passport_service", "new_passport", "readiness_assessment",
    "Check synthetic passport evidence for prototype readiness."),
  step("passport_service", "new_passport", "submit_for_internal_review",
    "If ready and confirmed, submit for internal prototype review."),
  step("passport_service", "new_passport", "request_demo_appointment",
    "If eligible within the prototype, request a demo appointment."),
]);

const nicReplacement = step(
  "national_identity_card_service", "nic_replacement", "guidance",
  "Ask the issuing authority about NIC replacement and verification."
);

const birthCopy = step(
  "birth_certificate_service", "certified_birth_certificate_copy",
  "guidance", "Confirm how to obtain a certified birth record."
);

const trade = step(
  "trade_licence_service", "preparation_guidance", "guidance",
  "Check the relevant council's trade licence and inspection " +
  "requirements; Colombo is an example."
);

const business = step(
  "business_name_registration_service", "preparation_guidance", "guidance",
  "Confirm business name registration and the correct order " +
  "with your province and Divisional Secretariat."
);

const tax = step(
  "tax_registration_service", "tin_guidance", "guidance",
  "Check taxpayer registration and any relevant tax obligations " +
  "with Inland Revenue."
);

const income = step(
  "income_certificate_service", "preparation_guidance", "guidance",
  "If the assistance programme requires income evidence, ask " +
  "your Divisional Secretariat how to prepare it."
);

const education = step(
  "educational_assistance_service", "preparation_guidance", "guidance",
  "Check the relevant education assistance programme and its " +
  "eligibility; no award is guaranteed."
);

const catalog = Object.freeze({
  passport_new: passportSteps,
  passport_after_both_records_missing: Object.freeze([
    birthCopy, nicReplacement, ...passportSteps,
  ]),
  small_business_preparation: Object.freeze([trade, business, tax]),
  education_assistance_preparation: Object.freeze([
    education, income, birthCopy,
  ]),
  passport_after_nic_loss: Object.freeze([
    nicReplacement, ...passportSteps,
  ]),
  passport_after_birth_record_missing: Object.freeze([
    birthCopy, ...passportSteps,
  ]),
  passport_renew: Object.freeze([
    step("passport_service", "passport_renewal", "guidance",
      "Confirm passport renewal requirements with the issuing authority."),
  ]),
  nic_first: Object.freeze([
    step("national_identity_card_service", "first_time_nic", "guidance",
      "Ask the issuing authority about first-time NIC registration."),
  ]),
  nic_replace: Object.freeze([nicReplacement]),
  birth_copy: Object.freeze([birthCopy]),
  birth_record_search: Object.freeze([
    step("birth_certificate_service", "historical_birth_record_search",
      "guidance", "Ask the registrar about locating a birth record."),
  ]),
  driving_first: Object.freeze([
    step("driving_licence_service", "first_time_driving_licence",
      "guidance", "Confirm first-time driving licence requirements."),
  ]),
  driving_renew: Object.freeze([
    step("driving_licence_service", "driving_licence_renewal",
      "guidance", "Confirm driving licence renewal requirements."),
  ]),
  vehicle_guidance: Object.freeze([
    step("vehicle_licence_service", "general_guidance", "guidance",
      "Confirm the relevant vehicle licensing service and authority."),
  ]),
});

export type LifePathJourneyId = keyof typeof catalog | "unknown";

export const LIFE_PATH_INTENTS: readonly LifePathJourneyId[] =
  Object.freeze([
    ...Object.keys(catalog) as (keyof typeof catalog)[], "unknown",
  ]);

const invalid = (): never => {
  throw new HttpsError("invalid-argument", "Invalid LifePath intent.");
};

export const parseLifePathIntent = (input: unknown) => {
  const record = readExactReviewRecord(input, ["journeyId"]);

  if (!record || typeof record.journeyId !== "string" ||
    !LIFE_PATH_INTENTS.some((id) => id === record.journeyId)) {
    return invalid();
  }

  return Object.freeze({
    journeyId: record.journeyId as LifePathJourneyId,
  });
};

export const buildLifePath = (input: unknown) => {
  const {journeyId} = parseLifePathIntent(input);
  const definitions: readonly Step[] = journeyId === "unknown" ?
    [] : catalog[journeyId];

  const steps = definitions.map((definition, index) => {
    if (!isServiceOperationAllowed(
      definition.serviceId,
      definition.categoryId,
      definition.operation
    )) {
      throw new HttpsError("failed-precondition", "Pathway unavailable.");
    }

    return Object.freeze({
      stepId: index + 1,
      suggestedPreviousStepId: index === 0 ? null : index,
      ...definition,
      ...getLifePathGuidance(
        definition.serviceId, definition.categoryId,
        definition.operation, definition.title
      ),
      completion: "not_verified" as const,
      requiresUserConfirmation: true as const,
    });
  });

  return Object.freeze({
    schemaVersion: 1 as const,
    catalogVersion: "prototype-v1" as const,
    journeyId,
    status: journeyId === "unknown" ? "needs_clarification" as const :
      "proposed" as const,
    steps: Object.freeze(steps),
    prototype: true as const,
    statutoryRequirementsVerified: false as const,
    manualVerificationRequired: true as const,
    officialApprovalGranted: false as const,
    officialIssuanceAllowed: false as const,
    automaticallyExecuted: false as const,
    requiresUserConfirmation: true as const,
    localizedDisclaimer: LIFE_PATH_LOCALIZED_DISCLAIMER,
    localizedClarification: journeyId === "unknown" ?
      LIFE_PATH_LOCALIZED_CLARIFICATION : null,
    translationStatus: "draft_pending_review" as const,
    disclaimer: "Suggested prototype pathway, not legal requirements. " +
      "Confirm the sequence and requirements with the issuing authority.",
  });
};
