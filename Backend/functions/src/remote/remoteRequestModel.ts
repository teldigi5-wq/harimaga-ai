import {HttpsError} from "firebase-functions/v2/https";
import {randomUUID} from "node:crypto";

export const remoteServices = Object.freeze([
  "birth-certificate", "marriage-certificate",
  "death-certificate", "land-deed-copy",
  "police-clearance", "tin-registration", "vehicle-revenue-licence",
  "income-certificate", "trade-licence",
] as const);
export type RemoteService = typeof remoteServices[number];
type Action = "status" | "submit" | "cancel";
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
}
export interface RemoteRecord {
  reference: string;
  service: RemoteService;
  kind: CopyKind;
  copies: number;
  status: "received" | "demo_completed" | "cancelled";
  prototype: true;
}
const invalid = (): never => {
  throw new HttpsError("invalid-argument", "Invalid demo request.");
};
export function parseRemoteInput(raw: unknown): RemoteInput {
  if (!raw || typeof raw !== "object" ||
      Object.getPrototypeOf(raw) !== Object.prototype) return invalid();
  const v = raw as Record<string, unknown>;
  const service = v.service as RemoteService;
  const action = v.action as Action;
  if (!remoteServices.includes(service) ||
      !["status", "submit", "cancel"].includes(action)) {
    return invalid();
  }
  const keys = Reflect.ownKeys(v);
  if (action !== "submit") {
    if (keys.length !== 2) return invalid();
    return {service, action};
  }
  if (keys.length !== 5 || v.ack !== true ||
      !Number.isInteger(v.copies) ||
      ![1, 2, 3].includes(v.copies as number)) return invalid();
  const kind = v.kind as CopyKind;
  const singleKind = singleRequestKinds[service];
  const allowedKinds = singleKind ? [singleKind] :
    service === "land-deed-copy" ? ["deed", "extract"] : ["certificate"];
  if (!allowedKinds.includes(kind) || (singleKind && v.copies !== 1)) {
    return invalid();
  }
  return {service, action, kind, copies: v.copies as number};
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
      Object.keys(v).length !== 6 ||
      v.service !== service || v.prototype !== true ||
      typeof v.reference !== "string" ||
      !/^DEMO-[a-f0-9-]{36}$/.test(v.reference) ||
      !["received", "demo_completed", "cancelled"].includes(v.status)) {
    throw new HttpsError("data-loss", "Demo record invalid.");
  }
  parseRemoteInput({service, action: "submit",
    kind: v.kind, copies: v.copies, ack: true});
  return v;
}

export function advanceRemoteRequest(
  input: RemoteInput, previous: RemoteRecord | null
): RemoteRecord | null {
  if (input.action === "status") return previous;
  if (input.action === "submit") {
    if (previous) {
      if (previous.kind !== input.kind ||
          previous.copies !== input.copies) {
        throw new HttpsError("already-exists", "Demo request exists.");
      }
      return previous;
    }
    return {reference: "DEMO-" + randomUUID(), service: input.service,
      kind: input.kind as CopyKind, copies: input.copies as number,
      status: "received", prototype: true};
  }
  if (!previous) throw new HttpsError("not-found", "No demo request.");
  const status = "cancelled" as const;
  if (previous.status === status) return previous;
  if (previous.status !== "received") {
    throw new HttpsError("failed-precondition", "Demo request closed.");
  }
  return {...previous, status};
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

export function parseOfficerRemoteInput(raw: unknown):
  {action: "officer_list"} |
  {action: "officer_complete"; reference: string; checks: string[]} | null {
  if (!raw || typeof raw !== "object" ||
      Object.getPrototypeOf(raw) !== Object.prototype) return null;
  const v = raw as Record<string, unknown>;
  if (v.action !== "officer_list" && v.action !== "officer_complete") {
    return null;
  }
  if (v.action === "officer_list" && Reflect.ownKeys(v).length === 1) {
    return {action: "officer_list"};
  }
  if (v.action === "officer_complete" && Reflect.ownKeys(v).length === 4 &&
      v.ack === true && typeof v.reference === "string" &&
      /^DEMO-[a-f0-9-]{36}$/.test(v.reference) &&
      Array.isArray(v.checks) && v.checks.length === 3 &&
      Array.from(v.checks).every((check) =>
        typeof check === "string" && check.length > 0 && check.length <= 128
      )) {
    return {action: "officer_complete", reference: v.reference,
      checks: [...v.checks]};
  }
  return invalid();
}

export function completeRemoteReview(
  record: RemoteRecord, department: string, checks: readonly string[]
): RemoteRecord {
  if (remoteDepartments[record.service] !== department) {
    throw new HttpsError("permission-denied", "Department access denied.");
  }
  if (record.status !== "received") {
    throw new HttpsError("failed-precondition", "Demo request closed.");
  }
  const required = remoteReviewChecks[record.service];
  if (!Array.isArray(checks) || checks.length !== required.length ||
      !required.every((check, index) => checks[index] === check)) {
    throw new HttpsError("failed-precondition", "Review checks incomplete.");
  }
  return {...record, status: "demo_completed"};
}
