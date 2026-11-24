
const {test} = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");

const {
  sanitizeDocumentImage,
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_PIXELS,
} = require("../lib/documents/imageSanitization");

const {
  MAX_DOCUMENT_BYTES,
} = require("../lib/documents/documentValidation");

async function createImage(
  width = 120,
  height = 80,
  format = "jpeg"
) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: "#e2e8f0",
    },
  }).toFormat(format).toBuffer();
}

test("Valid JPEG is sanitized successfully", async () => {
  const input = await createImage();

  const result = await sanitizeDocumentImage(
    input,
    "image/jpeg"
  );

  assert.equal(result.mimeType, "image/jpeg");
  assert.equal(result.width, 120);
  assert.equal(result.height, 80);
  assert.ok(Buffer.isBuffer(result.content));

  const metadata = await sharp(result.content).metadata();

  assert.equal(metadata.format, "jpeg");
});

test("Valid PNG is converted to JPEG", async () => {
  const input = await createImage(120, 80, "png");

  const result = await sanitizeDocumentImage(
    input,
    "image/png"
  );

  const metadata = await sharp(result.content).metadata();

  assert.equal(result.mimeType, "image/jpeg");
  assert.equal(metadata.format, "jpeg");
});

test("Corrupted JPEG is rejected", async () => {
  const input = await createImage();
  const corrupted = input.subarray(0, 32);

  await assert.rejects(
    () => sanitizeDocumentImage(
      corrupted,
      "image/jpeg"
    ),
    {code: "invalid-argument"}
  );
});

test("Fake PNG containing only a signature is rejected", async () => {
  const fake = Buffer.from([
    0x89, 0x50, 0x4e, 0x47,
    0x0d, 0x0a, 0x1a, 0x0a,
  ]);

  await assert.rejects(
    () => sanitizeDocumentImage(fake, "image/png"),
    {code: "invalid-argument"}
  );
});

test("Excessive image dimensions are rejected", async () => {
  const input = await createImage(
    MAX_IMAGE_DIMENSION + 1,
    10,
    "png"
  );

  await assert.rejects(
    () => sanitizeDocumentImage(input, "image/png"),
    {code: "invalid-argument"}
  );
});

test("Excessive decoded pixel count is rejected", async () => {
  const side = Math.floor(Math.sqrt(MAX_IMAGE_PIXELS)) + 1;

  const input = await createImage(
    side,
    side,
    "png"
  );

  await assert.rejects(
    () => sanitizeDocumentImage(input, "image/png"),
    {code: "invalid-argument"}
  );
});

test("EXIF metadata is removed", async () => {
  const original = await createImage();

  const input = await sharp(original)
    .withMetadata({orientation: 1})
    .jpeg()
    .toBuffer();

  const before = await sharp(input).metadata();

  assert.ok(before.exif);

  const result = await sanitizeDocumentImage(
    input,
    "image/jpeg"
  );

  const after = await sharp(result.content).metadata();

  assert.equal(after.exif, undefined);
  assert.equal(after.orientation, undefined);
  assert.equal(after.iptc, undefined);
  assert.equal(after.xmp, undefined);
});

test("EXIF orientation is correctly applied", async () => {
  const original = await createImage(120, 80);

  const input = await sharp(original)
    .withMetadata({orientation: 6})
    .jpeg()
    .toBuffer();

  const result = await sanitizeDocumentImage(
    input,
    "image/jpeg"
  );

  assert.equal(result.width, 80);
  assert.equal(result.height, 120);

  const metadata = await sharp(result.content).metadata();

  assert.equal(metadata.orientation, undefined);
});

test("Transparent PNG receives a white background", async () => {
  const input = await sharp({
    create: {
      width: 32,
      height: 32,
      channels: 4,
      background: {
        r: 0,
        g: 0,
        b: 0,
        alpha: 0,
      },
    },
  }).png().toBuffer();

  const result = await sanitizeDocumentImage(
    input,
    "image/png"
  );

  const metadata = await sharp(result.content).metadata();

  assert.equal(metadata.hasAlpha, false);

  const pixels = await sharp(result.content)
    .raw()
    .toBuffer();

  assert.ok(pixels.every((value) => value >= 250));
});

test("Sanitized output reports correct size within limits", async () => {
  const input = await createImage(800, 600);

  const result = await sanitizeDocumentImage(
    input,
    "image/jpeg"
  );

  assert.ok(result.sizeBytes > 0);
  assert.equal(result.sizeBytes, result.content.length);
  assert.ok(result.sizeBytes <= MAX_DOCUMENT_BYTES);
});
