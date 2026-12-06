"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");

const {
  normalizeFullName,
  normalizeDateOfBirth
} = require("../lib/consistency/evidenceNormalization");

const {
  compareDocumentEvidence
} = require("../lib/consistency/documentConsistencyEngine");

const NOW = Date.parse("2026-11-26T08:00:00Z");

const fixture = () => {
  const common = {
    version: 1,
    fullName: "Synthetic Test Person",
    dateOfBirth: "2000-02-29"
  };

  return [
    {
      ...common,
      documentId: randomUUID(),
      documentType: "national_identity_card"
    },
    {
      ...common,
      documentId: randomUUID(),
      documentType: "birth_certificate"
    }
  ];
};

test("name normalization handles case and spacing", () => {
  assert.deepEqual(
    normalizeFullName("  SYNTHETIC   Test Person  "),
    {
      status: "valid",
      value: "synthetic test person"
    }
  );
});

test("name normalization preserves Sinhala and Tamil", () => {
  for (const name of [
    "නිමල් පෙරේරා",
    "அருண் குமார்"
  ]) {
    assert.deepEqual(normalizeFullName(name), {
      status: "valid",
      value: name.normalize("NFC")
    });
  }
});

test("name normalization accepts canonical Unicode equivalence",
  () => {
    assert.deepEqual(
      normalizeFullName("Jos\u00e9"),
      normalizeFullName("Jose\u0301")
    );
  }
);

test("name normalization rejects malformed evidence", () => {
  for (const name of [
    123,
    {},
    "Name123",
    "<script>",
    "Name\u0000",
    "Name\u202e",
    " ".repeat(257),
    "..."
  ]) {
    assert.equal(
      normalizeFullName(name).status,
      "invalid"
    );
  }
});

test("missing names are not treated as matching values", () => {
  for (const name of [null, undefined, "", "   "]) {
    assert.equal(
      normalizeFullName(name).status,
      "missing"
    );
  }

  const [first, second] = fixture();

  first.fullName = null;
  second.fullName = null;

  assert.equal(
    compareDocumentEvidence(first, second, NOW)
      .overallStatus,
    "insufficient_evidence"
  );
});

test("date validation enforces Gregorian calendar rules", () => {
  for (const date of [
    "2000-02-29",
    "2024-02-29",
    "2005-04-22"
  ]) {
    assert.equal(
      normalizeDateOfBirth(date, NOW).status,
      "valid"
    );
  }

  for (const date of [
    "1900-02-29",
    "2001-02-29",
    "2005-02-30",
    "2005-04-31",
    "2005-00-01",
    "2005-13-01",
    "2005-01-00",
    "0000-01-01"
  ]) {
    assert.equal(
      normalizeDateOfBirth(date, NOW).status,
      "invalid"
    );
  }
});

test("ambiguous and future dates are rejected", () => {
  for (const date of [
    "04/05/2000",
    "2000-2-9",
    "2027-01-01",
    "2000-01-01T00:00:00Z",
    20000101,
    {}
  ]) {
    assert.equal(
      normalizeDateOfBirth(date, NOW).status,
      "invalid"
    );
  }
});

test("matching evidence remains subject to human verification",
  () => {
    const [first, second] = fixture();

    second.fullName = "SYNTHETIC TEST PERSON";

    const result =
      compareDocumentEvidence(first, second, NOW);

    assert.equal(result.overallStatus, "match");
    assert.equal(result.manualVerificationRequired, true);
    assert.equal(result.findings.length, 2);

    assert.ok(
      result.findings.every(
        finding => finding.status === "match"
      )
    );
  }
);

test("different valid birth dates produce discrepancy", () => {
  const [first, second] = fixture();

  second.dateOfBirth = "2000-02-28";

  const result =
    compareDocumentEvidence(first, second, NOW);

  assert.equal(result.overallStatus, "discrepancy");

  assert.deepEqual(result.findings[1], {
    field: "dateOfBirth",
    status: "discrepancy",
    reason: "date_values_differ"
  });
});

test("name variants require manual review without guessing", () => {
  const [first, second] = fixture();

  for (const name of [
    "S. T. Person",
    "Person Synthetic Test",
    "Synthetic-Test Person",
    "Different Person"
  ]) {
    second.fullName = name;

    const result =
      compareDocumentEvidence(first, second, NOW);

    assert.equal(result.overallStatus, "manual_review");
    assert.equal(result.manualVerificationRequired, true);
  }
});

test("invalid evidence cannot generate a match", () => {
  const [first, second] = fixture();

  first.dateOfBirth = "2000-02-30";
  second.dateOfBirth = "2000-02-30";

  assert.equal(
    compareDocumentEvidence(first, second, NOW)
      .overallStatus,
    "invalid_evidence"
  );
});

test("same document and same document type are rejected", () => {
  const [first, second] = fixture();

  assert.throws(
    () => compareDocumentEvidence(
      first,
      {...second, documentId: first.documentId},
      NOW
    ),
    {code: "invalid-argument"}
  );

  assert.throws(
    () => compareDocumentEvidence(
      first,
      {...second, documentType: first.documentType},
      NOW
    ),
    {code: "invalid-argument"}
  );
});

test("strict evidence validation rejects injected fields and accessors",
  () => {
    const [first, second] = fixture();

    let accessed = false;

    const accessor = {...first};

    Object.defineProperty(accessor, "fullName", {
      enumerable: true,
      get() {
        accessed = true;
        return first.fullName;
      }
    });

    for (const invalid of [
      {...first, approved: true},
      {...first, version: 0},
      {...first, documentId: "../invalid"},
      new Proxy(first, {}),
      accessor,
      null,
      []
    ]) {
      assert.throws(
        () => compareDocumentEvidence(
          invalid,
          second,
          NOW
        ),
        {code: "invalid-argument"}
      );
    }

    assert.equal(accessed, false);
  }
);

test("results are immutable deterministic and omit raw evidence",
  () => {
    const [first, second] = fixture();

    const result =
      compareDocumentEvidence(first, second, NOW);

    assert.deepEqual(
      result,
      compareDocumentEvidence(second, first, NOW)
    );

    assert.ok(Object.isFrozen(result));
    assert.ok(Object.isFrozen(result.documents));
    assert.ok(Object.isFrozen(result.documents[0]));
    assert.ok(Object.isFrozen(result.findings));
    assert.ok(Object.isFrozen(result.findings[0]));

    const serialized = JSON.stringify(result);

    assert.equal(
      serialized.includes(first.fullName),
      false
    );

    assert.equal(
      serialized.includes(first.dateOfBirth),
      false
    );

    assert.equal("approved" in result, false);
    assert.equal("eligible" in result, false);
  }
);
