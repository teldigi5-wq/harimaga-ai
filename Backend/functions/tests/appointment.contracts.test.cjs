"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");

const {
  listDemoAppointmentSlots
} = require("../lib/appointments/appointmentEngine");

const {
  parseEmptyAppointmentRequest,
  parseReservationRequest,
  parseCancellationRequest,
  validateAppointmentBooking,
  projectAppointmentBooking
} = require("../lib/appointments/appointmentContracts");

const NOW = Date.UTC(2026, 10, 30, 0, 0);
const SLOT = listDemoAppointmentSlots(NOW)[0];
const OWNER = "synthetic-appointment-owner";

function booking() {
  return {
    schemaVersion: 1,
    ownerUid: OWNER,
    reservationId: randomUUID(),
    applicationId: randomUUID(),
    idempotencyKey: randomUUID(),
    slotId: SLOT.slotId,
    startsAtMs: SLOT.startsAtMs,
    endsAtMs: SLOT.endsAtMs,
    ticketNumber: 1,
    bookedAtMs: NOW,
    cancelledAtMs: null,
    status: "reserved",
    prototype: true,
    manualVerificationRequired: true
  };
}

function request() {
  return {
    applicationId: randomUUID(),
    slotId: SLOT.slotId,
    idempotencyKey: randomUUID()
  };
}

test("booking requests accept only the defined contract", () => {
  const input = request();
  const parsed = parseReservationRequest(input);

  assert.deepEqual(parsed, input);
  assert.ok(Object.isFrozen(parsed));
});

test("clients cannot select ownership capacity or approval", () => {
  for (const field of [
    "ownerUid",
    "departmentId",
    "ticketNumber",
    "capacity",
    "status",
    "officialApprovalGranted",
    "manualVerificationRequired"
  ]) {
    assert.throws(
      () => parseReservationRequest({
        ...request(),
        [field]: true
      }),
      {code: "invalid-argument"}
    );
  }
});

test("malformed identifiers and accessor properties fail", () => {
  for (const field of [
    "applicationId",
    "slotId",
    "idempotencyKey"
  ]) {
    assert.throws(
      () => parseReservationRequest({
        ...request(),
        [field]: "../invalid"
      }),
      {code: "invalid-argument"}
    );
  }

  const input = request();

  Object.defineProperty(input, "slotId", {
    get() {
      throw new Error("Must not execute");
    }
  });

  assert.throws(
    () => parseReservationRequest(input),
    {code: "invalid-argument"}
  );
});

test("list and cancellation requests reject extra fields", () => {
  assert.doesNotThrow(
    () => parseEmptyAppointmentRequest({})
  );

  const reservationId = randomUUID();

  assert.deepEqual(
    parseCancellationRequest({reservationId}),
    {reservationId}
  );

  assert.throws(
    () => parseCancellationRequest({
      reservationId,
      ownerUid: OWNER
    }),
    {code: "invalid-argument"}
  );

  assert.throws(
    () => parseEmptyAppointmentRequest({
      ownerUid: OWNER
    }),
    {code: "invalid-argument"}
  );
});

test("valid authoritative booking is immutable", () => {
  const value = booking();

  const validated = validateAppointmentBooking(
    value,
    OWNER,
    NOW
  );

  assert.deepEqual(validated, value);
  assert.ok(Object.isFrozen(validated));
});

test("foreign or corrupted stored bookings are rejected", () => {
  const value = booking();

  assert.throws(
    () => validateAppointmentBooking(
      value,
      "foreign-owner",
      NOW
    ),
    {code: "data-loss"}
  );

  for (const change of [
    {status: "approved"},
    {ticketNumber: 0},
    {prototype: false},
    {manualVerificationRequired: false},
    {endsAtMs: value.endsAtMs + 1},
    {slotId: "fake-slot"},
    {bookedAtMs: NOW + 1},
    {cancelledAtMs: NOW},
    {extra: true}
  ]) {
    assert.throws(
      () => validateAppointmentBooking(
        {...value, ...change},
        OWNER,
        NOW
      ),
      {code: "data-loss"}
    );
  }
});

test("public booking excludes private control identifiers", () => {
  const value = projectAppointmentBooking(
    booking(),
    NOW
  );

  assert.equal("ownerUid" in value, false);
  assert.equal("idempotencyKey" in value, false);
  assert.equal(value.officialApprovalGranted, false);
  assert.equal(value.manualVerificationRequired, true);
  assert.equal(value.prototype, true);
  assert.equal(value.status, "reserved");
});

test("expired bookings never become approved or completed", () => {
  const value = booking();

  const expired = projectAppointmentBooking(
    value,
    value.endsAtMs
  );

  assert.equal(expired.status, "expired");
  assert.equal(expired.officialApprovalGranted, false);
});

test("cancellation remains distinct from expiry", () => {
  const value = {
    ...booking(),
    status: "cancelled",
    cancelledAtMs: NOW
  };

  const validated = validateAppointmentBooking(
    value,
    OWNER,
    NOW
  );

  assert.equal(
    projectAppointmentBooking(
      validated,
      value.endsAtMs + 1
    ).status,
    "cancelled"
  );

  assert.throws(
    () => validateAppointmentBooking(
      {...value, cancelledAtMs: null},
      OWNER,
      NOW
    ),
    {code: "data-loss"}
  );
});
