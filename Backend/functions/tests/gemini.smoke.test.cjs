
const {test} = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");

// Live inference is explicit, synthetic-only, and forbidden in CI.
const RUN_LIVE = process.env.RUN_GEMINI_LIVE_TEST === "true";
const SKIP_REASON = process.env.CI === "true" ?
  "Skipped: live inference is disabled in CI" :
  (!RUN_LIVE ? "Skipped: RUN_GEMINI_LIVE_TEST !== true" : false);

test("Live smoke: full DocumentExtractionService pipeline with real Gemini", {
  skip: SKIP_REASON || false,
  timeout: 60000,
}, async () => {
  assert.ok(process.env.GEMINI_API_KEY?.trim(), "Gemini API key is missing");
  assert.ok(process.env.GEMINI_MODEL?.trim(), "Gemini model is missing");

  // Dynamic imports only when actually running
  const {
    GeminiDocumentExtractionProvider,
  } = require("../lib/documents/geminiExtractionProvider");

  const {
    DocumentExtractionService,
    AUTOMATED_DISCLAIMER,
  } = require("../lib/documents/documentExtractionService");

  // 1. Generate an explicitly fictional, watermarked image in memory.
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800">
      <rect width="1200" height="800" fill="white"/>
      <g font-family="sans-serif" fill="black">
        <text x="60" y="80" font-size="32">SYNTHETIC TEST DOCUMENT</text>
        <text x="60" y="160" font-size="48">BIRTH CERTIFICATE</text>
        <text x="60" y="260" font-size="30">Name: TEST PERSON A</text>
        <text x="60" y="340" font-size="30">Date of Birth: 2000-01-01</text>
        <text x="60" y="420" font-size="30">Registration: SYN-BC-001</text>
        <text x="60" y="680" font-size="26" fill="red">
          AI KASTHIRAM 2026 - SYNTHETIC TEST FIXTURE
        </text>
        <text x="60" y="730" font-size="28" fill="red">
          NOT AN OFFICIAL DOCUMENT
        </text>
      </g>
    </svg>`;
  const syntheticImage = await sharp(Buffer.from(svg))
    .jpeg({quality: 90})
    .toBuffer();

  // 2. Create real Gemini provider (uses explicit env configuration).
  const provider = new GeminiDocumentExtractionProvider();

  // 3. Create service with real provider
  const service = new DocumentExtractionService(provider);

  // 4. Process through full pipeline
  const result = await service.processDocument({
    documentType: "birth_certificate",
    mimeType: "image/jpeg",
    content: syntheticImage,
    sizeBytes: syntheticImage.length,
  });

  // 5. Validate result structure
  assert.equal(result.provider, "gemini");
  assert.equal(result.simulated, false);
  assert.equal(result.disclaimer, AUTOMATED_DISCLAIMER);
  assert.equal(result.manualVerificationRequired, true);
  assert.equal(result.declaredDocumentType, "birth_certificate");
  assert.ok(typeof result.extractedAt === "string");
  assert.ok(!Number.isNaN(Date.parse(result.extractedAt)));

  // Verify the expected result, not merely an allowed enum.
  assert.equal(result.detectedDocumentType, "birth_certificate");
  assert.equal(result.documentTypeComparison, "match");
  assert.equal(result.isTypeMatch, true);
  assert.equal(result.readable, true);
  assert.equal(result.status, "needs_review");

  // Readability structure
  assert.ok(typeof result.readability === "object");
  assert.ok(typeof result.readability.assessed === "boolean");
  assert.ok(Array.isArray(result.readability.issues));

  // validateAiExtractionPayload passed implicitly
  // (service calls it before assembling result)

  console.log("Live smoke test passed. Result:", {
    provider: result.provider,
    simulated: result.simulated,
    detectedDocumentType: result.detectedDocumentType,
    documentTypeComparison: result.documentTypeComparison,
    status: result.status,
    manualVerificationRequired: result.manualVerificationRequired,
    readable: result.readable,
    readabilityIssues: result.readability.issues,
  });
});
