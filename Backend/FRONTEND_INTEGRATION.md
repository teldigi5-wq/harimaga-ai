# HARIMAGA AI - Frontend Integration Guide

## Status

Verified local integration prototype.

Verification date: 2026-11-27.

The complete passport application lifecycle has passed
real Firebase SDK and manual Chrome browser testing.

Existing frontend interfaces remain unchanged and
require integration by their respective developers.

## Architecture

Frontend interface
    -> Shared integration client
    -> Firebase Authentication
    -> Firebase callable functions
    -> Authorized Firestore and private document storage

Project: demo-harimaga-ai
Functions region: asia-south1
Firebase JavaScript SDK: 13.4.0

Emulator ports:

- Authentication: 9099
- Functions: 5001
- Firestore: 8080
- Storage: 9199
- Emulator UI: 4000

Only local prototype environments are supported.

Do not use production credentials or real citizen data.

## Integration modules

Frontend/js/integration/harimaga-client.mjs

Provides:

- signIn(email, password)
- signOut()
- getSession()
- call(endpoint, data)

Frontend/js/integration/browser-bootstrap.mjs

Initializes the pinned Firebase browser SDK and exports
the shared client instance.

Load the integration module through an HTML module
script served over localhost or 127.0.0.1.

The browser bootstrap imports the Firebase SDK from
the official Google CDN and requires network access.

Do not initialize a second HARIMAGA integration
client within the same page.

## Authentication

Example:

    import {client} from "./js/integration/browser-bootstrap.mjs";

    const session = await client.signIn(email, password);

    const role = session.role;

Adjust the relative import path to the current page.

The server returns the authoritative access context:

- authenticated
- uid
- role
- departmentId

Supported roles:

- citizen
- officer
- admin

Do not assign roles using client-side dropdowns,
localStorage or user-controlled account properties.

Officer accounts must be provisioned through the
trusted local emulator administration workflow.

Role-based UI rendering is not an authorization boundary.

Every protected operation is authorized by the backend.

## Session lifecycle

Authentication uses in-memory persistence.

A full page navigation or reload clears this session.

For the competition MVP, use an integrated authenticated
view with in-page navigation, or explicitly require
reauthentication on a new page.

Do not manually persist Firebase tokens or passwords.

Any future session-restoration implementation must
revalidate the server access context and receive
dedicated security tests.

Clear document previews, private response data and
application state on logout or account change.

Registration and password recovery are not implemented
by this integration client.

## Callable API reference

### Account and service registry

- verifyBackendAccess
- getAccessContext
- createAssessment
- listServices
- getServiceCategories
- getServiceRequirements
- evaluateServiceRequirements

Use the existing backend request contracts.

### Citizen document operations

- uploadDocument
- replaceDocument
- getDocument
- verifyDocumentConsistency
- assessApplicationReadiness

Example upload:

    const metadata = await client.call("uploadDocument", {
        serviceId: "passport_service",
        categoryId: "new_passport",
        documentTypeId: "national_identity_card",
        mimeType: "image/png",
        contentBase64: encodedImage,
        idempotencyKey: crypto.randomUUID()
    });

The contentBase64 value contains raw base64, without
a data URL prefix.

Use synthetic images only.

The passport MVP requires these document types:

- national_identity_card
- birth_certificate

Preserve returned documentId and version values.

Do not store document content in localStorage.

Reuse the original idempotency key and unchanged
payload when retrying the same logical write request.

### Readiness assessment

    const readiness = await client.call(
        "assessApplicationReadiness",
        {
            serviceId: "passport_service",
            categoryId: "new_passport",
            documents: [
                {documentId: nicId, version: nicVersion},
                {documentId: birthId, version: birthVersion}
            ]
        }
    );

Render readiness.status, documents, nextActions and
manualVerificationRequired using the returned contract.

Do not convert simulated readiness into government
approval or document authenticity claims.

### Application submission

    const application = await client.call(
        "submitApplication",
        {
            serviceId: "passport_service",
            categoryId: "new_passport",
            documents: [
                {documentId: nicId, version: nicVersion},
                {documentId: birthId, version: birthVersion}
            ],
            idempotencyKey: crypto.randomUUID(),
            acknowledgePrototype: true
        }
    );

Collect explicit prototype acknowledgement from the
user before submission.

### Citizen history and tracking

    const history = await client.call(
        "listMyApplications",
        {limit: 10, cursor: null}
    );

    const status = await client.call(
        "getMyApplicationStatus",
        {applicationId: application.applicationId}
    );

Use nextCursor for subsequent pages.

Public lifecycle statuses:

- submitted_for_review
- under_review
- review_completed
- correction_requested

Review completion is not government approval.

### Officer workflow

    const queue = await client.call(
        "listDepartmentApplications",
        {limit: 10, cursor: null}
    );

    const review = await client.call(
        "claimApplicationReview",
        {applicationId}
    );

    const evidence = await client.call(
        "getApplicationReviewEvidence",
        {
            applicationId,
            lockId: review.lockId,
            documentId
        }
    );

    const result = await client.call(
        "completeApplicationReview",
        {
            applicationId,
            lockId: review.lockId,
            outcome: "review_completed"
        }
    );

Alternative outcome: correction_requested.

Review leases expire after five minutes.

Keep lease credentials in memory only.

An expired or lost lease requires a new authorized
claim and fresh evidence retrieval.

Do not automatically complete reviews without explicit
officer action and evidence inspection.

### Multilingual notifications

    const notifications = await client.call(
        "getMyApplicationNotifications",
        {applicationId, language: "en"}
    );

Supported languages: en, si, ta.

Render items using their stable notificationId values.

Notifications are retrieved on demand rather than
delivered through SMS, email or push messaging.

## Error handling

Use sanitized error codes returned by the client.

- unauthenticated: clear private UI state and sign in.
- permission-denied: display access restriction.
- invalid-argument: correct the request.
- not-found: display a generic unavailable message.
- resource-exhausted: respect quota limits.
- aborted: refresh the relevant review or operation.
- data-loss: stop the operation and report the issue.
- unavailable: display a temporary service error.
- session-changed: discard the stale response.

Do not display internal exception details.

Do not automatically repeat state-changing requests.

Disable duplicate submit actions during execution.

## Frontend security requirements

- Never store passwords or tokens manually.
- Never store document binaries in localStorage.
- Never expose Firebase Admin or Gemini credentials.
- Never trust a client-supplied role or owner identifier.
- Never access protected Firestore collections directly.
- Use textContent for untrusted textual responses.
- Revoke temporary document preview object URLs.
- Clear private interface state on logout.
- Do not represent prototype results as official approval.
- Do not use real NICs or birth certificates.

## Local development

Install locked backend dependencies using npm ci
from Backend/functions.

Run npm run build before starting the emulators.

Use demo-harimaga-ai explicitly and a restricted
temporary HARIMAGA_PRIVATE_STORAGE_DIR.

The frontend may be served from the repository root:

    py -3 -m http.server 8000 --bind 127.0.0.1 --directory Frontend

Open http://127.0.0.1:8000/home.html.

For document operations, use the established private
database ACL setup and local Firebase emulator runner.

The emulator suite is started from Backend.

Do not start a second emulator suite on occupied ports.

The manual browser harness provisions synthetic accounts
automatically and runs an isolated one-shot workflow.

It must be executed inside firebase emulators:exec,
with the required local test environment variables.

It is not a public account provisioning service.

## Acceptance evidence

Automated regression:

- Previous backend tests: 722
- Frontend client contract tests: 9
- Real Firebase SDK integration tests: 5
- Total: 736
- Passed: 736
- Failed: 0
- Cancelled: 0
- Skipped: 0
- Todo: 0
- Test groups: 27
- Direct access-denial checks: 390
- Callable endpoints: 20

Manual browser workflow: passed.

Authoritative Firestore submission, review and audit
record verification: passed.

Synthetic database cleanup: passed.

Existing teammate UI files: unchanged.

Regression log:

harimaga-phase20-regression-20261127-193944.log

SHA-256:

C934C98F0F297A470F36B8AA74D7EDE430CFB92011487895E707A051AD088949

SDK integration log:

harimaga-frontend-sdk-20261127-191614.log

SHA-256:

3CDB292A41AD592AB3060B148E7E05C9460A9B623901AEAE58EA680A42C9D520

Browser integration log:

harimaga-browser-integration-20261127-193204.log

SHA-256:

9522FAB3D96B6EC9B52AD2DD7ECF1549F8DC933915D35B9E0352D39B98AB8808

Evidence logs are retained locally and not committed.

## Remaining work

- Connect existing login and registration interfaces.
- Connect citizen passport and wallet interfaces.
- Implement and connect the officer interface.
- Integrate notifications into the existing UI.
- Resolve multi-page authentication lifecycle.
- Verify native-speaker translations.
- Validate live Gemini integration.
- Complete actual application UI acceptance.
- Resolve hosted CI and pending PR integration.

The verified integration harness is not the final
competition interface or a production deployment.
