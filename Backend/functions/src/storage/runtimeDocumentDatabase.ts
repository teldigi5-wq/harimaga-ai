import {HttpsError} from "firebase-functions/v2/https";
import {
  requireHostedRuntime,
  resolveApplicationRuntimeMode,
} from "../security/runtimeMode";
import {
  assertLocalDocumentStorageEnvironment,
} from "./storageEnvironment";
import {
  openPrivateDocumentDatabase,
} from "./openPrivateDocumentDatabase";
import type {
  PrivateDocumentDatabase,
} from "./openPrivateDocumentDatabase";
import {
  openHostedFirestoreDocumentStorage,
} from "./hostedFirestoreDocumentStorage";

export const assertRuntimeDocumentEnvironment = (): void => {
  if (resolveApplicationRuntimeMode(process.env) === "hosted") {
    requireHostedRuntime();
    return;
  }
  assertLocalDocumentStorageEnvironment();
};

// This selector does not grant access. Callers must authorize each
// protected operation and enforce the hosted input and usage policy.
export const openRuntimeDocumentDatabase = (): PrivateDocumentDatabase => {
  assertRuntimeDocumentEnvironment();
  if (resolveApplicationRuntimeMode(process.env) === "local") {
    return openPrivateDocumentDatabase();
  }
  const storage = openHostedFirestoreDocumentStorage();
  if (storage.providerId !== "firestore_hosted") {
    throw new HttpsError("internal", "Invalid storage provider.");
  }
  return Object.freeze({storage, close: (): void => {
    // The shared Admin SDK client is owned by the server runtime.
  }});
};
