import React from 'react';
import { AlertCircle, DollarSign, Lock, Plus, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';
import type { TransactionsStats } from '../types';
import { PageHeader } from '../../../../components/ui/PageHeader';
import { StatCard } from '../../../../components/ui/Card';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';

interface TransactionsHeaderAndStatsProps {
  selectedMonth: string;
  onMonthChange: (val: string) => void;
  canCreate: boolean;
  onCreateNew: () => void;
  isSelectedMonthLocked: boolean;
  selectedMonthLockReason: string;
  stats: TransactionsStats;
}

const money = (n: number, tone: string) => (
  <span className={tone}>
    {formatCurrency(n)} <span className="text-xs font-normal">د.ل</span>
  </span>
);

/** Header controls, locked month notice banner, and 4 financial KPI cards for HR transactions. */
export const TransactionsHeaderAndStats: React.FC<TransactionsHeaderAndStatsProps> = ({
  selectedMonth,
  onMonthChange,
  canCreate,
  onCreateNew,
  isSelectedMonthLocked,
  selectedMonthLockReason,
  stats,
}) => (
  <>
    <PageHeader
      title="السلفيات والخصومات والمكافآت"
      subtitle="تسجيل ومتابعة سلف الموظفين والخصومات الجزائية والمكافآت والبدلات المعتمدة"
      icon={Wallet}
      actions={
        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          <label className="flex flex-1 items-center gap-2 rounded-control bg-surface-muted px-2 py-0.5 sm:flex-none">
            <span className="shrink-0 text-xs font-bold text-ink-muted">شهر الاستحقاق:</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={e => onMonthChange(e.target.value)}
              className="h-8 min-w-[8.5rem] flex-1 rounded-control border border-border-subtle bg-surface-card px-2 text-center text-sm font-bold tabular-nums text-ink focus:outline-none focus:ring-2 focus:ring-brand-soft-strong"
            />
          </label>
          {canCreate && (
            <Button icon={Plus} className="flex-1 sm:flex-none" onClick={onCreateNew}>
              إضافة حركة جديدة
            </Button>
          )}
        </div>
      }
    />

    {selectedMonth && isSelectedMonthLocked && (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-surface-muted p-3.5 text-xs text-ink"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
          <div>
            <span className="font-bold">
              شهر (<span className="tabular-nums" dir="ltr">{selectedMonth}</span>) مغلق:{' '}
            </span>
            <span>
              {selectedMonthLockReason}. لا يمكن إضافة أو تعديل أو حذف سلفيات لهذا الشهر للحفاظ على دقة الرواتب
              المعتمدة.
            </span>
          </div>
        </div>
        <Badge tone="neutral">
          <Lock className="h-3 w-3" aria-hidden />
          سجل مقفل
        </Badge>
      </div>
    )}

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard label="إجمالي السلفيات المسحوبة" icon={TrendingDown} value={money(stats.advances, 'text-danger-ink')} />
      <StatCard label="إجمالي الخصومات الجزائية" icon={AlertCircle} value={money(stats.deductions, 'text-warning-ink')} />
      <StatCard label="إجمالي المكافآت التشجيعية" icon={TrendingUp} value={money(stats.bonuses, 'text-success-ink')} />
      <StatCard label="إجمالي البدلات الإضافية" icon={DollarSign} value={money(stats.allowances, 'text-info-ink')} />
    </div>
  </>
);
