import React from 'react';
import { LayoutDashboard, ShieldAlert } from 'lucide-react';

export const DashboardEmptyState: React.FC = () => {
  return (
    <div className="bg-surface-card rounded-card border border-border-subtle shadow-card p-12 text-center max-w-lg mx-auto my-12 animate-in fade-in zoom-in-95 duration-300">
      <div className="w-16 h-16 bg-brand-soft text-brand-primary rounded-2xl flex items-center justify-center mx-auto mb-4">
        <LayoutDashboard className="w-8 h-8" aria-hidden="true" />
      </div>
      <h3 className="text-xl font-bold text-ink mb-2">لوحة التحكم فارغة</h3>
      <p className="text-sm text-ink-muted leading-relaxed mb-6">
        لم يتم تفعيل بطاقات معلومات أو أزرار اختصارات لحسابك في لوحة التحكم بعد. يمكنك استخدام القائمة الجانبية للتنقل بين الأقسام المصرح لك بها.
      </p>
      <div className="inline-flex items-center gap-2 px-4 py-2 bg-surface-app text-ink-muted rounded-control text-xs font-semibold border border-border-subtle">
        <ShieldAlert className="w-4 h-4 text-warning-ink" />
        <span>لتعديل الصلاحيات والبطاقات المعروضة، يرجى التواصل مع مدير النظام</span>
      </div>
    </div>
  );
};
