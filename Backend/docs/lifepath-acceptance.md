# HARIMAGA AI — LifePath acceptance and handoff

Checkpoint 22.03E3B | 2026-11-28 | `feature/lifepath-ai`

## Scope and baseline

This local synthetic-data prototype extends `feature/government-service-safety` at `a9322051cd0194cd69f6ce4412e583d2dbba6e30` (PR #23 baseline). It adds the citizen-only `planLifePath` callable, an immutable catalog of eleven advisory journeys and a clarification fallback, restricted Gemini classification of six server-owned fixtures, localized guidance (English, Sinhala, Tamil), official-source references, and shared-client and browser rendering integration.

No arbitrary citizen text, real citizen documents, government submissions, official bookings, issuance, or legal eligibility decisions are supported by LifePath. Default inference is simulated. Live mode is explicitly authorized, emulator-only, disabled in CI, and restricted to a designated synthetic citizen with a server-held key and transactional six-attempt budget. The budget is scoped to the emulator database lifetime, not production billing. Provider errors are not simulated successes. No automatic retries.

## Local acceptance results

| Checkpoint | Result |
| --- | --- |
| Consolidated CI regression | 834/834 across 27 groups; zero failures, cancellations, skips or TODOs |
| Previous Smart Access baseline | 793 tests; LifePath adds 41 distinct automated tests |
| Application/safety unit regression | 88/88 |
| Shared frontend client tests | 23/23 |
| Direct access-denial checks | 565 cumulative; includes 25 LifePath quota and 25 live budget checks |
| Callable endpoints | 28 |
| Standalone live Gemini | 6/6 approved fixtures, three languages |
| Live authenticated callable via real Firebase SDK | 6/6; seventh attempt denied; disabled account denied |
| Browser acceptance | Passed in simulated mode; no live budget, applications or appointments created |
| Source fingerprints | 20/20 reconciled after regression |

Manual and live acceptance results are separate from the automated 834-test count. Fixture accuracy is not a general multilingual performance estimate. The first live smoke run failed safely with an unavailable response; a one-request diagnostic succeeded and a subsequently authorized six-fixture run passed. The initial consolidated parser counted 354 TAP tests only; read-only reconciliation recovered 480 additional tests in 11 non-TAP summaries from the same successful log. No regression rerun was needed.

## Evidence ledger

Evidence was produced locally, not in hosted CI. SHA-256 fingerprints below identify the original artifacts. Keep raw logs privately outside Git; never commit credentials, tokens, private storage, or emulator logs.

| Evidence | SHA-256 |
| --- | --- |
| `harimaga-lifepath-e2a-20261128-104502.log` | `38BF28E3050C65E8C8A933E211382D007B8EE254C619F03F081CA8199D113A54` |
| `harimaga-lifepath-e2b1-20261128-104849.log` | `089A527622547420BFA870807FE1711F01F50FE8C9A827F4FE6688514CDFC7FB` |
| `harimaga-lifepath-e2b2-20261128-105520.log` | `37851624CF2E957E60F33D33B4563101FBE82A3228466CBB44F1A9FC53F3DBD1` |
| `harimaga-lifepath-e3a-20261128-105925.log` | `48DE5F8E52C595A27FD76C4C0EBF4654DEEFBF195F6DA08AD9D0002019A717FA` |
| `lifepath.live.smoke.cjs` | `D07B15C557D1638CBF2C5B0AD7324BAFB32162336F2A3C60CCBB7210BA44D15F` |
| `lifepath.live-callable.manual.cjs` | `ED958BA7749CEE92762EFB98D10DC357598C82C2FD247D5C4FD0DD9A568C3F7B` |
| `lifepath.browser.manual.cjs` | `4D877F3DB6AC0CB3A82D3B607524454F3A49CA0A1B3DBF865F1DC7FA85AA98AD` |

## Frontend handoff

Use the existing `Frontend/js/integration/page-bootstrap.mjs` client and await `client.restoreSession()`. Require a verified citizen session. Call `client.call("planLifePath", {fixtureId: "en_nic_loss"})` with one of the six approved fixture IDs: `en_nic_loss`, `en_birth_missing`, `en_ambiguous`, `si_nic_loss`, `ta_passport_renew`, `en_injection`. No live-mode flags, credentials, roles, or free-form text in the request. Use `renderLifePath(container, result, lang)` from `lifepath-view.mjs` with `en`, `si`, or `ta`. Keep the container cleared on logout and on failure; do not cache plans across sessions. Treat `classificationStatus: unavailable` as a provider failure, and classified `unknown` as a request for clarification. Never automatically execute the proposed steps. See [API integration](lifepath-api-integration.md) and [official sources](lifepath-official-sources.md).

## Outstanding limitations and release boundaries

- Actual teammate-designed citizen portal integration and product-level UX acceptance are outstanding. The browser harness is an isolated engineering page.
- Sinhala and Tamil translations are draft pending human review. Source references do not establish statutory requirements; indexed-only references require further review.
- App Check, production privacy/security review, durable billing controls, and production deployment are outside the verified scope.
- Hosted CI and review of the stacked pull request remain pending. Do not target main directly while the prerequisite branch is unmerged without coordinating the stack.
- No public deployment or government endorsement is implied by these acceptance results.
