"use strict";

// Transport boundary only. The production adapter must supply all dependencies.
const ENDPOINTS = Object.freeze([
  "verifyBackendAccess", "getAccessContext", "createAssessment",
  "listServices", "getServiceCategories", "getServiceRequirements",
  "evaluateServiceRequirements", "uploadDocument", "replaceDocument",
  "getDocument", "verifyDocumentConsistency", "assessApplicationReadiness",
  "submitApplication", "claimApplicationReview", "getApplicationReviewEvidence",
  "completeApplicationReview", "listMyApplications", "getMyApplicationStatus",
  "listDepartmentApplications", "getMyApplicationNotifications",
  "listAppointmentSlots", "reserveAppointment", "getMyAppointment",
  "cancelAppointment", "getMyAppointmentQueue", "getDepartmentAppointmentQueue",
  "advanceAppointmentQueue",
]);
const MAX_REQUEST_BYTES = 512 * 1024;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const ERRORS = Object.freeze({
  "invalid-argument": [400, "INVALID_ARGUMENT", "Invalid request."],
  "unauthenticated": [401, "UNAUTHENTICATED", "Please sign in again."],
  "permission-denied": [403, "PERMISSION_DENIED", "Competition access denied."],
  "not-found": [404, "NOT_FOUND", "Resource unavailable."],
  "already-exists": [409, "ALREADY_EXISTS", "Resource already exists."],
  "aborted": [409, "ABORTED", "Operation conflict."],
  "failed-precondition": [400, "FAILED_PRECONDITION", "Operation unavailable."],
  "resource-exhausted": [429, "RESOURCE_EXHAUSTED", "Demonstration limit reached."],
  "deadline-exceeded": [504, "DEADLINE_EXCEEDED", "Request deadline exceeded."],
  "unavailable": [503, "UNAVAILABLE", "Service unavailable."],
  "data-loss": [500, "DATA_LOSS", "Evidence unavailable."],
  "internal": [500, "INTERNAL", "Unable to complete request."],
});
const fault = (code) => Object.assign(new Error(code), {code});
const reply = (status, value) => new Response(JSON.stringify(value), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  },
});
const failure = (code, override) => {
  const [status, label, message] = Object.hasOwn(ERRORS, code) ? ERRORS[code] : ERRORS.internal;
  return reply(override ?? status, {error: {status: label, message}});
};

async function readEnvelope(request) {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d{1,9}$/.test(length) || Number(length) > MAX_REQUEST_BYTES)) {
    throw fault("invalid-argument");
  }
  if (!request.body) throw fault("invalid-argument");
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw fault("invalid-argument");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  if (length !== null && Number(length) !== size) throw fault("invalid-argument");
  let envelope;
  try {
    envelope = JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(Buffer.concat(chunks)));
  } catch {
    throw fault("invalid-argument");
  }
  if (!envelope || Object.getPrototypeOf(envelope) !== Object.prototype ||
      Object.keys(envelope).length !== 1 || !Object.hasOwn(envelope, "data")) {
    throw fault("invalid-argument");
  }
  return envelope.data;
}

function createHostedGateway(dependencies) {
  for (const name of ["configuration", "authorize", "reserve", "invoke"]) {
    if (typeof dependencies?.[name] !== "function") throw new TypeError("Missing gateway dependency.");
  }
  const {configuration, authorize, reserve, invoke} = dependencies;
  return async function gateway(request) {
    try {
      const config = configuration();
      if (!config || config.projectId !== "harimaga-ai-2026" ||
          typeof config.origin !== "string" || !Number.isSafeInteger(config.expiresAtMs) ||
          config.expiresAtMs <= Date.now()) throw fault("failed-precondition");
      const allowed = new URL(config.origin);
      if (allowed.origin !== config.origin || allowed.protocol !== "https:" ||
          !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(allowed.hostname) ||
          allowed.port || allowed.username || allowed.password) throw fault("failed-precondition");
      const url = new URL(request.url);
      if (url.origin !== config.origin || request.headers.get("origin") !== config.origin) {
        throw fault("permission-denied");
      }
      const match = /^\/api\/call\/([A-Za-z]+)$/.exec(url.pathname);
      if (url.search || url.hash || !match || !ENDPOINTS.includes(match[1])) {
        throw fault("not-found");
      }
      if (request.method !== "POST") return failure("invalid-argument", 405);
      const contentType = request.headers.get("content-type") ?? "";
      if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(contentType) ||
          request.headers.has("content-encoding")) throw fault("invalid-argument");
      const header = request.headers.get("authorization") ?? "";
      const bearer = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
      if (header.length > 16384 || !bearer || bearer[0] !== header) throw fault("unauthenticated");
      const data = await readEnvelope(request);
      // Only the trusted adapter can produce auth; never use a client UID.
      const auth = await authorize(bearer[1], config);
      if (!auth || typeof auth.uid !== "string" || !/^competition-[a-z0-9-]{1,80}$/.test(auth.uid)) {
        throw fault("permission-denied");
      }
      if (Date.now() >= config.expiresAtMs) throw fault("permission-denied");
      // Required durable quota reservation; no retries or refund here.
      if (await reserve(auth, match[1], config) !== true) throw fault("resource-exhausted");
      if (Date.now() >= config.expiresAtMs) throw fault("permission-denied");
      const result = await invoke(match[1], {data, auth, authorization: header, origin: config.origin});
      const encoded = JSON.stringify({result});
      if (result === undefined || Buffer.byteLength(encoded, "utf8") > MAX_RESPONSE_BYTES) {
        throw fault("internal");
      }
      return new Response(encoded, {status: 200, headers: {
        "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
      }});
    } catch (error) {
      // Never reflect a provider message, stack trace, token or error details.
      return failure(typeof error?.code === "string" ? error.code : "internal");
    }
  };
}
module.exports = {createHostedGateway, ENDPOINTS, MAX_REQUEST_BYTES, MAX_RESPONSE_BYTES};
