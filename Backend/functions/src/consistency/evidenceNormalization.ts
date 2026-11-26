import type {
  NormalizedEvidence,
} from "./consistencyTypes";

const missing = (): NormalizedEvidence =>
  Object.freeze({
    status: "missing" as const,
  });

const invalid = (): NormalizedEvidence =>
  Object.freeze({
    status: "invalid" as const,
  });

const valid = (value: string): NormalizedEvidence =>
  Object.freeze({
    status: "valid" as const,
    value,
  });

const permittedName = new RegExp(
  "^[\\p{L}\\p{M} .'’\\-\\u200D]+$",
  "u"
);

const containsLetter = new RegExp("\\p{L}", "u");

export const normalizeFullName = (
  input: unknown
): NormalizedEvidence => {
  if (input === null || input === undefined) {
    return missing();
  }

  if (
    typeof input !== "string" ||
    input.length > 256
  ) {
    return invalid();
  }

  // Reject control characters before normalization.

  if (/\p{Cc}/u.test(input)) {
    return invalid();
  }

  const name = input
    .normalize("NFC")
    .replace(/[\u0020\u00a0]+/g, " ")
    .replace(/^ +| +$/g, "")
    .toLowerCase()
    .normalize("NFC");

  if (name.length === 0) {
    return missing();
  }

  if (
    name.length > 256 ||
    !permittedName.test(name) ||
    !containsLetter.test(name)
  ) {
    return invalid();
  }

  return valid(name);
};

const isLeapYear = (year: number): boolean =>
  year % 4 === 0 &&
  (year % 100 !== 0 || year % 400 === 0);

export const normalizeDateOfBirth = (
  input: unknown,
  nowMs: number = Date.now()
): NormalizedEvidence => {
  if (
    !Number.isSafeInteger(nowMs) ||
    nowMs <= 0 ||
    Number.isNaN(new Date(nowMs).getTime())
  ) {
    return invalid();
  }

  if (
    input === null ||
    input === undefined ||
    input === ""
  ) {
    return missing();
  }

  if (
    typeof input !== "string" ||
    input.length !== 10
  ) {
    return invalid();
  }

  const match =
    /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/
      .exec(input);

  if (!match || match[0] !== input) {
    return invalid();
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1
  ) {
    return invalid();
  }

  const monthDays = [
    31,
    isLeapYear(year) ? 29 : 28,
    31, 30, 31, 30,
    31, 31, 30, 31,
    30, 31,
  ];

  if (day > monthDays[month - 1]) {
    return invalid();
  }

  const today = new Date(nowMs)
    .toISOString()
    .slice(0, 10);

  if (input > today) {
    return invalid();
  }

  return valid(input);
};
