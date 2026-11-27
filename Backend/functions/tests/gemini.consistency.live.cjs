"use strict";

const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const sharp = require("sharp");

const NIC = "national_identity_card";
const BIRTH = "birth_certificate";

const NAME = "SYNTHETIC TEST PERSON";
const MATCHING_DATE = "2000-02-29";
const CONFLICTING_DATE = "2000-03-01";

let stage = "configuration";
let requestCount = 0;

async function makeFixture(type, date) {
  const heading = type === NIC
    ? "NATIONAL IDENTITY CARD"
    : "BIRTH CERTIFICATE";

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg"
         width="1200" height="800">
      <rect width="1200" height="800" fill="white"/>

      <rect x="30" y="30"
            width="1140" height="740"
            fill="none" stroke="#334155"
            stroke-width="4"/>

      <g font-family="sans-serif" fill="#111827">
        <text x="70" y="100" font-size="30">
          SYNTHETIC TEST FIXTURE
        </text>

        <text x="70" y="200" font-size="48">
          ${heading}
        </text>

        <text x="70" y="340" font-size="32">
          Full Name: ${NAME}
        </text>

        <text x="70" y="440" font-size="32">
          Date of Birth: ${date}
        </text>

        <text x="70" y="640"
              font-size="28" fill="#b91c1c">
          FICTIONAL DATA - TESTING ONLY
        </text>

        <text x="70" y="700"
              font-size="28" fill="#b91c1c">
          NOT AN OFFICIAL DOCUMENT
        </text>
      </g>
    </svg>
  `;

  return sharp(Buffer.from(svg))
    .jpeg({quality: 90})
    .toBuffer();
}

async function main() {
  if (
    process.env.CI ||
    process.env.GITHUB_ACTIONS ||
    process.env.RUN_GEMINI_CONSISTENCY_LIVE !== "true"
  ) {
    throw new Error("Live execution is not authorized.");
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("Missing API key.");
  }

  // Isolated local test context.
  // No Firebase services are contacted by this script.

  Object.assign(process.env, {
    FUNCTIONS_EMULATOR: "true",
    GCLOUD_PROJECT: "demo-harimaga-ai",
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
    FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199"
  });

  delete process.env.GOOGLE_CLOUD_PROJECT;
  delete process.env.GCP_PROJECT;
  delete process.env.STORAGE_EMULATOR_HOST;

  const {
    VERIFIED_GEMINI_MODEL
  } = require("../lib/config/geminiConfig");

  const {
    DefaultGeminiSdkTransport
  } = require("../lib/documents/geminiExtractionProvider");

  const {
    createGeminiConsistencyExtractor
  } = require("../lib/consistency/geminiConsistencyExtractor");

  const {
    validateConsistencyExtraction
  } = require("../lib/consistency/consistencyExtractionValidation");

  const {
    compareDocumentEvidence
  } = require("../lib/consistency/documentConsistencyEngine");

  assert.equal(
    VERIFIED_GEMINI_MODEL,
    "gemini-3.5-flash-lite"
  );

  const transport = new DefaultGeminiSdkTransport(
    apiKey,
    15000
  );

  const extract = createGeminiConsistencyExtractor({
    async generateContent(request) {
      requestCount++;

      if (requestCount > 3) {
        throw new Error("Live request budget exceeded.");
      }

      try {
        return await transport.generateContent(request);
      } catch (error) {
        const status = Number(error?.status);

        if (
          [400, 401, 403, 404, 429, 500, 503]
            .includes(status)
        ) {
          console.error("Gemini HTTP status:", status);
        }

        throw new Error("Live model request failed.");
      }
    }
  }, 15000);

  console.log("Model:", VERIFIED_GEMINI_MODEL);
  console.log("Maximum model requests: 3");
  console.log("Document source: synthetic memory fixtures");

  async function readFixture(type, expectedDate) {
    const image = await makeFixture(
      type,
      expectedDate
    );

    const raw = await extract(image, type);

    const evidence = validateConsistencyExtraction(
      raw,
      type
    );

    assert.equal(evidence.status, "extracted");

    assert.equal(
      evidence.fullName
        ?.trim()
        .replace(/\s+/g, " ")
        .toUpperCase(),
      NAME
    );

    assert.equal(
      evidence.dateOfBirth,
      expectedDate
    );

    return Object.freeze({
      documentId: randomUUID(),
      version: 1,
      documentType: type,
      fullName: evidence.fullName,
      dateOfBirth: evidence.dateOfBirth
    });
  }

  stage = "NIC extraction";

  const nic = await readFixture(
    NIC,
    MATCHING_DATE
  );

  console.log("PASS: Live Gemini NIC extraction.");

  stage = "Matching birth certificate extraction";

  const matchingBirth = await readFixture(
    BIRTH,
    MATCHING_DATE
  );

  console.log(
    "PASS: Live matching birth certificate extraction."
  );

  stage = "Matching evidence comparison";

  const matching = compareDocumentEvidence(
    nic,
    matchingBirth
  );

  assert.equal(matching.overallStatus, "match");

  assert.equal(
    matching.manualVerificationRequired,
    true
  );

  assert.ok(
    matching.findings.every(
      item => item.status === "match"
    )
  );

  console.log(
    "PASS: Matching evidence correctly identified."
  );

  stage = "Conflicting birth certificate extraction";

  const conflictingBirth = await readFixture(
    BIRTH,
    CONFLICTING_DATE
  );

  console.log(
    "PASS: Live conflicting birth certificate extraction."
  );

  stage = "Discrepancy detection";

  const conflicting = compareDocumentEvidence(
    nic,
    conflictingBirth
  );

  assert.equal(
    conflicting.overallStatus,
    "discrepancy"
  );

  assert.equal(
    conflicting.findings.find(
      item => item.field === "dateOfBirth"
    )?.status,
    "discrepancy"
  );

  assert.equal(
    conflicting.manualVerificationRequired,
    true
  );

  console.log(
    "PASS: Birth-date discrepancy correctly identified."
  );

  stage = "Public result privacy";

  for (const result of [matching, conflicting]) {
    const serialized = JSON.stringify(result);

    for (const forbidden of [
      NAME,
      MATCHING_DATE,
      CONFLICTING_DATE,
      '"contentBase64"',
      '"ownerUid"'
    ]) {
      assert.equal(
        serialized.includes(forbidden),
        false
      );
    }
  }

  assert.equal(requestCount, 3);

  console.log(
    "PASS: Public result excludes extracted field values."
  );

  console.log(
    "PASS: Manual verification remains mandatory."
  );

  console.log("Model requests executed:", requestCount);
  console.log("Matching pair:", matching.overallStatus);
  console.log("Conflicting pair:", conflicting.overallStatus);

  console.log(
    "PASS: LIVE GEMINI CONSISTENCY VALIDATION COMPLETE"
  );
}

main().catch(() => {
  console.error("FAIL: Live validation stage:", stage);
  console.error("Model requests attempted:", requestCount);
  console.error("Raw provider details suppressed.");
  process.exitCode = 1;
});
