import {HttpsError} from "firebase-functions/v2/https";
import {types} from "node:util";
import {
  isServiceOperationAllowed,
} from "../registry/serviceSafetyPolicy";
import {
  isDocumentUuid,
} from "../storage/documentStorageValidation";
import {
  readExactReviewRecord,
} from "../reviews/reviewValidation";

export const DEMO_OFFICE_ID =
  "demo_immigration_office";

export const APPOINTMENT_SERVICE =
  "passport_service";

export const APPOINTMENT_CATEGORY =
  "new_passport";

export const APPOINTMENT_DEPARTMENT =
  "department_immigration_emigration";

export const SLOT_CAPACITY = 4;
export const SLOT_DURATION_MINUTES = 30;
export const BOOKING_HORIZON_DAYS = 7;

const HOUR_MS = 3600000;
const DAY_MS = 24 * HOUR_MS;
const COLOMBO_OFFSET_MS = 5.5 * HOUR_MS;

const MAX_TICKET_NUMBER = 1000000;

export interface DemoAppointmentSlot {
  readonly slotId: string;
  readonly officeId: typeof DEMO_OFFICE_ID;
  readonly serviceId: typeof APPOINTMENT_SERVICE;
  readonly categoryId: typeof APPOINTMENT_CATEGORY;
  readonly departmentId: typeof APPOINTMENT_DEPARTMENT;
  readonly startsAtMs: number;
  readonly endsAtMs: number;
  readonly capacity: number;
  readonly prototype: true;
  readonly manualVerificationRequired: true;
}

export interface AppointmentTicket {
  readonly reservationId: string;
  readonly ticketNumber: number;
}

export interface AppointmentSlotState {
  readonly schemaVersion: 1;
  readonly slotId: string;
  readonly nextTicketNumber: number;
  readonly tickets: readonly AppointmentTicket[];
}

const invalid = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid appointment request."
  );
};

const unavailable = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Demo appointment is unavailable."
  );
};

const corrupted = (): never => {
  throw new HttpsError(
    "data-loss",
    "Appointment capacity verification failed."
  );
};

const requirePolicy = (): void => {
  if (!isServiceOperationAllowed(
    APPOINTMENT_SERVICE,
    APPOINTMENT_CATEGORY,
    "request_demo_appointment"
  )) {
    throw new HttpsError(
      "permission-denied",
      "Appointment operation is not permitted."
    );
  }
};

const validClock = (value: number): boolean =>
  Number.isSafeInteger(value) &&
  value >= Date.UTC(2020, 0, 1) &&
  value < Date.UTC(2100, 0, 1);

export const listDemoAppointmentSlots = (
  nowMs = Date.now()
): readonly DemoAppointmentSlot[] => {
  requirePolicy();

  if (!validClock(nowMs)) {
    return invalid();
  }

  // Sri Lanka uses UTC+05:30.
  // No dependence on the machine's local time zone.

  const local = new Date(nowMs + COLOMBO_OFFSET_MS);

  const localMidnight = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate()
  );

  const slots: DemoAppointmentSlot[] = [];

  for (
    let day = 0;
    day < BOOKING_HORIZON_DAYS;
    day++
  ) {
    const dateMs = localMidnight + day * DAY_MS;
    const weekday = new Date(dateMs).getUTCDay();

    // Synthetic weekday schedule, not actual office hours.
    if (weekday === 0 || weekday === 6) {
      continue;
    }

    for (const hour of [9, 10, 11]) {
      const startsAtMs =
        dateMs + hour * HOUR_MS - COLOMBO_OFFSET_MS;

      if (startsAtMs <= nowMs) {
        continue;
      }

      slots.push(Object.freeze({
        slotId: "demo-passport-" + startsAtMs,
        officeId: DEMO_OFFICE_ID,
        serviceId: APPOINTMENT_SERVICE,
        categoryId: APPOINTMENT_CATEGORY,
        departmentId: APPOINTMENT_DEPARTMENT,
        startsAtMs,
        endsAtMs: startsAtMs +
          SLOT_DURATION_MINUTES * 60000,
        capacity: SLOT_CAPACITY,
        prototype: true as const,
        manualVerificationRequired: true as const,
      }));
    }
  }

  return Object.freeze(slots);
};

export const resolveDemoAppointmentSlot = (
  slotId: unknown,
  nowMs = Date.now()
): DemoAppointmentSlot => {
  if (
    typeof slotId !== "string" ||
    slotId.length > 48
  ) {
    return invalid();
  }

  const slot = listDemoAppointmentSlots(nowMs)
    .find((entry) => entry.slotId === slotId);

  if (!slot) {
    return unavailable();
  }

  return slot;
};

const makeState = (
  slotId: string,
  nextTicketNumber: number,
  tickets: readonly AppointmentTicket[]
): AppointmentSlotState => Object.freeze({
  schemaVersion: 1 as const,
  slotId,
  nextTicketNumber,
  tickets: Object.freeze([...tickets]),
});

const readState = (
  slot: DemoAppointmentSlot,
  input: unknown
): AppointmentSlotState => {
  // Null means the slot has not yet been reserved.
  if (input === null) {
    return makeState(slot.slotId, 1, []);
  }

  const record = readExactReviewRecord(
    input,
    [
      "schemaVersion",
      "slotId",
      "nextTicketNumber",
      "tickets",
    ]
  );

  if (
    !record ||
    record.schemaVersion !== 1 ||
    record.slotId !== slot.slotId ||
    typeof record.nextTicketNumber !== "number" ||
    !Number.isSafeInteger(record.nextTicketNumber) ||
    record.nextTicketNumber < 1 ||
    record.nextTicketNumber > MAX_TICKET_NUMBER + 1 ||
    !Array.isArray(record.tickets) ||
    types.isProxy(record.tickets) ||
    record.tickets.length > slot.capacity
  ) {
    return corrupted();
  }

  const items = record.tickets;

  if (
    Reflect.ownKeys(items).length !== items.length + 1
  ) {
    return corrupted();
  }

  const tickets: AppointmentTicket[] = [];
  const identifiers = new Set<string>();
  const numbers = new Set<number>();

  for (let index = 0; index < items.length; index++) {
    const descriptor =
      Object.getOwnPropertyDescriptor(items, String(index));

    if (
      !descriptor ||
      !Object.prototype.hasOwnProperty.call(
        descriptor,
        "value"
      )
    ) {
      return corrupted();
    }

    const entry = readExactReviewRecord(
      descriptor.value,
      ["reservationId", "ticketNumber"]
    );

    if (
      !entry ||
      !isDocumentUuid(entry.reservationId) ||
      typeof entry.ticketNumber !== "number" ||
      !Number.isSafeInteger(entry.ticketNumber) ||
      entry.ticketNumber < 1 ||
      entry.ticketNumber >= record.nextTicketNumber ||
      identifiers.has(entry.reservationId) ||
      numbers.has(entry.ticketNumber)
    ) {
      return corrupted();
    }

    identifiers.add(entry.reservationId);
    numbers.add(entry.ticketNumber);

    tickets.push(Object.freeze({
      reservationId: entry.reservationId,
      ticketNumber: entry.ticketNumber,
    }));
  }

  return makeState(
    slot.slotId,
    record.nextTicketNumber,
    tickets
  );
};

export const getRemainingAppointmentCapacity = (
  slotId: unknown,
  state: unknown,
  nowMs = Date.now()
): number => {
  const slot = resolveDemoAppointmentSlot(
    slotId,
    nowMs
  );

  return slot.capacity - readState(slot, state)
    .tickets.length;
};

export const reserveAppointmentCapacity = (
  slotId: unknown,
  previous: unknown,
  reservationId: unknown,
  nowMs = Date.now()
) => {
  if (!isDocumentUuid(reservationId)) {
    return invalid();
  }

  const slot = resolveDemoAppointmentSlot(
    slotId,
    nowMs
  );

  const state = readState(slot, previous);

  const existing = state.tickets.find((entry) =>
    entry.reservationId === reservationId
  );

  if (existing) {
    return Object.freeze({
      state,
      ticket: existing,
    });
  }

  if (
    state.tickets.length >= slot.capacity ||
    state.nextTicketNumber > MAX_TICKET_NUMBER
  ) {
    throw new HttpsError(
      "resource-exhausted",
      "Demo appointment capacity is exhausted."
    );
  }

  const ticket = Object.freeze({
    reservationId,
    ticketNumber: state.nextTicketNumber,
  });

  return Object.freeze({
    state: makeState(
      slot.slotId,
      state.nextTicketNumber + 1,
      [...state.tickets, ticket]
    ),
    ticket,
  });
};

export const releaseAppointmentCapacity = (
  slotId: unknown,
  previous: unknown,
  reservationId: unknown,
  nowMs = Date.now()
): AppointmentSlotState => {
  if (!isDocumentUuid(reservationId)) {
    return invalid();
  }

  const slot = resolveDemoAppointmentSlot(
    slotId,
    nowMs
  );

  const state = readState(slot, previous);

  const remaining = state.tickets.filter((entry) =>
    entry.reservationId !== reservationId
  );

  if (remaining.length === state.tickets.length) {
    return unavailable();
  }

  // Cancelled ticket numbers are never reassigned.
  return makeState(
    slot.slotId,
    state.nextTicketNumber,
    remaining
  );
};
