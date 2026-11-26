"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  evaluateRequirements,
} = require("../lib/registry/requirementsEngine");

const {
  configuredServiceRegistry: registry,
} = require("../lib/registry/configuredRegistry");

const passport = "passport_service";
const birth = "birth_certificate_service";
const transport = "vehicle_licence_service";

const passportDocuments = [
  "national_identity_card",
  "birth_certificate",
  "studio_photo_acknowledgement"
];

const passportMandatory = [
  "national_identity_card",
  "birth_certificate"
];

const birthDocuments = [
  "applicant_identity_card",
  "hospital_birth_declaration"
];

const specifications = [
  {
    serviceId: passport,
    categoryId: "new_passport",
    documents: passportDocuments,
    mandatory: passportMandatory,
    conditional: []
  },
  {
    serviceId: passport,
    categoryId: "passport_renewal",
    documents: passportDocuments,
    mandatory: passportMandatory,
    conditional: []
  },
  {
    serviceId: birth,
    categoryId: "certified_birth_certificate_copy",
    documents: birthDocuments,
    mandatory: ["applicant_identity_card"],
    conditional: ["hospital_birth_declaration"]
  },
  {
    serviceId: birth,
    categoryId: "historical_birth_record_search",
    documents: birthDocuments,
    mandatory: ["applicant_identity_card"],
    conditional: ["hospital_birth_declaration"]
  }
];

const makeRequest = (spec, documents = []) => ({
  serviceId: spec.serviceId,
  categoryId: spec.categoryId,
  declaredPresentDocumentTypeIds: [...documents]
});

const passportRequest = (documents = []) =>
  makeRequest(specifications[0], documents);

const expectFailure = (input, errorCode) => {
  const result = evaluateRequirements(input);

  assert.deepEqual(result, {
    ok: false,
    errorCode
  });

  assert.equal(Object.isFrozen(result), true);
};

// Exhaustive coverage of all 24 document combinations.

for (const spec of specifications) {
  const combinationCount = 2 ** spec.documents.length;

  for (let mask = 0; mask < combinationCount; mask++) {
    const declared = spec.documents.filter(
      (_, index) => (mask & (1 << index)) !== 0
    );

    const label = declared.length === 0 ?
      "none" : declared.join(", ");

    test(
      `Requirements: ${spec.categoryId} | ${label}`,
      () => {
        const missing = spec.mandatory.filter(
          document => !declared.includes(document)
        );

        const complete = missing.length === 0;

        const expected = {
          ok: true,
          serviceId: spec.serviceId,
          categoryId: spec.categoryId,
          configurationVersion: "prototype-v1",
          verificationStatus: "unverified_prototype",
          status: complete ?
            "needs_review" : "incomplete",
          declaredPresentDocumentTypeIds: declared,
          mandatoryDocumentsDeclaredPresent: complete,
          missingMandatoryDocumentTypeIds: missing,
          unresolvedConditionalDocumentTypeIds:
            spec.conditional,
          manualVerificationRequired: true
        };

        const result = evaluateRequirements(
          makeRequest(spec, declared)
        );

        assert.deepEqual(result, expected);

        assert.notEqual(result.status, "approved");

        assert.equal(
          result.manualVerificationRequired,
          true
        );
      }
    );
  }
}

test("Requirements: malformed requests rejected", () => {
  const invalid = [
    undefined,
    null,
    {},
    [],
    "",
    123,
    true,
    {
      serviceId: passport,
      categoryId: "new_passport"
    },
    {
      ...passportRequest(),
      role: "admin"
    },
    {
      ...passportRequest(),
      status: "approved"
    },
    {
      ...passportRequest(),
      manualVerificationRequired: false
    },
    {
      ...passportRequest(),
      declaredPresentDocumentTypeIds: "invalid"
    },
    passportRequest([
      "birth_certificate",
      "birth_certificate"
    ]),
    passportRequest(["INVALID_DOCUMENT"]),
    passportRequest(["a".repeat(65)])
  ];

  for (const input of invalid) {
    expectFailure(input, "INVALID_REQUEST");
  }
});

test("Requirements: unknown service rejected", () => {
  for (const serviceId of [
    "unknown_service",
    "constructor"
  ]) {
    expectFailure({
      ...passportRequest(),
      serviceId
    }, "UNKNOWN_SERVICE");
  }
});

test("Requirements: pending transport rejected", () => {
  for (const spec of specifications) {
    expectFailure({
      serviceId: transport,
      categoryId: spec.categoryId,
      declaredPresentDocumentTypeIds: []
    }, "SERVICE_UNAVAILABLE");
  }
});

test("Requirements: unknown and cross-service categories", () => {
  expectFailure({
    ...passportRequest(),
    categoryId: "unknown_category"
  }, "UNKNOWN_CATEGORY");

  for (const spec of specifications) {
    const otherService = spec.serviceId === passport ?
      birth : passport;

    expectFailure({
      ...makeRequest(spec),
      serviceId: otherService
    }, "UNKNOWN_CATEGORY");
  }
});

test("Requirements: unknown document identifiers rejected", () => {
  for (const spec of specifications) {
    expectFailure(
      makeRequest(spec, ["unknown_document"]),
      "UNKNOWN_DOCUMENT_TYPE"
    );

    const foreignDocument = spec.serviceId === passport ?
      "applicant_identity_card" :
      "national_identity_card";

    expectFailure(
      makeRequest(spec, [foreignDocument]),
      "UNKNOWN_DOCUMENT_TYPE"
    );
  }
});

test("Requirements: deterministic error precedence", () => {
  expectFailure({
    ...passportRequest(),
    serviceId: "unknown_service",
    role: "admin"
  }, "INVALID_REQUEST");

  expectFailure({
    ...passportRequest(["unknown_document"]),
    serviceId: "unknown_service",
    categoryId: "unknown_category"
  }, "UNKNOWN_SERVICE");

  expectFailure({
    ...passportRequest(["unknown_document"]),
    serviceId: transport,
    categoryId: "unknown_category"
  }, "SERVICE_UNAVAILABLE");

  expectFailure({
    ...passportRequest(["unknown_document"]),
    categoryId: "unknown_category"
  }, "UNKNOWN_CATEGORY");
});

test("Requirements: document ordering is deterministic", () => {
  const permutations = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0]
  ];

  for (const spec of specifications) {
    const expected = evaluateRequirements(
      makeRequest(spec, spec.documents)
    );

    const orders = spec.documents.length === 3 ?
      permutations : [[0, 1], [1, 0]];

    for (const order of orders) {
      const documents = order.map(
        index => spec.documents[index]
      );

      assert.deepEqual(
        evaluateRequirements(
          makeRequest(spec, documents)
        ),
        expected
      );
    }

    assert.deepEqual(
      expected.declaredPresentDocumentTypeIds,
      spec.documents
    );
  }
});

test("Requirements: response deeply immutable", () => {
  const result = evaluateRequirements(
    passportRequest(passportMandatory)
  );

  assert.equal(Object.isFrozen(result), true);

  for (const field of [
    "declaredPresentDocumentTypeIds",
    "missingMandatoryDocumentTypeIds",
    "unresolvedConditionalDocumentTypeIds"
  ]) {
    assert.equal(
      Object.isFrozen(result[field]),
      true
    );

    assert.throws(() => {
      result[field].push("manipulated_document");
    }, TypeError);
  }

  assert.throws(() => {
    result.status = "approved";
  }, TypeError);

  assert.throws(() => {
    result.manualVerificationRequired = false;
  }, TypeError);
});

test("Requirements: caller input remains isolated", () => {
  const input = passportRequest(passportMandatory);
  const before = structuredClone(input);

  const result = evaluateRequirements(input);
  const expected = structuredClone(result);

  assert.deepEqual(input, before);

  assert.equal(Object.isFrozen(input), false);

  assert.notEqual(
    result.declaredPresentDocumentTypeIds,
    input.declaredPresentDocumentTypeIds
  );

  input.declaredPresentDocumentTypeIds.length = 0;
  input.serviceId = transport;
  input.categoryId = "unknown_category";

  assert.deepEqual(result, expected);
});

test("Requirements: repeated calls preserve registry state", () => {
  const originalRegistry = structuredClone(
    registry.listServices()
  );

  for (const spec of specifications) {
    const input = makeRequest(spec, spec.documents);

    const expected = evaluateRequirements(input);

    for (let iteration = 0; iteration < 100; iteration++) {
      assert.deepEqual(
        evaluateRequirements(input),
        expected
      );

      assert.equal(
        evaluateRequirements(
          makeRequest(spec)
        ).status,
        "incomplete"
      );

      expectFailure({
        ...input,
        role: "admin"
      }, "INVALID_REQUEST");
    }
  }

  assert.deepEqual(
    registry.listServices(),
    originalRegistry
  );
});
