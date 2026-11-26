import fs from 'node:fs';
import path from 'node:path';

export interface AgentConfig {
  cloudApiUrl: string;
  agentApiKey: string;
  zkDeviceIp: string;
  zkDevicePort: number;
  zkTimeoutMs: number;
  pollIntervalMs: number;
  heartbeatIntervalMs: number;
  httpTimeoutMs: number;
  bufferDbPath: string;
  retentionDays: number;
}

/**
 * Masks an agent API key for safe diagnostic logging (never reveals full secret).
 */
export function maskAgentApiKey(rawKey: string): string {
  const clean = rawKey.trim();
  if (!clean) return '(empty)';
  if (clean.length <= 10) return `${clean.slice(0, 4)}***`;
  return `${clean.slice(0, 9)}...${clean.slice(-4)}`;
}

/**
 * Loads `.env` key-value pairs into `process.env` when unset.
 */
export function loadAgentEnvFile(envFilePath: string = path.resolve(process.cwd(), '.env')): void {
  if (!fs.existsSync(envFilePath)) return;
  const lines = fs.readFileSync(envFilePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function parsePositiveInt(raw: string | undefined, fallback: number, minVal = 1): number {
  const parsed = Number.parseInt(raw || '', 10);
  return Number.isFinite(parsed) && parsed >= minVal ? parsed : fallback;
}

export function loadAgentConfig(overrides: Partial<AgentConfig> = {}): AgentConfig {
  const cloudApiUrl = (overrides.cloudApiUrl ?? process.env.CLOUD_API_URL ?? 'http://127.0.0.1:3112')
    .trim()
    .replace(/\/+$/, '');
  const agentApiKey = (overrides.agentApiKey ?? process.env.AGENT_API_KEY ?? '').trim();
  const zkDeviceIp = (overrides.zkDeviceIp ?? process.env.ZK_DEVICE_IP ?? '192.168.16.200').trim();
  const zkDevicePort = overrides.zkDevicePort ?? parsePositiveInt(process.env.ZK_DEVICE_PORT, 4370, 1);
  const zkTimeoutMs = overrides.zkTimeoutMs ?? parsePositiveInt(process.env.ZK_TIMEOUT_MS, 8000, 500);
  const pollIntervalMs =
    overrides.pollIntervalMs ?? parsePositiveInt(process.env.POLL_INTERVAL_MS, 60_000, 1000);
  const heartbeatIntervalMs =
    overrides.heartbeatIntervalMs ?? parsePositiveInt(process.env.HEARTBEAT_INTERVAL_MS, 300_000, 5000);
  const httpTimeoutMs =
    overrides.httpTimeoutMs ?? parsePositiveInt(process.env.HTTP_TIMEOUT_MS, 15_000, 1000);
  const bufferDbPath = path.resolve(
    overrides.bufferDbPath ?? process.env.BUFFER_DB_PATH ?? './data/agent-buffer.sqlite'
  );
  const retentionDays =
    overrides.retentionDays ?? parsePositiveInt(process.env.RETENTION_DAYS, 30, 1);

  if (!cloudApiUrl) {
    throw new Error('[AgentConfig] CLOUD_API_URL مطلوب.');
  }
  if (!agentApiKey) {
    throw new Error('[AgentConfig] AGENT_API_KEY مطلوب للاتصال بالسحابة.');
  }

  return {
    cloudApiUrl,
    agentApiKey,
    zkDeviceIp,
    zkDevicePort,
    zkTimeoutMs,
    pollIntervalMs,
    heartbeatIntervalMs,
    httpTimeoutMs,
    bufferDbPath,
    retentionDays,
  };
}
