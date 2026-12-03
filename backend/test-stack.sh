#!/usr/bin/env bash
# Run the TEST stack (backend/docker-compose.test.yml) next to production.
#
#   bash backend/test-stack.sh up      # build the checked-out code, start, seed if empty
#   bash backend/test-stack.sh seed    # (re)copy the song catalog from production
#   bash backend/test-stack.sh logs    # follow the test API logs
#   bash backend/test-stack.sh down    # stop it (keeps the test database)
#   bash backend/test-stack.sh reset   # stop it and delete the test database
#
# Then run the frontend against it with:  npm run dev:test   (http://localhost:5174)
#
# Seeding copies ONLY the catalog (artists, albums, songs) from production.
# Users, playlists, follows, favorites and history are created empty, so no
# personal data or password hashes ever land in the test database.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

TEST=(docker compose -f backend/docker-compose.test.yml)
PROD=(docker compose -f backend/docker-compose.yml)
TEST_SQL='mysql -uvawes_test -pvawes-test-only vawe'

wait_for_test_db() {
  for _ in $(seq 1 60); do
    if "${TEST[@]}" exec -T mysql sh -c "$TEST_SQL -e 'SELECT 1'" >/dev/null 2>&1; then return 0; fi
    sleep 2
  done
  echo "Test MySQL did not become ready." >&2
  exit 1
}

seed() {
  echo "==> Copying schema (all tables, no rows) from production"
  "${PROD[@]}" exec -T mysql sh -c \
    'mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --no-tablespaces --single-transaction --no-data "$MYSQL_DATABASE" 2>/dev/null' \
    | "${TEST[@]}" exec -T mysql sh -c "$TEST_SQL 2>/dev/null"

  echo "==> Copying the song catalog (artists, albums, songs) from production"
  "${PROD[@]}" exec -T mysql sh -c \
    'mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --no-tablespaces --single-transaction --no-create-info "$MYSQL_DATABASE" artists albums songs 2>/dev/null' \
    | "${TEST[@]}" exec -T mysql sh -c "$TEST_SQL 2>/dev/null"

  "${TEST[@]}" exec -T mysql sh -c "$TEST_SQL -N -e 'SELECT CONCAT(COUNT(*), \" songs copied\") FROM songs' 2>/dev/null"
}

case "${1:-up}" in
  up)
    echo "==> Building and starting the test stack from branch: $(git branch --show-current)"
    "${TEST[@]}" up -d --build
    wait_for_test_db
    count="$("${TEST[@]}" exec -T mysql sh -c "$TEST_SQL -N -e 'SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = \"songs\"' 2>/dev/null" || echo 0)"
    if [ "${count//[^0-9]/}" = "0" ]; then
      seed
      "${TEST[@]}" restart api   # let the API apply its startup schema upgrades on the seeded DB
    fi
    echo "==> Test API: http://localhost:5122/api   (frontend: npm run dev:test -> http://localhost:5174)"
    ;;
  seed) wait_for_test_db; seed ;;
  logs) "${TEST[@]}" logs -f api ;;
  down) "${TEST[@]}" down ;;
  reset) "${TEST[@]}" down -v ;;
  *) echo "Usage: $0 {up|seed|logs|down|reset}" >&2; exit 1 ;;
esac
