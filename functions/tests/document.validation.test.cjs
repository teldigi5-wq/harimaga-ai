
const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  validateDocumentFile,
  MAX_DOCUMENT_BYTES,
} = require("../lib/documents/documentValidation");

const jpegFixture = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0,
  0x00, 0x01,
]);

const pngFixture = Buffer.from([
  0x89, 0x50, 0x4e, 0x47,
  0x0d, 0x0a, 0x1a, 0x0a,
]);

function expectInvalid(callback) {
  assert.throws(callback, {
    code: "invalid-argument",
  });
}

test("JPEG signature is accepted", () => {
  const result = validateDocumentFile(
    jpegFixture,
    "image/jpeg"
  );

  assert.equal(result.mimeType, "image/jpeg");
  assert.equal(result.sizeBytes, jpegFixture.length);
});

test("PNG signature is accepted", () => {
  const result = validateDocumentFile(
    pngFixture,
    "image/png"
  );

  assert.equal(result.mimeType, "image/png");
  assert.equal(result.sizeBytes, pngFixture.length);
});

test("Empty document is rejected", () => {
  expectInvalid(() => {
    validateDocumentFile(Buffer.alloc(0), "image/jpeg");
  });
});

test("Oversized document is rejected", () => {
  expectInvalid(() => {
    validateDocumentFile(
      Buffer.alloc(MAX_DOCUMENT_BYTES + 1),
      "image/jpeg"
    );
  });
});

test("Unsupported MIME type is rejected", () => {
  expectInvalid(() => {
    validateDocumentFile(
      jpegFixture,
      "application/pdf"
    );
  });
});

test("Mismatched file signature is rejected", () => {
  expectInvalid(() => {
    validateDocumentFile(
      pngFixture,
      "image/jpeg"
    );
  });
});

test("Non-binary document data is rejected", () => {
  expectInvalid(() => {
    validateDocumentFile(
      "invalid-document",
      "image/jpeg"
    );
  });
});

test("Truncated file signature is rejected", () => {
  expectInvalid(() => {
    validateDocumentFile(
      Buffer.from([0xff, 0xd8]),
      "image/jpeg"
    );
  });
});
