# HARIMAGA AI - RBAC and Authorization

Version: 1.0.0
Phase: 10
Verification date: 2026-11-24
Status: Implemented and verified in local Firebase emulators.

## 1. Authorization Architecture

HARIMAGA AI separates authentication from authorization.

Protected callables verify current Firebase identity, check session
revocation and resolve authoritative authorization grants.

Application roles are mutually exclusive:

- citizen
- officer
- admin

Administrators do not automatically inherit citizen or officer permissions.

## 2. Firebase Custom Claims

Citizen accounts require:

- Missing role claim or role set to citizen.
- No authorizationVersion claim.
- No officer or administrator record.

Officer claims:

    {
      "role": "officer",
      "authorizationVersion": 1
    }

Administrator claims:

    {
      "role": "admin",
      "authorizationVersion": 1
    }

Privileged claims must be assigned through trusted backend utilities.
Department assignments originate from Firestore, not token claims.

## 3. Authoritative Staff Records

Officer collection: officers/{uid}

    {
      "role": "officer",
      "active": true,
      "departmentId": "department_immigration_emigration",
      "authorizationVersion": 1
    }

Administrator collection: administrators/{uid}

    {
      "role": "admin",
      "active": true,
      "departmentId": null,
      "authorizationVersion": 1
    }

Privileged authorization requires matching roles, matching positive
safe-integer authorization versions and active staff records.

Missing, conflicting, malformed, inactive and outdated authorization
records are rejected.

Inactive staff records must be retained to prevent stale citizen
claims from bypassing authorization.

Supported internal department identifiers:

- department_immigration_emigration
- department_registrar_general
- department_motor_traffic

These are internal application identifiers, not official government codes.

## 4. Callable API Permissions

Region: asia-south1

| Callable | Citizen | Officer | Admin |
|---|---|---|---|
| verifyBackendAccess | Allowed | Allowed | Allowed |
| getAccessContext | Allowed | Allowed | Allowed |
| createAssessment | Allowed | Denied | Denied |

All three implemented callables require current identity verification
and valid authorization grants.

All three are restricted to the local demo environment.

## 5. Frontend Integration

Complete Firebase Authentication before requesting authorization context.

Callable: getAccessContext

Request:

    {}

Example response:

    {
      "authenticated": true,
      "uid": "example-officer-uid",
      "role": "officer",
      "departmentId": "department_immigration_emigration"
    }

For citizens and administrators, departmentId is null.

Firebase modular Web SDK example:

    import {
      getFunctions,
      connectFunctionsEmulator,
      httpsCallable
    } from "firebase/functions";

    const functions = getFunctions(app, "asia-south1");

    connectFunctionsEmulator(functions, "127.0.0.1", 5001);

    const getAccessContext = httpsCallable(
      functions,
      "getAccessContext"
    );

    const {data: context} = await getAccessContext({});

The Firebase app must use the demo-harimaga-ai project and connect
to the Authentication emulator before sign-in.

Initialize emulator connections only once.

Portal navigation:

- citizen: Citizen portal.
- officer: Officer portal.
- admin: Administrator portal.

Frontend requirements:

- Never assign privileged roles through public registration.
- Never trust client-selected roles.
- Never treat route protection as a security boundary.
- Clear authorization state on sign-out or account changes.
- Discard responses from previous authenticated sessions.
- Never fall back to citizen access after authorization failure.
- Independently authorize every protected backend operation.

## 6. API Error Handling

| Error | Frontend action |
|---|---|
| functions/unauthenticated | Clear protected state and request sign-in |
| functions/permission-denied | Display access denied |
| functions/invalid-argument | Correct request input |
| functions/resource-exhausted | Retry after quota window |
| functions/failed-precondition | Report unsupported environment |
| functions/internal | Display temporary backend error |

Never expose raw tokens, credentials or internal error details.

## 7. Firestore Security

All direct client writes are prohibited.

Authorized citizens may read their own prototype assessment records.

Direct client access is denied for:

- Staff authorization records.
- Assessment rate-limit counters.
- Application workflow records.
- Department queues.
- Audit records.

Unimplemented collections remain denied by default.

Firebase Admin SDK operations bypass Firestore client security rules.
Backend operations must enforce independent authorization.

Direct citizen assessment reads do not perform live Firebase Auth
revocation checks. Sensitive future document reads require appropriately
authorized backend operations.

## 8. Transactional Assessment Authorization

createAssessment verifies current identity and validates request data.

The Firestore transaction:

1. Reads authoritative staff records.
2. Resolves the authorization grant.
3. Requires the exact citizen role.
4. Reads and validates the rate-limit counter.
5. Atomically saves the assessment and updates the counter.

The rate limit remains ten successful assessments per user
per fixed sixty-second window.

Rejected authorization must not create records or consume quota.

## 9. Resource Authorization

Citizen resource access requires matching verified caller and owner UIDs.

Assigned officer authorization requires:

- Exact officer role.
- Matching department.
- Matching assigned officer UID.
- Matching review lock owner UID.
- Valid, non-expired review lock.

Resource metadata and clock values must originate from trusted
backend sources.

The resource guards are implemented and unit tested.
Future application workflow integration remains pending.

## 10. Staff Account Lifecycle

Internal utilities:

- provisionDemoStaff
- revokeDemoStaff

Neither utility is exported as a public callable.

Provisioning creates disabled synthetic accounts, configures custom
claims and creates the authoritative staff record before enabling
the account.

Revocation deactivates the authoritative record transactionally before
disabling the account and revoking refresh tokens.

Repeated revocation preserves the inactive grant version.

Firebase Authentication and Firestore cannot share one atomic
transaction. Trusted operator coordination and reconciliation
are required following partial failures.

Production staff lifecycle management is not implemented.

## 11. Automated Verification

Full local regression completed on 2026-11-24.

| Test group | Passed |
|---|---:|
| Document binary validation | 8 |
| Document request validation | 16 |
| Image sanitization | 10 |
| Document extraction | 28 |
| Gemini provider | 60 |
| Firestore security rules | 14 |
| Assessment API | 19 |
| RBAC unit tests | 51 |
| RBAC integration tests | 56 |
| Total | 262 |

Failures: 0
Skipped: 0
Regression exit code: 0

New Phase 10 tests: 115.

ESLint: Passed.
TypeScript compilation: Passed.
Production dependency audit: Zero known vulnerabilities.
Complete dependency audit: Zero known vulnerabilities.

The live Gemini smoke test remains separate from automated CI.

Hosted GitHub Actions execution remains unverified due to the
previously reported billing restriction.

## 12. Local Development

Firebase project: demo-harimaga-ai

Emulator ports:

- Authentication: 9099
- Firestore: 8080
- Functions: 5001
- Emulator UI: 4000

From Backend/functions:

    npm run lint
    npm run build
    npm run test:rbac:unit

From Backend, set HARIMAGA_TEST_PROJECT to demo-harimaga-ai
and execute:

    firebase emulators:exec --project demo-harimaga-ai --only auth,firestore,functions "npm --prefix functions run test:ci"

Use synthetic accounts and documents only.

## 13. Remaining Security Work

Before production deployment:

- Firebase App Check enforcement.
- Production staff lifecycle management.
- Staff lifecycle audit logging.
- Private document storage authorization.
- Revocation-aware sensitive document access.
- Comprehensive endpoint abuse prevention.
- Consistent UID validation across authorization modules.
- Application state-machine integration.
- Officer review workflow integration.
- Concurrent permission-change testing.
- Production authentication and deployment verification.

Local regression success does not establish production readiness
or government security certification.
