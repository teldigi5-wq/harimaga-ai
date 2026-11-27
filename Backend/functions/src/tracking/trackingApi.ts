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
  authorizeReviewOfficer,
} from "../reviews/reviewPersistence";
import {
  readExactReviewRecord,
} from "../reviews/reviewValidation";
import {
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {
  parseTrackingPage,
  parseTrackingApplicationId,
} from "./trackingContracts";
import {
  listScopedApplications,
  readCitizenApplicationStatus,
} from "./trackingService";
import type {
  TrackingActor,
} from "./trackingService";

import {
  parseNotificationRequest,
  buildApplicationNotifications,
} from "../notifications/notificationContracts";

export const TRACKING_WINDOW_MS = 60000;
export const TRACKING_REQUEST_LIMIT = 30;

type TrackingScope = "citizen" | "officer";

const options = {
  region: "asia-south1",
  memory: "256MiB" as const,
  concurrency: 1,
  maxInstances: 1,
  timeoutSeconds: 60,
};

const deny = (): never => {
  throw new HttpsError(
    "permission-denied",
    "Application tracking authorization denied."
  );
};

const authorize = async (
  request: CallableRequest,
  scope: TrackingScope,
  transaction: Transaction
): Promise<TrackingActor> => {
  assertLocalDocumentStorageEnvironment();

  if (scope === "officer") {
    return authorizeReviewOfficer(
      request,
      transaction
    );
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

  requireCitizenOwnership(
    grant,
    identity.uid,
    identity.uid
  );

  return {uid: identity.uid, grant};
};

const requireSameActor = (
  first: TrackingActor,
  second: TrackingActor
): void => {
  if (
    first.uid !== second.uid ||
    first.grant.role !== second.grant.role ||
    first.grant.departmentId !== second.grant.departmentId ||
    first.grant.authorizationVersion !==
      second.grant.authorizationVersion
  ) {
    deny();
  }
};

const authorizeAndLimit = async (
  request: CallableRequest,
  scope: TrackingScope
): Promise<TrackingActor> =>
  db.runTransaction(async (transaction) => {
    const actor = await authorize(
      request,
      scope,
      transaction
    );

    const reference = db
      .collection("trackingApiRateLimits")
      .doc(actor.uid);

    const snapshot = await transaction.get(reference);

    const windowStartMs = Math.floor(
      Date.now() / TRACKING_WINDOW_MS
    ) * TRACKING_WINDOW_MS;

    let count = 0;

    if (snapshot.exists) {
      const data = readExactReviewRecord(
        snapshot.data(),
        ["windowStartMs", "count"]
      );

      if (
        !data ||
        typeof data.windowStartMs !== "number" ||
        !Number.isSafeInteger(data.windowStartMs) ||
        data.windowStartMs <= 0 ||
        data.windowStartMs % TRACKING_WINDOW_MS !== 0 ||
        data.windowStartMs > windowStartMs ||
        typeof data.count !== "number" ||
        !Number.isSafeInteger(data.count) ||
        data.count < 0 ||
        data.count > TRACKING_REQUEST_LIMIT
      ) {
        throw new HttpsError(
          "data-loss",
          "Tracking quota verification failed."
        );
      }

      if (data.windowStartMs === windowStartMs) {
        count = data.count;
      }
    }

    if (count >= TRACKING_REQUEST_LIMIT) {
      throw new HttpsError(
        "resource-exhausted",
        "Application tracking rate limit reached."
      );
    }

    assertLocalDocumentStorageEnvironment();

    transaction.set(reference, {
      windowStartMs,
      count: count + 1,
    });

    return actor;
  });

const runTracking = async <T>(
  request: CallableRequest,
  scope: TrackingScope,
  operation: (
    actor: TrackingActor,
    transaction: Transaction
  ) => Promise<T>
): Promise<T> => {
  const initial = await authorizeAndLimit(
    request,
    scope
  );

  const result = await db.runTransaction(
    async (transaction) => {
      const actor = await authorize(
        request,
        scope,
        transaction
      );

      requireSameActor(initial, actor);

      return operation(actor, transaction);
    }
  );

  // Recheck current authorization before disclosure.

  await db.runTransaction(async (transaction) => {
    const current = await authorize(
      request,
      scope,
      transaction
    );

    requireSameActor(initial, current);
  });

  assertLocalDocumentStorageEnvironment();

  request.rawRequest.res?.setHeader(
    "Cache-Control",
    "no-store"
  );

  return result;
};

export const listMyApplications = onCall(
  options,
  (request) => runTracking(
    request,
    "citizen",
    (actor, transaction) =>
      listScopedApplications(
        actor,
        parseTrackingPage(request.data),
        transaction
      )
  )
);

export const getMyApplicationStatus = onCall(
  options,
  (request) => runTracking(
    request,
    "citizen",
    (actor, transaction) =>
      readCitizenApplicationStatus(
        actor,
        parseTrackingApplicationId(request.data),
        transaction
      )
  )
);

export const listDepartmentApplications = onCall(
  options,
  (request) => runTracking(
    request,
    "officer",
    (actor, transaction) =>
      listScopedApplications(
        actor,
        parseTrackingPage(request.data),
        transaction
      )
  )
);

export const getMyApplicationNotifications = onCall(
  options,
  (request) => runTracking(
    request,
    "citizen",
    async (actor, transaction) => {
      const input = parseNotificationRequest(request.data);

      const status = await readCitizenApplicationStatus(
        actor,
        input.applicationId,
        transaction
      );

      return buildApplicationNotifications(
        status.applicationId,
        input.language,
        status.milestones
      );
    }
  )
);
