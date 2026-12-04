#!/usr/bin/env bash
# Rebuilds the area branches (backend, frontend, adatbazis, dokumentacio) from a
# source branch, keeping only each area's files. Nothing is checked out, so the
# working tree and running dev servers are left alone.
#
#   bash scripts/area-branches.sh          # from dev
#   bash scripts/area-branches.sh release  # from another branch
#
# The area branches have their own history (unrelated to dev), so they can't be
# merged back into dev by mistake. Work happens on dev; these are snapshots.
set -euo pipefail

SOURCE="${1:-dev}"
SHORT="$(git rev-parse --short "$SOURCE")"
COMMON='README\.md$|\.gitattributes$|\.gitignore$'

declare -A AREA=(
  [backend]='backend/Vawes/|backend/Vawes\.Tests/|backend/docker-compose[^/]*\.yml$|backend/[^/]*\.sh$|backend/\.env\.example$|\.dockerignore$'
  [frontend]='src/|public/|tests/|\.github/|index\.html$|upload\.html$|vite\.config\.js$|package(-lock)?\.json$|\.env\.(example|test)$'
  [adatbazis]='backend/[^/]*\.sql$|backend/migrations/|backups/'
  [dokumentacio]='docs/|design-previews/|[^/]*\.(pptx|docx)$'
)

ALL_FILES="$(git ls-tree -r --full-tree "$SOURCE")"
INDEX="$(mktemp)"
trap 'rm -f "$INDEX"' EXIT

for name in backend frontend adatbazis dokumentacio; do
  rm -f "$INDEX"
  printf '%s\n' "$ALL_FILES" \
    | RE="^(${COMMON}|${AREA[$name]})" awk -F'\t' '$2 ~ ENVIRON["RE"]' \
    | GIT_INDEX_FILE="$INDEX" git update-index --add --index-info
  tree="$(GIT_INDEX_FILE="$INDEX" git write-tree)"

  parent=()
  if git rev-parse -q --verify "refs/heads/$name" >/dev/null \
     && ! git merge-base "$SOURCE" "$name" >/dev/null 2>&1; then
    if [ "$(git rev-parse "$name^{tree}")" = "$tree" ]; then
      echo "$name: up to date"
      continue
    fi
    parent=(-p "$name")
  fi

  commit="$(git commit-tree "$tree" "${parent[@]}" -m "$name: sync from $SOURCE ($SHORT)")"
  git update-ref "refs/heads/$name" "$commit"
  echo "$name: $(git ls-tree -r --name-only "$commit" | wc -l) files -> $(git rev-parse --short "$commit")"
done

# Files on the source branch that belong to no area (besides this script).
printf '%s\n' "$ALL_FILES" | cut -f2 \
  | grep -Ev "^(${COMMON}|${AREA[backend]}|${AREA[frontend]}|${AREA[adatbazis]}|${AREA[dokumentacio]}|scripts/)" \
  | sed 's/^/not in any area: /' || true
