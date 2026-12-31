#!/usr/bin/env bash
# Daily scrape of the shops that answer GitHub Actions with 403, run on a home
# computer by a systemd timer from a separate clone, never from a working tree.
#   scripts/scrape-local.sh 3d4u esunua
# Everything sits in main() because the script updates its own file.
set -euo pipefail

PUSH_URL=git@github.com:arximus88/3d-filament.git

main() {
  cd "$(dirname "$0")/.."
  # It discards local changes, so refuse to run in anything but its own clone.
  [ -f .git/scrape-clone ] || { echo "not the scrape clone: $PWD" >&2; exit 2; }
  exec 9>.git/scrape.lock
  flock -n 9 || { echo "already running"; exit 0; }
  export GIT_SSH_COMMAND="ssh -o BatchMode=yes -o ConnectTimeout=20"

  # The SSH key is usable only after login, and the network may still be waking
  # up: wait for both (12 h at most) before the long scrape, not after it.
  local i
  for i in $(seq 1 144); do
    git fetch -q origin main && git reset -q --hard origin/main &&
      git push -q --dry-run "$PUSH_URL" HEAD:main 2>/dev/null && break
    [ "$i" -lt 144 ] || { echo "no access to GitHub for 12 h" >&2; exit 1; }
    [ "$i" -gt 1 ] || echo "waiting for access to GitHub"
    sleep 300
  done

  # Someone may push during the scrape; the data files would conflict, so
  # start over from the new state instead of merging.
  for i in 1 2 3; do
    git fetch -q origin main && git reset -q --hard origin/main
    bun install --frozen-lockfile --silent
    bun run scrape "$@" # fails, and stops here, when no shop answered
    bun test
    git add src/data
    git diff --cached --quiet && { echo "no changes"; exit 0; }
    git commit -q -m "chore(data): local update of $* $(date +%F)"
    git push -q "$PUSH_URL" HEAD:main && { echo "published"; exit 0; }
    echo "push rejected, attempt $i"
  done
  exit 1
}

main "$@"
exit
