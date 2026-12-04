import {createHash} from "node:crypto";
import {HttpsError} from "firebase-functions/v2/https";
import {resolveApplicationRuntimeMode} from "../security/runtimeMode";
import {
  HOSTED_MAX_OBJECT_BYTES,
  HOSTED_MAX_VERSION,
} from "./hostedFirestoreDocumentStorage";

// Exact bytes from the pinned, non-personal frontend acceptance fixture.
export const HOSTED_FIXTURE_SHA256 =
  "904d54556a6bb5631ec0a230eb8e584c2d70de168ea31a8631d0bb0b8aa126b5";

export const assertHostedEvidencePayload = (payload: {
  mimeType: unknown;
  contentBase64: unknown;
}): void => {
  if (payload.mimeType !== "image/png" ||
    typeof payload.contentBase64 !== "string" ||
    payload.contentBase64.length > Math.ceil(HOSTED_MAX_OBJECT_BYTES / 3) * 4) {
    throw new HttpsError("invalid-argument", "Use the bundled demo image.");
  }
  const bytes = Buffer.from(payload.contentBase64, "base64");
  if (bytes.length === 0 || bytes.length > HOSTED_MAX_OBJECT_BYTES ||
    bytes.toString("base64") !== payload.contentBase64 ||
    createHash("sha256").update(bytes).digest("hex") !==
      HOSTED_FIXTURE_SHA256) {
    throw new HttpsError("invalid-argument", "Use the bundled demo image.");
  }
};

export const assertRuntimeEvidencePayload = (payload: {
  mimeType: unknown;
  contentBase64: unknown;
}): void => {
  if (resolveApplicationRuntimeMode(process.env) === "hosted") {
    assertHostedEvidencePayload(payload);
  }
};

export const assertRuntimePreparedSize = (size: number): void => {
  if (resolveApplicationRuntimeMode(process.env) === "hosted" &&
    (!Number.isSafeInteger(size) || size < 1 ||
      size > HOSTED_MAX_OBJECT_BYTES)) {
    throw new HttpsError("invalid-argument", "Demo image size limit reached.");
  }
};

export const assertRuntimeVersionLimit = (version: number): void => {
  if (resolveApplicationRuntimeMode(process.env) === "hosted" &&
    (!Number.isSafeInteger(version) || version < 1 ||
      version > HOSTED_MAX_VERSION)) {
    throw new HttpsError("resource-exhausted", "Demo version limit reached.");
  }
};
