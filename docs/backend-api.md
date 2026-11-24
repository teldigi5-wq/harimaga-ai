
# HARIMAGA AI — Backend API Documentation

## 1. Overview

HARIMAGA AI provides AI-assisted government service
preparation and document-readiness assessments.

Current MVP: Sri Lankan passport application preparation.

Backend: Firebase Cloud Functions and TypeScript
Database: Cloud Firestore
Authentication: Firebase Authentication
Region: asia-south1
Status: Local prototype
API contract version: 0.1.0

## 2. Available Cloud Functions

### verifyBackendAccess

Purpose:
Verify that the requesting user is authenticated.

Authentication: Required
Function type: HTTPS Callable

Successful response:

{
  "authenticated": true,
  "uid": "authenticated-user-id",
  "service": "HARIMAGA AI"
}

### createAssessment

Purpose:
Evaluate preliminary passport document availability
and save the assessment under the authenticated user.

Authentication: Required
Function type: HTTPS Callable

Request:

{
  "applicationType": "new_passport",
  "hasBirthCertificate": true,
  "hasNationalIdentityCard": false
}

Response:

{
  "assessmentId": "generated-id",
  "status": "incomplete",
  "missingDocuments": ["national_identity_card"],
  "manualVerificationRequired": true,
  "rulesVersion": "prototype-v1"
}

## 3. Assessment Status

- incomplete: Prototype documents are missing.
- needs_review: Prototype documents are available,
  but further verification is required.
- ready: Reserved for future validated rules.

The current prototype never returns ready.

These results do not constitute official passport
eligibility or government approval.

## 4. Database Structure

users/{uid}/assessments/{assessmentId}

Stored fields:

- applicationType
- status
- missingDocuments
- manualVerificationRequired
- rulesVersion
- createdAt

## 5. Security

- Firebase Authentication is required.
- User identity is derived from the authenticated token.
- Unexpected request fields are rejected.
- Users can read only their own assessments.
- Direct client creation, modification and deletion
  of assessments are prohibited.
- Assessment creation is restricted to local testing.

## 6. Error Responses

- HTTP 400: Invalid request.
- HTTP 401: Authentication required.
- HTTP 403: Forbidden Firestore access.
- HTTP 400 / FAILED_PRECONDITION:
  Prototype invoked outside the permitted environment.

## 7. Local Development

Firebase Emulator ports:

- Authentication: 9099
- Functions: 5001
- Firestore: 8080
- Emulator UI: 4000

Start from the repository root:

firebase emulators:start --only auth,firestore,functions

From the functions directory:

npm ci
npm run lint
npm run build
npm run test:rules
npm run test:api

Run the test suites sequentially.
Use only a disposable local emulator database.
The Firestore rules test suite clears emulator data.


## 8. Test Coverage

- Firestore security tests: 6
- Core API integration tests: 13
- Rate-limiting security tests: 6
- Binary document validation tests: 8
- Document request validation tests: 16
- Image sanitization tests: 10
- Total automated tests: 59

All 59 tests have passed locally through the combined
CI pipeline using an isolated Firebase demo project.

GitHub-hosted CI verification remains pending.


## 9. Pending Integration

- Official passport requirements and rule validation
- Gemini document extraction
- Flutter mobile application
- Firebase App Check
- Document storage and privacy controls
- Production deployment

Only fictional or synthetic documents should be used
during prototype development.

## 10. API Rate Limiting

The createAssessment callable function enforces
server-side per-user rate limiting.

### Policy

- Maximum successful assessments: 10
- Fixed quota window: 60 seconds
- Identity: Authenticated Firebase UID
- Exceeded quota: HTTP 429
- Firebase error code: resource-exhausted

### Implementation

Firestore transactions atomically update the
rate-limit counter and create the assessment.

Rate-limit records are stored at:

assessmentRateLimits/{uid}

Stored fields:

- windowStartMs
- count
- updatedAt

Direct client access to rate-limit records is denied.

### Behaviour

- Invalid requests do not consume assessment quota.
- Different users have independent quotas.
- Rejected requests do not create assessment documents.
- Quotas reset when a new fixed window begins.
- Concurrent requests cannot exceed the available
  quota within the tested transaction scenario.

### Limitations

Fixed-window limits permit bursts across window
boundaries.

Per-user rate limiting does not replace Firebase
App Check, global resource limits, or dedicated
Gemini API usage controls.

The current implementation is restricted to
local emulator testing.


## 11. Secure Document Processing

### Supported document categories

- National identity card
- Birth certificate

### Preliminary validation

- Strict request field validation
- Canonical Base64 encoding
- JPEG and PNG formats only
- Binary signature verification
- Maximum input size: 5 MiB

### Image sanitization

Sharp is used to decode and re-encode document images.

Security controls:

- Maximum decoded pixels: 16,000,000
- Maximum width or height: 6,000 pixels
- Corrupted image rejection
- EXIF orientation correction
- Metadata removal
- Transparent background flattening
- JPEG output with quality 90
- Maximum output size: 5 MiB

### Privacy

Document processing currently occurs in memory.

Raw images are not persisted in Firestore or
Cloud Storage.

No external AI requests are currently performed.

Only synthetic documents may be used during
prototype testing.

### Limitations

Image validation does not establish document
authenticity or official government approval.

Document processing modules are not yet exposed
through a public callable function.

Gemini integration and structured extraction
validation remain pending.