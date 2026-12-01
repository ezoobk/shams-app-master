import React from 'react';
import { Check, KeyRound, Layers, LayoutDashboard, Zap } from 'lucide-react';
import { ACTION_LABELS, PAGE_PERMISSIONS } from '../../../../context/AuthContext';

interface UserPermissionsMatrixProps {
  role: 'admin' | 'user';
  permissions: Record<string, string[]>;
  onToggleAction: (pageId: string, action: string) => void;
  onToggleAllPageActions: (pageId: string, enableAll: boolean) => void;
}

const DASHBOARD_INFO_ACTIONS = [
  'view',
  'view_stats',
  'view_invoices_summary',
  'view_purchases_summary',
  'view_wo_movements',
  'view_hr_card',
  'view_recent_activity',
];

const DASHBOARD_SHORTCUT_ACTIONS = [
  'qa_estimates',
  'qa_final_invoices',
  'qa_work_orders',
  'qa_shipping',
  'qa_letters',
  'view_hr_shortcuts',
];

/** Granular mobile-friendly permission toggles for Dashboard cards/shortcuts and every application module. */
export const UserPermissionsMatrix: React.FC<UserPermissionsMatrixProps> = ({
  role,
  permissions,
  onToggleAction,
  onToggleAllPageActions,
}) => {
  const isAdmin = role === 'admin';

  return (
    <div className="mb-6">
      <label className="block text-sm font-bold text-slate-800 mb-3 flex flex-wrap items-center gap-2">
        <KeyRound className="w-5 h-5 text-indigo-600 shrink-0" />
        <span>صلاحيات الصفحات والإجراءات</span>
        {isAdmin && (
          <span className="text-indigo-600 text-xs font-bold ms-1">
            (المدير يملك كافة الصلاحيات تلقائياً)
          </span>
        )}
      </label>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {Object.entries(PAGE_PERMISSIONS).map(([pageId, config]) => {
          const activeActions = permissions[pageId] || [];
          const allSelected =
            config.actions.length > 0 && config.actions.every((a) => activeActions.includes(a));
          const hasAny = activeActions.length > 0;

          if (pageId === 'dashboard') {
            return (
              <div
                key={pageId}
                className={`lg:col-span-2 border rounded-2xl p-4 sm:p-5 transition-all shadow-xs ${
                  isAdmin
                    ? 'bg-slate-50 border-slate-200 opacity-70'
                    : hasAny
                      ? 'bg-gradient-to-br from-indigo-50/40 via-white to-blue-50/30 border-indigo-200 ring-2 ring-indigo-100/60'
                      : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3.5 mb-4 border-b border-slate-200/80 gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shadow-sm shrink-0">
                      <LayoutDashboard className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-base flex flex-wrap items-center gap-2">
                        <span>{config.label}</span>
                        <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                          تخصيص البطاقات والاختصارات
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        اختر بدقة بطاقات المعلومات والإجماليات وأزرار الاختصارات التي تظهر لهذا المستخدم في لوحة التحكم
                      </p>
                    </div>
                  </div>

                  {!isAdmin && (
                    <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleAllPageActions(pageId, !allSelected)}
                        className="text-xs font-bold text-indigo-700 hover:bg-indigo-100/70 bg-indigo-50 px-3 py-2 min-h-[38px] rounded-lg transition-colors border border-indigo-200 cursor-pointer shadow-xs"
                      >
                        {allSelected ? 'إلغاء تحديد لوحة التحكم' : 'تحديد كافة بطاقات واختصارات لوحة التحكم'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs">
                    <div className="text-xs font-black text-slate-800 mb-3 flex items-center gap-2 pb-2.5 border-b border-slate-100">
                      <div className="w-6 h-6 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Layers className="w-3.5 h-3.5" />
                      </div>
                      <span>1. بطاقات المعلومات والإجماليات المعروضة</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {DASHBOARD_INFO_ACTIONS.map((action) => {
                        const isSelected = isAdmin || activeActions.includes(action);
                        return (
                          <button
                            key={action}
                            type="button"
                            disabled={isAdmin}
                            onClick={() => onToggleAction(pageId, action)}
                            className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? isAdmin
                                  ? 'bg-indigo-100 text-indigo-700 border-indigo-200 cursor-default'
                                  : 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                : 'bg-white text-slate-500 border-slate-300 hover:border-indigo-400'
                            }`}
                          >
                            <div
                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                isSelected ? 'border-transparent' : 'border-slate-400'
                              }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5 text-current" />}
                            </div>
                            <span>{ACTION_LABELS[action] || action}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs">
                    <div className="text-xs font-black text-slate-800 mb-3 flex items-center gap-2 pb-2.5 border-b border-slate-100">
                      <div className="w-6 h-6 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <Zap className="w-3.5 h-3.5" />
                      </div>
                      <span>2. أزرار واختصارات الإجراءات السريعة</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {DASHBOARD_SHORTCUT_ACTIONS.map((action) => {
                        const isSelected = isAdmin || activeActions.includes(action);
                        return (
                          <button
                            key={action}
                            type="button"
                            disabled={isAdmin}
                            onClick={() => onToggleAction(pageId, action)}
                            className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? isAdmin
                                  ? 'bg-indigo-100 text-indigo-700 border-indigo-200 cursor-default'
                                  : 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                : 'bg-white text-slate-500 border-slate-300 hover:border-emerald-400'
                            }`}
                          >
                            <div
                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                isSelected ? 'border-transparent' : 'border-slate-400'
                              }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5 text-current" />}
                            </div>
                            <span>{ACTION_LABELS[action] || action}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          return (
            <div
              key={pageId}
              className={`border rounded-xl p-4 transition-colors ${
                isAdmin
                  ? 'bg-slate-50 border-slate-200 opacity-70'
                  : hasAny
                    ? 'bg-blue-50/30 border-blue-200'
                    : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex flex-wrap justify-between items-center gap-2 mb-3 pb-2 border-b border-slate-100">
                <div className="font-bold text-slate-800">{config.label}</div>
                {!isAdmin && (
                  <button
                    type="button"
                    onClick={() => onToggleAllPageActions(pageId, !allSelected)}
                    className="text-xs font-bold text-blue-600 hover:bg-blue-50 px-2.5 py-1.5 min-h-[38px] rounded-lg"
                  >
                    {allSelected ? 'إلغاء الكل' : 'تحديد الكل'}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {config.actions.map((action) => {
                  const isSelected = isAdmin || activeActions.includes(action);
                  return (
                    <button
                      key={action}
                      type="button"
                      disabled={isAdmin}
                      onClick={() => onToggleAction(pageId, action)}
                      className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 ${
                        isSelected
                          ? isAdmin
                            ? 'bg-indigo-100 text-indigo-700 border-indigo-200 cursor-default'
                            : 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'bg-white text-slate-500 border-slate-300 hover:border-blue-400'
                      }`}
                    >
                      <div
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                          isSelected ? 'border-transparent' : 'border-slate-400'
                        }`}
                      >
                        {isSelected && <Check className="w-2.5 h-2.5 text-current" />}
                      </div>
                      <span>{ACTION_LABELS[action] || action}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
