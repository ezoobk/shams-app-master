import React from 'react';
import { Save } from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';
import type { PendingPriceUpdateState, PendingSaveState, PriceChangeEntry } from '../types';

export interface PendingSavePricesModalProps {
  pendingSaveData: PendingSaveState;
  onChange: (next: PendingSaveState) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export const PendingSavePricesModal: React.FC<PendingSavePricesModalProps> = ({
  pendingSaveData,
  onChange,
  onCancel,
  onConfirm,
}) => {
  const updateEntry = (idx: number, patch: Partial<PriceChangeEntry>) => {
    onChange({
      ...pendingSaveData,
      changedMaterials: pendingSaveData.changedMaterials.map((entry, i) =>
        i === idx ? { ...entry, ...patch } : entry
      ),
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">تأكيد تحديث أسعار المواد</h2>
          <p className="text-sm text-slate-500 mt-2">
            لقد قمت بتغيير أسعار بعض المواد عن السعر المرجعي المحفوظ. يرجى تحديد الإجراء المناسب لكل مادة قبل الحفظ:
          </p>
        </div>
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
          <div className="space-y-4">
            {pendingSaveData.changedMaterials.map((change, i) => (
              <div
                key={i}
                className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col md:flex-row items-center gap-4"
              >
                <div className="flex-1">
                  <div className="font-bold text-slate-800">{change.name}</div>
                  <div className="flex gap-4 mt-2 text-sm tabular-nums">
                    <span className="text-slate-500">
                      السعر المرجعي: <span className="font-bold text-slate-700">{formatCurrency(change.oldPrice)}</span>
                    </span>
                    <span className="text-blue-600 font-bold">
                      السعر الجديد المدخل: {formatCurrency(change.newPrice)}
                    </span>
                  </div>
                </div>
                <div className="w-full md:w-auto min-w-[250px]">
                  <select
                    className="w-full p-2 border border-slate-300 rounded outline-none text-sm font-medium focus:border-blue-500 bg-slate-50"
                    value={change.action}
                    onChange={(e) => updateEntry(i, { action: e.target.value })}
                  >
                    <option value="update">تحديث السعر المرجعي بالجديد ({change.newPrice})</option>
                    <option value="ignore">استخدام الجديد ({change.newPrice}) هنا فقط</option>
                    <option value="revert">إرجاع السعر للمرجعي القديم ({change.oldPrice})</option>
                    <option value="modify">تعديل واعتماد سعر آخر يدويًا...</option>
                  </select>
                  {change.action === 'modify' && (
                    <div className="mt-2">
                      <input
                        type="number"
                        placeholder="أدخل السعر الجديد هنا..."
                        className="w-full p-2 border border-blue-400 rounded outline-none text-sm tabular-nums"
                        value={change.modifiedPrice}
                        onChange={(e) => updateEntry(i, { modifiedPrice: Number(e.target.value) })}
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="p-6 border-t border-slate-200 bg-white rounded-b-xl flex justify-end gap-4">
          <button
            onClick={onCancel}
            className="px-6 py-2 rounded-lg font-bold text-slate-600 hover:bg-slate-100"
          >
            إلغاء الحفظ والعودة
          </button>
          <button
            onClick={onConfirm}
            className="bg-blue-600 text-white px-8 py-2 rounded-lg font-bold hover:bg-blue-700 shadow-md flex items-center gap-2"
          >
            <Save className="w-5 h-5" /> تأكيد الإجراءات وحفظ التقدير
          </button>
        </div>
      </div>
    </div>
  );
};

export interface PendingPriceUpdateModalProps {
  pendingPriceUpdate: PendingPriceUpdateState;
  onChange: (next: PendingPriceUpdateState) => void;
  onCancel: () => void;
  onConfirm: (resolvedChanges: PriceChangeEntry[]) => void;
}

export const PendingPriceUpdateModal: React.FC<PendingPriceUpdateModalProps> = ({
  pendingPriceUpdate,
  onChange,
  onCancel,
  onConfirm,
}) => {
  const updateEntry = (idx: number, patch: Partial<PriceChangeEntry>) => {
    onChange({
      ...pendingPriceUpdate,
      changedMaterials: pendingPriceUpdate.changedMaterials.map((entry, i) =>
        i === idx ? { ...entry, ...patch } : entry
      ),
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">تحديث أسعار المواد من الدليل</h2>
          <p className="text-sm text-slate-500 mt-2">
            بعض المواد في هذا التقدير تختلف أسعارها عن الأسعار الحالية في الدليل المرجعي. يمكنك مراجعتها وتحديثها أدناه:
          </p>
        </div>
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
          <div className="space-y-4">
            {pendingPriceUpdate.changedMaterials.map((change, i) => (
              <div
                key={i}
                className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col md:flex-row items-center gap-4"
              >
                <div className="flex-1">
                  <div className="font-bold text-slate-800">{change.name}</div>
                  <div className="flex gap-4 mt-2 text-sm tabular-nums">
                    <span className="text-slate-500">
                      السعر القديم (المحفوظ بالتقدير):{' '}
                      <span className="font-bold text-slate-700">{formatCurrency(change.oldPrice)}</span>
                    </span>
                    <span className="text-blue-600 font-bold">
                      السعر الجديد (في الدليل): {formatCurrency(change.newPrice)}
                    </span>
                  </div>
                </div>
                <div className="w-full md:w-auto min-w-[250px]">
                  <select
                    className="w-full p-2 border border-slate-300 rounded outline-none text-sm font-medium focus:border-emerald-500 bg-slate-50"
                    value={change.action}
                    onChange={(e) => updateEntry(i, { action: e.target.value })}
                  >
                    <option value="accept">تحديث واعتماد السعر الجديد ({change.newPrice})</option>
                    <option value="reject">إبقاء السعر القديم دون تغيير ({change.oldPrice})</option>
                    <option value="modify">اعتماد سعر آخر مخصص...</option>
                  </select>
                  {change.action === 'modify' && (
                    <div className="mt-2">
                      <input
                        type="number"
                        placeholder="أدخل السعر المخصص..."
                        className="w-full p-2 border border-emerald-400 rounded outline-none text-sm tabular-nums"
                        value={change.modifiedPrice}
                        onChange={(e) => updateEntry(i, { modifiedPrice: Number(e.target.value) })}
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="p-6 border-t border-slate-200 bg-white rounded-b-xl flex justify-end gap-4">
          <button
            onClick={onCancel}
            className="px-6 py-2 rounded-lg font-bold text-slate-600 hover:bg-slate-100"
          >
            إلغاء وإغلاق (عدم التحديث)
          </button>
          <button
            onClick={() => onConfirm(pendingPriceUpdate.changedMaterials)}
            className="bg-emerald-600 text-white px-8 py-2 rounded-lg font-bold hover:bg-emerald-700 shadow-md flex items-center gap-2"
          >
            <Save className="w-5 h-5" /> تطبيق التحديثات المختارة في المحرر
          </button>
        </div>
      </div>
    </div>
  );
};
