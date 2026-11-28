"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");

const {
  SLOT_CAPACITY,
  DEMO_OFFICE_ID,
  listDemoAppointmentSlots,
  resolveDemoAppointmentSlot,
  getRemainingAppointmentCapacity,
  reserveAppointmentCapacity,
  releaseAppointmentCapacity
} = require("../lib/appointments/appointmentEngine");

const NOW = Date.UTC(2026, 10, 30, 0, 0);
const FIRST = listDemoAppointmentSlots(NOW)[0];

const reserve = (
  state = null,
  id = randomUUID()
) => reserveAppointmentCapacity(
  FIRST.slotId,
  state,
  id,
  NOW
);

test("synthetic slots use Sri Lankan local time", () => {
  const slots = listDemoAppointmentSlots(NOW);

  assert.equal(slots.length, 15);

  assert.equal(
    slots[0].startsAtMs,
    Date.UTC(2026, 10, 30, 3, 30)
  );

  assert.equal(
    slots[0].endsAtMs - slots[0].startsAtMs,
    30 * 60000
  );

  for (const slot of slots) {
    assert.equal(slot.officeId, DEMO_OFFICE_ID);
    assert.equal(slot.prototype, true);
    assert.equal(slot.manualVerificationRequired, true);
    assert.equal(slot.capacity, SLOT_CAPACITY);

    const local = new Date(
      slot.startsAtMs + 5.5 * 3600000
    );

    assert.ok([1, 2, 3, 4, 5].includes(local.getUTCDay()));
    assert.ok([9, 10, 11].includes(local.getUTCHours()));
  }
});

test("slot generation is deterministic and immutable", () => {
  const slots = listDemoAppointmentSlots(NOW);

  assert.deepEqual(slots, listDemoAppointmentSlots(NOW));

  assert.equal(
    new Set(slots.map(slot => slot.slotId)).size,
    slots.length
  );

  assert.ok(Object.isFrozen(slots));

  for (const slot of slots) {
    assert.ok(Object.isFrozen(slot));
  }
});

test("invalid clocks fail closed", () => {
  for (const value of [
    null,
    NaN,
    Infinity,
    -1,
    1.5,
    "2026-11-30",
    Date.UTC(2101, 0, 1)
  ]) {
    assert.throws(
      () => listDemoAppointmentSlots(value),
      {code: "invalid-argument"}
    );
  }
});

test("unknown expired and fabricated slots are rejected", () => {
  assert.throws(
    () => resolveDemoAppointmentSlot("fake-slot", NOW),
    {code: "failed-precondition"}
  );

  assert.throws(
    () => resolveDemoAppointmentSlot(
      FIRST.slotId,
      FIRST.startsAtMs
    ),
    {code: "failed-precondition"}
  );

  assert.throws(
    () => resolveDemoAppointmentSlot({}, NOW),
    {code: "invalid-argument"}
  );
});

test("new slot begins with full available capacity", () => {
  assert.equal(
    getRemainingAppointmentCapacity(
      FIRST.slotId,
      null,
      NOW
    ),
    SLOT_CAPACITY
  );
});

test("reservations consume capacity and assign ticket numbers", () => {
  let state = null;

  for (let i = 1; i <= SLOT_CAPACITY; i++) {
    const result = reserve(state);

    state = result.state;

    assert.equal(result.ticket.ticketNumber, i);

    assert.equal(
      getRemainingAppointmentCapacity(
        FIRST.slotId,
        state,
        NOW
      ),
      SLOT_CAPACITY - i
    );
  }

  assert.throws(
    () => reserve(state),
    {code: "resource-exhausted"}
  );
});

test("repeating an active reservation does not consume capacity",
  () => {
    const id = randomUUID();

    const first = reserve(null, id);
    const second = reserve(first.state, id);

    assert.deepEqual(first, second);

    assert.equal(second.state.tickets.length, 1);
  }
);

test("cancellation releases capacity without reusing ticket numbers",
  () => {
    const first = reserve();
    const second = reserve(first.state);

    const released = releaseAppointmentCapacity(
      FIRST.slotId,
      second.state,
      first.ticket.reservationId,
      NOW
    );

    assert.equal(released.tickets.length, 1);

    const third = reserve(released);

    assert.equal(third.ticket.ticketNumber, 3);

    assert.equal(
      third.state.tickets.some(ticket =>
        ticket.reservationId === first.ticket.reservationId
      ),
      false
    );
  }
);

test("unknown reservation cannot release capacity", () => {
  const first = reserve();

  assert.throws(
    () => releaseAppointmentCapacity(
      FIRST.slotId,
      first.state,
      randomUUID(),
      NOW
    ),
    {code: "failed-precondition"}
  );

  assert.equal(first.state.tickets.length, 1);
});

test("malformed reservation identifiers fail closed", () => {
  for (const invalid of [
    null,
    123,
    {},
    [],
    "not-a-uuid",
    "../another-reservation"
  ]) {
    assert.throws(
      () => reserve(null, invalid),
      {code: "invalid-argument"}
    );
  }
});

test("corrupted capacity records are rejected", () => {
  const first = reserve();
  const ticket = first.ticket;

  const invalidStates = [
    undefined,
    {},
    {
      ...first.state,
      schemaVersion: 2
    },
    {
      ...first.state,
      slotId: "different-slot"
    },
    {
      ...first.state,
      nextTicketNumber: 1
    },
    {
      ...first.state,
      tickets: [ticket, ticket]
    },
    {
      ...first.state,
      tickets: [
        ticket,
        {...ticket, reservationId: randomUUID()}
      ]
    },
    {
      ...first.state,
      tickets: [
        {...ticket, ticketNumber: -1}
      ]
    },
    {
      ...first.state,
      capacity: 100
    }
  ];

  for (const state of invalidStates) {
    assert.throws(
      () => reserveAppointmentCapacity(
        FIRST.slotId,
        state,
        randomUUID(),
        NOW
      ),
      {code: "data-loss"}
    );
  }
});

test("reservation transitions preserve immutable prior state",
  () => {
    const first = reserve();
    const second = reserve(first.state);

    assert.equal(first.state.tickets.length, 1);
    assert.equal(second.state.tickets.length, 2);

    assert.ok(Object.isFrozen(first));
    assert.ok(Object.isFrozen(first.state));
    assert.ok(Object.isFrozen(first.state.tickets));
    assert.ok(Object.isFrozen(first.ticket));

    assert.throws(() => {
      first.ticket.ticketNumber = 999;
    }, TypeError);
  }
);
