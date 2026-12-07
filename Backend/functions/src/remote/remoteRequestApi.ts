import {HttpsError, onCall} from "firebase-functions/v2/https";
import {db} from "../config/firebase";
import {verifyDemoCallableIdentity} from "../security/callableAuthorization";
import {readAuthorizationGrant} from "../security/authorizationRepository";
import {requireAuthorizedRole} from "../security/authorizationGuards";
import {resolveApplicationRuntimeMode} from "../security/runtimeMode";
import {
  advanceRemoteRequest, parseRemoteInput, validateRemoteRecord,
  isRemoteListRequest, remoteServices, remoteDepartments,
  parseOfficerRemoteInput, completeRemoteReview, transitionRemoteReview,
  RemoteService, RemoteRecord,
  parseDemoPaymentInput, demoPaymentServices, demoPaymentBill,
  validateDemoPayment, settleDemoPayment,
} from "./remoteRequestModel";

export const manageRemoteDemoRequest = onCall({
  region: "asia-south1",
  maxInstances: 1,
  timeoutSeconds: 30,
}, async (request) => {
  // Never operate in a real government or hosted production environment.
  if (resolveApplicationRuntimeMode(process.env) !== "local" ||
      process.env.FUNCTIONS_EMULATOR !== "true" ||
      process.env.GCLOUD_PROJECT !== "demo-harimaga-ai" ||
      !["127.0.0.1:8080", "localhost:8080"].includes(
        process.env.FIRESTORE_EMULATOR_HOST ?? ""
      )) {
    throw new HttpsError("failed-precondition", "Local demonstration only.");
  }
  const identity = await verifyDemoCallableIdentity(request);
  const officer = parseOfficerRemoteInput(request.data);
  const list = isRemoteListRequest(request.data);
  const payment = parseDemoPaymentInput(request.data);
  const input = list || officer || payment ? null :
    parseRemoteInput(request.data);
  const result = await db.runTransaction(async (transaction) => {
    const grant = await readAuthorizationGrant(
      identity.uid, identity.claimedRole, identity.claimedVersion, transaction
    );
    if (officer) {
      requireAuthorizedRole(grant, "officer");
      if (grant.role !== "officer" ||
          !Object.values(remoteDepartments).includes(grant.departmentId)) {
        throw new HttpsError("permission-denied", "Department access denied.");
      }
      const department = grant.departmentId;
      const queue = db.collection("remoteDemoQueues").doc(department)
        .collection("pending");
      const resolveEntry = async (
        snapshot: FirebaseFirestore.DocumentSnapshot
      ): Promise<{
        record: RemoteRecord;
        ref: FirebaseFirestore.DocumentReference;
      }> => {
        const entry = snapshot.data();
        if (!entry || Object.keys(entry).length !== 2 ||
            typeof entry.ownerUid !== "string" ||
            !/^[A-Za-z0-9_-]{1,128}$/.test(entry.ownerUid) ||
            !remoteServices.includes(entry.service as RemoteService) ||
            remoteDepartments[entry.service as RemoteService] !== department) {
          throw new HttpsError("data-loss", "Invalid queue entry.");
        }
        const ref = db.collection("remoteDemoRequests").doc(entry.ownerUid)
          .collection("services").doc(entry.service);
        const record = validateRemoteRecord(
          (await transaction.get(ref)).data(), entry.service
        );
        if (record.reference !== snapshot.id ||
            !["received", "in_review"].includes(record.status)) {
          throw new HttpsError("data-loss", "Invalid pending request.");
        }
        return {record, ref};
      };
      if (officer.action === "officer_list") {
        const snapshots = await transaction.get(queue.limit(25));
        const records = [];
        for (const snapshot of snapshots.docs) {
          records.push((await resolveEntry(snapshot)).record);
        }
        return {prototype: true, records};
      }
      const pending = await transaction.get(queue.doc(officer.reference));
      if (!pending.exists) {
        throw new HttpsError("not-found", "Pending request not found.");
      }
      const {record, ref} = await resolveEntry(pending);
      const next = officer.action === "officer_complete" ?
        completeRemoteReview(record, department, officer.checks,
          officer.revision) :
        transitionRemoteReview(record, department, officer.revision,
          officer.action);
      transaction.set(ref, next);
      if (next.status !== "in_review") transaction.delete(pending.ref);
      const auditId = next.status === "demo_completed" ? record.reference :
        record.reference + "-" + next.revision;
      transaction.create(db.collection("remoteDemoReviewAudit")
        .doc(auditId), {officerUid: identity.uid, department,
        service: record.service, prototype: true, outcome: next.status,
        revision: next.revision,
        checks: officer.action === "officer_complete" ?
          [...officer.checks] : []});
      return {prototype: true, record: next};
    }
    requireAuthorizedRole(grant, "citizen");
    if (payment) {
      const bills = db.collection("remoteDemoPayments").doc(identity.uid)
        .collection("bills");
      if (payment.action === "payment_list") {
        const snapshots = await transaction.getAll(
          ...demoPaymentServices.map((service) => bills.doc(service))
        );
        return {prototype: true, payments: snapshots.map((snapshot, i) =>
          snapshot.exists ?
            validateDemoPayment(snapshot.data(), demoPaymentServices[i]) :
            demoPaymentBill(demoPaymentServices[i]))};
      }
      const ref = bills.doc(payment.service);
      const snapshot = await transaction.get(ref);
      const previous = snapshot.exists ?
        validateDemoPayment(snapshot.data(), payment.service) : null;
      const next = settleDemoPayment(payment.service, previous);
      if (!previous) transaction.create(ref, next);
      return {prototype: true, payment: next};
    }
    const services = db.collection("remoteDemoRequests").doc(identity.uid)
      .collection("services");
    if (!input) {
      const snapshots = await transaction.getAll(
        ...remoteServices.map((service) => services.doc(service))
      );
      return {prototype: true, records: snapshots.flatMap((snapshot, index) =>
        snapshot.exists ?
          [validateRemoteRecord(snapshot.data(), remoteServices[index])] : []
      )};
    }
    const ref = services.doc(input.service);
    const snapshot = await transaction.get(ref);
    const previous = snapshot.exists ?
      validateRemoteRecord(snapshot.data(), input.service) : null;
    const next = advanceRemoteRequest(input, previous);
    if (next && next !== previous) {
      const pending = db.collection("remoteDemoQueues")
        .doc(remoteDepartments[input.service]).collection("pending")
        .doc(next.reference);
      if (!previous || input.action === "resubmit") {
        transaction.create(pending, {ownerUid: identity.uid,
          service: input.service});
      } else {
        transaction.delete(pending);
      }
      transaction.set(ref, next);
    }
    return {prototype: true, record: next};
  });
  request.rawRequest.res?.setHeader("Cache-Control", "no-store");
  return result;
});
