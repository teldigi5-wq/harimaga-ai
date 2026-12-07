import {HttpsError} from "firebase-functions/v2/https";
import {randomUUID} from "node:crypto";

export const remoteServices = Object.freeze([
  "birth-certificate", "marriage-certificate",
  "death-certificate", "land-deed-copy",
  "police-clearance", "tin-registration", "vehicle-revenue-licence",
  "income-certificate", "trade-licence",
] as const);
export type RemoteService = typeof remoteServices[number];
const recordPrefixes: Readonly<Record<RemoteService, string>> = Object.freeze({
  "birth-certificate": "BIRTH",
  "marriage-certificate": "MARRIAGE",
  "death-certificate": "DEATH",
  "land-deed-copy": "LAND",
  "police-clearance": "POLICE",
  "tin-registration": "TIN",
  "vehicle-revenue-licence": "VEHICLE",
  "income-certificate": "INCOME",
  "trade-licence": "TRADE",
});
type Delivery = "post" | "collect" | "digital_followup";
export function demoRecordChoices(service: RemoteService): readonly string[] {
  const prefix = "SAMPLE-" + recordPrefixes[service];
  return [prefix + "-01", prefix + "-02"];
}
export function demoEvidenceIds(record: RemoteRecord): readonly string[] {
  if (!demoRecordChoices(record.service).includes(record.sampleRecord)) {
    return invalid();
  }
  return [record.sampleRecord + "-A", record.sampleRecord + "-B"];
}
export function demoDeliveryChoices(service: RemoteService):
  readonly Delivery[] {
  return ["birth-certificate", "marriage-certificate", "death-certificate",
    "land-deed-copy"].includes(service) ?
    ["post", "collect"] : ["digital_followup"];
}
type Action = "status" | "submit" | "cancel" | "resubmit";
type CopyKind = "certificate" | "deed" | "extract" |
  "clearance" | "tax_registration" | "revenue_renewal" |
  "income_precheck" | "trade_precheck";
const singleRequestKinds: Partial<Record<RemoteService, CopyKind>> = {
  "police-clearance": "clearance",
  "tin-registration": "tax_registration",
  "vehicle-revenue-licence": "revenue_renewal",
  "income-certificate": "income_precheck",
  "trade-licence": "trade_precheck",
};
export interface RemoteInput {
  service: RemoteService;
  action: Action;
  kind?: CopyKind;
  copies?: number;
  revision?: number;
  sampleRecord?: string;
  delivery?: Delivery;
}
export interface RemoteRecord {
  reference: string;
  service: RemoteService;
  kind: CopyKind;
  copies: number;
  sampleRecord: string;
  delivery: Delivery;
  status: "received" | "in_review" | "correction_requested" |
    "awaiting_payment" | "demo_completed" | "cancelled";
  revision: number;
  prototype: true;
}
const invalid = (): never => {
  throw new HttpsError("invalid-argument", "Invalid demo request.");
};
function validRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) &&
    value >= 0 && value <= 100;
}

export function parseRemoteInput(raw: unknown): RemoteInput {
  if (!raw || typeof raw !== "object" ||
      Object.getPrototypeOf(raw) !== Object.prototype) return invalid();
  const v = raw as Record<string, unknown>;
  const service = v.service as RemoteService;
  const action = v.action as Action;
  if (!remoteServices.includes(service) ||
      !["status", "submit", "cancel", "resubmit"].includes(action)) {
    return invalid();
  }
  const keys = Reflect.ownKeys(v);
  if (action !== "submit" && action !== "resubmit") {
    if (keys.length !== 2) return invalid();
    return {service, action};
  }
  if (keys.length !== (action === "resubmit" ? 8 : 7) ||
      typeof v.sampleRecord !== "string" ||
      !demoRecordChoices(service).includes(v.sampleRecord) ||
      !demoDeliveryChoices(service).includes(v.delivery as Delivery) ||
      (action === "resubmit" && !validRevision(v.revision)) ||
      v.ack !== true ||
      !Number.isInteger(v.copies) ||
      ![1, 2, 3].includes(v.copies as number)) return invalid();
  const kind = v.kind as CopyKind;
  const singleKind = singleRequestKinds[service];
  const allowedKinds = singleKind ? [singleKind] :
    service === "land-deed-copy" ? ["deed", "extract"] : ["certificate"];
  if (!allowedKinds.includes(kind) || (singleKind && v.copies !== 1)) {
    return invalid();
  }
  return {service, action, kind, copies: v.copies as number,
    sampleRecord: v.sampleRecord, delivery: v.delivery as Delivery,
    ...(action === "resubmit" ? {revision: v.revision as number} : {})};
}

export function isRemoteListRequest(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" ||
      Object.getPrototypeOf(raw) !== Object.prototype) return false;
  const value = raw as Record<string, unknown>;
  return Reflect.ownKeys(value).length === 1 && value.action === "list";
}

export function validateRemoteRecord(
  raw: unknown, service: RemoteService
): RemoteRecord {
  const v = raw as RemoteRecord;
  if (!v || typeof v !== "object" ||
      Object.getPrototypeOf(v) !== Object.prototype ||
      Object.keys(v).length !== 9 || !validRevision(v.revision) ||
      v.service !== service || v.prototype !== true ||
      typeof v.reference !== "string" ||
      !/^DEMO-[a-f0-9-]{36}$/.test(v.reference) ||
      !["received", "in_review", "correction_requested",
        "awaiting_payment", "demo_completed", "cancelled"].includes(v.status) ||
      (v.status === "awaiting_payment" && !hasDemoFee(service))) {
    throw new HttpsError("data-loss", "Demo record invalid.");
  }
  parseRemoteInput({service, action: "submit",
    kind: v.kind, copies: v.copies, sampleRecord: v.sampleRecord,
    delivery: v.delivery, ack: true});
  return v;
}

export function advanceRemoteRequest(
  input: RemoteInput, previous: RemoteRecord | null
): RemoteRecord | null {
  if (input.action === "status") return previous;
  if (input.action === "resubmit") {
    if (!previous || previous.status !== "correction_requested" ||
        previous.revision !== input.revision) {
      throw new HttpsError("failed-precondition", "Refresh demo request.");
    }
    return {...previous, kind: input.kind as CopyKind,
      copies: input.copies as number, status: "received",
      sampleRecord: input.sampleRecord as string,
      delivery: input.delivery as Delivery,
      revision: nextRevision(previous)};
  }
  if (input.action === "submit") {
    if (previous) {
      if (previous.kind !== input.kind ||
          previous.copies !== input.copies ||
          previous.sampleRecord !== input.sampleRecord ||
          previous.delivery !== input.delivery) {
        throw new HttpsError("already-exists", "Demo request exists.");
      }
      return previous;
    }
    return {reference: "DEMO-" + randomUUID(), service: input.service,
      kind: input.kind as CopyKind, copies: input.copies as number,
      sampleRecord: input.sampleRecord as string,
      delivery: input.delivery as Delivery,
      status: "received", revision: 0, prototype: true};
  }
  if (!previous) throw new HttpsError("not-found", "No demo request.");
  const status = "cancelled" as const;
  if (previous.status === status) return previous;
  if (!["received", "in_review", "correction_requested"].includes(
    previous.status
  )) {
    throw new HttpsError("failed-precondition", "Demo request closed.");
  }
  return {...previous, status, revision: nextRevision(previous)};
}

export const remoteDepartments: Readonly<Record<RemoteService, string>> =
  Object.freeze({
    "birth-certificate": "department_registrar_general",
    "marriage-certificate": "department_registrar_general",
    "death-certificate": "department_registrar_general",
    "land-deed-copy": "department_registrar_general",
    "police-clearance": "department_police",
    "tin-registration": "department_inland_revenue",
    "vehicle-revenue-licence": "department_provincial_revenue",
    "income-certificate": "department_divisional_secretariat",
    "trade-licence": "department_local_government",
  });

// These are fictional review acknowledgements, not verified official evidence.
export const remoteReviewChecks:
  Readonly<Record<RemoteService, readonly string[]>> = Object.freeze({
    "birth-certificate": Object.freeze([
      "Check fictional birth registration reference",
      "Review sample copy count and payment instructions",
      "Explain postal delivery or registrar collection",
    ]),
    "marriage-certificate": Object.freeze([
      "Check fictional marriage registration reference",
      "Review sample copy count and payment instructions",
      "Explain postal delivery or registrar collection",
    ]),
    "death-certificate": Object.freeze([
      "Check fictional death registration reference",
      "Review sample copy count and payment instructions",
      "Explain postal delivery or registrar collection",
    ]),
    "land-deed-copy": Object.freeze([
      "Check fictional registry reference and deed or extract type",
      "Review sample copy count and payment instructions",
      "Explain speed post or land registry collection",
    ]),
    "police-clearance": Object.freeze([
      "Check fictional clearance application category",
      "Review sample police report verification requirements",
      "Explain official payment and clearance tracking",
    ]),
    "tin-registration": Object.freeze([
      "Check fictional taxpayer registration category",
      "Review sample supporting evidence requirements",
      "Explain IRD confirmation and official registration",
    ]),
    "vehicle-revenue-licence": Object.freeze([
      "Check fictional vehicle and insurance requirements",
      "Review emissions and fitness requirements where applicable",
      "Explain provincial renewal and official fee instructions",
    ]),
    "income-certificate": Object.freeze([
      "Confirm sample purpose and relevant divisional secretariat",
      "Review possible evidence with local requirements unconfirmed",
      "Explain mandatory authority review; no income certificate issued",
    ]),
    "trade-licence": Object.freeze([
      "Confirm sample trade category and responsible council",
      "Review supporting records and applicable inspections",
      "Explain council review and official fees; no licence issued",
    ]),
  });

function nextRevision(record: RemoteRecord): number {
  if (record.revision >= 100) {
    throw new HttpsError("resource-exhausted", "Demo revision limit.");
  }
  return record.revision + 1;
}

export function parseOfficerRemoteInput(raw: unknown):
  {action: "officer_list"} |
  {action: "officer_start" | "officer_correct"; reference: string;
    revision: number} |
  {action: "officer_complete"; reference: string; revision: number;
    checks: string[]} | null {
  if (!raw || typeof raw !== "object" ||
      Object.getPrototypeOf(raw) !== Object.prototype) return null;
  const v = raw as Record<string, unknown>;
  if (!["officer_list", "officer_start", "officer_correct",
    "officer_complete"].includes(v.action as string)) {
    return null;
  }
  if (v.action === "officer_list" && Reflect.ownKeys(v).length === 1) {
    return {action: "officer_list"};
  }
  if (v.ack !== true || typeof v.reference !== "string" ||
      !/^DEMO-[a-f0-9-]{36}$/.test(v.reference) ||
      !validRevision(v.revision)) return invalid();
  if ((v.action === "officer_start" || v.action === "officer_correct") &&
      Reflect.ownKeys(v).length === 4) {
    return {action: v.action, reference: v.reference, revision: v.revision};
  }
  if (v.action === "officer_complete" && Reflect.ownKeys(v).length === 5 &&
      Array.isArray(v.checks) && v.checks.length === 3 &&
      Array.from(v.checks).every((check) =>
        typeof check === "string" && check.length > 0 && check.length <= 128
      )) {
    return {action: "officer_complete", reference: v.reference,
      revision: v.revision, checks: [...v.checks]};
  }
  return invalid();
}

export function completeRemoteReview(
  record: RemoteRecord, department: string, checks: readonly string[],
  revision: number
): RemoteRecord {
  requireReviewRevision(record, department, revision);
  if (record.status !== "in_review") {
    throw new HttpsError("failed-precondition", "Start review first.");
  }
  const required = remoteReviewChecks[record.service];
  if (!Array.isArray(checks) || checks.length !== required.length ||
      !required.every((check, index) => checks[index] === check)) {
    throw new HttpsError("failed-precondition", "Review checks incomplete.");
  }
  return {...record, status: hasDemoFee(record.service) ?
    "awaiting_payment" : "demo_completed", revision: nextRevision(record)};
}

function requireReviewRevision(
  record: RemoteRecord, department: string, revision: number
): void {
  if (remoteDepartments[record.service] !== department) {
    throw new HttpsError("permission-denied", "Department access denied.");
  }
  if (record.revision !== revision) {
    throw new HttpsError("failed-precondition", "Refresh demo request.");
  }
}

export function transitionRemoteReview(
  record: RemoteRecord, department: string, revision: number,
  action: "officer_start" | "officer_correct"
): RemoteRecord {
  requireReviewRevision(record, department, revision);
  if (action === "officer_start" && record.status === "received") {
    return {...record, status: "in_review", revision: nextRevision(record)};
  }
  if (action === "officer_correct" && record.status === "in_review") {
    return {...record, status: "correction_requested",
      revision: nextRevision(record)};
  }
  throw new HttpsError("failed-precondition", "Invalid review transition.");
}

export const demoPaymentServices = Object.freeze([
  "traffic-fines", "assessment-tax",
] as const);
export const demoFeeServices = Object.freeze([
  "birth-certificate", "marriage-certificate", "death-certificate",
  "land-deed-copy", "police-clearance", "vehicle-revenue-licence",
] as const);
type FeeService = typeof demoFeeServices[number];
export const allDemoPaymentServices = Object.freeze([
  ...demoPaymentServices, ...demoFeeServices,
]);
export type DemoPaymentService = typeof allDemoPaymentServices[number];
const feeAmounts: Readonly<Record<FeeService, number>> = Object.freeze({
  "birth-certificate": 200,
  "marriage-certificate": 200,
  "death-certificate": 200,
  "land-deed-copy": 300,
  "police-clearance": 1000,
  "vehicle-revenue-licence": 1500,
});
export function hasDemoFee(service: string): service is FeeService {
  return demoFeeServices.some((id) => id === service);
}
export function completeRemotePayment(record: RemoteRecord): RemoteRecord {
  if (!hasDemoFee(record.service) || record.status !== "awaiting_payment") {
    throw new HttpsError("failed-precondition", "No approved sample fee.");
  }
  return {...record, status: "demo_completed", revision: nextRevision(record)};
}

const demoBills = Object.freeze({
  "traffic-fines": Object.freeze({bill: "SAMPLE-FINE-001", amount: 2500}),
  "assessment-tax": Object.freeze({bill: "SAMPLE-TAX-001", amount: 1500}),
});
export interface DemoPayment {
  service: DemoPaymentService;
  bill: string;
  amount: number;
  currency: "LKR";
  status: "unpaid" | "demo_paid";
  receipt: string | null;
  authorization: string | null;
  paidAtMs: number | null;
  prototype: true;
}
export const demoCards = Object.freeze([
  "DEMO-CARD-APPROVE", "DEMO-CARD-DECLINE",
] as const);
type DemoCard = typeof demoCards[number];
type DemoPaymentInput = {action: "payment_list"} |
  {action: "payment_confirm"; service: DemoPaymentService; bill: string;
    card: DemoCard};

export function authorizeSandboxCard(card: unknown): string | null {
  if (!demoCards.some((value) => value === card)) return invalid();
  return card === "DEMO-CARD-DECLINE" ? null : "DEMO-AUTH-" + randomUUID();
}

export function parseDemoPaymentInput(raw: unknown): DemoPaymentInput | null {
  if (!raw || typeof raw !== "object" ||
      Object.getPrototypeOf(raw) !== Object.prototype) return null;
  const v = raw as Record<string, unknown>;
  if (v.action !== "payment_list" && v.action !== "payment_confirm") {
    return null;
  }
  if (v.action === "payment_list" && Reflect.ownKeys(v).length === 1) {
    return {action: "payment_list"};
  }
  const service = v.service as DemoPaymentService;
  if (v.action !== "payment_confirm" || Reflect.ownKeys(v).length !== 5 ||
      !demoCards.some((card) => card === v.card) ||
      !allDemoPaymentServices.includes(service) || v.ack !== true ||
      typeof v.bill !== "string" ||
      (hasDemoFee(service) ? !/^DEMO-[a-f0-9-]{36}$/.test(v.bill) :
        v.bill !== demoBills[service].bill)) return invalid();
  return {action: "payment_confirm", service, bill: v.bill as string,
    card: v.card as DemoCard};
}
export function demoPaymentBill(
  service: DemoPaymentService, record?: RemoteRecord
): DemoPayment {
  if (hasDemoFee(service)) {
    if (!record || record.service !== service ||
        !["awaiting_payment", "demo_completed"].includes(record.status)) {
      throw new HttpsError("failed-precondition", "No approved sample fee.");
    }
    return {service, bill: record.reference,
      amount: feeAmounts[service] * record.copies, currency: "LKR",
      status: "unpaid", receipt: null, authorization: null,
      paidAtMs: null, prototype: true};
  }
  return {service, ...demoBills[service], currency: "LKR",
    status: "unpaid", receipt: null, authorization: null,
    paidAtMs: null, prototype: true};
}
export function validateDemoPayment(
  raw: unknown, service: DemoPaymentService, record?: RemoteRecord
): DemoPayment {
  const v = raw as DemoPayment;
  const bill = demoPaymentBill(service, record);
  if (!v || typeof v !== "object" ||
      Object.getPrototypeOf(v) !== Object.prototype ||
      Object.keys(v).length !== 9 || v.service !== service ||
      v.bill !== bill.bill || v.amount !== bill.amount ||
      v.currency !== "LKR" || v.prototype !== true ||
      v.status !== "demo_paid" || typeof v.receipt !== "string" ||
      !/^DEMO-PAY-[a-f0-9-]{36}$/.test(v.receipt) ||
      typeof v.authorization !== "string" ||
      !/^DEMO-AUTH-[a-f0-9-]{36}$/.test(v.authorization) ||
      typeof v.paidAtMs !== "number" || !Number.isSafeInteger(v.paidAtMs) ||
      v.paidAtMs <= 0) {
    throw new HttpsError("data-loss", "Demo payment record invalid.");
  }
  return v;
}
export function settleDemoPayment(
  service: DemoPaymentService, previous: DemoPayment | null,
  card: DemoCard, record?: RemoteRecord
): DemoPayment | null {
  if (!demoCards.includes(card)) return invalid();
  if (previous) return validateDemoPayment(previous, service, record);
  const bill = demoPaymentBill(service, record);
  const authorization = authorizeSandboxCard(card);
  if (!authorization) return null;
  return {...bill, status: "demo_paid", authorization,
    receipt: "DEMO-PAY-" + randomUUID(), paidAtMs: Date.now()};
}
