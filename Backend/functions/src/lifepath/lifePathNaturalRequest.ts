import {HttpsError} from "firebase-functions/v2/https";
import {readExactReviewRecord} from "../reviews/reviewValidation";

export const MAX_NATURAL_LIFEPATH_BYTES = 720;
export const MAX_NATURAL_LIFEPATH_CHARACTERS = 240;

// Conservative character boundary for fictional scenarios, not a PII detector.
// Use the constructor to keep the existing TypeScript ES2017 target.
const allowed = new RegExp(
  "^(?:[\\p{L}\\p{M} .,?!'’\\-]|\\u200c|\\u200d)+$", "u"
);
const hasLetter = new RegExp("\\p{L}", "u");

const invalid = (): never => {
  throw new HttpsError("invalid-argument", "Invalid fictional scenario.");
};

export const parseNaturalLifePathRequest = (input: unknown) => {
  const record = readExactReviewRecord(input, [
    "text", "language", "acknowledgeSyntheticOnly",
  ]);
  if (!record || typeof record.text !== "string" ||
    record.acknowledgeSyntheticOnly !== true ||
    (record.language !== "en" && record.language !== "si" &&
      record.language !== "ta") ||
    Buffer.byteLength(record.text, "utf8") > MAX_NATURAL_LIFEPATH_BYTES ||
    !allowed.test(record.text) || /[\r\n]/.test(record.text)) {
    return invalid();
  }
  const text = record.text.normalize("NFC").trim();
  if (!hasLetter.test(text) ||
    [...text].length > MAX_NATURAL_LIFEPATH_CHARACTERS ||
    Buffer.byteLength(text, "utf8") > MAX_NATURAL_LIFEPATH_BYTES ||
    !allowed.test(text) || /[a-z]\.[a-z]/i.test(text)) {
    return invalid();
  }
  return Object.freeze({text, language: record.language,
    acknowledgeSyntheticOnly: true as const});
};
