#!/usr/bin/env bash
set -euo pipefail

# ============================================================================
# Shams SaaS - Initial Let's Encrypt Issuance & Nginx TLS Activation (T3.3)
# Issues SSL cert via HTTP-01 webroot without stopping Nginx, renders
# `tls.conf.template` safely, tests with `nginx -t`, and reloads gracefully.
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

DOMAIN_NAME="${DOMAIN_NAME:-}"
CERTBOT_EMAIL="${CERTBOT_EMAIL:-}"
PROXY_CONTAINER="${PROXY_CONTAINER:-shams-proxy}"

if [[ -z "${DOMAIN_NAME}" || "${DOMAIN_NAME}" == *"example.com" ]]; then
  echo "[Shams TLS] ERROR: Set a real DOMAIN_NAME in ${ENV_FILE} or environment before issuing SSL." >&2
  exit 1
fi
if ! [[ "${DOMAIN_NAME}" =~ ^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$ ]]; then
  echo "[Shams TLS] ERROR: Invalid DOMAIN_NAME format: '${DOMAIN_NAME}'." >&2
  exit 1
fi
if [[ -z "${CERTBOT_EMAIL}" || ! "${CERTBOT_EMAIL}" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]]; then
  echo "[Shams TLS] ERROR: Valid CERTBOT_EMAIL is required for Let's Encrypt registration." >&2
  exit 1
fi

WEBROOT_DIR="${REPO_DIR}/deploy/certbot/www"
CONF_DIR="${REPO_DIR}/deploy/certbot/conf"
TLS_MOUNT_DIR="${REPO_DIR}/deploy/certbot/nginx"
LOG_DIR="${REPO_DIR}/deploy/logs/nginx"
TEMPLATE_FILE="${REPO_DIR}/deploy/nginx/tls.conf.template"
ACTIVE_TLS_CONF="${TLS_MOUNT_DIR}/shams-tls.conf"
BACKUP_TLS_CONF="${TLS_MOUNT_DIR}/shams-tls.conf.bak"

mkdir -p "${WEBROOT_DIR}" "${CONF_DIR}" "${TLS_MOUNT_DIR}" "${LOG_DIR}"

if ! docker inspect -f '{{.State.Running}}' "${PROXY_CONTAINER}" 2>/dev/null | grep -q "true"; then
  echo "[Shams TLS] ERROR: Container '${PROXY_CONTAINER}' must be running first via docker-compose.prod.yml." >&2
  exit 1
fi

echo "[Shams TLS] Requesting Let's Encrypt certificate for ${DOMAIN_NAME}..."
docker run --rm \
  -v "${WEBROOT_DIR}:/var/www/certbot" \
  -v "${CONF_DIR}:/etc/letsencrypt" \
  certbot/certbot:latest certonly \
  --webroot \
  -w /var/www/certbot \
  -d "${DOMAIN_NAME}" \
  --email "${CERTBOT_EMAIL}" \
  --agree-tos \
  --no-eff-email \
  --non-interactive

if [[ -f "${ACTIVE_TLS_CONF}" ]]; then
  cp "${ACTIVE_TLS_CONF}" "${BACKUP_TLS_CONF}"
fi

echo "[Shams TLS] Rendering HTTPS Nginx virtual host from tls.conf.template..."
awk -v domain="${DOMAIN_NAME}" '{ gsub(/__DOMAIN_NAME__/, domain); print }' "${TEMPLATE_FILE}" > "${ACTIVE_TLS_CONF}"
chmod 644 "${ACTIVE_TLS_CONF}"

if ! docker exec "${PROXY_CONTAINER}" nginx -t; then
  echo "[Shams TLS] ERROR: nginx -t failed after rendering TLS config; rolling back..." >&2
  if [[ -f "${BACKUP_TLS_CONF}" ]]; then
    mv "${BACKUP_TLS_CONF}" "${ACTIVE_TLS_CONF}"
  else
    rm -f "${ACTIVE_TLS_CONF}"
  fi
  exit 1
fi

rm -f "${BACKUP_TLS_CONF}"
docker exec "${PROXY_CONTAINER}" nginx -s reload
echo "[Shams TLS] PASS: HTTPS active for https://${DOMAIN_NAME} (graceful reload complete)."
