# HARIMAGA AI - Service Registry API

## 1. Document status

- Project: HARIMAGA AI
- Implementation phase: 11
- Configuration version: `prototype-v1`
- Verification status: `unverified_prototype`
- Runtime: Firebase Cloud Functions v2
- Region: `asia-south1`
- Environment: local Firebase emulator prototype
- Last updated: 2026-11-25

This document defines the service registry API contract for the
HARIMAGA AI responsive web application.

The configured services are research prototypes. Their requirements
must not be represented as verified government requirements.

## 2. Security model

All registry endpoints require an authenticated Firebase identity.

The backend verifies the current identity and reads the trusted
authorization grant before processing the application payload.

Authorization is not derived from client-supplied role, department
or authorization version values.

Revoked, disabled and deleted identities are denied. Inactive,
missing, inconsistent and outdated staff grants are denied.

The current callable identity guard restricts operation to the
dedicated local demonstration environment.

Production deployment is outside the scope of this phase.

### Access matrix

| Endpoint | Citizen | Officer | Administrator |
| --- | --- | --- | --- |
| `listServices` | Allow | Allow | Allow |
| `getServiceCategories` | Allow | Allow | Allow |
| `getServiceRequirements` | Allow | Allow | Allow |
| `evaluateServiceRequirements` | Allow | Deny | Deny |

The access matrix assumes a valid current identity and a valid
authorization grant.

Anonymous access is denied for every endpoint.

## 3. Service inventory

| Service ID | Availability |
| --- | --- |
| `passport_service` | `prototype_available` |
| `birth_certificate_service` | `prototype_available` |
| `vehicle_licence_service` | `pending_scope_confirmation` |

### Supported prototype categories

| Service ID | Category ID |
| --- | --- |
| `passport_service` | `new_passport` |
| `passport_service` | `passport_renewal` |
| `birth_certificate_service` | `certified_birth_certificate_copy` |
| `birth_certificate_service` | `historical_birth_record_search` |

The transport service is discoverable in the service catalog,
but category discovery, document requirements, evaluation and
internal routing remain unavailable until its scope is confirmed.

Frontend implementations must use server-returned service and
category identifiers rather than infer them from display labels.

## 4. Shared response types

The following TypeScript definitions describe the client-facing
data contract. They are not independent authorization controls.

```typescript
type ServiceId =
  | "passport_service"
  | "birth_certificate_service"
  | "vehicle_licence_service";

type SupportedLanguage = "en" | "si" | "ta";

type TrilingualText = {
  en: string;
  si: string;
  ta: string;
};

type ServiceCatalogEntry = {
  serviceId: ServiceId;
  title: TrilingualText;
  description: TrilingualText;
  disclaimer: TrilingualText;
  availability:
    | "prototype_available"
    | "pending_scope_confirmation";
  configurationVersion: string;
  verificationStatus: "unverified_prototype";
};

type ServiceCategorySummary = {
  categoryId: string;
  title: TrilingualText;
  description: TrilingualText;
};

type DocumentRequirement = {
  documentTypeId: string;
  requirementLevel:
    | "mandatory"
    | "optional"
    | "conditional";
  title: TrilingualText;
  description: TrilingualText;
  allowedMimeTypes: ("image/jpeg" | "image/png")[];
  maxSizeBytes: number;
  requiresSharpSanitization: boolean;
  expectedFieldsToExtract: string[];
  maxDocumentAgeDays: number | null;
  issuingAuthority: string | null;
};
```

The current prototype uses JPEG and PNG document metadata,
a maximum document size of 5 MiB, and requires image sanitization.

These metadata values do not enable document uploading through
the registry API.

No statutory document age or issuing authority restrictions are
asserted by the current unverified configuration.

## 5. Endpoint: listServices

Returns the public-facing registry catalog to an authorized user.

### Request data

```json
{}
```

The request must be an empty object.

### Response data

```typescript
type ListServicesResponse = {
  services: ServiceCatalogEntry[];
};
```

The catalog contains exactly three configured services in the
current implementation.

The frontend must render pending services as unavailable and
must not allow users to proceed with those services.

## 6. Endpoint: getServiceCategories

Returns the categories belonging to an available service.

### Request data

```json
{
  "serviceId": "passport_service"
}
```

### Response data

```typescript
type GetServiceCategoriesResponse = {
  service: ServiceCatalogEntry;
  categories: ServiceCategorySummary[];
};
```

Unknown services return `NOT_FOUND`.

Pending services return `FAILED_PRECONDITION`.

## 7. Endpoint: getServiceRequirements

Returns the document requirements for an exact service-category
combination.

### Request data

```json
{
  "serviceId": "passport_service",
  "categoryId": "new_passport"
}
```

### Response data

```typescript
type GetServiceRequirementsResponse = {
  service: ServiceCatalogEntry;
  category: ServiceCategorySummary;
  documentRequirements: DocumentRequirement[];
};
```

The selected category must belong to the selected service.

Unknown or cross-service categories are rejected.

### Current prototype document inventory

| Service | Document type ID | Requirement level |
| --- | --- | --- |
| Passport | `national_identity_card` | Mandatory |
| Passport | `birth_certificate` | Mandatory |
| Passport | `studio_photo_acknowledgement` | Optional |
| Birth certificate | `applicant_identity_card` | Mandatory |
| Birth certificate | `hospital_birth_declaration` | Conditional |

Both configured categories within each available service
currently share their service's prototype document inventory.

Conditional documents require manual clarification. The prototype
does not implement verified legal conditions for their activation.

Additional catalog document types do not imply that the existing
document ingestion and extraction pipeline supports them.

## 8. Endpoint: evaluateServiceRequirements

Evaluates the citizen's declaration of which required document
types are present.

This endpoint is restricted to the citizen role.

It does not verify document authenticity, accept document
uploads, execute cross-document comparisons, create an application
or determine legal eligibility.

### Request data

```json
{
  "serviceId": "passport_service",
  "categoryId": "new_passport",
  "declaredPresentDocumentTypeIds": [
    "national_identity_card",
    "birth_certificate"
  ]
}
```

### Response data

```typescript
type EvaluateServiceRequirementsResponse = {
  ok: true;
  serviceId: ServiceId;
  categoryId: string;
  configurationVersion: string;
  verificationStatus: "unverified_prototype";
  status: "incomplete" | "needs_review";
  declaredPresentDocumentTypeIds: string[];
  mandatoryDocumentsDeclaredPresent: boolean;
  missingMandatoryDocumentTypeIds: string[];
  unresolvedConditionalDocumentTypeIds: string[];
  manualVerificationRequired: true;
};
```

### Example successful evaluation

```json
{
  "ok": true,
  "serviceId": "passport_service",
  "categoryId": "new_passport",
  "configurationVersion": "prototype-v1",
  "verificationStatus": "unverified_prototype",
  "status": "needs_review",
  "declaredPresentDocumentTypeIds": [
    "national_identity_card",
    "birth_certificate"
  ],
  "mandatoryDocumentsDeclaredPresent": true,
  "missingMandatoryDocumentTypeIds": [],
  "unresolvedConditionalDocumentTypeIds": [],
  "manualVerificationRequired": true
}
```

### Evaluation semantics

| Status | Meaning |
| --- | --- |
| `incomplete` | At least one mandatory document type is not declared present. |
| `needs_review` | All mandatory document types are declared present. Manual verification is still required. |

Optional documents do not prevent a `needs_review` outcome.

All conditional requirements remain unresolved and subject to
manual verification, including conditional documents declared
present by the citizen.

Response document identifiers follow the configured document
order rather than the submitted array order.

`manualVerificationRequired` is always `true`.

Neither evaluation status constitutes government approval.

The endpoint is read-only and does not create assessment records,
consume assessment quota or alter application workflow state.

## 9. Request validation

Every endpoint validates the exact expected request shape.

Unexpected fields are rejected, including attempted client
injection of:

- Role or authorization version.
- Department identifiers and internal service codes.
- Approval or workflow status.
- Verification status and manual verification flags.

Identifiers must use the configured lowercase identifier format.

Identifiers are limited to 64 characters and must not contain
leading or trailing whitespace.

The declared document array supports zero to 32 unique document
type identifiers.

Duplicate, unknown and foreign document identifiers are rejected.

The client must not submit names, identity numbers, document
images or other personal information to the registry endpoints.

## 10. Error contract

Firebase callable errors are returned through the callable
protocol. The application must handle these as errors rather
than successful evaluation responses.

| HTTP status | Callable error | Meaning |
| --- | --- | --- |
| 400 | `INVALID_ARGUMENT` | Invalid request or document type. |
| 400 | `FAILED_PRECONDITION` | Service unavailable or required environment condition unmet. |
| 401 | `UNAUTHENTICATED` | Missing or invalid current identity. |
| 403 | `PERMISSION_DENIED` | Missing or invalid authorization grant, or insufficient role. |
| 404 | `NOT_FOUND` | Unknown service or category. |
| 500 | `INTERNAL` | Unexpected backend failure. |

Known registry application error messages include:

- `Invalid service registry request.`
- `Service not found.`
- `Service category not found.`
- `Service is currently unavailable.`
- `Unknown document type for the selected category.`

Frontend code must use stable callable error codes for control
flow rather than depend on English error-message text.

Do not display backend stack traces or raw internal errors to
end users.

## 11. Firebase web application integration

Use the Firebase modular Web SDK and the existing authenticated
Firebase application instance.

The following example assumes `app` is initialized for the
dedicated demo project and connected to the local Auth emulator
by the existing authentication bootstrap.

```typescript
import {
  getFunctions,
  connectFunctionsEmulator,
  httpsCallable,
} from "firebase/functions";

const functions = getFunctions(app, "asia-south1");

// Configure once in the local development bootstrap.
connectFunctionsEmulator(functions, "127.0.0.1", 5001);

const listServices = httpsCallable<
  Record<string, never>,
  ListServicesResponse
>(functions, "listServices");

const getServiceCategories = httpsCallable<
  { serviceId: ServiceId },
  GetServiceCategoriesResponse
>(functions, "getServiceCategories");

const getServiceRequirements = httpsCallable<
  { serviceId: ServiceId; categoryId: string },
  GetServiceRequirementsResponse
>(functions, "getServiceRequirements");

const evaluateServiceRequirements = httpsCallable<
  {
    serviceId: ServiceId;
    categoryId: string;
    declaredPresentDocumentTypeIds: string[];
  },
  EvaluateServiceRequirementsResponse
>(functions, "evaluateServiceRequirements");
```

Wait for Firebase authentication initialization before making
authorized callable requests.

The Firebase SDK manages the callable protocol and attaches the
current Firebase authentication token.

Read the application response from the callable result's `data`
property.

Example:

```typescript
const response = await listServices({});
const services = response.data.services;
```

This example is an integration reference, not a complete
frontend authentication or application bootstrap.

Do not configure the prototype against production resources.

### Recommended frontend navigation

1. Authenticate the user and obtain the current access context.
2. Load the service catalog.
3. Disable services marked `pending_scope_confirmation`.
4. Load categories for the selected available service.
5. Load requirements for the selected category.
6. Render mandatory, optional and conditional documents distinctly.
7. Allow citizens to declare present document types.
8. Submit the declaration for requirements evaluation.
9. Display missing mandatory and unresolved conditional documents.
10. Clearly communicate that manual verification is required.

When a service or category changes, discard declarations from
the previous selection.

Frontend permission checks improve usability but never replace
backend authorization.

## 12. Localization

Service, category and document labels contain English, Sinhala
and Tamil variants.

Select the appropriate language using the supported keys:

- English: `en`
- Sinhala: `si`
- Tamil: `ta`

The frontend must preserve the original server-controlled
identifiers regardless of the selected display language.

The service disclaimer must remain visible in the selected
language.

Translation availability does not establish statutory accuracy
or professional translation certification.

## 13. Internal routing boundary

Department routing is performed by the server-controlled
registry using the exact service-category combination.

Internal department identifiers, internal service codes and
cross-validation rules are not exposed in the discovery API.

The department router is an internal utility, not an additional
public callable endpoint.

The registry does not submit an application, assign an officer
or grant permission to act on a government resource.

## 14. Automated verification

Local regression completed on 2026-11-25:

| Test coverage | Passed |
| --- | ---: |
| Historical backend regression | 262 |
| Registry unit and adversarial tests | 166 |
| Registry Firebase integration tests | 52 |
| Total backend regression | 480 |

All 480 tests passed with zero failures, cancellations, skips
or todo results.

The implementation additionally passed:

- ESLint and TypeScript compilation.
- TypeScript no-emit verification.
- Callable metadata verification.
- Runtime and complete npm dependency audits.
- Existing security and infrastructure integrity checks.
- New source file encoding and whitespace verification.

To execute the registry unit tests from `Backend/functions`:

```shell
npm run build
npm run test:registry:unit
```

To execute the complete regression from `Backend` in PowerShell:

```powershell
$env:HARIMAGA_TEST_PROJECT = "demo-harimaga-ai"
firebase emulators:exec --project demo-harimaga-ai --only auth,firestore,functions "npm --prefix functions run test:ci"
```

The live Gemini smoke test is excluded from the CI regression.

GitHub-hosted CI verification is pending for this feature branch.

## 15. Limitations and future integration

The service registry is a local, unverified prototype.

The following are not completed by Phase 11:

- Verified statutory government service requirements.
- Resolution of the pending transport service scope.
- Secure persistent document storage.
- Execution of configured cross-document consistency checks.
- Comprehensive application readiness decisions.
- Formal application submission and department assignment.
- Officer review workflows.
- Real-time application tracking.
- Production deployment and production security verification.

Firebase App Check enforcement has not been established for
this prototype.

Local emulator tests do not guarantee production security.

All final application decisions must remain under authorized
human review.

## 16. Implementation references

- [Registry implementation](../functions/src/registry/)
- [Registry API types](../functions/src/registry/registryApiTypes.ts)
- [Requirements engine](../functions/src/registry/requirementsEngine.ts)
- [Department router](../functions/src/registry/departmentRouter.ts)
- [Authorization implementation](../functions/src/registry/registryApiAuthorization.ts)
- [Registry integration tests](../functions/tests/registry.integration.test.cjs)
- [Existing backend API reference](backend-api.md)
- [Service catalog](service-catalog.md)
- [RBAC authorization](rbac-authorization.md)
