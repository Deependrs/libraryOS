#!/usr/bin/env bash
set -euo pipefail

# Automated PostgreSQL Backup Script for LibraryOS India
TIMESTAMP=$(date -u +"%Y%m%dT%H%M%SZ")
BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BACKUP_DIR"

: "${DATABASE_ADMIN_URL:?DATABASE_ADMIN_URL must be set}"

OUT_FILE="${BACKUP_DIR}/libraryos_${TIMESTAMP}.dump"
pg_dump "$DATABASE_ADMIN_URL" --format=custom --no-owner --no-acl -f "$OUT_FILE"

if [ -n "${BACKUP_GPG_PASSPHRASE:-}" ]; then
  gpg --batch --yes --passphrase "$BACKUP_GPG_PASSPHRASE" -c "$OUT_FILE"
  rm -f "$OUT_FILE"
  OUT_FILE="${OUT_FILE}.gpg"
fi

echo "[backup] Created: $OUT_FILE"
