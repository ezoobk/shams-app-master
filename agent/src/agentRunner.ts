import { maskAgentApiKey, type AgentConfig } from './config.js';
import {
  CloudUploader,
  type AgentLogger,
  type CheckInResult,
  type DeviceReport,
  type FlushQueueSummary,
  type RemoteDevice,
} from './cloudUploader.js';
import type { OfflineAttendanceBuffer } from './offlineBuffer.js';
import { ZkError } from './zkProtocol.js';
import type { ZkAttendanceSource, ZkTarget } from './zkTcpClient.js';

export interface PullReport {
  fetchedCount: number;
  enqueuedNew: number;
  flush: FlushQueueSummary;
}

/**
 * Checks in with the site every minute, takes the device list and commands from the answer, and reads the
 * devices one at a time. The device list is kept in memory only: it carries the devices' passwords.
 */
export class AgentRunner {
  private readonly config: AgentConfig;
  private readonly zkSource: ZkAttendanceSource;
  private readonly buffer: OfflineAttendanceBuffer;
  private readonly uploader: CloudUploader;
  private readonly logger: AgentLogger;

  private devices: RemoteDevice[] = [];
  /** Latest unsent result of each device; a command's answer is never replaced by a later routine read. */
  private readonly reports = new Map<string, DeviceReport>();
  private readonly doneCommands = new Set<string>();
  /** Devices already read with their current settings; a new or edited one is read at once. */
  private readonly seen = new Set<string>();
  private lastPullAt = 0;
  private running = false;
  private cycle: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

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

  private target(device: RemoteDevice): ZkTarget {
    return { ip: device.ip, port: device.port, commKey: device.commKey, timeoutMs: this.config.zkTimeoutMs };
  }

  private static settingsKey(d: RemoteDevice): string {
    return `${d.id}|${d.ip}|${d.port}|${d.commKey}`;
  }

  private report(device: RemoteDevice, report: Omit<DeviceReport, 'id'>): void {
    const previous = this.reports.get(device.id);
    this.reports.set(device.id, {
      id: device.id,
      ...report,
      ...(previous?.commandId && !report.commandId
        ? { commandId: previous.commandId, message: previous.message ?? previous.error, ok: previous.ok }
        : {}),
    });
  }

  private failed(device: RemoteDevice, err: unknown, commandId: string | null): void {
    const message = err instanceof Error ? err.message : String(err);
    this.logger.warn(`[Agent ZKTeco] ${device.name} (${device.ip}:${device.port}): ${message}`);
    this.report(device, {
      ok: false,
      errorCode: err instanceof ZkError ? err.code : 'UNKNOWN',
      error: message.slice(0, 300),
      commandId,
    });
  }

  private async pull(device: RemoteDevice, commandId: string | null): Promise<{ fetched: number; added: number }> {
    this.seen.add(AgentRunner.settingsKey(device));
    try {
      const res = await this.zkSource.fetchAttendanceLogs(this.target(device));
      const added = this.buffer.enqueuePunches(res.serialNumber || device.ip, res.logs).inserted;
      const lastPunchAt = res.logs.reduce<string | null>(
        (last, log) => (last === null || log.checkTime > last ? log.checkTime : last),
        null
      );
      this.report(device, {
        ok: true,
        serialNumber: res.serialNumber,
        model: res.model,
        logCount: res.logCount,
        lastPunchAt,
        commandId,
        message: commandId ? `تمت القراءة: ${added} بصمة جديدة من ${res.logs.length} في الجهاز.` : null,
      });
      return { fetched: res.logs.length, added };
    } catch (err) {
      this.failed(device, err, commandId);
      return { fetched: 0, added: 0 };
    }
  }

  private async test(device: RemoteDevice, commandId: string): Promise<void> {
    try {
      const info = await this.zkSource.probe(this.target(device));
      this.report(device, {
        ok: true,
        ...info,
        commandId,
        message: `الاتصال ناجح: ${info.model || 'جهاز ZKTeco'}، وفيه ${info.logCount} بصمة.`,
      });
    } catch (err) {
      this.failed(device, err, commandId);
    }
  }

  /** Reads every device and sends what is new. */
  async pullAll(): Promise<PullReport> {
    this.lastPullAt = Date.now();
    let fetchedCount = 0;
    let enqueuedNew = 0;
    for (const device of this.devices) {
      const res = await this.pull(device, null);
      fetchedCount += res.fetched;
      enqueuedNew += res.added;
    }
    const flush = await this.uploader.flushPendingQueue();
    this.buffer.pruneSyncedOlderThan(this.config.retentionDays);
    return { fetchedCount, enqueuedNew, flush };
  }

  async checkIn(): Promise<CheckInResult> {
    const sent = [...this.reports.values()];
    const res = await this.uploader.checkIn(sent);
    if (res.ok) {
      this.devices = res.devices;
      for (const report of sent) if (this.reports.get(report.id) === report) this.reports.delete(report.id);
    } else if (res.status === 401 || res.status === 403) {
      // Stopped from the site, or replaced by another agent: stop reading the devices too.
      this.devices = [];
      this.reports.clear();
    }
    return res;
  }

  private async runCommands(): Promise<boolean> {
    let ran = false;
    let pulled = false;
    for (const device of this.devices) {
      const command = device.command;
      if (!command || this.doneCommands.has(command.id)) continue;
      this.doneCommands.add(command.id);
      ran = true;
      if (command.kind === 'test') await this.test(device, command.id);
      else {
        await this.pull(device, command.id);
        pulled = true;
      }
    }
    if (pulled) await this.uploader.flushPendingQueue();
    return ran;
  }

  /** One full round: check in, run what was asked, read the devices when it is time, answer. */
  async runCycle(): Promise<void> {
    this.cycle ??= (async () => {
      const first = await this.checkIn();
      if (await this.runCommands()) await this.checkIn();
      const due = Date.now() - this.lastPullAt >= this.config.pollIntervalMs;
      if (this.devices.some((d) => due || !this.seen.has(AgentRunner.settingsKey(d)))) {
        await this.pullAll();
        await this.checkIn();
      } else if (first.ok) {
        // Punches kept from an earlier outage go out as soon as the site answers again.
        await this.uploader.flushPendingQueue();
      }
    })().finally(() => {
      this.cycle = null;
    });
    return this.cycle;
  }

  private loop(): void {
    void this.runCycle()
      .catch((err: unknown) => this.logger.error(`[Duha Agent] ${err instanceof Error ? err.message : String(err)}`))
      .finally(() => {
        if (this.running) this.timer = setTimeout(() => this.loop(), this.config.checkInIntervalMs);
      });
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.logger.info(
      `[Duha Agent] Started (site=${this.config.cloudApiUrl}, key=${maskAgentApiKey(this.config.agentApiKey)})`
    );
    this.loop();
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    await this.cycle?.catch(() => undefined);
    this.buffer.close();
    this.logger.info('[Duha Agent] Stopped.');
  }
}
