<div align="center">

# HARIMAGA AI · හරිමග · அரிமகா

### Get government services right the first time: multilingual, AI-assisted preparation and readiness for Sri Lankan public services

![Firebase](https://img.shields.io/badge/Firebase-Functions_v2_·_Firestore-FFCA28?logo=firebase&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-Cloud_Functions-3178C6?logo=typescript&logoColor=white)
![Gemini](https://img.shields.io/badge/Google-Gemini_multimodal-4285F4?logo=google&logoColor=white)
![Languages](https://img.shields.io/badge/Sinhala_·_Tamil_·_English-multilingual-8A2BE2)
![Competition](https://img.shields.io/badge/AI_Kasthiram-2026-orange)

[Overview](#overview) · [Architecture](#architecture) · [Getting started](#getting-started) · [Challenges](#engineering-challenges-and-how-we-solved-them) · [Roadmap](#roadmap) · [Team](#team)

</div>

---

## Overview

Citizens often travel to a government office only to be turned away because a document is missing, expired or inconsistent. **HARIMAGA AI** helps them prepare *before* they go. It explains what each service needs, checks uploaded documents with AI, flags inconsistencies, and gives an **explainable readiness score**. Applications are then tracked through a simulated officer review.

| Capability | What it does |
|---|---|
| **Service catalogue** | Passport, National ID, driving licence, birth and marriage certificates, police clearance, TIN, vehicle revenue licence |
| **AI document extraction** | Gemini multimodal extraction behind a zero-trust provider interface, with a deterministic mock provider for tests |
| **Cross-document verification** | Advisory consistency checks across documents (names, dates, IDs), with explicit "inconclusive" handling |
| **Explainable readiness** | Requirement-by-requirement completion indicators, not a black-box score |
| **Secure submission and tracking** | Transactional submission, a canonical application state machine, and citizen tracking |
| **Officer review** | A department-scoped counter view with assignment locks and active revocation checks |
| **Notifications** | Multilingual, idempotent milestone emails |
| **Digital wallet and AI assistance** | Personal document wallet and guided help pages |

## Architecture

```mermaid
flowchart TB
    subgraph Client["Responsive web client (Frontend/)"]
        CIT[Citizen portal<br/>services · wallet · AI assistance]
        OFF[Simulated officer portal]
    end

    subgraph Edge["Security tier"]
        AC[Firebase App Check]
        FA[Firebase Auth<br/>custom claims · revocation check]
        RL[Server-side rate limiter<br/>atomic fixed window]
    end

    subgraph Fn["Cloud Functions v2 · asia-south1 (Backend/functions)"]
        DOC[Document ingestion<br/>magic bytes · envelope guard]
        IMG[Image sanitisation<br/>sharp / libvips]
        EXT[Extraction service<br/>Gemini · mock provider]
        CON[Cross-document consistency]
        RDY[Readiness engine]
        APP[Application state machine]
        REV[Officer review]
        AUD[Append-only audit log]
        NOT[Multilingual notifications]
    end

    FS[(Cloud Firestore<br/>client read-only, no client writes)]
    ST[(Private Cloud Storage<br/>Admin SDK only)]

    CIT & OFF -->|HTTPS callables| AC --> FA --> RL
    RL --> DOC --> IMG --> EXT --> CON --> RDY --> APP --> REV
    APP --> NOT
    APP & REV --> AUD
    DOC --> ST
    APP & REV & AUD --> FS
```

The full specification is in [`Backend/docs/system-architecture.md`](Backend/docs/system-architecture.md). See also the [API](Backend/docs/backend-api.md), [RBAC](Backend/docs/rbac-authorization.md), [Gemini integration](Backend/docs/gemini-integration.md) and [service registry](Backend/docs/service-registry-api.md) docs.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript, i18n (Sinhala, Tamil, English) |
| Backend | Firebase Cloud Functions v2 (TypeScript), Firebase Admin |
| AI | Google Gemini (`@google/genai`) with a configurable model |
| Data | Cloud Firestore, private Cloud Storage, Firestore and Storage security rules |
| Images | `sharp` (libvips) for sanitisation |
| CI | GitHub Actions: lint, build, `npm audit`, emulator-backed test suites |

## Getting started

```bash
cd Backend/functions
npm ci
npm run lint
npm run build
npm run test:ci          # documents, images, extraction, Gemini, rules, RBAC, registry,
                         # storage, consistency, readiness, applications, reviews, tracking
npm run serve            # Functions emulator (needs firebase-tools)
```

Open `Frontend/home.html` with a local static server for the web client. Gemini keys go in `Backend/functions/.env.local` for local work and in Secret Manager for production. Never commit them.

## Engineering challenges and how we solved them

| # | Challenge | How we solved it |
|---|---|---|
| 1 | **Untrusted uploads** (renamed executables, oversized or malicious images) | Magic-byte and envelope validation on ingest, and images are **re-encoded with sharp** in a memory-bounded sandbox before any AI sees them. |
| 2 | **AI output treated as truth** | A zero-trust extraction interface. Cross-document results are **advisory** with an explicit *inconclusive* state, and readiness is explained requirement by requirement. |
| 3 | **Testing AI flows without cost or flakiness** | A deterministic mock provider with 12 scenarios for CI, plus a separately guarded live Gemini validation path. |
| 4 | **Clients tampering with application state** | **No client writes** to Firestore. Every mutation goes through callables, a canonical state machine and an append-only audit log. |
| 5 | **Officers acting outside their department, or after revocation** | RBAC with custom claims, department scoping, assignment locks and active revocation checks on every action. |
| 6 | **Losing a session across multi-page navigation** | Secure multi-page session restoration in the frontend auth client. |
| 7 | **A critical dependency vulnerability** (cross-spawn) | Hotfixed on its own branch (#25), with `npm audit` gates in CI. |
| 8 | **Three people working in parallel** on frontend and backend | Feature branches per capability, reviewed PRs, and a dedicated `feature/system-integration` branch for wiring the frontend to the emulators. |

## Branches and development workflow

| Branch | Purpose |
|---|---|
| `main` | Integrated, reviewed baseline |
| `feature/firebase-backend`, `feature/gemini-integration` | Backend foundation and AI extraction |
| `feature/rbac-authorization`, `feature/secure-document-storage` | Security foundations |
| `feature/cross-document-verification`, `feature/explainable-readiness` | AI assessment features |
| `feature/application-submission`, `feature/officer-review`, `feature/application-tracking` | Application lifecycle |
| `feature/multilingual-notifications`, `feature/government-service-safety` | Notifications and service safety |
| `feature/frontend-backend-integration`, `feature/system-integration` | End-to-end integration |
| `feature/senith-frontend`, `feature/lifepath-ai` | Frontend redesign and LifePath AI |
| `hotfix/*` | Security hotfixes |

## Roadmap

**Done**
- [x] Backend foundation, RBAC, secure document storage
- [x] Gemini extraction, cross-document verification, explainable readiness
- [x] Submission, officer review, tracking, multilingual notifications
- [x] Responsive frontend with authentication and service pages

**Next (before AI Kasthiram 2026, 10 December)**
- [ ] Merge the frontend redesign and system integration into `main`
- [ ] Emulator-backed end-to-end demo across citizen and officer roles
- [ ] Deploy to Firebase Hosting and Functions (asia-south1)

**Later**
- [ ] Mobile app packaging
- [ ] Integration with real department appointment systems
- [ ] Voice guidance in Sinhala and Tamil

## Team

| Member | Focus |
|---|---|
| [Poojana Kaveesh Sellahewa](https://github.com/teldigi5-wq) | Backend architecture, security, AI integration |
| Iqbal Fazlullah | Frontend authentication and UI |
| Senith Kuruvitage | Frontend design and service pages |
