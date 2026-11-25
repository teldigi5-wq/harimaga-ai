import {
  createHash,
  timingSafeEqual,
} from "node:crypto";
import {types} from "node:util";
import {
  MAX_DOCUMENT_BYTES,
} from "../documents/documentValidation";
import {
  isDocumentSha256,
} from "./documentStorageValidation";

const getDocumentByteLength = (
  content: unknown
): number | null => {
  if (
    !types.isUint8Array(content) ||
    !Buffer.isBuffer(content)
  ) {
    return null;
  }

  const byteLength: unknown = Reflect.get(
    Uint8Array.prototype,
    "byteLength",
    content
  );

  const backingBuffer: unknown = Reflect.get(
    Uint8Array.prototype,
    "buffer",
    content
  );

  if (
    !types.isArrayBuffer(backingBuffer) ||
    typeof byteLength !== "number" ||
    !Number.isSafeInteger(byteLength) ||
    byteLength <= 0 ||
    byteLength > MAX_DOCUMENT_BYTES
  ) {
    return null;
  }

  return byteLength;
};

export const computeDocumentSha256 = (
  content: unknown
): string => {
  if (
    getDocumentByteLength(content) === null ||
    !Buffer.isBuffer(content)
  ) {
    throw new TypeError("Invalid document integrity content.");
  }

  return createHash("sha256")
    .update(content)
    .digest("hex");
};

export const verifyDocumentIntegrity = (
  content: unknown,
  expectedHash: unknown,
  expectedSizeBytes: unknown
): boolean => {
  const byteLength = getDocumentByteLength(content);

  if (
    byteLength === null ||
    byteLength !== expectedSizeBytes ||
    !isDocumentSha256(expectedHash) ||
    !Buffer.isBuffer(content)
  ) {
    return false;
  }

  const actualDigest = createHash("sha256")
    .update(content)
    .digest();

  const expectedDigest = Buffer.from(
    expectedHash,
    "hex"
  );

  return timingSafeEqual(
    actualDigest,
    expectedDigest
  );
};
