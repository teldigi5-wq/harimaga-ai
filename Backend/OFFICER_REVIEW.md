# HARIMAGA AI - Authorized Officer Review

## Status

Phase 16 local prototype implementation.

Verification date: 2026-11-26.

Restricted to demo-harimaga-ai and synthetic documents.

Not approved for production or actual citizen data.

## Purpose

Allow an authorized department officer to claim an
internally submitted application, inspect its bound
document evidence and record a controlled review outcome.

No government approval or statutory decision is produced.

## Supported scope

Service: passport_service

Category: new_passport

Department: department_immigration_emigration

The current implementation uses same-department
officer self-assignment.

Citizens, administrators and officers belonging to
other departments cannot execute review operations.

## Callable APIs

Region: asia-south1

### claimApplicationReview

Request:

    {
      "applicationId": "<application UUID>"
    }

Acquires an exclusive review lease.

An active claim retry by the same authorized officer
returns the existing lease without extending it.

Another officer cannot acquire an active lease.

An expired lease can be reassigned.

### getApplicationReviewEvidence

Request:

    {
      "applicationId": "<application UUID>",
      "lockId": "<active lock UUID>",
      "documentId": "<submitted document UUID>"
    }

Returns only the selected submitted document.

Response fields:

- applicationId
- metadata
- contentBase64
- prototype
- manualVerificationRequired

Document content is a sanitized JPEG encoded in Base64.

Evidence must belong to the original submission.

Current officer authorization, active assignment,
authorization version and lease identity are checked.

### completeApplicationReview

Request:

    {
      "applicationId": "<application UUID>",
      "lockId": "<active lock UUID>",
      "outcome": "review_completed"
    }

Supported outcomes:

- review_completed
- correction_requested

Both outcomes release the review lease.

Both submitted binaries must pass integrity checks.

Neither outcome establishes official approval.

Terminal reviews cannot be reopened by the current API.

## Public review response

Fields:

- schemaVersion
- applicationId
- status
- lockId
- lockExpiresAtMs
- revision
- updatedAtMs
- prototype
- manualVerificationRequired
- disclaimer

Lock fields become null after completion.

Internal officer UIDs and authorization versions
are not returned.

Successful callable responses use Cache-Control: no-store.

## Review lifecycle

submitted_for_review
  -> under_review
  -> review_completed or correction_requested

The original application submission remains unchanged.

Review state is stored independently.

## Review lease

Duration: five minutes.

Lease identifiers are server-generated UUIDs.

Each active lease is bound to:

- Application identifier
- Assigned officer
- Department
- Officer authorization version
- Unique lease identifier
- Expiration timestamp

Expired leases cannot authorize evidence disclosure
or review completion.

Authorization-version changes invalidate existing
review access.

A new claim after expiration creates a new lease
and advances the review revision.

## Evidence integrity

The original submission binds exact document
identifiers and versions.

Evidence retrieval does not substitute a newer
version uploaded after submission.

The server validates authoritative metadata,
reservation identifiers, storage generations,
expiration timestamps and SHA-256 integrity.

Evidence is checked before disclosure.

Authorization and metadata snapshots are checked again
after binary retrieval.

Completion independently verifies both bound binaries.

Missing, expired or corrupted evidence prevents
review completion.

Review claim checks evidence metadata but does not
read both binaries.

## Firestore persistence

Original application:

applications/{applicationId}

Mutable review state:

applicationReviews/{applicationId}

State-transition audit events:

applicationReviews/{applicationId}/events/{revision}

Independent officer quota:

reviewApiRateLimits/{uid}

Review state transitions and corresponding audit events
are written atomically in Firestore.

Idempotent active claims do not create duplicate events.

Audit events record state transitions, not every
individual evidence access.

Direct client access to these collections is denied.

## Rate limiting

Twenty review requests per fixed minute per officer.

The three callable endpoints share this independent quota.

Authorized invalid requests and claim retries consume quota.

Corrupted quota records fail closed.

## Frontend integration

The officer interface must:

- Use the authenticated officer session.
- Acquire a review lease before retrieving evidence.
- Retain the returned application and lease identifiers.
- Display the lease expiration countdown.
- Request only the selected submitted document.
- Clear displayed document content when access ends.
- Avoid persistent browser caching of document binaries.
- Stop review actions after lease expiration.
- Present outcomes as prototype review decisions.

The frontend must not supply officer identity,
department assignment, authorization versions or
evidence verification claims.

Application discovery will be implemented in Phase 17.

## Regression evidence

Previous backend tests: 649

Officer review lifecycle tests: 16

Officer review HTTP integration tests: 15

Total new permanent tests: 31

Full local regression:

- Tests: 680
- Passed: 680
- Failed: 0
- Cancelled: 0
- Skipped: 0
- Todo: 0

New direct review access-denial checks: 75

Cumulative document and application access-denial
checks: 365

Callable endpoints: 16

Regression evidence log:

harimaga-phase16-regression-20261126-101938.log

SHA-256:

2B1A77AC0892CBCED9982AE18A63C43606F890A0441DEFDE26778DE3F9728842

Review lifecycle and HTTP integration tests are
included in the existing test:ci command.

## Security limitations

Review completion confirms evidence availability
and integrity, not legal authenticity or whether
an officer actually inspected every document.

The audit history is logically append-only through
the implemented API, not tamper-proof against
privileged database administrators.

Firebase Auth, Firestore and SQLite do not share
a single atomic transaction.

Expired-lock reassignment is unit-tested but does
not yet have a dedicated HTTP integration test.

Completion retries do not currently replay a
successful terminal acknowledgement.

Detailed correction reasons and review reopening
are not implemented.

Document retention is not extended by submission
or review.

Live Gemini remains disabled.

Hosted CI, production privacy controls, App Check,
production storage and formal branch integration
remain outstanding.

No real citizen documents may be used.

## Next phase

Phase 17: Citizen application tracking and
authorized officer application discovery.

Status projections must not expose officer UIDs,
review lease identifiers or internal storage metadata.
