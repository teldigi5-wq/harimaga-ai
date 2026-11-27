# HARIMAGA AI - Multilingual Application Notifications

## Status

Phase 18 local prototype implementation.

Verification date: 2026-11-27.

Restricted to demo-harimaga-ai and synthetic documents.

## Architecture

Notifications are generated on demand from authorized,
validated application tracking milestones.

No independent notification database, background worker,
SMS gateway, email provider or push messaging is required.

Existing submission and officer review transactions
remain unchanged.

## Callable endpoint

Name: getMyApplicationNotifications

Region: asia-south1

Authorized role: citizen

Request:

    {
      "applicationId": "<application UUID>",
      "language": "en"
    }

Supported languages:

- en: English
- si: Sinhala
- ta: Tamil

Unsupported languages and unexpected request fields
are rejected.

## Response contract

Top-level fields:

- schemaVersion
- applicationId
- language
- items
- prototype
- manualVerificationRequired
- disclaimer

Each notification contains:

- notificationId
- applicationId
- status
- occurredAtMs
- title
- message

The notification ID is constructed from the application
UUID and its public milestone status.

Identifiers remain stable across language changes
and repeated requests.

Notifications are returned in chronological milestone
order, with a maximum of three items per application.

## Supported milestones

- submitted_for_review
- under_review
- review_completed
- correction_requested

The terminal review outcome is either review_completed
or correction_requested, never both.

No notification represents official government approval.

## Security

Current authentication and citizen ownership are
verified through the existing tracking authorization
pipeline.

Foreign and nonexistent applications return the same
public not-found response.

Anonymous users, officers and administrators cannot
retrieve citizen notifications.

Revoked sessions, disabled accounts and corrupted
authoritative milestone records are rejected.

Notification projections exclude:

- Officer identities
- Citizen owner UIDs
- Review lock credentials
- Authorization versions
- Document binaries
- Private storage metadata

Successful responses include Cache-Control: no-store.

## Rate limiting

Notifications share the existing tracking quota of
30 requests per fixed minute per authorized account.

No new Firestore collection is introduced.

The frontend should retrieve notifications when an
application is opened or refreshed.

Avoid aggressive polling and automatic retry loops.

## Frontend integration

1. Authenticate using the Firebase Auth emulator.
2. Retrieve owned applications using listMyApplications.
3. Select an application UUID.
4. Invoke getMyApplicationNotifications with the
   selected UUID and supported language.
5. Render returned titles, messages and timestamps.
6. Deduplicate using notificationId.
7. Display the prototype disclaimer prominently.
8. Clear application-specific state on logout.

Read/unread indicators may be maintained temporarily
by the frontend but are not persisted by this API.

Do not use real citizen records in the prototype.

## Verification

Previous regression: 705 tests.

New notification contract tests: 8.

New notification HTTP integration tests: 9.

Full regression:

- Tests: 722
- Passed: 722
- Failed: 0
- Cancelled: 0
- Skipped: 0
- Todo: 0

Cumulative direct access-denial checks: 390.

Callable endpoints: 20.

Evidence log:

harimaga-phase18-regression-20261127-184548.log

SHA-256:

3D8A25D54A9EBB27941EEB394EBA6A9314D3D5E4E9DC335DA832CF905CAEF051

Notification suites are registered in test:ci.

## Limitations

Notifications are retrieved on demand for one application.

Persistent read receipts, account-wide inboxes and
external message delivery are deferred.

Sinhala and Tamil translations require native-speaker
review before public release.

The existing tracking milestone validation is reused;
this is not exhaustive intermediate audit verification.

Hosted CI, pending pull request integration, frontend
integration and production approval remain outstanding.

## Next priority

Phase 20: frontend and backend integration.

Phase 19 delivery and voucher services are recommended
for deferral until after the core competition MVP.
