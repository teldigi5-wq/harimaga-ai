<div align="center">

# HARIMAGA AI

### A smarter path to public services.

**AI Kasthiram 2026 · GovTech · Google Gemini · Sri Lanka**

[![Backend CI](https://github.com/teldigi5-wq/harimaga-ai/actions/workflows/backend-ci.yml/badge.svg?branch=main)](https://github.com/teldigi5-wq/harimaga-ai/actions/workflows/backend-ci.yml)
![Status](https://img.shields.io/badge/status-competition%20prototype-0A66C2)
![Languages](https://img.shields.io/badge/languages-English%20%C2%B7%20Sinhala%20%C2%B7%20Tamil-2E7D32)
![License](https://img.shields.io/badge/license-all%20rights%20reserved-555555)

![Google Gemini](https://img.shields.io/badge/Google%20Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-DD2C00?style=for-the-badge&logo=firebase&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js%2024-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-663399?style=for-the-badge&logo=css&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

</div>

HARIMAGA AI is a multilingual public-service orchestration prototype designed to make government service discovery, application preparation and departmental coordination simpler. It connects citizens and officers through an accessible digital experience, with AI-guided navigation and human-controlled decisions.

> **Independent student competition prototype.** Not an official government portal. All requests, records, appointments and payments are fictional demonstrations; no legal documents or real transactions are issued.

## 🎯 The challenge

Citizens often face fragmented information, unfamiliar administrative terminology and repeated office visits. HARIMAGA AI demonstrates how a connected digital platform could reduce avoidable travel, improve application readiness and make service progress easier to understand.

## ✨ Platform at a glance

| 35 service guides | 31 sample workflows | 11 departmental desks | 3 languages |
| :---: | :---: | :---: | :---: |
| Guided service discovery | Citizen-to-officer requests | Department-scoped review | English, Sinhala and Tamil |

| Citizen experience | Officer experience |
| --- | --- |
| Discover services and prepare requirements with Hari AI. | Access assigned fictional requests through a department-scoped workspace. |
| Submit and track sample applications. | Review evidence, request corrections and complete sample processing. |
| Make sandbox payments across eight services and access marked demonstration receipts. | Maintain server-authorized review and audit records. |
| Prepare for physical services, find offices and plan sample visits. | Manage sample passport reservations and queue operations. |

## 🤖 Intelligence with human oversight

**Hari AI** uses Google Gemini for opt-in natural-language guidance and Gemini Live for voice assistance in the local rehearsal. The platform also provides offline catalogue-based guidance, clearly distinguished from live AI responses.

AI helps citizens understand what to do next. It does not authorize payments, issue documents or approve government requests. Those operations remain controlled by deterministic application logic and authorized human review.

## 🏗️ System architecture

```mermaid
flowchart TD
    A[Citizen and officer web interfaces] --> B[Verified identity and scoped client]
    B --> C[Firebase Functions and authorization]
    C --> D[Firestore and private document storage]
    C --> E[Request review, sandbox payments and sample queues]
    C --> F[Guarded Gemini guidance]
    D -. Direct browser access denied .- A
```

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript; responsive multilingual interface |
| Backend | Node.js 24, TypeScript, Firebase Functions v2 |
| Identity and data | Firebase Authentication, Firestore, private document storage |
| AI assistance | Google Gemini and Gemini Live |
| Quality assurance | GitHub Actions, Firebase Emulator Suite, Chromium browser regression |

### 🔒 Security by design

- Server-side identity, role, department and resource authorization.
- Direct client access to Firestore and Storage denied.
- Separate citizen and officer permissions, fictional records and sandbox payments.
- Explicit opt-in and bounded provider usage for live Gemini text and voice.
- Local static-file integrity allowlist and automated repository credential guard.

The competition runtime is isolated on loopback under `demo-harimaga-ai`. Bundled office directory records support user-initiated external directions without device-location collection. External CDN assets remain a separate trust boundary.

## 📁 Repository structure

| Path | Contents |
| --- | --- |
| `Frontend/` | Citizen and officer web interface: pages, scripts, styles, locales (English, Sinhala, Tamil) and Hari AI assistant |
| `Backend/functions/src/` | TypeScript Firebase Functions: applications, reviews, tracking, appointments, remote requests, LifePath guidance, Gemini integration and security |
| `Backend/functions/tests/` | Emulator, API, authorization and storage test suites |
| `Backend/firestore.rules`, `Backend/storage.rules` | Deny-all client rules; all data access goes through the backend |
| `scripts/` | Local demo server, browser functional checks, CI emulator runner and repository guards |
| `docs/` | [Local demonstration guide](docs/LOCAL-DEMO.md) and [release evidence](docs/RELEASE.md) |
| `.github/workflows/` | GitHub Actions CI pipeline |

## 🚀 Run the prototype

Prerequisites: **Node.js 24.22.1**, **Java 21**, **Firebase CLI 15.37.0** and Git.

From the repository root:

```sh
cd Backend/functions
npm ci
npm run lint && npm run build
```

These commands validate the backend, not start the full application. Follow the [local demonstration guide](docs/LOCAL-DEMO.md) to launch the isolated runtime and generate disposable accounts. Windows users can use the checkpoint-specific rehearsal launcher supplied in the preparation package.

Open `http://127.0.0.1:8768/` when the launcher reports readiness. Use fictional information only; never run Firebase deployment commands against a real cloud project for this demo.

## ✅ Verification and release evidence

**Accepted application checkpoint:** [fe1bad0](https://github.com/teldigi5-wq/harimaga-ai/commit/fe1bad0273ca17a62a9c3c3087ccbbad17d08c08) · [CI #253 — passed](https://github.com/teldigi5-wq/harimaga-ai/actions/runs/48255471040)

| Verification gate | Result |
| --- | ---: |
| CI steps | 28/28 passed |
| Browser functional stages | 24/24 passed |
| Browser assertions | 3,387 |
| Frontend integrity hashes | 174/174 matched |
| Tracked files scanned | 498 |

The team reported successful Windows rehearsal and manual acceptance, including Gemini text and voice. Automated CI uses disposable emulators and does not call live AI providers. These results establish prototype acceptance, not production readiness, legal compliance certification or official government integration.

See [Release and verification](docs/RELEASE.md) for evidence, limitations and remaining submission gates. [Current CI status](https://github.com/teldigi5-wq/harimaga-ai/actions).

## 👥 Team

- [Poojana Kaveesh Sellahewa](https://github.com/teldigi5-wq) — **Lead Backend & AI Engineer** · System Architecture, Security Engineering & Platform Integration.
- Iqbal Fazlullah — **Frontend Developer** · Authentication & User Interface Development.
- Senith Kuruvitage — **Lead UI/UX Designer & Frontend Developer** · Interface Design & Service Experiences.

## 📌 Project scope

Developed for AI Kasthiram 2026 to explore accessible, human-centered digital public services in Sri Lanka. The source is publicly viewable for competition review. No open-source license has been selected; all rights are reserved by the team.

**Simplifying services. Empowering citizens.**
