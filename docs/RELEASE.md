# HARIMAGA AI — Release and verification

**AI Kasthiram 2026 — multilingual public-service orchestration prototype**

Independent student project. Synthetic data only. No official government application, payment, identity verification, appointment, document issuance or legal entitlement is created by this prototype.

## Accepted competition application checkpoint — 9 December 2026

[fe1bad0](https://github.com/teldigi5-wq/harimaga-ai/commit/fe1bad0273ca17a62a9c3c3087ccbbad17d08c08) · [Main CI #253](https://github.com/teldigi5-wq/harimaga-ai/actions/runs/48255471040): 28/28 steps, 24/24 functional stages, 3,387 browser assertions and 498 tracked files scanned. All 174 static allowlist entries matched. Includes the offline office directory (PR #33), multilingual header overlap fix (PR #34) and balanced trilingual dashboard (PR #35). The team reported successful Windows rehearsal and manual functional acceptance, including live Gemini text and voice. Manual results are team-reported, not independently reproduced by CI. No production activation is implied.

### Earlier accepted baselines

PR #32 was merged at `920c678ec8cad40ddb87503a6ff94996f74a506c`. [Main CI #244](https://github.com/teldigi5-wq/harimaga-ai/actions/runs/48232534168) passed 28/28 steps, 20/20 functional stages, 3,193 browser assertions and three release safety tests; 497 tracked files were scanned. All 174 static allowlist entries matched. This is the accepted baseline preceding the office-directory follow-up.

The competition release was merged into main at `a5c8e4f6bb37d7b4956e5f6bc1f8482e21272fbc`. [CI #241](https://github.com/teldigi5-wq/harimaga-ai/actions/runs/48216042736) passed 27/27 steps and 20/20 browser stages with 3,193 assertions; 495 tracked files were scanned. Earlier source acceptance is retained below for provenance.

Accepted application baseline: [6c07717](https://github.com/teldigi5-wq/harimaga-ai/commit/6c07717abd5045a539217275059fc4c29e8e7f8f) · [CI #238](https://github.com/teldigi5-wq/harimaga-ai/actions/runs/48042510456): 27/27 steps, 20/20 functional stages, 3,193 browser assertions, 174/174 static allowlist hashes and 495 tracked files scanned. This is automated emulator/browser acceptance, not public deployment or production certification. The earlier reconciliation preserved the accepted application tree and updated its documentation.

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
- Live voice requires explicit fictional-audio consent, manual local rehearsal, one-use ephemeral token and a maximum of six attempts of up to four minutes each. Live text requires separate consent and the exact designated synthetic citizen; its six-attempt budget is shared with the legacy live fixture path, which remains disabled in combined rehearsal. Catalogue guidance uses no provider calls and is explicitly labelled. CI uses no live provider requests. Combined live rehearsal was reported successful by the team; CI does not independently establish live provider acceptance.
- The new tracked-file credential guard checks common credential signatures and restricted filenames without printing matched values. It is not a complete secret scanner or historical Git audit.

## Running and validating

Use Node.js 24.22.1, Java 21 and Firebase CLI 15.37.0. Install locked backend dependencies with `npm ci` in `Backend/functions`, then `npm run lint` and `npm run build`. The CI workflow runs the isolated emulator suites and Chromium browser gate. Always explicitly select the local demo project when running emulators. Merged PR #32 changed the default to the demo project and removed the npm deployment shortcut; explicit Firebase CLI deployment with other credentials remains an operator risk.

For manual competition rehearsal use the verified checkpoint-specific local launcher with fresh emulators and temporary private storage. The source entry point is `scripts/original-frontend-rehearsal.cjs --manual`; it is not a standalone launcher. Never run `firebase deploy` for this demo. Do not share temporary rehearsal credentials or use real identity documents. The team reported successful Windows execution at the accepted application checkpoint; Linux/macOS manual execution is not independently established.

## Remaining release gates

1. Current-tree credential guard accepted in CI #253; historical secret exposure and repository access remain separate checks.
2. Review genuine demonstration video, complete submission materials and verify judge access. The source archive file count was confirmed by the team; this is not a complete archive credential audit.
3. Hosted activation and production deployment settings remain separate gates. Preserve historical branches.

## Engineering references

The historical [backend roadmap](../Backend/docs/backend-roadmap.md), [architecture](../Backend/docs/system-architecture.md), [API](../Backend/docs/backend-api.md), [service registry](../Backend/docs/service-registry-api.md), [RBAC](../Backend/docs/rbac-authorization.md) and [LifePath acceptance](../Backend/docs/lifepath-acceptance.md) describe earlier milestones. Their original three-service scope is not the current expanded demonstration inventory. Preserve historical evidence; use this checkpoint and current source for release scope.

## Team

- [Poojana Kaveesh Sellahewa](https://github.com/teldigi5-wq) — **Lead Backend & AI Engineer** · System Architecture, Security Engineering & Platform Integration.
- Iqbal Fazlullah — **Frontend Developer** · Authentication & User Interface Development.
- Senith Kuruvitage — **Lead UI/UX Designer & Frontend Developer** · Interface Design & Service Experiences.

## Post-review hardening

PR #32 added deployment-default tests and pinned the three Leaflet pages to upstream SRI values. The subsequent directory-first follow-up removes these blocked map dependencies altogether rather than expanding the CSP. Bundled office records, filtering, profiles and user-initiated directions remain; embedded maps and unavailable geolocation controls are deliberately removed. Neither restricted CSP is expanded. Other external stylesheets, SDK imports and external assets have not been comprehensively pinned. Directory browser and safety coverage passed in the subsequent accepted main checkpoint, CI #253.

### Secret and AI boundaries

Local rehearsals may read opt-in provider keys from process environment variables. The separate hosted review uses environment-provided credentials, including a service-account JSON where configured. Never commit or disclose those values. A production migration should use platform-managed secrets and least-privilege workload identity where available; rotate any exposed credentials and review historical Git objects before changing repository visibility. No rotation or production migration is performed by this patch.

Natural LifePath text intentionally excludes digits as part of a conservative fictional-input boundary, not as a complete PII detector. Browser regression already checks that invalid numeric scenarios produce an explanation and do not send a provider request. Use spelled-out ages or other fictional descriptions; any relaxation requires privacy regression review.

### Deferred maintenance

Reformat security-sensitive hosted and integration modules in a separate reviewable series, then add typed interfaces and targeted tests before migrating runtime boundaries. Split large legacy service pages and audit references before deleting unused assets, including the committed robot model. Removing a file in a new commit does not remove it from Git history. A license requires agreement from the relevant rights holders. No history rewrite, license grant or public release is performed here.
