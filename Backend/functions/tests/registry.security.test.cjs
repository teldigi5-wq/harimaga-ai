"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");

process.env.FUNCTIONS_EMULATOR = "true";
process.env.GCLOUD_PROJECT = "demo-harimaga-ai";
process.env.GOOGLE_CLOUD_PROJECT = "demo-harimaga-ai";

process.env.FIREBASE_CONFIG = JSON.stringify({
  projectId: "demo-harimaga-ai"
});

process.env.FIREBASE_AUTH_EMULATOR_HOST =
  "127.0.0.1:9099";

process.env.FIRESTORE_EMULATOR_HOST =
  "127.0.0.1:8080";

const {
  HttpsError
} = require("firebase-functions/v2/https");

const {
  parseListServicesRequest,
  parseGetServiceCategoriesRequest,
  parseGetServiceRequirementsRequest,
  parseEvaluateServiceRequirementsRequest
} = require("../lib/registry/registryApiValidation");

const {
  createServiceRegistry
} = require("../lib/registry/serviceRegistry");

const {
  configuredServiceRegistry: registry
} = require("../lib/registry/configuredRegistry");

const passport = "passport_service";

const categoryRequest = {
  serviceId: passport
};

const requirementsRequest = {
  serviceId: passport,
  categoryId: "new_passport"
};

const evaluationRequest = {
  ...requirementsRequest,
  declaredPresentDocumentTypeIds: [
    "national_identity_card",
    "birth_certificate"
  ]
};

const endpoints = [
  {
    name: "listServices",
    parser: parseListServicesRequest,
    data: {}
  },
  {
    name: "getServiceCategories",
    parser: parseGetServiceCategoriesRequest,
    data: categoryRequest
  },
  {
    name: "getServiceRequirements",
    parser: parseGetServiceRequirementsRequest,
    data: requirementsRequest
  },
  {
    name: "evaluateServiceRequirements",
    parser: parseEvaluateServiceRequirementsRequest,
    data: evaluationRequest
  }
];

const poisonProxy = (target, counter) => {
  const trap = () => {
    counter.calls++;

    throw new Error("Unexpected proxy trap execution");
  };

  return new Proxy(target, {
    get: trap,
    getPrototypeOf: trap,
    ownKeys: trap,
    getOwnPropertyDescriptor: trap,
    has: trap
  });
};

// Eight adversarial request-object tests.

for (const endpoint of endpoints) {
  test(
    `Security: ${endpoint.name} rejects hostile objects`,
    () => {
      let getterCalls = 0;

      const accessor = structuredClone(endpoint.data);

      const field = Object.keys(accessor)[0] || "role";

      Object.defineProperty(accessor, field, {
        enumerable: true,
        configurable: true,
        get() {
          getterCalls++;

          throw new Error("Unexpected getter execution");
        }
      });

      assert.equal(
        endpoint.parser(accessor),
        undefined
      );

      assert.equal(getterCalls, 0);

      const hidden = structuredClone(endpoint.data);

      Object.defineProperty(hidden, "role", {
        value: "admin",
        enumerable: false
      });

      const symbol = structuredClone(endpoint.data);

      symbol[Symbol("role")] = "admin";

      const inherited = Object.assign(
        Object.create({role: "admin"}),
        structuredClone(endpoint.data)
      );

      const injected = structuredClone(endpoint.data);

      Object.defineProperty(injected, "__proto__", {
        value: {role: "admin"},
        enumerable: true,
        configurable: true
      });

      for (const invalid of [
        hidden,
        symbol,
        inherited,
        injected
      ]) {
        assert.equal(
          endpoint.parser(invalid),
          undefined
        );
      }

      assert.equal(
        Object.prototype.role,
        undefined
      );
    }
  );

  test(
    `Security: ${endpoint.name} rejects proxies without traps`,
    () => {
      const counter = {calls: 0};

      const proxy = poisonProxy(
        structuredClone(endpoint.data),
        counter
      );

      assert.equal(
        endpoint.parser(proxy),
        undefined
      );

      assert.equal(counter.calls, 0);

      const revoked = Proxy.revocable(
        structuredClone(endpoint.data),
        {}
      );

      revoked.revoke();

      assert.equal(
        endpoint.parser(revoked.proxy),
        undefined
      );
    }
  );
}

// Three adversarial document-array tests.

test("Security: malformed document arrays rejected", () => {
  const sparse = [
    "national_identity_card",
    "birth_certificate"
  ];

  delete sparse[0];

  const extraProperty = [
    "national_identity_card"
  ];

  extraProperty.role = "admin";

  const hiddenProperty = [
    "national_identity_card"
  ];

  Object.defineProperty(hiddenProperty, "extra", {
    value: true,
    enumerable: false
  });

  const symbolProperty = [
    "national_identity_card"
  ];

  symbolProperty[Symbol("extra")] = true;

  const customPrototype = [
    "national_identity_card"
  ];

  Object.setPrototypeOf(
    customPrototype,
    Object.create(Array.prototype)
  );

  for (const documents of [
    sparse,
    extraProperty,
    hiddenProperty,
    symbolProperty,
    customPrototype,
    [["national_identity_card"]],
    [null],
    [123]
  ]) {
    assert.equal(
      parseEvaluateServiceRequirementsRequest({
        ...requirementsRequest,
        declaredPresentDocumentTypeIds: documents
      }),
      undefined
    );
  }
});

test("Security: document array getter never executes", () => {
  const documents = ["national_identity_card"];

  let calls = 0;

  Object.defineProperty(documents, "0", {
    enumerable: true,
    configurable: true,
    get() {
      calls++;

      throw new Error("Unexpected array getter");
    }
  });

  assert.equal(
    parseEvaluateServiceRequirementsRequest({
      ...requirementsRequest,
      declaredPresentDocumentTypeIds: documents
    }),
    undefined
  );

  assert.equal(calls, 0);
});

test("Security: nested document array proxies rejected", () => {
  const counter = {calls: 0};

  const proxy = poisonProxy(
    ["national_identity_card"],
    counter
  );

  const revoked = Proxy.revocable([], {});

  revoked.revoke();

  for (const documents of [
    proxy,
    revoked.proxy
  ]) {
    assert.equal(
      parseEvaluateServiceRequirementsRequest({
        ...requirementsRequest,
        declaredPresentDocumentTypeIds: documents
      }),
      undefined
    );
  }

  assert.equal(counter.calls, 0);
});

// Three registry construction hardening tests.

test("Security: nested registry accessor never executes", () => {
  const definitions = structuredClone(
    registry.listServices()
  );

  let calls = 0;

  Object.defineProperty(definitions[0].title, "en", {
    enumerable: true,
    configurable: true,
    get() {
      calls++;

      throw new Error("Unexpected registry getter");
    }
  });

  assert.throws(() => {
    createServiceRegistry(definitions);
  });

  assert.equal(calls, 0);
});

test("Security: registry root proxy rejected without traps", () => {
  const counter = {calls: 0};

  const definitions = poisonProxy(
    structuredClone(registry.listServices()),
    counter
  );

  assert.throws(() => {
    createServiceRegistry(definitions);
  });

  assert.equal(
    counter.calls,
    0,
    "Registry must reject a proxy before reflection"
  );
});

test("Security: nested registry proxy rejected without traps", () => {
  const counter = {calls: 0};

  const definitions = structuredClone(
    registry.listServices()
  );

  definitions[0].title = poisonProxy(
    definitions[0].title,
    counter
  );

  assert.throws(() => {
    createServiceRegistry(definitions);
  });

  assert.equal(
    counter.calls,
    0,
    "Nested proxies must be rejected before reflection"
  );
});

// Isolated callable handler dependency substitution.
// No Firebase Authentication or Firestore requests.

const identityModule = require(
  "../lib/security/identityVerification"
);

const authorizationModule = require(
  "../lib/security/authorizationRepository"
);

const {
  resolveAuthorizationGrant
} = require("../lib/security/authorizationGuards");

const trace = [];

identityModule.verifyCurrentIdentity = async (
  uid,
  authorizationHeader
) => {
  trace.push("identity");

  assert.equal(
    authorizationHeader,
    "Bearer synthetic-test-token"
  );

  if (uid === "synthetic-revoked") {
    throw new HttpsError(
      "unauthenticated",
      "Please sign in again."
    );
  }

  const role =
    uid === "synthetic-officer" ? "officer" :
    uid === "synthetic-inactive" ? "officer" :
    uid === "synthetic-admin" ? "admin" :
    "citizen";

  return {
    uid,
    claimedRole: role,
    claimedVersion: role === "citizen" ?
      undefined : 1
  };
};

authorizationModule.readAuthorizationGrant = async (
  uid,
  claimedRole,
  claimedVersion
) => {
  trace.push("authorization");

  if (claimedRole === "citizen") {
    return resolveAuthorizationGrant(
      claimedRole,
      claimedVersion,
      null
    );
  }

  return resolveAuthorizationGrant(
    claimedRole,
    claimedVersion,
    {
      role: claimedRole,
      active: uid !== "synthetic-inactive",
      departmentId: claimedRole === "officer" ?
        "department_immigration_emigration" :
        null,
      authorizationVersion: 1
    }
  );
};

const backend = require("../lib/index");

const makeRequest = (uid, data) => ({
  auth: uid === null ?
    undefined :
    {
      uid,
      token: {}
    },
  data,
  rawRequest: {
    headers: uid === null ?
      {} :
      {
        authorization: "Bearer synthetic-test-token"
      }
  }
});

const invoke = async (name, uid, data) => {
  trace.length = 0;

  return backend[name].run(
    makeRequest(uid, structuredClone(data))
  );
};

const expectDenied = async (
  name,
  uid,
  data,
  code,
  expectedTrace,
  requireUnread = false
) => {
  trace.length = 0;

  const request = makeRequest(uid, data);

  let reads = 0;

  if (requireUnread) {
    Object.defineProperty(request, "data", {
      enumerable: true,
      configurable: true,
      get() {
        reads++;

        throw new Error(
          "Payload accessed before authorization"
        );
      }
    });
  }

  await assert.rejects(
    async () => backend[name].run(request),
    {code}
  );

  assert.deepEqual(trace, expectedTrace);

  if (requireUnread) {
    assert.equal(reads, 0);
  }
};

// Twenty callable security boundary tests.

for (const endpoint of endpoints) {
  const {name, data} = endpoint;

  test(`Callable: ${name} denies anonymous requests`, async () => {
    await expectDenied(
      name,
      null,
      data,
      "unauthenticated",
      [],
      true
    );
  });

  test(`Callable: ${name} enforces local environment`, async () => {
    const invalidEnvironment = [
      ["FUNCTIONS_EMULATOR", "false"],
      ["GCLOUD_PROJECT", "invalid-test-project"],
      ["FIREBASE_AUTH_EMULATOR_HOST", "invalid-host"],
      ["FIRESTORE_EMULATOR_HOST", "invalid-host"]
    ];

    for (const [key, value] of invalidEnvironment) {
      const previous = process.env[key];

      process.env[key] = value;

      try {
        await expectDenied(
          name,
          "synthetic-citizen",
          data,
          "failed-precondition",
          [],
          true
        );
      } finally {
        if (previous === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = previous;
        }
      }
    }
  });

  test(`Callable: ${name} propagates revocation`, async () => {
    await expectDenied(
      name,
      "synthetic-revoked",
      data,
      "unauthenticated",
      ["identity"],
      true
    );
  });

  test(`Callable: ${name} denies inactive staff`, async () => {
    await expectDenied(
      name,
      "synthetic-inactive",
      data,
      "permission-denied",
      ["identity", "authorization"],
      true
    );
  });

  test(`Callable: ${name} rejects role injection`, async () => {
    await expectDenied(
      name,
      "synthetic-citizen",
      {
        ...data,
        role: "admin"
      },
      "invalid-argument",
      ["identity", "authorization"]
    );
  });
}

// Nine authorized discovery tests.

for (const endpoint of endpoints.slice(0, 3)) {
  for (const role of ["citizen", "officer", "admin"]) {
    test(
      `Callable: ${endpoint.name} permits active ${role}`,
      async () => {
        const result = await invoke(
          endpoint.name,
          "synthetic-" + role,
          endpoint.data
        );

        assert.deepEqual(
          trace,
          ["identity", "authorization"]
        );

        if (endpoint.name === "listServices") {
          assert.equal(result.services.length, 3);
        }

        if (endpoint.name === "getServiceCategories") {
          assert.equal(result.categories.length, 2);

          assert.equal(
            result.service.serviceId,
            passport
          );
        }

        if (endpoint.name === "getServiceRequirements") {
          assert.equal(
            result.documentRequirements.length,
            3
          );

          assert.equal(
            result.category.categoryId,
            "new_passport"
          );
        }
      }
    );
  }
}

// Three citizen-only evaluation tests.

const evaluationName = "evaluateServiceRequirements";

test("Callable: authorized citizen can evaluate", async () => {
  const result = await invoke(
    evaluationName,
    "synthetic-citizen",
    evaluationRequest
  );

  assert.deepEqual(
    trace,
    ["identity", "authorization"]
  );

  assert.equal(result.status, "needs_review");

  assert.equal(
    result.manualVerificationRequired,
    true
  );

  assert.equal(
    result.verificationStatus,
    "unverified_prototype"
  );
});

for (const role of ["officer", "admin"]) {
  test(
    `Callable: ${role} denied citizen-only evaluation`,
    async () => {
      await expectDenied(
        evaluationName,
        "synthetic-" + role,
        evaluationRequest,
        "permission-denied",
        ["identity", "authorization"],
        true
      );
    }
  );
}

// One authorization precedence test.

test("Callable: role denial precedes payload validation", async () => {
  for (const role of ["officer", "admin"]) {
    await expectDenied(
      evaluationName,
      "synthetic-" + role,
      {
        role: "citizen",
        status: "approved"
      },
      "permission-denied",
      ["identity", "authorization"]
    );
  }
});


test("Security: registry nested array proxies rejected", () => {
  const {isServiceDefinition} = require(
    "../lib/registry/registryValidation"
  );

  const mutations = [
    (service, counter) => {
      service.categories = poisonProxy(
        service.categories,
        counter
      );
    },
    (service, counter) => {
      const category = service.categories[0];

      category.documentRequirements = poisonProxy(
        category.documentRequirements,
        counter
      );
    },
    (service, counter) => {
      const document =
        service.categories[0].documentRequirements[0];

      document.allowedMimeTypes = poisonProxy(
        document.allowedMimeTypes,
        counter
      );
    },
    (service, counter) => {
      service.statutorySources = poisonProxy(
        service.statutorySources,
        counter
      );
    },
    (service, counter) => {
      const category = service.categories[0];

      category.crossValidationRules = poisonProxy(
        category.crossValidationRules,
        counter
      );
    }
  ];

  for (const mutate of mutations) {
    const definitions = structuredClone(
      registry.listServices()
    );

    const service = definitions.find(
      item => item.serviceId === passport
    );

    const counter = {calls: 0};

    mutate(service, counter);

    assert.equal(
      isServiceDefinition(service),
      false
    );

    assert.throws(() => {
      createServiceRegistry(definitions);
    });

    assert.equal(counter.calls, 0);
  }
});

test("Security: revoked registry proxies rejected", () => {
  const {isServiceDefinition} = require(
    "../lib/registry/registryValidation"
  );

  const root = Proxy.revocable(
    structuredClone(registry.listServices()),
    {}
  );

  root.revoke();

  assert.throws(() => {
    createServiceRegistry(root.proxy);
  }, {
    message: "Invalid service registry configuration."
  });

  for (const field of ["title", "categories"]) {
    const definitions = structuredClone(
      registry.listServices()
    );

    const service = definitions.find(
      item => item.serviceId === passport
    );

    const revoked = Proxy.revocable(
      service[field],
      {}
    );

    revoked.revoke();

    service[field] = revoked.proxy;

    assert.equal(
      isServiceDefinition(service),
      false
    );

    assert.throws(() => {
      createServiceRegistry(definitions);
    }, {
      message: "Invalid service registry configuration."
    });
  }
});
