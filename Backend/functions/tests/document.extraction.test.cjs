
const {test} = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");

const {
  validateAiExtractionPayload,
} = require("../lib/documents/aiResponseValidation");
const {
  MockDocumentExtractionProvider,
} = require("../lib/documents/mockExtractionProvider");
const {
  DocumentExtractionService,
  MOCK_DISCLAIMER,
} = require("../lib/documents/documentExtractionService");

async function createSyntheticImage(
  width = 120,
  height = 80,
  format = "jpeg"
) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: "#3b82f6",
    },
  }).toFormat(format).toBuffer();
}

function expectInternalError(callback, expectedMessage) {
  assert.throws(
    callback,
    (error) => {
      assert.equal(error.code, "internal");
      if (expectedMessage) {
        assert.equal(error.message, expectedMessage);
      }
      return true;
    }
  );
}

test("Provider contract: default mock identifies as simulated with mock providerId", () => {
  const provider = new MockDocumentExtractionProvider();
  assert.equal(provider.providerId, "mock");
  assert.equal(provider.isSimulated, true);
});

test("Default mock simulation safety: does not infer detected type from declared type", async () => {
  const provider = new MockDocumentExtractionProvider();
  const dummyImage = {
    content: Buffer.from("dummy"),
    mimeType: "image/jpeg",
    width: 100,
    height: 100,
    sizeBytes: 5,
  };

  const bcResult = await provider.extract({
    sanitizedImage: dummyImage,
    declaredDocumentType: "birth_certificate",
  });

  assert.deepEqual(bcResult, {
    detectedDocumentType: "unknown",
    confidence: null,
    isReadable: null,
    readabilityIssues: [],
  });

  const nicResult = await provider.extract({
    sanitizedImage: dummyImage,
    declaredDocumentType: "national_identity_card",
  });

  assert.deepEqual(nicResult, {
    detectedDocumentType: "unknown",
    confidence: null,
    isReadable: null,
    readabilityIssues: [],
  });
});

test("Default mock simulation: unassessed readability and inconclusive comparison in service", async () => {
  const provider = new MockDocumentExtractionProvider();
  const service = new DocumentExtractionService(provider);
  const image = await createSyntheticImage();

  const result = await service.processDocument({
    documentType: "birth_certificate",
    mimeType: "image/jpeg",
    content: image,
    sizeBytes: image.length,
  });

  assert.equal(result.declaredDocumentType, "birth_certificate");
  assert.equal(result.documentType, "birth_certificate");
  assert.equal(result.detectedDocumentType, "unknown");
  assert.equal(result.documentTypeComparison, "inconclusive");
  assert.equal(result.isTypeMatch, null);
  assert.equal(result.status, "needs_review");
  assert.equal(result.manualVerificationRequired, true);
  assert.equal(result.simulated, true);
  assert.equal(result.provider, "mock");
  assert.equal(result.disclaimer, MOCK_DISCLAIMER);
  assert.equal(result.readable, null);
  assert.deepEqual(result.readability, {
    assessed: false,
    isReadable: null,
    confidence: null,
    issues: [],
  });
  assert.ok(typeof result.extractedAt === "string");
  assert.ok(!Number.isNaN(Date.parse(result.extractedAt)));
});

test("Explicit simulated scenario: matched birth certificate result", async () => {
  const provider = new MockDocumentExtractionProvider("match");
  const service = new DocumentExtractionService(provider);
  const image = await createSyntheticImage();

  const result = await service.processDocument({
    documentType: "birth_certificate",
    mimeType: "image/jpeg",
    content: image,
    sizeBytes: image.length,
  });

  assert.equal(result.detectedDocumentType, "birth_certificate");
  assert.equal(result.documentTypeComparison, "match");
  assert.equal(result.isTypeMatch, true);
  assert.equal(result.status, "needs_review");
  assert.equal(result.readable, true);
  assert.deepEqual(result.readability, {
    assessed: true,
    isReadable: true,
    confidence: 0.95,
    issues: [],
  });
});

test("Explicit simulated scenario: matched national identity card result", async () => {
  const provider = new MockDocumentExtractionProvider("match");
  const service = new DocumentExtractionService(provider);
  const image = await createSyntheticImage();

  const result = await service.processDocument({
    documentType: "national_identity_card",
    mimeType: "image/jpeg",
    content: image,
    sizeBytes: image.length,
  });

  assert.equal(result.detectedDocumentType, "national_identity_card");
  assert.equal(result.documentTypeComparison, "match");
  assert.equal(result.isTypeMatch, true);
});

test("Document mismatch handling: opposing document type detected", async () => {
  const provider = new MockDocumentExtractionProvider("mismatch");
  const service = new DocumentExtractionService(provider);
  const image = await createSyntheticImage();

  const result = await service.processDocument({
    documentType: "birth_certificate",
    mimeType: "image/jpeg",
    content: image,
    sizeBytes: image.length,
  });

  assert.equal(result.declaredDocumentType, "birth_certificate");
  assert.equal(result.detectedDocumentType, "national_identity_card");
  assert.equal(result.documentTypeComparison, "mismatch");
  assert.equal(result.isTypeMatch, false);
  assert.equal(result.status, "needs_review");
});

test("Explicit simulated scenario: unreadable document marks status as unreadable", async () => {
  const provider = new MockDocumentExtractionProvider("unreadable");
  const service = new DocumentExtractionService(provider);
  const image = await createSyntheticImage();

  const result = await service.processDocument({
    documentType: "national_identity_card",
    mimeType: "image/jpeg",
    content: image,
    sizeBytes: image.length,
  });

  assert.equal(result.status, "unreadable");
  assert.equal(result.readable, false);
  assert.deepEqual(result.readability, {
    assessed: true,
    isReadable: false,
    confidence: 0.85,
    issues: ["blurry", "low_resolution"],
  });
});

test("Unknown classification remains inconclusive rather than confirmed mismatch", async () => {
  const provider = new MockDocumentExtractionProvider("unknown");
  const service = new DocumentExtractionService(provider);
  const image = await createSyntheticImage();

  const result = await service.processDocument({
    documentType: "national_identity_card",
    mimeType: "image/jpeg",
    content: image,
    sizeBytes: image.length,
  });

  assert.equal(result.detectedDocumentType, "unknown");
  assert.equal(result.documentTypeComparison, "inconclusive");
  assert.equal(result.isTypeMatch, null);
  assert.equal(result.status, "needs_review");
});

test("Zero-trust AI validation: rejects non-object raw payload", () => {
  expectInternalError(
    () => validateAiExtractionPayload("string payload"),
    "Malformed AI provider payload."
  );
  expectInternalError(
    () => validateAiExtractionPayload(null),
    "Malformed AI provider payload."
  );
  expectInternalError(
    () => validateAiExtractionPayload([1, 2, 3]),
    "Malformed AI provider payload."
  );
});

test("Zero-trust AI validation: rejects non-plain object instances", () => {
  class CustomResponse {
    constructor() {
      this.detectedDocumentType = "birth_certificate";
      this.confidence = 0.9;
      this.isReadable = true;
      this.readabilityIssues = [];
    }
  }

  expectInternalError(
    () => validateAiExtractionPayload(new CustomResponse()),
    "Malformed AI provider payload."
  );
});

test("Zero-trust AI validation: rejects malformed objects created with custom prototype", () => {
  const proto = {
    detectedDocumentType: "birth_certificate",
    confidence: 0.9,
    isReadable: true,
    readabilityIssues: [],
  };
  const child = Object.create(proto);

  expectInternalError(
    () => validateAiExtractionPayload(child),
    "Malformed AI provider payload."
  );
});

test("Zero-trust AI validation: rejects inherited fields from prototype", () => {
  try {
    Object.prototype.inheritedRogueField = "leak";
    const plain = {
      detectedDocumentType: "birth_certificate",
      confidence: 0.9,
      isReadable: true,
      readabilityIssues: [],
    };

    expectInternalError(
      () => validateAiExtractionPayload(plain),
      "Unexpected fields in AI provider response."
    );
  } finally {
    delete Object.prototype.inheritedRogueField;
  }
});

test("Zero-trust AI validation: returns a fresh copy of readabilityIssues array", () => {
  const originalIssues = ["blurry"];
  const validated = validateAiExtractionPayload({
    detectedDocumentType: "birth_certificate",
    confidence: 0.9,
    isReadable: false,
    readabilityIssues: originalIssues,
  });

  assert.notEqual(validated.readabilityIssues, originalIssues);
  assert.deepEqual(validated.readabilityIssues, ["blurry"]);

  originalIssues.push("glare");
  assert.deepEqual(validated.readabilityIssues, ["blurry"]);
});

test("Zero-trust AI validation: rejects non-empty readability issues when isReadable is null", () => {
  expectInternalError(
    () => validateAiExtractionPayload({
      detectedDocumentType: "unknown",
      confidence: null,
      isReadable: null,
      readabilityIssues: ["blurry"],
    }),
    "Unexpected readability issues for unassessed document."
  );
});

test("Zero-trust AI validation: rejects unexpected PII fields", () => {
  expectInternalError(
    () => validateAiExtractionPayload({
      detectedDocumentType: "national_identity_card",
      confidence: 0.9,
      isReadable: true,
      readabilityIssues: [],
      nicNumber: "200012345678",
      citizenName: "Perera",
    }),
    "Unexpected fields in AI provider response."
  );
});

test("Zero-trust AI validation: rejects free-text response fields", () => {
  expectInternalError(
    () => validateAiExtractionPayload({
      detectedDocumentType: "birth_certificate",
      confidence: 0.9,
      isReadable: true,
      readabilityIssues: [],
      visualObservations: ["Seal visible in corner"],
    }),
    "Unexpected fields in AI provider response."
  );
});

test("Zero-trust AI validation: rejects missing required fields", () => {
  expectInternalError(
    () => validateAiExtractionPayload({
      detectedDocumentType: "birth_certificate",
      confidence: 0.9,
    }),
    "Missing required fields in AI provider response."
  );
});

test("Zero-trust AI validation: rejects unsupported document classifications", () => {
  expectInternalError(
    () => validateAiExtractionPayload({
      detectedDocumentType: "passport",
      confidence: 0.9,
      isReadable: true,
      readabilityIssues: [],
    }),
    "Unsupported AI document classification."
  );
});

test("Zero-trust AI validation: validates confidence with Number.isFinite and bounds 0 to 1", () => {
  const validBase = {
    detectedDocumentType: "birth_certificate",
    isReadable: true,
    readabilityIssues: [],
  };

  expectInternalError(
    () => validateAiExtractionPayload({...validBase, confidence: 1.5}),
    "Invalid AI confidence score."
  );
  expectInternalError(
    () => validateAiExtractionPayload({...validBase, confidence: -0.1}),
    "Invalid AI confidence score."
  );
  expectInternalError(
    () => validateAiExtractionPayload({...validBase, confidence: Number.NaN}),
    "Invalid AI confidence score."
  );
  expectInternalError(
    () => validateAiExtractionPayload({...validBase, confidence: Number.POSITIVE_INFINITY}),
    "Invalid AI confidence score."
  );
  expectInternalError(
    () => validateAiExtractionPayload({...validBase, confidence: "0.95"}),
    "Invalid AI confidence score."
  );

  const zeroConf = validateAiExtractionPayload({...validBase, confidence: 0});
  assert.equal(zeroConf.confidence, 0);

  const oneConf = validateAiExtractionPayload({...validBase, confidence: 1});
  assert.equal(oneConf.confidence, 1);

  const nullConf = validateAiExtractionPayload({...validBase, confidence: null});
  assert.equal(nullConf.confidence, null);
});

test("Zero-trust AI validation: rejects invalid readability flag types", () => {
  const validBase = {
    detectedDocumentType: "birth_certificate",
    confidence: 0.9,
    readabilityIssues: [],
  };

  expectInternalError(
    () => validateAiExtractionPayload({...validBase, isReadable: "true"}),
    "Invalid AI readability flag."
  );
  expectInternalError(
    () => validateAiExtractionPayload({...validBase, isReadable: 1}),
    "Invalid AI readability flag."
  );

  const nullReadable = validateAiExtractionPayload({...validBase, isReadable: null});
  assert.equal(nullReadable.isReadable, null);
});

test("Zero-trust AI validation: rejects unsupported readability issue codes", () => {
  expectInternalError(
    () => validateAiExtractionPayload({
      detectedDocumentType: "birth_certificate",
      confidence: 0.9,
      isReadable: false,
      readabilityIssues: ["scratched_paper"],
    }),
    "Unsupported AI readability issue code."
  );
});

test("Zero-trust AI validation: rejects duplicate readability issue codes", () => {
  expectInternalError(
    () => validateAiExtractionPayload({
      detectedDocumentType: "birth_certificate",
      confidence: 0.9,
      isReadable: false,
      readabilityIssues: ["blurry", "blurry"],
    }),
    "Duplicate AI readability issues detected."
  );
});

test("Zero-trust AI validation: bounds readability issue array to supported count", () => {
  expectInternalError(
    () => validateAiExtractionPayload({
      detectedDocumentType: "birth_certificate",
      confidence: 0.9,
      isReadable: false,
      readabilityIssues: [
        "blurry",
        "low_resolution",
        "glare",
        "poor_lighting",
        "cut_off",
        "heavily_degraded",
        "other",
        "other",
      ],
    }),
    "Excessive AI readability issues."
  );
});

test("Sanitized image is delivered to provider and raw image is stripped from result", async () => {
  let capturedRequest;
  const spyProvider = {
    providerId: "mock",
    isSimulated: true,
    async extract(request) {
      capturedRequest = request;
      return {
        detectedDocumentType: "birth_certificate",
        confidence: 0.9,
        isReadable: true,
        readabilityIssues: [],
      };
    },
  };

  const service = new DocumentExtractionService(spyProvider);
  const image = await createSyntheticImage(120, 80, "png");

  const result = await service.processDocument({
    documentType: "birth_certificate",
    mimeType: "image/png",
    content: image,
    sizeBytes: image.length,
  });

  assert.ok(capturedRequest);
  assert.equal(capturedRequest.sanitizedImage.mimeType, "image/jpeg");
  assert.equal(capturedRequest.sanitizedImage.width, 120);
  assert.equal(capturedRequest.sanitizedImage.height, 80);
  assert.ok(Buffer.isBuffer(capturedRequest.sanitizedImage.content));

  assert.equal(result.content, undefined);
  assert.equal(result.contentBase64, undefined);
  assert.equal(result.sanitizedImage, undefined);
  assert.equal(result.rawResponse, undefined);
});

test("Malformed image is rejected before provider execution", async () => {
  let providerCalled = false;
  const spyProvider = {
    providerId: "mock",
    isSimulated: true,
    async extract() {
      providerCalled = true;
      return {};
    },
  };

  const service = new DocumentExtractionService(spyProvider);
  const corrupted = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

  await assert.rejects(
    () => service.processDocument({
      documentType: "birth_certificate",
      mimeType: "image/jpeg",
      content: corrupted,
      sizeBytes: corrupted.length,
    }),
    (error) => {
      assert.equal(error.code, "invalid-argument");
      return true;
    }
  );

  assert.equal(providerCalled, false);
});

test("Provider failure propagation: returns controlled internal error", async () => {
  const provider = new MockDocumentExtractionProvider("provider_failure");
  const service = new DocumentExtractionService(provider);
  const image = await createSyntheticImage();

  await assert.rejects(
    () => service.processDocument({
      documentType: "birth_certificate",
      mimeType: "image/jpeg",
      content: image,
      sizeBytes: image.length,
    }),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(error.message, "Document extraction provider execution failed.");
      return true;
    }
  );
});

test("Provider error sanitization: suppresses provider HttpsError details and credentials", async () => {
  const leakingProvider = {
    providerId: "gemini",
    isSimulated: false,
    async extract() {
      const {HttpsError} = require("firebase-functions/v2/https");
      throw new HttpsError(
        "permission-denied",
        "Failed with API key AIzaSyD_SYNTHETIC_LEAK_KEY and citizen PII: 199012345678",
        {secretToken: "SUPER_SECRET_TOKEN", rawBody: "untrusted response"}
      );
    },
  };

  const service = new DocumentExtractionService(leakingProvider);
  const image = await createSyntheticImage();

  await assert.rejects(
    () => service.processDocument({
      documentType: "birth_certificate",
      mimeType: "image/jpeg",
      content: image,
      sizeBytes: image.length,
    }),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(error.message, "Document extraction provider execution failed.");
      assert.equal(error.details, undefined);
      assert.ok(!JSON.stringify(error).includes("AIzaSyD_SYNTHETIC_LEAK_KEY"));
      assert.ok(!JSON.stringify(error).includes("199012345678"));
      assert.ok(!JSON.stringify(error).includes("SUPER_SECRET_TOKEN"));
      return true;
    }
  );
});

test("Prevention of AI-controlled approval status: status cannot be ready or approved", async () => {
  const superConfidentProvider = {
    providerId: "gemini",
    isSimulated: false,
    async extract() {
      return {
        detectedDocumentType: "birth_certificate",
        confidence: 1.0,
        isReadable: true,
        readabilityIssues: [],
      };
    },
  };

  const service = new DocumentExtractionService(superConfidentProvider);
  const image = await createSyntheticImage();

  const result = await service.processDocument({
    documentType: "birth_certificate",
    mimeType: "image/jpeg",
    content: image,
    sizeBytes: image.length,
  });

  assert.equal(result.status, "needs_review");
  assert.notEqual(result.status, "ready");
  assert.notEqual(result.status, "approved");
  assert.notEqual(result.status, "verified");
  assert.equal(result.manualVerificationRequired, true);
  assert.equal(result.simulated, false);
});
