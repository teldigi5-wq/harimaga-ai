
import {HttpsError} from "firebase-functions/v2/https";
import {
  ReadabilityIssue,
  SUPPORTED_READABILITY_ISSUES,
  ValidatedAiExtractionPayload,
} from "./extractionTypes";

const ALLOWED_AI_KEYS = [
  "detectedDocumentType",
  "confidence",
  "isReadable",
  "readabilityIssues",
];

export const validateAiExtractionPayload = (
  data: unknown
): ValidatedAiExtractionPayload => {
  if (
    typeof data !== "object" ||
    data === null ||
    Array.isArray(data)
  ) {
    throw new HttpsError(
      "internal",
      "Malformed AI provider payload."
    );
  }

  const proto = Object.getPrototypeOf(data);
  if (proto !== Object.prototype && proto !== null) {
    throw new HttpsError(
      "internal",
      "Malformed AI provider payload."
    );
  }

  const input = data as Record<string, unknown>;

  for (const key in input) {
    if (Object.prototype.hasOwnProperty.call(input, key)) {
      if (!ALLOWED_AI_KEYS.includes(key)) {
        throw new HttpsError(
          "internal",
          "Unexpected fields in AI provider response."
        );
      }
    } else {
      throw new HttpsError(
        "internal",
        "Unexpected fields in AI provider response."
      );
    }
  }

  const ownKeys = Object.keys(input);
  if (ownKeys.some((key) => !ALLOWED_AI_KEYS.includes(key))) {
    throw new HttpsError(
      "internal",
      "Unexpected fields in AI provider response."
    );
  }

  for (const requiredKey of ALLOWED_AI_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(input, requiredKey)) {
      throw new HttpsError(
        "internal",
        "Missing required fields in AI provider response."
      );
    }
  }

  if (
    input.detectedDocumentType !== "birth_certificate" &&
    input.detectedDocumentType !== "national_identity_card" &&
    input.detectedDocumentType !== "unknown"
  ) {
    throw new HttpsError(
      "internal",
      "Unsupported AI document classification."
    );
  }

  if (input.confidence !== null) {
    if (
      typeof input.confidence !== "number" ||
      !Number.isFinite(input.confidence) ||
      input.confidence < 0 ||
      input.confidence > 1
    ) {
      throw new HttpsError(
        "internal",
        "Invalid AI confidence score."
      );
    }
  }

  if (
    input.isReadable !== null &&
    typeof input.isReadable !== "boolean"
  ) {
    throw new HttpsError(
      "internal",
      "Invalid AI readability flag."
    );
  }

  if (!Array.isArray(input.readabilityIssues)) {
    throw new HttpsError(
      "internal",
      "Invalid AI readability issues format."
    );
  }

  if (
    input.isReadable === null &&
    input.readabilityIssues.length > 0
  ) {
    throw new HttpsError(
      "internal",
      "Unexpected readability issues for unassessed document."
    );
  }

  if (
    input.readabilityIssues.length >
    SUPPORTED_READABILITY_ISSUES.length
  ) {
    throw new HttpsError(
      "internal",
      "Excessive AI readability issues."
    );
  }

  for (const issue of input.readabilityIssues) {
    if (
      typeof issue !== "string" ||
      !SUPPORTED_READABILITY_ISSUES.includes(
        issue as ReadabilityIssue
      )
    ) {
      throw new HttpsError(
        "internal",
        "Unsupported AI readability issue code."
      );
    }
  }

  const uniqueIssues = new Set(input.readabilityIssues);
  if (uniqueIssues.size !== input.readabilityIssues.length) {
    throw new HttpsError(
      "internal",
      "Duplicate AI readability issues detected."
    );
  }

  return {
    detectedDocumentType: input.detectedDocumentType,
    confidence: input.confidence,
    isReadable: input.isReadable,
    readabilityIssues: [
      ...(input.readabilityIssues as ReadabilityIssue[]),
    ],
  };
};
