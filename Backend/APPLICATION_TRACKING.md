# HARIMAGA AI - Application Tracking and Officer Discovery

## Status

Phase 17 local prototype implementation.

Verification date: 2026-11-27.

Restricted to demo-harimaga-ai and synthetic documents.

Not approved for production or actual citizen data.

## Purpose

Expose authenticated citizen application history,
individual application status and authorized officer
application discovery.

Tracking is informational and does not establish
statutory eligibility or government approval.

## Callable APIs

Region: asia-south1

### listMyApplications

Authorized role: citizen.

Request:

    {
      "limit": 10,
      "cursor": null
    }

Returns only applications belonging to the currently
authenticated citizen.

### getMyApplicationStatus

Authorized role: citizen.

Request:

    {
      "applicationId": "<application UUID>"
    }

Returns a restricted application summary and public
submission and review milestones.

Foreign and nonexistent application identifiers
produce the same public not-found response.

### listDepartmentApplications

Authorized role: immigration department officer.

Request:

    {
      "limit": 10,
      "cursor": null
    }

The department scope is derived from the current
authoritative officer authorization record.

Client-controlled ownership and department filters
are rejected.

## Pagination

List responses contain:

- schemaVersion
- items
- nextCursor
- prototype

Page size must be an integer between 1 and 10.

The initial cursor must be null.

Subsequent requests use the returned nextCursor.

A null nextCursor indicates the final page.

Applications are ordered by application UUID.

Pagination cursors do not grant access to applications
outside the caller's authorized scope.

Pagination is not a cross-request immutable snapshot.

## Public application summary

Response fields:

- schemaVersion
- applicationId
- serviceId
- categoryId
- configurationVersion
- verificationStatus
- status
- submittedAtMs
- updatedAtMs
- reviewRevision
- documents
- prototype
- manualVerificationRequired
- disclaimer

Each document reference contains:

- documentId
- documentTypeId
- version

The response excludes raw personal data, document
binaries, storage credentials and review lock IDs.

## Application statuses

submitted_for_review:

The prototype application has been submitted
for internal human review.

under_review:

An authorized officer has claimed the application.

review_completed:

An internal human review outcome has been recorded.

correction_requested:

An officer has recorded a correction outcome.

None of these statuses constitutes official
government approval.

An expired review lease does not automatically
change the persisted under_review status.

## Public milestones

The individual citizen status response additionally
contains milestones.

Each milestone contains:

- status
- occurredAtMs

The timeline includes submission, initial review
and the terminal review outcome when applicable.

Officer UIDs, authorization versions and internal
audit event details are excluded.

The first and latest review audit events are validated.
Intermediate reassignment history is not exposed
or exhaustively validated by tracking.

## Officer application discovery

Officer queue items additionally contain:

- leaseAvailability
- boundEvidenceExpired

Lease availability values:

available:
No active review lease.

assigned_to_you:
The current officer holds a matching active lease.

locked:
The active lease is not available to this officer.

closed:
A terminal review outcome has been recorded.

Queue availability is informational.

The officer must still invoke claimApplicationReview
before retrieving documents or completing a review.

boundEvidenceExpired reports whether a bound evidence
expiration timestamp has passed.

It does not establish actual binary availability,
document integrity or legal authenticity.

## Authorization

Citizen queries are restricted by verified owner UID.

Officer queries are restricted by current department
authorization.

Administrators cannot use these citizen or officer
tracking endpoints.

Current authentication and authorization are checked
before querying and again before disclosure.

Authoritative submission, fingerprint index and
review state validators are reused.

## Rate limiting

Thirty tracking requests per fixed minute per account.

All three tracking endpoints share this quota.

Authorized malformed requests consume quota.

Quota collection:

trackingApiRateLimits/{uid}

Direct client access to tracking quota records is denied.

Successful callable responses include:

Cache-Control: no-store

## Frontend integration

Citizen dashboard:

- Retrieve application history after authentication.
- Use bounded pagination for additional applications.
- Retrieve individual application status.
- Display only the returned public milestones.
- Display prototype disclaimers prominently.

Officer dashboard:

- Retrieve the authorized department queue.
- Display assignment availability.
- Claim an application through the review API.
- Never treat queue visibility as evidence access.

Avoid excessive polling because tracking requests
share the independent fixed-minute quota.

Use callable functions rather than direct Firestore
access for application tracking.

## Regression evidence

Previous backend tests: 680

Tracking contract tests: 10

Tracking HTTP integration tests: 15

Total new permanent tests: 25

Full local backend regression:

- Tests: 705
- Passed: 705
- Failed: 0
- Cancelled: 0
- Skipped: 0
- Todo: 0

New direct tracking quota access-denial checks: 25

Cumulative document and application access-denial
checks: 390

Callable endpoints: 19

Regression evidence log:

harimaga-phase17-regression-20261127-180426.log

SHA-256:

3ED7C0D251CB8CC4264A8D26C7FE7A51DE524C901264681FCDD0001BF8534A64

Tracking contract and HTTP integration tests are
included in the existing test:ci command.

## Security limitations

Tracking is a point-in-time status projection.

Pagination is UUID-ordered rather than chronological.

Public milestones are not a complete audit history.

Tracking does not verify stored document binaries.

The officer queue is limited to the implemented
immigration department prototype.

Firebase Auth, Firestore and SQLite do not share
one atomic cross-service transaction.

Live Gemini remains disabled.

Hosted CI, formal branch integration, App Check,
production storage and privacy controls remain
outstanding.

No real citizen documents may be used.

## Next phase

Phase 18: Multilingual application notifications.

Prioritize internal application status messages
without external SMS or email dependencies.
