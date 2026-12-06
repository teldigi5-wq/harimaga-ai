import {FieldPath} from "firebase-admin/firestore";
import type {
  Transaction,
} from "firebase-admin/firestore";
import {HttpsError} from "firebase-functions/v2/https";
import {db} from "../config/firebase";
import type {
  AuthorizationGrant,
} from "../security/authorizationGuards";
import {
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";
import type {
  ApplicationSubmissionRecord,
} from "../applications/applicationTypes";
import {
  readApplication,
  readReview,
} from "../reviews/reviewPersistence";
import type {
  ReviewState,
} from "../reviews/reviewTypes";
import {
  readExactReviewRecord,
  isReviewPositiveInteger,
  isReviewOutcome,
} from "../reviews/reviewValidation";
import {
  projectTrackingSummary,
  projectOfficerQueueItem,
} from "./trackingContracts";
import type {
  TrackingPageRequest,
  TrackingStatus,
} from "./trackingContracts";

export interface TrackingActor {
  readonly uid: string;
  readonly grant: AuthorizationGrant;
}

const deny = (): never => {
  throw new HttpsError(
    "permission-denied",
    "Application tracking authorization denied."
  );
};

const unavailable = (): never => {
  throw new HttpsError(
    "not-found",
    "Application is unavailable."
  );
};

const corrupted = (): never => {
  throw new HttpsError(
    "data-loss",
    "Application tracking history is invalid."
  );
};

const readAuditMilestone = async (
  application: ApplicationSubmissionRecord,
  review: ReviewState,
  revision: number,
  transaction: Transaction
) => {
  const snapshot = await transaction.get(
    db.collection("applicationReviews")
      .doc(application.applicationId)
      .collection("events")
      .doc(String(revision))
  );

  const event = readExactReviewRecord(
    snapshot.data(),
    [
      "schemaVersion",
      "applicationId",
      "revision",
      "previousStatus",
      "status",
      "actorUid",
      "authorizationVersion",
      "occurredAtMs",
      "prototype",
    ]
  );

  if (
    !event ||
    event.schemaVersion !== 1 ||
    event.applicationId !== application.applicationId ||
    event.revision !== revision ||
    event.prototype !== true ||
    !isDocumentOwnerUid(event.actorUid) ||
    !isReviewPositiveInteger(event.authorizationVersion) ||
    !isReviewPositiveInteger(event.occurredAtMs) ||
    event.occurredAtMs < application.submittedAtMs ||
    event.occurredAtMs > review.updatedAtMs ||
    (
      event.status !== "under_review" &&
      !isReviewOutcome(event.status)
    )
  ) {
    return corrupted();
  }

  if (revision === 1) {
    if (
      event.previousStatus !== "submitted_for_review" ||
      event.status !== "under_review"
    ) {
      return corrupted();
    }
  } else if (event.previousStatus !== "under_review") {
    return corrupted();
  }

  return Object.freeze({
    status: event.status,
    actorUid: event.actorUid,
    authorizationVersion: event.authorizationVersion,
    occurredAtMs: event.occurredAtMs,
  });
};

const readPublicMilestones = async (
  application: ApplicationSubmissionRecord,
  review: ReviewState | null,
  transaction: Transaction
) => {
  const milestones: {
    status: TrackingStatus;
    occurredAtMs: number;
  }[] = [{
    status: "submitted_for_review",
    occurredAtMs: application.submittedAtMs,
  }];

  if (review !== null) {
    const first = await readAuditMilestone(
      application,
      review,
      1,
      transaction
    );

    const latest = review.revision === 1 ?
      first :
      await readAuditMilestone(
        application,
        review,
        review.revision,
        transaction
      );

    if (
      first.occurredAtMs > latest.occurredAtMs ||
      latest.status !== review.status ||
      latest.actorUid !== review.assignedOfficerUid ||
      latest.authorizationVersion !==
        review.reviewerAuthorizationVersion ||
      latest.occurredAtMs !== review.updatedAtMs
    ) {
      return corrupted();
    }

    milestones.push({
      status: "under_review",
      occurredAtMs: first.occurredAtMs,
    });

    if (review.status !== "under_review") {
      milestones.push({
        status: review.status,
        occurredAtMs: latest.occurredAtMs,
      });
    }
  }

  return Object.freeze(
    milestones.map((item) => Object.freeze(item))
  );
};

export const readCitizenApplicationStatus = async (
  actor: TrackingActor,
  applicationId: string,
  transaction: Transaction
) => {
  if (actor.grant.role !== "citizen") {
    return deny();
  }

  // Check ownership before detailed validation.
  // Foreign and nonexistent applications return
  // the same public error.

  const snapshot = await transaction.get(
    db.collection("applications").doc(applicationId)
  );

  if (
    !snapshot.exists ||
    snapshot.data()?.ownerUid !== actor.uid
  ) {
    return unavailable();
  }

  const application = await readApplication(
    applicationId,
    transaction
  );

  if (application.ownerUid !== actor.uid) {
    return unavailable();
  }

  const review = await readReview(
    application,
    transaction
  );

  const milestones = await readPublicMilestones(
    application,
    review,
    transaction
  );

  return Object.freeze({
    ...projectTrackingSummary(application, review),
    milestones,
  });
};

export const listScopedApplications = async (
  actor: TrackingActor,
  page: TrackingPageRequest,
  transaction: Transaction
) => {
  if (actor.grant.role === "admin") {
    return deny();
  }

  // Every query is scoped to the authoritative grant.
  // The cursor is a pagination boundary, not authority.

  const collection = db.collection("applications");

  let query = actor.grant.role === "citizen" ?
    collection.where("ownerUid", "==", actor.uid) :
    collection.where(
      "departmentId",
      "==",
      actor.grant.departmentId
    );

  query = query.orderBy(FieldPath.documentId(), "asc");

  if (page.cursor !== null) {
    query = query.startAfter(page.cursor);
  }

  const snapshot = await transaction.get(
    query.limit(page.limit + 1)
  );

  const selected = snapshot.docs.slice(0, page.limit);

  const items = [];

  for (const document of selected) {
    const application = await readApplication(
      document.id,
      transaction
    );

    if (actor.grant.role === "citizen") {
      if (application.ownerUid !== actor.uid) {
        return corrupted();
      }
    } else if (
      application.departmentId !== actor.grant.departmentId
    ) {
      return corrupted();
    }

    const review = await readReview(
      application,
      transaction
    );

    if (actor.grant.role === "citizen") {
      items.push(projectTrackingSummary(
        application,
        review
      ));
    } else {
      items.push(projectOfficerQueueItem(
        application,
        review,
        actor.uid,
        actor.grant.authorizationVersion
      ));
    }
  }

  const hasMore = snapshot.docs.length > page.limit;

  return Object.freeze({
    schemaVersion: 1 as const,
    items: Object.freeze(items),
    nextCursor: hasMore ?
      selected[selected.length - 1].id :
      null,
    prototype: true as const,
  });
};
