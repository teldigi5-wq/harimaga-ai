import {HttpsError} from "firebase-functions/v2/https";
import {types} from "node:util";
import {
  getRemainingAppointmentCapacity,
  resolveDemoAppointmentSlot,
} from "./appointmentEngine";
import type {AppointmentSlotState} from "./appointmentEngine";
import {readExactReviewRecord} from "../reviews/reviewValidation";

export interface DemoQueueState {
  readonly schemaVersion: 1;
  readonly slotId: string;
  readonly revision: number;
  readonly ticketNumbers: readonly number[];
}

const invalid = (): never => {
  throw new HttpsError("invalid-argument", "Invalid queue request.");
};

const unavailable = (): never => {
  throw new HttpsError("failed-precondition", "Demo queue unavailable.");
};

const corrupted = (): never => {
  throw new HttpsError("data-loss", "Queue integrity check failed.");
};

export const resolveQueueSlot = (
  slotId: unknown,
  nowMs: number
) => {
  if (
    typeof slotId !== "string" ||
    !Number.isSafeInteger(nowMs) ||
    nowMs < Date.UTC(2020, 0, 1) ||
    nowMs >= Date.UTC(2100, 0, 1)
  ) {
    return invalid();
  }

  const match = /^demo-passport-([0-9]{13})$/.exec(slotId);

  if (!match || match[0] !== slotId) {
    return invalid();
  }

  const start = Number(match[1]);
  const slot = resolveDemoAppointmentSlot(
    slotId,
    Math.min(nowMs, start - 1)
  );

  if (nowMs >= slot.endsAtMs) {
    return unavailable();
  }

  return slot;
};

export const parseQueueRequest = (input: unknown) => {
  const record = readExactReviewRecord(input, ["slotId"]);

  if (
    !record ||
    typeof record.slotId !== "string" ||
    !/^demo-passport-[0-9]{13}$/.test(record.slotId) ||
    record.slotId.length !== 27
  ) {
    return invalid();
  }

  return Object.freeze({slotId: record.slotId});
};

export const parseAdvanceQueueRequest = (input: unknown) => {
  const record = readExactReviewRecord(input, [
    "slotId", "expectedRevision",
  ]);

  if (
    !record ||
    typeof record.expectedRevision !== "number" ||
    !Number.isSafeInteger(record.expectedRevision) ||
    record.expectedRevision < 0 ||
    record.expectedRevision > 4
  ) {
    return invalid();
  }

  const slot = parseQueueRequest({slotId: record.slotId});

  return Object.freeze({
    ...slot,
    expectedRevision: record.expectedRevision,
  });
};

export const buildQueueSnapshot = (
  slotId: string,
  capacityState: unknown,
  queueState: unknown,
  nowMs: number
) => {
  const slot = resolveQueueSlot(slotId, nowMs);

  // Reuse the validated capacity contract even during a live slot.
  getRemainingAppointmentCapacity(
    slotId,
    capacityState,
    Math.min(nowMs, slot.startsAtMs - 1)
  );

  const capacity = capacityState as AppointmentSlotState | null;
  const numbers = (capacity?.tickets ?? [])
    .map((ticket) => ticket.ticketNumber)
    .sort((a, b) => a - b);

  let revision = 0;
  const scheduled = nowMs < slot.startsAtMs;

  if (queueState !== null) {
    const record = readExactReviewRecord(queueState, [
      "schemaVersion", "slotId", "revision", "ticketNumbers",
    ]);

    if (
      scheduled ||
      !record ||
      record.schemaVersion !== 1 ||
      record.slotId !== slotId ||
      typeof record.revision !== "number" ||
      !Number.isSafeInteger(record.revision) ||
      record.revision < 1 ||
      record.revision > numbers.length ||
      !Array.isArray(record.ticketNumbers) ||
      types.isProxy(record.ticketNumbers) ||
      record.ticketNumbers.length !== numbers.length ||
      Reflect.ownKeys(record.ticketNumbers).length !== numbers.length + 1
    ) {
      return corrupted();
    }

    for (const [index, number] of numbers.entries()) {
      const descriptor = Object.getOwnPropertyDescriptor(
        record.ticketNumbers,
        String(index)
      );

      if (!descriptor || descriptor.value !== number) {
        return corrupted();
      }
    }

    revision = record.revision;
  }

  return Object.freeze({
    schemaVersion: 1 as const,
    slotId,
    startsAtMs: slot.startsAtMs,
    endsAtMs: slot.endsAtMs,
    phase: scheduled ? "scheduled" as const : "open" as const,
    revision,
    ticketNumbers: Object.freeze(numbers),
    nowCallingTicketNumber: numbers[revision - 1] ?? null,
    remainingToCall: numbers.length - revision,
    prototype: true as const,
    manualVerificationRequired: true as const,
    officialApprovalGranted: false as const,
    disclaimer: "Counter calls do not establish inspection or approval.",
  });
};

export const advanceDemoQueue = (
  slotId: string,
  capacityState: unknown,
  queueState: unknown,
  expectedRevision: number,
  nowMs: number
) => {
  const current = buildQueueSnapshot(
    slotId, capacityState, queueState, nowMs
  );

  if (
    current.phase !== "open" ||
    current.revision !== expectedRevision ||
    current.remainingToCall === 0
  ) {
    return unavailable();
  }

  const state: DemoQueueState = Object.freeze({
    schemaVersion: 1,
    slotId,
    revision: current.revision + 1,
    ticketNumbers: current.ticketNumbers,
  });

  return Object.freeze({
    state,
    snapshot: buildQueueSnapshot(
      slotId, capacityState, state, nowMs
    ),
  });
};

export const projectCitizenQueue = (
  snapshot: ReturnType<typeof buildQueueSnapshot>,
  ticketNumber: number
) => {
  const index = snapshot.ticketNumbers.indexOf(ticketNumber);

  if (index < 0) {
    return corrupted();
  }

  const status = snapshot.phase === "scheduled" ? "scheduled" :
    index === snapshot.revision - 1 ? "called" :
      index < snapshot.revision - 1 ? "previously_called" : "waiting";

  // A fixed planning assumption, not a measured waiting time.
  const ahead = index - snapshot.revision +
    (snapshot.revision > 0 ? 1 : 0);

  return Object.freeze({
    schemaVersion: 1 as const,
    slotId: snapshot.slotId,
    startsAtMs: snapshot.startsAtMs,
    endsAtMs: snapshot.endsAtMs,
    ticketNumber,
    status,
    nowCallingTicketNumber: snapshot.nowCallingTicketNumber,
    ticketsAhead: status === "waiting" ? ahead : null,
    nominalMinutesUntilCall: status === "waiting" ? ahead * 8 : null,
    estimateBasis: "demo_fixed_8_minutes_per_preceding_ticket" as const,
    prototype: true as const,
    manualVerificationRequired: true as const,
    officialApprovalGranted: false as const,
    disclaimer: "Demo estimate only. A call is not an official inspection.",
  });
};
