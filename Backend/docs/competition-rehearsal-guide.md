# HARIMAGA AI — local competition rehearsal

## Accepted evidence

Source checkpoint `12316a7169ee8a63603bb2c9cb437ae5bdb3e04c`, CI runs 184 and 185: both successful. PR run 185 verified 849 backend tests, 418 HTTP boundary assertions, 136 offline browser assertions, and 271 signed-in browser assertions. 1,674 passing tests/assertions across the four suites. All 11 functional stages passed; 115 pinned frontend assets. Zero npm audit vulnerabilities reported at that run.

## Scope

This is a local synthetic-data competition candidate, not a production release. No public restoration, live Gemini, real government services, active-slot counter advancement or hosted staff provisioning is authorized or demonstrated by the acceptance. Preserve the existing accepted baseline as fallback.

## Windows preparation

Use a separate clean checkout of the latest CI-passing competition branch commit (not the existing working directory), with Git core.autocrlf=false so the exact pinned file bytes match. Node 24.22.1, Java 21, Firebase CLI 15.37.0 match CI. Run npm ci and npm run build inside Backend/functions. From checkout root, run node scripts/competition-demo-server.test.cjs. Do not continue if the HTTP gate fails.

## Rehearsal startup

Use a fresh shell, no cloud credentials or live Gemini flags. Create a unique private directory directly under the canonical OS temp directory, named harimaga-private- followed by 32 lowercase hexadecimal characters; set HARIMAGA_PRIVATE_STORAGE_DIR to that directory and HARIMAGA_TEST_PROJECT=demo-harimaga-ai. Set all three live LifePath flags to false. Never reuse a previous private directory. Start from Backend:

```
firebase emulators:exec --project demo-harimaga-ai --only auth,firestore,functions,storage "node ../scripts/competition-rehearsal.cjs --manual"
```

No --import or --export-on-exit. Stop if emulator ports already in use; do not terminate unrelated processes. The launcher rejects nonlocal endpoints, cloud credentials, existing accounts and key collections, or nonempty private storage. It prints two random disposable local logins only in manual mode. Open http://127.0.0.1:8768/ in a fresh private browser window. Internet is needed for the pinned Firebase browser SDK; local backend operations use emulators. Never send the generated passwords in chat or capture them in the pitch video.

## Demonstration sequence

1. Homepage: show independent student prototype and fictional-only notice.
2. Citizen login: use local citizen credentials, select passport service and new passport.
3. Evaluate empty checklist; upload bundled synthetic NIC and birth certificate; run readiness assessment; acknowledge and submit internal review.
4. Application tracking: show internal status, then sign out.
5. Officer login: locate submitted application, claim review, inspect both bound evidence images, acknowledge and record internal review outcome; sign out.
6. Citizen login: verify the internal outcome and notifications in English, Sinhala and Tamil.
7. Appointments: choose eligible application and a future slot before evidence expiry, acknowledge, reserve and read personal queue. Optionally show officer future queue (counter advancement must remain disabled). Return as citizen and cancel reservation, if demonstrating capacity release.
8. LifePath: demonstrate consent and invalid-input rejection, then honest unavailability with live classifier disabled. No simulated answer is substituted in the natural-language UI. Actual live AI acceptance is separate and must not be claimed.

Sign out, close private browser window and press Enter in rehearsal terminal. The session times out after 45 minutes; the launcher removes its Auth accounts and officer grant, and the emulator process terminates. Discard the isolated SQLite files in the dedicated directory after emulator exit. No production or user records are touched.

## Acceptance checklist

Manual startup and visual rehearsal remain required even after CI smoke passes. Record commit, CI links, browser version, start/finish, pass/fail for each step, and any defects. Do not record passwords or tokens. Capture a backup video using only fictional records and verified functionality. Live AI and hosted restoration are explicitly not accepted.
