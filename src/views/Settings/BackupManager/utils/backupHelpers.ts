import type { BackupConfig, BackupDestination, BackupItem } from '../types';

export const DEFAULT_GDRIVE_SYNC_PATH = 'G:\\My Drive\\ShamsBackups';

/** Formats a byte size into megabytes (e.g. `12.5 MB`), guarding invalid numbers. */
export function formatBackupSizeMb(bytes: number | null | undefined): string {
  const safeBytes = typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  return `${(safeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface BackupSummaryStats {
  totalCount: number;
  totalSizeBytes: number;
  totalFormatted: string;
  lastBackup: BackupItem | null;
  activeDestinationsCount: number;
}

/** Computes KPI summary totals for backup history cards without mutating input arrays. */
export function computeBackupStats(
  backups: BackupItem[] | null | undefined,
  config: BackupConfig | null | undefined,
): BackupSummaryStats {
  const safeBackups = Array.isArray(backups) ? backups : [];
  const totalSizeBytes = safeBackups.reduce((acc, item) => {
    const size = typeof item?.size === 'number' && Number.isFinite(item.size) && item.size > 0 ? item.size : 0;
    return acc + size;
  }, 0);
  const destinations = Array.isArray(config?.destinations) ? config.destinations : [];
  const activeDestinationsCount = destinations.filter((dest) => Boolean(dest?.enabled)).length;

  return {
    totalCount: safeBackups.length,
    totalSizeBytes,
    totalFormatted: formatBackupSizeMb(totalSizeBytes),
    lastBackup: safeBackups.length > 0 ? safeBackups[0] : null,
    activeDestinationsCount,
  };
}

/** Returns a shallow copy sorted newest-first, treating missing/invalid dates as epoch 0. */
export function sortBackupsByDateDesc(backups: BackupItem[] | null | undefined): BackupItem[] {
  if (!Array.isArray(backups)) return [];
  return [...backups].sort((a, b) => {
    const timeA = Date.parse(a?.createdAt ?? '');
    const timeB = Date.parse(b?.createdAt ?? '');
    const safeA = Number.isFinite(timeA) ? timeA : 0;
    const safeB = Number.isFinite(timeB) ? timeB : 0;
    return safeB - safeA;
  });
}

/** Formats an ISO timestamp into safe date and time display strings. */
export function formatBackupDateParts(
  createdAt: string | null | undefined,
  locale = 'ar-LY',
): { dateLabel: string; timeLabel: string; shortTimeLabel: string } {
  if (!createdAt) {
    return { dateLabel: '—', timeLabel: '—', shortTimeLabel: '—' };
  }
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) {
    return { dateLabel: '—', timeLabel: '—', shortTimeLabel: '—' };
  }
  return {
    dateLabel: parsed.toLocaleDateString(locale),
    timeLabel: parsed.toLocaleTimeString(locale),
    shortTimeLabel: parsed.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
  };
}

export interface BackupTypeMeta {
  label: string;
  tone: 'auto' | 'pre_restore' | 'manual';
}

/** Maps a backup type code to its Arabic display label and visual tone. */
export function getBackupTypeMeta(type: BackupItem['type'] | string | undefined): BackupTypeMeta {
  if (type === 'auto') {
    return { label: 'تلقائية', tone: 'auto' };
  }
  if (type === 'pre_restore') {
    return { label: 'أمان قبل الاستعادة', tone: 'pre_restore' };
  }
  return { label: 'يدوية', tone: 'manual' };
}

/** Resolves the suggested local Google Drive sync directory path. */
export function normalizeGoogleDriveFolderPath(detectedFolders: string[] | null | undefined): string {
  if (!Array.isArray(detectedFolders) || detectedFolders.length === 0) {
    return DEFAULT_GDRIVE_SYNC_PATH;
  }
  const picked = (detectedFolders[0] || '').trim();
  if (!picked) {
    return DEFAULT_GDRIVE_SYNC_PATH;
  }
  return picked.endsWith('ShamsBackups') ? picked : `${picked}\\ShamsBackups`;
}

export type ParsedServiceAccountResult =
  | { ok: true; email: string; privateKey: string }
  | { ok: false; reason: 'invalid_json' | 'missing_fields' };

/** Validates and extracts `client_email` and `private_key` from a Google Service Account JSON payload. */
export function parseGoogleServiceAccountJson(rawText: string | null | undefined): ParsedServiceAccountResult {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, reason: 'invalid_json' };
  }
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, reason: 'missing_fields' };
    }
    const record = parsed as Record<string, unknown>;
    const email = typeof record.client_email === 'string' ? record.client_email.trim() : '';
    const privateKey = typeof record.private_key === 'string' ? record.private_key : '';
    if (!email || !privateKey) {
      return { ok: false, reason: 'missing_fields' };
    }
    return { ok: true, email, privateKey };
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
}

/** Inserts or updates a destination item by `id` without mutating the source list. */
export function upsertDestinationList(
  destinations: BackupDestination[] | null | undefined,
  draft: Partial<BackupDestination>,
  fallbackId?: string,
): BackupDestination[] {
  const safeList = Array.isArray(destinations) ? destinations : [];
  const resolvedId = (draft.id || fallbackId || '').trim();
  const normalized: BackupDestination = {
    id: resolvedId,
    name: (draft.name || '').trim(),
    path: (draft.path || '').trim(),
    type: draft.type || 'local',
    enabled: draft.enabled ?? true,
    ...(draft.isDefault !== undefined ? { isDefault: draft.isDefault } : {}),
    ...(draft.lastBackupTime !== undefined ? { lastBackupTime: draft.lastBackupTime } : {}),
    ...(draft.lastStatus !== undefined ? { lastStatus: draft.lastStatus } : {}),
  };

  if (resolvedId && safeList.some((d) => d.id === resolvedId)) {
    return safeList.map((d) => (d.id === resolvedId ? normalized : d));
  }
  return [...safeList, normalized];
}
