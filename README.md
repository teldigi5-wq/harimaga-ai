# HARIMAGA AI

**AI-assisted public services, in English, Sinhala and Tamil.**

Finding the right government service, understanding its requirements, and following an application across departments can be difficult. HARIMAGA AI brings service discovery, guided preparation, sample requests, departmental review, appointments and sandbox payments into one multilingual student competition prototype for Sri Lanka.

> AI Kasthiram 2026 · Independent student project. Synthetic data only. Not an official government portal; no real money, legal documents, government approvals or appointments.

## What you can do

| Citizen experience | Officer experience |
| --- | --- |
| Discover 35 service guides and understand required next steps. | Review assigned fictional requests within 11 departmental desks. |
| Submit and track 31 types of sample requests. | Check evidence, request corrections and complete sample processing. |
| Make sandbox payments for eight services and download marked demonstration receipts. | Maintain server-authorized review and audit records. |
| Prepare for in-person services with sample visit scheduling and Smart Access. | Manage sample passport queue operations. |

Hari AI provides local catalogue guidance without provider calls. Opt-in Gemini text and Gemini Live voice add advisory assistance where explicitly enabled. AI never authorizes payments, issues documents or approves requests.

## Architecture

```mermaid
flowchart TD
  A[Citizen and officer web interfaces] --> B[Verified identity and scoped client]
  B --> C[Firebase Functions / authorization]
  C --> D[Firestore and private document storage]
  C --> E[Request review, sandbox payments and sample queues]
  C --> F[Guarded Gemini guidance]
  D -. direct browser access denied .- A
```

The original HTML/CSS/JavaScript frontend uses a local static-file integrity allowlist. TypeScript Firebase Functions enforce identity, role, department and resource authorization. The local competition runtime uses loopback-only emulators under `demo-harimaga-ai`. External assets are a separate trust boundary: Leaflet references have pinned SRI hashes, but this does not mean all CDN assets are integrity-pinned. The restricted local and hosted policies do not permit unpkg.

## Quick start

Prerequisites: Node.js 24.22.1, Java 21, Firebase CLI 15.37.0 and access to the private repository.

From the repository root:

```sh
cd Backend/functions
npm ci
npm run lint && npm run build
```

These commands validate the backend; they do not start the application. Use the checkpoint-specific Windows rehearsal launcher to start the isolated application and provision disposable accounts. The launcher is distributed with the competition preparation package. Do not launch against a real cloud project or run Firebase deployment commands. The default project is the demo project on this review branch.

For validation procedures, exact accepted CI evidence, security boundaries and release limitations, see [Release and verification](docs/RELEASE.md).

## Team

Existing repository roster (retain subject to team confirmation):

- [Poojana Kaveesh Sellahewa](https://github.com/teldigi5-wq) — backend architecture, security and AI integration.
- Iqbal Fazlullah — frontend authentication and UI.
- Senith Kuruvitage — frontend design and service pages.

## Project status

The merged competition baseline passed CI #241. This follow-up hardening branch requires its own CI acceptance. The local synthetic prototype is distinct from hosted production readiness. Demo recording and final live provider verification are not claimed here. No open-source license has been selected by the team.
