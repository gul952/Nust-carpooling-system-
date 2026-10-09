#!/usr/bin/env bash
# Publish a scrubbed workflow log to the private `ci-logs` branch so it can be
# read without downloading raw Actions logs. Usage: publish-log.sh <name> <file>
set -euo pipefail
NAME="$1"; FILE="$2"
[ -f "$FILE" ] || { echo "no log file, skipping"; exit 0; }

# Scrub anything that looks like a connection string or credential.
python3 - "$FILE" <<'PY'
import re, sys
p = sys.argv[1]
s = open(p, errors="replace").read()
s = re.sub(r"postgres(?:ql)?://\S+", "postgres://***", s)
s = re.sub(r"npg_[A-Za-z0-9]+", "***", s)
open(p, "w").write(s[-60000:])
PY

TMP="$(mktemp -d)"
REPO_URL="$(git config --get remote.origin.url)"
git clone --quiet --depth 1 --branch ci-logs "$REPO_URL" "$TMP" 2>/dev/null || {
  git init --quiet "$TMP"; git -C "$TMP" checkout --quiet -b ci-logs
  git -C "$TMP" remote add origin "$REPO_URL"
}
# Reuse the credentials checkout configured.
HDR="$(git config --get http.https://github.com/.extraheader || true)"
[ -n "$HDR" ] && git -C "$TMP" config http.https://github.com/.extraheader "$HDR"
cp "$FILE" "$TMP/${NAME}.log"
git -C "$TMP" config user.name "github-actions[bot]"
git -C "$TMP" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git -C "$TMP" add -A
git -C "$TMP" commit --quiet -m "log: ${NAME} (run ${GITHUB_RUN_ID:-local})" || exit 0
git -C "$TMP" push --quiet origin ci-logs
