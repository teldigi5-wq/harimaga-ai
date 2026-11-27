import {HttpsError} from "firebase-functions/v2/https";

export const DOCUMENT_STORAGE_PROJECT =
  "demo-harimaga-ai" as const;

const authHosts = new Set([
  "127.0.0.1:9099",
  "localhost:9099",
]);

const firestoreHosts = new Set([
  "127.0.0.1:8080",
  "localhost:8080",
]);

const storageHosts = new Set([
  "127.0.0.1:9199",
  "localhost:9199",
]);

const storageSdkHosts = new Set([
  "127.0.0.1:9199",
  "localhost:9199",
  "http://127.0.0.1:9199",
  "http://localhost:9199",
]);

export const isLocalDocumentStorageEnvironment = (
  env: Readonly<NodeJS.ProcessEnv>
): boolean => {
  if (
    env.FUNCTIONS_EMULATOR !== "true" ||
    env.GCLOUD_PROJECT !== DOCUMENT_STORAGE_PROJECT ||
    !authHosts.has(
      env.FIREBASE_AUTH_EMULATOR_HOST ?? ""
    ) ||
    !firestoreHosts.has(
      env.FIRESTORE_EMULATOR_HOST ?? ""
    ) ||
    !storageHosts.has(
      env.FIREBASE_STORAGE_EMULATOR_HOST ?? ""
    )
  ) {
    return false;
  }

  if (
    env.GOOGLE_CLOUD_PROJECT !== undefined &&
    env.GOOGLE_CLOUD_PROJECT !== DOCUMENT_STORAGE_PROJECT
  ) {
    return false;
  }

  if (
    env.GCP_PROJECT !== undefined &&
    env.GCP_PROJECT !== DOCUMENT_STORAGE_PROJECT
  ) {
    return false;
  }

  if (
    env.STORAGE_EMULATOR_HOST !== undefined &&
    !storageSdkHosts.has(
      env.STORAGE_EMULATOR_HOST
    )
  ) {
    return false;
  }

  return true;
};

export const assertLocalDocumentStorageEnvironment =
  (): void => {
    if (
      !isLocalDocumentStorageEnvironment(
        process.env
      )
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Document storage is restricted to local testing."
      );
    }
  };
