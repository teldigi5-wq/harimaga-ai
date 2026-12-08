# HARIMAGA AI · හරිමග · அரிமகா

**AI Kasthiram 2026 — multilingual public-service orchestration prototype**

Independent student project. Synthetic data only. No official government application, payment, identity verification, appointment, document issuance or legal entitlement is created by this prototype.

## Competition checkpoint — 8 December 2026

Active development branch: `feature/safe-service-expansion`.

Accepted baseline: [46f8342](https://github.com/teldigi5-wq/harimaga-ai/commit/46f8342ceac6d9175ff9c230dadbf633163f2b55) · [CI #232](https://github.com/teldigi5-wq/harimaga-ai/actions/runs/48022802721), all 27 reported steps successful. This is automated emulator/browser acceptance, not public deployment or production certification.

| Capability | Demonstration scope |
| --- | --- |
| Service discovery | 35 catalogue entries, 23 hybrid and 12 online guidance classifications; classification does not establish actual remote availability. |
| Departmental workflows | 31 synthetic requests, department-scoped review, correction and completion. |
| Departmental desks | 11 officer departments; fresh rehearsal provisions one citizen and eleven officers. |
| Payments | Eight sample payment services, fixed demo card choices, server-mediated settlement and receipts. No real money or card details. |
| Smart Access | Passport sample reservation and queue; 20 additional request-linked sample visit planners. No official capacity or queue claims. |
| Documents | Printable watermarked demonstration HTML records, browser Save as PDF; not official documents. |
| AI | Guarded Gemini integration and opt-in local Gemini Live voice; provider quotas apply. AI cannot approve, pay or issue records. |
| Accessibility | Responsive original frontend, English/Sinhala/Tamil resources, preference controls. Translation quality is not independently certified. |
| Information and feedback | Guidance only where official backend connections are absent. |

## Architecture and security

- HTML/CSS/JavaScript frontend with integrity-checked static allowlist; Node.js 24, TypeScript, Firebase Functions v2, Firebase Auth and Firestore.
- Local demonstration uses `demo-harimaga-ai` and loopback-only emulators; private temporary document storage.
- Direct Firestore and Storage client access is denied; server-side identity, grants, role and resource authorization remain mandatory.
- Expanded requests, sandbox payments and sample visits are local-only; hosted review infrastructure is distinct and does not establish hosted acceptance of these features.
- Live voice requires explicit fictional-audio consent, manual local rehearsal, one-use ephemeral token and a maximum of six attempts of up to four minutes each. Live text requires separate consent and the exact designated synthetic citizen; its six-attempt budget is shared with the legacy live fixture path, which remains disabled in combined rehearsal. Catalogue guidance uses no provider calls and is explicitly labelled. CI uses no live provider requests. Combined live acceptance is pending.
- The new tracked-file credential guard checks common credential signatures and restricted filenames without printing matched values. It is not a complete secret scanner or historical Git audit.

## Running and validating

Use Node.js 24.22.1, Java 21 and Firebase CLI 15.37.0. Install locked backend dependencies with `npm ci` in `Backend/functions`, then `npm run lint` and `npm run build`. The CI workflow runs the isolated emulator suites and Chromium browser gate. Do not launch emulators against the default cloud project in `Backend/.firebaserc`.

For manual competition rehearsal use the verified checkpoint-specific local launcher with fresh emulators and temporary private storage. The source entry point is `scripts/original-frontend-rehearsal.cjs --manual`; it is not a standalone launcher. Never run `firebase deploy` for this demo. Do not share temporary rehearsal credentials or use real identity documents. Final Windows launcher and full live rehearsal acceptance remain separate.

## Remaining release gates

1. Current-tree credential guard accepted in CI #231 and #232; historical secret exposure and repository access remain separate checks.
2. Final local browser/manual rehearsal, visual print checks and enhanced voice retest if provider quota allows.
3. Record and review demonstration video; assemble submission package and verify judge access.
4. Reconcile release branch with existing PR history before any merge. Do not merge older PRs indiscriminately or restore public hosting without explicit acceptance.

## Engineering references

The historical [backend roadmap](Backend/docs/backend-roadmap.md), [architecture](Backend/docs/system-architecture.md), [API](Backend/docs/backend-api.md), [service registry](Backend/docs/service-registry-api.md), [RBAC](Backend/docs/rbac-authorization.md) and [LifePath acceptance](Backend/docs/lifepath-acceptance.md) describe earlier milestones. Their original three-service scope is not the current expanded demonstration inventory. Preserve historical evidence; use this checkpoint and current source for release scope.

## Team

Retain the existing team roster and contribution attributions from [main](https://github.com/teldigi5-wq/harimaga-ai/blob/main/README.md), subject to team confirmation.
