import React from 'react';
import { LayoutDashboard, ShieldAlert } from 'lucide-react';

export const DashboardEmptyState: React.FC = () => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-12 text-center max-w-lg mx-auto my-12 animate-in fade-in zoom-in-95 duration-300">
      <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
        <LayoutDashboard className="w-8 h-8 text-slate-400" />
      </div>
      <h3 className="text-xl font-black text-slate-800 mb-2">لوحة التحكم فارغة</h3>
      <p className="text-sm text-slate-500 leading-relaxed mb-6">
        لم يتم تفعيل بطاقات معلومات أو أزرار اختصارات لحسابك في لوحة التحكم بعد. يمكنك استخدام القائمة الجانبية للتنقل بين الأقسام المصرح لك بها.
      </p>
      <div className="inline-flex items-center gap-2 px-4 py-2 bg-slate-50 text-slate-600 rounded-xl text-xs font-bold border border-slate-200">
        <ShieldAlert className="w-4 h-4 text-amber-500" />
        <span>لتعديل الصلاحيات والبطاقات المعروضة، يرجى التواصل مع مدير النظام</span>
      </div>
    </div>
  );
};
