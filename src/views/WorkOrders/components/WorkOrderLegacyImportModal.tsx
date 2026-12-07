import React from 'react';
import { Database, X, Trash2, Plus, Save } from 'lucide-react';
import type { LegacyWorkOrderRow } from '../types';
import { useProductFields } from '../../../hooks/useProductFields';
import { getPrimaryFieldLabel } from '../../../config/industryProfiles';

interface WorkOrderLegacyImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  legacyItems: LegacyWorkOrderRow[];
  setLegacyItems: React.Dispatch<React.SetStateAction<LegacyWorkOrderRow[]>>;
  onSave: () => void;
}

export const WorkOrderLegacyImportModal: React.FC<WorkOrderLegacyImportModalProps> = ({
  isOpen,
  onClose,
  legacyItems,
  setLegacyItems,
  onSave,
}) => {
  const { fields } = useProductFields();
  const primaryLabel = getPrimaryFieldLabel(fields) || 'المواصفة';
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-slate-200 flex justify-between items-center bg-slate-50 rounded-t-xl">
          <div>
            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
              <Database className="w-6 h-6 text-slate-700" /> إدخال منتجات سابقة (أرصدة افتتاحية / جرد)
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              أدخل المنتجات القديمة بحالتها الحالية وأرقام تصنيعها القديمة لربطها بالنظام.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-start text-sm mb-4">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="p-2 w-10"></th>
                  <th className="p-2 w-32">رقم التصنيع (SN)</th>
                  <th className="p-2">المنتج / الوصف</th>
                  <th className="p-2 w-24">{primaryLabel}</th>
                  <th className="p-2 w-28">حالة التصنيع</th>
                  <th className="p-2 w-24">حالة البيع</th>
                  <th className="p-2 w-32">اسم الزبون (للمباع)</th>
                </tr>
              </thead>
              <tbody>
                {legacyItems.map(item => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() => setLegacyItems(prev => prev.filter(i => i.id !== item.id))}
                        className="text-red-400 hover:text-red-600 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="w-full border border-slate-300 rounded p-1 outline-none font-mono dir-ltr text-right"
                        placeholder="SN-..."
                        value={item.serialNumber}
                        onChange={e =>
                          setLegacyItems(prev =>
                            prev.map(i => (i.id === item.id ? { ...i, serialNumber: e.target.value } : i))
                          )
                        }
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="w-full border border-slate-300 rounded p-1 outline-none"
                        placeholder="وصف المنتج..."
                        value={item.desc}
                        onChange={e =>
                          setLegacyItems(prev =>
                            prev.map(i => (i.id === item.id ? { ...i, desc: e.target.value } : i))
                          )
                        }
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="w-full border border-slate-300 rounded p-1 outline-none"
                        value={item.chassis}
                        onChange={e =>
                          setLegacyItems(prev =>
                            prev.map(i => (i.id === item.id ? { ...i, chassis: e.target.value } : i))
                          )
                        }
                      />
                    </td>
                    <td className="p-2">
                      <select
                        className="w-full border border-slate-300 rounded p-1 outline-none"
                        value={item.mfgStatus}
                        onChange={e =>
                          setLegacyItems(prev =>
                            prev.map(i => (i.id === item.id ? { ...i, mfgStatus: e.target.value } : i))
                          )
                        }
                      >
                        <option value="جاهز">جاهز</option>
                        <option value="قيد التصنيع">قيد التصنيع</option>
                      </select>
                    </td>
                    <td className="p-2">
                      <label className="flex items-center gap-2 cursor-pointer bg-slate-50 p-1 px-2 rounded border border-slate-200">
                        <input
                          type="checkbox"
                          className="w-4 h-4"
                          checked={item.isSold}
                          onChange={e =>
                            setLegacyItems(prev =>
                              prev.map(i => (i.id === item.id ? { ...i, isSold: e.target.checked } : i))
                            )
                          }
                        />
                        <span className="font-bold">مباع</span>
                      </label>
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="w-full border border-slate-300 rounded p-1 outline-none disabled:bg-slate-100 disabled:opacity-50"
                        placeholder="اسم الزبون..."
                        disabled={!item.isSold}
                        value={item.customerName}
                        onChange={e =>
                          setLegacyItems(prev =>
                            prev.map(i => (i.id === item.id ? { ...i, customerName: e.target.value } : i))
                          )
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            onClick={() =>
              setLegacyItems(prev => [
                ...prev,
                {
                  id: Date.now(),
                  serialNumber: '',
                  desc: '',
                  chassis: '',
                  length: '',
                  width: '',
                  height: '',
                  sellPrice: '',
                  mfgStatus: 'جاهز',
                  isSold: false,
                  customerName: '',
                },
              ])
            }
            className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 p-2 bg-blue-50 rounded-lg"
          >
            <Plus className="w-4 h-4" /> إضافة صف آخر
          </button>
        </div>

        <div className="p-6 border-t border-slate-200 bg-slate-50 rounded-b-xl flex justify-end gap-4">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-lg font-bold text-slate-600 hover:bg-slate-200"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onSave}
            className="bg-slate-800 text-white px-8 py-2 rounded-lg font-bold hover:bg-slate-900 flex items-center gap-2"
          >
            <Save className="w-5 h-5" /> حفظ الأرصدة المدخلة
          </button>
        </div>
      </div>
    </div>
  );
};
