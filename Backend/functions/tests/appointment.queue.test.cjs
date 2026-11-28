"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {
  listDemoAppointmentSlots,
  reserveAppointmentCapacity,
  releaseAppointmentCapacity
} = require("../lib/appointments/appointmentEngine");
const {
  parseQueueRequest,
  parseAdvanceQueueRequest,
  buildQueueSnapshot,
  advanceDemoQueue,
  projectCitizenQueue
} = require("../lib/appointments/queueEngine");
const NOW = Date.UTC(2026, 10, 30, 0);
const SLOT = listDemoAppointmentSlots(NOW)[0];
const START = SLOT.startsAtMs;
const ID = SLOT.slotId;
let capacity = null;
for (let i = 0; i < 3; i++) {
  capacity = reserveAppointmentCapacity(ID, capacity, randomUUID(), NOW).state;
}
const state = (queue = null, time = START) =>
  buildQueueSnapshot(ID, capacity, queue, time);
const advance = (queue = null, revision = 0, time = START) =>
  advanceDemoQueue(ID, capacity, queue, revision, time);

test("queue requests reject client-selected tickets and roles", () => {
  assert.deepEqual(parseQueueRequest({slotId: ID}), {slotId: ID});
  assert.deepEqual(parseAdvanceQueueRequest({slotId: ID, expectedRevision: 0}),
    {slotId: ID, expectedRevision: 0});
  for (const value of [-1, 1.5, 5, "0", null]) {
    assert.throws(() => parseAdvanceQueueRequest({slotId: ID, expectedRevision: value}),
      {code: "invalid-argument"});
  }
  assert.throws(() => parseAdvanceQueueRequest({slotId: ID, expectedRevision: 0, ticketNumber: 3}),
    {code: "invalid-argument"});
  assert.throws(() => parseQueueRequest({slotId: ID, role: "officer"}),
    {code: "invalid-argument"});
});
test("future appointments have no active queue call or estimate", () => {
  const snapshot = state(null, NOW);
  assert.equal(snapshot.phase, "scheduled");
  assert.equal(snapshot.nowCallingTicketNumber, null);
  assert.equal(projectCitizenQueue(snapshot, 2).nominalMinutesUntilCall, null);
  assert.throws(() => advance(null, 0, NOW), {code: "failed-precondition"});
});
test("queue opens at server-controlled slot start and expires at end", () => {
  assert.equal(state().phase, "open");
  assert.throws(() => state(null, SLOT.endsAtMs), {code: "failed-precondition"});
  assert.throws(() => advance(null, 0, SLOT.endsAtMs), {code: "failed-precondition"});
});
test("queue calls follow ascending server ticket numbers", () => {
  let queue = null;
  for (let i = 0; i < 3; i++) {
    const result = advance(queue, i);
    assert.equal(result.snapshot.nowCallingTicketNumber, i + 1);
    assert.equal(result.snapshot.revision, i + 1);
    queue = result.state;
  }
  assert.throws(() => advance(queue, 3), {code: "failed-precondition"});
});
test("stale revisions cannot advance twice", () => {
  const first = advance();
  assert.throws(() => advance(first.state, 0), {code: "failed-precondition"});
  assert.equal(advance(first.state, 1).snapshot.nowCallingTicketNumber, 2);
});
test("cancelled tickets are omitted without renumbering", () => {
  const reduced = releaseAppointmentCapacity(ID, capacity,
    capacity.tickets[1].reservationId, NOW);
  const first = advanceDemoQueue(ID, reduced, null, 0, START);
  const second = advanceDemoQueue(ID, reduced, first.state, 1, START);
  assert.equal(second.snapshot.nowCallingTicketNumber, 3);
});
test("empty or corrupted queues cannot be advanced", () => {
  assert.throws(() => advanceDemoQueue(ID, null, null, 0, START),
    {code: "failed-precondition"});
  const first = advance().state;
  for (const change of [{revision: 4}, {slotId: "other"},
    {ticketNumbers: [3, 2, 1]}, {extra: true}, {schemaVersion: 2}]) {
    assert.throws(() => state({...first, ...change}), {code: "data-loss"});
  }
  assert.throws(() => state(first, NOW), {code: "data-loss"});
});
test("citizen view is limited to their ticket and public call position", () => {
  const first = advance();
  const waiting = projectCitizenQueue(first.snapshot, 3);
  assert.equal(waiting.status, "waiting");
  assert.equal(waiting.ticketsAhead, 2);
  assert.equal(waiting.nominalMinutesUntilCall, 16);
  assert.equal("ticketNumbers" in waiting, false);
  assert.equal("reservationId" in waiting, false);
  assert.equal(projectCitizenQueue(first.snapshot, 1).status, "called");
  const second = advance(first.state, 1);
  assert.equal(projectCitizenQueue(second.snapshot, 1).status, "previously_called");
  assert.throws(() => projectCitizenQueue(second.snapshot, 99), {code: "data-loss"});
});
test("queue calls are immutable and never establish inspection or approval", () => {
  const result = advance();
  assert.ok(Object.isFrozen(result.state));
  assert.ok(Object.isFrozen(result.state.ticketNumbers));
  assert.equal(result.snapshot.officialApprovalGranted, false);
  assert.equal(result.snapshot.manualVerificationRequired, true);
  assert.equal(projectCitizenQueue(result.snapshot, 1).officialApprovalGranted, false);
  assert.throws(() => { result.state.ticketNumbers.push(99); }, TypeError);
});
