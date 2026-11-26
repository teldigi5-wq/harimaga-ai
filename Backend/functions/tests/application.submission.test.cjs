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
  parseApplicationSubmission,
  buildSubmissionFingerprint
} = require("../lib/applications/applicationRequest");

const {
  buildApplicationSubmission
} = require("../lib/applications/applicationSubmission");

const {
  initializeDocumentSeries,
  allocateDocumentVersion,
  buildReadyDocumentCandidate
} = require("../lib/storage/documentLifecycle");

const {
  prepareDocumentForStorage
} = require("../lib/storage/prepareDocumentForStorage");

const OWNER = "synthetic-application-owner";
const NIC = "national_identity_card";
const BIRTH = "birth_certificate";

const makeRecord = async type => {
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

  return buildReadyDocumentCandidate(
    allocation.pending,
    {
      generation: "123456789",
      sizeBytes: prepared.metadata.sizeBytes,
      mimeType: "image/jpeg"
    },
    now
  );
};

let first;
let second;

before(async () => {
  first = await makeRecord(NIC);
  second = await makeRecord(BIRTH);
});

const ref = record => ({
  documentId: record.documentId,
  version: record.version
});

const request = () => ({
  serviceId: "passport_service",
  categoryId: "new_passport",
  documents: [ref(first), ref(second)],
  idempotencyKey: randomUUID(),
  acknowledgePrototype: true
});

const build = (
  data = request(),
  records = [first, second],
  owner = OWNER,
  now = Date.now()
) => buildApplicationSubmission(
  owner,
  randomUUID(),
  data,
  records,
  now
);

// 01

test("strict submission parser canonicalizes document ordering",
  () => {
    const data = request();

    const a = parseApplicationSubmission(data);

    const b = parseApplicationSubmission({
      ...data,
      documents: [...data.documents].reverse()
    });

    assert.deepEqual(a, b);

    assert.ok(Object.isFrozen(a));
    assert.ok(Object.isFrozen(a.documents));
    assert.ok(Object.isFrozen(a.documents[0]));
  }
);

// 02

test("prototype acknowledgement and UUID key are mandatory",
  () => {
    for (const data of [
      {...request(), acknowledgePrototype: false},
      {...request(), acknowledgePrototype: "true"},
      {...request(), idempotencyKey: "../invalid"},
      {...request(), idempotencyKey: null}
    ]) {
      assert.throws(
        () => parseApplicationSubmission(data),
        {code: "invalid-argument"}
      );
    }
  }
);

// 03

test("client cannot control routing ownership status or evidence",
  () => {
    for (const injected of [
      {ownerUid: OWNER},
      {applicationId: randomUUID()},
      {departmentId: "department_motor_traffic"},
      {status: "approved"},
      {readinessStatus: "prepared_for_review"},
      {contentSha256: "a".repeat(64)}
    ]) {
      assert.throws(
        () => parseApplicationSubmission({
          ...request(),
          ...injected
        }),
        {code: "invalid-argument"}
      );
    }

    const data = request();

    data.documents[0].fullName = "Injected Name";

    assert.throws(
      () => parseApplicationSubmission(data),
      {code: "invalid-argument"}
    );
  }
);

// 04

test("accessors proxies and duplicate document IDs fail closed",
  () => {
    const data = request();

    let invoked = false;

    Object.defineProperty(data, "documents", {
      enumerable: true,
      get() {
        invoked = true;
        return [];
      }
    });

    for (const invalid of [
      data,
      new Proxy(request(), {}),
      {
        ...request(),
        documents: [ref(first), ref(first)]
      },
      null,
      []
    ]) {
      assert.throws(
        () => parseApplicationSubmission(invalid),
        {code: "invalid-argument"}
      );
    }

    assert.equal(invoked, false);
  }
);

// 05

test("incomplete and unsupported applications are rejected",
  () => {
    for (const data of [
      {...request(), documents: []},
      {...request(), documents: [ref(first)]},
      {...request(), categoryId: "passport_renewal"},
      {...request(), serviceId: "vehicle_licence_service"}
    ]) {
      assert.throws(
        () => parseApplicationSubmission(data),
        {code: "failed-precondition"}
      );
    }
  }
);

// 06

test("equivalent requests share a canonical fingerprint",
  () => {
    const data = request();

    const firstHash = buildSubmissionFingerprint(
      OWNER,
      data
    );

    const secondHash = buildSubmissionFingerprint(
      OWNER,
      {
        ...data,
        documents: [...data.documents].reverse(),
        idempotencyKey: randomUUID()
      }
    );

    assert.match(firstHash, /^[0-9a-f]{64}$/);
    assert.equal(firstHash, secondHash);
  }
);

// 07

test("fingerprints bind ownership document identities and versions",
  () => {
    const data = request();

    const original = buildSubmissionFingerprint(
      OWNER,
      data
    );

    assert.notEqual(
      original,
      buildSubmissionFingerprint("other-owner", data)
    );

    assert.notEqual(
      original,
      buildSubmissionFingerprint(OWNER, {
        ...data,
        documents: [
          {...ref(first), version: 2},
          ref(second)
        ]
      })
    );

    assert.notEqual(
      original,
      buildSubmissionFingerprint(OWNER, {
        ...data,
        documents: [
          {documentId: randomUUID(), version: 1},
          ref(second)
        ]
      })
    );
  }
);

// 08

test("submission routing is derived from the trusted registry",
  () => {
    const result = build();

    assert.equal(
      result.departmentId,
      "department_immigration_emigration"
    );

    assert.equal(
      result.internalServiceCode,
      "INTERNAL-PP-01"
    );

    assert.equal(
      result.configurationVersion,
      "prototype-v1"
    );

    assert.equal(
      result.verificationStatus,
      "unverified_prototype"
    );
  }
);

// 09

test("submission binds exact document versions and integrity metadata",
  () => {
    const result = build();

    assert.equal(result.evidence.length, 2);

    assert.deepEqual(
      result.evidence.map(item => item.documentTypeId),
      [NIC, BIRTH]
    );

    for (const record of [first, second]) {
      const evidence = result.evidence.find(
        item => item.documentId === record.documentId
      );

      assert.equal(evidence.version, record.version);

      assert.equal(
        evidence.contentSha256,
        record.contentSha256
      );

      assert.equal(
        evidence.storageGeneration,
        record.storageGeneration
      );

      assert.equal(
        evidence.reservationId,
        record.reservationId
      );

      assert.equal(
        evidence.expiresAtMs,
        record.expiresAtMs
      );
    }
  }
);

// 10

test("foreign stale malformed and mismatched evidence is rejected",
  () => {
    for (const records of [
      [{...first, ownerUid: "foreign-owner"}, second],
      [{...first, extra: true}, second],
      [{...first, categoryId: "passport_renewal"}, second],
      [{...first, configurationVersion: "prototype-v2"}, second],
      [first, first]
    ]) {
      assert.throws(
        () => build(request(), records),
        {code: "failed-precondition"}
      );
    }

    assert.throws(
      () => build({
        ...request(),
        documents: [
          {...ref(first), version: 2},
          ref(second)
        ]
      }),
      {code: "failed-precondition"}
    );

    assert.throws(
      () => build(
        request(),
        [first, second],
        OWNER,
        Math.max(first.expiresAtMs, second.expiresAtMs)
      ),
      {code: "failed-precondition"}
    );
  }
);

// 11

test("submission cannot establish approval or verified consistency",
  () => {
    const result = build();

    assert.equal(result.status, "submitted_for_review");
    assert.equal(result.readinessStatus, "requires_review");
    assert.equal(result.consistencyMode, "not_run");
    assert.equal(result.prototype, true);
    assert.equal(result.manualVerificationRequired, true);
    assert.equal(result.acknowledgePrototype, true);
    assert.equal("approved" in result, false);
    assert.equal("eligible" in result, false);
  }
);

// 12

test("internal submission records are immutable and deterministic",
  () => {
    const data = request();
    const id = randomUUID();
    const now = Date.now();

    const a = buildApplicationSubmission(
      OWNER,
      id,
      data,
      [first, second],
      now
    );

    const b = buildApplicationSubmission(
      OWNER,
      id,
      {
        ...data,
        documents: [...data.documents].reverse()
      },
      [second, first],
      now
    );

    assert.deepEqual(a, b);

    assert.ok(Object.isFrozen(a));
    assert.ok(Object.isFrozen(a.evidence));
    assert.ok(Object.isFrozen(a.evidence[0]));

    const serialized = JSON.stringify(a);

    for (const forbidden of [
      "fullName",
      "dateOfBirth",
      "contentBase64",
      "objectKey"
    ]) {
      assert.equal(
        serialized.includes(forbidden),
        false
      );
    }
  }
);
