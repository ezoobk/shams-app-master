import { describe, it, expect } from 'vitest';
import type { AuditLogEntry } from '../src/context/AuditLogContext';
import {
  buildAuditExportRows,
  canRevertAuditLog,
  computeAuditStateDiff,
  computeAuditStats,
  filterAuditLogs,
} from '../src/views/Audit/AuditLog/utils/auditLogHelpers';

function makeLog(overrides: Partial<AuditLogEntry> = {}): AuditLogEntry {
  return {
    id: 'LOG-1',
    timestamp: '2026-05-15T10:30:00.000Z',
    userId: 'u1',
    userName: 'ali',
    userDisplayName: 'علي محمد',
    userRole: 'admin',
    actionType: 'edit',
    entityType: 'فواتير المبيعات',
    entityId: 'INV-001',
    title: 'تعديل فاتورة INV-001',
    details: 'تحديث السعر',
    targetCollection: 'invoices',
    ...overrides,
  };
}

describe('AuditLog helpers (filtering, stats, diff, export)', () => {
  const fixedNow = new Date('2026-05-15T18:00:00.000Z');

  it('handles empty logs gracefully across filters, stats, and export rows', () => {
    expect(
      filterAuditLogs([], {
        searchQuery: 'اختبار',
        selectedAction: 'all',
        selectedUser: 'all',
        selectedEntity: 'all',
        dateFilter: 'today',
        customStartDate: '',
        customEndDate: '',
      })
    ).toEqual([]);

    expect(computeAuditStats([])).toEqual({
      total: 0,
      creates: 0,
      edits: 0,
      deletes: 0,
      prints: 0,
      reverted: 0,
    });
    expect(buildAuditExportRows([])).toEqual([]);
  });

  it('applies composite filters (keyword + user + entity + action + date presets/boundaries)', () => {
    const logs: AuditLogEntry[] = [
      makeLog({
        id: 'L1',
        timestamp: '2026-05-15T09:00:00.000Z',
        actionType: 'create',
        userId: 'u1',
        entityType: 'التقديرات',
        title: 'إنشاء تقدير جديد',
      }),
      makeLog({
        id: 'L2',
        timestamp: '2026-05-10T12:00:00.000Z',
        actionType: 'edit',
        userId: 'u1',
        entityType: 'فواتير المبيعات',
        title: 'تعديل فاتورة INV-002',
      }),
      makeLog({
        id: 'L3',
        timestamp: '2026-04-01T12:00:00.000Z',
        actionType: 'delete',
        userId: 'u2',
        userName: 'omar',
        userDisplayName: 'عمر',
        entityType: 'العملاء',
        isReverted: true,
      }),
      makeLog({
        id: 'L4',
        timestamp: 'invalid-timestamp',
        actionType: 'print',
      }),
    ];

    // Today filter
    const todayLogs = filterAuditLogs(
      logs,
      {
        searchQuery: '',
        selectedAction: 'all',
        selectedUser: 'all',
        selectedEntity: 'all',
        dateFilter: 'today',
        customStartDate: '',
        customEndDate: '',
      },
      fixedNow
    );
    expect(todayLogs.map((l) => l.id)).toEqual(['L1']);

    // Custom boundary + keyword + entity + user
    const customLogs = filterAuditLogs(
      logs,
      {
        searchQuery: 'INV-002',
        selectedAction: 'edit',
        selectedUser: 'u1',
        selectedEntity: 'فواتير المبيعات',
        dateFilter: 'custom',
        customStartDate: '2026-05-10',
        customEndDate: '2026-05-10',
      },
      fixedNow
    );
    expect(customLogs.map((l) => l.id)).toEqual(['L2']);

    // Reverted filter
    const revertedOnly = filterAuditLogs(
      logs,
      {
        searchQuery: '',
        selectedAction: 'reverted',
        selectedUser: 'all',
        selectedEntity: 'all',
        dateFilter: 'all',
        customStartDate: '',
        customEndDate: '',
      },
      fixedNow
    );
    expect(revertedOnly.map((l) => l.id)).toEqual(['L3']);
  });

  it('computes state diffs safely even with null, undefined, and nested objects', () => {
    const diffs = computeAuditStateDiff(
      {
        total: 100,
        customer: { name: 'أحمد' },
        removedField: null,
        unchanged: 'same',
      },
      {
        total: 250,
        customer: { name: 'سالم' },
        addedField: undefined,
        unchanged: 'same',
      }
    );

    expect(diffs).toEqual([
      { field: 'total', before: '100', after: '250' },
      { field: 'customer', before: '{"name":"أحمد"}', after: '{"name":"سالم"}' },
      { field: 'removedField', before: 'null', after: '—' },
    ]);

    expect(computeAuditStateDiff(null, undefined)).toEqual([]);
  });

  it('checks revert eligibility and formats Excel export rows cleanly', () => {
    expect(canRevertAuditLog(makeLog({ actionType: 'edit', targetCollection: 'invoices', isReverted: false }))).toBe(true);
    expect(canRevertAuditLog(makeLog({ actionType: 'print', targetCollection: 'invoices' }))).toBe(false);
    expect(canRevertAuditLog(makeLog({ actionType: 'edit', targetCollection: 'invoices', isReverted: true }))).toBe(false);
    expect(canRevertAuditLog(makeLog({ actionType: 'edit', targetCollection: undefined }))).toBe(false);

    const rows = buildAuditExportRows([
      makeLog({ userDisplayName: '', userName: '', details: undefined, entityId: undefined }),
    ]);
    expect(rows[0]).toMatchObject({
      '#': 1,
      'المستخدم': '--',
      'اسم الحساب': '--',
      'نوع العملية': 'تعديل',
      'الرقم المرجعي': '--',
      'التفاصيل': '--',
    });
  });
});
