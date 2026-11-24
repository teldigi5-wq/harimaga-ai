
import {HttpsError} from "firebase-functions/v2/https";
import {
  MAX_DOCUMENT_BYTES,
  validateDocumentFile,
} from "./documentValidation";
import {
  ValidatedDocumentRequest,
} from "./documentTypes";

export const MAX_BASE64_LENGTH =
  Math.ceil(MAX_DOCUMENT_BYTES / 3) * 4;

export const validateDocumentRequest = (
  data: unknown
): ValidatedDocumentRequest => {
  if (
    typeof data !== "object" ||
    data === null ||
    Array.isArray(data)
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Invalid document request."
    );
  }

  const input = data as Record<string, unknown>;

  const allowedFields = [
    "documentType",
    "mimeType",
    "contentBase64",
  ];

  if (
    Object.keys(input).some(
      (key) => !allowedFields.includes(key)
    )
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Unexpected document request fields."
    );
  }

  if (
    input.documentType !== "birth_certificate" &&
    input.documentType !== "national_identity_card"
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Unsupported document type."
    );
  }

  if (
    typeof input.contentBase64 !== "string" ||
    input.contentBase64.length === 0 ||
    input.contentBase64.length > MAX_BASE64_LENGTH
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Invalid document content length."
    );
  }

  const encoded = input.contentBase64;

  const content = Buffer.from(encoded, "base64");

  if (content.toString("base64") !== encoded) {
    throw new HttpsError(
      "invalid-argument",
      "Invalid Base64 document encoding."
    );
  }

  const validated = validateDocumentFile(
    content,
    input.mimeType
  );

  return {
    documentType: input.documentType,
    mimeType: validated.mimeType,
    content,
    sizeBytes: validated.sizeBytes,
  };
};
