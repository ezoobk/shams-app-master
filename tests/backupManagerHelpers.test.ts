import { describe, expect, it } from 'vitest';
import {
  computeBackupStats,
  DEFAULT_GDRIVE_SYNC_PATH,
  formatBackupDateParts,
  formatBackupSizeMb,
  getBackupTypeMeta,
  normalizeGoogleDriveFolderPath,
  parseGoogleServiceAccountJson,
  sortBackupsByDateDesc,
  upsertDestinationList,
} from '../src/views/Settings/BackupManager/utils/backupHelpers';
import type { BackupConfig, BackupDestination, BackupItem } from '../src/api/client';

const makeBackup = (overrides: Partial<BackupItem> = {}): BackupItem => ({
  id: 'b-1',
  fileName: 'shams-2026-12-01.sqlite',
  filePath: '/backups/shams-2026-12-01.sqlite',
  size: 2 * 1024 * 1024,
  sizeFormatted: '2.0 MB',
  createdAt: '2026-12-01T10:00:00.000Z',
  type: 'manual',
  ...overrides,
});

describe('BackupManager pure helpers', () => {
  it('formats sizes safely without NaN across valid, zero, negative, and missing values', () => {
    expect(formatBackupSizeMb(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBackupSizeMb(0)).toBe('0.0 MB');
    expect(formatBackupSizeMb(-2048)).toBe('0.0 MB');
    expect(formatBackupSizeMb(Number.NaN)).toBe('0.0 MB');
    expect(formatBackupSizeMb(undefined)).toBe('0.0 MB');
    expect(formatBackupSizeMb(null)).toBe('0.0 MB');
  });

  it('computes KPI stats cleanly for populated, empty, and malformed inputs', () => {
    const config: BackupConfig = {
      autoBackupEnabled: true,
      time1: '12:00',
      time2: '18:00',
      destinations: [
        { id: 'd1', name: 'محلي', path: 'D:\\B', type: 'local', enabled: true },
        { id: 'd2', name: 'فلاش', path: 'E:\\B', type: 'external', enabled: false },
      ],
    };
    const list = [
      makeBackup({ id: 'b1', size: 1.5 * 1024 * 1024 }),
      makeBackup({ id: 'b2', size: 2.5 * 1024 * 1024 }),
    ];

    const stats = computeBackupStats(list, config);
    expect(stats.totalCount).toBe(2);
    expect(stats.totalFormatted).toBe('4.0 MB');
    expect(stats.lastBackup?.id).toBe('b1');
    expect(stats.activeDestinationsCount).toBe(1);

    const emptyStats = computeBackupStats([], null);
    expect(emptyStats).toEqual({
      totalCount: 0,
      totalSizeBytes: 0,
      totalFormatted: '0.0 MB',
      lastBackup: null,
      activeDestinationsCount: 0,
    });
  });

  it('sorts backups newest-first and handles invalid timestamps safely', () => {
    const older = makeBackup({ id: 'old', createdAt: '2026-11-01T10:00:00.000Z' });
    const newer = makeBackup({ id: 'new', createdAt: '2026-12-01T10:00:00.000Z' });
    const invalid = makeBackup({ id: 'bad', createdAt: 'not-a-date' });

    const sorted = sortBackupsByDateDesc([older, invalid, newer]);
    expect(sorted.map((b) => b.id)).toEqual(['new', 'old', 'bad']);
    expect(sortBackupsByDateDesc(null)).toEqual([]);
  });

  it('formats date parts safely for valid and invalid timestamps', () => {
    const valid = formatBackupDateParts('2026-12-01T12:30:00.000Z', 'en-US');
    expect(valid.dateLabel).not.toBe('—');
    expect(valid.shortTimeLabel).not.toBe('—');

    expect(formatBackupDateParts(undefined)).toEqual({
      dateLabel: '—',
      timeLabel: '—',
      shortTimeLabel: '—',
    });
    expect(formatBackupDateParts('bad-date')).toEqual({
      dateLabel: '—',
      timeLabel: '—',
      shortTimeLabel: '—',
    });
  });

  it('maps backup type badges and normalizes Google Drive folder paths', () => {
    expect(getBackupTypeMeta('auto')).toEqual({ label: 'تلقائية', tone: 'auto' });
    expect(getBackupTypeMeta('pre_restore')).toEqual({ label: 'أمان قبل الاستعادة', tone: 'pre_restore' });
    expect(getBackupTypeMeta('manual')).toEqual({ label: 'يدوية', tone: 'manual' });

    expect(normalizeGoogleDriveFolderPath([])).toBe(DEFAULT_GDRIVE_SYNC_PATH);
    expect(normalizeGoogleDriveFolderPath(['G:\\My Drive'])).toBe('G:\\My Drive\\ShamsBackups');
    expect(normalizeGoogleDriveFolderPath(['G:\\My Drive\\ShamsBackups'])).toBe('G:\\My Drive\\ShamsBackups');
  });

  it('parses Google Service Account JSON safely and upserts destinations immutably', () => {
    const validJson = JSON.stringify({
      client_email: ' svc@shams.iam.gserviceaccount.com ',
      private_key: 'KEY_DATA',
    });
    expect(parseGoogleServiceAccountJson(validJson)).toEqual({
      ok: true,
      email: 'svc@shams.iam.gserviceaccount.com',
      privateKey: 'KEY_DATA',
    });
    expect(parseGoogleServiceAccountJson('{"foo": 1}')).toEqual({
      ok: false,
      reason: 'missing_fields',
    });
    expect(parseGoogleServiceAccountJson('{bad-json')).toEqual({
      ok: false,
      reason: 'invalid_json',
    });

    const initial: BackupDestination[] = [
      { id: 'd1', name: 'Primary', path: 'C:\\Backups', type: 'local', enabled: true, isDefault: true },
    ];
    const added = upsertDestinationList(initial, { id: 'd2', name: 'USB', path: 'E:\\Backups', type: 'external' });
    expect(added).toHaveLength(2);
    expect(initial).toHaveLength(1);

    const updated = upsertDestinationList(added, { id: 'd2', name: 'USB 2', path: 'F:\\Backups', type: 'external', enabled: false });
    expect(updated).toHaveLength(2);
    expect(updated[1]?.name).toBe('USB 2');
    expect(updated[1]?.enabled).toBe(false);
  });
});
