#!/usr/bin/env bash
# Deploy the VAWES API on a machine that already has this repo checked out.
#
#   bash backend/deploy.sh
#
# What it does:
#   1. Pulls the latest commits of the branch that is checked out (release).
#   2. Makes sure the MySQL container is up and healthy.
#   3. Saves a copy of the database to backups/ (not tracked by git) and stops if that fails.
#   4. Applies the additive, idempotent migrations (backend/migrations/*.sql included)
#      and refuses to restart the API if the database is missing columns or tables.
#   5. Keeps the running API image as vawes-api:previous, then rebuilds and restarts the API.
#   6. Waits until the API answers and checks the collaborator routes exist.
#
# Your reverse proxy (whatever serves https://api.vawes.app) is untouched;
# it keeps pointing at 127.0.0.1:5121.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

COMPOSE=(docker compose -f backend/docker-compose.yml)
API_URL="http://127.0.0.1:5121"

branch="$(git branch --show-current)"
if [ "$branch" != "release" ]; then
  echo "!! This is branch '$branch', but the live server runs 'release'. Run: git checkout release"
  exit 1
fi

echo "==> Pulling latest from origin/release"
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

run_sql() {
  "${COMPOSE[@]}" exec -T mysql sh -c \
    'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" "$@"' mysql "$@"
}

echo "==> Saving a copy of the database"
mkdir -p backups
backup="backups/vawe-$(date +%Y-%m-%d-%H%M%S).sql"
# It holds e-mail addresses and password hashes, so only this account may read it.
(umask 077 && "${COMPOSE[@]}" exec -T mysql sh -c \
  'mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --no-tablespaces --single-transaction "$MYSQL_DATABASE"' > "$backup")
# mysqldump writes this line last, so without it the copy is cut short.
if ! tail -n 1 "$backup" | grep -q "Dump completed"; then
  echo "!! The database copy is not complete. Nothing was changed."
  exit 1
fi
echo "    - $backup"

echo "==> Applying additive migrations (idempotent)"
for sql in backend/recently-played-schema.sql backend/playlist-collaborators-schema.sql backend/migrations/*.sql; do
  [ -f "$sql" ] || continue
  echo "    - $sql"
  run_sql < "$sql"
done

echo "==> Checking the users table has the columns the API expects"
missing="$(run_sql -N -e "SELECT 2 - COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME IN ('is_owner', 'profile_style');" | tr -d '[:space:]')"
if [ "$missing" != "0" ]; then
  echo "!! users.is_owner / users.profile_style are missing. Not restarting the API (logins would break)."
  exit 1
fi

echo "==> Checking the columns and tables the 2.0 API expects"
found="$(run_sql -N -e "SELECT
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND (
    (TABLE_NAME = 'songs' AND COLUMN_NAME = 'is_ai') OR
    (TABLE_NAME = 'recently_played' AND COLUMN_NAME IN ('seconds_listened', 'is_hidden')))) +
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME IN ('playlist_changes', 'listening_prefs'));" | tr -d '[:space:]')"
if [ "$found" != "5" ]; then
  echo "!! The database is missing part of the 2.0 update ($found of 5 found). Not restarting the API."
  exit 1
fi

old_api="$("${COMPOSE[@]}" ps -q api)"
if [ -n "$old_api" ]; then
  echo "==> Keeping the running version as vawes-api:previous"
  docker tag "$(docker inspect -f '{{.Image}}' "$old_api")" vawes-api:previous
fi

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
echo "Done. The API is live on $API_URL (and therefore on api.vawes.app)."
