# HARIMAGA AI - Explainable Application Readiness

## Status

Phase 14 local prototype implementation.

Verification date: 2026-11-26.

Restricted to demo-harimaga-ai and synthetic documents.

Not approved for production or actual citizen data.

## Purpose

Provide a deterministic and explainable assessment of
new passport application preparation.

Readiness is not a statutory eligibility determination
or government application approval.

Human verification remains mandatory.

## Supported scope

Service: passport_service

Category: new_passport

Requirements are retrieved from the configured service
registry rather than duplicated in a separate checklist.

The current prototype requires:

- National Identity Card
- Birth Certificate

The studio photo acknowledgement is an optional
prototype placeholder.

These requirements have not been verified against
official statutory requirements.

## Architecture

Authenticated citizen request
  -> Transactional authorization and quota
  -> Strict document reference validation
  -> Authorized private document retrieval
  -> Binary integrity verification
  -> Current-version metadata verification
  -> Registry requirement evaluation
  -> Simulated consistency verification
  -> Final document and authorization rechecks
  -> Deterministic readiness report

## Callable API

Function: assessApplicationReadiness

Region: asia-south1

Authorized role: citizen

Request example:

```json
{
  "serviceId": "passport_service",
  "categoryId": "new_passport",
  "documents": [
    {
      "documentId": "<document UUID>",
      "version": 1
    }
  ]
}
```

The documents array accepts zero, one or two references.

An empty array returns the initial preparation checklist.

Each reference must contain only documentId and version.

The frontend must not submit:

- Owner UID
- Extracted personal information
- Readiness decisions
- Consistency findings
- Storage object paths
- Document content hashes
- Approval or eligibility flags

Document references must belong to the authenticated
citizen and the selected service category.

Only current, ready, unexpired and integrity-verified
document versions may participate.

## Response contract

The response contains:

- schemaVersion
- serviceId
- categoryId
- configurationVersion
- verificationStatus
- status
- documents
- consistency
- nextActions
- manualVerificationRequired
- disclaimer

Responses include Cache-Control: no-store.

## Readiness statuses

incomplete:

One or more mandatory documents are missing.

requires_correction:

Advisory evidence contains a discrepancy or invalid
value requiring investigation and possible correction.

requires_review:

Evidence remains unverified, inconclusive or requires
manual review.

prepared_for_review:

All applicable prototype preparation checks and
advisory consistency checks have passed.

This status does not represent official approval.

The current simulation-only API cannot produce
prepared_for_review or actual AI discrepancy findings.

## Document findings

Each document finding contains:

- documentTypeId
- title
- requirementLevel
- status
- reference

Titles use the existing English, Sinhala and Tamil
registry values.

Possible document statuses:

- available
- missing_required
- optional_not_provided
- conditional_unresolved

The reference is null when the document is absent.

Available means the selected stored document passed
the applicable storage checks. It does not mean the
document is legally authentic.

## Consistency findings

Consistency modes:

- not_run
- simulated
- advisory

The current endpoint uses not_run for incomplete
document pairs and simulated for complete pairs.

Simulated extraction must not be presented as actual
AI analysis.

Each consistency finding includes:

- ruleId
- field
- severity
- status

Raw extracted names and birth dates are not returned.

## Corrective action codes

- upload_required_document
- confirm_conditional_requirement
- review_name_difference
- review_birth_date_difference
- review_invalid_evidence
- complete_consistency_verification
- human_verification_required

The frontend should translate these codes into clear
user-facing instructions.

Do not suggest automatic approval or rejection.

## Authorization and rate limiting

Six readiness requests per fixed minute per citizen.

The quota is independent of upload, retrieval and
consistency verification quotas.

Authorized malformed requests consume quota.

Quota records are stored in:

readinessApiRateLimits/{uid}

Direct client reads, listing, creation, modification
and deletion are denied by existing Firestore rules.

Superseded document versions are rejected even when
they remain available through the retrieval API.

## Regression evidence

Previous backend tests: 589

New readiness engine and orchestration tests: 16

New authenticated readiness HTTP tests: 16

Total new permanent tests: 32

Full combined local regression:

- Tests: 621
- Passed: 621
- Failed: 0
- Cancelled: 0
- Skipped: 0
- Todo: 0

Cumulative document-related direct access-denial
checks: 190

Callable endpoints: 12

Regression evidence log:

harimaga-phase14-regression-20261126-094851.log

SHA-256:

2939483B11EB4FF6B393834FD90C1E8BCFFE8D432E743A7B6ED8264079C70DCC

Readiness unit and HTTP integration tests are
included in the existing test:ci command.

## Security limitations

Readiness reports are point-in-time advisory results.

Reports are not persisted as submission authorizations.

Application submission must independently revalidate
document ownership, versions, integrity and readiness.

Firebase Auth, Firestore and SQLite are not covered by
one atomic cross-service transaction.

Live Gemini extraction remains disabled.

The optional photo acknowledgement is not supported
by the current document ingestion pipeline.

Actual model accuracy, statutory verification, App Check,
production storage, privacy review and hosted CI
remain outstanding.

No real citizen documents may be used.

## Next phase

Phase 15: Application submission, idempotency,
immutable evidence binding and department routing.
