# LifePath — official source references and localized guidance

Checkpoint 22.03D. Source discovery: 2026-11-28.

This additive prototype guidance layer does not certify statutory requirements,
legal prerequisites, eligibility, current fees, processing times, or approval.
The suggested order is not a legal dependency. No live government integration,
network calls, government reservations, or live Gemini calls occur here.
Only new-passport prototype operations retain existing permissions.

## Evidence register

| Reference | Authority | Review status |
| --- | --- | --- |
| [passport](https://www.immigration.gov.lk/pages_e.php?id=8) | Department of Immigration and Emigration | `indexed_only` |
| [nic](https://drp.gov.lk/en/normal.php) | Department for Registration of Persons | `page_reviewed` |
| [birth](https://rgd.gov.lk/web/index.php/en/services/civil-registration/birth/obtain-certified-copies-translations) | Registrar General's Department | `page_reviewed` |
| [birthSearch](https://www.rgd.gov.lk/web/index.php/en/e-services/e-bmd) | Registrar General's Department | `page_reviewed` |
| [drivingNew](https://dmt.gov.lk/index.php?catid=12&id=48&itemid=164&lang=en&option=com_content&view=article) | Department of Motor Traffic | `indexed_only` |
| [drivingRenew](https://dmt.gov.lk/index.php?Itemid=180&id=49&lang=en&option=com_content&view=article) | Department of Motor Traffic | `indexed_only` |
| [vehicle](https://erl1.gov.lk/services/erl/es/erl/view/index.action) | Government e-Revenue Licence Service | `page_reviewed` |

`page_reviewed` means the public page was retrieved and inspected.
`indexed_only` means a current indexed official result was found, but direct
retrieval failed (Immigration timeout; DMT 403). These are candidate references,
not verified requirements. The vehicle portal displayed a service disruption
notice at review; no claim of online availability is made.

The research team must reopen the sources, confirm jurisdiction and procedure,
review Sinhala and Tamil wording, and formally sign off before any statutory
verification claim. All translations here are draft prototype guidance.

## Additive contract

The existing `planLifePath({fixtureId})` request is unchanged. Existing step
`title` and plan `disclaimer` remain English for compatibility. Each step adds
`localizedTitle: {en, si, ta}`, `officialSource` (null for internal demo actions),
and `translationStatus: "draft_pending_review"`. The plan adds localized
disclaimer and nullable localized clarification. Source URLs are static,
server-owned, not accepted from citizens or model responses. The frontend must
render plain text and treat references as external links, not auto-fetch them.
All safety flags remain unchanged. Step 22.03E will consume this contract.
