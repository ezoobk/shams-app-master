import { maskAgentApiKey, type AgentConfig } from './config.js';
import type { OfflineAttendanceBuffer } from './offlineBuffer.js';

export const SLOW_PAUSE_BACKOFF_MS = 15 * 60 * 1000; // 15 minutes for 401/402/403
const MAX_BACKOFF_MS = 15 * 60 * 1000;
const BASE_BACKOFF_MS = 5000;
const MAX_BATCH_SIZE = 500;

export interface FlushQueueSummary {
  batchesSent: number;
  syncedRows: number;
  failedPermanentRows: number;
  deferredRows: number;
  lastError: string | null;
  lastHttpStatus: number | null;
}

export interface AgentLogger {
  info: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
}

/**
 * Computes capped exponential backoff with jitter (`5s -> 15s -> 45s -> ... -> 15m` max).
 */
export function computeExponentialBackoffMs(
  retryAttempt: number,
  randomFn: () => number = Math.random
): number {
  const safeAttempt = Math.max(1, retryAttempt);
  const raw = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(3, safeAttempt - 1));
  const jitterFactor = 0.85 + randomFn() * 0.3; // +/-15% jitter
  return Math.round(raw * jitterFactor);
}

export class CloudUploader {
  private readonly config: AgentConfig;
  private readonly buffer: OfflineAttendanceBuffer;
  private readonly logger: AgentLogger;

  constructor(
    config: AgentConfig,
    buffer: OfflineAttendanceBuffer,
    logger: AgentLogger = console
  ) {
    this.config = config;
    this.buffer = buffer;
    this.logger = logger;
  }

  async flushPendingQueue(): Promise<FlushQueueSummary> {
    const summary: FlushQueueSummary = {
      batchesSent: 0,
      syncedRows: 0,
      failedPermanentRows: 0,
      deferredRows: 0,
      lastError: null,
      lastHttpStatus: null,
    };

    const maskedKey = maskAgentApiKey(this.config.agentApiKey);

    while (true) {
      const batch = this.buffer.getPendingBatch(MAX_BATCH_SIZE);
      if (batch.length === 0) break;

      const ids = batch.map((r) => r.id);
      const maxRetryInBatch = Math.max(...batch.map((r) => r.retryCount));

      try {
        const res = await fetch(`${this.config.cloudApiUrl}/api/agent/attendance/batch`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Agent-Key': this.config.agentApiKey,
          },
          body: JSON.stringify({
            records: batch.map((r) => ({
              deviceUserId: r.deviceUserId,
              badgeNumber: r.badgeNumber,
              checkTime: r.checkTime,
              checkType: r.checkType,
              verifyCode: r.verifyCode,
              sn: r.sn,
              source: r.source,
            })),
          }),
          signal: AbortSignal.timeout(this.config.httpTimeoutMs),
        });

        summary.lastHttpStatus = res.status;
        const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string };

        if (res.ok) {
          this.buffer.markSynced(ids);
          summary.batchesSent += 1;
          summary.syncedRows += ids.length;
          continue;
        }

        if (res.status === 400) {
          const reason = body.error || `HTTP 400 Invalid Batch (${body.code || 'INVALID'})`;
          this.buffer.markPermanentFailure(ids, reason);
          summary.failedPermanentRows += ids.length;
          summary.lastError = reason;
          this.logger.warn(
            `[Agent Upload] Permanent validation failure for ${ids.length} rows (${maskedKey}): ${reason}`
          );
          continue;
        }

        if (res.status === 401 || res.status === 402 || res.status === 403) {
          const reason =
            res.status === 402
              ? `اشتراك الشركة منتهي (402) — تبقى ${ids.length} حركات محفوظة محلياً لحين التجديد.`
              : `رفض التوثيق/الميزة (${res.status}) للمفتاح ${maskedKey} — تبقى الحركات محفوظة محلياً.`;
          this.buffer.markRetryWithBackoff(ids, Date.now() + SLOW_PAUSE_BACKOFF_MS, reason);
          summary.deferredRows += ids.length;
          summary.lastError = reason;
          this.logger.warn(`[Agent Upload] ${reason}`);
          break;
        }

        // 429 or 5xx transient server failure
        const delayMs = computeExponentialBackoffMs(maxRetryInBatch + 1);
        const reason = body.error || `Transient Cloud HTTP ${res.status}`;
        this.buffer.markRetryWithBackoff(ids, Date.now() + delayMs, reason);
        summary.deferredRows += ids.length;
        summary.lastError = reason;
        this.logger.warn(
          `[Agent Upload] Transient HTTP ${res.status} (${maskedKey}), retry in ${Math.round(delayMs / 1000)}s.`
        );
        break;
      } catch (err: unknown) {
        const delayMs = computeExponentialBackoffMs(maxRetryInBatch + 1);
        const msg = err instanceof Error ? err.message : String(err);
        this.buffer.markRetryWithBackoff(ids, Date.now() + delayMs, msg);
        summary.deferredRows += ids.length;
        summary.lastError = msg;
        this.logger.warn(
          `[Agent Upload] Cloud unreachable (${maskedKey}), buffered ${ids.length} rows, retry in ${Math.round(delayMs / 1000)}s: ${msg}`
        );
        break;
      }
    }

    return summary;
  }

  async sendHeartbeat(extraMeta: Record<string, unknown> = {}): Promise<{ ok: boolean; status?: number; error?: string }> {
    const maskedKey = maskAgentApiKey(this.config.agentApiKey);
    const stats = this.buffer.getStats();

    try {
      const res = await fetch(`${this.config.cloudApiUrl}/api/agent/heartbeat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Agent-Key': this.config.agentApiKey,
        },
        body: JSON.stringify({
          deviceIp: this.config.zkDeviceIp,
          metadata: {
            pendingCount: stats.pending,
            syncedCount: stats.synced,
            failedPermanentCount: stats.failedPermanent,
            uptimeSec: Math.round(process.uptime()),
            ...extraMeta,
          },
        }),
        signal: AbortSignal.timeout(this.config.httpTimeoutMs),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        const errText = body.error || `HTTP ${res.status}`;
        this.logger.warn(`[Agent Heartbeat] Rejected (${res.status}) for ${maskedKey}: ${errText}`);
        return { ok: false, status: res.status, error: errText };
      }

      return { ok: true, status: res.status };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[Agent Heartbeat] Unreachable (${maskedKey}): ${msg}`);
      return { ok: false, error: msg };
    }
  }
}
