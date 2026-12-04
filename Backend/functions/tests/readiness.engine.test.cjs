"use strict";

const {test, before} = require("node:test");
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

delete process.env.GCP_PROJECT;
delete process.env.GOOGLE_CLOUD_PROJECT;
delete process.env.STORAGE_EMULATOR_HOST;

const {
  parseReadinessRequest
} = require("../lib/readiness/readinessRequest");

const {
  buildReadinessReport
} = require("../lib/readiness/readinessEngine");

const {
  createStoredReadiness
} = require("../lib/readiness/storedReadiness");

const {
  initializeDocumentSeries,
  allocateDocumentVersion,
  buildReadyDocumentCandidate
} = require("../lib/storage/documentLifecycle");

const {
  prepareDocumentForStorage
} = require("../lib/storage/prepareDocumentForStorage");

const OWNER = "synthetic-readiness-owner";

const NIC = "national_identity_card";
const BIRTH = "birth_certificate";

const request = {auth: {uid: OWNER}};

const notRun = {mode: "not_run"};

const simulated = {mode: "simulated"};

const advisory = (
  fullName = "match",
  dateOfBirth = "match"
) => ({
  mode: "advisory",
  fullName,
  dateOfBirth
});

const makeStored = async type => {
  const image = await sharp({
    create: {
      width: 64,
      height: 48,
      channels: 3,
      background: "#315d82"
    }
  }).png().toBuffer();

  const prepared = await prepareDocumentForStorage({
    documentType: type,
    mimeType: "image/png",
    contentBase64: image.toString("base64")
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

  return {
    metadata: buildReadyDocumentCandidate(
      allocation.pending,
      {
        generation: "123456789",
        sizeBytes: prepared.metadata.sizeBytes,
        mimeType: "image/jpeg"
      },
      now
    ),
    content: prepared.content
  };
};

let first;
let second;

before(async () => {
  first = await makeStored(NIC);
  second = await makeStored(BIRTH);
});

const ref = stored => ({
  documentId: stored.metadata.documentId,
  version: stored.metadata.version
});

const input = (documents = []) => ({
  serviceId: "passport_service",
  categoryId: "new_passport",
  documents
});

const pair = () => [
  first.metadata,
  second.metadata
];

const report = (
  records = [],
  signal = notRun
) => buildReadinessReport(
  OWNER,
  records,
  signal
);

const fixture = () => {
  const records = new Map([
    [first.metadata.documentId, first],
    [second.metadata.documentId, second]
  ]);

  let reads = 0;

  const access = {
    readOwnDocument: async (_, id, version) => {
      reads++;

      const stored = records.get(id);

      assert.ok(stored);

      assert.equal(
        stored.metadata.version,
        version
      );

      return stored;
    }
  };

  return {
    records,
    access,
    reads: () => reads
  };
};

// 01

test("readiness parser accepts immutable reference lists", () => {
  assert.deepEqual(
    parseReadinessRequest(input()),
    input()
  );

  const data = input([
    ref(first),
    ref(second)
  ]);

  const parsed = parseReadinessRequest(data);

  assert.deepEqual(parsed, data);
  assert.ok(Object.isFrozen(parsed));
  assert.ok(Object.isFrozen(parsed.documents));
  assert.ok(Object.isFrozen(parsed.documents[0]));
});

// 02

test("client-controlled evidence and duplicate IDs are rejected", () => {
  for (const value of [
    {...input(), ownerUid: OWNER},
    {...input(), readiness: "prepared_for_review"},
    {...input(), consistency: advisory()},
    input([{
      ...ref(first),
      fullName: "Injected Name"
    }]),
    input([ref(first), ref(first)]),
    input([ref(first), ref(second), ref(first)]),
    input([{documentId: "../invalid", version: 1}]),
    input([{documentId: randomUUID(), version: 0}])
  ]) {
    assert.throws(
      () => parseReadinessRequest(value),
      {code: "invalid-argument"}
    );
  }
});

// 03

test("accessors proxies and sparse lists are rejected", () => {
  let invoked = false;

  const malicious = input();

  Object.defineProperty(malicious, "documents", {
    enumerable: true,
    get() {
      invoked = true;
      return [];
    }
  });

  for (const value of [
    malicious,
    new Proxy(input(), {}),
    input(new Proxy([], {})),
    input(Array(1)),
    null,
    []
  ]) {
    assert.throws(
      () => parseReadinessRequest(value),
      {code: "invalid-argument"}
    );
  }

  assert.equal(invoked, false);
});

// 04

test("unsupported readiness service categories fail closed", () => {
  for (const value of [
    {...input(), categoryId: "passport_renewal"},
    {...input(), serviceId: "vehicle_licence_service"}
  ]) {
    assert.throws(
      () => parseReadinessRequest(value),
      {code: "failed-precondition"}
    );
  }
});

// 05

test("empty evidence produces mandatory upload actions", () => {
  const result = report();

  assert.equal(result.status, "incomplete");

  assert.equal(
    result.documents.filter(
      item => item.status === "missing_required"
    ).length,
    2
  );

  assert.equal(
    result.nextActions.filter(
      item => item.code === "upload_required_document"
    ).length,
    2
  );

  assert.equal(
    result.consistency.mode,
    "not_run"
  );
});

// 06

test("partial evidence preserves registry requirement semantics", () => {
  const result = report([first.metadata]);

  assert.equal(result.status, "incomplete");

  const documents = Object.fromEntries(
    result.documents.map(
      item => [item.documentTypeId, item]
    )
  );

  assert.equal(documents[NIC].status, "available");

  assert.equal(
    documents[BIRTH].status,
    "missing_required"
  );

  assert.equal(
    documents.studio_photo_acknowledgement.status,
    "optional_not_provided"
  );

  assert.equal(
    result.nextActions.filter(
      item => item.code === "upload_required_document"
    ).length,
    1
  );
});

// 07

test("simulation cannot produce prepared readiness", () => {
  const result = report(pair(), simulated);

  assert.equal(result.status, "requires_review");

  assert.ok(result.consistency.findings.every(
    item => item.status === "insufficient_evidence"
  ));

  assert.ok(result.nextActions.some(
    item => item.code === "complete_consistency_verification"
  ));
});

// 08

test("birth date discrepancy produces a specific review action", () => {
  const result = report(
    pair(),
    advisory("match", "discrepancy")
  );

  assert.equal(
    result.status,
    "requires_correction"
  );

  assert.ok(result.nextActions.some(
    item =>
      item.code === "review_birth_date_difference" &&
      item.field === "dateOfBirth"
  ));
});

// 09

test("name variants require review rather than rejection", () => {
  const result = report(
    pair(),
    advisory("manual_review", "match")
  );

  assert.equal(result.status, "requires_review");

  assert.ok(result.nextActions.some(
    item => item.code === "review_name_difference"
  ));
});

// 10

test("invalid advisory evidence requires correction", () => {
  const result = report(
    pair(),
    advisory("invalid_evidence", "match")
  );

  assert.equal(
    result.status,
    "requires_correction"
  );

  assert.ok(result.nextActions.some(
    item => item.code === "review_invalid_evidence"
  ));
});

// 11

test("complete advisory matches remain subject to human review", () => {
  const result = report(pair(), advisory());

  assert.equal(
    result.status,
    "prepared_for_review"
  );

  assert.equal(
    result.manualVerificationRequired,
    true
  );

  assert.equal(
    result.verificationStatus,
    "unverified_prototype"
  );

  assert.equal(
    result.nextActions.at(-1).code,
    "human_verification_required"
  );

  assert.equal("approved" in result, false);
  assert.equal("eligible" in result, false);
});

// 12

test("invalid owner context expiry and duplicate records are denied", () => {
  for (const records of [
    [{...first.metadata, ownerUid: "foreign-owner"}],
    [{...first.metadata, categoryId: "passport_renewal"}],
    [{...first.metadata, configurationVersion: "prototype-v2"}],
    [{...first.metadata, extra: true}],
    [first.metadata, first.metadata],
    [
      first.metadata,
      {
        ...second.metadata,
        documentTypeId: NIC,
        declaredDocumentType: NIC
      }
    ]
  ]) {
    assert.throws(
      () => report(records),
      {code: "failed-precondition"}
    );
  }

  assert.throws(
    () => buildReadinessReport(
      OWNER,
      [first.metadata],
      notRun,
      first.metadata.expiresAtMs
    ),
    {code: "failed-precondition"}
  );

  assert.throws(
    () => report([first.metadata], advisory()),
    {code: "failed-precondition"}
  );
});

// 13

test("readiness reports are immutable and omit private metadata", () => {
  const result = report(pair(), simulated);

  assert.deepEqual(
    result,
    report(
      [...pair()].reverse(),
      simulated
    )
  );

  for (const value of [
    result,
    result.documents,
    result.documents[0],
    result.documents[0].reference,
    result.consistency,
    result.consistency.findings,
    result.consistency.findings[0],
    result.nextActions,
    result.nextActions[0]
  ]) {
    assert.ok(Object.isFrozen(value));
  }

  const serialized = JSON.stringify(result);

  for (const forbidden of [
    OWNER,
    first.metadata.contentSha256,
    first.metadata.objectKey,
    "ownerUid",
    "reservationId",
    "contentBase64",
    "storageGeneration"
  ]) {
    assert.equal(
      serialized.includes(forbidden),
      false
    );
  }
});

// 14

test("stored readiness uses verified references and simulation",
  async () => {
    const f = fixture();

    const guardCalls = [];

    const assess = createStoredReadiness(
      f.access,
      async (_, uid, records) => {
        assert.equal(uid, OWNER);
        guardCalls.push(records.length);
      }
    );

    const empty = await assess(
      request,
      input()
    );

    assert.equal(empty.status, "incomplete");
    assert.equal(f.reads(), 0);

    guardCalls.length = 0;

    const result = await assess(
      request,
      input([ref(first), ref(second)])
    );

    assert.equal(result.status, "requires_review");
    assert.equal(result.consistency.mode, "simulated");
    assert.deepEqual(guardCalls, [0, 2, 2]);

    assert.equal(f.reads(), 8);
  }
);

// 15

test("unauthorized or corrupted content prevents a report",
  async () => {
    const f = fixture();

    const assess = createStoredReadiness(
      f.access,
      async () => {}
    );

    await assert.rejects(
      () => assess({}, input()),
      {code: "unauthenticated"}
    );

    f.records.set(first.metadata.documentId, {
      ...first,
      content: Buffer.from("corrupted")
    });

    await assert.rejects(
      () => assess(request, input([ref(first)])),
      {code: "data-loss"}
    );

    f.records.set(first.metadata.documentId, {
      ...first,
      metadata: {
        ...first.metadata,
        ownerUid: "foreign-owner"
      }
    });

    await assert.rejects(
      () => assess(request, input([ref(first)])),
      {code: "not-found"}
    );
  }
);

// 16

test("failed current-version guards and metadata changes block disclosure",
  async () => {
    const f = fixture();

    let guardCalls = 0;

    const assess = createStoredReadiness(
      f.access,
      async () => {
        guardCalls++;

        if (guardCalls === 3) {
          throw new Error("Synthetic snapshot change");
        }
      }
    );

    await assert.rejects(
      () => assess(
        request,
        input([ref(first), ref(second)])
      ),
      /Synthetic snapshot change/
    );

    const changed = fixture();

    const assessChanged = createStoredReadiness(
      changed.access,
      async (_, uid, records) => {
        assert.equal(uid, OWNER);

        if (records.length === 2) {
          changed.records.set(
            first.metadata.documentId,
            {
              ...first,
              metadata: {
                ...first.metadata,
                storageGeneration: "987654321"
              }
            }
          );
        }
      }
    );

    await assert.rejects(
      () => assessChanged(
        request,
        input([ref(first), ref(second)])
      ),
      {code: "not-found"}
    );
  }
);

const {
  createSyntheticReadinessSelector,
  makeSyntheticReadinessFixture
} = require("../lib/readiness/syntheticLiveReadiness");

const liveEnvironment = () => ({
  HARIMAGA_LIVE_READINESS: "true",
  HARIMAGA_LIVE_READINESS_UID: OWNER,
  GEMINI_API_KEY: "synthetic-unit-test-key"
});

const makeLiveStored = async (
  type,
  conflicting = false
) => {
  const {prepared} =
    await makeSyntheticReadinessFixture(
      type,
      conflicting
    );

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

  return {
    metadata: buildReadyDocumentCandidate(
      allocation.pending,
      {
        generation: "123456789",
        sizeBytes: prepared.metadata.sizeBytes,
        mimeType: "image/jpeg"
      },
      now
    ),
    content: prepared.content
  };
};

const livePair = async (
  conflicting = false
) => Promise.all([
  makeLiveStored(NIC),
  makeLiveStored(BIRTH, conflicting)
]);

const forbiddenTransport = () => {
  throw new Error("Unexpected transport construction");
};

// 17

test("live readiness is disabled by default and scoped to one account",
  async () => {
    const off = createSyntheticReadinessSelector(
      {},
      forbiddenTransport
    );

    assert.equal(
      await off(OWNER, pair()),
      null
    );

    const scoped = createSyntheticReadinessSelector(
      liveEnvironment(),
      forbiddenTransport
    );

    assert.equal(
      await scoped("foreign-owner", pair()),
      null
    );
  }
);

// 18

test("live readiness rejects CI and missing credentials",
  async () => {
    for (const override of [
      {CI: "true"},
      {GITHUB_ACTIONS: "true"},
      {GEMINI_API_KEY: ""},
      {HARIMAGA_LIVE_READINESS_UID: ""}
    ]) {
      const select = createSyntheticReadinessSelector(
        {...liveEnvironment(), ...override},
        forbiddenTransport
      );

      await assert.rejects(
        select(OWNER, pair()),
        {code: "failed-precondition"}
      );
    }
  }
);

// 19

test("nonfixture documents are rejected before transport construction",
  async () => {
    const select = createSyntheticReadinessSelector(
      liveEnvironment(),
      forbiddenTransport
    );

    await assert.rejects(
      select(OWNER, pair()),
      {code: "failed-precondition"}
    );
  }
);

// 20

test("live fixture bytes and request budget are enforced",
  async () => {
    const records = await livePair();

    const env = liveEnvironment();

    let calls = 0;

    const select = createSyntheticReadinessSelector(
      env,
      () => ({
        async generateContent() {
          calls++;
          return {
            text: JSON.stringify({
              detectedDocumentType: NIC,
              isReadable: true,
              fullName: "SYNTHETIC TEST PERSON",
              dateOfBirth: "2000-02-29"
            }),
            candidates: [{finishReason: "STOP"}]
          };
        }
      })
    );

    const metadata = records.map(
      item => item.metadata
    );

    const extract = await select(OWNER, metadata);

    await assert.rejects(
      extract(Buffer.from("foreign content"), NIC),
      {code: "failed-precondition"}
    );

    assert.equal(calls, 0);

    await extract(records[0].content, NIC);

    assert.equal(calls, 1);

    await assert.rejects(
      extract(records[0].content, NIC),
      {code: "failed-precondition"}
    );

    const second = await select(OWNER, metadata);

    env.HARIMAGA_LIVE_READINESS = "false";

    await assert.rejects(
      second(records[0].content, NIC),
      {code: "failed-precondition"}
    );

    env.HARIMAGA_LIVE_READINESS = "true";

    await assert.rejects(
      select(OWNER, metadata),
      {code: "resource-exhausted"}
    );

    assert.equal(calls, 1);
  }
);

// 21

test("guarded inference produces advisory readiness and correction findings",
  async () => {
    for (const conflicting of [false, true]) {
      const records = await livePair(conflicting);

      const byId = new Map(
        records.map(item => [
          item.metadata.documentId,
          item
        ])
      );

      let calls = 0;

      const select = createSyntheticReadinessSelector(
        liveEnvironment(),
        () => ({
          async generateContent(modelRequest) {
            calls++;

            const bytes = Buffer.from(
              modelRequest.contents[0].inlineData.data,
              "base64"
            );

            const matched = records.find(
              item => item.content.equals(bytes)
            );

            assert.ok(matched);

            const type =
              matched.metadata.declaredDocumentType;

            return {
              text: JSON.stringify({
                detectedDocumentType: type,
                isReadable: true,
                fullName: "SYNTHETIC TEST PERSON",
                dateOfBirth:
                  conflicting && type === BIRTH ?
                    "2000-03-01" :
                    "2000-02-29"
              }),
              candidates: [{finishReason: "STOP"}]
            };
          }
        })
      );

      const guards = [];

      const assess = createStoredReadiness(
        {
          readOwnDocument: async (_, id) => {
            const item = byId.get(id);
            assert.ok(item);
            return item;
          }
        },
        async (_, uid, snapshot) => {
          assert.equal(uid, OWNER);
          guards.push(snapshot.length);
        },
        select
      );

      const result = await assess(
        request,
        input(records.map(ref))
      );

      assert.equal(
        result.status,
        conflicting ?
          "requires_correction" :
          "prepared_for_review"
      );

      assert.equal(
        result.consistency.mode,
        "advisory"
      );

      assert.equal(
        result.manualVerificationRequired,
        true
      );

      assert.deepEqual(guards, [0, 2, 2]);
      assert.equal(calls, 2);

      if (conflicting) {
        assert.ok(result.nextActions.some(
          item =>
            item.code === "review_birth_date_difference"
        ));
      }

      for (const value of [
        "SYNTHETIC TEST PERSON",
        "2000-02-29",
        "2000-03-01",
        "synthetic-unit-test-key"
      ]) {
        assert.equal(
          JSON.stringify(result).includes(value),
          false
        );
      }
    }
  }
);
