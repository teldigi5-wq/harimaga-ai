
import {HttpsError} from "firebase-functions/v2/https";

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export type SupportedDocumentMime =
  "image/jpeg" | "image/png";

export interface ValidatedDocument {
  mimeType: SupportedDocumentMime;
  sizeBytes: number;
}

const JPEG_SIGNATURE = Buffer.from([
  0xff, 0xd8, 0xff,
]);

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47,
  0x0d, 0x0a, 0x1a, 0x0a,
]);

export const validateDocumentFile = (
  data: unknown,
  mimeType: unknown
): ValidatedDocument => {
  if (!Buffer.isBuffer(data)) {
    throw new HttpsError(
      "invalid-argument",
      "Invalid document data."
    );
  }

  if (data.length === 0) {
    throw new HttpsError(
      "invalid-argument",
      "Document cannot be empty."
    );
  }

  if (data.length > MAX_DOCUMENT_BYTES) {
    throw new HttpsError(
      "invalid-argument",
      "Document exceeds the maximum allowed size."
    );
  }

  if (
    mimeType !== "image/jpeg" &&
    mimeType !== "image/png"
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Unsupported document format."
    );
  }

  const expectedSignature = mimeType === "image/jpeg" ?
    JPEG_SIGNATURE : PNG_SIGNATURE;

  const actualSignature = data.subarray(
    0,
    expectedSignature.length
  );

  if (!actualSignature.equals(expectedSignature)) {
    throw new HttpsError(
      "invalid-argument",
      "Document content does not match its declared format."
    );
  }

  return {
    mimeType,
    sizeBytes: data.length,
  };
};
