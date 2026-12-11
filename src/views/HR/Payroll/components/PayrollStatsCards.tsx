import React from 'react';
import { DollarSign, Sparkles, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';
import type { PayrollTotals } from '../types';
import { StatCard } from '../../../../components/ui/Card';
import { Badge } from '../../../../components/ui/Badge';

export interface PayrollStatsCardsProps {
  totals: PayrollTotals;
  filteredItemsCount: number;
}

const Money: React.FC<{ value: number; sign?: '+' | '-' }> = ({ value, sign }) => (
  <span dir="ltr" className="whitespace-nowrap font-mono">
    {sign}
    {formatCurrency(value)} <span className="font-sans text-sm font-semibold">د.ل</span>
  </span>
);

export const PayrollStatsCards: React.FC<PayrollStatsCardsProps> = ({ totals, filteredItemsCount }) => {
  const hasSettled = totals.totalSettledOffCyclePaid > 0;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div className="col-span-2 flex flex-col justify-center rounded-card bg-brand-primary p-4 text-white shadow-card lg:row-span-2">
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-white/80">
          <span className="flex items-center gap-1.5">
            <DollarSign className="h-4 w-4" aria-hidden />
            صافي الرواتب المستحقة للصرف حالياً
          </span>
          {hasSettled && <Badge tone="warning">مخالصات مسواة</Badge>}
        </div>
        <div className="mt-1 text-3xl font-black">
          <Money value={totals.totalPayableCurrent} />
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/75">
          <span>إجمالي {filteredItemsCount} موظف مشمول</span>
          {hasSettled && (
            <span className="font-bold">
              صُرف بمخالصات: <Money value={totals.totalSettledOffCyclePaid} />
            </span>
          )}
        </div>
      </div>

      <StatCard label="الرواتب الأساسية / المقررة" icon={Wallet} value={<Money value={totals.totalBase} />} />
      <StatCard label="العمل الإضافي (+)" icon={TrendingUp} value={<Money value={totals.totalOvertime} sign="+" />} />
      <StatCard
        label="مكافآت وبدلات (+)"
        icon={Sparkles}
        value={<Money value={totals.totalAdditions} sign="+" />}
        note={`مكافأة: ${totals.totalBonuses} | بدل: ${totals.totalAllowances}`}
        noteTone="success"
      />
      <StatCard
        label="سلفيات وخصم (-)"
        icon={TrendingDown}
        value={<Money value={totals.totalAdvAndDed} sign="-" />}
        note={`سلف: ${totals.totalAdvances} | جزاء: ${totals.totalDeductions}`}
        noteTone="danger"
      />
    </div>
  );
};
