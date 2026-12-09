import React from 'react';
import { Clock, Edit3, PlusCircle, Printer, RotateCcw, Trash2 } from 'lucide-react';
import { StatCard } from '../../../../components/ui/Card';
import type { AuditStatsSummary } from '../types';

export const AuditStatsCards: React.FC<{ stats: AuditStatsSummary }> = ({ stats }) => (
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
    <StatCard label="إجمالي الحركات" value={stats.total} note="حركة مسجلة مطابقة" icon={Clock} />
    <StatCard
      label="عمليات الإضافة"
      value={stats.creates}
      note="إنشاء مستندات وبنود"
      noteTone="success"
      icon={PlusCircle}
    />
    <StatCard label="عمليات التعديل" value={stats.edits} note="تحديث بيانات وحالات" icon={Edit3} />
    <StatCard label="عمليات الحذف" value={stats.deletes} note="حذف سجلات ومستندات" noteTone="danger" icon={Trash2} />
    <StatCard label="عمليات الطباعة" value={stats.prints} note="طباعة وتصدير أوامر" icon={Printer} />
    <StatCard label="تم التراجع عنها" value={stats.reverted} note="حركات ملغاة ومعكوسة" icon={RotateCcw} />
  </div>
);
