import {types} from "node:util";
import {HttpsError} from "firebase-functions/v2/https";
import {
  validateDocumentRequest,
} from "../documents/documentRequestValidation";
import {
  validateDocumentFile,
} from "../documents/documentValidation";
import {
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_PIXELS,
  sanitizeDocumentImage,
} from "../documents/imageSanitization";
import type {
  DeclaredDocumentType,
} from "../documents/extractionTypes";
import {
  DOCUMENT_STORAGE_MIME_TYPE,
  SanitizedDocumentMetadata,
} from "./documentStorageTypes";
import {
  computeDocumentSha256,
  verifyDocumentIntegrity,
} from "./documentIntegrity";

export interface PreparedDocument {
  readonly declaredDocumentType: DeclaredDocumentType;
  readonly content: Buffer;
  readonly metadata: SanitizedDocumentMetadata;
}

const requestFields = [
  "documentType",
  "mimeType",
  "contentBase64",
] as const;

const invalidRequest = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid document preparation request."
  );
};

const snapshotRequest = (
  data: unknown
): Record<string, unknown> => {
  if (
    typeof data !== "object" ||
    data === null ||
    types.isProxy(data) ||
    Array.isArray(data)
  ) {
    return invalidRequest();
  }

  const prototype = Object.getPrototypeOf(data);

  if (
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    return invalidRequest();
  }

  const keys = Reflect.ownKeys(data);

  if (keys.length !== requestFields.length) {
    return invalidRequest();
  }

  const snapshot: Record<string, unknown> =
    Object.create(null);

  for (const field of requestFields) {
    const descriptor =
      Object.getOwnPropertyDescriptor(data, field);

    if (
      !descriptor ||
      descriptor.enumerable !== true ||
      !Object.prototype.hasOwnProperty.call(
        descriptor,
        "value"
      )
    ) {
      return invalidRequest();
    }

    snapshot[field] = descriptor.value;
  }

  return snapshot;
};

export const prepareDocumentForStorage = async (
  data: unknown
): Promise<PreparedDocument> => {
  const request = validateDocumentRequest(
    snapshotRequest(data)
  );

  const sanitized = await sanitizeDocumentImage(
    request.content,
    request.mimeType
  );

  const content = Buffer.from(sanitized.content);

  const validated = validateDocumentFile(
    content,
    DOCUMENT_STORAGE_MIME_TYPE
  );

  if (
    sanitized.mimeType !== DOCUMENT_STORAGE_MIME_TYPE ||
    sanitized.sizeBytes !== validated.sizeBytes ||
    !Number.isSafeInteger(sanitized.width) ||
    !Number.isSafeInteger(sanitized.height) ||
    sanitized.width <= 0 ||
    sanitized.height <= 0 ||
    sanitized.width > MAX_IMAGE_DIMENSION ||
    sanitized.height > MAX_IMAGE_DIMENSION ||
    sanitized.width * sanitized.height > MAX_IMAGE_PIXELS
  ) {
    throw new HttpsError(
      "internal",
      "Unable to prepare document metadata."
    );
  }

  const metadata: SanitizedDocumentMetadata =
    Object.freeze({
      mimeType: DOCUMENT_STORAGE_MIME_TYPE,
      contentSha256: computeDocumentSha256(content),
      sizeBytes: validated.sizeBytes,
      width: sanitized.width,
      height: sanitized.height,
    });

  if (
    !verifyDocumentIntegrity(
      content,
      metadata.contentSha256,
      metadata.sizeBytes
    )
  ) {
    throw new HttpsError(
      "internal",
      "Unable to verify prepared document integrity."
    );
  }

  return Object.freeze({
    declaredDocumentType: request.documentType,
    content,
    metadata,
  });
};
