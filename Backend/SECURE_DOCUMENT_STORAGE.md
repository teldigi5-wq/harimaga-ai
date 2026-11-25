# HARIMAGA AI - Secure Document Storage

## Status

Phase 12: Local prototype implementation and regression acceptance.

Verification date: 2026-11-25.

This implementation is restricted to the dedicated
demo-harimaga-ai emulator project and synthetic documents.

It is not approved for production or real citizen data.

## Architecture

Authenticated Firebase callable functions
  -> Identity and current authorization grant verification
  -> Transactional request quota enforcement
  -> Strict request parsing and registry validation
  -> Owner-scoped idempotency
  -> Image sanitization and SHA-256 integrity verification
  -> Firestore version reservation
  -> Private SQLite binary persistence
  -> Verified read-back
  -> Transactional metadata finalization
  -> Allowlisted API response

Firestore contains authoritative document metadata.
SQLite contains private sanitized document binaries.

The SQLite provider was selected for the local prototype
after emulator testing identified limitations in Firebase
Storage generation-precondition behavior.

## Security controls

- Firebase identity verification, including revoked sessions.
- Current authorization grants are checked server-side.
- Citizen ownership is derived from authenticated identity.
- Officers and administrators cannot use citizen document APIs.
- Direct client access to document metadata and binary storage
  is denied.
- Strict request and response field allowlists.
- Registry-controlled service and document context.
- JPEG and PNG ingestion with sanitized JPEG persistence.
- SHA-256, byte length and storage generation verification.
- Atomic create-only binary persistence.
- Transactional document version allocation.
- Authorization rechecks before metadata finalization.
- Authorization and metadata rechecks before binary disclosure.
- SQLite write-lock lease expiration checks.
- Owner-scoped operation receipts and transactional idempotency.
- Fail-closed behavior for corrupted metadata.
- Retrieval responses include Cache-Control: no-store.
- Local emulator environment restrictions.

## Firestore paths

users/{uid}/documents/{documentId}

users/{uid}/documents/{documentId}/versions/{version}

users/{uid}/documents/{documentId}/versions/{version}/recovery/claim

users/{uid}/documentOperations/{idempotencyKey}

documentApiRateLimits/{uid}

These paths are backend-controlled. Clients must not access
them directly.

## Lifecycle

A version is initially reserved as pending.

Only sanitized binary content that passes storage integrity
verification may be finalized as ready.

Expired pending reservations and expired ready versions
can be transitioned to purging by the internal recovery
coordinator.

Recovery fences the binary object using a persistent
tombstone, preventing stale writes and permitting safe
retry of interrupted cleanup operations.

The current ready-version pointer is cleared when its
referenced version is recovered. Recovery of older versions
must preserve a newer ready-version pointer.

The reservation lease is five minutes.

The document retention period is 30 days from reservation.

Expiration prevents retrieval but does not automatically
guarantee physical deletion. Recovery scheduling, operation
receipt retention and metadata erasure policies remain
outstanding.

## Frontend API contract

All functions use the asia-south1 region and require an
authenticated citizen account.

### uploadDocument

Request:

```json
{
  "idempotencyKey": "<UUID v4>",
  "serviceId": "passport_service",
  "categoryId": "new_passport",
  "documentTypeId": "national_identity_card",
  "mimeType": "image/png",
  "contentBase64": "<base64 image without data URL prefix>"
}
```

The backend generates the document identifier and
allocates version 1.

### replaceDocument

Request:

```json
{
  "idempotencyKey": "<UUID v4>",
  "documentId": "<existing UUID>",
  "serviceId": "passport_service",
  "categoryId": "new_passport",
  "documentTypeId": "national_identity_card",
  "mimeType": "image/jpeg",
  "contentBase64": "<base64 image without data URL prefix>"
}
```

The document must belong to the caller and match its
original service and document context.

The backend allocates the next document version.

### Write response

Both uploadDocument and replaceDocument return the
following allowlisted metadata fields:

- documentId
- version
- serviceId
- categoryId
- documentTypeId
- declaredDocumentType
- configurationVersion
- mimeType
- sizeBytes
- width
- height
- readyAtMs
- expiresAtMs
- manualVerificationRequired

Internal owner identifiers, object keys, generations,
reservation identifiers and content hashes are not
returned.

manualVerificationRequired is always true.

### getDocument

Request:

```json
{
  "documentId": "<existing UUID>",
  "version": 1
}
```

Response:

```json
{
  "metadata": "<public document metadata object>",
  "contentBase64": "<verified sanitized JPEG>"
}
```

The metadata value in the actual response is an object,
not a string.

The frontend must not log document content, persist it
unnecessarily in browser storage or construct public
document URLs.

## Idempotency

Generate one UUID v4 operation key for each new logical
upload or replacement.

Reuse that same key and identical request content when
retrying after a network failure.

A successful replay returns the original document version.

Reusing the key with different content, context, operation
mode or replacement target is rejected.

An incomplete operation cannot allocate another version
using the same key.

Different keys may create separate documents containing
identical content. Content-level deduplication across
independent operations is not implemented.

## Limits and supported documents

- Upload/replacement quota: eight requests per fixed minute.
- Retrieval quota: twenty requests per fixed minute.
- Retries consume quota.
- Authorized malformed requests also consume quota.
- Maximum image size: 5 MiB, subject to registry limits.
- Accepted input formats: JPEG and PNG.
- Persisted binary format: sanitized JPEG.
- Supported upload mappings: national identity card,
  birth certificate and applicant identity card.
- Studio photo acknowledgements and hospital birth
  declarations are not currently supported.

## Error handling

UNAUTHENTICATED:
  Require a valid authenticated session.

PERMISSION_DENIED:
  Caller is not authorized for the operation.

INVALID_ARGUMENT:
  Correct the request or binary format.

NOT_FOUND:
  The requested service, category or document is unavailable.

ALREADY_EXISTS:
  The operation key conflicts with another request.

ABORTED:
  The original operation is incomplete. Retry the same
  request and key with bounded backoff.

FAILED_PRECONDITION:
  The operation or document is not currently eligible.
  Do not retry indefinitely.

RESOURCE_EXHAUSTED:
  Respect quota limits and retry after the applicable window.

DATA_LOSS:
  Internal consistency or binary integrity failure.
  Do not disclose or trust the affected document.

## Regression verification

The complete local backend regression passed:

- 548 tests
- 548 passed
- 0 failed
- 0 cancelled
- 0 skipped
- 0 todo

Storage-specific tests:

- SQLite: 12
- Storage Rules: 9
- Recovery and persistence: 11
- Authorization: 14
- HTTP API and idempotency: 22
- Total: 68

Direct access denial assertions:

- Storage Rules: 40
- Document metadata: 60
- Operation receipts and quotas: 40
- Total: 140

Local regression evidence:

harimaga-full-regression-20261125-173803.log

SHA-256:
5BD8A60F17C4D0CDC646578D4B73697F213E73DD23C9226B18C9F2CC43A7F3E0

The full test:ci command includes all five storage suites.

The GitHub Actions workflow includes the Storage Emulator
and restricted temporary SQLite directory provisioning.

Hosted CI execution remains unverified.

## Production readiness restrictions

The following remain mandatory before accepting real
citizen documents:

- Production-grade private object storage.
- Production storage concurrency and generation verification.
- Production encryption and key management policies.
- Firebase App Check and broader abuse protection.
- Scheduled recovery and retention enforcement.
- Metadata and operation receipt erasure policies.
- Authorized officer access tied to assigned applications.
- Production monitoring and incident response.
- Privacy and legal compliance review.
- Independent security review.
- Successful hosted CI execution.

SQLite secure-delete configuration is not evidence of
guaranteed physical media erasure.

Authentication and Firestore do not share an atomic
cross-service transaction.

The prototype must not issue statutory eligibility
decisions or automated government approvals.
