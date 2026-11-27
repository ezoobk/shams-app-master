#!/usr/bin/env bash
set -euo pipefail

# ============================================================================
# Shams SaaS - Idempotent Ubuntu 24.04 LTS VPS Hardening Script (T3.3)
# Configures UFW (SSH + 80 + 443 only), SSH key-only drop-in (with anti-lockout
# authorized_keys guard), unattended-upgrades, and Fail2ban for SSH + Nginx.
# ============================================================================

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "[Shams VPS] ERROR: Run this script as root (e.g. sudo SSH_PORT=22 bash $0)." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
SSH_PORT="${SSH_PORT:-22}"
if ! [[ "${SSH_PORT}" =~ ^[0-9]+$ ]] || (( SSH_PORT < 1 || SSH_PORT > 65535 )); then
  echo "[Shams VPS] ERROR: Invalid SSH_PORT='${SSH_PORT}'." >&2
  exit 1
fi

NGINX_LOG_DIR="${SHAMS_NGINX_LOG_DIR:-${REPO_DIR}/deploy/logs/nginx}"
mkdir -p "${NGINX_LOG_DIR}" "${REPO_DIR}/deploy/certbot/www" "${REPO_DIR}/deploy/certbot/conf" "${REPO_DIR}/deploy/certbot/nginx"
touch "${NGINX_LOG_DIR}/access.log" "${NGINX_LOG_DIR}/error.log"

echo "[Shams VPS] 1/5 Installing security packages (ufw, fail2ban, unattended-upgrades)..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ufw fail2ban unattended-upgrades ca-certificates curl

echo "[Shams VPS] 2/5 Enabling unattended security updates..."
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
systemctl enable --now unattended-upgrades

echo "[Shams VPS] 3/5 Configuring UFW firewall (80, 443, and SSH port ${SSH_PORT} only)..."
ufw default deny incoming
ufw default allow outgoing
ufw allow "${SSH_PORT}/tcp" comment "Shams SSH"
ufw allow 80/tcp comment "Shams HTTP/ACME"
ufw allow 443/tcp comment "Shams HTTPS"
ufw --force enable

echo "[Shams VPS] 4/5 Verifying SSH authorized_keys before disabling password logins..."
HAS_VALID_SSH_KEY=false
CANDIDATE_KEY_FILES=("/root/.ssh/authorized_keys")
if [[ -n "${SUDO_USER:-}" && "${SUDO_USER}" != "root" ]]; then
  SUDO_HOME="$(getent passwd "${SUDO_USER}" | cut -d: -f6 || true)"
  if [[ -n "${SUDO_HOME}" ]]; then
    CANDIDATE_KEY_FILES+=("${SUDO_HOME}/.ssh/authorized_keys")
  fi
fi

for key_file in "${CANDIDATE_KEY_FILES[@]}"; do
  if [[ -s "${key_file}" ]] && grep -qE '^(ssh-(ed25519|rsa|dss)|ecdsa-sha2-|sk-)' "${key_file}"; then
    HAS_VALID_SSH_KEY=true
    break
  fi
done

if [[ "${HAS_VALID_SSH_KEY}" != "true" ]]; then
  echo "[Shams VPS] ABORT: No non-empty SSH public key found in authorized_keys. Add your public key before disabling SSH passwords to prevent lockout!" >&2
  exit 1
fi

mkdir -p /etc/ssh/sshd_config.d
SSHD_DROPIN="/etc/ssh/sshd_config.d/99-shams-hardening.conf"
cat > "${SSHD_DROPIN}" <<EOF
# Shams SaaS Hardened SSH Drop-In (managed by bootstrap-ubuntu.sh)
Port ${SSH_PORT}
PubkeyAuthentication yes
PasswordAuthentication no
KbdInteractiveAuthentication no
ChallengeResponseAuthentication no
PermitRootLogin prohibit-password
MaxAuthTries 4
X11Forwarding no
EOF
chmod 600 "${SSHD_DROPIN}"

sshd -t
systemctl reload ssh

echo "[Shams VPS] 5/5 Configuring Fail2ban jails pointing to ${NGINX_LOG_DIR}..."
install -m 644 "${SCRIPT_DIR}/fail2ban/filter-shams-nginx.conf" /etc/fail2ban/filter.d/filter-shams-nginx.conf
awk -v logdir="${NGINX_LOG_DIR}" -v sshport="${SSH_PORT}" '
  { gsub(/__SHAMS_NGINX_LOG_DIR__/, logdir); gsub(/__SSH_PORT__/, sshport); print }
' "${SCRIPT_DIR}/fail2ban/jail.local" > /etc/fail2ban/jail.local
chmod 644 /etc/fail2ban/jail.local

systemctl enable --now fail2ban
systemctl restart fail2ban

echo "[Shams VPS] PASS: Ubuntu 24.04 VPS hardened cleanly."
ufw status verbose
