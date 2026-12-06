"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  isServiceDefinition,
} = require("../lib/registry/registryValidation");

const {
  createServiceRegistry,
} = require("../lib/registry/serviceRegistry");

const {
  configuredServiceRegistry: registry,
} = require("../lib/registry/configuredRegistry");

const passport = "passport_service";
const birth = "birth_certificate_service";
const transport = "vehicle_licence_service";

const fixture = () => structuredClone(
  registry.listServices()
);

const activeServices = () =>
  registry.listServices().filter(
    service => service.availability === "prototype_available"
  );

const verifyText = (text) => {
  assert.deepEqual(
    Object.keys(text).sort(),
    ["en", "si", "ta"]
  );

  for (const language of ["en", "si", "ta"]) {
    assert.equal(typeof text[language], "string");
    assert.ok(text[language].trim().length > 0);
  }
};

const rejectMutation = (serviceId, mutate) => {
  const input = fixture();

  const service = input.find(
    item => item.serviceId === serviceId
  );

  assert.ok(service);

  mutate(service);

  assert.equal(
    isServiceDefinition(service),
    false
  );

  assert.throws(() => {
    createServiceRegistry(input);
  });
};

test("Configuration: exact service identities", () => {
  const expected = {
    [passport]: [
      "INTERNAL-PP-01",
      "department_immigration_emigration"
    ],
    [birth]: [
      "INTERNAL-BC-01",
      "department_registrar_general"
    ],
    [transport]: [
      "INTERNAL-VL-01",
      "department_motor_traffic"
    ]
  };

  for (const service of registry.listServices()) {
    assert.equal(
      isServiceDefinition(service),
      true
    );

    assert.deepEqual(
      [
        service.internalServiceCode,
        service.departmentId
      ],
      expected[service.serviceId]
    );
  }
});

test("Configuration: exact active category inventory", () => {
  assert.deepEqual(
    registry.getService(passport).categories.map(
      category => category.categoryId
    ),
    ["new_passport", "passport_renewal"]
  );

  assert.deepEqual(
    registry.getService(birth).categories.map(
      category => category.categoryId
    ),
    [
      "certified_birth_certificate_copy",
      "historical_birth_record_search"
    ]
  );

  assert.equal(activeServices().length, 2);
});

test("Configuration: passport document classifications", () => {
  for (const category of registry.getService(passport).categories) {
    assert.deepEqual(
      category.documentRequirements.map(document => [
        document.documentTypeId,
        document.requirementLevel
      ]),
      [
        ["national_identity_card", "mandatory"],
        ["birth_certificate", "mandatory"],
        ["studio_photo_acknowledgement", "optional"]
      ]
    );
  }
});

test("Configuration: birth certificate classifications", () => {
  for (const category of registry.getService(birth).categories) {
    assert.deepEqual(
      category.documentRequirements.map(document => [
        document.documentTypeId,
        document.requirementLevel
      ]),
      [
        ["applicant_identity_card", "mandatory"],
        ["hospital_birth_declaration", "conditional"]
      ]
    );
  }
});

test("Configuration: transport remains pending", () => {
  const service = registry.getService(transport);

  assert.equal(
    service.availability,
    "pending_scope_confirmation"
  );

  assert.deepEqual(service.categories, []);

  assert.equal(
    registry.getCategory(transport, "new_passport"),
    undefined
  );
});

test("Configuration: prototype metadata preserved", () => {
  for (const service of registry.listServices()) {
    assert.equal(
      service.configurationVersion,
      "prototype-v1"
    );

    assert.equal(
      service.verificationStatus,
      "unverified_prototype"
    );

    assert.deepEqual(service.statutorySources, []);
  }
});

test("Configuration: complete trilingual metadata", () => {
  for (const service of registry.listServices()) {
    verifyText(service.title);
    verifyText(service.description);
    verifyText(service.disclaimer);

    for (const category of service.categories) {
      verifyText(category.title);
      verifyText(category.description);

      for (const document of category.documentRequirements) {
        verifyText(document.title);
        verifyText(document.description);
      }

      for (const rule of category.crossValidationRules) {
        verifyText(rule.discrepancyMessage);
      }
    }
  }
});

test("Configuration: document security restrictions", () => {
  for (const service of activeServices()) {
    for (const category of service.categories) {
      for (const document of category.documentRequirements) {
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
    }
  }
});

test("Configuration: expected extraction field inventory", () => {
  const expected = {
    national_identity_card: [
      "fullName",
      "syntheticId",
      "dateOfBirth"
    ],
    birth_certificate: [
      "fullName",
      "dateOfBirth",
      "registrationNumber"
    ],
    studio_photo_acknowledgement: [
      "receiptNumber",
      "captureDate"
    ],
    applicant_identity_card: [
      "fullName",
      "syntheticId"
    ],
    hospital_birth_declaration: [
      "childName",
      "dateOfBirth",
      "placeOfBirth"
    ]
  };

  for (const service of activeServices()) {
    for (const category of service.categories) {
      for (const document of category.documentRequirements) {
        assert.deepEqual(
          [...document.expectedFieldsToExtract].sort(),
          [...expected[document.documentTypeId]].sort()
        );
      }
    }
  }
});

test("Configuration: passport cross-validation is advisory", () => {
  const expected = [
    {
      ruleId: "passport_name_consistency",
      sourceDocument: "national_identity_card",
      targetDocument: "birth_certificate",
      sourceField: "fullName",
      targetField: "fullName",
      matchType: "fuzzy_string",
      severity: "advisory",
      missingFieldOutcome: "inconclusive"
    },
    {
      ruleId: "passport_birth_date_consistency",
      sourceDocument: "national_identity_card",
      targetDocument: "birth_certificate",
      sourceField: "dateOfBirth",
      targetField: "dateOfBirth",
      matchType: "normalized_date",
      severity: "advisory",
      missingFieldOutcome: "inconclusive"
    }
  ];

  for (const category of registry.getService(passport).categories) {
    const actual = category.crossValidationRules.map(
      rule => ({
        ruleId: rule.ruleId,
        sourceDocument: rule.sourceDocument,
        targetDocument: rule.targetDocument,
        sourceField: rule.sourceField,
        targetField: rule.targetField,
        matchType: rule.matchType,
        severity: rule.severity,
        missingFieldOutcome: rule.missingFieldOutcome
      })
    );

    assert.deepEqual(actual, expected);
  }
});

test("Configuration: no unsupported birth certificate rules", () => {
  for (const category of registry.getService(birth).categories) {
    assert.deepEqual(
      category.crossValidationRules,
      []
    );
  }
});

test("Configuration: invalid service metadata rejected", () => {
  const mutations = [
    service => {
      service.verificationStatus = "verified_statutory";
    },
    service => {
      service.configurationVersion = "invalid-version";
    },
    service => {
      service.statutorySources = ["unverified-source"];
    },
    service => {
      delete service.title.ta;
    },
    service => {
      service.disclaimer.en = "";
    },
    service => {
      service.role = "admin";
    }
  ];

  for (const mutate of mutations) {
    rejectMutation(passport, mutate);
  }
});

test("Configuration: unsafe document definitions rejected", () => {
  const mutations = [
    document => {
      document.allowedMimeTypes = ["application/pdf"];
    },
    document => {
      document.allowedMimeTypes = ["image/png", "image/png"];
    },
    document => {
      document.maxSizeBytes = 5 * 1024 * 1024 + 1;
    },
    document => {
      document.maxSizeBytes = 0;
    },
    document => {
      document.requiresSharpSanitization = false;
    },
    document => {
      document.maxDocumentAgeDays = 30;
    },
    document => {
      document.issuingAuthority = "unverified-authority";
    },
    document => {
      document.expectedFieldsToExtract = [
        "fullName",
        "fullName"
      ];
    },
    document => {
      document.requirementLevel = "approved";
    }
  ];

  for (const mutate of mutations) {
    rejectMutation(passport, service => {
      mutate(
        service.categories[0].documentRequirements[0]
      );
    });
  }
});

test("Configuration: invalid category definitions rejected", () => {
  const mutations = [
    service => {
      service.categories = [];
    },
    service => {
      service.categories[1].categoryId =
        service.categories[0].categoryId;
    },
    service => {
      service.categories[0].documentRequirements = [];
    },
    service => {
      const documents =
        service.categories[0].documentRequirements;

      documents[1].documentTypeId =
        documents[0].documentTypeId;
    },
    service => {
      for (const document of service.categories[0]
        .documentRequirements) {
        document.requirementLevel = "optional";
      }
    }
  ];

  for (const mutate of mutations) {
    rejectMutation(passport, mutate);
  }
});

test("Configuration: unsafe cross-validation rules rejected", () => {
  const mutations = [
    rule => {
      rule.severity = "blocking";
    },
    rule => {
      rule.sourceDocument = "unknown_document";
    },
    rule => {
      rule.targetField = "unknownField";
    },
    rule => {
      rule.targetDocument = rule.sourceDocument;
    },
    rule => {
      rule.missingFieldOutcome = "approved";
    },
    rule => {
      rule.matchType = "unsupported";
    }
  ];

  for (const mutate of mutations) {
    rejectMutation(passport, service => {
      const rule = service.categories[0]
        .crossValidationRules.find(
          item => item.matchType === "fuzzy_string"
        );

      mutate(rule);
    });
  }
});

test("Configuration: unauthorized transport activation rejected", () => {
  rejectMutation(transport, service => {
    service.availability = "prototype_available";
  });

  rejectMutation(transport, service => {
    service.categories = structuredClone(
      registry.getService(passport).categories
    );
  });

  rejectMutation(transport, service => {
    service.availability = "prototype_available";

    service.categories = structuredClone(
      registry.getService(passport).categories
    );
  });
});
