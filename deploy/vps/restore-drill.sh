#!/usr/bin/env bash
set -euo pipefail
umask 077

# ============================================================================
# Shams SaaS - Isolated Encrypted Backup Restore Drill (T3.4 / Gate 3)
# Verifies SHA-256, decrypts with GPG via `--passphrase-fd 3`, restores into
# an isolated temporary DB `shams_restore_drill_<ts>` (NEVER touching prod DB),
# asserts all 29 RLS tables (`relforcerowsecurity = true`), tenants & migrations,
# then guarantees cleanup of temp files & temporary database on EXIT.
# ============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${ENV_FILE:-${REPO_DIR}/.env.production}"

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

CONTAINER_NAME="${PG_CONTAINER:-shams-db}"
DB_USER="${POSTGRES_USER:-postgres}"
BACKUP_ROOT="${BACKUP_LOCAL_DIR:-${REPO_DIR}/deploy/backups}"
TARGET_ENC="${1:-}"

if [[ -z "${TARGET_ENC}" ]]; then
  TARGET_ENC="$(find "${BACKUP_ROOT}/daily" -maxdepth 1 -type f -name '*.dump.gpg' | sort | tail -n 1 || true)"
fi
if [[ -z "${TARGET_ENC}" || ! -f "${TARGET_ENC}" ]]; then
  echo "[Shams Restore Drill] ERROR: No .dump.gpg backup archive found to verify." >&2
  exit 1
fi
SHA_FILE="${TARGET_ENC}.sha256"
if [[ ! -f "${SHA_FILE}" ]]; then
  echo "[Shams Restore Drill] ERROR: Missing checksum file: ${SHA_FILE}" >&2
  exit 1
fi

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/shams-restore-drill.XXXXXX")"
DRILL_DB="shams_restore_drill_$(date -u +%Y%m%d%H%M%S)"
CREATED_DRILL_DB=false

cleanup() {
  rm -rf "${WORK_DIR}"
  if [[ "${CREATED_DRILL_DB}" == "true" ]]; then
    docker exec "${CONTAINER_NAME}" psql -U "${DB_USER}" -d postgres -c \
      "DROP DATABASE IF EXISTS \"${DRILL_DB}\" WITH (FORCE);" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

echo "[Shams Restore Drill] 1/5 Verifying SHA-256 integrity of $(basename "${TARGET_ENC}")..."
(cd "$(dirname "${TARGET_ENC}")" && sha256sum -c "$(basename "${SHA_FILE}")")

echo "[Shams Restore Drill] 2/5 Decrypting GPG archive..."
DECRYPTED_DUMP="${WORK_DIR}/restore.dump"
if [[ -n "${BACKUP_GPG_RECIPIENT:-}" && -z "${BACKUP_GPG_PASSPHRASE:-}" ]]; then
  gpg --batch --yes --decrypt --output "${DECRYPTED_DUMP}" "${TARGET_ENC}"
else
  if [[ -z "${BACKUP_GPG_PASSPHRASE:-}" ]]; then
    echo "[Shams Restore Drill] ERROR: BACKUP_GPG_PASSPHRASE is required to decrypt." >&2
    exit 1
  fi
  gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 \
    --decrypt --output "${DECRYPTED_DUMP}" "${TARGET_ENC}" 3<<<"${BACKUP_GPG_PASSPHRASE}"
fi

echo "[Shams Restore Drill] 3/5 Creating isolated temporary database ${DRILL_DB}..."
docker exec "${CONTAINER_NAME}" psql -U "${DB_USER}" -d postgres -v ON_ERROR_STOP=1 -c \
  "CREATE DATABASE \"${DRILL_DB}\" ENCODING 'UTF8';"
CREATED_DRILL_DB=true

echo "[Shams Restore Drill] 4/5 Restoring backup into ${DRILL_DB}..."
docker exec -i "${CONTAINER_NAME}" pg_restore -U "${DB_USER}" -d "${DRILL_DB}" --no-owner --role="${DB_USER}" < "${DECRYPTED_DUMP}"

echo "[Shams Restore Drill] 5/5 Verifying 29 FORCE RLS tables, tenants, and migrations..."
RLS_COUNT="$(docker exec "${CONTAINER_NAME}" psql -U "${DB_USER}" -d "${DRILL_DB}" -Atc \
  "SELECT COUNT(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity = TRUE AND c.relforcerowsecurity = TRUE;")"
TENANT_COUNT="$(docker exec "${CONTAINER_NAME}" psql -U "${DB_USER}" -d "${DRILL_DB}" -Atc \
  "SELECT COUNT(*) FROM public.tenants;")"
MIGRATION_COUNT="$(docker exec "${CONTAINER_NAME}" psql -U "${DB_USER}" -d "${DRILL_DB}" -Atc \
  "SELECT COUNT(*) FROM public._migrations;")"

if (( RLS_COUNT < 29 )); then
  echo "[Shams Restore Drill] FAIL: Expected >= 29 FORCE RLS tables, found ${RLS_COUNT}" >&2
  exit 1
fi
if (( MIGRATION_COUNT < 9 || TENANT_COUNT < 1 )); then
  echo "[Shams Restore Drill] FAIL: Restored counts invalid (migrations=${MIGRATION_COUNT}, tenants=${TENANT_COUNT})" >&2
  exit 1
fi

echo "[Shams Restore Drill] PASS: archive=$(basename "${TARGET_ENC}"), FORCE_RLS_TABLES=${RLS_COUNT}, MIGRATIONS=${MIGRATION_COUNT}, TENANTS=${TENANT_COUNT}. Temporary DB will now drop cleanly."
