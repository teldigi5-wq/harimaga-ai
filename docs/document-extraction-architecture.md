
# HARIMAGA AI — Document Extraction Provider Architecture

## 1. Overview and Purpose

HARIMAGA AI is an inclusive, multilingual AI-powered government service assistant designed for Sri Lankan citizens, with an initial MVP focusing on passport application preparation.

This document specifies the secure document extraction provider architecture implemented in the backend. The architecture decouples client-facing document validation and image sanitization from AI-powered classification and readability assessment. It establishes a strict, defense-in-depth boundary that currently executes a deterministic mock provider, while laying the architectural groundwork for future Gemini multimodal AI integration without requiring backend rewrites.

During this prototype phase, **only synthetic document fixtures are permitted**. No real citizen documents are used or processed.

---

## 2. Multi-Stage Ingestion and Extraction Pipeline

To mitigate security risks, limit resource consumption, and enforce data minimization, document processing follows a strictly ordered, multi-stage pipeline:

```
[ Client Document Request ]
            │
            ▼
┌────────────────────────────────────────────────────────┐
│ 1. Request Validation (documentRequestValidation.ts)   │
│    - Strict field allowlist (reject unexpected keys)   │
│    - Canonical Base64 validation (no padding flaws)    │
│    - Size limit enforcement (<= 5 MB payload bound)    │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 2. Binary & Magic Byte Validation (documentValidation) │
│    - Binary buffer type checking                       │
│    - Magic byte signatures (JPEG: FF D8 FF, PNG: 89 50)│
│    - Maximum byte size limit (5,242,880 bytes)         │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 3. Image Sanitization & Normalization (Sharp)          │
│    - Sharp decoding with pixel bound (max 16M pixels)  │
│    - Dimension bounds check (max 6,000 px)             │
│    - Multi-page rejection (single page only)           │
│    - EXIF, IPTC, and XMP digital metadata stripping    │
│    - Alpha channel flattening onto white background    │
│    - sRGB color space conversion and JPEG re-encoding  │
└───────────────────────────┬────────────────────────────┘
                            │
                 [ Sanitized JPEG Buffer ]
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 4. Zero-Trust Extraction Provider Boundary             │
│    - DocumentExtractionProvider.extract():             │
│      Promise<unknown>                                  │
│    - Explicit Dependency Injection                     │
│    - Provider execution errors strictly sanitized      │
└───────────────────────────┬────────────────────────────┘
                            │
                   [ Untrusted Output ]
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 5. Strict Runtime AI Response Validator                │
│    (aiResponseValidation.ts)                           │
│    - Requires plain JSON-like object (own properties)  │
│    - Rejects inherited fields or unexpected properties │
│    - Rejects free-text response fields                 │
│    - Validates classification enums                    │
│    - Enforces finite confidence within [0.0, 1.0]      │
│    - Enforces empty readability issues when unassessed │
│    - Bounds & deduplicates readability issue codes     │
│    - Returns fresh copy of validated issues array      │
└───────────────────────────┬────────────────────────────┘
                            │
                 [ Validated AI Payload ]
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 6. Trusted Domain Result Assembly                      │
│    (documentExtractionService.ts)                      │
│    - Compares declared vs detected document types      │
│    - Treats "unknown" classification as inconclusive   │
│    - readable & isTypeMatch may be null if unassessed  │
│    - Enforces manualVerificationRequired = true        │
│    - Restricts status strictly to "needs_review" or    │
│      "unreadable" (prohibiting "ready" or "approved")  │
│    - Appends backend-controlled disclaimer & timestamp │
│    - Strips raw buffers and Base64 content             │
└────────────────────────────────────────────────────────┘
```

---

## 3. Zero-Trust Provider Boundary and Interface Contracts

### 3.1 Untrusted Provider Contract

To enforce zero trust at runtime, the provider interface does not rely on TypeScript types alone:

```typescript
export interface DocumentExtractionProvider {
  readonly providerId: "mock" | "gemini";
  readonly isSimulated: boolean;
  extract(request: ExtractionProviderRequest): Promise<unknown>;
}
```

Returning `Promise<unknown>` guarantees that the calling `DocumentExtractionService` must independently validate the response before incorporating it into the domain result.

### 3.2 Provider Error Sanitization
All exceptions raised during provider execution (including SDK errors, transport failures, and any errors containing credentials, raw payloads, or internal error details) are caught and suppressed. The service maps them exclusively to a controlled, static `HttpsError("internal", "Document extraction provider execution failed.")`. Original provider error messages, details, and stack traces are never exposed to callers.

### 3.3 Predefined Enums and Strict Schema Restrictions

Security controls are designed to **mitigate risks rather than eliminate them**:

1. **Declared Document Types** (`DeclaredDocumentType`):
   - `"birth_certificate"`
   - `"national_identity_card"`

2. **Detected Document Types** (`DetectedDocumentType`):
   - `"birth_certificate"`
   - `"national_identity_card"`
   - `"unknown"`

3. **Readability Issue Codes** (`ReadabilityIssue`):
   - `"blurry"`
   - `"low_resolution"`
   - `"glare"`
   - `"poor_lighting"`
   - `"cut_off"`
   - `"heavily_degraded"`
   - `"other"`

4. **Zero Free-Text Response Fields**:
   Free-text observations (such as open-ended visual notes or explanations) are strictly forbidden and rejected by the schema validator. This mitigates the risk of models reflecting adversarial text or disclosing citizen PII.

5. **Plain JSON Object & Own Properties Enforcement**:
   The runtime validator enforces that the payload is a plain JSON-like object (`Object.getPrototypeOf(data) === Object.prototype` or `null`), and all required fields are own properties (`Object.prototype.hasOwnProperty`). Inherited fields from prototypes are explicitly rejected.

6. **Readability Consistency When Unassessed**:
   When `isReadable` is `null` (readability has not been assessed), the `readabilityIssues` array must be empty (`[]`). Non-empty defect arrays on unassessed payloads are rejected.

7. **Error Message Hygiene**:
   Error messages and backend logs never interpolate or reflect untrusted provider-supplied values, mitigating log injection.

---

## 4. Confidence Score Handling

Model-reported confidence scores represent an estimated, non-calibrated classification signal rather than a confirmed probability of correctness or authenticity:

- **Validation Rules**: When present, confidence must be a finite number (`Number.isFinite`) within `[0.0, 1.0]`. `NaN`, `Infinity`, `-Infinity`, strings, and negative values are rejected.
- **Default Mock Behavior**: The default mock provider returns `confidence: null` to avoid generating uncalibrated or misleading scores.
- **Configurable Mock Scenarios**: Explicit mock scenarios configured for automated testing (such as `"match"`, `"mismatch"`, and `"unreadable"`) provide deterministic, artificial confidence values for unit test verification.
- **Advisory Only**: AI-generated confidence scores are advisory. They **must never** be used to determine legal document authenticity or passport application eligibility.

---

## 5. Deterministic Mock Provider

The `MockDocumentExtractionProvider` provides safe, deterministic execution for local development and CI pipelines:

### 5.1 Safe Default Behavior
By default, the mock provider **does not inspect document pixels** and **does not infer the detected type from the user's declared type**:
- `detectedDocumentType`: `"unknown"`
- `confidence`: `null`
- `isReadable`: `null` (explicitly unassessed)
- `readabilityIssues`: `[]`

### 5.2 Distinguishing Unassessed from Unreadable
The architecture explicitly differentiates between documents that have not undergone assessment and those confirmed to be unreadable:
- **Unassessed Readability** (Default Mock):
  `readability: { assessed: false, isReadable: null, confidence: null, issues: [] }`
  `readable: null`
  `isTypeMatch: null`
  `documentTypeComparison: "inconclusive"`
  `status: "needs_review"`
- **Genuinely Unreadable** (Defective Image):
  `readability: { assessed: true, isReadable: false, confidence: 0.85, issues: ["blurry", "low_resolution"] }`
  `readable: false`
  `status: "unreadable"`

### 5.3 Deterministic Scenarios for Automated Testing
The mock provider constructor accepts explicit test scenarios (`"default"`, `"match"`, `"mismatch"`, `"unreadable"`, `"unknown"`, `"malformed"`, `"unexpected_fields"`, `"invalid_confidence"`, `"invalid_readability"`, `"duplicate_issues"`, `"oversized_issues"`, `"provider_failure"`). These scenarios are configurable only in code/tests and are **never exposed to or controllable by client requests**.

---

## 6. Trustworthy Backend-Controlled Fields

The following fields are strictly controlled and generated by backend business logic. They are **never accepted from raw AI outputs**:

| Field | Source / Determination Logic |
|---|---|
| `provider` | Derived directly from `provider.providerId`. |
| `simulated` | Derived directly from `provider.isSimulated`. |
| `declaredDocumentType` | Validated from client request envelope. |
| `documentTypeComparison` | `"match"` if detected equals declared.<br>`"mismatch"` if both are known but differ.<br>`"inconclusive"` if detected is `"unknown"`. |
| `isTypeMatch` | `true` for match, `false` for mismatch, or `null` for inconclusive / unassessed. |
| `readable` | `true` if readable, `false` if unreadable, or `null` if unassessed. |
| `status` | Strictly `"unreadable"` if `isReadable === false`, else `"needs_review"`. Prohibited from ever being `"ready"`, `"approved"`, or `"verified"`. |
| `manualVerificationRequired` | Invariant literal `true`. |
| `disclaimer` | Backend-controlled legal text. |
| `extractedAt` | Trusted server ISO 8601 UTC timestamp. |

---

## 7. Security and Privacy Considerations

### 7.1 Data Minimization and Zero-PII Result Schema
The extraction provider architecture does not extract, process, store, or return personally identifiable information (PII). Fields such as citizen names, National Identity Card numbers, residential addresses, registration serials, and parental lineages are completely excluded from schemas, types, and results.

### 7.2 Image Sanitization and Visible Information Notice
- Input sanitization through Sharp constrains maximum image dimensions (6,000 px) and decoded pixels (16M pixels) to mitigate pixel flood and decompression attack vectors.
- Stripping EXIF, IPTC, and XMP metadata removes embedded digital device identifiers, timestamps, and GPS coordinates.
- **Visible Identity Notice**: Metadata removal does **not** redact, blur, or anonymize visible physical information printed on the document (e.g. citizen portraits, printed identity numbers, signatures, or physical addresses). Real document images could still contain visible PII. Consequently, **only synthetic test documents are permitted during prototype testing**.

### 7.3 Transient Memory Processing
The extraction service processes images in transient memory. Raw Base64 payloads, raw binary buffers, sanitized image bytes, and raw provider responses are not persisted to databases or returned in API responses.

---

## 8. Integration Plan for Future Gemini Multimodal Provider

### 8.1 Boundary Decoupling
The architecture uses explicit dependency injection. Transitioning to a real Gemini provider in the future will not require rewrites to:
- `documentRequestValidation.ts`
- `documentValidation.ts`
- `imageSanitization.ts`
- `documentExtractionService.ts`
- `aiResponseValidation.ts`

### 8.2 Future Gemini Provider Architecture
When enabled in a subsequent development phase:
1. `GeminiDocumentExtractionProvider` will implement `DocumentExtractionProvider`.
2. It will transmit the **sanitized JPEG buffer** to Gemini using the official SDK.
3. System instructions will enforce strict structured JSON conforming to `AiExtractionSchema`.
4. Prompt instructions will explicitly prohibit transcribing or returning citizen names, identity numbers, or arbitrary text.
5. Raw Gemini output will be fed directly into `validateAiExtractionPayload()`.
6. If Gemini fails, times out, or returns unexpected keys, a controlled `HttpsError("internal", ...)` will be returned. **No automatic fallback to simulated mock results will occur.**

---

## 9. Current Implementation Limitations

1. **Simulation Only**: In this phase, document extraction is performed solely by the local deterministic mock provider. No external network connections to Google AI or Gemini are established.
2. **Advisory Classifications**: AI-generated document classifications and readability scores are advisory. They do not constitute confirmed authenticity findings, legal document verification, or official passport eligibility approval.
3. **Single-Page Formats**: Ingestion is restricted to single-page JPEG and PNG formats. Multi-page TIFF, animated GIF, and multi-page PDF documents are intentionally rejected.
4. **Mandatory Human-in-the-Loop**: Every assessment requires manual verification (`manualVerificationRequired: true`) by authorized human officers.
