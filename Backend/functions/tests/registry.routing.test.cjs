"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  resolveDepartmentRoute,
} = require("../lib/registry/departmentRouter");

const {
  evaluateRequirements,
} = require("../lib/registry/requirementsEngine");

const {
  configuredServiceRegistry: registry,
} = require("../lib/registry/configuredRegistry");

const {
  resolveAuthorizationGrant,
  requireOfficerDepartment,
} = require("../lib/security/authorizationGuards");

const {
  requireAssignedOfficer,
} = require("../lib/security/resourceAuthorization");

const passport = "passport_service";
const birth = "birth_certificate_service";
const transport = "vehicle_licence_service";

const immigration =
  "department_immigration_emigration";

const registrar =
  "department_registrar_general";

const motorTraffic =
  "department_motor_traffic";

const departments = [
  immigration,
  registrar,
  motorTraffic
];

const specifications = [
  {
    serviceId: passport,
    categoryId: "new_passport",
    departmentId: immigration,
    internalServiceCode: "INTERNAL-PP-01"
  },
  {
    serviceId: passport,
    categoryId: "passport_renewal",
    departmentId: immigration,
    internalServiceCode: "INTERNAL-PP-01"
  },
  {
    serviceId: birth,
    categoryId: "certified_birth_certificate_copy",
    departmentId: registrar,
    internalServiceCode: "INTERNAL-BC-01"
  },
  {
    serviceId: birth,
    categoryId: "historical_birth_record_search",
    departmentId: registrar,
    internalServiceCode: "INTERNAL-BC-01"
  }
];

const makeRequest = (spec = specifications[0]) => ({
  serviceId: spec.serviceId,
  categoryId: spec.categoryId
});

const officerGrant = departmentId =>
  resolveAuthorizationGrant(
    "officer",
    1,
    {
      role: "officer",
      active: true,
      departmentId,
      authorizationVersion: 1
    }
  );

const expectFailure = (input, errorCode) => {
  const result = resolveDepartmentRoute(input);

  assert.deepEqual(result, {
    ok: false,
    errorCode
  });

  assert.equal(Object.isFrozen(result), true);
};

// Four independent routing contract tests.

for (const spec of specifications) {
  test(`Routing: exact route for ${spec.categoryId}`, () => {
    const result = resolveDepartmentRoute(
      makeRequest(spec)
    );

    assert.deepEqual(result, {
      ok: true,
      serviceId: spec.serviceId,
      categoryId: spec.categoryId,
      departmentId: spec.departmentId,
      internalServiceCode: spec.internalServiceCode,
      configurationVersion: "prototype-v1",
      verificationStatus: "unverified_prototype"
    });

    assert.equal(Object.isFrozen(result), true);
  });
}

// Twelve officer department authorization tests.

for (const spec of specifications) {
  for (const departmentId of departments) {
    const allowed = departmentId === spec.departmentId;

    test(
      `Routing RBAC: ${spec.categoryId} | ` +
      `${departmentId} | ${allowed ? "allow" : "deny"}`,
      () => {
        const route = resolveDepartmentRoute(
          makeRequest(spec)
        );

        assert.equal(route.ok, true);

        const grant = officerGrant(departmentId);

        if (allowed) {
          assert.doesNotThrow(() => {
            requireOfficerDepartment(
              grant,
              route.departmentId
            );
          });
        } else {
          assert.throws(() => {
            requireOfficerDepartment(
              grant,
              route.departmentId
            );
          }, {
            code: "permission-denied"
          });
        }
      }
    );
  }
}

test("Routing: unknown services and categories rejected", () => {
  expectFailure({
    ...makeRequest(),
    serviceId: "unknown_service"
  }, "UNKNOWN_SERVICE");

  expectFailure({
    ...makeRequest(),
    serviceId: "constructor"
  }, "UNKNOWN_SERVICE");

  expectFailure({
    ...makeRequest(),
    categoryId: "unknown_category"
  }, "UNKNOWN_CATEGORY");
});

test("Routing: cross-service category manipulation denied", () => {
  for (const spec of specifications) {
    const otherService = spec.serviceId === passport ?
      birth : passport;

    expectFailure({
      ...makeRequest(spec),
      serviceId: otherService
    }, "UNKNOWN_CATEGORY");
  }
});

test("Routing: pending transport cannot be routed", () => {
  for (const spec of specifications) {
    expectFailure({
      serviceId: transport,
      categoryId: spec.categoryId
    }, "SERVICE_UNAVAILABLE");
  }

  expectFailure({
    serviceId: transport,
    categoryId: "unknown_category"
  }, "SERVICE_UNAVAILABLE");
});

test("Routing: malformed and manipulated inputs rejected", () => {
  const invalid = [
    null,
    undefined,
    {},
    [],
    "",
    123,
    true,
    {
      serviceId: passport
    },
    {
      ...makeRequest(),
      departmentId: motorTraffic
    },
    {
      ...makeRequest(),
      internalServiceCode: "INTERNAL-VL-01"
    },
    {
      ...makeRequest(),
      role: "admin"
    },
    {
      ...makeRequest(),
      assignedOfficerUid: "synthetic-officer"
    },
    {
      ...makeRequest(),
      status: "approved"
    },
    {
      ...makeRequest(),
      verificationStatus: "verified_statutory"
    },
    {
      ...makeRequest(),
      serviceId: "PASSPORT_SERVICE"
    },
    {
      ...makeRequest(),
      categoryId: "new_passport\n"
    },
    {
      ...makeRequest(),
      categoryId: "a".repeat(65)
    }
  ];

  for (const input of invalid) {
    expectFailure(input, "INVALID_REQUEST");
  }
});

test("Routing: deterministic error precedence", () => {
  expectFailure({
    serviceId: "unknown_service",
    categoryId: "unknown_category",
    role: "admin"
  }, "INVALID_REQUEST");

  expectFailure({
    serviceId: "unknown_service",
    categoryId: "unknown_category"
  }, "UNKNOWN_SERVICE");

  expectFailure({
    serviceId: transport,
    categoryId: "unknown_category"
  }, "SERVICE_UNAVAILABLE");
});

test("Routing: immutable result and isolated caller input", () => {
  const input = makeRequest();

  const original = structuredClone(input);

  const result = resolveDepartmentRoute(input);

  const snapshot = structuredClone(result);

  assert.deepEqual(input, original);

  assert.equal(Object.isFrozen(input), false);

  input.serviceId = transport;
  input.categoryId = "unknown_category";

  assert.deepEqual(result, snapshot);

  assert.throws(() => {
    result.departmentId = motorTraffic;
  }, TypeError);

  assert.throws(() => {
    result.internalServiceCode = "INTERNAL-VL-01";
  }, TypeError);

  assert.throws(() => {
    result.role = "admin";
  }, TypeError);
});

test("Routing: consistency with requirements evaluation", () => {
  for (const spec of specifications) {
    const route = resolveDepartmentRoute(
      makeRequest(spec)
    );

    const evaluation = evaluateRequirements({
      ...makeRequest(spec),
      declaredPresentDocumentTypeIds: []
    });

    assert.equal(route.ok, true);
    assert.equal(evaluation.ok, true);

    for (const field of [
      "serviceId",
      "categoryId",
      "configurationVersion",
      "verificationStatus"
    ]) {
      assert.equal(
        route[field],
        evaluation[field]
      );
    }

    assert.equal(
      evaluation.manualVerificationRequired,
      true
    );
  }
});

test("Routing: repeated calls preserve registry state", () => {
  const originalRegistry = structuredClone(
    registry.listServices()
  );

  for (const spec of specifications) {
    const input = makeRequest(spec);

    const expected = resolveDepartmentRoute(input);

    for (let iteration = 0; iteration < 100; iteration++) {
      assert.deepEqual(
        resolveDepartmentRoute(input),
        expected
      );

      expectFailure({
        ...input,
        departmentId: motorTraffic
      }, "INVALID_REQUEST");
    }
  }

  assert.deepEqual(
    registry.listServices(),
    originalRegistry
  );
});

test("Routing RBAC: citizen and admin cannot act as officers", () => {
  const citizen = resolveAuthorizationGrant(
    undefined,
    undefined,
    null
  );

  const admin = resolveAuthorizationGrant(
    "admin",
    1,
    {
      role: "admin",
      active: true,
      departmentId: null,
      authorizationVersion: 1
    }
  );

  for (const spec of specifications) {
    const route = resolveDepartmentRoute(
      makeRequest(spec)
    );

    for (const grant of [citizen, admin]) {
      assert.throws(() => {
        requireOfficerDepartment(
          grant,
          route.departmentId
        );
      }, {
        code: "permission-denied"
      });
    }
  }
});

test("Routing RBAC: assigned officer must match department", () => {
  const uid = "synthetic-officer";
  const now = 1700000000000;

  for (const spec of specifications) {
    const route = resolveDepartmentRoute(
      makeRequest(spec)
    );

    const resource = {
      departmentId: route.departmentId,
      assignedOfficerUid: uid,
      reviewLockOwnerUid: uid,
      reviewLockExpiresAtMs: now + 60000
    };

    const matchingGrant = officerGrant(
      route.departmentId
    );

    assert.doesNotThrow(() => {
      requireAssignedOfficer(
        matchingGrant,
        uid,
        resource,
        now
      );
    });

    for (const departmentId of departments) {
      if (departmentId === route.departmentId) {
        continue;
      }

      assert.throws(() => {
        requireAssignedOfficer(
          officerGrant(departmentId),
          uid,
          resource,
          now
        );
      }, {
        code: "permission-denied"
      });
    }
  }
});
