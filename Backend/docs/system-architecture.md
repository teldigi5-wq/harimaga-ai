# HARIMAGA AI — Backend & System Architecture Specification

**Project:** HARIMAGA AI (හරිMaga / அரிமகா) — Multilingual AI-Powered Government Service Orchestration Platform
**Target Competition:** AI Kasthiram 2026 (Submission Deadline: December 10, 2026)
**Repository:** `teldigi5-wq/harimaga-ai`
**Active Working Branch:** `feature/gemini-integration`
**Latest Baseline Commit:** `a74e65d`
**Backend Directory:** `Backend/` | **Functions Directory:** `Backend/functions/`
**Document Classification:** Definitive System Architecture Specification
**Document Version:** 1.1.0 (Post-Review Revisions Applied)
**Current Date:** November 2026

---

## 1. Executive Summary & Architectural Vision

HARIMAGA AI is an inclusive, multilingual, AI-powered government service orchestration responsive web platform designed to streamline civic interactions across Sri Lanka. The system bridges the divide between citizens seeking essential public services and authorized government officers adjudicating civic applications.

```mermaid
flowchart TB
    subgraph ClientTier["CLIENT TIER (Responsive Web Application)"]
        CitizenUI["Citizen Portal Web Client\n(Desktop & Mobile Responsive)"]
        OfficerUI["Simulated Government Officer Portal\n(Department-Scoped Counter View)"]
    end

    subgraph SecurityBoundary["SECURITY & API GATEWAY TIER"]
        AppCheck["Firebase App Check\n(Replay & Attestation Defense)"]
        FirebaseAuth["Firebase Authentication\n(Tokens, Custom Claims & Revocation Check)"]
        RateLimiter["Server-Side Rate Limiter\n(Fixed-Window Atomic Transactions)"]
    end

    subgraph ComputeTier["COMPUTE TIER (Firebase Cloud Functions v2 - asia-south1)"]
        Gateway["Cloud Functions Gateway (HTTPS Callables)"]
        DocIngest["Document Ingestion & Binary Validator\n(Magic Bytes & Envelope Guard)"]
        ImageSanitizer["Image Sanitization Engine\n(Sharp & libvips Memory Sandbox)"]
        ExtractionService["Zero-Trust Document Extraction Service"]
        CrossCheck["Cross-Document Comparison Engine\n(Advisory Consistency & Inconclusive Handling)"]
        ReadinessEngine["Explainable Readiness Assessment Engine\n(Requirement Completion Indicators)"]
        StateMachine["Application State Machine\n(Canonical ApplicationState Transitions)"]
        OfficerWorkflow["Officer Adjudication Service\n(Assigned Locks & Active Revocation Checks)"]
        AuditService["Server-Controlled Audit Logger\n(Append-Only Application Audit Trail)"]
        NotificationEngine["Transactional Notification Service\n(Multilingual Email & Idempotent Dispatch)"]
    end

    subgraph AITier["ARTIFICIAL INTELLIGENCE TIER"]
        SecretVault["Secret Configuration\n(Local .env.local / Prod Secret Manager)"]
        GeminiProvider["Gemini Multimodal Extraction Provider\n(Configurable GEMINI_MODEL - Phase 9 Contract)"]
        MockProvider["Deterministic Mock Extraction Provider\n(12 Test Scenarios / Safe Regression)"]
    end

    subgraph DataStorageTier["PERSISTENCE & STORAGE TIER (asia-south1)"]
        FirestoreDB[("Cloud Firestore\n(Read-Only Client Access - Zero Client Writes)")]
        PrivateStorage[("Firebase Private Cloud Storage\n(Zero Client Direct Access - Admin SDK Only)")]
    end

    CitizenUI -->|HTTPS Callable RPC| AppCheck
    OfficerUI -->|HTTPS Callable RPC| AppCheck
    AppCheck --> FirebaseAuth
    FirebaseAuth --> RateLimiter
    RateLimiter --> Gateway

    Gateway --> DocIngest
    DocIngest --> ImageSanitizer
    ImageSanitizer --> ExtractionService

    ExtractionService -->|Dependency Injection| GeminiProvider
    ExtractionService -->|Dependency Injection| MockProvider
    GeminiProvider -.-> SecretVault

    ExtractionService --> CrossCheck
    CrossCheck --> ReadinessEngine
    ReadinessEngine --> StateMachine
    StateMachine --> OfficerWorkflow

    StateMachine --> AuditService
    OfficerWorkflow --> AuditService
    StateMachine --> NotificationEngine

    Gateway -->|Admin SDK Bypasses Rules| FirestoreDB
    OfficerWorkflow -->|Admin SDK Bypasses Rules| FirestoreDB
    ImageSanitizer -->|Admin SDK Upload| PrivateStorage
    OfficerWorkflow -->|Backend Stream / Bearer Signed URL| PrivateStorage
```

### 1.1 Core Architectural Principles

1. **Human-in-the-Loop Supremacy:** Artificial intelligence operates strictly in an assistive and advisory capacity. **AI must never independently approve official government applications, authorize officer actions, or mark government services as completed.** Final adjudication rests exclusively with credentialed human officers.
2. **Zero-Trust AI Boundary:** Raw model responses from the Gemini API are treated as untrusted external payloads (`Promise<unknown>`). They are subjected to strict runtime schema validation, own-property checking, and bounds enforcement before being admitted into trusted domain logic.
3. **Fail-Closed Security Posture:** Any validation failure, malformed envelope, rate-limit breach, or provider fault immediately terminates processing with a sanitized error. Under production mode, no silent fallback to simulated mock results is permitted.
4. **Data Minimization & Synthetic Isolation:** No real citizen identity documents or real PII are processed during competition development or demonstration. Testing is conducted exclusively with synthetic document fixtures utilizing explicit synthetic identifiers (e.g. `SYN-NIC-001`).

---

## 2. System Stakeholders & Role-Based Authorization

The system enforces strict role-based access control (RBAC) backed by Firebase Authentication Custom Claims and database-level active revocation checks.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                 HARIMAGA AI ROLE-BASED ACCESS CONTROL (RBAC)                │
├─────────────────────┬───────────────────────┬───────────────────────────────┤
│ 1. CITIZEN          │ 2. GOVERNMENT OFFICER │ 3. SYSTEM ADMINISTRATOR       │
│ role: "citizen"     │ role: "officer"       │ role: "admin"                 │
│ Read-only to own    │ Read-only to assigned │ Read-only to system configs,  │
│ application data    │ department queue      │ officer provisioning only     │
└─────────────────────┴───────────────────────┴───────────────────────────────┘
```

### 2.1 Role Specifications

#### 2.1.1 Citizen (`role: "citizen"`)
- **Profile:** Public users seeking civic services.
- **Identity:** Authenticated via Firebase Authentication.
- **Client Access:** Strictly read-only to their own application documents in Firestore (`request.auth.uid == resource.data.citizenUid`). **Direct client writes to applications, documents, queues, or audit logs are completely denied.**
- **Permissions via Cloud Functions:**
  - Create draft applications.
  - Upload synthetic identity documents to their own application workspace.
  - Request AI document extraction and explainable readiness assessments.
  - Submit citizen-confirmed applications.
  - Track real-time application timeline status.

#### 2.1.2 Government Officer (`role: "officer"`)
- **Profile:** Authorized public sector officials reviewing and adjudicating applications.
- **Identity:** Authenticated via Firebase Authentication with administrative custom claims:
  ```json
  {
    "role": "officer",
    "departmentId": "department_immigration_emigration",
    "employeeId": "OFFICER-7429"
  }
  ```
- **Departmental Scoping:** Officers are bounded strictly to their assigned department (`department_immigration_emigration`, `department_registrar_general`, or `department_motor_traffic`).
- **Client Access:** Strictly read-only to applications within their assigned department (`request.auth.token.role == "officer" && resource.data.departmentId == request.auth.token.departmentId`). **Zero direct client writes.**
- **Active Revocation & Stale Token Defense:** Custom claims persist in client JWT tokens for up to 1 hour. Custom claims alone are insufficient for immediate permission revocation. Therefore, every sensitive Cloud Function callable verifies active officer status in an internal Firestore collection (`officers/{uid}`) within the transaction before performing any action.
- **Assigned-Officer Authorization Requirement:** To adjudicate an application (`ACCEPT_FOR_PROCESSING`, `REJECT`, `REQUEST_CORRECTION`) or mark it completed, the calling officer **must hold the active, non-expired review lock** on that specific application. Unassigned officers or officers from other departments are rejected.

#### 2.1.3 System Administrator (`role: "admin"`)
- **Profile:** Technical and governance personnel.
- **Client Access:** Read-only access to audit logs and system configuration documents. **Direct client writes are prohibited.**
- **Permissions via Cloud Functions:** Provisioning and revoking officer assignments; updating active status records in `officers/{uid}`.

### 2.2 Permissions Matrix

| System Action | Citizen | Officer (Assigned Reviewer) | Officer (Unassigned / Other Dept) | Administrator |
|---|---|---|---|---|
| Initiate Draft Application | **Via Callable** (Own) | Denied | Denied | Denied |
| Upload & Analyze Documents | **Via Callable** (Own Draft) | Denied | Denied | Denied |
| Submit Application | **Via Callable** (Own Ready) | Denied | Denied | Denied |
| Read Application Document | **Client Read** (Own) | **Client Read** (Own Dept) | Denied (Cross-Dept) | Denied |
| Read Department Queue | Denied | **Client Read** (Own Dept) | Denied (Cross-Dept) | Denied |
| Claim Application Review Lock | Denied | **Via Callable** | **Via Callable** (Own Dept Only)| Denied |
| Inspect Document Images | Denied | **Via Backend Stream** | Denied | Denied |
| Adjudicate Decision (Accept/Reject) | Denied | **Via Callable** (Assigned Only)| Denied | Denied |
| Confirm Service Completion | Denied | **Via Callable** (Assigned Only)| Denied | Denied |
| Read Audit Logs | Denied | Denied | Denied | **Client Read** |
| Direct Firestore Client Write | **DENIED (All)** | **DENIED (All)** | **DENIED (All)** | **DENIED (All)** |

---

## 3. System Boundaries: Frontend vs. Backend

### 3.1 Frontend Responsibilities & Security Boundaries
- **Presentation:** Responsive web interface accessible across desktop, tablet, and mobile viewports.
- **Committed vs. Proposed Frontend:**
  - *Committed Architecture:* HTML5, CSS3, and Vanilla JavaScript with Tailwind CSS loaded via CDN.
  - *Proposed Architecture:* Modern upgrade to React / Next.js, Tailwind CSS, shadcn/ui, Motion, Lucide, and next-intl. Proposed hosting on Vercel.
- **Untrusted Client Boundary:**
  - The frontend holds **no administrative authority**.
  - The frontend holds **zero API keys** for Gemini or external services.
  - The frontend has **zero write permissions** to Cloud Firestore or Cloud Storage. All mutations flow exclusively through Cloud Functions callables.

### 3.2 Backend Responsibilities & Security Boundaries
- **Firebase Admin SDK Privilege Notice:**
  > [!IMPORTANT]
  > Cloud Functions execute using the Firebase Admin SDK, which **bypasses Firestore security rules entirely**.
  > Therefore, backend security relies on **mandatory, explicit server-side authorization checks** at the start of every Cloud Function callable (token validation, active revocation verification, department matching, and review lock validation) before performing any database read or write.
- **Binary Ingestion & Sanitization:** Inspects byte buffers for magic bytes; decodes and re-encodes through Sharp/libvips in memory to strip digital metadata and enforce pixel ceilings.
- **AI Orchestration & Zero-Trust Boundary:** Communicates securely with the Gemini API, enforces strict JSON schemas, and validates responses at runtime.
- **State Machine Enforcement:** Authoritatively manages application state transitions, handles recovery transitions, enforces idempotency, and writes atomic audit records.

---

## 4. Implemented vs. Proposed Backend Modules

The following audit matrix clearly distinguishes existing, tested backend code from proposed upcoming architecture:

| Component / Module | Implementation Path | Current Status | Implemented Functionality / Scope | Proposed Upcoming Capability |
|---|---|---|---|---|
| **Entry Point & Gateway** | `src/index.ts` | **Implemented** | Exports `verifyBackendAccess` and `createAssessment` callables | Export remaining service callables (`submitApplication`, `recordOfficerDecision`, etc.) |
| **Authentication Gate** | `src/index.ts` | **Implemented** | Validates Firebase Auth token; rejects unauthenticated requests | Integrate custom claims assertion & active revocation checks |
| **Assessment Core Service** | `src/assessments/` | **Implemented** | Deterministic `evaluateAssessment` rules engine for prototype passport check | Upgrade into multi-service explainable readiness engine (`readinessService.ts`) |
| **Rate Limiter** | `src/security/assessmentRateLimit.ts` | **Implemented** | Atomic Firestore transaction fixed-window rate limiter (10 assessments / 60s per user) | Expand fixed-window rate limiting to all public document analysis callables |
| **Binary Ingestion Guard** | `src/documents/documentValidation.ts` | **Implemented** | Magic-byte checks for JPEG (`FF D8 FF`) and PNG (`89 50 4E 47`); 5 MiB bound | Support multi-document bundle ingestion envelopes |
| **Request Envelope Guard** | `src/documents/documentRequestValidation.ts` | **Implemented** | Canonical Base64 verification; field allowlists; type checking | Add support for newly cataloged document types |
| **Image Sanitizer** | `src/documents/imageSanitization.ts` | **Implemented** | Sharp/libvips metadata stripping (EXIF/IPTC/XMP), 16M pixel cap, 6,000 px dimension cap | Generate backend-mediated view streams for reviewing officers |
| **Extraction Service** | `src/documents/documentExtractionService.ts` | **Implemented** | Orchestrates sanitization, provider execution, comparison, and domain assembly | Integrate with Phase 9 Gemini provider; bind to document versions |
| **AI Runtime Validator** | `src/documents/aiResponseValidation.ts` | **Implemented** | Enforces own-properties, plain JSON, enum validation, confidence bounds `[0.0, 1.0]` | Retain exactly for Phase 9 extraction contract |
| **Mock Provider** | `src/documents/mockExtractionProvider.ts` | **Implemented** | 12 deterministic test scenarios; zero PII; simulation flags | Preserve for local offline regression and automated CI testing |
| **Gemini AI Provider** | `src/ai/geminiExtractionProvider.ts` | **Proposed** | None (Deterministic mock currently active) | Multimodal provider with configurable `GEMINI_MODEL`, bounded timeouts, sanitized errors |
| **RBAC & Revocation** | `src/auth/rbacMiddleware.ts` | **Proposed** | None (Basic auth checking only) | Custom claims validation + database active revocation check in `officers/{uid}` |
| **Service Registry Engine**| `src/registry/serviceRegistry.ts` | **Proposed** | None (Hardcoded prototype types) | Declarative configuration registry for Passport, Birth, and Vehicle services |
| **Cross-Document Engine** | `src/documents/crossDocumentComparison.ts` | **Proposed** | None | Entity comparison (advisory matching, inconclusive on missing, no unverified formulas) |
| **Private Storage Manager**| `src/storage/documentStorageService.ts` | **Proposed** | None (In-memory processing only) | Cloud Storage integration, SHA-256 byte integrity, document versioning |
| **Workflow State Machine**| `src/workflow/applicationStateMachine.ts` | **Proposed** | None (Simple status flags) | Canonical `ApplicationState` engine with timeouts, locks, and recovery transitions |
| **Officer Adjudication** | `src/officers/officerReviewService.ts` | **Proposed** | None | Department queue management, assigned-officer locks, atomic decisions |
| **Audit Logger** | `src/audit/auditLogger.ts` | **Proposed** | None | Server-controlled, append-only application audit trail in `auditLogs` |
| **Notification Engine** | `src/notifications/notificationService.ts`| **Proposed** | None | Transactional multilingual emails with idempotency controls |

---

## 5. Cloud Firestore Data Architecture & Security Rules

All persistence is managed in Cloud Firestore (`asia-south1`).

### 5.1 Authoritative Security Rules Boundary

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Helper: Authenticated user
    function isAuthenticated() {
      return request.auth != null;
    }

    // Helper: Active officer in assigned department
    function isDepartmentOfficer(deptId) {
      return isAuthenticated()
        && request.auth.token.role == 'officer'
        && request.auth.token.departmentId == deptId;
    }

    // Existing prototype assessments
    match /users/{userId}/assessments/{assessmentId} {
      allow read: if isAuthenticated() && request.auth.uid == userId;
      allow write: if false; // Zero client writes
    }

    // Application records: READ-ONLY where authorized. ZERO client writes.
    match /applications/{applicationId} {
      allow read: if isAuthenticated() && (
        resource.data.citizenUid == request.auth.uid ||
        isDepartmentOfficer(resource.data.departmentId)
      );
      allow write: if false; // All mutations flow through Cloud Functions

      match /timeline/{eventId} {
        allow read: if isAuthenticated() && (
          get(/databases/$(database)/documents/applications/$(applicationId)).data.citizenUid == request.auth.uid ||
          isDepartmentOfficer(get(/databases/$(database)/documents/applications/$(applicationId)).data.departmentId)
        );
        allow write: if false;
      }
    }

    // Department queues: READ-ONLY to department officers. ZERO client writes.
    match /departments/{departmentId}/queues/{applicationId} {
      allow read: if isDepartmentOfficer(departmentId);
      allow write: if false;
    }

    // Audit logs: READ-ONLY to admins. ZERO client writes.
    match /auditLogs/{logId} {
      allow read: if isAuthenticated() && request.auth.token.role == 'admin';
      allow write: if false;
    }

    // Deny all other access
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

### 5.2 Canonical Schemas

#### 5.2.1 `applications/{applicationId}`
```typescript
interface ApplicationRecord {
  applicationId: string; // e.g. "APP-2026-08149"
  serviceId: "passport_service" | "birth_certificate_service" | "vehicle_licence_service";
  internalServiceCode: "INTERNAL-PP-01" | "INTERNAL-BC-01" | "INTERNAL-VL-01";
  departmentId: "department_immigration_emigration" | "department_registrar_general" | "department_motor_traffic";
  citizenUid: string;
  syntheticPersonaId: string; // e.g. "SYN-NIC-001"
  status: ApplicationState;

  // Explainable requirement completion indicators (No unsupported float scores)
  readinessSummary: {
    mandatoryDocumentsComplete: boolean;
    readabilityChecksPassed: boolean;
    crossChecksPassed: boolean;
    blockingIssueCount: number;
    advisoryNoticeCount: number;
    assessedDocumentHashes: string[]; // Content hashes bound to this assessment
    assessedAt: string;
  };

  isReadinessConfirmedByCitizen: boolean;
  assignedOfficerUid: string | null;
  assignedOfficerEmployeeId: string | null;
  reviewLockExpiresAt: FirebaseFirestore.Timestamp | null;

  // Idempotency tracking
  submissionIdempotencyKey: string | null;
  completionIdempotencyKey: string | null;

  submittedAt: FirebaseFirestore.Timestamp | null;
  adjudicatedAt: FirebaseFirestore.Timestamp | null;
  completedAt: FirebaseFirestore.Timestamp | null;
  createdAt: FirebaseFirestore.Timestamp;
  updatedAt: FirebaseFirestore.Timestamp;
}
```

#### 5.2.2 `applications/{applicationId}/documents/{documentId}`
```typescript
interface ApplicationDocumentRecord {
  documentId: string;
  documentType: string; // e.g. "national_identity_card", "birth_certificate"
  version: number; // Document versioning
  storagePath: string; // gs://harimaga-ai-private-docs/...
  sha256Checksum: string; // Byte-level integrity hash (Does NOT prove legal authenticity)
  fileSizeBytes: number;
  mimeType: "image/jpeg" | "image/png";
  sanitizationApplied: boolean;

  // Bound AI extraction result
  extractionResult: {
    detectedDocumentType: "birth_certificate" | "national_identity_card" | "unknown";
    confidence: number | null; // Uncalibrated estimation signal
    isReadable: boolean | null;
    readabilityIssues: string[];
    provider: "gemini" | "mock";
    simulated: boolean;
    boundContentHash: string; // Bound to document sha256Checksum
    extractedAt: string;
  };

  manualVerificationRequired: true;
  uploadedAt: FirebaseFirestore.Timestamp;
}
```

#### 5.2.3 `auditLogs/{logId}`
```typescript
interface AuditLogEntry {
  logId: string;
  timestamp: FirebaseFirestore.Timestamp;
  actorUid: string;
  actorRole: "citizen" | "officer" | "admin" | "system";
  actorDepartment: string | null;
  action:
    | "APPLICATION_SUBMITTED"
    | "DOCUMENT_ANALYZED"
    | "OFFICER_CLAIMED_LOCK"
    | "OFFICER_LOCK_EXPIRED"
    | "CORRECTION_REQUESTED"
    | "CORRECTIONS_RESUBMITTED"
    | "OFFICER_ACCEPTED"
    | "OFFICER_REJECTED"
    | "SERVICE_COMPLETED";
  resourceType: "application" | "document" | "queue";
  resourceId: string;
  detailsSummary: string; // Minimal summary (Zero unnecessary PII)
}
```

---

## 6. Canonical Application Lifecycle State Machine

The workflow lifecycle is governed by a single canonical `ApplicationState` enum across all services.

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Citizen creates draft application
    DRAFT --> DOCUMENTS_UPLOADED : Citizen uploads synthetic documents
    DOCUMENTS_UPLOADED --> AI_ANALYSIS_IN_PROGRESS : Backend invokes Gemini / Sharp

    AI_ANALYSIS_IN_PROGRESS --> AI_ANALYSIS_FAILED : Timeout / Provider error
    AI_ANALYSIS_FAILED --> DRAFT : Citizen retries analysis

    AI_ANALYSIS_IN_PROGRESS --> ASSESSMENT_INCOMPLETE : Missing mandatory docs / unreadable
    AI_ANALYSIS_IN_PROGRESS --> ASSESSMENT_NEEDS_REVIEW : Legible, advisory notices present
    AI_ANALYSIS_IN_PROGRESS --> ASSESSMENT_READY : All requirements satisfied

    ASSESSMENT_INCOMPLETE --> DRAFT : Citizen updates / replaces document
    ASSESSMENT_NEEDS_REVIEW --> DRAFT : Citizen updates document
    ASSESSMENT_NEEDS_REVIEW --> CITIZEN_CONFIRMED : Citizen reviews notices & confirms
    ASSESSMENT_READY --> CITIZEN_CONFIRMED : Citizen confirms readiness

    CITIZEN_CONFIRMED --> SUBMITTED_TO_DEPARTMENT : Atomic submission (Idempotent, docs locked)

    SUBMITTED_TO_DEPARTMENT --> UNDER_OFFICER_REVIEW : Assigned officer claims lock (30m TTL)
    UNDER_OFFICER_REVIEW --> SUBMITTED_TO_DEPARTMENT : Lock expired without decision (Recovery)

    UNDER_OFFICER_REVIEW --> ACTION_REQUIRED_BY_CITIZEN : Assigned officer requests correction
    ACTION_REQUIRED_BY_CITIZEN --> CORRECTIONS_RESUBMITTED : Citizen uploads corrected document
    CORRECTIONS_RESUBMITTED --> UNDER_OFFICER_REVIEW : Re-enters review queue

    UNDER_OFFICER_REVIEW --> REJECTED : Assigned officer rejection (Statutory reasons)
    UNDER_OFFICER_REVIEW --> ACCEPTED_FOR_PROCESSING : Assigned officer acceptance

    ACCEPTED_FOR_PROCESSING --> GOVERNMENT_PROCESSING : Simulated back-office processing
    GOVERNMENT_PROCESSING --> OFFICER_COMPLETED : Assigned officer marks complete

    OFFICER_COMPLETED --> DELIVERED_OR_READY : Delivery / Collection notification issued
    DELIVERED_OR_READY --> [*]
    REJECTED --> [*]
```

### 6.1 Canonical `ApplicationState` Enum

```typescript
export type ApplicationState =
  | "DRAFT"
  | "DOCUMENTS_UPLOADED"
  | "AI_ANALYSIS_IN_PROGRESS"
  | "AI_ANALYSIS_FAILED"
  | "ASSESSMENT_INCOMPLETE"
  | "ASSESSMENT_NEEDS_REVIEW"
  | "ASSESSMENT_READY"
  | "CITIZEN_CONFIRMED"
  | "SUBMITTED_TO_DEPARTMENT"
  | "UNDER_OFFICER_REVIEW"
  | "ACTION_REQUIRED_BY_CITIZEN"
  | "CORRECTIONS_RESUBMITTED"
  | "ACCEPTED_FOR_PROCESSING"
  | "REJECTED"
  | "GOVERNMENT_PROCESSING"
  | "OFFICER_COMPLETED"
  | "DELIVERED_OR_READY";
```

### 6.2 State Transition Guards & Invariants

1. **Recovery from AI Timeout / Failure:** If Gemini times out or fails schema validation, state transitions to `AI_ANALYSIS_FAILED`. The citizen can trigger a clean retry without losing existing uploaded files.
2. **Document Version Invalidation:** Replacing or uploading a new version of a document in `ASSESSMENT_INCOMPLETE`, `ASSESSMENT_NEEDS_REVIEW`, or `ACTION_REQUIRED_BY_CITIZEN` automatically invalidates previous readiness assessments.
3. **Submission Idempotency:** The callable `submitApplication` checks `submissionIdempotencyKey`. If a duplicate request arrives, it returns the existing submission record without creating duplicate queue entries.
4. **Assigned Review Lock Expiration:** Review locks are granted with a 30-minute timestamp (`reviewLockExpiresAt`). If the officer does not record a decision within 30 minutes, any officer query or scheduled cleaner resets the state to `SUBMITTED_TO_DEPARTMENT`, freeing the application for other officers.
5. **Assigned Officer Authorization Invariant:** Adjudication (`ACCEPTED_FOR_PROCESSING`, `REJECTED`, `ACTION_REQUIRED_BY_CITIZEN`) and service completion (`OFFICER_COMPLETED`) require:
   - `request.auth.uid == application.assignedOfficerUid`
   - `request.auth.token.departmentId == application.departmentId`
   - Active officer verification in `officers/{uid}`.
6. **Strict Prohibition on AI Adjudication:** AI extraction and readiness calculations **can never** transition an application into `ACCEPTED_FOR_PROCESSING`, `REJECTED`, or `OFFICER_COMPLETED`.

---

## 7. Proposed API Contracts (HTTPS Callable Functions)

Communication between the responsive web client and backend Cloud Functions occurs strictly via HTTPS Callable Functions.

### 7.1 Existing Implemented Contracts

#### `verifyBackendAccess`
- **Request:** `{}`
- **Response:** `{ authenticated: true, uid: string, service: "HARIMAGA AI" }`

#### `createAssessment`
- **Request:** `{ applicationType: "new_passport", hasBirthCertificate: boolean, hasNationalIdentityCard: boolean }`
- **Response:** `{ assessmentId: string, status: "incomplete" | "needs_review", missingDocuments: string[], manualVerificationRequired: true, rulesVersion: "prototype-v1" }`

---

### 7.2 Proposed Upcoming Contracts

#### 7.2.1 `uploadDocumentEnvelope`
- **Caller:** Citizen (`role: "citizen"`)
- **Request:**
  ```typescript
  interface UploadDocumentRequest {
    applicationId: string;
    documentType: "national_identity_card" | "birth_certificate" | "vehicle_registration" | "studio_photo" | "medical_certificate";
    mimeType: "image/jpeg" | "image/png";
    contentBase64: string;
  }
  ```
- **Response:**
  ```typescript
  interface UploadDocumentResponse {
    documentId: string;
    version: number;
    fileSizeBytes: number;
    sha256Checksum: string;
    sanitized: boolean;
    status: "uploaded";
    uploadedAt: string;
  }
  ```

#### 7.2.2 `analyzeDocumentWithGemini`
- **Caller:** Citizen (`role: "citizen"`)
- **Scope (Phase 9 Contract Exactly):**
  ```typescript
  interface AnalyzeDocumentRequest {
    applicationId: string;
    documentId: string;
  }

  interface AnalyzeDocumentResponse {
    documentId: string;
    detectedDocumentType: "birth_certificate" | "national_identity_card" | "unknown";
    confidence: number | null; // Uncalibrated estimation signal
    isReadable: boolean | null;
    readabilityIssues: string[];
    isTypeMatch: boolean | null;
    status: "needs_review" | "unreadable";
    manualVerificationRequired: true;
    disclaimer: string;
    extractedAt: string;
  }
  ```

#### 7.2.3 `getServiceReadinessAssessment`
- **Caller:** Citizen (`role: "citizen"`)
- **Response Structure (Explainable Indicators):**
  ```typescript
  interface ServiceReadinessResponse {
    applicationId: string;
    serviceId: "passport_service" | "birth_certificate_service" | "vehicle_licence_service";
    status: "ASSESSMENT_INCOMPLETE" | "ASSESSMENT_NEEDS_REVIEW" | "ASSESSMENT_READY";
    indicators: {
      mandatoryDocumentsComplete: boolean;
      readabilityChecksPassed: boolean;
      crossChecksPassed: boolean;
    };
    missingMandatoryDocuments: string[];
    blockingIssues: Array<{ code: string; message: TrilingualText }>;
    advisoryNotices: Array<{ code: string; message: TrilingualText }>;
    canSubmit: boolean;
    manualVerificationRequired: true;
    disclaimer: string;
  }
  ```

#### 7.2.4 `submitApplication`
- **Caller:** Citizen (`role: "citizen"`)
- **Request:**
  ```typescript
  interface SubmitApplicationRequest {
    applicationId: string;
    citizenConfirmation: true;
    idempotencyKey: string;
  }
  ```
- **Response:**
  ```typescript
  interface SubmitApplicationResponse {
    applicationId: string;
    referenceNumber: string; // e.g. "APP-2026-09142"
    status: "SUBMITTED_TO_DEPARTMENT";
    departmentAssigned: string;
    submittedAt: string;
  }
  ```

#### 7.2.5 `claimApplicationForReview`
- **Caller:** Officer (`role: "officer"`, verified active)
- **Request:** `{ applicationId: string }`
- **Response:**
  ```typescript
  interface ClaimApplicationResponse {
    applicationId: string;
    status: "UNDER_OFFICER_REVIEW";
    assignedOfficerUid: string;
    reviewLockExpiresAt: string; // ISO 8601 (30 minutes TTL)
  }
  ```

#### 7.2.6 `recordOfficerDecision`
- **Caller:** Assigned Officer (`role: "officer"`, holding active lock)
- **Request:**
  ```typescript
  interface OfficerDecisionRequest {
    applicationId: string;
    decision: "accept" | "reject" | "request_correction";
    correctionNotes?: {
      targetDocumentType: string;
      instructionEn: string;
      instructionSi: string;
      instructionTa: string;
    };
    decisionReason: string;
  }
  ```
- **Response:**
  ```typescript
  interface OfficerDecisionResponse {
    applicationId: string;
    decision: "accept" | "reject" | "request_correction";
    newStatus: ApplicationState;
    adjudicatedAt: string;
  }
  ```

---

## 8. AI Provider Architecture (Phase 9 Gemini Integration)

The Gemini multimodal integration in Phase 9 operates strictly within the zero-trust decoupled architecture established in Phase 8.

```
┌────────────────────────────────────────────────────────┐
│     Sanitized JPEG Buffer (Sharp Sandbox Output)       │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│  GeminiDocumentExtractionProvider (Google Gen AI SDK)  │
│  - Configurable GEMINI_MODEL setting                   │
│  - Local .env.local / Prod Cloud Secret Manager        │
│  - Bounded Execution Timeout (15–30s)                  │
│  - Zero External Tools Passed to Model                 │
│  - Strict JSON Schema: responseSchema Enforcement      │
└──────────────────────────┬─────────────────────────────┘
                           │ Promise<unknown>
                           ▼
┌────────────────────────────────────────────────────────┐
│  Strict Runtime Schema Validator (aiResponseValidation)│
│  - Own-properties check (prototype pollution guard)    │
│  - Zero free-text response acceptance                  │
│  - Enum allowlists & finite confidence bounds [0, 1]   │
└──────────────────────────┬─────────────────────────────┘
                           │ Validated Payload
                           ▼
┌────────────────────────────────────────────────────────┐
│  DocumentExtractionService (Trusted Domain Assembly)   │
│  - Comparison with client-declared type                │
│  - Binding result to document version and content hash │
│  - manualVerificationRequired: true (Invariant)        │
└────────────────────────────────────────────────────────┘
```

### 8.1 Operational & Security Rules for Gemini Provider
1. **Configurable Model Setting:** The model identifier is configured via `GEMINI_MODEL` (e.g. via environment variable). Supported model and SDK versions will be verified during Phase 9 implementation.
2. **Phase 9 Contract Invariant:** The extraction payload retains **exactly** four fields:
   - `detectedDocumentType`: `"birth_certificate" | "national_identity_card" | "unknown"`
   - `confidence`: `number | null` (uncalibrated estimation signal)
   - `isReadable`: `boolean | null`
   - `readabilityIssues`: `ReadabilityIssue[]`
3. **No Field Extraction in Phase 9:** Identity-field extraction and additional classifications belong to later phases.
4. **No External Tools:** The Gemini API call passes **zero tools** (no Google Search, no code interpreter).
5. **Zero Silent Fallback:** In production mode, if the Gemini API times out or fails schema validation, the system throws a sanitized `HttpsError("internal", ...)`. **It never silently falls back to mock responses.**
6. **Confidence Uncalibrated Notice:** The returned confidence score is treated as an advisory estimation signal, **not calibrated probability or official authenticity proof**.

---

## 9. Advisory Cross-Document Comparison Engine

The cross-document comparison engine detects discrepancies between synthetic documents to assist citizen preparation and officer review.

### 9.1 Evidentiary & Comparison Rules
1. **No Unverified Conversion Formulas:** Unverified conversion algorithms (such as algorithmic mapping between 9-digit NICs and 12-digit NICs) are excluded until officially verified by the research team.
2. **Inconclusive on Missing / Ambiguous Fields:** If a field cannot be read or is missing from a document, the comparison result is strictly classified as **inconclusive**, **never as a confirmed mismatch**.
3. **Fuzzy Name Similarity is Purely Advisory:** Transliteration variations evaluated via string similarity are advisory alerts for officer inspection. **Fuzzy similarity must not independently establish identity or cause application rejection.**
4. **Explicit Synthetic Identifiers:** Synthetic personas use explicitly artificial identifiers (e.g. `SYN-NIC-001`, `SYN-BC-1001`) that cannot be confused with real Sri Lankan identity numbers.
5. **Data Minimization:** Extracted PII is not duplicated into comparison collections; only status codes, match indicators, and discrepancy tags are stored.

---

## 10. Secure Document Handling & Private Cloud Storage

```
[ Citizen Web Client ]
         │ Base64 Payload (< 5 MiB)
         ▼
[ Ingestion & Magic-Byte Filter ]
         │ Raw Binary Buffer
         ▼
[ Sharp / libvips Memory Sandbox ]
         │ Stripped & Normalized JPEG Buffer (sRGB, 90 Quality)
         ├────────────────────────────────────────┐
         │                                        │
         ▼                                        ▼
[ Gemini Multimodal API ]        [ Firebase Private Storage Bucket ]
  (Transient Analysis)             gs://harimaga-ai-private-docs/
                                     citizens/{uid}/apps/{appId}/docs/
                                     ├── SHA-256 byte-integrity hash
                                     ├── Document versioning (_v1, _v2)
                                     └── Zero direct client access
                                                  │
                                                  ▼
                                     [ Officer View Request ]
                                                  │
                                     [ Authenticated Backend Stream /
                                       Temporary Bearer Signed URL ]
```

### Storage Security Controls
1. **Zero Client Direct Access:** Storage security rules deny all direct client reads and writes (`allow read, write: if false`). All storage operations are performed by Cloud Functions using the Firebase Admin SDK.
2. **Metadata Removal & Visible Information Notice:**
   Sharp memory sanitization strips digital metadata (EXIF, IPTC, XMP). **However, digital metadata removal does not redact or remove visible personal information printed on the document image and does not constitute anonymization.** For this reason, real citizen documents are prohibited; **synthetic documents only** are permitted.
3. **Cryptographic Content Integrity vs. Legal Authenticity:**
   SHA-256 hashes establish cryptographic integrity and tamper evidence of the stored byte stream. **SHA-256 hashes do not establish official government authenticity of the document.**
4. **Bearer Credential Warning for Signed URLs:**
   Signed URLs are temporary bearer credentials (accessible by anyone possessing the URL during its 15-minute TTL). Authenticated backend-mediated document delivery (streaming image bytes through an authorized Cloud Function) is preferred for sensitive officer reviews.
5. **Automated Lifecycle Purge:** Synthetic demonstration buckets auto-purge files after 30 days.

---

## 11. Transactional Notification Architecture

The notification engine provides multilingual alerts upon critical status changes (e.g. submission confirmation, correction requests, and completion).

- **Zero-PII Notification Payloads:** Emails contain only application reference numbers, status summaries, and deep links. Citizen names, identity numbers, and document images are **never** transmitted across unencrypted email.
- **Idempotency Controls:** To prevent duplicate notifications on network retries, notification dispatches record an idempotency key in the application timeline record.
- **Multilingual Templating:** Notifications render dynamically in Sinhala, Tamil, or English based on user preference.

---

## 12. Server-Controlled Audit Logging

To guarantee administrative accountability, critical workflow events produce an append-only audit record in the `auditLogs` collection.

- **Server-Controlled & Append-Only:** Audit records are written exclusively by authorized Cloud Functions using the Firebase Admin SDK. Client SDKs have zero write access.
- **Atomic Operations:** Application status changes and corresponding audit records are committed **atomically within the same Firestore transaction**.
- **No Absolute Cryptographic Proof Claim:** Audit records are described as server-controlled and append-only at the application level. Absolute cryptographic non-repudiation or hardware tamper-proofing is not claimed.
- **Data Minimization:** Audit records store event action codes, actor UIDs, timestamps, and target resource IDs; extracted PII is not duplicated in audit logs.

---

## 13. Competition Demonstration Boundaries (AI Kasthiram 2026)

For AI Kasthiram 2026, demonstration boundaries are clearly maintained:

| Component | Demonstration Nature | Operational Detail |
|---|---|---|
| **Cloud Functions v2 & Runtime** | **Real** | Executing live TypeScript backend in Node.js 24 on Firebase Emulators / Cloud |
| **Firestore Database & Security**| **Real** | Authoritative Firestore security rules and atomic transactions |
| **Sharp Memory Sanitization** | **Real** | Real-time C++ libvips image decoding, metadata stripping, and pixel capping |
| **Gemini Multimodal AI** | **Real** | Real Google Gen AI SDK API calls using configurable `GEMINI_MODEL` |
| **Document Fixtures** | **Simulated / Synthetic** | 100% fictional test documents with explicit demonstration watermarks |
| **Government Departments** | **Simulated** | Simulated queues for DIE, RGD, and DMT counters |
| **Government Officers** | **Simulated** | Test officer accounts provisioned with department-scoped custom claims |
| **Statutory Eligibility Rules** | **Research Placeholders**| Structured configuration schemas pending formal research team gazette sign-off |

---

## 14. Comprehensive Architecture & Workflow Diagrams

### 14.1 End-to-End Civic Service Orchestration Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Citizen as Citizen (Web Browser)
    participant Gateway as Cloud Functions Gateway
    participant Sanitizer as Sharp Memory Sanitizer
    participant Storage as Private Cloud Storage
    participant Gemini as Gemini Multimodal API
    participant DB as Cloud Firestore
    actor Officer as Government Officer (Counter Portal)

    Citizen->>Gateway: uploadDocumentEnvelope(docType, base64)
    Gateway->>Sanitizer: sanitizeDocumentImage(buffer)
    Sanitizer-->>Gateway: sanitizedJpegBuffer
    Gateway->>Storage: Store private object (Version & SHA-256 hash)
    Gateway-->>Citizen: Document uploaded & version recorded

    Citizen->>Gateway: analyzeDocumentWithGemini(appId, docId)
    Gateway->>Gemini: Multimodal prompt (GEMINI_MODEL, sanitizedJpeg)
    Gemini-->>Gateway: Raw JSON payload (Promise<unknown>)
    Gateway->>Gateway: validateAiExtractionPayload(raw)
    Gateway->>DB: Store extraction result bound to content hash
    Gateway-->>Citizen: Classification & readability signals

    Citizen->>Gateway: getServiceReadinessAssessment(appId)
    Gateway->>Gateway: Evaluate explainable requirement indicators
    Gateway-->>Citizen: Readiness report (Indicators & blocking issues)

    Citizen->>Gateway: submitApplication(appId, confirmed: true, idempotencyKey)
    Gateway->>DB: Atomic transaction (Lock docs, set SUBMITTED, write audit)
    Gateway-->>Citizen: Reference Number (e.g. APP-2026-09142)

    Officer->>Gateway: claimApplicationForReview(appId)
    Gateway->>DB: Verify active officer; set lock with 30m TTL
    DB-->>Officer: Review lock granted (UNDER_OFFICER_REVIEW)

    Officer->>Gateway: requestDocumentStream(appId, docId)
    Gateway->>Storage: Verify assigned lock; retrieve private byte stream
    Storage-->>Gateway: Sanitized image buffer
    Gateway-->>Officer: Authenticated document view

    Officer->>Gateway: recordOfficerDecision(appId, decision: ACCEPT)
    Gateway->>DB: Atomic transaction (Verify assigned lock, set ACCEPTED, write audit)
    Gateway-->>Citizen: Live Firestore listener notification (Officer Accepted)

    Officer->>Gateway: completeApplicationService(appId)
    Gateway->>DB: Atomic transaction (Verify assigned lock, set COMPLETED, write audit)
    Gateway-->>Citizen: Service Completed Notification
```

### 14.2 Document Ingestion, Sanitization & Extraction Pipeline

```mermaid
flowchart TD
    Client["Client Base64 Document Payload"] --> ReqVal["documentRequestValidation.ts\n(Allowlist check, Base64 validation)"]
    ReqVal --> BinVal["documentValidation.ts\n(Magic-byte verification, 5 MiB ceiling)"]
    BinVal --> Sharp["imageSanitization.ts\n(Sharp & libvips Decompression)"]

    subgraph SharpSandbox["Sharp Memory Isolation Sandbox"]
        Sharp --> Decomp["Decode with pixel bound (max 16M px)"]
        Decomp --> DimCheck["Dimension bound check (max 6,000 px)"]
        DimCheck --> StripMeta["Strip EXIF, IPTC & XMP digital metadata\n(Note: Does NOT anonymize visible PII)"]
        StripMeta --> Flatten["Flatten alpha channel onto white background"]
        Flatten --> Reencode["Re-encode to sRGB JPEG (Quality 90)"]
    end

    Reencode --> ProviderRouter{"Extraction Provider Mode"}
    ProviderRouter -->|Phase 8 (Active)| MockProv["MockDocumentExtractionProvider\n(Deterministic 12 test scenarios)"]
    ProviderRouter -->|Phase 9 (Upcoming)| GeminiProv["GeminiDocumentExtractionProvider\n(Configurable GEMINI_MODEL setting)"]

    MockProv --> RuntimeVal["aiResponseValidation.ts\n(Strict Runtime Schema Validator)"]
    GeminiProv --> RuntimeVal

    subgraph RuntimeValidator["Runtime Schema Validator"]
        RuntimeVal --> PlainJson["Plain JSON Object check"]
        PlainJson --> OwnProps["Own Properties only (no prototype pollution)"]
        OwnProps --> NoFreeText["Zero free-text fields allowed"]
        NoFreeText --> EnumCheck["Phase 9 Enums: birth_cert, nic, unknown\nUncalibrated confidence bounds [0, 1]"]
    end

    RuntimeVal --> DomainService["documentExtractionService.ts\n(Trusted Domain Result Assembly)"]
    DomainService --> DomainOut["Trusted DocumentExtractionResult\n(Bound to Content Hash & Version;\nmanualVerificationRequired = true)"]
```
