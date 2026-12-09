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

The original HTML/CSS/JavaScript frontend uses a local static-file integrity allowlist. TypeScript Firebase Functions enforce identity, role, department and resource authorization. The local competition runtime uses loopback-only emulators under `demo-harimaga-ai`. The office directory uses bundled records and provides optional external direction links without embedding remote map tiles or collecting device location. Other external assets are a separate trust boundary; the local static allowlist does not imply that every CDN asset is integrity-pinned.

## Quick start

Prerequisites: Node.js 24.22.1, Java 21, Firebase CLI 15.37.0 and access to the private repository.

From the repository root:

```sh
cd Backend/functions
npm ci
npm run lint && npm run build
```

These commands validate the backend; to start the application, follow the [local demonstration instructions](docs/LOCAL-DEMO.md). They explain how to start fresh emulators and provision disposable citizen and officer accounts without live AI credentials. Windows users can also use the checkpoint-specific rehearsal launcher in the competition preparation package. Do not launch against a real cloud project or run Firebase deployment commands. The default Firebase project is `demo-harimaga-ai`.

For validation procedures, exact accepted CI evidence, security boundaries and release limitations, see [Release and verification](docs/RELEASE.md).

## Team

Existing repository roster (retain subject to team confirmation):

- [Poojana Kaveesh Sellahewa](https://github.com/teldigi5-wq) — backend architecture, security and AI integration.
- Iqbal Fazlullah — frontend authentication and UI.
- Senith Kuruvitage — frontend design and service pages.

## Project status

The merged competition baseline passed [CI #241](https://github.com/teldigi5-wq/harimaga-ai/actions/runs/48216042736). Deployment safety and dependency hardening subsequently passed [main CI #244](https://github.com/teldigi5-wq/harimaga-ai/actions/runs/48232534168) at commit `920c678`. The office-directory follow-up requires independent CI acceptance. The local synthetic prototype is distinct from hosted production readiness. Demo recording and final live provider verification are not claimed here. No open-source license has been selected by the team.
