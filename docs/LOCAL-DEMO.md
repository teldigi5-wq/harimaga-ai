# Run the local competition demonstration

This repository is private. Obtain authorized access before cloning. The application is not a production government portal. Use only fictional records and disposable accounts.

## Requirements

- Node.js 24.22.1, Java 21 and Firebase CLI 15.37.0.
- Git and a Chromium-family browser.
- A fresh checkout with exact tracked file bytes (avoid automatic line-ending conversion, because the static server verifies blob hashes).
- Free loopback ports for Firebase emulators and the web server (8768). Stop other emulators first.

## Linux / macOS (Bash)

From the repository root, in a dedicated terminal:

```bash
(cd Backend/functions && npm ci && npm run lint && npm run build)
```

If this fails, do not continue. Start an isolated manual rehearsal using the same backend entry point as the CI smoke run:

```bash
(
  set -euo pipefail
  umask 077
  private_dir="$(node -e 'const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto");const dir=path.join(fs.realpathSync(os.tmpdir()),"harimaga-private-"+crypto.randomBytes(16).toString("hex"));fs.mkdirSync(dir,{mode:0o700});process.stdout.write(dir);')"
  cleanup() {
    rm -f -- "$private_dir/documents.sqlite" "$private_dir/documents.sqlite-journal" "$private_dir/documents.sqlite-wal" "$private_dir/documents.sqlite-shm"
    rmdir -- "$private_dir"
  }
  trap cleanup EXIT
  cd Backend
  env -i PATH="$PATH" HOME="$HOME" JAVA_HOME="${JAVA_HOME:-}" \
    HARIMAGA_TEST_PROJECT=demo-harimaga-ai \
    HARIMAGA_PRIVATE_STORAGE_DIR="$private_dir" \
    firebase emulators:exec --project demo-harimaga-ai \
    --only auth,firestore,functions,storage \
    'node ../scripts/original-frontend-rehearsal.cjs --manual'
)
```

Open http://127.0.0.1:8768/ in a fresh private browser window after the launcher prints its ready message. Use the generated citizen and officer credentials displayed in your own terminal. Never share them or record the terminal while they are visible. Sign out before switching accounts; press Enter in the terminal to end the rehearsal. No real transactions or live Gemini calls are enabled by these commands.

The POSIX manual command above is derived from the CI emulator runner; it has not been independently executed on Linux/macOS as a manual rehearsal. For Windows use the verified checkpoint-specific PowerShell launcher supplied with the preparation package, which exports exact Git blob bytes and uses private temporary storage. If using a different checkout, obtain the launcher for its exact accepted checkpoint.

## What to demonstrate

1. Sign in as the disposable citizen. Browse the services catalogue or use Hari AI local catalogue guidance.
2. Open the physical-service directory. Filter by service or district, choose an office and inspect its profile. Directions open an external map only when explicitly selected; directory information requires official confirmation.
3. Submit a fictional birth-certificate request, sign out, then sign in as the designated Registrar General officer to review it.
4. Return as the citizen, complete the sandbox payment and download the demonstration receipt.

The application is a synthetic prototype. The team reported successful opt-in live Gemini text and voice rehearsal at the accepted application checkpoint. The offline Bash instructions above do not enable live providers; official government integrations and hosted production activation remain separate. See [release evidence](RELEASE.md). A recording and screenshot gallery will be linked when genuine demonstration captures are available; no fabricated screenshots are supplied.
