<div align="center">

# HARIMAGA AI · හරිමග · அரிமகா

**Multilingual, AI-assisted preparation for Sri Lankan public-service journeys**

AI Kasthiram 2026 · Independent student prototype · Local demonstration

</div>

> **Release boundary:** This README describes the independently reviewed local competition prototype and CI-verified review source, not a publicly deployed government service. HARIMAGA is not an official government website. Only fictional evidence and synthetic accounts are permitted. No official applications, payments, identity verification, approval or issuance are performed. Do not submit real personal information.

## Overview

HARIMAGA helps citizens understand how to prepare for public services before visiting an office. It brings service discovery, evidence preparation, explainable readiness, internal application tracking and advisory journey planning into a unified multilingual prototype. The principal demonstration follows a synthetic new-passport case from citizen preparation through department-scoped officer review and personal appointment information.

## Demonstrated capabilities

| Capability | Accepted local demonstration scope |
|---|---|
| Service discovery | Three configured registry entries: passport, birth certificate and vehicle licence (pending scope confirmation and unavailable). |
| Synthetic evidence wallet | Generate fictional NIC and birth-certificate images; validate and store evidence via a protected backend; retrieve exact bound versions. |
| Consistency and readiness | Simulated extraction, advisory cross-document checks and explainable requirement-level readiness. Human review remains mandatory. |
| Internal application workflow | Submit a synthetic new-passport case, retrieve its status, and record internal officer review outcomes. |
| Role-based authorization | Firebase Auth, server-side grant checks, department isolation, review leases and revocation-aware authorization. |
| Milestone notifications | Retrieve localized application milestones in English, Sinhala and Tamil; outbound email delivery is not verified. |
| Smart Access | Synthetic appointment booking/cancellation, personal queue status and department queue advancement with transactional revision and FIFO controls. |
| LifePath | Six server-defined simulated scenarios; advisory plans include multilingual guidance, source-review flags and confirmation requirements. Live free-text classification is disabled in the accepted demonstration. |
| Other public-service pages | Informational only. Additional guidance does not imply a registered transactional service. Payments, feedback and emergency submissions are not enabled. |

The registry and service-safety policy explicitly distinguish guidance from supported prototype operations. No official requirements have been certified. Draft translations require review.

## Architecture

```mermaid
flowchart TB
  C[Citizen browser] --> A[Firebase Auth emulator]
  O[Officer browser] --> A
  C --> F[Functions emulator · asia-south1]
  O --> F
  A --> G[Identity and server-side grant checks]
  G --> F
  F --> R[Registry and service safety policy]
  F --> D[Evidence validation and sanitization]
  D --> S[(Private temporary SQLite)]
  F --> P[Consistency and readiness]
  F --> W[Internal review, tracking and notifications]
  F --> Q[Demo appointment and queue transactions]
  F --> L[LifePath simulated classifier and advisory engine]
  W --> DB[(Firestore emulator)]
  Q --> DB
  R --> DB
```

The accepted execution path uses a loopback-only, explicitly allowlisted demonstration server and Firebase emulators under `demo-harimaga-ai`. Firestore and Cloud Storage rules deny all direct client reads and writes; backend Admin SDK operations must enforce their own resource authorization. Local private document bytes use a temporary owner-restricted SQLite store. A separate hosted runtime and Firestore evidence provider are present in the source, but are not approved by this local acceptance record. Firebase App Check and hosted authenticated cloud acceptance remain outstanding.

## Technology

- Responsive HTML, CSS and vanilla JavaScript/ES modules; English, Sinhala and Tamil interface resources.
- TypeScript, Node.js 24, Firebase Functions v2 and Firebase Admin SDK.
- Firebase Auth/Firestore emulators, private SQLite, `sharp` image processing.
- Google Gemini integration adapters and explicitly guarded live mode; deterministic/simulated classification and extraction for the accepted local demo.
- GitHub Actions backend lint, build, dependency audits and emulator tests; the corrected review commit passed all 849 configured tests.

## Local demonstration

Use the previously accepted `harimaga-step-33-17C-12C.ps1` launcher and its independent `harimaga-step-33-17C-12B-control.ps1` console. They require the verified local candidate, dependencies, manifest and prior evidence chain on the development machine. Start the first script, wait for `DEMO READY`, then open the control console in a second PowerShell window. Use `home`, `examples`, `fresh`, `officer`, `citizen`, `tracking`, `appointments` and `quit` as appropriate. Use fictional data only. No new automatic tour is required for a recording session.

The 13B package is **source review only**, not a runnable distribution. It excludes deployment configuration, dependencies, compiled output and emulator data. Do not run a generic static server against the entire source tree or use `firebase deploy`. The baseline `Backend/.firebaserc` selects a non-demo project by default; accepted launchers explicitly select the demo emulator project and isolate runtime configuration.

## Acceptance record

| Completed suite | Recorded passing assertions |
|---|---:|
| Consolidated browser regression | 82 |
| Visual and asset remediation | 125 |
| Firebase emulator client | 14 |
| Browser session acceptance | 17 |
| Citizen workflow | 35 |
| Officer workflow | 30 |
| Queue concurrency and authorization | 53 |
| Guarded LifePath | 91 |
| **Total** | **447** |

These are recorded assertions across eight suites, not a claim of 447 unique tests or comprehensive production certification. The visual rehearsal captured nine independently verified screens. The recording environment was accepted; the final video is reviewed separately. The 13B/13C source inventory contains 115 accepted frontend files, 139 approved backend files and two supplemental emulator inputs; all 256 source hashes and sizes match.

**Remote CI acceptance:** [GitHub Actions run 47317872923](https://github.com/teldigi5-wq/harimaga-ai/actions/runs/47317872923) completed successfully on commit `46fd851234d39170cd62d6019d6c6c085bb20bdb`: 849/849 tests, zero failed or skipped tests, successful lint/build, and zero vulnerabilities reported by both npm audits. Earlier local checks include 251 HTTP boundary checks and 23 CI compatibility tests. These records overlap and are not unique test counts or production certification. The CI workflow uses emulators and does not certify live Gemini or hosted cloud acceptance.

## Engineering safeguards

- Strict runtime/project selection, verified identity, active authorization grants and department/resource boundaries.
- Server-mediated evidence ingestion, exact schema and byte validation, controlled private storage and synthetic-only demonstration constraints.
- Advisory AI results, explicit unavailable/inconclusive outcomes and mandatory human confirmation; no silent fallback to a live classification claim.
- Transactional idempotency, review leases and queue revision conflict protection.
- Explicit frontend allowlisting, local-only rehearsal transport, fingerprinted Firebase SDK modules, fail-closed handling and no real credentials in evidence archives.

## Roadmap and release status

**Accepted locally:** core citizen and officer workflows, service discovery, advisory readiness, tracking, simulated appointments/queue, milestone localization, guarded LifePath and competition demonstration environment.

**Git integration:** the protected fallback is retained; the separate review server was reconciled and passed 251 HTTP boundary checks. The isolated source tree and corrected tests passed remote CI. The accepted source has been reconciled with the pinned main history locally; final PR checks and merge approval remain separate. Do not merge historical PRs solely to close them.

**Before any public restoration:** resolve the reported deceptive-page issue through the legitimate review process; verify hosted authentication and authorization, App Check, cloud storage/privacy/retention, hosted quota and cost controls, and independent privileged staff admission. Obtain reviewed translations and verified statutory sources. Any live Gemini use requires separate explicit authorization, synthetic scope, secret handling and budget approval. Never use real identity evidence in this competition prototype.

**Competition deliverable:** record and review the local demo video, with simulated AI and prototype notices visible.

## Team

Existing repository roster (retain subject to team confirmation):

- [Poojana Kaveesh Sellahewa](https://github.com/teldigi5-wq) — backend architecture, security and AI integration.
- Iqbal Fazlullah — frontend authentication and UI.
- Senith Kuruvitage — frontend design and service pages.

## Technical references

The repository baseline contains `Backend/docs/system-architecture.md`, `Backend/docs/backend-api.md`, `Backend/docs/rbac-authorization.md`, `Backend/docs/service-registry-api.md`, `Backend/docs/lifepath-acceptance.md` and `Backend/docs/backend-roadmap.md`. These historical documents require release-specific reconciliation; they are not part of the source-only 13B package.
