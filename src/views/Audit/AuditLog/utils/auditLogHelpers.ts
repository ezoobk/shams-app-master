import type { AuditActionType, AuditLogEntry } from '../../../../context/AuditLogContext';
import type { User } from '../../../../context/AuthContext';
import type {
  AuditExportRow,
  AuditFieldDiff,
  AuditLogFilters,
  AuditStatsSummary,
} from '../types';

export function canRevertAuditLog(log: AuditLogEntry): boolean {
  if (log.isReverted) return false;
  if (!log.targetCollection) return false;
  return ['create', 'edit', 'delete', 'status_change'].includes(log.actionType);
}

export function formatAuditDateTime(isoString: string): { date: string; time: string } {
  if (!isoString) return { date: '--', time: '' };
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return { date: isoString, time: '' };
    const date = d.toLocaleDateString('en-GB');
    const time = d.toLocaleTimeString('ar-LY', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
    return { date, time };
  } catch {
    return { date: isoString, time: '' };
  }
}

export function getAuditActionLabel(action: AuditActionType | string): string {
  switch (action) {
    case 'create':
      return 'إضافة';
    case 'edit':
      return 'تعديل';
    case 'delete':
      return 'حذف';
    case 'print':
      return 'طباعة';
    case 'status_change':
      return 'تغيير حالة';
    case 'login':
      return 'تسجيل دخول';
    case 'export':
      return 'تصدير';
    default:
      return String(action);
  }
}

export function extractEntityOptions(logs: ReadonlyArray<AuditLogEntry>): string[] {
  const set = new Set<string>();
  (logs || []).forEach((l) => {
    if (l.entityType) set.add(l.entityType);
  });
  return Array.from(set).sort();
}

export function extractUserOptions(
  logs: ReadonlyArray<AuditLogEntry>,
  users: ReadonlyArray<User>
): Array<{ id: string; name: string }> {
  const map = new Map<string, string>();
  (logs || []).forEach((l) => {
    if (l.userId && l.userDisplayName) {
      map.set(l.userId, l.userDisplayName);
    }
  });
  (users || []).forEach((u) => {
    map.set(u.id, u.displayName);
  });
  return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
}

export function filterAuditLogs(
  logs: ReadonlyArray<AuditLogEntry>,
  filters: AuditLogFilters,
  now: Date = new Date()
): AuditLogEntry[] {
  const {
    searchQuery,
    selectedAction,
    selectedUser,
    selectedEntity,
    dateFilter,
    customStartDate,
    customEndDate,
  } = filters;

  return (logs || []).filter((log) => {
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const matchesTitle = (log.title || '').toLowerCase().includes(q);
      const matchesDetails = (log.details || '').toLowerCase().includes(q);
      const matchesId = (log.entityId || '').toLowerCase().includes(q);
      const matchesUser =
        (log.userDisplayName || '').toLowerCase().includes(q) ||
        (log.userName || '').toLowerCase().includes(q);
      const matchesEntity = (log.entityType || '').toLowerCase().includes(q);
      if (!matchesTitle && !matchesDetails && !matchesId && !matchesUser && !matchesEntity) {
        return false;
      }
    }

    if (selectedAction !== 'all') {
      if (selectedAction === 'reverted') {
        if (!log.isReverted) return false;
      } else if (log.actionType !== selectedAction) {
        return false;
      }
    }

    if (selectedUser !== 'all') {
      if (log.userId !== selectedUser && log.userName !== selectedUser) return false;
    }

    if (selectedEntity !== 'all') {
      if (log.entityType !== selectedEntity) return false;
    }

    if (dateFilter !== 'all') {
      const logDate = new Date(log.timestamp);
      if (isNaN(logDate.getTime())) return false;

      if (dateFilter === 'today') {
        if (logDate.toDateString() !== now.toDateString()) return false;
      } else if (dateFilter === 'week') {
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        if (logDate < sevenDaysAgo) return false;
      } else if (dateFilter === 'month') {
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        if (logDate < thirtyDaysAgo) return false;
      } else if (dateFilter === 'custom') {
        if (customStartDate) {
          const start = new Date(`${customStartDate}T00:00:00.000`);
          if (!isNaN(start.getTime()) && logDate < start) return false;
        }
        if (customEndDate) {
          const end = new Date(`${customEndDate}T23:59:59.999`);
          if (!isNaN(end.getTime()) && logDate > end) return false;
        }
      }
    }

    return true;
  });
}

export function computeAuditStats(filteredLogs: ReadonlyArray<AuditLogEntry>): AuditStatsSummary {
  let creates = 0;
  let edits = 0;
  let deletes = 0;
  let prints = 0;
  let reverted = 0;

  (filteredLogs || []).forEach((l) => {
    if (l.isReverted) reverted++;
    if (l.actionType === 'create') creates++;
    else if (l.actionType === 'edit') edits++;
    else if (l.actionType === 'delete') deletes++;
    else if (l.actionType === 'print') prints++;
  });

  return {
    total: (filteredLogs || []).length,
    creates,
    edits,
    deletes,
    prints,
    reverted,
  };
}

export function buildAuditExportRows(filteredLogs: ReadonlyArray<AuditLogEntry>): AuditExportRow[] {
  return (filteredLogs || []).map((log, index) => {
    const { date, time } = formatAuditDateTime(log.timestamp);
    return {
      '#': index + 1,
      'التاريخ': date,
      'الوقت': time,
      'المستخدم': log.userDisplayName || log.userName || '--',
      'اسم الحساب': log.userName ? `@${log.userName}` : '--',
      'الرتبة': log.userRole === 'admin' ? 'مدير' : 'مستخدم',
      'نوع العملية': getAuditActionLabel(log.actionType),
      'القسم / الكيان': log.entityType || '--',
      'الرقم المرجعي': log.entityId || '--',
      'بيان الحركة': log.title || '--',
      'التفاصيل': log.details || '--',
    };
  });
}

function formatDiffValue(val: unknown): string {
  if (val === undefined) return '—';
  if (val === null) return 'null';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export function computeAuditStateDiff(previousState: unknown, nextState: unknown): AuditFieldDiff[] {
  const prevObj =
    previousState && typeof previousState === 'object' && !Array.isArray(previousState)
      ? (previousState as Record<string, unknown>)
      : {};
  const nextObj =
    nextState && typeof nextState === 'object' && !Array.isArray(nextState)
      ? (nextState as Record<string, unknown>)
      : {};

  const keys = Array.from(new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]));
  const diffs: AuditFieldDiff[] = [];

  for (const key of keys) {
    const beforeFormatted = formatDiffValue(prevObj[key]);
    const afterFormatted = formatDiffValue(nextObj[key]);
    if (beforeFormatted !== afterFormatted) {
      diffs.push({
        field: key,
        before: beforeFormatted,
        after: afterFormatted,
      });
    }
  }
  return diffs;
}
