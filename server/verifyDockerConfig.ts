import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { closeSseHub } from './routes/eventsRoutes';
import { httpJson } from './verifyBillingHelpers';

function readText(relPath: string): string {
  const full = path.resolve(process.cwd(), relPath);
  assert.ok(fs.existsSync(full), `Missing required file: ${relPath}`);
  return fs.readFileSync(full, 'utf8');
}

function extractComposeServiceBlock(compose: string, serviceName: string): string {
  const lines = compose.split(/\r?\n/);
  const startIdx = lines.findIndex((line) => new RegExp(`^  ${serviceName}:\\s*$`).test(line));
  assert.ok(startIdx >= 0, `Service "${serviceName}" not found in docker-compose.prod.yml`);
  const collected: string[] = [];
  for (let i = startIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^  [a-zA-Z0-9_-]+:\s*$/.test(line) || /^[a-zA-Z0-9_-]+:\s*$/.test(line)) {
      break;
    }
    collected.push(line);
  }
  return collected.join('\n');
}

/**
 * Automated verification for T3.2 production container architecture & starter `shipping_orders` guard:
 * - Zero port 5432 exposure on Host; internal network for `shams-db`.
 * - Strict least-privilege split: `shams-api` receives `DATABASE_URL` (`shams_app`) ONLY
 *   without `POSTGRES_PASSWORD`/`DATABASE_MIGRATION_URL`/`MIGRATION_DATABASE_URL`, while
 *   `shams-migrate` lives cleanly in `profiles: ["ops"]`.
 * - Non-root `USER` + explicit `HEALTHCHECK` in `Dockerfile.api` & `Dockerfile.web`, plus explicit SQL migrations COPY.
 * - Real `/api/events` SSE unbuffered Nginx block + `client_max_body_size 12m` + SPA `try_files`.
 * - `.dockerignore` blocks `.env*` & `storage/`, and `.env.production.example` documents every prod var.
 * - Live Express runtime boot without `dist/`, `TRUST_PROXY`, `CORS_ORIGIN`, and SSE route verification.
 */
export async function verifyDockerConfig(): Promise<void> {
  const compose = readText('docker-compose.prod.yml');
  const devCompose = readText('docker-compose.yml');
  const dockerApi = readText('Dockerfile.api');
  const dockerWeb = readText('Dockerfile.web');
  const dockerIgnore = readText('.dockerignore');
  const proxyConf = readText('deploy/nginx/proxy.conf');
  const webConf = readText('deploy/nginx/web.conf');
  const prodEnv = readText('.env.production.example');

  // 1. Keep local dev docker-compose.yml untouched
  assert.match(devCompose, /container_name:\s*shams-postgres-17/);

  // 2. Compose service boundaries & security invariants
  const dbBlock = extractComposeServiceBlock(compose, 'shams-db');
  const apiBlock = extractComposeServiceBlock(compose, 'shams-api');
  const migrateBlock = extractComposeServiceBlock(compose, 'shams-migrate');
  const webBlock = extractComposeServiceBlock(compose, 'shams-web');
  const proxyBlock = extractComposeServiceBlock(compose, 'shams-proxy');
  const minioBlock = extractComposeServiceBlock(compose, 'shams-minio');

  assert.match(dbBlock, /postgres:17-alpine/);
  assert.match(dbBlock, /shams_pgdata:\/var\/lib\/postgresql\/data/);
  assert.match(dbBlock, /pg_isready/);
  assert.doesNotMatch(dbBlock, /5432:5432|ports:/, 'shams-db MUST NOT expose port 5432 to host');
  assert.match(compose, /shams_db_net:[\s\S]*?internal:\s*true/);

  // Strict least privilege on shams-api vs shams-migrate
  assert.match(apiBlock, /DATABASE_URL:/);
  assert.match(apiBlock, /SERVE_STATIC:\s*["']?false["']?/);
  assert.doesNotMatch(
    apiBlock,
    /POSTGRES_PASSWORD|DATABASE_MIGRATION_URL|MIGRATION_DATABASE_URL|APP_DB_PASSWORD|SUPER_ADMIN_PASSWORD/,
    'shams-api must NEVER receive owner/migration DB credentials'
  );
  assert.match(migrateBlock, /profiles:\s*\[\s*"ops"\s*\]/);
  assert.match(migrateBlock, /DATABASE_MIGRATION_URL:/);
  assert.match(migrateBlock, /APP_DB_PASSWORD:/);
  assert.match(migrateBlock, /db:migrate/);
  assert.match(migrateBlock, /admin:seed-super/);

  // Optional minio profile + hardened internal Redis 7 queue service (Phase 4.1)
  assert.match(minioBlock, /profiles:\s*\[\s*"minio"\s*\]/);
  const redisStart = compose.indexOf('shams-redis:');
  assert.ok(redisStart !== -1, 'shams-redis service missing from docker-compose.prod.yml');
  const redisEnd = compose.indexOf('shams-migrate:', redisStart);
  const redisBlock = compose.slice(redisStart, redisEnd !== -1 ? redisEnd : compose.length);
  assert.match(redisBlock, /image:\s*redis:7-alpine/);
  assert.doesNotMatch(redisBlock, /\bports:/, 'Redis 6379 must NOT be exposed on host ports');
  assert.doesNotMatch(redisBlock, /shams_app_net/, 'Redis must stay isolated on shams_db_net only');
  assert.match(redisBlock, /shams_db_net/);
  assert.match(redisBlock, /--requirepass/);
  assert.match(redisBlock, /--appendonly/);
  assert.match(redisBlock, /noeviction/);
  assert.match(redisBlock, /shams_redisdata:\/data/);
  assert.match(redisBlock, /healthcheck:/);
  assert.match(apiBlock, /shams-redis:/);
  assert.match(apiBlock, /REDIS_URL:\s*\$\{REDIS_URL:\?/);
  assert.match(compose, /^  shams_redisdata:/m);

  // Restart & healthchecks on all running services
  for (const [name, block] of [
    ['shams-db', dbBlock],
    ['shams-api', apiBlock],
    ['shams-web', webBlock],
    ['shams-proxy', proxyBlock],
    ['shams-minio', minioBlock],
  ]) {
    assert.match(block, /restart:\s*unless-stopped/, `${name} must use restart: unless-stopped`);
    assert.match(block, /healthcheck:/, `${name} must define a Docker healthcheck`);
  }

  // 3. Dockerfiles non-root USER, HEALTHCHECK, multi-stage & migrations COPY
  assert.match(dockerApi, /FROM node:24-alpine AS deps/);
  assert.match(dockerApi, /FROM node:24-alpine AS runtime/);
  assert.match(dockerApi, /COPY --chown=node:node server\/db\/migrations\/\*\.sql \.\/server\/db\/migrations\//);
  assert.match(dockerApi, /^USER node$/m);
  assert.match(dockerApi, /^HEALTHCHECK /m);
  assert.match(dockerApi, /\/api\/health/);

  assert.match(dockerWeb, /npm run build/);
  assert.match(dockerWeb, /FROM nginxinc\/nginx-unprivileged:1\.27-alpine/);
  assert.match(dockerWeb, /^USER 101$/m);
  assert.match(dockerWeb, /^HEALTHCHECK /m);
  assert.match(dockerWeb, /EXPOSE 8080/);

  // 4. Nginx proxy & SPA config invariants
  assert.match(proxyConf, /client_max_body_size\s+12m;/);
  assert.match(proxyConf, /location \^~ \/api\/events\s*\{/);
  assert.doesNotMatch(proxyConf, /\/api\/events\/stream/, 'SSE location must match real `/api/events` endpoint');
  assert.match(proxyConf, /proxy_buffering\s+off;/);
  assert.match(proxyConf, /proxy_cache\s+off;/);
  assert.match(proxyConf, /chunked_transfer_encoding\s+off;/);
  assert.match(proxyConf, /proxy_http_version\s+1\.1;/);
  assert.match(proxyConf, /proxy_read_timeout\s+3600s;/);
  assert.match(proxyConf, /X-Forwarded-For\s+\$proxy_add_x_forwarded_for;/);
  assert.match(proxyConf, /X-Forwarded-Proto\s+\$scheme;/);
  assert.match(proxyConf, /X-Real-IP\s+\$remote_addr;/);

  assert.match(webConf, /try_files\s+\$uri\s+\$uri\/\s+\/index\.html;/);
  assert.match(webConf, /location \/assets\//);
  assert.match(webConf, /location = \/index\.html/);
  assert.match(webConf, /no-cache/);

  // 5. .dockerignore & .env.production.example completeness
  for (const pat of ['.git', 'node_modules', '.env*', 'dist', 'release', 'storage', 'agent/data', 'agent/dist', '*.sqlite*', 'tests']) {
    assert.ok(dockerIgnore.split(/\r?\n/).some((l) => l.trim() === pat), `.dockerignore missing: ${pat}`);
  }

  for (const key of [
    'NODE_ENV=production',
    'TRUST_PROXY=1',
    'SERVE_STATIC=false',
    'POSTGRES_PASSWORD=',
    'APP_DB_PASSWORD=',
    'DATABASE_URL=',
    'DATABASE_MIGRATION_URL=',
    'JWT_SECRET=',
    'VOUCHER_PEPPER=',
    'AGENT_KEY_PEPPER=',
    'STORAGE_DRIVER=s3',
    'S3_ENDPOINT=',
    'S3_BUCKET=',
    'S3_ACCESS_KEY_ID=',
    'S3_SECRET_ACCESS_KEY=',
    'CORS_ORIGIN=',
    'BILLING_BANK_ACCOUNTS_JSON=',
    'SUPER_ADMIN_USERNAME=',
    'SUPER_ADMIN_PASSWORD=',
    'REDIS_PASSWORD=',
    'REDIS_URL=',
    'NOTIFICATIONS_ENCRYPTION_KEY=',
    'TOTP_ENCRYPTION_KEY=',
  ]) {
    assert.ok(prodEnv.includes(key), `.env.production.example missing key: ${key}`);
  }
  assert.ok(!/postgres:\/\/[^:\s]+:[^C\s][^H][^A]/.test(prodEnv), 'Real password must not exist in .env.production.example');

  // 6. Live Express runtime test: missing dist/, SERVE_STATIC=false, TRUST_PROXY=1, X-Forwarded-For & health
  loadLocalEnvIfPresent(process.cwd());
  const prevTrust = process.env.TRUST_PROXY;
  const prevServe = process.env.SERVE_STATIC;
  const prevCors = process.env.CORS_ORIGIN;
  const missingDistDir = path.join(os.tmpdir(), `shams-no-dist-${Date.now()}`);
  process.env.TRUST_PROXY = '1';
  process.env.SERVE_STATIC = 'false';
  process.env.CORS_ORIGIN = 'https://prod-check.example.com';

  const pool = createPool(process.env.DATABASE_URL);
  const app = createServerApp({ distDir: missingDistDir });
  assert.equal(app.get('trust proxy'), 1);

  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await pool.query('SELECT 1');

    const health = await httpJson(baseUrl, '/api/health', {
      headers: { 'X-Forwarded-For': '203.0.113.10', Origin: 'https://prod-check.example.com' },
    });
    assert.equal(health.status, 200);
    assert.equal((health.body as { status?: string }).status, 'ok');

    // Verify express-rate-limit behind reverse proxy handles X-Forwarded-For cleanly without 500/ERL errors
    const plansBehindProxy = await httpJson(baseUrl, '/api/plans', {
      headers: { 'X-Forwarded-For': '203.0.113.10', Origin: 'https://prod-check.example.com' },
    });
    assert.equal(plansBehindProxy.status, 200);
    const authBehindProxy = await httpJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '203.0.113.10', Origin: 'https://prod-check.example.com' },
      body: JSON.stringify({ username: 'nonexistent', password: 'wrong' }),
    });
    assert.equal(authBehindProxy.status, 401);

    // Without dist/ and with SERVE_STATIC=false, unknown non-API route safely 404s without crashing
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 404);

    // Ensure frontend shipping_orders contexts both import useSubscription guard
    const settingsCtx = readText('src/context/SettingsContext.tsx');
    const auditCtx = readText('src/context/AuditLogContext.tsx');
    assert.match(settingsCtx, /useSubscription/);
    assert.match(settingsCtx, /hasFeature\('shipping'\)/);
    assert.match(auditCtx, /useSubscription/);
    assert.match(auditCtx, /hasFeature\('shipping'\)/);

    console.log(
      '[docker:verify] PASS: internal shams-db, shams-api least privilege, non-root multi-stage Dockerfiles, /api/events SSE Nginx config, TRUST_PROXY/SERVE_STATIC runtime & shipping_orders starter guard verified.'
    );
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    await pool.end();
    await closePool();
    closeSseHub();
    if (prevTrust === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevTrust;
    if (prevServe === undefined) delete process.env.SERVE_STATIC;
    else process.env.SERVE_STATIC = prevServe;
    if (prevCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = prevCors;
  }
}

export async function verifyDockerConfigCLI(): Promise<void> {
  try {
    await verifyDockerConfig();
    process.exit(0);
  } catch (err) {
    console.error('[docker:verify] FAILED:', err);
    process.exit(1);
  }
}
