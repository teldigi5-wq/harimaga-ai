import {HttpsError} from "firebase-functions/v2/https";
import {randomUUID} from "node:crypto";

export const remoteServices = Object.freeze([
  "birth-certificate", "marriage-certificate",
  "death-certificate", "land-deed-copy",
  "police-clearance", "tin-registration", "vehicle-revenue-licence",
] as const);
export type RemoteService = typeof remoteServices[number];
type Action = "status" | "submit" | "complete_demo" | "cancel";
type CopyKind = "certificate" | "deed" | "extract" |
  "clearance" | "tax_registration" | "revenue_renewal";
const singleRequestKinds: Partial<Record<RemoteService, CopyKind>> = {
  "police-clearance": "clearance",
  "tin-registration": "tax_registration",
  "vehicle-revenue-licence": "revenue_renewal",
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
      !["status", "submit", "complete_demo", "cancel"].includes(action)) {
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
  const status = input.action === "cancel" ? "cancelled" : "demo_completed";
  if (previous.status === status) return previous;
  if (previous.status !== "received") {
    throw new HttpsError("failed-precondition", "Demo request closed.");
  }
  return {...previous, status};
}
