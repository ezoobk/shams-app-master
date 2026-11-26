import { maskAgentApiKey, type AgentConfig } from './config.js';
import { CloudUploader, type AgentLogger, type FlushQueueSummary } from './cloudUploader.js';
import type { OfflineAttendanceBuffer } from './offlineBuffer.js';
import type { ZkAttendanceSource } from './zkTcpClient.js';

export interface SyncCycleReport {
  fetchedCount: number;
  enqueuedNew: number;
  zkError: string | null;
  flush: FlushQueueSummary;
  prunedOldSynced: number;
}

/**
 * Serialized local agent runner guaranteeing zero concurrent TCP port-4370 sessions,
 * independent 5-minute cloud heartbeats, crash-safe SQLite buffering, and clean shutdown.
 */
export class AgentRunner {
  private readonly config: AgentConfig;
  private readonly zkSource: ZkAttendanceSource;
  private readonly buffer: OfflineAttendanceBuffer;
  private readonly uploader: CloudUploader;
  private readonly logger: AgentLogger;

  private running = false;
  private syncInFlight: Promise<SyncCycleReport> | null = null;
  private heartbeatInFlight: Promise<void> | null = null;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
  private lastKnownSerial: string | null = null;

  constructor(opts: {
    config: AgentConfig;
    zkSource: ZkAttendanceSource;
    buffer: OfflineAttendanceBuffer;
    logger?: AgentLogger;
  }) {
    this.config = opts.config;
    this.zkSource = opts.zkSource;
    this.buffer = opts.buffer;
    this.logger = opts.logger ?? console;
    this.uploader = new CloudUploader(this.config, this.buffer, this.logger);
  }

  /**
   * Executes one serialized pull-buffer-flush-prune cycle (never overlaps TCP sessions).
   */
  async runSyncCycle(): Promise<SyncCycleReport> {
    if (this.syncInFlight) {
      return this.syncInFlight;
    }

    const work = (async (): Promise<SyncCycleReport> => {
      let fetchedCount = 0;
      let enqueuedNew = 0;
      let zkError: string | null = null;

      try {
        const res = await this.zkSource.fetchAttendanceLogs(
          this.config.zkDeviceIp,
          this.config.zkDevicePort,
          this.config.zkTimeoutMs
        );
        fetchedCount = res.logs.length;
        this.lastKnownSerial = res.serialNumber || this.lastKnownSerial;
        const deviceKey = res.serialNumber || this.config.zkDeviceIp;
        const enq = this.buffer.enqueuePunches(deviceKey, res.logs);
        enqueuedNew = enq.inserted;
      } catch (err: unknown) {
        zkError = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `[Agent ZKTeco] Pull warning (${this.config.zkDeviceIp}:${this.config.zkDevicePort}): ${zkError}`
        );
      }

      const flush = await this.uploader.flushPendingQueue();
      const prunedOldSynced = this.buffer.pruneSyncedOlderThan(this.config.retentionDays);

      return { fetchedCount, enqueuedNew, zkError, flush, prunedOldSynced };
    })();

    this.syncInFlight = work;
    try {
      return await work;
    } finally {
      this.syncInFlight = null;
    }
  }

  /**
   * Independent heartbeat loop unaffected by slow/hung local ZKTeco TCP pulls.
   */
  async runHeartbeatCycle(): Promise<{ ok: boolean; status?: number; error?: string }> {
    if (this.heartbeatInFlight) {
      await this.heartbeatInFlight;
      return { ok: true };
    }
    let result: { ok: boolean; status?: number; error?: string } = { ok: false };
    const work = (async () => {
      result = await this.uploader.sendHeartbeat({
        serialNumber: this.lastKnownSerial,
        zkDeviceIp: this.config.zkDeviceIp,
      });
    })();
    this.heartbeatInFlight = work;
    try {
      await work;
      return result;
    } finally {
      this.heartbeatInFlight = null;
    }
  }

  private scheduleNextSync(): void {
    if (!this.running) return;
    this.syncTimer = setTimeout(() => {
      void this.runSyncCycle().finally(() => this.scheduleNextSync());
    }, this.config.pollIntervalMs);
  }

  private scheduleNextHeartbeat(): void {
    if (!this.running) return;
    this.heartbeatTimer = setTimeout(() => {
      void this.runHeartbeatCycle().finally(() => this.scheduleNextHeartbeat());
    }, this.config.heartbeatIntervalMs);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.logger.info(
      `[Shams Agent] Started (cloud=${this.config.cloudApiUrl}, key=${maskAgentApiKey(this.config.agentApiKey)}, zk=${this.config.zkDeviceIp}:${this.config.zkDevicePort})`
    );
    void this.runHeartbeatCycle().finally(() => this.scheduleNextHeartbeat());
    void this.runSyncCycle().finally(() => this.scheduleNextSync());
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.heartbeatTimer) {
      clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    await Promise.allSettled([this.syncInFlight, this.heartbeatInFlight].filter(Boolean));
    this.buffer.close();
    this.logger.info('[Shams Agent] Stopped gracefully.');
  }
}
