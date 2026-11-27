import React from 'react';
import type { PendingStructureState } from '../types';

export interface PendingStructureModalProps {
  pendingStructureData: PendingStructureState;
  onChange: (next: PendingStructureState) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export const PendingStructureModal: React.FC<PendingStructureModalProps> = ({
  pendingStructureData,
  onChange,
  onCancel,
  onConfirm,
}) => {
  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">تأكيد هيكلة التقدير</h2>
          <p className="text-sm text-slate-500 mt-2">
            يحتوي هذا التقدير على أقسام أو بنود غير مسجلة في النظام (ربما تم حذفها). يرجى تحديد الإجراء لكل منها:
          </p>
        </div>
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50 space-y-6">
          {pendingStructureData.missingSections.length > 0 && (
            <div>
              <h3 className="font-bold text-slate-700 mb-3">الأقسام المفقودة:</h3>
              <div className="space-y-3">
                {pendingStructureData.missingSections.map((sec, i) => (
                  <div
                    key={i}
                    className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col md:flex-row items-center gap-4"
                  >
                    <div className="flex-1 font-bold text-red-600">{sec.name}</div>
                    <select
                      className="w-full md:w-auto p-2 border rounded outline-none text-sm"
                      value={sec.action}
                      onChange={(e) => {
                        const action = e.target.value as 'delete' | 'keep' | 'restore';
                        onChange({
                          ...pendingStructureData,
                          missingSections: pendingStructureData.missingSections.map((s, idx) =>
                            idx === i ? { ...s, action } : s
                          ),
                        });
                      }}
                    >
                      <option value="delete">حذف القسم بجميع مواده من هذا التقدير</option>
                      <option value="keep">إبقاء مواد القسم في هذا التقدير فقط</option>
                      <option value="restore">استعادة القسم إلى النظام</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {pendingStructureData.missingItems.length > 0 && (
            <div>
              <h3 className="font-bold text-slate-700 mb-3">البنود المفقودة (أو المضافة يدويًا):</h3>
              <div className="space-y-3">
                {pendingStructureData.missingItems.map((item, i) => (
                  <div
                    key={i}
                    className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col md:flex-row items-center gap-4"
                  >
                    <div className="flex-1">
                      <div className="font-bold text-slate-800">{item.name}</div>
                      <div className="text-sm text-slate-500">
                        القسم: {item.sectionName || 'قسم محذوف'}
                      </div>
                    </div>
                    <select
                      className="w-full md:w-auto p-2 border rounded outline-none text-sm"
                      value={item.action}
                      onChange={(e) => {
                        const action = e.target.value as 'delete' | 'keep' | 'restore';
                        onChange({
                          ...pendingStructureData,
                          missingItems: pendingStructureData.missingItems.map((it, idx) =>
                            idx === i ? { ...it, action } : it
                          ),
                        });
                      }}
                    >
                      <option value="delete">حذف البند ومواده من هذا التقدير</option>
                      <option value="keep">إبقاء في التقدير فقط دون إضافته للنظام</option>
                      <option value="restore">إضافة البند إلى النظام</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="p-6 border-t border-slate-200 bg-white rounded-b-xl flex justify-end gap-4">
          <button
            onClick={onCancel}
            className="px-6 py-2 rounded-lg font-bold text-slate-600 hover:bg-slate-100"
          >
            إلغاء
          </button>
          <button
            onClick={onConfirm}
            className="bg-blue-600 text-white px-8 py-2 rounded-lg font-bold hover:bg-blue-700"
          >
            تأكيد ومتابعة
          </button>
        </div>
      </div>
    </div>
  );
};
