import {requireOfficerDepartment} from "../security/authorizationGuards";
import {
  resolveQueueSlot,
  parseQueueRequest,
  parseAdvanceQueueRequest,
  buildQueueSnapshot,
  advanceDemoQueue,
  projectCitizenQueue,
} from "./queueEngine";
import {randomUUID} from "node:crypto";
import {
  HttpsError,
  onCall,
} from "firebase-functions/v2/https";
import type {
  CallableRequest,
} from "firebase-functions/v2/https";
import type {
  Transaction,
} from "firebase-admin/firestore";
import {db} from "../config/firebase";
import {
  verifyDemoCallableIdentity,
} from "../security/callableAuthorization";
import {
  readAuthorizationGrant,
} from "../security/authorizationRepository";
import {
  requireCitizenOwnership,
} from "../security/resourceAuthorization";
import {
  isDocumentOwnerUid,
  isDocumentUuid,
} from "../storage/documentStorageValidation";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {
  readApplication,
  readReview,
} from "../reviews/reviewPersistence";
import {
  readExactReviewRecord,
} from "../reviews/reviewValidation";
import {
  isServiceOperationAllowed,
} from "../registry/serviceSafetyPolicy";
import {
  APPOINTMENT_SERVICE,
  APPOINTMENT_CATEGORY,
  APPOINTMENT_DEPARTMENT,
  listDemoAppointmentSlots,
  resolveDemoAppointmentSlot,
  getRemainingAppointmentCapacity,
  reserveAppointmentCapacity,
  releaseAppointmentCapacity,
} from "./appointmentEngine";
import {
  parseEmptyAppointmentRequest,
  parseReservationRequest,
  parseCancellationRequest,
  validateAppointmentBooking,
  projectAppointmentBooking,
} from "./appointmentContracts";
import type {
  AppointmentBooking,
} from "./appointmentContracts";

const options = {
  region: "asia-south1",
  memory: "256MiB" as const,
  concurrency: 1,
  maxInstances: 1,
  timeoutSeconds: 60,
};

const WINDOW_MS = 60000;
const REQUEST_LIMIT = 30;

const deny = (): never => {
  throw new HttpsError(
    "permission-denied",
    "Appointment authorization denied."
  );
};

const unavailable = (): never => {
  throw new HttpsError(
    "not-found",
    "Appointment resource is unavailable."
  );
};

const conflict = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Appointment operation cannot be completed."
  );
};

const corrupted = (): never => {
  throw new HttpsError(
    "data-loss",
    "Appointment state verification failed."
  );
};

const bookingRef = (uid: string) =>
  db.collection("appointmentBookings").doc(uid);

const slotRef = (slotId: string) =>
  db.collection("appointmentSlots").doc(slotId);

const receiptRef = (uid: string, key: string) =>
  bookingRef(uid).collection("requests").doc(key);

type AppointmentScope = "citizen" | "officer";

const authorize = async (
  request: CallableRequest,
  transaction: Transaction,
  scope: AppointmentScope
): Promise<string> => {
  assertLocalDocumentStorageEnvironment();

  if (!isServiceOperationAllowed(
    APPOINTMENT_SERVICE,
    APPOINTMENT_CATEGORY,
    scope === "officer" ? "manage_demo_queue" : "request_demo_appointment"
  )) {
    return deny();
  }

  const identity =
    await verifyDemoCallableIdentity(request);

  if (!isDocumentOwnerUid(identity.uid)) {
    return deny();
  }

  const grant = await readAuthorizationGrant(
    identity.uid,
    identity.claimedRole,
    identity.claimedVersion,
    transaction
  );

  if (scope === "officer") {
    requireOfficerDepartment(grant, APPOINTMENT_DEPARTMENT);
  } else {
    requireCitizenOwnership(grant, identity.uid, identity.uid);
  }

  return identity.uid;
};

const authorizeAndLimit = async (
  request: CallableRequest,
  scope: AppointmentScope
): Promise<string> =>
  db.runTransaction(async (transaction) => {
    const uid = await authorize(request, transaction, scope);

    const reference = db
      .collection("appointmentApiRateLimits").doc(uid);

    const snapshot = await transaction.get(reference);

    const windowStartMs = Math.floor(
      Date.now() / WINDOW_MS
    ) * WINDOW_MS;

    let count = 0;

    if (snapshot.exists) {
      const record = readExactReviewRecord(
        snapshot.data(),
        ["windowStartMs", "count"]
      );

      if (
        !record ||
        typeof record.windowStartMs !== "number" ||
        !Number.isSafeInteger(record.windowStartMs) ||
        record.windowStartMs <= 0 ||
        record.windowStartMs % WINDOW_MS !== 0 ||
        record.windowStartMs > windowStartMs ||
        typeof record.count !== "number" ||
        !Number.isSafeInteger(record.count) ||
        record.count < 0 ||
        record.count > REQUEST_LIMIT
      ) {
        return corrupted();
      }

      if (record.windowStartMs === windowStartMs) {
        count = record.count;
      }
    }

    if (count >= REQUEST_LIMIT) {
      throw new HttpsError(
        "resource-exhausted",
        "Appointment request limit reached."
      );
    }

    transaction.set(reference, {
      windowStartMs,
      count: count + 1,
    });

    return uid;
  });

const run = async <T>(
  request: CallableRequest,
  operation: (
    uid: string,
    transaction: Transaction
  ) => Promise<T>,
  scope: AppointmentScope = "citizen"
): Promise<T> => {
  const initial = await authorizeAndLimit(request, scope);

  const result = await db.runTransaction(
    async (transaction) => {
      const current = await authorize(
        request,
        transaction,
        scope
      );

      if (initial !== current) {
        return deny();
      }

      return operation(current, transaction);
    }
  );

  await db.runTransaction(async (transaction) => {
    if (
      await authorize(request, transaction, scope) !== initial
    ) {
      return deny();
    }
  });

  request.rawRequest.res?.setHeader(
    "Cache-Control",
    "no-store"
  );

  return result;
};

const readCurrentBooking = async (
  uid: string,
  transaction: Transaction,
  nowMs: number
): Promise<AppointmentBooking | null> => {
  const snapshot = await transaction.get(
    bookingRef(uid)
  );

  return snapshot.exists ?
    validateAppointmentBooking(
      snapshot.data(),
      uid,
      nowMs
    ) :
    null;
};

const readCapacity = async (
  slotId: string,
  transaction: Transaction,
  nowMs: number
) => {
  const snapshot = await transaction.get(
    slotRef(slotId)
  );

  const state = snapshot.exists ?
    snapshot.data() :
    null;

  const remaining = getRemainingAppointmentCapacity(
    slotId,
    state,
    nowMs
  );

  return {state, remaining};
};

const requireTicket = (
  state: unknown,
  booking: AppointmentBooking
): void => {
  const record = readExactReviewRecord(state, [
    "schemaVersion",
    "slotId",
    "nextTicketNumber",
    "tickets",
  ]);

  if (
    !record ||
    !Array.isArray(record.tickets) ||
    !record.tickets.some((ticket) =>
      ticket.reservationId === booking.reservationId &&
      ticket.ticketNumber === booking.ticketNumber
    )
  ) {
    return corrupted();
  }
};

const requireApplication = async (
  uid: string,
  applicationId: string,
  appointmentEndsAtMs: number,
  transaction: Transaction
): Promise<void> => {
  const snapshot = await transaction.get(
    db.collection("applications").doc(applicationId)
  );

  if (
    !snapshot.exists ||
    snapshot.data()?.ownerUid !== uid
  ) {
    return unavailable();
  }

  const application = await readApplication(
    applicationId,
    transaction
  );

  if (application.ownerUid !== uid) {
    return unavailable();
  }

  if (
    application.serviceId !== APPOINTMENT_SERVICE ||
    application.categoryId !== APPOINTMENT_CATEGORY ||
    application.departmentId !== APPOINTMENT_DEPARTMENT ||
    application.prototype !== true ||
    application.manualVerificationRequired !== true ||
    application.evidence.some((entry) =>
      entry.expiresAtMs <= appointmentEndsAtMs
    )
  ) {
    return conflict();
  }

  const review = await readReview(
    application,
    transaction
  );

  if (review?.status === "correction_requested") {
    return conflict();
  }
};

export const listAppointmentSlots = onCall(
  options,
  (request) => run(
    request,
    async (uid, transaction) => {
      parseEmptyAppointmentRequest(request.data);

      const nowMs = Date.now();
      const slots = listDemoAppointmentSlots(nowMs);
      const items = [];

      for (const slot of slots) {
        const capacity = await readCapacity(
          slot.slotId,
          transaction,
          nowMs
        );

        items.push({
          ...slot,
          remainingCapacity: capacity.remaining,
        });
      }

      return {
        schemaVersion: 1,
        items,
        prototype: true,
        manualVerificationRequired: true,
      };
    }
  )
);

export const reserveAppointment = onCall(
  options,
  (request) => {
    // The server creates the reservation identifier.
    // It remains stable across transaction retries.
    const reservationId = randomUUID();

    return run(
      request,
      async (uid, transaction) => {
        const input = parseReservationRequest(
          request.data
        );

        const nowMs = Date.now();

        const current = await readCurrentBooking(
          uid,
          transaction,
          nowMs
        );

        const receipt = receiptRef(
          uid,
          input.idempotencyKey
        );

        const previous = await transaction.get(receipt);

        if (previous.exists) {
          const saved = readExactReviewRecord(
            previous.data(),
            [
              "reservationId",
              "applicationId",
              "slotId",
            ]
          );

          if (
            !saved ||
            !isDocumentUuid(saved.reservationId) ||
            !isDocumentUuid(saved.applicationId) ||
            typeof saved.slotId !== "string"
          ) {
            return corrupted();
          }

          if (
            saved.applicationId !== input.applicationId ||
            saved.slotId !== input.slotId
          ) {
            return conflict();
          }

          if (
            !current ||
            current.reservationId !== saved.reservationId ||
            current.idempotencyKey !== input.idempotencyKey ||
            current.applicationId !== input.applicationId ||
            current.slotId !== input.slotId
          ) {
            return conflict();
          }

          if (
            current.status === "reserved" &&
            nowMs < current.startsAtMs
          ) {
            const capacity = await readCapacity(
              current.slotId,
              transaction,
              nowMs
            );

            requireTicket(capacity.state, current);
          }

          return projectAppointmentBooking(
            current,
            nowMs
          );
        }

        if (
          current?.status === "reserved" &&
          current.endsAtMs > nowMs
        ) {
          return conflict();
        }

        const slot = resolveDemoAppointmentSlot(
          input.slotId,
          nowMs
        );

        await requireApplication(
          uid,
          input.applicationId,
          slot.endsAtMs,
          transaction
        );

        const capacity = await readCapacity(
          slot.slotId,
          transaction,
          nowMs
        );

        const allocated = reserveAppointmentCapacity(
          slot.slotId,
          capacity.state,
          reservationId,
          nowMs
        );

        const booking: AppointmentBooking = {
          schemaVersion: 1,
          ownerUid: uid,
          reservationId,
          applicationId: input.applicationId,
          idempotencyKey: input.idempotencyKey,
          slotId: slot.slotId,
          startsAtMs: slot.startsAtMs,
          endsAtMs: slot.endsAtMs,
          ticketNumber: allocated.ticket.ticketNumber,
          bookedAtMs: nowMs,
          cancelledAtMs: null,
          status: "reserved",
          prototype: true,
          manualVerificationRequired: true,
        };

        validateAppointmentBooking(
          booking,
          uid,
          nowMs
        );

        // Capacity, reservation and idempotency receipt
        // are committed atomically.
        transaction.set(
          slotRef(slot.slotId),
          allocated.state
        );

        transaction.set(
          bookingRef(uid),
          booking
        );

        transaction.create(receipt, {
          reservationId,
          applicationId: input.applicationId,
          slotId: slot.slotId,
        });

        return projectAppointmentBooking(
          booking,
          nowMs
        );
      }
    );
  }
);

export const getMyAppointment = onCall(
  options,
  (request) => run(
    request,
    async (uid, transaction) => {
      parseEmptyAppointmentRequest(request.data);

      const nowMs = Date.now();

      const booking = await readCurrentBooking(
        uid,
        transaction,
        nowMs
      );

      if (!booking) {
        return null;
      }

      if (
        booking.status === "reserved" &&
        nowMs < booking.startsAtMs
      ) {
        const capacity = await readCapacity(
          booking.slotId,
          transaction,
          nowMs
        );

        requireTicket(capacity.state, booking);
      }

      return projectAppointmentBooking(
        booking,
        nowMs
      );
    }
  )
);

export const cancelAppointment = onCall(
  options,
  (request) => run(
    request,
    async (uid, transaction) => {
      const input = parseCancellationRequest(
        request.data
      );

      const nowMs = Date.now();

      const booking = await readCurrentBooking(
        uid,
        transaction,
        nowMs
      );

      if (
        !booking ||
        booking.reservationId !== input.reservationId
      ) {
        return unavailable();
      }

      if (booking.status === "cancelled") {
        return projectAppointmentBooking(
          booking,
          nowMs
        );
      }

      if (nowMs >= booking.startsAtMs) {
        return conflict();
      }

      const capacity = await readCapacity(
        booking.slotId,
        transaction,
        nowMs
      );

      requireTicket(capacity.state, booking);

      const released = releaseAppointmentCapacity(
        booking.slotId,
        capacity.state,
        booking.reservationId,
        nowMs
      );

      const cancelled: AppointmentBooking = {
        ...booking,
        status: "cancelled",
        cancelledAtMs: nowMs,
      };

      validateAppointmentBooking(
        cancelled,
        uid,
        nowMs
      );

      transaction.set(
        slotRef(booking.slotId),
        released
      );

      transaction.set(
        bookingRef(uid),
        cancelled
      );

      return projectAppointmentBooking(
        cancelled,
        nowMs
      );
    }
  )
);

const queueRef = (slotId: string) =>
  db.collection("appointmentQueues").doc(slotId);

const readQueueInputs = async (
  slotId: string,
  nowMs: number,
  transaction: Transaction
) => {
  const slot = resolveQueueSlot(slotId, nowMs);
  const capacity = await readCapacity(
    slot.slotId,
    transaction,
    Math.min(nowMs, slot.startsAtMs - 1)
  );
  const queue = await transaction.get(queueRef(slotId));

  return {
    capacity: capacity.state,
    queue: queue.exists ? queue.data() : null,
  };
};

export const createAppointmentQueueCallables = (
  clock: () => number
) => {
  const getMyAppointmentQueue = onCall(
    options,
    (request) => run(request, async (uid, transaction) => {
      parseEmptyAppointmentRequest(request.data);
      const nowMs = clock();
      const booking = await readCurrentBooking(uid, transaction, nowMs);

      if (!booking || booking.status !== "reserved" ||
        nowMs >= booking.endsAtMs) {
        return null;
      }

      const input = await readQueueInputs(booking.slotId, nowMs, transaction);
      requireTicket(input.capacity, booking);
      const snapshot = buildQueueSnapshot(
        booking.slotId, input.capacity, input.queue, nowMs
      );

      return projectCitizenQueue(snapshot, booking.ticketNumber);
    })
  );

  const getDepartmentAppointmentQueue = onCall(
    options,
    (request) => run(request, async (uid, transaction) => {
      const {slotId} = parseQueueRequest(request.data);
      const nowMs = clock();
      const input = await readQueueInputs(slotId, nowMs, transaction);

      return buildQueueSnapshot(slotId, input.capacity, input.queue, nowMs);
    }, "officer")
  );

  const advanceAppointmentQueue = onCall(
    options,
    (request) => run(request, async (uid, transaction) => {
      const {slotId, expectedRevision} = parseAdvanceQueueRequest(request.data);
      const nowMs = clock();
      const input = await readQueueInputs(slotId, nowMs, transaction);
      const result = advanceDemoQueue(
        slotId, input.capacity, input.queue, expectedRevision, nowMs
      );

      // Queue progression and inspection are separate operations.
      // No application or review record is modified by a counter call.
      transaction.set(queueRef(slotId), result.state);

      return result.snapshot;
    }, "officer")
  );

  return {
    getMyAppointmentQueue,
    getDepartmentAppointmentQueue,
    advanceAppointmentQueue,
  };
};

export const {
  getMyAppointmentQueue,
  getDepartmentAppointmentQueue,
  advanceAppointmentQueue,
} = createAppointmentQueueCallables(() => Date.now());
