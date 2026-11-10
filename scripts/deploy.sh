#!/usr/bin/env bash
# Deploys the game to the Lightsail server. Run from Git Bash at the repo root:
#
#   scripts/deploy.sh              build, upload, switch, restart, check
#   scripts/deploy.sh --rollback   go back to the previous release
#   scripts/deploy.sh --skip-checks  skip the type check (build still runs)
#
# Settings come from deploy.config (git-ignored); copy deploy.config.example to start.
# The server's .env (database password, TIME_SCALE, ...) lives only on the server and is never touched.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f deploy.config ]; then
  echo "deploy.config not found. Copy deploy.config.example to deploy.config and fill it in." >&2
  exit 1
fi
# shellcheck disable=SC1091
. ./deploy.config
: "${DEPLOY_HOST:?set DEPLOY_HOST in deploy.config}"
: "${DEPLOY_KEY:?set DEPLOY_KEY in deploy.config}"
DEPLOY_USER="${DEPLOY_USER:-ubuntu}"
DEPLOY_URL="${DEPLOY_URL:-}"
KEEP="${DEPLOY_KEEP:-5}"
KEY="${DEPLOY_KEY/#\~/$HOME}"

SSH=(ssh -i "$KEY" -o ConnectTimeout=15 "$DEPLOY_USER@$DEPLOY_HOST")

# ---- run on the server as lotus: point `current` at a release and restart, with a health check ----
remote_switch() { # $1 = release dir name
  "${SSH[@]}" "bash -s $1" <<'REMOTE'
set -e
NEW="$1"; ROOT=/opt/lotus
L="sudo -u lotus"
PREV=$($L readlink "$ROOT/current" || true)
$L ln -sfn "$ROOT/releases/$NEW" "$ROOT/current"
sudo systemctl restart lotus
for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3000/health >/dev/null 2>&1; then echo "healthy after ${i}s"; exit 0; fi
  sleep 1
done
echo "NOT healthy, switching back to $PREV" >&2
[ -n "$PREV" ] && $L ln -sfn "$PREV" "$ROOT/current" && sudo systemctl restart lotus
exit 1
REMOTE
}

if [ "${1:-}" = "--rollback" ]; then
  CUR=$("${SSH[@]}" 'basename $(sudo -u lotus readlink /opt/lotus/current)')
  PREVREL=$("${SSH[@]}" "sudo -u lotus ls -1 /opt/lotus/releases | sort | grep -B1 -x $CUR | head -1")
  if [ -z "$PREVREL" ] || [ "$PREVREL" = "$CUR" ]; then echo "No earlier release to roll back to." >&2; exit 1; fi
  echo "Rolling back $CUR -> $PREVREL"
  remote_switch "$PREVREL"
  exit 0
fi

# ---- local checks and build ----
if [ "${1:-}" != "--skip-checks" ]; then
  echo "==> Type check"
  pnpm -r exec tsc --noEmit
fi
echo "==> Build web"
pnpm --filter @game/web build

REL="r$(date +%Y%m%d-%H%M%S)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
echo "==> Pack $REL"
tar czf "$TMP/release.tgz" \
  package.json pnpm-lock.yaml pnpm-workspace.yaml \
  apps/server/package.json apps/server/src \
  apps/web/package.json apps/web/dist \
  packages/engine/package.json packages/engine/src \
  packages/world/package.json packages/world/src \
  packages/shared/package.json packages/shared/src
echo "    size $(du -h "$TMP/release.tgz" | cut -f1)"

echo "==> Upload"
scp -q -i "$KEY" "$TMP/release.tgz" "$DEPLOY_USER@$DEPLOY_HOST:/tmp/release.tgz"

echo "==> Unpack and install dependencies on the server"
"${SSH[@]}" "sudo -u lotus bash -s $REL" <<'REMOTE'
set -e
REL="$1"; export HOME=/opt/lotus
D=/opt/lotus/releases/$REL
mkdir -p "$D"
tar xzf /tmp/release.tgz -C "$D"
cd "$D"
pnpm install --prod --frozen-lockfile 2>&1 | tail -2
REMOTE

echo "==> Switch and restart"
remote_switch "$REL"

echo "==> Clean old releases (keep $KEEP)"
"${SSH[@]}" "rm -f /tmp/release.tgz; sudo -u lotus bash -c 'cd /opt/lotus/releases && ls -1 | sort | head -n -$KEEP | xargs -r rm -rf; ls -1'"

if [ -n "$DEPLOY_URL" ]; then
  echo "==> Public check: $DEPLOY_URL"
  curl -fsS "$DEPLOY_URL/api/health" && echo
fi
echo "Deployed $REL"
