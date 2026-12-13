#!/usr/bin/env bash
set -euo pipefail

# PostgreSQL Restore & Verification Script for LibraryOS India
DUMP_FILE="${1:?Usage: ./scripts/restore.sh <path-to-dump-or-gpg>}"
: "${TARGET_DATABASE_URL:?TARGET_DATABASE_URL must be set}"

WORK_FILE="$DUMP_FILE"
if [[ "$DUMP_FILE" == *.gpg ]]; then
  : "${BACKUP_GPG_PASSPHRASE:?BACKUP_GPG_PASSPHRASE must be set to decrypt}"
  WORK_FILE="${DUMP_FILE%.gpg}"
  gpg --batch --yes --passphrase "$BACKUP_GPG_PASSPHRASE" -d "$DUMP_FILE" > "$WORK_FILE"
fi

pg_restore --clean --if-exists --no-owner --no-acl -d "$TARGET_DATABASE_URL" "$WORK_FILE"
echo "[restore] Completed restore into TARGET_DATABASE_URL"
