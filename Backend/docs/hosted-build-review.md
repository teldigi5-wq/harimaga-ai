# Hosted build review (17C-4B)

This checkpoint reconstructs the Vercel Build Output API v3 shape from the accepted source and previously deployed Node 24 function layout. It is a **review-only build**, not deployment authorization.

Run on Linux x64 with Node 24, after `npm ci` and `npm run build` in Backend/functions:

```sh
node --test scripts/build-hosted-review.test.cjs
```

The build pins 115 static files to the existing allowlist, preserves the Search Console verification file, installs production dependencies in an isolated function tree, and uses only the new gateway entry. The test removes the temporary output. The standalone script retains output for inspection, outside .vercel/output.

The public config is deliberately absent. Do not deploy this layout. Actual provider registration, validated schema-v2 public configuration, hosted CSP/browser verification, IAM and replay-risk assessment, platform routing tests, deployed rules and privileged admission remain required. No real credentials, environment file, live Gemini access or cloud configuration changes are included. Vercel must stay disconnected from GitHub. Do not overwrite the static remediation deployment.

The previous hosted deployment used Node 24 x64 and an api/gateway.mjs Web Request handler. This candidate removes its old transport in favor of hostedServerEntry.cjs, which now wraps hostedGatewayAdapter.cjs. Only /api/gateway is intended to be exposed. The local review server and competition archive are not changed.

The CSP is a restrictive **candidate** based on Firebase Auth/App Check and reCAPTCHA endpoints. It is not certified against actual browser traffic. Do not loosen it indiscriminately if a browser fails.

### 17C-6R pinned SDK compatibility

The exact Firebase App Check browser SDK 13.4.0 retrieved by the operator contains https://content-firebaseappcheck.googleapis.com; the prior hosted candidate CSP omitted it. The candidate connect-src now adds that exact HTTPS origin, with all previous sources and other directives unchanged. A regression assertion pins the complete connection-source inventory. No public deployment or live token acceptance follows from this source correction alone.
