# Live App Check probe — operator-only acceptance

The live provider requires a normal browser on the exact registered HTTPS domain. The existing remediation deployment intentionally has `default-src 'none'`; it cannot issue App Check tokens. Do not bypass its CSP, browser warnings, domain verification, or Vercel protection. Do not use the debug provider or add localhost to the production key.

The next stage requires approval of a narrowly scoped diagnostic page on the registered domain, preserving the remediation homepage and Google verification file. No application routes, login forms, government impersonation, live Gemini, citizen data, or backend credential material should be exposed. Review CSP, access restrictions, quota impact, and rollback before any deployment.

The page must use the registered Firebase config and real reCAPTCHA Enterprise provider with the pinned browser SDK. Acquire one ordinary token with getToken and one fresh limited-use token with getLimitedUseToken. Tokens must be transferred only to an operator-local verification process, not printed to browser logs, chat, GitHub, files, URLs or telemetry. Do not use any real citizen account.

`Backend/functions/tools/app-check-live-probe.cjs` is a local verifier, excluded from hosted build packaging. Run it only after an approved token acquisition mechanism exists, with installed locked dependencies, an existing dedicated service-account credential path, and a bounded JSON payload on stdin with exactly standardToken and limitedToken. It uses the production validation helper and independently requires the provider to confirm alreadyConsumed on the second limited-use check. An outage does not count as replay rejection. No tokens or private keys are printed. The only success output is a boolean report.

The accompanying CI tests use mock tokens and do not contact Google. Real provider, deployed gateway binding and browser acceptance remain unverified. Do not deploy the current review build.
