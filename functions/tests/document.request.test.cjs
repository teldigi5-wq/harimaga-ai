
const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  validateDocumentRequest,
  MAX_BASE64_LENGTH,
} = require("../lib/documents/documentRequestValidation");

const jpegFixture = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0,
  0x00, 0x01,
]);

const pngFixture = Buffer.from([
  0x89, 0x50, 0x4e, 0x47,
  0x0d, 0x0a, 0x1a, 0x0a,
]);

const validRequest = {
  documentType: "national_identity_card",
  mimeType: "image/jpeg",
  contentBase64: jpegFixture.toString("base64"),
};

function expectInvalid(data) {
  assert.throws(
    () => validateDocumentRequest(data),
    {code: "invalid-argument"}
  );
}

test("Valid NIC JPEG request is accepted", () => {
  const result = validateDocumentRequest(validRequest);

  assert.equal(
    result.documentType,
    "national_identity_card"
  );

  assert.equal(result.mimeType, "image/jpeg");
  assert.equal(result.sizeBytes, jpegFixture.length);
  assert.deepEqual(result.content, jpegFixture);
});

test("Valid birth certificate PNG request is accepted", () => {
  const result = validateDocumentRequest({
    documentType: "birth_certificate",
    mimeType: "image/png",
    contentBase64: pngFixture.toString("base64"),
  });

  assert.equal(result.documentType, "birth_certificate");
  assert.equal(result.mimeType, "image/png");
  assert.deepEqual(result.content, pngFixture);
});

test("Null request is rejected", () => {
  expectInvalid(null);
});

test("Array request is rejected", () => {
  expectInvalid([validRequest]);
});

test("Unsupported document type is rejected", () => {
  expectInvalid({
    ...validRequest,
    documentType: "unsupported_document",
  });
});

test("Unexpected user ID is rejected", () => {
  expectInvalid({
    ...validRequest,
    uid: "another-user-id",
  });
});

test("Unexpected extraction fields are rejected", () => {
  expectInvalid({
    ...validRequest,
    verified: true,
    status: "ready",
  });
});

test("Missing required fields are rejected", () => {
  expectInvalid({
    documentType: "national_identity_card",
  });
});

test("Empty Base64 content is rejected", () => {
  expectInvalid({
    ...validRequest,
    contentBase64: "",
  });
});

test("Non-string Base64 content is rejected", () => {
  expectInvalid({
    ...validRequest,
    contentBase64: 12345,
  });
});

test("Malformed Base64 content is rejected", () => {
  expectInvalid({
    ...validRequest,
    contentBase64: "%%%invalid%%%",
  });
});

test("Non-canonical Base64 content is rejected", () => {
  expectInvalid({
    ...validRequest,
    contentBase64:
      validRequest.contentBase64 + "\n",
  });
});

test("Oversized Base64 content is rejected", () => {
  expectInvalid({
    ...validRequest,
    contentBase64: "A".repeat(MAX_BASE64_LENGTH + 1),
  });
});

test("Unsupported MIME type is rejected", () => {
  expectInvalid({
    ...validRequest,
    mimeType: "application/pdf",
  });
});

test("Mismatched document signature is rejected", () => {
  expectInvalid({
    ...validRequest,
    mimeType: "image/png",
  });
});

test("Base64 data URL is rejected", () => {
  expectInvalid({
    ...validRequest,
    contentBase64:
      "data:image/jpeg;base64," +
      validRequest.contentBase64,
  });
});