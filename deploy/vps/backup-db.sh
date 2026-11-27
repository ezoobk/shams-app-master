#!/usr/bin/env bash
set -euo pipefail
umask 077

# ============================================================================
# Shams SaaS - Encrypted Offsite PostgreSQL Backup Script (T3.4)
# Dumps custom-format archive from `shams-db`, verifies via `pg_restore --list`,
# encrypts with GPG AES-256 via `--passphrase-fd 3` (never exposed in ps aux),
# hashes SHA-256, uploads offsite via `rclone`, and prunes ONLY after upload OK.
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

FORCE_WEEKLY=false
for arg in "$@"; do
  if [[ "${arg}" == "--weekly" ]]; then
    FORCE_WEEKLY=true
  fi
done

CONTAINER_NAME="${PG_CONTAINER:-shams-db}"
DB_NAME="${POSTGRES_DB:-shams_saas}"
DB_USER="${POSTGRES_USER:-postgres}"
BACKUP_ROOT="${BACKUP_LOCAL_DIR:-${REPO_DIR}/deploy/backups}"
RCLONE_REMOTE="${BACKUP_RCLONE_REMOTE:-}"
RETENTION_DAILY="${BACKUP_RETENTION_DAILY:-7}"
RETENTION_WEEKLY="${BACKUP_RETENTION_WEEKLY:-4}"

if [[ -z "${RCLONE_REMOTE}" ]]; then
  echo "[Shams Backup] ERROR: BACKUP_RCLONE_REMOTE is required for offsite encrypted backups." >&2
  exit 1
fi
if [[ -z "${BACKUP_GPG_RECIPIENT:-}" && -z "${BACKUP_GPG_PASSPHRASE:-}" ]]; then
  echo "[Shams Backup] ERROR: Set BACKUP_GPG_PASSPHRASE or BACKUP_GPG_RECIPIENT." >&2
  exit 1
fi

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/shams-backup.XXXXXX")"
cleanup() {
  rm -rf "${WORK_DIR}"
}
trap cleanup EXIT

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP_FILE="shams_${DB_NAME}_${TIMESTAMP}.dump"
ENC_FILE="${DUMP_FILE}.gpg"
SHA_FILE="${ENC_FILE}.sha256"

DAILY_DIR="${BACKUP_ROOT}/daily"
WEEKLY_DIR="${BACKUP_ROOT}/weekly"
mkdir -p "${DAILY_DIR}" "${WEEKLY_DIR}"

echo "[Shams Backup] 1/5 Dumping PostgreSQL (${DB_NAME}) via pg_dump -Fc..."
docker exec "${CONTAINER_NAME}" pg_dump -Fc -U "${DB_USER}" -d "${DB_NAME}" > "${WORK_DIR}/${DUMP_FILE}"

echo "[Shams Backup] 2/5 Verifying dump archive integrity via pg_restore --list..."
docker exec -i "${CONTAINER_NAME}" pg_restore --list < "${WORK_DIR}/${DUMP_FILE}" >/dev/null

echo "[Shams Backup] 3/5 Encrypting archive with GPG AES256 (hidden passphrase fd)..."
if [[ -n "${BACKUP_GPG_RECIPIENT:-}" ]]; then
  gpg --batch --yes --trust-model always \
    --encrypt --recipient "${BACKUP_GPG_RECIPIENT}" \
    --output "${WORK_DIR}/${ENC_FILE}" "${WORK_DIR}/${DUMP_FILE}"
else
  gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 \
    --symmetric --cipher-algo AES256 \
    --output "${WORK_DIR}/${ENC_FILE}" "${WORK_DIR}/${DUMP_FILE}" 3<<<"${BACKUP_GPG_PASSPHRASE}"
fi
rm -f "${WORK_DIR}/${DUMP_FILE}"

(cd "${WORK_DIR}" && sha256sum "${ENC_FILE}" > "${SHA_FILE}" && sha256sum -c "${SHA_FILE}" >/dev/null)

cp "${WORK_DIR}/${ENC_FILE}" "${DAILY_DIR}/${ENC_FILE}"
cp "${WORK_DIR}/${SHA_FILE}" "${DAILY_DIR}/${SHA_FILE}"

IS_SUNDAY="$(date -u +%u)"
IS_WEEKLY=false
if [[ "${FORCE_WEEKLY}" == "true" || "${IS_SUNDAY}" -eq 7 ]]; then
  IS_WEEKLY=true
  cp "${WORK_DIR}/${ENC_FILE}" "${WEEKLY_DIR}/${ENC_FILE}"
  cp "${WORK_DIR}/${SHA_FILE}" "${WEEKLY_DIR}/${SHA_FILE}"
fi

echo "[Shams Backup] 4/5 Uploading encrypted backup + SHA-256 offsite to ${RCLONE_REMOTE}..."
rclone copy "${DAILY_DIR}/${ENC_FILE}" "${RCLONE_REMOTE}/daily/"
rclone copy "${DAILY_DIR}/${SHA_FILE}" "${RCLONE_REMOTE}/daily/"
rclone lsf "${RCLONE_REMOTE}/daily/${ENC_FILE}" | grep -qx "${ENC_FILE}"

if [[ "${IS_WEEKLY}" == "true" ]]; then
  rclone copy "${WEEKLY_DIR}/${ENC_FILE}" "${RCLONE_REMOTE}/weekly/"
  rclone copy "${WEEKLY_DIR}/${SHA_FILE}" "${RCLONE_REMOTE}/weekly/"
  rclone lsf "${RCLONE_REMOTE}/weekly/${ENC_FILE}" | grep -qx "${ENC_FILE}"
fi

prune_local_tier() {
  local dir="$1"
  local keep="$2"
  mapfile -t dumps < <(find "${dir}" -maxdepth 1 -type f -name '*.dump.gpg' | sort)
  local total="${#dumps[@]}"
  if (( total > keep )); then
    local remove_cnt=$(( total - keep ))
    for (( i=0; i<remove_cnt; i++ )); do
      rm -f "${dumps[$i]}" "${dumps[$i]}.sha256"
    done
  fi
}

prune_remote_tier() {
  local tier_path="$1"
  local keep="$2"
  mapfile -t remote_dumps < <(rclone lsf "${tier_path}" --files-only --include '*.dump.gpg' | sort)
  local total="${#remote_dumps[@]}"
  if (( total > keep )); then
    local remove_cnt=$(( total - keep ))
    for (( i=0; i<remove_cnt; i++ )); do
      rclone deletefile "${tier_path}/${remote_dumps[$i]}" || true
      rclone deletefile "${tier_path}/${remote_dumps[$i]}.sha256" || true
    done
  fi
}

echo "[Shams Backup] 5/5 Applying post-upload retention (${RETENTION_DAILY} daily, ${RETENTION_WEEKLY} weekly)..."
prune_local_tier "${DAILY_DIR}" "${RETENTION_DAILY}"
prune_local_tier "${WEEKLY_DIR}" "${RETENTION_WEEKLY}"
prune_remote_tier "${RCLONE_REMOTE}/daily" "${RETENTION_DAILY}"
if [[ "${IS_WEEKLY}" == "true" ]]; then
  prune_remote_tier "${RCLONE_REMOTE}/weekly" "${RETENTION_WEEKLY}"
fi

echo "[Shams Backup] PASS: ${ENC_FILE} encrypted, verified, and uploaded offsite."
