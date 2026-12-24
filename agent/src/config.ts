import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  SAFE_PRINTER_NAME_REGEX,
  type PrintBridgeConfig,
  type PrintBridgeTransportMode,
} from './printBridge.js';

export const AGENT_VERSION = '2.0.0';

/** Written by the setup page once the site accepts the pairing code. */
export interface LinkFile {
  cloudApiUrl: string;
  apiKey: string;
  agentId: string;
  tenantId: string;
  tenantName: string;
}

export function defaultDataDir(): string {
  if (process.env.DUHA_AGENT_DATA?.trim()) return path.resolve(process.env.DUHA_AGENT_DATA.trim());
  return path.join(process.env.ProgramData || 'C:\\ProgramData', 'DuhaAgent');
}

export const linkFilePath = (dataDir: string): string => path.join(dataDir, 'agent.json');

export function readLinkFile(dataDir: string): LinkFile | null {
  try {
    const link = JSON.parse(fs.readFileSync(linkFilePath(dataDir), 'utf8')) as LinkFile;
    return link.cloudApiUrl && link.apiKey && link.tenantId ? link : null;
  } catch {
    return null;
  }
}

/** This PC's local network addresses («192.168.1.20/24»), shown to the admin beside the device's address. */
export function localNetworks(): string[] {
  return Object.values(os.networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((n) => n.family === 'IPv4' && !n.internal && n.cidr && !n.address.startsWith('169.254.'))
    .map((n) => n.cidr as string)
    .slice(0, 20);
}

export interface AgentConfig {
  cloudApiUrl: string;
  agentApiKey: string;
  zkTimeoutMs: number;
  /** How often the site is asked for settings and commands. */
  checkInIntervalMs: number;
  /** How often punches are read from the devices. */
  pollIntervalMs: number;
  httpTimeoutMs: number;
  bufferDbPath: string;
  retentionDays: number;
  printBridge: PrintBridgeConfig;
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

export function loadPrintBridgeConfig(
  overrides: Partial<PrintBridgeConfig> = {}
): PrintBridgeConfig {
  const rawEnabled =
    overrides.enabled ??
    (process.env.ENABLE_LOCAL_PRINT_BRIDGE || 'false').trim().toLowerCase() === 'true';
  const port = overrides.port ?? parsePositiveInt(process.env.PRINT_BRIDGE_PORT, 19191, 1024);
  const token = (overrides.token ?? process.env.PRINT_BRIDGE_TOKEN ?? '').trim();

  const rawOrigins =
    process.env.PRINT_BRIDGE_ALLOWED_ORIGINS ?? 'http://localhost:3112,http://localhost:5173';
  const allowedOrigins =
    overrides.allowedOrigins ??
    rawOrigins
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const rawPrinter = (overrides.printerName ?? process.env.THERMAL_PRINTER_NAME ?? '').trim();
  if (rawPrinter && !SAFE_PRINTER_NAME_REGEX.test(rawPrinter)) {
    throw new Error('[PrintBridgeConfig] اسم الطابعة THERMAL_PRINTER_NAME يحتوي محارف غير مسموحة.');
  }

  const modeEnv = (process.env.PRINT_BRIDGE_MODE ?? 'os_spooler').trim().toLowerCase();
  const transportMode: PrintBridgeTransportMode =
    overrides.transportMode ??
    (modeEnv === 'mock' || modeEnv === 'raw_tcp' ? modeEnv : 'os_spooler');

  const rawTcpHost = (overrides.rawTcpHost ?? process.env.THERMAL_PRINTER_HOST ?? '127.0.0.1').trim();
  const rawTcpPort =
    overrides.rawTcpPort ?? parsePositiveInt(process.env.THERMAL_PRINTER_PORT, 9100, 1);

  if (rawEnabled && token.length < 16) {
    throw new Error(
      '[PrintBridgeConfig] يتطلب تفعيل جسر الطباعة المحلي وجود PRINT_BRIDGE_TOKEN لا يقل عن 16 محرفاً.'
    );
  }

  return {
    enabled: rawEnabled,
    host: '127.0.0.1',
    port,
    token,
    allowedOrigins,
    printerName: rawPrinter || null,
    transportMode,
    rawTcpHost,
    rawTcpPort,
  };
}

export function loadAgentConfig(overrides: Partial<AgentConfig> = {}): AgentConfig {
  const cloudApiUrl = (overrides.cloudApiUrl ?? process.env.CLOUD_API_URL ?? 'http://127.0.0.1:3112')
    .trim()
    .replace(/\/+$/, '');
  const agentApiKey = (overrides.agentApiKey ?? process.env.AGENT_API_KEY ?? '').trim();
  const zkTimeoutMs = overrides.zkTimeoutMs ?? parsePositiveInt(process.env.ZK_TIMEOUT_MS, 8000, 500);
  const pollIntervalMs =
    overrides.pollIntervalMs ?? parsePositiveInt(process.env.POLL_INTERVAL_MS, 5 * 60_000, 1000);
  const checkInIntervalMs =
    overrides.checkInIntervalMs ?? parsePositiveInt(process.env.CHECK_IN_INTERVAL_MS, 60_000, 1000);
  const httpTimeoutMs =
    overrides.httpTimeoutMs ?? parsePositiveInt(process.env.HTTP_TIMEOUT_MS, 15_000, 1000);
  const bufferDbPath = path.resolve(
    overrides.bufferDbPath ?? process.env.BUFFER_DB_PATH ?? './data/agent-buffer.sqlite'
  );
  // The device keeps its own log and it is read whole: a row forgotten here would be sent again.
  const retentionDays =
    overrides.retentionDays ?? parsePositiveInt(process.env.RETENTION_DAYS, 1095, 1);

  if (!cloudApiUrl) {
    throw new Error('[AgentConfig] CLOUD_API_URL مطلوب.');
  }
  if (!agentApiKey) {
    throw new Error('[AgentConfig] AGENT_API_KEY مطلوب للاتصال بالسحابة.');
  }

  return {
    cloudApiUrl,
    agentApiKey,
    zkTimeoutMs,
    pollIntervalMs,
    checkInIntervalMs,
    httpTimeoutMs,
    bufferDbPath,
    retentionDays,
    printBridge: loadPrintBridgeConfig(overrides.printBridge),
  };
}
