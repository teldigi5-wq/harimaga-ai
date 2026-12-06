"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const sharp = require("sharp");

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
  validateConsistencyExtraction
} = require("../lib/consistency/consistencyExtractionValidation");

const {
  createGeminiConsistencyExtractor
} = require("../lib/consistency/geminiConsistencyExtractor");

const {
  createStoredDocumentConsistency
} = require("../lib/consistency/storedDocumentConsistency");

const {
  initializeDocumentSeries,
  allocateDocumentVersion,
  buildReadyDocumentCandidate
} = require("../lib/storage/documentLifecycle");

const {
  prepareDocumentForStorage
} = require("../lib/storage/prepareDocumentForStorage");

const NIC = "national_identity_card";
const BIRTH = "birth_certificate";

const OWNER = "synthetic-consistency-owner";

const payload = (type = NIC) => ({
  detectedDocumentType: type,
  isReadable: true,
  fullName: "Synthetic Test Person",
  dateOfBirth: "2000-02-29"
});

const response = (data = payload()) => ({
  text: JSON.stringify(data),
  candidates: [{finishReason: "STOP"}]
});

const image = () =>
  sharp({
    create: {
      width: 64,
      height: 48,
      channels: 3,
      background: "#315d82"
    }
  }).png().toBuffer();

const makeStored = async type => {
  const png = await image();

  const prepared = await prepareDocumentForStorage({
    documentType: type,
    mimeType: "image/png",
    contentBase64: png.toString("base64")
  });

  const now = Date.now();

  const series = initializeDocumentSeries(
    randomUUID(),
    OWNER,
    {
      serviceId: "passport_service",
      categoryId: "new_passport",
      documentTypeId: type,
      declaredDocumentType: type,
      configurationVersion: "prototype-v1"
    },
    now
  );

  const allocation = allocateDocumentVersion(
    series,
    randomUUID(),
    prepared.metadata,
    now
  );

  const metadata = buildReadyDocumentCandidate(
    allocation.pending,
    {
      generation: "123456789",
      sizeBytes: prepared.metadata.sizeBytes,
      mimeType: "image/jpeg"
    },
    now
  );

  return {
    metadata,
    content: prepared.content
  };
};

const fixture = async () => {
  const first = await makeStored(NIC);
  const second = await makeStored(BIRTH);

  const ref = stored => ({
    documentId: stored.metadata.documentId,
    version: stored.metadata.version
  });

  const records = new Map([
    [first.metadata.documentId, first],
    [second.metadata.documentId, second]
  ]);

  let reads = 0;

  const access = {
    readOwnDocument: async (_, id, version) => {
      reads++;

      const record = records.get(id);

      assert.ok(record);
      assert.equal(record.metadata.version, version);

      return record;
    }
  };

  return {
    first,
    second,
    access,
    records,
    firstRef: ref(first),
    secondRef: ref(second),
    request: {auth: {uid: OWNER}},
    getReads: () => reads
  };
};

// 01: Strict allowlisted extraction.

test("valid extraction preserves only permitted evidence",
  () => {
    assert.deepEqual(
      validateConsistencyExtraction(payload(), NIC),
      {
        status: "extracted",
        fullName: "Synthetic Test Person",
        dateOfBirth: "2000-02-29"
      }
    );
  }
);

// 02: Untrusted response rejection.

test("unexpected fields and malformed values fail closed",
  () => {
    for (const input of [
      {...payload(), approved: true},
      {...payload(), nationalIdentityNumber: "123"},
      {...payload(), dateOfBirth: "2000-02-30"},
      {...payload(), fullName: "<script>"},
      {...payload(), isReadable: "true"},
      {...payload(), detectedDocumentType: "passport"},
      {...payload(), fullName: "a".repeat(257)},
      new Proxy(payload(), {}),
      null,
      []
    ]) {
      assert.throws(
        () => validateConsistencyExtraction(input, NIC),
        {code: "internal"}
      );
    }

    const missing = payload();

    delete missing.dateOfBirth;

    assert.throws(
      () => validateConsistencyExtraction(missing, NIC),
      {code: "internal"}
    );
  }
);

// 03: Getter and hidden property rejection.

test("malicious accessor responses are not executed", () => {
  const data = payload();

  let invoked = false;

  Object.defineProperty(data, "fullName", {
    enumerable: true,
    get() {
      invoked = true;
      return "Injected Name";
    }
  });

  assert.throws(
    () => validateConsistencyExtraction(data, NIC),
    {code: "internal"}
  );

  assert.equal(invoked, false);

  const hidden = payload();

  Object.defineProperty(hidden, "extra", {
    value: true,
    enumerable: false
  });

  assert.throws(
    () => validateConsistencyExtraction(hidden, NIC),
    {code: "internal"}
  );
});

// 04: Suppress unsafe extracted values.

test("unreadable and mismatched images yield no evidence",
  () => {
    for (const [input, status] of [
      [
        {...payload(), isReadable: false},
        "unreadable"
      ],
      [
        {...payload(), isReadable: null},
        "inconclusive"
      ],
      [
        {...payload(), detectedDocumentType: "unknown"},
        "inconclusive"
      ],
      [
        payload(BIRTH),
        "type_mismatch"
      ]
    ]) {
      assert.deepEqual(
        validateConsistencyExtraction(input, NIC),
        {
          status,
          fullName: null,
          dateOfBirth: null
        }
      );
    }
  }
);

// 05: Gemini transport contract.

test("Gemini adapter sends restricted structured requests",
  async () => {
    const stored = await makeStored(NIC);

    let calls = 0;

    const extract = createGeminiConsistencyExtractor({
      generateContent: async request => {
        calls++;

        assert.equal(request.config.temperature, 0);

        assert.equal(
          request.config.responseMimeType,
          "application/json"
        );

        assert.equal(
          request.config.responseJsonSchema.additionalProperties,
          false
        );

        assert.equal(
          request.config.httpOptions.retryOptions.attempts,
          1
        );

        assert.equal(
          request.contents[0].inlineData.mimeType,
          "image/jpeg"
        );

        assert.equal(
          request.contents[0].inlineData.data,
          stored.content.toString("base64")
        );

        assert.match(
          request.config.systemInstruction,
          /untrusted visual data/
        );

        return response();
      }
    });

    const result = await extract(stored.content, NIC);

    assert.deepEqual(result, payload());
    assert.equal(calls, 1);
  }
);

// 06: Malformed model response handling.

test("blocked oversized and incomplete Gemini responses fail",
  async () => {
    const stored = await makeStored(NIC);

    for (const result of [
      {
        ...response(),
        promptFeedback: {blockReason: "SAFETY"}
      },
      {
        ...response(),
        candidates: [{finishReason: "MAX_TOKENS"}]
      },
      {
        ...response(),
        candidates: []
      },
      {
        ...response(),
        text: "not JSON"
      },
      {
        ...response(),
        text: "x".repeat(4097)
      }
    ]) {
      const extract = createGeminiConsistencyExtractor({
        generateContent: async () => result
      });

      await assert.rejects(
        () => extract(stored.content, NIC),
        {code: "internal"}
      );
    }
  }
);

// 07: Bounded provider execution.

test("Gemini timeout aborts transport execution",
  {timeout: 10000},
  async () => {
    const stored = await makeStored(NIC);

    let aborted = false;

    const extract = createGeminiConsistencyExtractor({
      generateContent: request =>
        new Promise((_, reject) => {
          request.config.abortSignal.addEventListener(
            "abort",
            () => {
              aborted = true;
              reject(new Error("Synthetic timeout"));
            },
            {once: true}
          );
        })
    }, 1000);

    await assert.rejects(
      () => extract(stored.content, NIC),
      {code: "internal"}
    );

    assert.equal(aborted, true);
  }
);

// 08: Full orchestration with stored document references.

test("verified stored documents produce advisory findings",
  async () => {
    const f = await fixture();

    let extractionCalls = 0;

    const verify = createStoredDocumentConsistency(
      f.access,
      async (_, type) => {
        extractionCalls++;
        return payload(type);
      }
    );

    const result = await verify(
      f.request,
      f.firstRef,
      f.secondRef
    );

    assert.equal(extractionCalls, 2);
    assert.equal(f.getReads(), 4);

    assert.equal(
      result.consistency.overallStatus,
      "match"
    );

    assert.equal(
      result.manualVerificationRequired,
      true
    );

    assert.equal(
      result.extraction.length,
      2
    );

    const serialized = JSON.stringify(result);

    for (const forbidden of [
      "Synthetic Test Person",
      "2000-02-29",
      OWNER,
      f.first.metadata.contentSha256,
      f.first.metadata.objectKey
    ]) {
      assert.equal(
        serialized.includes(forbidden),
        false
      );
    }
  }
);

// 09: Missing extraction cannot create false matches.

test("unreadable extraction cannot produce a matched pair",
  async () => {
    const f = await fixture();

    const verify = createStoredDocumentConsistency(
      f.access,
      async (_, type) => ({
        ...payload(type),
        isReadable: type !== BIRTH
      })
    );

    const result = await verify(
      f.request,
      f.firstRef,
      f.secondRef
    );

    assert.equal(
      result.consistency.overallStatus,
      "insufficient_evidence"
    );

    assert.equal(
      result.extraction[1].status,
      "unreadable"
    );
  }
);

// 10: Reject invalid integrity before extraction.

test("corrupted stored content never reaches extraction",
  async () => {
    const f = await fixture();

    f.records.set(f.secondRef.documentId, {
      ...f.second,
      content: Buffer.from("corrupted")
    });

    let called = false;

    const verify = createStoredDocumentConsistency(
      f.access,
      async () => {
        called = true;
        return payload();
      }
    );

    await assert.rejects(
      () => verify(
        f.request,
        f.firstRef,
        f.secondRef
      ),
      {code: "data-loss"}
    );

    assert.equal(called, false);
  }
);

// 11: Reject post-extraction changes.

test("metadata mutation during extraction blocks disclosure",
  async () => {
    const f = await fixture();

    const verify = createStoredDocumentConsistency(
      f.access,
      async (_, type) => {
        if (type === BIRTH) {
          f.records.set(f.firstRef.documentId, {
            ...f.first,
            metadata: {
              ...f.first.metadata,
              storageGeneration: "987654321"
            }
          });
        }

        return payload(type);
      }
    );

    await assert.rejects(
      () => verify(
        f.request,
        f.firstRef,
        f.secondRef
      ),
      {code: "not-found"}
    );
  }
);

// 12: Reject incompatible and unauthorized documents.

test("incompatible or foreign documents never reach extraction",
  async () => {
    const f = await fixture();

    let calls = 0;

    const verify = createStoredDocumentConsistency(
      f.access,
      async () => {
        calls++;
        return payload();
      }
    );

    await assert.rejects(
      () => verify(
        f.request,
        f.firstRef,
        f.firstRef
      ),
      {code: "invalid-argument"}
    );

    f.records.set(f.secondRef.documentId, {
      ...f.second,
      metadata: {
        ...f.second.metadata,
        ownerUid: "synthetic-foreign-owner"
      }
    });

    await assert.rejects(
      () => verify(
        f.request,
        f.firstRef,
        f.secondRef
      ),
      {code: "not-found"}
    );

    assert.equal(calls, 0);
  }
);
