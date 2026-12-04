# HARIMAGA Smart Access integration

Local synthetic-data prototype, not a government booking service. Use the shared page client after await client.restoreSession(). Call client.call(endpoint, data); do not bypass the client or read Firestore directly. Authorization is always server-side.

## Citizen calls

- listAppointmentSlots: {}. Returns items with slotId, officeId, serviceId, categoryId, departmentId, startsAtMs, endsAtMs, capacity, remainingCapacity, prototype and manualVerificationRequired.
- reserveAppointment: {applicationId, slotId, idempotencyKey}. Use an owned submitted new-passport application. Generate one UUID per intended reservation and reuse for retries. One active booking per account.
- getMyAppointment: {}. Returns null or the current booking with reservationId, applicationId, slotId, startsAtMs, endsAtMs, ticketNumber, bookedAtMs, cancelledAtMs and status (reserved, cancelled, expired). Never imply government approval.
- cancelAppointment: {reservationId}. Allowed before the slot starts. Repeat cancellation of the same current booking is safe; older booking identifiers cannot cancel a replacement.
- getMyAppointmentQueue: {}. Returns null for absent, cancelled or expired booking, otherwise own ticketNumber, slotId, startsAtMs, endsAtMs, status (scheduled, waiting, called, previously_called), nowCallingTicketNumber, ticketsAhead and nominalMinutesUntilCall. Nullable estimate fields must be rendered as unavailable, not zero.

## Immigration officer calls

- getDepartmentAppointmentQueue: {slotId}. Returns phase (scheduled/open), revision, ticketNumbers, nowCallingTicketNumber and remainingToCall, plus slot times and safety fields.
- advanceAppointmentQueue: {slotId, expectedRevision}. Use last server revision; on failed-precondition refresh, never automatically advance with a new revision. Only open slots may advance.

## UI behaviour and limitations

Format times in Asia/Colombo. Synthetic weekday slots at 09:00, 10:00 and 11:00, 30 minutes, capacity four. Display all prototype and inspection disclaimers. Poll only visible screens with a conservative interval (for example 5 seconds); pause on logout, hidden tab or repeated errors. A queue call is not attendance, inspection or issuance. Eight-minute estimate is a fixed assumption, not live measured service time. Never expose private profiles, credentials or tokens. Render strings as text, not raw HTML. Officer slot discovery is not implemented; an officer needs a known demo slot identifier. Do not expose a public clock override. Open-queue acceptance uses an isolated test clock; browser rehearsal during an actual scheduled slot or separately controlled synthetic rehearsal is still needed. App Check and production statutory verification are outstanding.

## Verified local regression and acceptance evidence

- Automated tests: 793/793 across 27 test groups; zero failures, cancellations, skips or TODOs.
- Seven new callable endpoints; 27 total.
- Shared frontend client: 21 tests.
- Direct appointment and queue denial checks: 125 (100 booking, 25 queue).
- Reservation acceptance: harimaga-smart-access-20261128-092517.log
  SHA-256: 89E7FE7DD475F5971422E5092AF1EA74E67F41632B98742C6A4A36E7110EEE67
- Queue acceptance: harimaga-queue-20261128-093854.log
  SHA-256: B39D7681BADA82FA0B98BC47F3A0E539178D3EF830CFEF6D8AAE467574DBE776
- SDK acceptance: harimaga-smart-access-integration-20261128-094518.log
  SHA-256: 4A3E9FB2CF3FC58311C8E04DD23B1CE2C03156F966C0C12DE687366099D3D011
- Consolidated regression: harimaga-smart-access-regression-20261128-095405.log
  SHA-256: A9540BD7065C9698F601203FFFDA6077AC39FE3D2431F6473C37A35A408A6CF2

Concurrent requests were tested against local emulators, not distributed production infrastructure. App Check is not enforced in these local tests. Government requirements and office schedules are not statutorily verified. Appointment and queue acceptance do not establish document authenticity, attendance, official inspection or legal approval. Teammate-designed frontend pages still need integration and browser acceptance. Production deployment remains out of scope.
