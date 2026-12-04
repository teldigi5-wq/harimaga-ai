# HARIMAGA AI - Secure Page Sessions

## Scope

Local emulator prototype using synthetic accounts.

The existing in-memory client remains supported.

Multi-page authentication is provided by:

Frontend/js/integration/page-bootstrap.mjs

## Frontend integration

Import the shared page client using the appropriate
relative path for the current page.

Call and await:

    const session = await client.restoreSession();

Do not display protected information until the
session has been restored and verified.

Anonymous users must be directed to the login page.

Login:

    await client.signIn(email, password);

Protected operations:

    await client.call(endpoint, request);

Logout:

    await client.signOut();

Clear private interface state and navigate away only
after handling the logout result.

If logout fails, keep the interface locked and
inform the user that logout could not be confirmed.

Do not treat browser redirects as authentication.

## Security boundaries

Firebase manages tab-scoped authentication persistence.

A non-secret session marker controls restoration
after successful backend authorization.

The marker is not an identity credential.

Each restored account must obtain its authorization
context from the backend.

Never trust browser-defined roles or department IDs.

Never manually store credentials, identity numbers,
documents or personal profiles in browser storage.

Render private and AI-generated content safely.

## Verified results

Automated regression: 750/750.
Automated test groups: 27.
Frontend client tests: 18/18.
Direct access-denial checks: 390.

Real browser session acceptance:

- Citizen login.
- Cross-page navigation.
- Page refresh.
- Logout.
- Denied access after logout.
- Officer login.
- Officer session restoration.
- Disabled officer session rejected.

Browser acceptance evidence:

harimaga-session-browser-20261127-214648.log

SHA-256:

E58D493EE0DA43AD57F8F589CD5EB02E1A0B694F7953B2E9B30702B9E6C27B01

## Government identity boundaries

Account authentication is not legal identity proofing.

No automatic NIC, passport or licence issuance.

No AI-based government approval.

Mandatory government inspections remain required.

Do not use legacy simulated government verification
or fabricated application tracking interfaces.

## Limitations

This is a local synthetic-data prototype.

Browser persistence is not an HttpOnly server session.

The restoration marker is a client-side safeguard
and is not a server-side security boundary.

Simultaneous marker-cleanup and SDK logout failure
requires additional production security controls.

The disabled-account browser test demonstrates
failed session restoration, not every possible
revoked-token replay scenario.

Production App Check, independent security review,
data protection and government authorization remain
outstanding.

The teammate-designed frontend pages still require
secure integration and browser acceptance.

## Regression evidence

harimaga-session-regression-20261127-220318.log

SHA-256: FD7B671B8FC43D1F4DE9285828B98BBBA6DB5FDC04C78F6475985A8198D8EC46
