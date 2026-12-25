#!/usr/bin/env bash
set -euo pipefail

# Restore a Signeva PostgreSQL backup into a TARGET database.
# Usage: DATABASE_URL=postgresql://... scripts/restore-db.sh backups/signeva-....dump [--confirm]
: "${DATABASE_URL:?Set DATABASE_URL to the TARGET database (never production without approval)}"
file="${1:-}"
confirm="${2:-}"
if [ -z "$file" ] || [ ! -f "$file" ]; then
  echo "Usage: DATABASE_URL=... scripts/restore-db.sh <backup.dump|backup.dump.gpg> --confirm" >&2
  exit 2
fi
if [ "$confirm" != "--confirm" ]; then
  echo "Restore is destructive for objects in the target database. Re-run with --confirm to proceed." >&2
  exit 2
fi
if ! command -v pg_restore >/dev/null 2>&1; then
  echo "pg_restore is not installed." >&2
  exit 127
fi

if [ -f "$file.sha256" ]; then
  sha256sum -c "$file.sha256"
fi

restore_file="$file"
tmp=""
if [[ "$file" == *.gpg ]]; then
  command -v gpg >/dev/null 2>&1 || { echo "gpg is required for encrypted backups" >&2; exit 127; }
  tmp="$(mktemp)"
  gpg --batch --yes --decrypt --output "$tmp" "$file"
  restore_file="$tmp"
fi
cleanup() { [ -n "$tmp" ] && rm -f "$tmp"; }
trap cleanup EXIT

pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error --dbname="$DATABASE_URL" "$restore_file"
echo "Restore complete. Run the API health check and a smoke test."
