"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  createServiceRegistry,
} = require("../lib/registry/serviceRegistry");

const {
  configuredServiceRegistry,
} = require("../lib/registry/configuredRegistry");

const passport = "passport_service";
const birth = "birth_certificate_service";
const transport = "vehicle_licence_service";

const fixture = () => structuredClone(
  configuredServiceRegistry.listServices()
);

const verifyFrozen = (value) => {
  if (value === null || typeof value !== "object") {
    return;
  }

  assert.equal(Object.isFrozen(value), true);

  for (const child of Object.values(value)) {
    verifyFrozen(child);
  }
};

test("Registry: exactly three configured services", () => {
  const registry = createServiceRegistry(fixture());

  assert.equal(registry.listServices().length, 3);

  assert.deepEqual(
    registry.listServices()
      .map(service => service.serviceId)
      .sort(),
    [passport, birth, transport].sort()
  );
});

test("Registry: valid definitions preserve configuration", () => {
  const input = fixture();
  const registry = createServiceRegistry(input);

  assert.deepEqual(registry.listServices(), input);
});

test("Registry: exact service lookup", () => {
  const registry = createServiceRegistry(fixture());

  for (const service of registry.listServices()) {
    assert.equal(
      registry.getService(service.serviceId),
      service
    );
  }
});

test("Registry: unknown and malformed service lookups", () => {
  const registry = createServiceRegistry(fixture());

  for (const input of [
    undefined,
    null,
    "",
    123,
    {},
    [],
    "constructor",
    "__proto__",
    "unknown_service",
    "PASSPORT_SERVICE",
    " passport_service",
    "passport_service\n",
  ]) {
    assert.equal(
      registry.getService(input),
      undefined
    );
  }
});

test("Registry: exact category membership", () => {
  const registry = createServiceRegistry(fixture());

  for (const service of registry.listServices()) {
    if (service.availability !== "prototype_available") {
      continue;
    }

    for (const category of service.categories) {
      assert.equal(
        registry.getCategory(
          service.serviceId,
          category.categoryId
        ),
        category
      );

      const otherService = service.serviceId === passport ?
        birth : passport;

      assert.equal(
        registry.getCategory(
          otherService,
          category.categoryId
        ),
        undefined
      );
    }
  }

  assert.equal(
    registry.getCategory(passport, "unknown_category"),
    undefined
  );

  assert.equal(
    registry.getCategory("unknown_service", "new_passport"),
    undefined
  );
});

test("Registry: pending service has no accessible categories", () => {
  const registry = createServiceRegistry(fixture());

  const service = registry.getService(transport);

  assert.equal(
    service.availability,
    "pending_scope_confirmation"
  );

  assert.deepEqual(service.categories, []);

  for (const categoryId of [
    "new_passport",
    "passport_renewal",
    "certified_birth_certificate_copy",
    "historical_birth_record_search",
    "unknown_category",
  ]) {
    assert.equal(
      registry.getCategory(transport, categoryId),
      undefined
    );
  }
});

test("Registry: malformed definition collections rejected", () => {
  const input = fixture();

  for (const invalid of [
    undefined,
    null,
    {},
    "",
    123,
    [],
    input.slice(0, 1),
    input.slice(0, 2),
    [...input, input[0]],
  ]) {
    assert.throws(() => {
      createServiceRegistry(invalid);
    });
  }
});

test("Registry: duplicate service identifiers rejected", () => {
  const input = fixture();

  input[1] = structuredClone(input[0]);

  assert.throws(() => {
    createServiceRegistry(input);
  });
});

test("Registry: mismatched service identity rejected", () => {
  const invalidDepartment = fixture();

  invalidDepartment.find(
    service => service.serviceId === passport
  ).departmentId = "department_registrar_general";

  assert.throws(() => {
    createServiceRegistry(invalidDepartment);
  });

  const invalidCode = fixture();

  invalidCode.find(
    service => service.serviceId === passport
  ).internalServiceCode = "INTERNAL-BC-01";

  assert.throws(() => {
    createServiceRegistry(invalidCode);
  });
});

test("Registry: malformed array structures rejected", () => {
  const sparse = fixture();

  delete sparse[1];

  assert.throws(() => {
    createServiceRegistry(sparse);
  });

  const additionalProperty = fixture();

  additionalProperty.role = "admin";

  assert.throws(() => {
    createServiceRegistry(additionalProperty);
  });

  const customPrototype = fixture();

  Object.setPrototypeOf(
    customPrototype,
    Object.create(Array.prototype)
  );

  assert.throws(() => {
    createServiceRegistry(customPrototype);
  });
});

test("Registry: array accessor rejected without execution", () => {
  const input = fixture();

  let invoked = false;

  Object.defineProperty(input, "0", {
    enumerable: true,
    configurable: true,
    get() {
      invoked = true;

      throw new Error("Unexpected accessor execution");
    },
  });

  assert.throws(() => {
    createServiceRegistry(input);
  });

  assert.equal(invoked, false);
});

test("Registry: service accessor rejected without execution", () => {
  const input = fixture();

  let invoked = false;

  Object.defineProperty(input[0], "title", {
    enumerable: true,
    configurable: true,
    get() {
      invoked = true;

      throw new Error("Unexpected accessor execution");
    },
  });

  assert.throws(() => {
    createServiceRegistry(input);
  });

  assert.equal(invoked, false);
});

test("Registry: complete snapshot is deeply immutable", () => {
  const registry = createServiceRegistry(fixture());

  verifyFrozen(registry);

  verifyFrozen(registry.listServices());

  const service = registry.getService(passport);

  assert.throws(() => {
    service.title.en = "Manipulated title";
  }, TypeError);

  assert.throws(() => {
    service.categories.push({});
  }, TypeError);

  assert.throws(() => {
    service.categories[0].documentRequirements[0]
      .allowedMimeTypes.push("application/pdf");
  }, TypeError);

  assert.throws(() => {
    registry.listServices().push({});
  }, TypeError);
});

test("Registry: caller-owned definitions remain isolated", () => {
  const input = fixture();

  const original = structuredClone(input);

  const registry = createServiceRegistry(input);

  assert.deepEqual(input, original);

  assert.equal(Object.isFrozen(input), false);

  assert.notEqual(registry.listServices(), input);

  const inputPassport = input.find(
    service => service.serviceId === passport
  );

  const storedPassport = registry.getService(passport);

  assert.notEqual(storedPassport, inputPassport);

  assert.notEqual(
    storedPassport.title,
    inputPassport.title
  );

  inputPassport.title.en = "Caller modification";

  inputPassport.categories[0]
    .documentRequirements.length = 0;

  input.length = 0;

  assert.deepEqual(
    registry.listServices(),
    original
  );
});
