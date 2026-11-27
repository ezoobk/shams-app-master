#!/usr/bin/env bash
set -euo pipefail

# ============================================================================
# Shams SaaS - Automated Let's Encrypt Renewal & Zero-Downtime Reload (T3.3)
# Uses `--deploy-hook` sentinel inside shared cert volume so `shams-proxy` is
# tested (`nginx -t`) and reloaded (`nginx -s reload`) ONLY on actual renewal.
# ============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
PROXY_CONTAINER="${PROXY_CONTAINER:-shams-proxy}"

WEBROOT_DIR="${REPO_DIR}/deploy/certbot/www"
CONF_DIR="${REPO_DIR}/deploy/certbot/conf"
RENEWAL_FLAG="${CONF_DIR}/.shams-renewed"

mkdir -p "${WEBROOT_DIR}" "${CONF_DIR}"
rm -f "${RENEWAL_FLAG}"

docker run --rm \
  -v "${WEBROOT_DIR}:/var/www/certbot" \
  -v "${CONF_DIR}:/etc/letsencrypt" \
  certbot/certbot:latest renew \
  --webroot \
  -w /var/www/certbot \
  --non-interactive \
  --deploy-hook "touch /etc/letsencrypt/.shams-renewed"

if [[ -f "${RENEWAL_FLAG}" ]]; then
  rm -f "${RENEWAL_FLAG}"
  echo "[Shams TLS Renew] Certificate renewed; validating and reloading ${PROXY_CONTAINER}..."
  docker exec "${PROXY_CONTAINER}" nginx -t
  docker exec "${PROXY_CONTAINER}" nginx -s reload
  echo "[Shams TLS Renew] PASS: ${PROXY_CONTAINER} reloaded with renewed certificate."
else
  echo "[Shams TLS Renew] Certificate still valid; no reload needed."
fi
