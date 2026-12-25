#!/usr/bin/env bash
set -euo pipefail

# Back up Signeva PostgreSQL. Requires DATABASE_URL and pg_dump in PATH.
# Optional: BACKUP_DIR, BACKUP_KEEP_DAYS (default 14), BACKUP_ENCRYPTION_RECIPIENT (GPG public key) or BACKUP_S3_URI (aws cli).
: "${DATABASE_URL:?Set DATABASE_URL}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
mkdir -p "$BACKUP_DIR"

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "pg_dump is not installed. Install PostgreSQL client tools on the backup host or use your managed database backup feature." >&2
  exit 127
fi

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$BACKUP_DIR/signeva-$stamp.dump"
pg_dump --format=custom --no-owner --no-privileges --file="$file" "$DATABASE_URL"

if [ -n "${BACKUP_ENCRYPTION_RECIPIENT:-}" ]; then
  command -v gpg >/dev/null 2>&1 || { echo "gpg is required for BACKUP_ENCRYPTION_RECIPIENT" >&2; exit 127; }
  gpg --batch --yes --encrypt --recipient "$BACKUP_ENCRYPTION_RECIPIENT" --output "$file.gpg" "$file"
  shred -u "$file" 2>/dev/null || rm -f "$file"
  file="$file.gpg"
fi

sha256sum "$file" > "$file.sha256"

if [ -n "${BACKUP_S3_URI:-}" ]; then
  command -v aws >/dev/null 2>&1 || { echo "aws cli is required for BACKUP_S3_URI" >&2; exit 127; }
  aws s3 cp "$file" "${BACKUP_S3_URI%/}/$(basename "$file")" --only-show-errors
  aws s3 cp "$file.sha256" "${BACKUP_S3_URI%/}/$(basename "$file").sha256" --only-show-errors
fi

find "$BACKUP_DIR" -type f \( -name 'signeva-*.dump*' \) -mtime +"$BACKUP_KEEP_DAYS" -delete
echo "Backup complete: $file"
