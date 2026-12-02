#!/usr/bin/env bash
# Deploy the VAWES API on a machine that already has this repo checked out.
#
#   bash backend/deploy.sh
#
# What it does:
#   1. Pulls the latest main from GitHub.
#   2. Makes sure the MySQL container is up and healthy.
#   3. Applies the additive, idempotent migrations (safe to run repeatedly).
#   4. Rebuilds and restarts the API container.
#   5. Waits until the API answers and checks the collaborator routes exist.
#
# Your reverse proxy (whatever serves https://api.vawes.app) is untouched;
# it keeps pointing at 127.0.0.1:5121.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

COMPOSE=(docker compose -f backend/docker-compose.yml)
API_URL="http://127.0.0.1:5121"

echo "==> Pulling latest from origin/main"
git pull --ff-only

echo "==> Starting MySQL"
"${COMPOSE[@]}" up -d mysql

echo "==> Waiting for MySQL to become healthy"
mysql_id="$("${COMPOSE[@]}" ps -q mysql)"
for _ in $(seq 1 60); do
  health="$(docker inspect -f '{{.State.Health.Status}}' "$mysql_id" 2>/dev/null || echo unknown)"
  [ "$health" = "healthy" ] && break
  sleep 2
done
if [ "${health:-}" != "healthy" ]; then
  echo "MySQL did not become healthy. Recent logs:"
  "${COMPOSE[@]}" logs --tail=50 mysql
  exit 1
fi

echo "==> Applying additive migrations (idempotent)"
for sql in recently-played-schema.sql playlist-collaborators-schema.sql; do
  echo "    - backend/$sql"
  "${COMPOSE[@]}" exec -T mysql sh -c \
    'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' < "backend/$sql"
done

echo "==> Building and restarting the API"
"${COMPOSE[@]}" up -d --build api

echo "==> Waiting for the API"
code="000"
for _ in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$API_URL/api/songs?pageSize=1" || true)"
  [ "$code" = "200" ] && break
  sleep 2
done

if [ "$code" != "200" ]; then
  echo "API did not answer with 200 (last: $code). Recent logs:"
  "${COMPOSE[@]}" logs --tail=80 api
  exit 1
fi

echo "==> API is up (HTTP 200)"
openapi=""
for _ in $(seq 1 15); do
  openapi="$(curl -s --max-time 5 "$API_URL/openapi/v1.json" || true)"
  [[ "$openapi" == *'playlists/{id}/collaborators'* ]] && break
  sleep 2
done
if [[ "$openapi" == *'playlists/{id}/collaborators'* ]]; then
  echo "==> Collaborator routes are present."
else
  echo "!! API is up but collaborator routes are missing — the image may be stale."
  exit 1
fi

echo
echo "Done. Collaboration is live on $API_URL (and therefore on api.vawes.app)."
