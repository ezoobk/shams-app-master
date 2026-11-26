import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ZkPunchRecord } from './zkTcpClient.js';

export type BufferRowStatus = 'pending' | 'synced' | 'failed_permanent';

export interface BufferedAttendanceRow {
  id: number;
  dedupKey: string;
  deviceKey: string;
  deviceUserId: string;
  badgeNumber: string;
  checkTime: string;
  checkType: string;
  verifyCode: string | null;
  sn: string | null;
  source: string;
  status: BufferRowStatus;
  retryCount: number;
  nextRetryAt: number;
  lastError: string | null;
}

export interface BufferStats {
  pending: number;
  synced: number;
  failedPermanent: number;
  maxRetryCount: number;
  nextRetryAt: number | null;
}

export interface EnqueueResult {
  total: number;
  inserted: number;
  ignoredDuplicates: number;
}

/**
 * Durable crash-safe SQLite Offline Buffer powered by built-in `node:sqlite` (`WAL` + `FULL` sync).
 */
export class OfflineAttendanceBuffer {
  private readonly db: DatabaseSync;
  private closed = false;

  constructor(dbPath: string) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = FULL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS attendance_buffer (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        dedup_key TEXT NOT NULL UNIQUE,
        device_key TEXT NOT NULL,
        device_user_id TEXT NOT NULL,
        badge_number TEXT NOT NULL,
        check_time TEXT NOT NULL,
        check_type TEXT NOT NULL DEFAULT 'I',
        verify_code TEXT,
        sn TEXT,
        source TEXT NOT NULL DEFAULT 'zkteco',
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'synced', 'failed_permanent')),
        retry_count INTEGER NOT NULL DEFAULT 0,
        next_retry_at INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        synced_at INTEGER,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_buffer_status_retry
        ON attendance_buffer (status, next_retry_at, id);
    `);
  }

  getPragmaState(): { journalMode: string; synchronous: number; busyTimeout: number } {
    const jm = this.db.prepare('PRAGMA journal_mode;').get() as { journal_mode?: string };
    const sy = this.db.prepare('PRAGMA synchronous;').get() as { synchronous?: number };
    const bt = this.db.prepare('PRAGMA busy_timeout;').get() as { timeout?: number };
    return {
      journalMode: String(jm?.journal_mode || '').toLowerCase(),
      synchronous: Number(sy?.synchronous ?? -1),
      busyTimeout: Number(bt?.timeout ?? -1),
    };
  }

  enqueuePunches(deviceKey: string, punches: ZkPunchRecord[]): EnqueueResult {
    if (punches.length === 0) {
      return { total: 0, inserted: 0, ignoredDuplicates: 0 };
    }

    const cleanDeviceKey = (deviceKey || 'default-device').trim();
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO attendance_buffer (
        dedup_key, device_key, device_user_id, badge_number, check_time,
        check_type, verify_code, sn, source, status, retry_count, next_retry_at, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, 0, ?)
    `);

    const nowMs = Date.now();
    let inserted = 0;
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      for (const p of punches) {
        const userId = p.deviceUserId.trim();
        const badge = (p.badgeNumber || p.deviceUserId).trim();
        const checkTime = p.checkTime.trim();
        if (!userId || !checkTime) continue;

        const dedupKey = `${cleanDeviceKey}|${userId}|${checkTime}`;
        const res = stmt.run(
          dedupKey,
          cleanDeviceKey,
          userId,
          badge,
          checkTime,
          p.checkType || 'I',
          p.verifyCode || null,
          p.sn || cleanDeviceKey,
          p.source || 'zkteco',
          nowMs
        );
        if (Number(res.changes) > 0) {
          inserted += 1;
        }
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return {
      total: punches.length,
      inserted,
      ignoredDuplicates: punches.length - inserted,
    };
  }

  getPendingBatch(limit = 500, nowMs = Date.now()): BufferedAttendanceRow[] {
    const safeLimit = Math.max(1, Math.min(limit, 500));
    const rows = this.db
      .prepare(
        `SELECT id, dedup_key, device_key, device_user_id, badge_number, check_time,
                check_type, verify_code, sn, source, status, retry_count, next_retry_at, last_error
         FROM attendance_buffer
         WHERE status = 'pending' AND next_retry_at <= ?
         ORDER BY id ASC
         LIMIT ?`
      )
      .all(nowMs, safeLimit) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: Number(r.id),
      dedupKey: String(r.dedup_key),
      deviceKey: String(r.device_key),
      deviceUserId: String(r.device_user_id),
      badgeNumber: String(r.badge_number),
      checkTime: String(r.check_time),
      checkType: String(r.check_type),
      verifyCode: r.verify_code ? String(r.verify_code) : null,
      sn: r.sn ? String(r.sn) : null,
      source: String(r.source),
      status: String(r.status) as BufferRowStatus,
      retryCount: Number(r.retry_count),
      nextRetryAt: Number(r.next_retry_at),
      lastError: r.last_error ? String(r.last_error) : null,
    }));
  }

  markSynced(ids: number[], nowMs = Date.now()): void {
    if (ids.length === 0) return;
    const stmt = this.db.prepare(
      "UPDATE attendance_buffer SET status = 'synced', synced_at = ?, last_error = NULL WHERE id = ?"
    );
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      for (const id of ids) {
        stmt.run(nowMs, id);
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  markRetryWithBackoff(ids: number[], nextRetryAtMs: number, errorMsg: string): void {
    if (ids.length === 0) return;
    const stmt = this.db.prepare(
      "UPDATE attendance_buffer SET retry_count = retry_count + 1, next_retry_at = ?, last_error = ? WHERE id = ? AND status = 'pending'"
    );
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      for (const id of ids) {
        stmt.run(nextRetryAtMs, errorMsg.slice(0, 500), id);
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  markPermanentFailure(ids: number[], errorMsg: string): void {
    if (ids.length === 0) return;
    const stmt = this.db.prepare(
      "UPDATE attendance_buffer SET status = 'failed_permanent', last_error = ? WHERE id = ?"
    );
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      for (const id of ids) {
        stmt.run(errorMsg.slice(0, 500), id);
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  /**
   * Deletes `status = 'synced'` rows older than `retentionDays` without touching `pending` rows.
   */
  pruneSyncedOlderThan(retentionDays = 30, nowMs = Date.now()): number {
    const cutoffMs = nowMs - Math.max(1, retentionDays) * 24 * 60 * 60 * 1000;
    const res = this.db
      .prepare("DELETE FROM attendance_buffer WHERE status = 'synced' AND synced_at IS NOT NULL AND synced_at < ?")
      .run(cutoffMs);
    return Number(res.changes) || 0;
  }

  getStats(): BufferStats {
    const row = this.db
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_cnt,
           SUM(CASE WHEN status = 'synced' THEN 1 ELSE 0 END) AS synced_cnt,
           SUM(CASE WHEN status = 'failed_permanent' THEN 1 ELSE 0 END) AS failed_cnt,
           COALESCE(MAX(CASE WHEN status = 'pending' THEN retry_count ELSE 0 END), 0) AS max_retry,
           MIN(CASE WHEN status = 'pending' AND next_retry_at > 0 THEN next_retry_at ELSE NULL END) AS min_next_retry
         FROM attendance_buffer`
      )
      .get() as Record<string, unknown>;

    return {
      pending: Number(row?.pending_cnt ?? 0),
      synced: Number(row?.synced_cnt ?? 0),
      failedPermanent: Number(row?.failed_cnt ?? 0),
      maxRetryCount: Number(row?.max_retry ?? 0),
      nextRetryAt: row?.min_next_retry != null ? Number(row.min_next_retry) : null,
    };
  }

  forceEligiblePendingForTest(): void {
    this.db.exec("UPDATE attendance_buffer SET next_retry_at = 0 WHERE status = 'pending'");
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.db.close();
  }
}
