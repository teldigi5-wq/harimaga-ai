
const {test} = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");

// This suite is offline. Isolate it from developer-shell Gemini settings.
// Changes affect only this Node test process, not the parent PowerShell.
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_MODEL;
delete process.env.GEMINI_TIMEOUT_MS;

const {
  GeminiDocumentExtractionProvider,
  MAX_GEMINI_RESPONSE_BYTES,
  GEMINI_SYSTEM_INSTRUCTION,
  GEMINI_USER_PROMPT,
  GEMINI_RESPONSE_JSON_SCHEMA,
} = require("../lib/documents/geminiExtractionProvider");

const {
  resolveGeminiConfig,
  DEFAULT_GEMINI_TIMEOUT_MS,
  MIN_GEMINI_TIMEOUT_MS,
  MAX_GEMINI_TIMEOUT_MS,
  VERIFIED_GEMINI_MODEL,
} = require("../lib/config/geminiConfig");

const {
  DocumentExtractionService,
  AUTOMATED_DISCLAIMER,
} = require("../lib/documents/documentExtractionService");

const {
  validateAiExtractionPayload,
} = require("../lib/documents/aiResponseValidation");

// --- Test helpers ---

const VALID_CONFIG = {
  apiKey: "test-key-offline-only",
  model: VERIFIED_GEMINI_MODEL,
  timeoutMs: DEFAULT_GEMINI_TIMEOUT_MS,
};

function validResponse() {
  return {
    detectedDocumentType: "birth_certificate",
    confidence: 0.92,
    isReadable: true,
    readabilityIssues: [],
  };
}

function createMockTransport(responseOverrides) {
  let lastRequest = null;
  const transport = {
    get lastRequest() {
      return lastRequest;
    },
    async generateContent(request) {
      lastRequest = request;
      const defaults = {
        text: JSON.stringify(validResponse()),
        candidates: [{finishReason: "STOP"}],
        promptFeedback: undefined,
      };
      return {...defaults, ...responseOverrides};
    },
  };
  return transport;
}

function createThrowingTransport(error) {
  return {
    async generateContent() {
      throw error;
    },
  };
}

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

function createTestRequest(imageBuffer) {
  return {
    sanitizedImage: {
      content: imageBuffer || Buffer.from("test-jpeg-data"),
      mimeType: "image/jpeg",
      width: 120,
      height: 80,
      sizeBytes: 14,
    },
    declaredDocumentType: "birth_certificate",
  };
}

// ===== Configuration Tests =====

test("Config: resolves valid explicit configuration", () => {
  const config = resolveGeminiConfig(VALID_CONFIG);
  assert.equal(config.apiKey, "test-key-offline-only");
  assert.equal(config.model, VERIFIED_GEMINI_MODEL);
  assert.equal(config.timeoutMs, DEFAULT_GEMINI_TIMEOUT_MS);
});

test("Config: rejects missing API key", () => {
  assert.throws(
    () => resolveGeminiConfig({model: "m", timeoutMs: 5000}),
    (error) => {
      assert.ok(error.message.includes("Missing Gemini API key"));
      return true;
    }
  );
});

test("Config: rejects empty string API key", () => {
  assert.throws(
    () => resolveGeminiConfig({
      apiKey: "  ",
      model: "m",
      timeoutMs: 5000,
    }),
    (error) => {
      assert.ok(error.message.includes("Missing Gemini API key"));
      return true;
    }
  );
});

test("Config: rejects missing model", () => {
  assert.throws(
    () => resolveGeminiConfig({
      apiKey: "key",
      timeoutMs: 5000,
    }),
    (error) => {
      assert.ok(error.message.includes("Missing Gemini model"));
      return true;
    }
  );
});

test("Config: rejects timeout below minimum", () => {
  assert.throws(
    () => resolveGeminiConfig({
      apiKey: "key",
      model: "m",
      timeoutMs: MIN_GEMINI_TIMEOUT_MS - 1,
    }),
    (error) => {
      assert.ok(error.message.includes("Invalid Gemini timeoutMs"));
      return true;
    }
  );
});

test("Config: rejects timeout above maximum", () => {
  assert.throws(
    () => resolveGeminiConfig({
      apiKey: "key",
      model: "m",
      timeoutMs: MAX_GEMINI_TIMEOUT_MS + 1,
    }),
    (error) => {
      assert.ok(error.message.includes("Invalid Gemini timeoutMs"));
      return true;
    }
  );
});

test("Config: rejects NaN timeout", () => {
  assert.throws(
    () => resolveGeminiConfig({
      apiKey: "key",
      model: "m",
      timeoutMs: NaN,
    }),
    (error) => {
      assert.ok(error.message.includes("Invalid Gemini timeoutMs"));
      return true;
    }
  );
});

test("Config: rejects Infinity timeout", () => {
  assert.throws(
    () => resolveGeminiConfig({
      apiKey: "key",
      model: "m",
      timeoutMs: Infinity,
    }),
    (error) => {
      assert.ok(error.message.includes("Invalid Gemini timeoutMs"));
      return true;
    }
  );
});

test("Config: uses default timeout when not specified", () => {
  const config = resolveGeminiConfig({
    apiKey: "key",
    model: "m",
  });
  assert.equal(config.timeoutMs, DEFAULT_GEMINI_TIMEOUT_MS);
});

test("Config: verified model constant is gemini-3.5-flash-lite", () => {
  assert.equal(VERIFIED_GEMINI_MODEL, "gemini-3.5-flash-lite");
});

// ===== Provider Identity Tests =====

test("Provider identity: providerId is gemini", () => {
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    createMockTransport()
  );
  assert.equal(provider.providerId, "gemini");
});

test("Provider identity: isSimulated is false", () => {
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    createMockTransport()
  );
  assert.equal(provider.isSimulated, false);
});

// ===== Valid Response Tests =====

test("Valid response: parses birth_certificate classification", async () => {
  const transport = createMockTransport();
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );
  const result = await provider.extract(createTestRequest());
  assert.deepEqual(result, validResponse());
});

test("Valid response: parses national_identity_card", async () => {
  const response = {
    detectedDocumentType: "national_identity_card",
    confidence: 0.88,
    isReadable: true,
    readabilityIssues: [],
  };
  const transport = createMockTransport({
    text: JSON.stringify(response),
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );
  const result = await provider.extract(createTestRequest());
  assert.deepEqual(result, response);
});

test("Valid response: parses unknown classification", async () => {
  const response = {
    detectedDocumentType: "unknown",
    confidence: null,
    isReadable: null,
    readabilityIssues: [],
  };
  const transport = createMockTransport({
    text: JSON.stringify(response),
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );
  const result = await provider.extract(createTestRequest());
  assert.deepEqual(result, response);
});

test("Valid response: parses unreadable with issues", async () => {
  const response = {
    detectedDocumentType: "birth_certificate",
    confidence: 0.75,
    isReadable: false,
    readabilityIssues: ["blurry", "low_resolution"],
  };
  const transport = createMockTransport({
    text: JSON.stringify(response),
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );
  const result = await provider.extract(createTestRequest());
  assert.deepEqual(result, response);
});

// ===== Transport Request Validation Tests =====

test("Transport request: encodes image as Base64 inlineData", async () => {
  const imageContent = Buffer.from("test-jpeg-bytes");
  const transport = createMockTransport();
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await provider.extract({
    sanitizedImage: {
      content: imageContent,
      mimeType: "image/jpeg",
      width: 120,
      height: 80,
      sizeBytes: imageContent.length,
    },
    declaredDocumentType: "birth_certificate",
  });

  const req = transport.lastRequest;
  assert.ok(req);
  assert.equal(req.contents.length, 2);

  const imagePart = req.contents[0];
  assert.equal(
    imagePart.inlineData.data,
    imageContent.toString("base64")
  );
  assert.equal(imagePart.inlineData.mimeType, "image/jpeg");
});

test("Transport request: independent of declared document type", async () => {
  const transport = createMockTransport();
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );
  const request = createTestRequest();

  await provider.extract(request);
  const first = transport.lastRequest;
  await provider.extract({
    ...request,
    declaredDocumentType: "national_identity_card",
  });
  const second = transport.lastRequest;

  assert.equal(first.model, second.model);
  assert.deepEqual(first.contents, second.contents);
  const {abortSignal: firstSignal, ...firstConfig} = first.config;
  const {abortSignal: secondSignal, ...secondConfig} = second.config;
  assert.ok(firstSignal instanceof AbortSignal);
  assert.ok(secondSignal instanceof AbortSignal);
  assert.deepEqual(firstConfig, secondConfig);
  assert.ok(!JSON.stringify(second.contents).includes("declaredDocumentType"));
});

test("Transport request: includes structured JSON config", async () => {
  const transport = createMockTransport();
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await provider.extract(createTestRequest());
  const req = transport.lastRequest;

  assert.equal(req.config.responseMimeType, "application/json");
  assert.ok(req.config.responseJsonSchema);
  assert.equal(
    req.config.systemInstruction,
    GEMINI_SYSTEM_INSTRUCTION
  );
  assert.equal(req.config.temperature, 0);
  assert.equal(req.config.maxOutputTokens, 1024);
});

test("Transport request: passes AbortSignal", async () => {
  const transport = createMockTransport();
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await provider.extract(createTestRequest());
  const req = transport.lastRequest;

  assert.ok(req.config.abortSignal instanceof AbortSignal);
});

test("Transport request: sets retry attempts to 1", async () => {
  const transport = createMockTransport();
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await provider.extract(createTestRequest());
  const req = transport.lastRequest;

  assert.equal(req.config.httpOptions.retryOptions.attempts, 1);
});

// ===== Exported Constants Tests =====

test("Exported constants: system instruction is non-empty", () => {
  assert.ok(GEMINI_SYSTEM_INSTRUCTION.length > 100);
  assert.ok(GEMINI_SYSTEM_INSTRUCTION.includes("SECURITY"));
  assert.ok(GEMINI_SYSTEM_INSTRUCTION.includes("NEVER follow"));
});

test("Exported constants: user prompt references classifications", () => {
  assert.ok(GEMINI_USER_PROMPT.includes("birth_certificate"));
  assert.ok(GEMINI_USER_PROMPT.includes("national_identity_card"));
  assert.ok(GEMINI_USER_PROMPT.includes("unknown"));
});

test("Exported constants: JSON schema uses SUPPORTED_READABILITY_ISSUES", () => {
  const schemaIssues =
    GEMINI_RESPONSE_JSON_SCHEMA.properties.readabilityIssues.items.enum;
  assert.deepEqual(schemaIssues, [
    "blurry",
    "low_resolution",
    "glare",
    "poor_lighting",
    "cut_off",
    "heavily_degraded",
    "other",
  ]);
});

test("Exported constants: MAX_GEMINI_RESPONSE_BYTES is 16 KiB", () => {
  assert.equal(MAX_GEMINI_RESPONSE_BYTES, 16384);
});

// ===== Input Validation Tests =====

test("Input validation: rejects null request", async () => {
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    createMockTransport()
  );

  await assert.rejects(
    () => provider.extract(null),
    (error) => {
      assert.equal(error.code, "invalid-argument");
      return true;
    }
  );
});

test("Input validation: rejects missing sanitizedImage", async () => {
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    createMockTransport()
  );

  await assert.rejects(
    () => provider.extract({
      declaredDocumentType: "birth_certificate",
    }),
    (error) => {
      assert.equal(error.code, "invalid-argument");
      return true;
    }
  );
});

test("Input validation: rejects non-Buffer content", async () => {
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    createMockTransport()
  );

  await assert.rejects(
    () => provider.extract({
      sanitizedImage: {
        content: "not-a-buffer",
        mimeType: "image/jpeg",
        width: 120,
        height: 80,
        sizeBytes: 12,
      },
      declaredDocumentType: "birth_certificate",
    }),
    (error) => {
      assert.equal(error.code, "invalid-argument");
      return true;
    }
  );
});

// ===== Blocked / Truncated / Safety Response Tests =====

test("Blocked response: rejects when promptFeedback.blockReason is set", async () => {
  const transport = createMockTransport({
    text: null,
    candidates: [],
    promptFeedback: {
      blockReason: "SAFETY",
      blockReasonMessage: "Content blocked by safety filters.",
    },
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      return true;
    }
  );
});

test("Truncated response: rejects MAX_TOKENS finish reason", async () => {
  const transport = createMockTransport({
    text: JSON.stringify(validResponse()),
    candidates: [{finishReason: "MAX_TOKENS"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      return true;
    }
  );
});

test("Safety-blocked: rejects SAFETY finish reason", async () => {
  const transport = createMockTransport({
    text: null,
    candidates: [{finishReason: "SAFETY"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      return true;
    }
  );
});

test("Recitation-blocked: rejects RECITATION finish reason", async () => {
  const transport = createMockTransport({
    text: null,
    candidates: [{finishReason: "RECITATION"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      return true;
    }
  );
});

test("STOP finish reason: accepted as valid", async () => {
  const transport = createMockTransport({
    text: JSON.stringify(validResponse()),
    candidates: [{finishReason: "STOP"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  const result = await provider.extract(createTestRequest());
  assert.deepEqual(result, validResponse());
});

// ===== Empty / Malformed / Oversized Response Tests =====

test("Empty response: rejects when text is empty string", async () => {
  const transport = createMockTransport({
    text: "",
    candidates: [{finishReason: "STOP"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      return true;
    }
  );
});

test("Empty response: rejects when text is null", async () => {
  const transport = createMockTransport({
    text: null,
    candidates: [{finishReason: "STOP"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      return true;
    }
  );
});

test("Empty response: rejects when text is undefined", async () => {
  const transport = createMockTransport({
    text: undefined,
    candidates: [{finishReason: "STOP"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      return true;
    }
  );
});

test("Malformed JSON: rejects non-JSON text response", async () => {
  const transport = createMockTransport({
    text: "This is not JSON at all",
    candidates: [{finishReason: "STOP"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      return true;
    }
  );
});

test("Malformed JSON: rejects truncated JSON text", async () => {
  const transport = createMockTransport({
    text: '{"detectedDocumentType": "birth_cert',
    candidates: [{finishReason: "STOP"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      return true;
    }
  );
});

test("Oversized response: rejects text exceeding 16 KiB", async () => {
  const oversized = "x".repeat(MAX_GEMINI_RESPONSE_BYTES + 1);
  const transport = createMockTransport({
    text: oversized,
    candidates: [{finishReason: "STOP"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      return true;
    }
  );
});

test("Oversized response: accepts text at exactly 16 KiB", async () => {
  const response = validResponse();
  const json = JSON.stringify(response);
  // Pad with trailing whitespace to reach exactly 16 KiB
  const padded = json + " ".repeat(
    MAX_GEMINI_RESPONSE_BYTES - json.length
  );
  assert.equal(padded.length, MAX_GEMINI_RESPONSE_BYTES);

  const transport = createMockTransport({
    text: padded,
    candidates: [{finishReason: "STOP"}],
  });
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  const result = await provider.extract(createTestRequest());
  assert.deepEqual(result, response);
});

// ===== Transport Error Tests =====

test("Transport error: sanitizes timeout error", async () => {
  const transport = createThrowingTransport(
    new Error("ETIMEDOUT: connection timed out")
  );
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      assert.ok(
        !JSON.stringify(error).includes("ETIMEDOUT")
      );
      return true;
    }
  );
});

test("Transport error: sanitizes HTTP 429 rate limit", async () => {
  const rateLimitError = new Error(
    "429 Too Many Requests: API rate limit exceeded"
  );
  rateLimitError.status = 429;
  const transport = createThrowingTransport(rateLimitError);
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      assert.ok(
        !JSON.stringify(error).includes("429")
      );
      return true;
    }
  );
});

test("Transport error: sanitizes HTTP 503 service unavailable", async () => {
  const serverError = new Error(
    "503 Service Unavailable"
  );
  serverError.status = 503;
  const transport = createThrowingTransport(serverError);
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      assert.ok(
        !JSON.stringify(error).includes("503")
      );
      return true;
    }
  );
});

test("Transport error: no API key or stack leakage", async () => {
  const leakError = new Error(
    "Request failed: API key AIzaSyD_FAKE_KEY_12345"
  );
  const transport = createThrowingTransport(leakError);
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      const serialized = JSON.stringify(error);
      assert.ok(!serialized.includes("AIzaSyD_FAKE_KEY"));
      assert.ok(!serialized.includes("test-key-offline"));
      return true;
    }
  );
});

// ===== AbortController Cancellation Tests =====

test("Cancellation: handles AbortError from transport", async () => {
  const transport = createThrowingTransport(
    Object.assign(new Error("Aborted"), {name: "AbortError"})
  );
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Gemini extraction provider execution failed."
      );
      return true;
    }
  );
});

// ===== No Silent Mock Fallback Tests =====

test("No silent fallback: provider errors always throw", async () => {
  const transport = createThrowingTransport(
    new Error("Network unreachable")
  );
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  await assert.rejects(
    () => provider.extract(createTestRequest()),
    (error) => {
      assert.equal(error.code, "internal");
      return true;
    }
  );
});

test("No silent fallback: never returns mock data on error", async () => {
  const transport = createThrowingTransport(
    new Error("Connection refused")
  );
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );

  let result = null;
  let threw = false;
  try {
    result = await provider.extract(createTestRequest());
  } catch {
    threw = true;
  }

  assert.ok(threw, "Provider must throw on transport error");
  assert.equal(result, null, "Must not return fallback data");
});

// ===== Downstream Validation Rejection Tests =====

test("Downstream validation: rejects unexpected fields via validator", () => {
  assert.throws(
    () => validateAiExtractionPayload({
      detectedDocumentType: "birth_certificate",
      confidence: 0.9,
      isReadable: true,
      readabilityIssues: [],
      maliciousField: "injected",
    }),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Unexpected fields in AI provider response."
      );
      return true;
    }
  );
});

test("Downstream validation: rejects unsupported classifications", () => {
  assert.throws(
    () => validateAiExtractionPayload({
      detectedDocumentType: "passport",
      confidence: 0.9,
      isReadable: true,
      readabilityIssues: [],
    }),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Unsupported AI document classification."
      );
      return true;
    }
  );
});

test("Downstream validation: rejects invalid readability issues", () => {
  assert.throws(
    () => validateAiExtractionPayload({
      detectedDocumentType: "birth_certificate",
      confidence: 0.9,
      isReadable: false,
      readabilityIssues: ["scratched_paper"],
    }),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Unsupported AI readability issue code."
      );
      return true;
    }
  );
});

test("Downstream validation: rejects out-of-range confidence", () => {
  assert.throws(
    () => validateAiExtractionPayload({
      detectedDocumentType: "birth_certificate",
      confidence: 2.0,
      isReadable: true,
      readabilityIssues: [],
    }),
    (error) => {
      assert.equal(error.code, "internal");
      assert.equal(
        error.message,
        "Invalid AI confidence score."
      );
      return true;
    }
  );
});

// ===== Additional review regression tests =====

test("Config: rejects a fractional timeout", () => {
  assert.throws(
    () => resolveGeminiConfig({...VALID_CONFIG, timeoutMs: 1500.5}),
    /Invalid Gemini timeoutMs/
  );
});

test("Response: rejects absent, empty or incomplete candidates", async () => {
  for (const candidates of [undefined, [], [{}],
    [{finishReason: "FINISH_REASON_UNSPECIFIED"}]]) {
    const provider = new GeminiDocumentExtractionProvider(
      VALID_CONFIG,
      createMockTransport({candidates})
    );
    await assert.rejects(
      () => provider.extract(createTestRequest()),
      {code: "internal"}
    );
  }
});

test("Response: rejects multiple candidates", async () => {
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    createMockTransport({
      candidates: [{finishReason: "STOP"}, {finishReason: "STOP"}],
    })
  );
  await assert.rejects(
    () => provider.extract(createTestRequest()),
    {code: "internal"}
  );
});

test("Response: enforces UTF-8 bytes even for multibyte text", async () => {
  const text = JSON.stringify({...validResponse(), extra: "අ".repeat(6000)});
  assert.ok(text.length < MAX_GEMINI_RESPONSE_BYTES);
  assert.ok(Buffer.byteLength(text, "utf8") > MAX_GEMINI_RESPONSE_BYTES);
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    createMockTransport({text})
  );
  await assert.rejects(
    () => provider.extract(createTestRequest()),
    {code: "internal"}
  );
});

test("Deadline: aborts cooperative transport", {timeout: 5000}, async () => {
  let observedSignal;
  const transport = {
    generateContent(request) {
      observedSignal = request.config.abortSignal;
      return new Promise((resolve, reject) => {
        observedSignal.addEventListener("abort", () => {
          reject(new Error("Transport aborted"));
        }, {once: true});
      });
    },
  };
  const provider = new GeminiDocumentExtractionProvider(
    {...VALID_CONFIG, timeoutMs: MIN_GEMINI_TIMEOUT_MS},
    transport
  );
  await assert.rejects(
    () => provider.extract(createTestRequest()),
    {code: "internal"}
  );
  assert.equal(observedSignal.aborted, true);
});

test("Deadline: rejects even when transport ignores cancellation", {
  timeout: 5000,
}, async () => {
  let observedSignal;
  const transport = {
    generateContent(request) {
      observedSignal = request.config.abortSignal;
      return new Promise(() => {});
    },
  };
  const provider = new GeminiDocumentExtractionProvider(
    {...VALID_CONFIG, timeoutMs: MIN_GEMINI_TIMEOUT_MS},
    transport
  );
  await assert.rejects(
    () => provider.extract(createTestRequest()),
    {code: "internal"}
  );
  assert.equal(observedSignal.aborted, true);
});

test("Integration: service rejects malformed schema from Gemini transport", async () => {
  const transport = createMockTransport({
    text: JSON.stringify({...validResponse(), unexpected: "not allowed"}),
  });
  const provider = new GeminiDocumentExtractionProvider(VALID_CONFIG, transport);
  const service = new DocumentExtractionService(provider);
  const image = await createSyntheticImage();
  await assert.rejects(
    () => service.processDocument({
      documentType: "birth_certificate",
      mimeType: "image/jpeg",
      content: image,
      sizeBytes: image.length,
    }),
    {code: "internal", message: "Unexpected fields in AI provider response."}
  );
});

// ===== Full Pipeline Integration Test =====

test("Integration: DocumentExtractionService with Gemini provider and mock transport", async () => {
  const transport = createMockTransport();
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );
  const service = new DocumentExtractionService(provider);

  const image = await createSyntheticImage();

  const result = await service.processDocument({
    documentType: "birth_certificate",
    mimeType: "image/jpeg",
    content: image,
    sizeBytes: image.length,
  });

  assert.equal(result.provider, "gemini");
  assert.equal(result.simulated, false);
  assert.equal(result.disclaimer, AUTOMATED_DISCLAIMER);
  assert.equal(result.manualVerificationRequired, true);
  assert.equal(result.declaredDocumentType, "birth_certificate");
  assert.equal(
    result.detectedDocumentType,
    "birth_certificate"
  );
  assert.equal(result.documentTypeComparison, "match");
  assert.equal(result.isTypeMatch, true);
  assert.equal(result.status, "needs_review");
  assert.equal(result.readable, true);
  assert.deepEqual(result.readability, {
    assessed: true,
    isReadable: true,
    confidence: 0.92,
    issues: [],
  });
  assert.ok(typeof result.extractedAt === "string");
  assert.ok(!Number.isNaN(Date.parse(result.extractedAt)));
});

test("Integration: service wraps provider error in controlled internal error", async () => {
  const transport = createThrowingTransport(
    new Error("Network failure")
  );
  const provider = new GeminiDocumentExtractionProvider(
    VALID_CONFIG,
    transport
  );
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
      assert.equal(
        error.message,
        "Document extraction provider execution failed."
      );
      return true;
    }
  );
});
