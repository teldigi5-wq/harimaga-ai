# HARIMAGA AI - Live AI Readiness

## Status

Verified synthetic-only local prototype.

Verification date: 2026-11-27.

Model: gemini-3.5-flash-lite
SDK: @google/genai 3.6.1

The application readiness API has successfully processed
matching and conflicting synthetic document evidence
using actual Gemini multimodal inference.

This is not an authorized government production service.

## Architecture

Authenticated citizen
    -> Secure document upload
    -> Image sanitization
    -> Private document storage
    -> Ownership and integrity verification
    -> Synthetic fixture authorization
    -> Gemini structured evidence extraction
    -> Deterministic consistency engine
    -> Advisory readiness report
    -> Mandatory human verification

Gemini extracts limited evidence.

The deterministic backend evaluates consistency.

Neither component establishes legal identity, verifies
document authenticity or grants government approval.

## Live inference restrictions

Live readiness is disabled by default.

The implementation is restricted to the local
demo-harimaga-ai emulator environment.

Live execution is prohibited in CI.

The selected demonstration account is configured using:

- HARIMAGA_LIVE_READINESS
- HARIMAGA_LIVE_READINESS_UID
- GEMINI_API_KEY

Credentials must be supplied through a temporary
server-side environment.

Never commit credentials or expose them to the browser.

Ordinary accounts retain simulated readiness.

The selected account must provide documents that
exactly match server-generated synthetic fixtures.

Content hashes, sizes and actual document bytes
are verified before external inference.

Only server-generated fictional image bytes are
transmitted to Gemini.

Arbitrary citizen-uploaded documents must never be
forwarded to the live model in this prototype.

## Request budget

Maximum four reserved model requests per worker process.

Each authorized readiness assessment reserves two
requests before inference begins.

Automatic provider retries are disabled.

This budget is process-local and resets when the
worker restarts. It is not a durable production quota.

## Existing API

assessApplicationReadiness

The request contract remains unchanged:

    {
        serviceId: "passport_service",
        categoryId: "new_passport",
        documents: [
            {documentId: "...", version: 1},
            {documentId: "...", version: 1}
        ]
    }

The client cannot select live inference mode,
inject extracted evidence or override authorization.

Consistency modes:

- not_run
- simulated
- advisory

Readiness statuses:

- incomplete
- requires_correction
- requires_review
- prepared_for_review

Prepared for review does not mean approved or eligible.

Manual verification is always mandatory.

The standalone verifyDocumentConsistency callable
remains simulated.

## Live acceptance scenarios

Matching synthetic evidence:

- Full name matches.
- Date of birth matches.
- Readiness: prepared_for_review.

Conflicting synthetic evidence:

- Date of birth discrepancy identified.
- Readiness: requires_correction.
- Specific birth-date review action returned.

Additional protections verified:

- Ordinary accounts remain simulated.
- Nonfixture documents are rejected.
- Foreign document access is denied.
- Extracted field values are excluded from responses.
- Private storage metadata is excluded.
- Temporary credential environment is restored.

## Verification summary

Automated tests: 741/741.
Test groups: 27.
Failed: 0.
Cancelled: 0.
Skipped: 0.
Todo: 0.

Direct access-denial checks: 390.
Callable endpoints: 20.

Standalone live Gemini requests: 3.
Live readiness model requests: 4.
Total successful live model requests across both runs: 7.

Live acceptance tests are intentionally separate
from the automated CI regression.

Real citizen documents transmitted to Gemini: 0.

Synthetic database cleanup: passed.

## Evidence fingerprints

Standalone live validation:

harimaga-live-gemini-20261127-200045.log

SHA-256:

280891796445134221A316002EBE59BEA7E9AAB6836088CB2CC727C45D209CEE

Live readiness API acceptance:

harimaga-live-readiness-20261127-200723.log

SHA-256:

7CF112D8E6AB7C56AE8778EFD4C178C1F5AD0209EE0D8C61FA902868F5FD1069

Full automated regression:

harimaga-phase21-regression-20261127-202237.log

SHA-256:

7E036E32ED0A7399D4DF14BEE9F434A00E5FA6AA11CC709FDEEF921A562123D8

Evidence logs remain local and are not committed.

## Future government integration

HARIMAGA AI is intended to assist citizens and
government officers, not replace legal authorities.

Potential extensions:

- Multilingual government service navigation.
- Application preparation and error detection.
- Smart appointments and virtual queues.
- Authorized remote officer consultations.
- Reusable verified government credentials.
- Integration with approved national identity services.
- Risk-based remote identity verification.

Remote facial verification requires an independently
evaluated identity-proofing system, trusted records,
liveness protection and government authorization.

Gemini is not the biometric identity matching engine.

First-time NIC issuance and other high-assurance
services must preserve mandatory official checks.

All future production processing requires legal,
privacy, data-retention and security assessments.

No national registry, biometric verification system
or official government service integration is
implemented or claimed by this change.

## Remaining implementation work

- Actual frontend interface connections.
- Multi-page authentication lifecycle.
- Final browser acceptance of the live AI UI.
- Hosted CI and dependent PR integration.
- Production deployment feasibility assessment.
