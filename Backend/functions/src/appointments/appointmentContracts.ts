import {HttpsError} from "firebase-functions/v2/https";
import {
  isDocumentUuid,
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";
import {
  readExactReviewRecord,
} from "../reviews/reviewValidation";
import {
  resolveDemoAppointmentSlot,
} from "./appointmentEngine";

export interface AppointmentBooking {
  readonly schemaVersion: 1;
  readonly ownerUid: string;
  readonly reservationId: string;
  readonly applicationId: string;
  readonly idempotencyKey: string;
  readonly slotId: string;
  readonly startsAtMs: number;
  readonly endsAtMs: number;
  readonly ticketNumber: number;
  readonly bookedAtMs: number;
  readonly cancelledAtMs: number | null;
  readonly status: "reserved" | "cancelled";
  readonly prototype: true;
  readonly manualVerificationRequired: true;
}

const invalid = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid appointment request."
  );
};

const corrupted = (): never => {
  throw new HttpsError(
    "data-loss",
    "Appointment record verification failed."
  );
};

export const parseEmptyAppointmentRequest = (
  input: unknown
): void => {
  if (!readExactReviewRecord(input, [])) {
    return invalid();
  }
};

export const parseReservationRequest = (
  input: unknown
) => {
  const record = readExactReviewRecord(input, [
    "applicationId",
    "slotId",
    "idempotencyKey",
  ]);

  if (
    !record ||
    !isDocumentUuid(record.applicationId) ||
    !isDocumentUuid(record.idempotencyKey) ||
    typeof record.slotId !== "string" ||
    !/^demo-passport-[0-9]{13}$/.test(record.slotId)
  ) {
    return invalid();
  }

  return Object.freeze({
    applicationId: record.applicationId,
    slotId: record.slotId,
    idempotencyKey: record.idempotencyKey,
  });
};

export const parseCancellationRequest = (
  input: unknown
) => {
  const record = readExactReviewRecord(
    input,
    ["reservationId"]
  );

  if (
    !record ||
    !isDocumentUuid(record.reservationId)
  ) {
    return invalid();
  }

  return Object.freeze({
    reservationId: record.reservationId,
  });
};

const positiveInteger = (
  value: unknown
): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value > 0;

export const validateAppointmentBooking = (
  input: unknown,
  ownerUid: string,
  nowMs: number
): AppointmentBooking => {
  const record = readExactReviewRecord(input, [
    "schemaVersion",
    "ownerUid",
    "reservationId",
    "applicationId",
    "idempotencyKey",
    "slotId",
    "startsAtMs",
    "endsAtMs",
    "ticketNumber",
    "bookedAtMs",
    "cancelledAtMs",
    "status",
    "prototype",
    "manualVerificationRequired",
  ]);

  if (
    !record ||
    record.schemaVersion !== 1 ||
    !isDocumentOwnerUid(ownerUid) ||
    record.ownerUid !== ownerUid ||
    !isDocumentUuid(record.reservationId) ||
    !isDocumentUuid(record.applicationId) ||
    !isDocumentUuid(record.idempotencyKey) ||
    typeof record.slotId !== "string" ||
    !positiveInteger(record.startsAtMs) ||
    !positiveInteger(record.endsAtMs) ||
    !positiveInteger(record.ticketNumber) ||
    record.ticketNumber > 1000000 ||
    !positiveInteger(record.bookedAtMs) ||
    !positiveInteger(nowMs) ||
    record.bookedAtMs > nowMs ||
    record.bookedAtMs >= record.startsAtMs ||
    record.prototype !== true ||
    record.manualVerificationRequired !== true
  ) {
    return corrupted();
  }

  if (record.status === "reserved") {
    if (record.cancelledAtMs !== null) {
      return corrupted();
    }
  } else if (record.status === "cancelled") {
    if (
      !positiveInteger(record.cancelledAtMs) ||
      record.cancelledAtMs < record.bookedAtMs ||
      record.cancelledAtMs >= record.startsAtMs ||
      record.cancelledAtMs > nowMs
    ) {
      return corrupted();
    }
  } else {
    return corrupted();
  }

  try {
    const slot = resolveDemoAppointmentSlot(
      record.slotId,
      record.bookedAtMs
    );

    if (
      slot.startsAtMs !== record.startsAtMs ||
      slot.endsAtMs !== record.endsAtMs
    ) {
      return corrupted();
    }
  } catch {
    return corrupted();
  }

  return Object.freeze(
    record as unknown as AppointmentBooking
  );
};

export const projectAppointmentBooking = (
  record: AppointmentBooking,
  nowMs: number
) => Object.freeze({
  schemaVersion: 1 as const,
  reservationId: record.reservationId,
  applicationId: record.applicationId,
  slotId: record.slotId,
  startsAtMs: record.startsAtMs,
  endsAtMs: record.endsAtMs,
  ticketNumber: record.ticketNumber,
  bookedAtMs: record.bookedAtMs,
  cancelledAtMs: record.cancelledAtMs,
  status: record.status === "reserved" &&
    nowMs >= record.endsAtMs ?
    "expired" as const :
    record.status,
  prototype: true as const,
  manualVerificationRequired: true as const,
  officialApprovalGranted: false as const,
  disclaimer:
    "Demo appointment only. Official inspection remains required.",
});
