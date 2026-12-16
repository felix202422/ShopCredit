#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# ShopCredit - database backup (pg_dump) with rotation.
#
# Usage:
#   ./scripts/backup.sh                 # dump to ./backups/shopcredit-<ts>.dump
#   ./scripts/backup.sh /path/to/dir    # dump elsewhere
#   KEEP=14 ./scripts/backup.sh         # keep the newest 14 backups (default 14)
#
# DATABASE_URL is read from backend/.env (or the environment). The dump is
# custom format (-Fc): compressed, and restorable with pg_restore.
# ---------------------------------------------------------------------------
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$REPO_ROOT/backend"
OUT_DIR="${1:-$REPO_ROOT/backups}"
KEEP="${KEEP:-14}"

# --- resolve DATABASE_URL ---------------------------------------------------
if [[ -z "${DATABASE_URL:-}" && -f "$BACKEND_DIR/.env" ]]; then
  DATABASE_URL="$(grep -E '^DATABASE_URL=' "$BACKEND_DIR/.env" | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'")"
fi
if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is not set and backend/.env was not found." >&2
  exit 1
fi

# Prisma appends "?schema=public", which libpq rejects as an unknown URI query
# parameter. Drop only that parameter and keep the rest (sslmode, options...).
DUMP_URL="$DATABASE_URL"
if [[ "$DATABASE_URL" == *\?* ]]; then
  base="${DATABASE_URL%%\?*}"
  query="${DATABASE_URL#*\?}"
  kept=""
  IFS='&' read -ra pairs <<< "$query"
  for pair in "${pairs[@]}"; do
    if [[ -z "$pair" || "$pair" == schema=* ]]; then continue; fi
    kept="${kept:+$kept&}$pair"
  done
  DUMP_URL="$base${kept:+?$kept}"
fi

mkdir -p "$OUT_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT_FILE="$OUT_DIR/shopcredit-$STAMP.dump"

# Never leave a partial/empty dump behind if pg_dump fails.
trap 'rm -f "$OUT_FILE"' ERR

echo "Backing up to $OUT_FILE ..."
pg_dump --dbname="$DUMP_URL" --format=custom --no-owner --no-privileges --file="$OUT_FILE"

# --- verify the dump is non-empty and restorable ----------------------------
SIZE="$(wc -c < "$OUT_FILE" | tr -d ' ')"
if [[ "$SIZE" -lt 1024 ]]; then
  echo "ERROR: dump looks too small ($SIZE bytes) - treating as failure." >&2
  rm -f "$OUT_FILE"
  exit 1
fi
pg_restore --list "$OUT_FILE" > /dev/null
echo "OK: $(numfmt --to=iec "$SIZE" 2>/dev/null || echo "$SIZE bytes") written, archive readable."

# --- rotate -----------------------------------------------------------------
cd "$OUT_DIR"
ls -1t shopcredit-*.dump 2>/dev/null | tail -n "+$((KEEP + 1))" | while read -r old; do
  echo "Pruning old backup: $old"
  rm -f "$old"
done

echo "Done. Newest backups:"
ls -1t shopcredit-*.dump 2>/dev/null | head -5
