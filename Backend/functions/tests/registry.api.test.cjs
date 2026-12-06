"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  parseListServicesRequest,
  parseGetServiceCategoriesRequest,
  parseGetServiceRequirementsRequest,
  parseEvaluateServiceRequirementsRequest
} = require("../lib/registry/registryApiValidation");

const {
  listServiceCatalog: list
} = require("../lib/registry/registryApiService");

const {
  getServiceCategoryCatalog: categories
} = require("../lib/registry/registryApiCategoryService");

const {
  getDocumentRequirements: requirements
} = require("../lib/registry/registryApiRequirementsService");

const {
  evaluateServiceDocumentRequirements: evaluate
} = require("../lib/registry/registryApiEvaluationService");

const {
  configuredServiceRegistry: registry
} = require("../lib/registry/configuredRegistry");

const passport = "passport_service";
const birth = "birth_certificate_service";
const transport = "vehicle_licence_service";

const passportRequest = {
  serviceId: passport,
  categoryId: "new_passport"
};

const passportDocuments = [
  "national_identity_card",
  "birth_certificate",
  "studio_photo_acknowledgement"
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
    mandatory: passportDocuments.slice(0, 2),
    conditional: []
  },
  {
    serviceId: passport,
    categoryId: "passport_renewal",
    documents: passportDocuments,
    mandatory: passportDocuments.slice(0, 2),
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

const makeRequest = spec => ({
  serviceId: spec.serviceId,
  categoryId: spec.categoryId
});

const evaluationRequest = (spec, documents = []) => ({
  ...makeRequest(spec),
  declaredPresentDocumentTypeIds: [...documents]
});

const serviceFields = [
  "serviceId",
  "title",
  "description",
  "disclaimer",
  "availability",
  "configurationVersion",
  "verificationStatus"
].sort();

const categoryFields = [
  "categoryId",
  "title",
  "description"
].sort();

const documentFields = [
  "documentTypeId",
  "requirementLevel",
  "title",
  "description",
  "allowedMimeTypes",
  "maxSizeBytes",
  "requiresSharpSanitization",
  "expectedFieldsToExtract",
  "maxDocumentAgeDays",
  "issuingAuthority"
].sort();

const verifyFrozen = value => {
  if (value === null || typeof value !== "object") {
    return;
  }

  assert.equal(Object.isFrozen(value), true);

  for (const child of Object.values(value)) {
    verifyFrozen(child);
  }
};

const expectError = (operation, input, code, message) => {
  assert.throws(
    () => operation(input),
    {code, message}
  );
};

const invalidMessage =
  "Invalid service registry request.";

const parserCases = [
  {
    name: "listServices",
    parser: parseListServicesRequest,
    operation: list,
    input: {}
  },
  {
    name: "getServiceCategories",
    parser: parseGetServiceCategoriesRequest,
    operation: categories,
    input: {serviceId: passport}
  },
  {
    name: "getServiceRequirements",
    parser: parseGetServiceRequirementsRequest,
    operation: requirements,
    input: passportRequest
  },
  {
    name: "evaluateServiceRequirements",
    parser: parseEvaluateServiceRequirementsRequest,
    operation: evaluate,
    input: evaluationRequest(specifications[0])
  }
];

// Eight request validation tests.

for (const entry of parserCases) {
  test(`API parser: ${entry.name} accepts exact input`, () => {
    const input = structuredClone(entry.input);

    const result = entry.parser(input);

    assert.deepEqual(result, entry.input);
    assert.notEqual(result, input);

    verifyFrozen(result);

    assert.equal(Object.isFrozen(input), false);
  });

  test(`API parser: ${entry.name} rejects invalid input`, () => {
    const invalid = [
      null,
      undefined,
      [],
      "",
      123,
      true,
      {...entry.input, role: "admin"},
      {...entry.input, departmentId: "department_motor_traffic"},
      {...entry.input, verificationStatus: "verified_statutory"},
      {...entry.input, status: "approved"},
      {...entry.input, manualVerificationRequired: false}
    ];

    for (const input of invalid) {
      assert.equal(entry.parser(input), undefined);

      expectError(
        entry.operation,
        input,
        "invalid-argument",
        invalidMessage
      );
    }
  });
}

test("API parser: identifier and collection boundaries", () => {
  for (const length of [1, 64]) {
    const serviceId = "a".repeat(length);

    assert.deepEqual(
      parseGetServiceCategoriesRequest({serviceId}),
      {serviceId}
    );
  }

  for (const serviceId of [
    "",
    "a".repeat(65),
    "UPPERCASE",
    " passport_service",
    "passport_service\n",
    "__proto__",
    "invalid/path"
  ]) {
    assert.equal(
      parseGetServiceCategoriesRequest({serviceId}),
      undefined
    );
  }

  const documents = Array.from(
    {length: 32},
    (_, index) => `document_${index}`
  );

  assert.ok(
    parseEvaluateServiceRequirementsRequest(
      evaluationRequest(specifications[0], documents)
    )
  );

  assert.equal(
    parseEvaluateServiceRequirementsRequest(
      evaluationRequest(
        specifications[0],
        [...documents, "extra_document"]
      )
    ),
    undefined
  );

  assert.equal(
    parseEvaluateServiceRequirementsRequest(
      evaluationRequest(
        specifications[0],
        ["birth_certificate", "birth_certificate"]
      )
    ),
    undefined
  );
});

test("API parser: immutable request snapshots", () => {
  const input = evaluationRequest(
    specifications[0],
    passportDocuments
  );

  const expected = structuredClone(input);

  const result =
    parseEvaluateServiceRequirementsRequest(input);

  input.serviceId = transport;
  input.declaredPresentDocumentTypeIds.length = 0;

  assert.deepEqual(result, expected);

  verifyFrozen(result);
});

test("API parser: null-prototype requests accepted", () => {
  for (const entry of parserCases) {
    const input = Object.assign(
      Object.create(null),
      structuredClone(entry.input)
    );

    assert.deepEqual(
      entry.parser(input),
      entry.input
    );
  }
});

// Service discovery response contract.

test("API: exact service catalog response", () => {
  const result = list({});

  assert.deepEqual(Object.keys(result), ["services"]);

  assert.equal(result.services.length, 3);

  const expected = {
    [passport]: "prototype_available",
    [birth]: "prototype_available",
    [transport]: "pending_scope_confirmation"
  };

  assert.deepEqual(
    result.services.map(service => service.serviceId).sort(),
    Object.keys(expected).sort()
  );

  for (const service of result.services) {
    assert.deepEqual(
      Object.keys(service).sort(),
      serviceFields
    );

    assert.equal(
      service.availability,
      expected[service.serviceId]
    );

    assert.equal(
      service.verificationStatus,
      "unverified_prototype"
    );

    assert.equal(
      service.configurationVersion,
      "prototype-v1"
    );
  }
});

// Two category discovery contract tests.

for (const serviceId of [passport, birth]) {
  test(`API: exact category catalog for ${serviceId}`, () => {
    const result = categories({serviceId});

    const expected = specifications.filter(
      spec => spec.serviceId === serviceId
    );

    assert.deepEqual(
      Object.keys(result).sort(),
      ["categories", "service"]
    );

    assert.deepEqual(
      result.categories.map(category => category.categoryId),
      expected.map(spec => spec.categoryId)
    );

    assert.deepEqual(
      result.service,
      list({}).services.find(
        service => service.serviceId === serviceId
      )
    );

    for (const category of result.categories) {
      assert.deepEqual(
        Object.keys(category).sort(),
        categoryFields
      );
    }
  });
}

// Four document requirements and four evaluation contracts.

for (const spec of specifications) {
  test(
    `API: exact requirements for ${spec.categoryId}`,
    () => {
      const result = requirements(makeRequest(spec));

      assert.deepEqual(
        Object.keys(result).sort(),
        ["category", "documentRequirements", "service"]
      );

      assert.deepEqual(
        Object.keys(result.service).sort(),
        serviceFields
      );

      assert.deepEqual(
        Object.keys(result.category).sort(),
        categoryFields
      );

      assert.deepEqual(
        result.documentRequirements.map(
          document => document.documentTypeId
        ),
        spec.documents
      );

      for (const document of result.documentRequirements) {
        assert.deepEqual(
          Object.keys(document).sort(),
          documentFields
        );

        const expectedLevel =
          spec.mandatory.includes(document.documentTypeId) ?
            "mandatory" :
            spec.conditional.includes(document.documentTypeId) ?
              "conditional" : "optional";

        assert.equal(
          document.requirementLevel,
          expectedLevel
        );

        assert.deepEqual(
          [...document.allowedMimeTypes].sort(),
          ["image/jpeg", "image/png"]
        );

        assert.equal(
          document.maxSizeBytes,
          5 * 1024 * 1024
        );

        assert.equal(
          document.requiresSharpSanitization,
          true
        );

        assert.equal(document.maxDocumentAgeDays, null);
        assert.equal(document.issuingAuthority, null);
      }

      const catalog = categories({
        serviceId: spec.serviceId
      });

      assert.deepEqual(result.service, catalog.service);

      assert.deepEqual(
        result.category,
        catalog.categories.find(
          category => category.categoryId === spec.categoryId
        )
      );
    }
  );

  test(
    `API: exact evaluation for ${spec.categoryId}`,
    () => {
      for (const declared of [
        [],
        spec.mandatory,
        spec.documents
      ]) {
        const missing = spec.mandatory.filter(
          document => !declared.includes(document)
        );

        const complete = missing.length === 0;

        assert.deepEqual(
          evaluate(evaluationRequest(spec, declared)),
          {
            ok: true,
            serviceId: spec.serviceId,
            categoryId: spec.categoryId,
            configurationVersion: "prototype-v1",
            verificationStatus: "unverified_prototype",
            status: complete ? "needs_review" : "incomplete",
            declaredPresentDocumentTypeIds: declared,
            mandatoryDocumentsDeclaredPresent: complete,
            missingMandatoryDocumentTypeIds: missing,
            unresolvedConditionalDocumentTypeIds:
              spec.conditional,
            manualVerificationRequired: true
          }
        );
      }
    }
  );
}

// Three error translation contracts.

test("API: category discovery error mapping", () => {
  expectError(
    categories,
    {serviceId: "unknown_service"},
    "not-found",
    "Service not found."
  );

  expectError(
    categories,
    {serviceId: transport},
    "failed-precondition",
    "Service is currently unavailable."
  );
});

test("API: document requirements error mapping", () => {
  expectError(
    requirements,
    {...passportRequest, serviceId: "unknown_service"},
    "not-found",
    "Service not found."
  );

  expectError(
    requirements,
    {...passportRequest, serviceId: transport},
    "failed-precondition",
    "Service is currently unavailable."
  );

  for (const categoryId of [
    "unknown_category",
    "certified_birth_certificate_copy"
  ]) {
    expectError(
      requirements,
      {...passportRequest, categoryId},
      "not-found",
      "Service category not found."
    );
  }
});

test("API: evaluation error mapping", () => {
  const input = evaluationRequest(specifications[0]);

  expectError(
    evaluate,
    {...input, serviceId: "unknown_service"},
    "not-found",
    "Service not found."
  );

  expectError(
    evaluate,
    {...input, serviceId: transport},
    "failed-precondition",
    "Service is currently unavailable."
  );

  expectError(
    evaluate,
    {...input, categoryId: "unknown_category"},
    "not-found",
    "Service category not found."
  );

  expectError(
    evaluate,
    evaluationRequest(
      specifications[0],
      ["unknown_document"]
    ),
    "invalid-argument",
    "Unknown document type for the selected category."
  );
});

test("API: all response snapshots are deeply immutable", () => {
  verifyFrozen(list({}));

  for (const spec of specifications) {
    const catalog = categories({
      serviceId: spec.serviceId
    });

    const result = requirements(makeRequest(spec));

    const evaluation = evaluate(
      evaluationRequest(spec, spec.documents)
    );

    verifyFrozen(catalog);
    verifyFrozen(result);
    verifyFrozen(evaluation);

    const stored = registry.getCategory(
      spec.serviceId,
      spec.categoryId
    );

    assert.notEqual(
      result.documentRequirements,
      stored.documentRequirements
    );

    for (let index = 0;
      index < result.documentRequirements.length;
      index++) {
      const document = result.documentRequirements[index];

      assert.deepEqual(
        document,
        stored.documentRequirements[index]
      );

      assert.notEqual(
        document,
        stored.documentRequirements[index]
      );

      assert.notEqual(
        document.allowedMimeTypes,
        stored.documentRequirements[index].allowedMimeTypes
      );
    }

    assert.throws(() => {
      evaluation.status = "approved";
    }, TypeError);

    assert.throws(() => {
      result.documentRequirements.push({});
    }, TypeError);
  }
});

test("API: deterministic responses preserve registry state", () => {
  const original = structuredClone(registry.listServices());

  const expectedCatalog = list({});

  for (const spec of specifications) {
    const input = makeRequest(spec);
    const expectedRequirements = requirements(input);

    const evaluationInput = evaluationRequest(
      spec,
      spec.documents
    );

    const expectedEvaluation = evaluate(evaluationInput);

    for (let iteration = 0; iteration < 50; iteration++) {
      assert.deepEqual(list({}), expectedCatalog);

      assert.deepEqual(
        requirements(input),
        expectedRequirements
      );

      assert.deepEqual(
        evaluate(evaluationInput),
        expectedEvaluation
      );
    }
  }

  assert.deepEqual(registry.listServices(), original);
});
