# HARIMAGA AI - Cross-Document Consistency Verification

## Status

Phase 13 local prototype implementation.

Verification date: 2026-11-26.

Restricted to demo-harimaga-ai and synthetic documents.
Not approved for production or real citizen data.

## Purpose

Compare limited advisory evidence from a national identity
card and birth certificate in the passport service workflow.

Consistency findings do not establish legal authenticity,
identity, statutory eligibility or application approval.

Human verification remains mandatory.

## Architecture

Authenticated citizen request
  -> Strict document reference validation
  -> Current authorization grant verification
  -> Transactional verification quota
  -> Authorized private document retrieval
  -> Binary integrity verification
  -> Restricted extraction adapter
  -> Strict extraction response validation
  -> Deterministic consistency comparison
  -> Authorized document and integrity rechecks
  -> Transactional pair metadata verification
  -> Allowlisted advisory response

## Comparison engine

Supported fields:

- Full name
- Date of birth

Name normalization supports Unicode canonical equivalence,
case normalization and restricted whitespace normalization.

Sinhala, Tamil and English scripts are preserved.

The engine does not guess translations, expand initials
or assume that similar-looking names identify the same person.

Dates must use unambiguous YYYY-MM-DD formatting and
valid Gregorian calendar dates.

Missing or invalid values cannot produce a positive match.

Supported findings:

- match
- discrepancy
- insufficient_evidence
- invalid_evidence
- manual_review

A different valid date of birth produces a discrepancy.

Different normalized names require manual review.

The overall result prioritizes discrepancies, invalid
evidence, manual review and insufficient evidence
before a match.

## Extraction boundary

The existing document classification and readability
provider remains unchanged.

A separate consistency extraction adapter accepts an
injected Gemini transport.

The adapter requests only:

- detectedDocumentType
- isReadable
- fullName
- dateOfBirth

Additional fields and malformed responses are rejected.

Document instructions are treated as untrusted visual data.

The adapter prohibits guessed values, name translation,
identity-number-derived dates and application decisions.

The adapter includes bounded response sizes, bounded
execution time and abort signaling.

These controls do not establish real-world model accuracy.

## Callable API

Function: verifyDocumentConsistency

Region: asia-south1

Role: authenticated citizen

Request:

```json
{
  "firstDocument": {
    "documentId": "<UUID>",
    "version": 1
  },
  "secondDocument": {
    "documentId": "<UUID>",
    "version": 1
  }
}
```

The caller must own both documents.

The documents must be distinct, belong to the same
passport service category and configuration version,
and represent different supported document types.

Only ready, unexpired and integrity-verified document
versions can participate.

The frontend must not supply extracted values, user
identifiers, storage paths, content hashes, approval
flags or other authoritative evidence.

## Response contract

The callable returns:

- consistency
- extraction
- manualVerificationRequired
- provider
- simulated
- disclaimer

The consistency object contains:

- schemaVersion
- documents
- findings
- overallStatus
- manualVerificationRequired

Each finding contains:

- field
- status
- reason

Each extraction entry contains:

- documentId
- version
- status

The consistency.documents array is ordered as NIC
followed by birth certificate.

The extraction array follows the request document order.

Use documentId and version to associate response entries.

Raw extracted names and birth dates are not returned.

Internal storage metadata and document binaries
are not returned.

Responses include Cache-Control: no-store.

## Current simulation mode

The callable uses a simulated transport only.

provider is mock.
simulated is true.
manualVerificationRequired is true.

The simulated extraction returns inconclusive evidence
without inventing names or dates of birth.

The endpoint does not send documents to Gemini.

Consequently, successful endpoint responses currently
report insufficient_evidence rather than a real match.

The frontend must clearly display the simulation status
and must not present simulated results as AI verification.

## Rate limiting

Four consistency verification requests per fixed minute
per authorized citizen.

The verification quota is independent of upload and
retrieval quotas.

Authorized malformed requests consume quota.

The quota record is stored in:

consistencyApiRateLimits/{uid}

Direct client reads, listing, creation, updates and
deletion are denied by existing Firestore rules.

## Security limitations

Historical ready document versions may be verified.

Application submission must separately enforce
applicable current document versions.

Consistency results are not persisted as authoritative
verification records in this phase.

Firebase Auth, Firestore and SQLite do not participate
in one atomic cross-service transaction.

Live Gemini activation, model accuracy evaluation,
production privacy review, App Check and broader
abuse protection remain outstanding.

No real citizen documents may be used in this prototype.

## Regression evidence

Previous backend tests: 548

New consistency tests:

- Domain model and deterministic comparison: 14
- Extraction and orchestration: 12
- Authenticated HTTP API: 15

Total new tests: 41

Full combined regression:

- Tests: 589
- Passed: 589
- Failed: 0
- Cancelled: 0
- Skipped: 0
- Todo: 0

Cumulative document-related direct access-denial checks: 165

Callable endpoints registered: 11

Evidence log:

harimaga-phase13-regression-20261126-085013.log

SHA-256:

90640DBA391B91985E4FD03CB3881B2D2F4FE9D3617CEFE03B9235F97B90A2FB

All three consistency test files are integrated into
the existing test:ci command.

Hosted CI execution and formal branch integration
remain outstanding.
