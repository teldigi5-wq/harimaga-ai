# HARIMAGA AI — Backend Development Roadmap

**Project:** HARIMAGA AI (හරිMaga / அரிமகா) — Multilingual AI-Powered Government Service Orchestration Platform
**Target Competition:** AI Kasthiram 2026 (Submission Deadline: December 10, 2026)
**Repository:** `teldigi5-wq/harimaga-ai`
**Active Working Branch:** `feature/gemini-integration`
**Latest Baseline Commit:** `a74e65d` (`fix(ci): restore backend workflow and enforce LF line endings`)
**Backend Directory:** `Backend/` | **Functions Directory:** `Backend/functions/`
**Document Classification:** Engineering Architecture & Milestone Specification
**Document Version:** 1.1.0 (Post-Review Revisions Applied)
**Current Date:** November 2026

---

## 1. Executive Summary & Repository Baseline

HARIMAGA AI is a responsive web application designed to orchestrate citizen-to-government service delivery across Sri Lanka. The platform guides citizens through document preparation, utilizes multimodal artificial intelligence to evaluate document readiness, detects cross-document discrepancies, and routes structured applications to simulated government department queues for authorized officer review and adjudication.

### 1.1 Current Repository State

As of commit `a74e65d`, the repository baseline stands as follows:

| Component | Status | Detail / Metrics |
|---|---|---|
| **Architecture Core** | Merged into `main` | Firebase Cloud Functions v2, TypeScript 5+, Node.js 24 runtime (`asia-south1`) |
| **Active Branch** | `feature/gemini-integration` | Branch established for zero-trust multimodal AI provider integration |
| **Local Test Suite** | **87 / 87 Passed (100%)** | Node.js native test runner (`node --test`), isolated Firebase emulator suite (`demo-harimaga-ai`) |
| **Code Quality & Linting** | **Passed** | ESLint with strict Google configuration; zero errors, zero warnings |
| **TypeScript Compilation** | **Passed** | Strict type checking (`tsc --noEmit` / `npm run build`) |
| **Dependency Audits** | **Clean** | `npm audit` and `npm audit --omit=dev` report 0 known vulnerabilities |
| **Hosted CI Pipeline** | Pending Execution | Workflow defined in `.github/workflows/backend-ci.yml`; hosted GitHub Actions execution pending |
| **Production Deployment** | Not Performed | Development and testing strictly restricted to local emulators |
| **AI Inference** | Simulated (Mock) | Local deterministic mock provider; real Gemini API integration pending Phase 9 |
| **Government Workflows** | Pending Design | Officer workflows and department queues are simulated; no live government integration |

### 1.2 Automated Regression Baseline (87 Passing Tests)

The 87 automated tests currently protecting backend stability span six specialized suites:

1. **Firestore Security Rules (`tests/firestore.rules.test.cjs` — 6 tests):** Validates authenticated owner-only reads on `users/{userId}/assessments/{assessmentId}`, denies cross-user reads, and strictly forbids client-side creation, modification, or deletion.
2. **Core Assessment API & Rate Limiting (`tests/assessment.api.test.cjs` — 19 tests):** Validates the `verifyBackendAccess` callable function, checks authentication gating, verifies `createAssessment` input sanitization, tests rejection of unexpected fields, and enforces atomic transaction fixed-window rate limiting (10 assessments per 60-second window per user).
3. **Binary & Magic-Byte Validation (`tests/document.validation.test.cjs` — 8 tests):** Validates raw byte buffers, enforces strict 5 MiB ceiling, and verifies file signatures (magic bytes) for JPEG (`FF D8 FF`) and PNG (`89 50 4E 47 0D 0A 1A 0A`).
4. **Document Request Envelopes (`tests/document.request.test.cjs` — 16 tests):** Enforces canonical Base64 encoding without padding flaws, field allowlists, and category validation (`birth_certificate`, `national_identity_card`).
5. **Image Sanitization via Sharp (`tests/image.sanitization.test.cjs` — 10 tests):** Enforces decompression bounds (max 16M pixels, max 6,000 px dimensions), EXIF/IPTC/XMP digital metadata stripping, alpha channel flattening onto white background, sRGB re-encoding, and single-page constraints.
6. **Zero-Trust Document Extraction Pipeline (`tests/document.extraction.test.cjs` — 28 tests):** Validates runtime schema conformance, rejection of inherited prototype properties, rejection of free-text responses, confidence bounds `[0.0, 1.0]`, deterministic mock scenarios, and defensive fallback error handling.

---

## 2. Core Project Principles & Competition Scope

### 2.1 Fixed Competition Scope (Three Government Services)

For AI Kasthiram 2026, the backend architecture strictly supports exactly three government services:

1. **Passport Application Service** (Department of Immigration & Emigration / DIE)
2. **Birth Certificate Service** (Registrar General's Department / RGD)
3. **Vehicle Licence Service** (Department of Motor Traffic / DMT / Provincial Councils)

> [!IMPORTANT]
> **No Additional Services:** No additional public sector services (such as national identity card issuance, pension processing, or visa extensions) will be introduced for the competition scope.
>
> **Unresolved Terminology Discrepancy (Driving Licence vs. Vehicle Revenue Licence):** The committed frontend contains `Frontend/Drivinglicencepage.html`. In Sri Lankan civic administration, a **Driving Licence** (regulated under the Motor Traffic Act No. 14 of 1951, issued by DMT Werahera with NTMI medical requirements) and an **Annual Vehicle Revenue Licence** (annual provincial vehicle road tax disc requiring vehicle registration CR, emission test, and insurance) are **legally, operationally, and procedurally distinct services**.
>
> This discrepancy remains **unresolved** and requires formal team confirmation. The project will **not** attempt to support both transport services simultaneously during the competition. One single intended service will be confirmed by the team.
>
> **Research Placeholders & Internal Identifiers:** All service codes used internally (e.g. `INTERNAL-PP-01`, `INTERNAL-BC-01`, `INTERNAL-VL-01`) are internal project identifiers, not official government service codes. All statutory references, eligibility criteria, form numbers, and processing times are research placeholders pending formal research team verification.

### 2.2 Responsible AI & Human-in-the-Loop Governance

The platform adheres to absolute responsible AI boundaries:

- **AI is Purely Advisory:** Artificial intelligence analyzes document readability, evaluates document classification against client declarations, and highlights cross-document discrepancies.
- **Strict Prohibition on AI Approvals:** AI must **never** independently approve official government applications, authorize officer actions, or mark government services as completed.
- **Officer Primacy & Assigned Authorization:** Only credentialed human government officers hold authority to accept, reject, request corrections, or finalize applications. Adjudication requires the officer to hold an active, non-expired review lock.
- **Synthetic Test Discipline:** In compliance with privacy guidelines, real citizen identity documents are strictly prohibited. The Gemini API and mock providers will be exercised exclusively with synthetic, fictional document fixtures utilizing non-confusing synthetic identifiers (e.g., `SYN-NIC-001`).

---

## 3. Completed Milestones (Phases 1–8)

The backend foundation is fully operational in local emulators and covered by 87 automated tests.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       COMPLETED BACKEND FOUNDATION                          │
├─────────────────────┬───────────────────────┬───────────────────────────────┤
│ Phase 1: Runtime    │ Phase 2: Auth Gate    │ Phase 3: Assessment Core      │
│ Node 24, TS, Cloud  │ verifyBackendAccess   │ createAssessment callable     │
│ Functions v2, Asia  │ Firebase token checks │ Prototype rules engine        │
├─────────────────────┼───────────────────────┼───────────────────────────────┤
│ Phase 4: Firestore  │ Phase 5: Rate Limits  │ Phase 6: Ingestion Security   │
│ Rules denial, owner │ 10 req / 60s fixed    │ Magic bytes (JPEG/PNG)        │
│ read-only isolation │ window transaction    │ Strict 5 MiB payload limits   │
├─────────────────────┼───────────────────────┴───────────────────────────────┤
│ Phase 7: Sharp Sanitization                 │ Phase 8: Extraction Pipeline  │
│ EXIF stripping, pixel flood protection,     │ Zero-trust boundary, mock     │
│ sRGB JPEG normalization, alpha flattening   │ provider, 12 test scenarios   │
└─────────────────────────────────────────────┴───────────────────────────────┘
```

### Milestone Summary

- **Phase 1: Environment & Project Foundation:** Configured TypeScript, Node.js 24, Firebase Functions v2 (`asia-south1`), emulator suite ports (Auth: 9099, Functions: 5001, Firestore: 8080, UI: 4000), and CI configuration.
- **Phase 2: Authentication & Access Control Baseline:** Implemented `verifyBackendAccess` callable function enforcing valid Firebase Authentication sessions, fail-closed access, and user identity derivation.
- **Phase 3: Assessment Prototype Core Engine:** Implemented `createAssessment` callable function and `evaluateAssessment` service evaluating prototype document availability for Sri Lankan passport preparation.
- **Phase 4: Firestore Security Rules Hardening:** Authoritative `firestore.rules` denying all client writes and restricting reads strictly to `request.auth.uid == userId` at `users/{userId}/assessments/{assessmentId}`.
- **Phase 5: Server-Side Rate Limiting:** Atomic transaction-based fixed-window rate limiting on `assessmentRateLimits/{uid}` (10 assessments per 60-second window), mitigating brute-force and resource-exhaustion attacks.
- **Phase 6: Binary & Image Ingestion Security:** Magic-byte inspection for JPEG and PNG formats, strict 5 MiB binary boundaries, canonical Base64 verification, and envelope field allowlists.
- **Phase 7: Memory Sanitization with Sharp & libvips:** Zero-trust image normalization: stripping digital metadata (EXIF, IPTC, XMP), pixel decompression limit (16M pixels, 6,000 px dimensions), alpha channel flattening, and sRGB re-encoding.
- **Phase 8: Zero-Trust Document Extraction Architecture:** Decoupled `DocumentExtractionProvider` interface returning `Promise<unknown>`, strict runtime schema validator `validateAiExtractionPayload`, deterministic `MockDocumentExtractionProvider` with 12 test scenarios, zero-PII data models, and controlled internal error mapping.

---

## 4. Upcoming Backend Roadmap (Phases 9–21)

The upcoming phases transition HARIMAGA AI from a single-service assessment prototype to a comprehensive three-service government workflow orchestration engine.

```mermaid
flowchart TD
    classDef done fill:#dcfce7,stroke:#16a34a,stroke-width:2px;
    classDef p0 fill:#fee2e2,stroke:#dc2626,stroke-width:2px;
    classDef p1 fill:#fef3c7,stroke:#d97706,stroke-width:2px;
    classDef p2 fill:#f3e8ff,stroke:#9333ea,stroke-width:2px;

    P1_8["Phases 1-8: Completed Foundation (87 Tests)"]:::done --> P9["Phase 9: Real Gemini AI Multimodal Integration"]:::p0
    P9 --> P10["Phase 10: Role-Based Access Control & Revocation Checks"]:::p0
    P10 --> P11["Phase 11: Three-Service Registry & Requirements Engine"]:::p0
    P11 --> P12["Phase 12: Private Secure Document Storage & Hash Tracking"]:::p0
    P12 --> P13["Phase 13: Advisory Cross-Document Comparison Engine"]:::p0
    P13 --> P14["Phase 14: Explainable Readiness Assessment Engine"]:::p0
    P14 --> P15["Phase 15: Submission, Idempotency & Queue Routing"]:::p0
    P15 --> P16["Phase 16: Officer Review Workflow & Assigned Locks"]:::p0
    P16 --> P17["Phase 17: Real-Time Application Tracking"]:::p0
    P17 --> P18["Phase 18: Service Completion & Multilingual Notifications"]:::p1
    P18 --> P19["Phase 19: Electronic Delivery / Collection Vouchers"]:::p2
    P19 --> P20["Phase 20: Web Frontend Integration"]:::p0
    P20 --> P21["Phase 21: End-to-End Verification & Red-Team Audit"]:::p0
```

---

### Phase 9: Real Gemini AI Multimodal Integration

- **Scope & Objectives:** Implement `GeminiDocumentExtractionProvider` implementing the existing `DocumentExtractionProvider` interface using `@google/genai` (Google Gen AI SDK) and a configurable `GEMINI_MODEL` setting. The supported model and SDK version will be verified during Phase 9 implementation.
- **Technical Plan:**
  - Inject sanitized JPEG buffers directly into the Gemini multimodal API.
  - **Preserve Existing Extraction Contract:** Phase 9 retains **exactly** the existing validated schema:
    - `detectedDocumentType`: `"birth_certificate" | "national_identity_card" | "unknown"`
    - `confidence`: `number | null` (explicitly uncalibrated estimation signal, not calibrated accuracy)
    - `isReadable`: `boolean | null`
    - `readabilityIssues`: `ReadabilityIssue[]`
  - **No Phase 9 Scope Creep:** Identity-field extraction and additional document classifications belong strictly to later phases (Phases 11 and 13).
  - **Security & Operational Controls:**
    - Bounded execution timeouts (e.g. 15–30 seconds).
    - Provider error sanitization (never reflect raw provider errors, stack traces, or model outputs to callers).
    - Explicit provider selection (`providerId: "gemini" | "mock"`).
    - **No silent mock fallback:** Under production mode, if the Gemini API fails, times out, or returns invalid schemas, throw a controlled `HttpsError("internal", ...)`.
    - No external tools (no code execution, search, or browsing tools passed to Gemini).
    - Prompt injection mitigations: enforce strict system instructions separated from image content; require plain JSON output conforming to schema.
  - **Secret Management:** Differentiate local development/emulator secret handling (`.env.local` / emulator environment variables) from future production deployment (Google Cloud Secret Manager via `defineSecret("GEMINI_API_KEY")`).
  - **Maintain Synthetic-Only Testing:** All prompt verification and integration suites run exclusively against synthetic document fixtures.
- **Dependencies:** Phase 8 extraction pipeline (completed).
- **Acceptance Criteria:** Successful multimodal classification and readability analysis of synthetic documents; zero schema violations; all provider errors caught and sanitized; mock provider preserved for offline testing.
- **Competition Priority:** **P0 (Critical Path)**.
- **Security Verification:** Leak-free secret handling, zero PII reflection in error messages, runtime schema validation of raw model output.

---

### Phase 10: Role-Based Access Control (RBAC) & Active Revocation Checks

- **Scope & Objectives:** Implement comprehensive multi-tier authorization distinguishing Citizens, Government Officers, and System Administrators, with department-level scoping and active token revocation guards.
- **Technical Plan:**
  - Phase 10 is implemented and locally verified with 262 passing regression tests. See [RBAC Authorization](rbac-authorization.md).
  - Utilize Firebase Authentication Custom Claims:
    - Citizen: Missing role claim or `{ role: "citizen" }`, without authorizationVersion or staff records.
    - Officer: `{ role: "officer", authorizationVersion: 1 }`
    - Administrator: `{ role: "admin", authorizationVersion: 1 }`
  - **Stale Token & Revocation Defense:** Verify current identity and session revocation. Resolve versioned grants from officers/{uid} and administrators/{uid}. Department assignments originate from Firestore. Sensitive mutations must resolve authorization inside their transaction.
  - **Backend Admin SDK Authorization:** The Firebase Admin SDK bypasses Firestore security rules entirely. Therefore, all Cloud Functions callables must perform explicit authorization checks before performing any read or write.
  - Client-side Firestore access remains strictly read-only where explicitly permitted; no client write access is allowed for any role.
- **Dependencies:** Phase 2 authentication baseline (completed).
- **Acceptance Criteria:** Citizens cannot access officer queues; officers can access only applications matching their assigned department; suspended officers are blocked immediately even with valid tokens.
- **Competition Priority:** **P0 (Critical Path)**.
- **Security Verification:** Unit tests verifying cross-department access denial; revocation check verification; token tamper tests in Firebase Auth emulator.

---

### Phase 11: Three-Service Registry & Verified Requirements Engine

- **Scope & Objectives:** Build a declarative, configuration-driven service registry defining document requirements, eligibility criteria, and validation rules for the three competition services.
- **Technical Plan:**
  - Define declarative TypeScript configuration objects for:
    1. `passport_service` (Internal Identifier: `INTERNAL-PP-01`)
    2. `birth_certificate_service` (Internal Identifier: `INTERNAL-BC-01`)
    3. `vehicle_licence_service` (Internal Identifier: `INTERNAL-VL-01` [pending team confirmation on driving licence vs vehicle revenue licence])
  - Modular requirement definition: mandatory documents, optional documents, acceptable image formats, maximum document age, issuing authorities.
  - **Research Verification Protocol:** Mark all configurations as `verificationStatus: "unverified_prototype"` until officially verified by the research team using authentic statutory instruments.
  - Introduce document classifications required for the three services only after research verification.
- **Dependencies:** Phase 3 assessment types (completed).
- **Acceptance Criteria:** Extensible registry loaded into memory; service definitions accessible via read-only callable function `getServiceRequirements`.
- **Competition Priority:** **P0 (Critical Path)**.
- **Security Verification:** Schema validation ensuring no dynamic code execution in service rule definitions; immutability of registry data.

---

### Phase 12: Private Secure Document Storage & Hash Tracking

- **Scope & Objectives:** Implement private cloud storage for sanitized citizen documents with strict least-privilege security rules, SHA-256 integrity tracking, and document versioning.
- **Technical Plan:**
  - Cloud Storage bucket organization: `gs://harimaga-ai-private-docs/citizens/{uid}/applications/{appId}/{docType}_v{version}.jpg`.
  - **Strict Storage Security Rules:** Deny all direct client read and write access (`allow read, write: if false`). All uploads and retrievals are mediated exclusively by Cloud Functions using the Firebase Admin SDK.
  - **Document Versioning:** Every upload increments a document version number. AI extraction results and readiness assessments are explicitly bound to document versions and trusted content hashes.
  - **Storage Privacy & Bearer Credential Notice:**
    - Image sanitization (Sharp) strips digital metadata (EXIF/IPTC/XMP) but **does not remove visible personal information** printed on the document; synthetic documents only.
    - Signed URLs are temporary bearer credentials (accessible by anyone possessing the link during TTL). Authenticated backend-mediated document streaming is preferred for sensitive reviews.
  - **Cryptographic Content Integrity:** SHA-256 hashes establish file byte-stream integrity and tamper evidence; they **do not prove official document authenticity**.
  - **Automated Purge Lifecycle:** Synthetic demonstration data configured to auto-delete after 30 days.
- **Dependencies:** Phase 6 binary validation, Phase 7 Sharp sanitization (completed).
- **Acceptance Criteria:** Direct public URL access to storage objects returns HTTP 403 Forbidden; signed URLs expire after 15 minutes; SHA-256 integrity hashes stored in Firestore; document versioning enforced.
- **Competition Priority:** **P0 (Mandatory for Complete Workflow)**.
- **Security Verification:** Storage rules unit test verifying direct read/write denial across all paths.

---

### Phase 13: Advisory Cross-Document Comparison Engine

- **Scope & Objectives:** Extract essential identity fields from synthetic documents and execute deterministic cross-document consistency checks with explainable advisory output.
- **Technical Plan:**
  - Multimodal Gemini prompt extracting structured key-value pairs from synthetic documents:
    - Full Name (English, Sinhala, Tamil where present)
    - Date of Birth (ISO 8601 `YYYY-MM-DD`)
    - Synthetic Identity Identifier (e.g. `SYN-NIC-001`)
  - **Strict Verification Standards:**
    - Unverified NIC conversion formulas and normalization algorithms are excluded until officially verified.
    - Missing, ambiguous, or unreadable fields are treated as **inconclusive**, not as confirmed mismatches.
    - Fuzzy name similarity is strictly **advisory** and must not independently establish identity or cause application rejection.
    - Use explicitly synthetic identifiers that cannot reasonably be confused with actual citizen identity numbers.
  - **Data Minimization:** Do not persist unnecessary extracted field values or duplicate PII in comparison records or audit logs.
- **Dependencies:** Phase 9 Gemini provider, Phase 11 service registry.
- **Acceptance Criteria:** Accurate detection of intentional synthetic mismatches; unreadable fields marked as inconclusive; advisory notices generated for review.
- **Competition Priority:** **P0 (Critical Path)**.
- **Security Verification:** PII minimization: Only synthetic personas processed; extracted fields stored strictly in encrypted Firestore subcollections with owner/officer access control.

---

### Phase 14: Explainable Application Readiness Assessment Engine

- **Scope & Objectives:** Transition preliminary document assessments into an authoritative, multi-factor readiness evaluation engine using explainable completion indicators.
- **Technical Plan:**
  - **Explainable Completion Indicators (No Unsupported Float Scores):**
    - Replace artificial float scores with concrete, explainable requirement completion:
      - `mandatoryDocumentsComplete: boolean`
      - `readabilityChecksPassed: boolean`
      - `crossChecksPassed: boolean`
      - `blockingIssues: Array<{ issueCode: string; description: TrilingualText }>`
      - `advisoryNotices: Array<{ noticeCode: string; description: TrilingualText }>`
  - **Assessment Invalidation:** Replacing or updating an uploaded document automatically invalidates existing readiness assessments bound to earlier versions or hashes.
  - **Readiness State Mapping:**
    - `ASSESSMENT_INCOMPLETE`: Mandatory documents missing or unreadable.
    - `ASSESSMENT_NEEDS_REVIEW`: Mandatory documents readable, but advisory discrepancies detected.
    - `ASSESSMENT_READY`: All mandatory requirements satisfied; zero blocking issues.
  - **Strict Rule:** Readiness does **not** equal government approval. Explicit disclaimers appended.
- **Dependencies:** Phase 11 service registry, Phase 13 cross-document comparison.
- **Acceptance Criteria:** Comprehensive readiness report generated with concrete, actionable recommendations in three languages; invalidation on document replacement.
- **Competition Priority:** **P0 (Critical Path)**.
- **Security Verification:** Invariant verification: Ensure no execution path allows the readiness engine to mark an application as `ACCEPTED_FOR_PROCESSING` or `OFFICER_COMPLETED`.

---

### Phase 15: Application Submission, Idempotency & Department Routing

- **Scope & Objectives:** Allow citizens to formally submit a readiness-verified application, lock documents against modification, and route the record to the appropriate department queue using atomic transactions and idempotency controls.
- **Technical Plan:**
  - HTTPS Callable `submitApplication`:
    - Validates that application is in `ASSESSMENT_READY` or citizen-acknowledged `ASSESSMENT_NEEDS_REVIEW`.
    - Requires explicit citizen confirmation payload (`citizenConfirmed: true`).
    - **Idempotency Control:** Accepts an idempotency key (or checks existing reference) to prevent duplicate submissions on client retries or network double-posts.
    - Uses a Firestore transaction to atomically:
      1. Set state to `SUBMITTED_TO_DEPARTMENT`.
      2. Lock document version against further edits.
      3. Create queue document in `departments/{departmentId}/queues/{appId}`.
      4. Write an append-only audit event in `auditLogs`.
    - Generates an internal reference number (e.g. `APP-2026-XXXXX`).
- **Dependencies:** Phase 10 RBAC, Phase 14 readiness assessment.
- **Acceptance Criteria:** Application transitions atomically from draft to submitted; duplicate submission attempts return existing submission record safely; document files locked.
- **Competition Priority:** **P0 (Critical Path)**.
- **Security Verification:** Transactional locking prevents race conditions and duplicate queue entries.

---

### Phase 16: Government Officer Review Workflow & Assigned Locks

- **Scope & Objectives:** Build the simulated government officer review backend, providing department-scoped queues, document inspection capabilities, review lock expiration, and assigned-officer decision adjudication.
- **Technical Plan:**
  - HTTPS Callables for Officers:
    - `getDepartmentQueue`: Returns paginated pending applications for officer's assigned department.
    - `claimApplicationForReview`: Assigns application to reviewing officer with a bounded lock timeout (e.g., 30 minutes).
    - `recordOfficerDecision`: Adjudicates application (`REQUEST_CORRECTION`, `ACCEPT_FOR_PROCESSING`, `REJECT`).
  - **Assigned-Officer Authorization Requirement:** Only the specific officer holding the active, non-expired review lock can record an adjudication decision or complete the application.
  - **Lock Expiration Recovery:** If an officer locks an application but fails to act before lock expiration (30 minutes), a recovery transition releases the lock and returns the application to `SUBMITTED_TO_DEPARTMENT` in the queue.
  - **Correction Workflow & Resubmission:**
    - `REQUEST_CORRECTION` sets state to `ACTION_REQUIRED_BY_CITIZEN` and unlocks specific document slots.
    - Citizen uploads corrected document, transitioning state to `CORRECTIONS_RESUBMITTED`.
    - Application re-enters the review queue under `UNDER_OFFICER_REVIEW`.
  - All decisions and audit records written atomically in Firestore transactions.
- **Dependencies:** Phase 10 RBAC, Phase 12 private storage, Phase 15 submission routing.
- **Acceptance Criteria:** Officers can inspect synthetic documents; decisions update application state; unauthorized officers cannot adjudicate locked records; AI recommendations are clearly labelled as non-authoritative.
- **Competition Priority:** **P0 (Critical Path)**.
- **Security Verification:** Active revocation check; assigned-officer verification; atomic audit log creation.

---

### Phase 17: Real-Time Application Tracking

- **Scope & Objectives:** Provide citizens and officers with live application tracking using Cloud Firestore real-time snapshot listeners.
- **Technical Plan:**
  - Structured timeline subcollection: `applications/{appId}/timeline/{eventId}`.
  - Canonical timeline events emitted on state transitions.
  - Frontend connects via Firestore Client SDK snapshot listener (`onSnapshot`) to the specific application document.
  - **Strict Read Authorization:** Firestore security rules ensure citizens can attach listeners **only** to their own application documents (`request.auth.uid == resource.data.citizenUid`).
- **Dependencies:** Phase 15 submission, Phase 16 officer workflow.
- **Acceptance Criteria:** Status changes executed by officers reflect on citizen screen in < 1 second via emulator/live Firestore listeners.
- **Competition Priority:** **P0 (Mandatory for Complete Workflow)**.
- **Security Verification:** Security rules automated unit test verifying cross-user listener denial.

---

### Phase 18: Service Completion & Multilingual Notifications

- **Scope & Objectives:** Support officer-confirmed service completion and send transactional notifications across email channels with idempotency controls.
- **Technical Plan:**
  - Completion callable `completeApplicationService` restricted to assigned officer:
    - Transitions state to `OFFICER_COMPLETED`.
    - Sets `completedAt` timestamp.
  - **Idempotency Controls:** Prevent duplicate completion events and duplicate notification dispatches using atomic transaction status checks.
  - **Transactional Notification System:**
    - Triggered via Cloud Firestore background trigger `onDocumentUpdated`.
    - Integrated with SendGrid / transactional mailer.
    - Multilingual message templates in Sinhala, Tamil, and English.
    - **Zero-PII notification content:** Emails contain reference codes and deep links; citizen names, addresses, or document images are never transmitted over email.
- **Dependencies:** Phase 16 officer review.
- **Acceptance Criteria:** Officer completion triggers automated email dispatch; duplicate calls return safely without duplicate notifications.
- **Competition Priority:** **P1 (High)**.
- **Security Verification:** Rate limiting on outbound notifications to prevent spam abuse.

---

### Phase 19: Electronic Delivery / Collection Vouchers (Deprioritized)

- **Scope & Objectives:** Generate electronic collection vouchers or watermarked electronic previews for completed services.
- **Technical Plan:**
  - Deprioritized relative to the core end-to-end workflow.
  - If time permits prior to deadline:
    - Generate simple printable collection summary voucher.
    - Watermark simulated digital documents with permanent demonstration notices.
- **Dependencies:** Phase 18 service completion.
- **Acceptance Criteria:** Downloadable collection voucher; simulated documents clearly watermarked.
- **Competition Priority:** **P2 (Optional / Low Priority)**.
- **Security Verification:** Watermarks permanently rendered to prevent fraudulent misuse.

---

### Phase 20: Web Frontend Integration

- **Scope & Objectives:** Connect responsive web client (current HTML/JS or proposed modern frontend) to backend Cloud Functions and Firestore listeners.
- **Technical Plan:**
  - Provide strongly typed client SDK wrappers for all Cloud Functions callables using TypeScript.
  - Implement Firebase Auth state listeners, token management, and error handling for common codes (`unauthenticated`, `permission-denied`, `resource-exhausted`).
  - Wire multilingual localization (Sinhala, Tamil, English) across all UI forms and error toasts.
  - Implement responsive drag-and-drop file upload with client-side image downscaling prior to Base64 transmission.
- **Dependencies:** Phases 9 through 18.
- **Acceptance Criteria:** Complete end-to-end user flow operable through a responsive web browser on desktop and mobile viewports.
- **Competition Priority:** **P0 (Mandatory Competition Deliverable)**.
- **Security Verification:** Content Security Policy (CSP) headers; CORS configuration restricted to authorized frontend origins.

---

### Phase 21: End-to-End Testing & Security Verification

- **Scope & Objectives:** Comprehensive end-to-end integration testing, penetration testing, and red-team security audits prior to competition submission.
- **Technical Plan:**
  - Automated E2E test suite simulating citizen upload, Gemini AI analysis, citizen submission, officer queue claim, and officer approval.
  - Red-team security testing:
    - Firestore rules bypass attempts.
    - Rate limit circumvention tests.
    - Adversarial document image tests (corrupted EXIF, polyglot files, pixel flood attacks).
    - Prompt injection tests on Gemini multimodal provider.
  - Verification of zero real citizen data in all fixtures and test runs.
- **Dependencies:** All preceding mandatory phases.
- **Acceptance Criteria:** 100% test pass rate across unit, integration, and E2E suites; zero high or critical security findings.
- **Competition Priority:** **P0 (Mandatory Competition Deliverable)**.
- **Security Verification:** Formal security report signed off against competition evaluation rubric.

---

## 5. Phase Dependencies & Priority Matrix

| Phase | Phase Name | Prerequisite Phases | Priority | Target Completion Window |
|---|---|---|---|---|
| **Phase 9** | Real Gemini Multimodal AI Integration | Phase 8 (Completed) | **P0 (Mandatory)** | November 25–28, 2026 |
| **Phase 10** | Role-Based Access Control & Active Revocation | Phase 2 (Completed) | **P0 (Mandatory)** | November 27–29, 2026 |
| **Phase 11** | Three-Service Registry & Requirements | Phase 3 (Completed) | **P0 (Mandatory)** | November 28–30, 2026 |
| **Phase 12** | Private Secure Document Storage & Hash Tracking | Phase 6, 7 (Completed) | **P0 (Mandatory)** | November 30 – Dec 1, 2026 |
| **Phase 13** | Advisory Cross-Document Comparison Engine | Phase 9, 11 | **P0 (Mandatory)** | December 1–3, 2026 |
| **Phase 14** | Explainable Application Readiness Assessment | Phase 11, 13 | **P0 (Mandatory)** | December 2–4, 2026 |
| **Phase 15** | Submission, Idempotency & Queue Routing | Phase 10, 14 | **P0 (Mandatory)** | December 3–5, 2026 |
| **Phase 16** | Officer Review Workflow & Assigned Locks | Phase 10, 12, 15 | **P0 (Mandatory)** | December 4–6, 2026 |
| **Phase 17** | Real-Time Application Tracking | Phase 15, 16 | **P0 (Mandatory)** | December 5–7, 2026 |
| **Phase 18** | Service Completion & Notifications | Phase 16 | **P1 (High)** | December 6–7, 2026 |
| **Phase 19** | Electronic Delivery / Collection Vouchers | Phase 18 | **P2 (Deprioritized)** | December 7–8, 2026 |
| **Phase 20** | Web Frontend Integration | Phase 9–18 | **P0 (Mandatory)** | December 6–8, 2026 |
| **Phase 21** | End-to-End Verification & Red-Team Audit | All Mandatory Phases | **P0 (Mandatory)** | December 8–9, 2026 |

*Competition Submission Deadline: December 10, 2026.*

---

## 6. Security & Governance Verification Protocol

Prior to tagging any release or conducting demonstration presentations, the following verification gates must pass:

1. **Deterministic Rule Verification:** Full test suite (`npm run test:ci`) verifying all 87 existing tests and new phase tests pass.
2. **Access Control Check:** Direct Firestore reads and writes outside authorized scope remain completely blocked.
3. **Synthetic Data Audit:** Inspect all document fixtures and test databases to guarantee that zero real citizen documents or identifiable PII exist in the workspace.
4. **Secret Storage Check:** Confirm that no API keys (especially `GEMINI_API_KEY`) are committed to version control, embedded in client builds, or logged to console outputs.
5. **Responsible AI Boundary Check:** Verify through automated tests that AI extraction results can never transition an application to `ACCEPTED_FOR_PROCESSING` or `OFFICER_COMPLETED` without assigned officer credentials.

## Phase 11 delivery checkpoint

Updated: 2026-11-25

### Delivery status

| Work item | Status |
| --- | --- |
| Registry domain models | Complete locally |
| Immutable service registry | Complete locally |
| Versioned trilingual configurations | Complete locally |
| Requirements evaluation | Complete locally |
| Internal department routing | Complete locally |
| Protected callable APIs | Complete locally |
| Permanent registry tests | Passed locally |
| Firebase integration tests | Passed locally |
| Full backend regression | Passed locally |
| Dependency security audit | Passed locally |
| API and architecture documentation | Prepared |
| Feature branch commit and push | Pending |
| Pull request and hosted CI | Pending |

### Implementation inventory

- 24 new TypeScript registry modules.
- Seven permanent registry test files.
- Four additional callable endpoints.
- Seven total backend callable endpoints.
- Three configured service identities.
- Two available prototype service domains.
- Four available prototype categories.
- One pending transport service.

### Regression evidence

| Test group | Passed |
| --- | ---: |
| Historical backend tests | 262 |
| Registry foundation | 14 |
| Registry configuration | 16 |
| Requirements evaluation | 34 |
| Department routing | 26 |
| Registry API | 27 |
| Registry adversarial security | 49 |
| Registry Firebase integration | 52 |
| Total | 480 |

The complete local CI regression executed all 480 tests.
Failures, cancellations, skipped tests and todo results
were all zero.

Both runtime and complete npm dependency audits reported
zero known vulnerabilities on 2026-11-25.

ESLint, TypeScript compilation, no-emit verification,
callable metadata verification and repository integrity
checks passed locally.

The existing dependency lockfile, Firestore rules,
Firebase configuration and security implementation
remain unchanged by the Phase 11 implementation.

The existing GitHub Actions workflow is reused through
the extended `test:ci` npm script.

Live Gemini requests remain excluded from CI.

### Local evidence fingerprints

Full regression log SHA-256:

`B2C11591F36ABFA9E4B449F61C51B0B05159132A8833B10F33B88A00361DC9BA`

Registry source and test manifest SHA-256:

`4565f311a3daaa45a407c596822af960d18f92d431bc07c759fa0161b307363f`

These fingerprints identify local evidence snapshots.
They do not independently establish security or correctness.

### Phase 11 closure requirements

Phase 11 remains open until the intended source and
documentation changes are reviewed, selectively staged,
committed, pushed and submitted for pull request review.

Hosted CI results must be checked separately.

### Phase 12 transition

The next implementation phase is private secure
document storage and document hash tracking.

Planned responsibilities include:

- Private document access boundaries.
- Server-controlled document ownership.
- Sanitized document storage.
- SHA-256 content integrity tracking.
- Safe document metadata persistence.
- Authorization and isolation testing.

Storage architecture and billing constraints must be
reviewed before selecting or provisioning a storage provider.

No production storage or deployment is authorized
by this documentation update.

### Outstanding limitations

- Statutory service requirements remain unverified.
- Transport service scope remains unresolved.
- Cross-document consistency execution remains pending.
- Application submission and officer review remain pending.
- Frontend integration remains pending verification.
- Production security and App Check remain unverified.

Local emulator results are not a production security
certification.

See [Service Registry API](service-registry-api.md)
for the completed API reference.
