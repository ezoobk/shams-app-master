import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readRaw(relPath: string): string {
  const full = path.resolve(process.cwd(), relPath);
  assert.ok(fs.existsSync(full), `Missing required T3.3 file: ${relPath}`);
  return fs.readFileSync(full, 'utf8');
}

function assertCleanLfShellScript(relPath: string): string {
  const content = readRaw(relPath);
  assert.ok(!content.includes('\r'), `Shell script must use LF only (zero CR): ${relPath}`);
  assert.match(content, /^#!\/usr\/bin\/env bash\nset -euo pipefail/m, `${relPath} must use set -euo pipefail`);
  return content;
}

/**
 * Automated verification for T3.3 VPS hardening, Fail2ban log sharing, Nginx HTTPS/SSE,
 * anti-lockout SSH guard, Certbot bootstrap/renewal scripts, and pure-LF shell scripts (`npm run vps:verify`).
 */
export async function verifyVpsTlsConfig(): Promise<void> {
  const gitattributes = readRaw('.gitattributes');
  const gitignore = readRaw('.gitignore');
  const prodEnv = readRaw('.env.production.example');
  const compose = readRaw('docker-compose.prod.yml');
  const proxyConf = readRaw('deploy/nginx/proxy.conf');
  const tlsTemplate = readRaw('deploy/nginx/tls.conf.template');
  const f2bJail = readRaw('deploy/vps/fail2ban/jail.local');
  const f2bFilter = readRaw('deploy/vps/fail2ban/filter-shams-nginx.conf');
  const deployReadme = readRaw('deploy/README.md');

  // 1. Shell script LF enforcement across deploy/**/*.sh + .gitattributes rule
  assert.match(gitattributes, /\*\.sh\s+text\s+eol=lf/);
  const bootstrapSh = assertCleanLfShellScript('deploy/vps/bootstrap-ubuntu.sh');
  const issueCertSh = assertCleanLfShellScript('deploy/vps/issue-cert.sh');
  const renewCertSh = assertCleanLfShellScript('deploy/vps/renew-cert.sh');

  // 2. .gitignore tracks templates while ignoring runtime logs/certs
  assert.match(gitignore, /^deploy\/logs\//m);
  assert.match(gitignore, /^deploy\/certbot\//m);
  assert.ok(prodEnv.includes('DOMAIN_NAME='));
  assert.ok(prodEnv.includes('CERTBOT_EMAIL='));

  // 3. Ubuntu 24.04 hardening & anti-lockout guards
  assert.match(bootstrapSh, /ufw default deny incoming/);
  assert.match(bootstrapSh, /ufw allow "\$\{SSH_PORT\}\/tcp"/);
  assert.match(bootstrapSh, /ufw allow 80\/tcp/);
  assert.match(bootstrapSh, /ufw allow 443\/tcp/);
  assert.match(bootstrapSh, /authorized_keys/);
  assert.match(bootstrapSh, /\/etc\/ssh\/sshd_config\.d\/99-shams-hardening\.conf/);
  assert.match(bootstrapSh, /PasswordAuthentication no/);
  assert.match(bootstrapSh, /KbdInteractiveAuthentication no/);
  assert.match(bootstrapSh, /PermitRootLogin prohibit-password/);
  assert.match(bootstrapSh, /PubkeyAuthentication yes/);
  assert.match(bootstrapSh, /sshd -t/);
  assert.match(bootstrapSh, /systemctl reload ssh\b/);
  assert.doesNotMatch(bootstrapSh, /systemctl reload sshd\b/, 'Ubuntu 24.04 uses `ssh`, not `sshd`');
  assert.match(bootstrapSh, /unattended-upgrades/);
  assert.match(bootstrapSh, /fail2ban/);

  // 4. Fail2ban log path matches Compose Nginx log mount
  assert.match(compose, /\.\/deploy\/logs\/nginx:\/var\/log\/nginx/);
  assert.match(compose, /\.\/deploy\/certbot\/www:\/var\/www\/certbot:ro/);
  assert.match(compose, /\.\/deploy\/certbot\/conf:\/etc\/letsencrypt:ro/);
  assert.match(compose, /\.\/deploy\/certbot\/nginx:\/etc\/nginx\/shams-tls:ro/);
  assert.match(compose, /"443:443"/);
  assert.doesNotMatch(compose, /0\.0\.0\.0:\d+:\d+|5432:5432/);
  assert.match(bootstrapSh, /deploy\/logs\/nginx/);
  assert.match(f2bJail, /__SHAMS_NGINX_LOG_DIR__\/error\.log/);
  assert.match(f2bJail, /__SHAMS_NGINX_LOG_DIR__\/access\.log/);
  assert.ok(f2bFilter.includes('failregex'));

  // 5. Nginx HTTP boot compatibility + TLS/HSTS/SAMEORIGIN/SSE gzip off guards
  for (const [label, conf] of [
    ['proxy.conf', proxyConf],
    ['tls.conf.template', tlsTemplate],
  ] as const) {
    assert.match(conf, /location \^~ \/\.well-known\/acme-challenge\//, `${label} missing ACME challenge`);
    assert.match(conf, /client_max_body_size\s+12m;/, `${label} missing 12m body limit`);
    assert.match(conf, /add_header X-Frame-Options "SAMEORIGIN" always;/, `${label} must use X-Frame-Options SAMEORIGIN`);
    assert.doesNotMatch(conf, /X-Frame-Options[^;]*DENY/i, `${label} must NOT use DENY (breaks billing/PDF iframes)`);
    assert.match(
      conf,
      /location \^~ \/api\/events\s*\{[\s\S]*?gzip off;[\s\S]*?proxy_buffering off;[\s\S]*?proxy_read_timeout 3600s;/,
      `${label} must disable gzip & buffering on real SSE location /api/events`
    );
  }

  assert.match(tlsTemplate, /ssl_protocols\s+TLSv1\.2\s+TLSv1\.3;/);
  assert.match(tlsTemplate, /Strict-Transport-Security "max-age=31536000; includeSubDomains" always;/);
  assert.match(tlsTemplate, /return 301 https:\/\/\$host\$request_uri;/);
  assert.match(tlsTemplate, /X-Content-Type-Options "nosniff" always;/);
  assert.match(tlsTemplate, /Referrer-Policy "strict-origin-when-cross-origin" always;/);

  // 6. Certbot issuance & conditional renewal + documentation
  assert.match(issueCertSh, /certonly/);
  assert.match(issueCertSh, /--webroot/);
  assert.match(issueCertSh, /nginx -t/);
  assert.match(issueCertSh, /nginx -s reload/);
  assert.match(renewCertSh, /--deploy-hook/);
  assert.match(renewCertSh, /nginx -t/);
  assert.match(renewCertSh, /nginx -s reload/);
  assert.ok(deployReadme.includes('bootstrap-ubuntu.sh') && deployReadme.includes('issue-cert.sh') && deployReadme.includes('renew-cert.sh'));

  console.log(
    '[vps:verify] PASS: pure-LF .sh scripts, anti-lockout UFW/SSH/Fail2ban, ACME pre-cert Nginx, TLS1.2/1.3/HSTS/SAMEORIGIN, SSE gzip off, and Certbot reload verified.'
  );
}

export async function verifyVpsTlsConfigCLI(): Promise<void> {
  try {
    await verifyVpsTlsConfig();
    process.exit(0);
  } catch (err) {
    console.error('[vps:verify] FAILED:', err);
    process.exit(1);
  }
}
