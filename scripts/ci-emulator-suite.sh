#!/usr/bin/env bash
set -euo pipefail

# Every test:ci command runs exactly once, in its original order.
# Fresh emulators between groups prevent accumulated state from leaking.
case "${1:-}" in
  foundation) suites='test:documents test:document-requests test:images test:extraction test:gemini test:rules test:api test:rbac test:registry test:storage test:consistency test:readiness' ;;
  applications) suites='test:applications' ;;
  remaining) suites='test:reviews test:tracking test:notifications test:frontend-client test:frontend-sdk' ;;
  browser) suites='' ;;
  *) echo 'Unknown CI emulator suite' >&2; exit 2 ;;
esac
if [[ "${2:-}" == --list && $# == 2 && "$1" != browser ]]; then
  printf '%s\n' $suites
  exit 0
fi
[[ $# == 1 && "${HARIMAGA_TEST_PROJECT:-}" == demo-harimaga-ai ]] || exit 2
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$root/Backend"
if [[ "$1" == browser ]]; then
  browser="$(command -v google-chrome || command -v chromium || command -v chromium-browser)"
  [[ "$browser" == /usr/bin/* && "$browser" =~ ^[a-zA-Z0-9_./-]+$ ]] || exit 2
  command="node ../scripts/original-frontend-rehearsal.cjs --smoke && node ../scripts/original-frontend-functional.cjs \"$browser\""
else
  command=''
  for suite in $suites; do
    command+="${command:+ && }npm --prefix functions run $suite"
  done
fi
umask 077
private_dir="$(node -e 'const fs=require("node:fs");const path=require("node:path");const os=require("node:os");const crypto=require("node:crypto");const dir=path.join(fs.realpathSync(os.tmpdir()),"harimaga-private-"+crypto.randomBytes(16).toString("hex"));fs.mkdirSync(dir,{mode:0o700});process.stdout.write(dir);')"
export HARIMAGA_PRIVATE_STORAGE_DIR="$private_dir"
cleanup() {
  local status=$?
  trap - EXIT
  if ! rm -f -- "$private_dir/documents.sqlite" "$private_dir/documents.sqlite-journal" "$private_dir/documents.sqlite-wal" "$private_dir/documents.sqlite-shm" || ! rmdir -- "$private_dir"; then
    echo 'CI private-storage cleanup failed' >&2
    exit 1
  fi
  exit "$status"
}
trap cleanup EXIT
[[ -d "$private_dir" && "$(stat -c %a "$private_dir")" == 700 ]]
printf 'CI_EMULATOR_BEGIN %s\n' "$1"
# Do not retry or force a successful exit. GNU timeout creates a process group
# and sends SIGKILL after the grace period if termination does not complete.
status=0
timeout --signal=TERM --kill-after=10s 6m firebase emulators:exec \
  --project demo-harimaga-ai --only auth,firestore,functions,storage \
  "$command" || status=$?
printf 'CI_EMULATOR_END %s exit=%s\n' "$1" "$status"
exit "$status"
