# HARIMAGA AI — Government Service Catalog & Specification

**Project:** HARIMAGA AI (හරිMaga / அரிமகா) — Multilingual AI-Powered Government Service Orchestration Platform
**Target Competition:** AI Kasthiram 2026 (Submission Deadline: December 10, 2026)
**Document Classification:** Service Catalog, Requirement Specification & Architectural Boundary
**Document Version:** 1.1.0 (Post-Review Revisions Applied)
**Status:** Architectural Baseline — All Requirements Marked as Research Placeholders
**Target Directory:** `Backend/docs/service-catalog.md`

---

## 1. Scope, Purpose & Governance Principles

This document formally establishes the service boundary, administrative taxonomy, document requirements, and configuration architecture for HARIMAGA AI.

### 1.1 Fixed Competition Scope (Exactly Three Government Services)

To ensure depth of engineering, rigorous security, and complete verification for AI Kasthiram 2026, the application scope is strictly bounded to **three government services**:

1. **Passport Application Service** (`passport_service`)
2. **Birth Certificate Service** (`birth_certificate_service`)
3. **Vehicle Licence Service** (`vehicle_licence_service`)

> [!IMPORTANT]
> **No Additional Services Permitted:** Introducing additional civic services (such as National Identity Card issuance, Marriage Registration, Pension Application, or Visa Extensions) is strictly prohibited for the competition demonstration. The backend and frontend must focus exclusively on executing these three workflows to perfection.

### 1.2 Non-Fabrication Principle for Government Requirements

In software engineering for public administration, technical architects and developers must not invent, guess, or fabricate official government eligibility rules, documentary prerequisites, fees, or statutory procedures.

- **Current Prototype State:** The existing codebase operates with preliminary, prototype-level document flags (`hasBirthCertificate`, `hasNationalIdentityCard`) labeled as `rulesVersion: "prototype-v1"`.
- **Statutory Verification Mandate:** All official application categories, eligibility criteria, required documents, acceptable supporting affidavits, form numbers, statutory act references, and issuing authority rules must be formally researched and verified by the designated team research group using authentic statutory instruments, ministerial gazettes, and official circulars before being promoted to production rules.
- **Research Placeholders:** All statutory references, acts, form codes, eligibility conditions, and processing timelines cited in this catalog are **unverified research placeholders** provided solely to structure the configuration schema. They are **not confirmed facts**.
- **Internal Identifiers:** All alphanumeric service codes (e.g., `INTERNAL-PP-01`, `INTERNAL-BC-01`, `INTERNAL-VL-01`) are **internal project identifiers**, not official government service codes.

---

## 2. Unresolved Service Terminology: Driving Licence vs. Vehicle Revenue Licence

A critical architectural and domain discrepancy has been identified between the committed frontend artifacts and the competition service description.

### 2.1 The Discrepancy

- The committed frontend repository contains a complete UI guide titled:
  `Frontend/Drivinglicencepage.html` (`Sri Lankan Driving License Application Guide`).
- The project requirement defines the third service as:
  `Vehicle licence service`.

In the legal and administrative framework of Sri Lanka, a **Driving Licence** and an **Annual Vehicle Revenue Licence** are fundamentally distinct public services governed by different statutory regulations, issuing bodies, and procedural steps.

### 2.2 Domain Comparison

| Dimension | Option A: Driving Licence Service (Candidate) | Option B: Vehicle Revenue Licence Service (Candidate) |
|---|---|---|
| **Local Terms** | **රියදුරු බලපත්‍රය** / **சாரதி அனுமதிப்பத்திரம்** | **වාහන ආදායම් බලපත්‍රය** / **வருமான வரி அனுமதிப்பத்திரம்** |
| **Governing Authority (Candidate)** | Department of Motor Traffic (DMT / RMV) | Provincial Departments of Motor Traffic |
| **Statutory Subject** | **The Individual Citizen** (authorization to operate specified classes of motor vehicles) | **The Motor Vehicle** (annual road tax disc and certification of roadworthiness) |
| **Candidate Form Placeholders** | Form MTA 6, NTMI Medical Certificate, Written/Practical Test Records (*Unverified Research Placeholders*) | Vehicle Registration Certificate (CR), Emission Test Certificate (VET), Insurance Certificate (*Unverified Research Placeholders*) |
| **Workflow Specifics** | Requires physical/biometric aptitude, eye examination, written law exam, practical driving trial. | Purely documentary and financial verification; highly suitable for full electronic processing. |

### 2.3 Status: Unresolved Pending Team Confirmation

> [!WARNING]
> **No Dual Support During Competition:** The proposal to support both transport services simultaneously during the competition has been **rejected**. HARIMAGA AI will support **exactly one** transport service.
>
> The decision between Option A (Driving Licence) and Option B (Vehicle Revenue Licence) remains **unresolved** until the team and research group formally confirm which service is intended for AI Kasthiram 2026.
>
> Once confirmed:
> - If Option A is selected: The service identifier `vehicle_licence_service` will be finalized for driving licence procedures, aligning with `Frontend/Drivinglicencepage.html`.
> - If Option B is selected: `vehicle_licence_service` will be finalized for vehicle revenue licensing, and `Frontend/Drivinglicencepage.html` must be updated accordingly.

---

## 3. Service Identifiers & Administrative Taxonomy

The three services are indexed with standardized internal project identifiers conforming to the naming convention:
`INTERNAL-{SERVICE_ACRONYM}-{VERSION_CODE}`

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                 HARIMAGA AI SERVICE REGISTRY (PROJECT IDENTIFIERS)          │
├──────────────────────────┬──────────────────────────┬───────────────────────┤
│ 1. PASSPORT APPLICATION  │ 2. BIRTH CERTIFICATE     │ 3. VEHICLE LICENCE    │
│ INTERNAL-PP-01           │ INTERNAL-BC-01           │ INTERNAL-VL-01        │
│ Dept. Immigration &      │ Registrar General's      │ Dept. Motor Traffic   │
│ Emigration (DIE)         │ Department (RGD)         │ (DMT / Provincial)    │
└──────────────────────────┴──────────────────────────┴───────────────────────┘
```

### 3.1 Service 1: Passport Application Service

- **Canonical Identifier:** `passport_service`
- **Internal Project Identifier:** `INTERNAL-PP-01` (*Not an official government service code*)
- **Governing Department Identifier:** `department_immigration_emigration`
- **Target Beneficiary:** Citizen applicant
- **Application Categories (*Research Placeholders*):**
  - Category A: *New Ordinary Passport (All Countries)* — Adult first-time application.
  - Category B: *Renewal / Re-issue upon Expiry*.
- **Processing Timeframes (*Research Placeholders*):**
  - Urgent (One-Day): Same-day counter processing (*Simulated*).
  - Normal Service: 10–14 working days (*Simulated*).

### 3.2 Service 2: Birth Certificate Service

- **Canonical Identifier:** `birth_certificate_service`
- **Internal Project Identifier:** `INTERNAL-BC-01` (*Not an official government service code*)
- **Governing Department Identifier:** `department_registrar_general`
- **Target Beneficiary:** Citizen applicant or parent/guardian
- **Application Categories (*Research Placeholders*):**
  - Category A: *Certified Copy of Existing Birth Certificate*.
  - Category B: *Historical Record Search*.
- **Processing Timeframes (*Research Placeholders*):**
  - Certified Copy Issue: Same-day / 2–5 working days (*Simulated*).

### 3.3 Service 3: Vehicle Licence Service (*Pending Confirmation*)

- **Canonical Identifier:** `vehicle_licence_service`
- **Internal Project Identifier:** `INTERNAL-VL-01` (*Not an official government service code*)
- **Governing Department Identifier:** `department_motor_traffic`
- **Target Beneficiary:** Registered vehicle owner or driving licence applicant (*Pending team decision*)
- **Application Categories (*Research Placeholders*):**
  - Candidate Track 1 (If Vehicle Revenue Licence): Annual Revenue Licence Renewal.
  - Candidate Track 2 (If Driving Licence): New Light Vehicle Licence / Renewal.

---

## 4. Service-Specific Configuration Architecture

To ensure separation of concerns, the backend implements a declarative configuration schema. All service requirements, document checklists, and cross-comparison rules are maintained in type-safe configuration structures.

### 4.1 TypeScript Configuration Schema

```typescript
export type ServiceId =
  | "passport_service"
  | "birth_certificate_service"
  | "vehicle_licence_service";

export type DepartmentId =
  | "department_immigration_emigration"
  | "department_registrar_general"
  | "department_motor_traffic";

export type VerificationStatus =
  | "unverified_prototype"
  | "verified_statutory";

export interface TrilingualText {
  readonly en: string;
  readonly si: string;
  readonly ta: string;
}

export interface DocumentRequirement {
  readonly documentTypeId: string;
  readonly isMandatory: boolean;
  readonly title: TrilingualText;
  readonly description: TrilingualText;
  readonly allowedMimeTypes: readonly ("image/jpeg" | "image/png")[];
  readonly maxSizeBytes: number; // e.g. 5,242,880 (5 MiB)
  readonly requiresSharpSanitization: boolean;
  readonly expectedFieldsToExtract: readonly string[];
}

export interface CrossValidationRule {
  readonly ruleId: string;
  readonly sourceDocument: string;
  readonly targetDocument: string;
  readonly sourceField: string;
  readonly targetField: string;
  readonly matchType: "exact" | "normalized_date" | "fuzzy_string" | "inconclusive_on_missing";
  readonly severity: "blocking" | "advisory";
  readonly discrepancyMessage: TrilingualText;
}

export interface ServiceDefinition {
  readonly serviceId: ServiceId;
  readonly internalServiceCode: string; // e.g. "INTERNAL-PP-01"
  readonly departmentId: DepartmentId;
  readonly verificationStatus: VerificationStatus;
  readonly title: TrilingualText;
  readonly description: TrilingualText;
  readonly statutoryActPlaceholder: string; // Research placeholder
  readonly estimatedProcessingDaysPlaceholder: number; // Research placeholder
  readonly supportedCategories: readonly string[];
  readonly documentRequirements: readonly DocumentRequirement[];
  readonly crossValidationRules: readonly CrossValidationRule[];
}
```

### 4.2 Candidate Document Requirements by Service (*All Research Placeholders*)

#### 4.2.1 Passport Service (`passport_service` / `INTERNAL-PP-01`)
*Status: `unverified_prototype` — All Items Are Research Placeholders*

| Document Identifier | Candidate Title (Trilingual Placeholder) | Mandatory? | Candidate Extraction Fields | Purpose in Verification |
|---|---|---|---|---|
| `national_identity_card` | National Identity Card / ජාතික හැඳුනුම්පත / தேசிய அடையாள அட்டை | **Yes** | `fullName`, `syntheticId`, `dateOfBirth` | Anchor identity document for citizenship and age verification |
| `birth_certificate` | Birth Certificate / උප්පැන්න සහතිකය / பிறப்புச் சான்றிதழ் | **Yes** | `fullName`, `dateOfBirth`, `registrationNumber` | Confirms citizenship by descent and authentic date of birth |
| `studio_photo_acknowledgement` | Photo Receipt / ඡායාරූප රිසිට්පත / புகைப்பட பற்றுச்சீட்டு | Optional | `receiptNumber`, `captureDate` | Biometric photo confirmation placeholder |

#### 4.2.2 Birth Certificate Service (`birth_certificate_service` / `INTERNAL-BC-01`)
*Status: `unverified_prototype` — All Items Are Research Placeholders*

| Document Identifier | Candidate Title (Trilingual Placeholder) | Mandatory? | Candidate Extraction Fields | Purpose in Verification |
|---|---|---|---|---|
| `applicant_identity_card` | Applicant NIC / අයදුම්කරුගේ හැඳුනුම්පත / அடையாள அட்டை | **Yes** | `fullName`, `syntheticId` | Verifies legitimate applicant identity |
| `hospital_birth_declaration` | Notice of Birth / රෝහල් උපත් ප්‍රකාශනය / பிறப்பு அறிவிப்பு | Conditional | `childName`, `dateOfBirth`, `placeOfBirth` | Candidate medical record placeholder |

#### 4.2.3 Vehicle Licence Service (`vehicle_licence_service` / `INTERNAL-VL-01`)
*Status: `unverified_prototype` — Pending Service Resolution*

**Candidate A: If Vehicle Revenue Licence**
- `vehicle_registration_document` (CR Document)
- `vehicle_emission_certificate` (VET Certificate)
- `vehicle_insurance_policy` (Insurance Certificate)

**Candidate B: If Driving Licence (Reflecting `Frontend/Drivinglicencepage.html`)**
- `national_identity_card` (Applicant NIC)
- `ntmi_medical_certificate` (Medical Fitness Form MTA 6 Placeholder)
- `existing_driving_licence` (Existing Licence for Renewal)

---

## 5. Requirement Verification Protocol (Research Team Workflow)

To replace `unverified_prototype` labels with `verified_statutory` certification, the research team must complete a formal verification protocol before December 10, 2026.

```mermaid
flowchart TD
    A["Step 1: Statutory Review & Gazette Inspection"] --> B["Step 2: Department Circular & Operating Procedure Audit"]
    B --> C["Step 3: Document Checklist & Official Form Verification"]
    C --> D["Step 4: Resolve Vehicle Licence vs Driving Licence Discrepancy"]
    D --> E["Step 5: Backend Architect Review of Data Requirements"]
    E --> F["Step 6: Promotion to 'verified_statutory' in Service Registry"]
```

### Protocol Steps

1. **Statutory Instrument Identification:** Locate official Gazettes Extraordinary, acts of Parliament, and formal operating circulars governing the service.
2. **Form Code Verification:** Confirm whether official forms (e.g. Form K-35A, Form B-4, Form MTA 6) are mandatory prerequisites or online-eligible.
3. **Validity Constraints:** Define maximum acceptable document age (e.g., medical certificates or emission certificates).
4. **Discrepancy Resolution:** Deliver formal team decision resolving whether Service 3 is Driving Licence or Vehicle Revenue Licence.
5. **Signed Documentation:** Record verification findings in `Backend/docs/verified-requirements/{serviceId}.md` with full citations.

---

## 6. Cross-Document Comparison Principles & Inconclusive Handling

The cross-document comparison engine is governed by strict evidentiary rules to prevent erroneous assumptions:

1. **No Unverified Conversion Formulas:** Unverified conversion formulas or normalization algorithms (such as algorithmic mapping between old 9-digit NICs and 12-digit NICs) are excluded. Officially verified conversion rules must be established before implementation.
2. **Inconclusive on Missing or Unreadable Fields:** If an entity field is missing, obscured, unreadable, or ambiguous on either document, the comparison result is strictly classified as **inconclusive** (`matchStatus: "inconclusive"`), **never as a confirmed mismatch**.
3. **Fuzzy Name Similarity is Purely Advisory:** Differences in transliteration, name ordering, or spelling variants (evaluated via string similarity metrics) are strictly **advisory**. They highlight items for officer review and **must not independently establish identity or cause application rejection**.
4. **Data Minimization:** Comparison records store status codes, similarity metrics, and discrepancy codes. Extracted PII is not unnecessarily duplicated or persisted across comparison collections.

---

## 7. Synthetic Document Fixture Library & Identifiers

To comply with competition rules and privacy principles, **no real citizen documents or identifiable PII will be processed**.

All fixtures will use explicitly synthetic identifiers that cannot reasonably be confused with actual citizen identity numbers:

| Synthetic Persona | Explicit Synthetic Identifier | Service Scenario | Purpose in Demonstration |
|---|---|---|---|
| **Persona 1: "Kavinda Bandara"** | `SYN-NIC-001` | Passport Service (`INTERNAL-PP-01`) | **Happy Path:** Clean, perfectly legible documents; 100% field match; demonstrates smooth transition to officer acceptance. |
| **Persona 2: "Nimal Perera"** | `SYN-NIC-002` | Birth Certificate Service (`INTERNAL-BC-01`) | **Readability Defect:** Intentionally blurred image with flash glare; triggers AI recommendations for citizen re-upload. |
| **Persona 3: "Fathima Rizvi"** | `SYN-NIC-003` | Passport Service (`INTERNAL-PP-01`) | **Advisory Discrepancy:** Synthetic name variation between NIC and Birth Certificate; tests advisory flag generation without blocking. |
| **Persona 4: "Sinthujan Ramanathan"** | `SYN-NIC-004` | Vehicle Licence Service (`INTERNAL-VL-01`) | **Missing Document:** Incomplete submission lacking candidate mandatory document; demonstrates readiness gating to `ASSESSMENT_INCOMPLETE`. |

> [!NOTE]
> Every synthetic fixture must be visually watermarked with the following permanent overlay:
> `AI KASTHIRAM 2026 — SYNTHETIC TEST FIXTURE — NOT AN OFFICIAL DOCUMENT`

## Phase 11 implemented registry

Updated: 2026-11-25

Configuration version: `prototype-v1`.

Verification status: `unverified_prototype`.

This section records the implemented research
prototype configuration, not statutory government
service requirements.

### Implemented service identities

| Service ID | Internal department ID | Internal code | Availability |
| --- | --- | --- | --- |
| `passport_service` | `department_immigration_emigration` | `INTERNAL-PP-01` | Prototype available |
| `birth_certificate_service` | `department_registrar_general` | `INTERNAL-BC-01` | Prototype available |
| `vehicle_licence_service` | `department_motor_traffic` | `INTERNAL-VL-01` | Pending scope confirmation |

Internal identifiers are project-controlled values.
They are not official government service codes.

The pending transport department mapping is provisional
and cannot be used for operational routing.

### Available prototype categories

| Service ID | Category ID |
| --- | --- |
| `passport_service` | `new_passport` |
| `passport_service` | `passport_renewal` |
| `birth_certificate_service` | `certified_birth_certificate_copy` |
| `birth_certificate_service` | `historical_birth_record_search` |

The transport service has no active categories.

### Prototype document classifications

| Service | Document type ID | Classification |
| --- | --- | --- |
| Passport | `national_identity_card` | Mandatory |
| Passport | `birth_certificate` | Mandatory |
| Passport | `studio_photo_acknowledgement` | Optional |
| Birth certificate | `applicant_identity_card` | Mandatory |
| Birth certificate | `hospital_birth_declaration` | Conditional |

Both categories within each configured service
currently share that service's document definitions.

The classifications are preliminary prototype decisions
and must not be advertised as verified legal requirements.

Conditional requirements remain unresolved until
verified activation conditions are established.

### Document processing metadata

- Accepted MIME types: `image/jpeg`, `image/png`.
- Maximum file size: 5 MiB (5242880 bytes).
- Sharp image sanitization required.
- Statutory maximum document age: not established.
- Statutory issuing authority restrictions: not established.

Additional catalog document identifiers do not establish
support in the existing document ingestion or extraction
pipeline.

### Configured consistency checks

The passport configuration defines two advisory rules:

- Name consistency between identity and birth documents.
- Date-of-birth consistency between those documents.

Missing or unreadable fields must remain inconclusive.
Fuzzy string comparisons must not independently block
or reject an application.

No birth certificate cross-document rules have been
introduced without adequate requirements evidence.

The configured rules are not executed by the current
requirements evaluation endpoint.

### Transport scope restriction

Driving licence and vehicle revenue licence scope
remains unresolved.

The pending service is discoverable only as an unavailable
catalog entry. It has no operational document requirements
or supported department routing.

Transport activation requires explicit scope confirmation
and reviewed requirements before implementation.

### Localization and verification

Service, category and document metadata are provided
in English, Sinhala and Tamil.

Identifiers remain stable across language selections.

All prototype service disclaimers must remain visible.

Statutory source verification, translation review and
authorized human review remain required.

See [Service Registry API](service-registry-api.md)
for the implemented frontend integration contract.
