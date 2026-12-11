import React from 'react';
import { Database, Trash2, Plus, Save } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button, IconButton } from '../../../components/ui/Button';
import { Input, Select } from '../../../components/ui/Field';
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

  const update = (id: LegacyWorkOrderRow['id'], patch: Partial<LegacyWorkOrderRow>) =>
    setLegacyItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="xl"
      closeOnBackdrop={false}
      title={
        <span className="flex items-center gap-2">
          <Database className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          إدخال منتجات سابقة (أرصدة افتتاحية / جرد)
        </span>
      }
      description="أدخل المنتجات القديمة بحالتها الحالية وأرقام تصنيعها القديمة لربطها بالنظام."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} onClick={onSave}>
            حفظ الأرصدة المدخلة
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="relative overflow-x-auto border border-border-subtle rounded-control">
          <table className="w-full min-w-[52rem] text-start text-sm">
            <thead className="bg-surface-muted text-ink-muted text-xs">
              <tr>
                <th className="p-2 w-11">
                  <span className="sr-only">حذف</span>
                </th>
                <th className="p-2 w-36 text-start">رقم التصنيع (SN)</th>
                <th className="p-2 text-start">المنتج / الوصف</th>
                <th className="p-2 w-28 text-start">{primaryLabel}</th>
                <th className="p-2 w-32 text-start">حالة التصنيع</th>
                <th className="p-2 w-24 text-start">حالة البيع</th>
                <th className="p-2 w-40 text-start">اسم الزبون (للمباع)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {legacyItems.map((item, idx) => (
                <tr key={item.id}>
                  <td className="p-1.5 text-center">
                    <IconButton
                      icon={Trash2}
                      label={`حذف الصف ${idx + 1}`}
                      size="sm"
                      variant="ghost"
                      className="text-danger-ink"
                      onClick={() => setLegacyItems((prev) => prev.filter((i) => i.id !== item.id))}
                    />
                  </td>
                  <td className="p-1.5">
                    <Input
                      type="text"
                      dir="ltr"
                      aria-label={`رقم التصنيع للصف ${idx + 1}`}
                      className="font-mono text-end"
                      placeholder="SN-..."
                      value={item.serialNumber}
                      onChange={(e) => update(item.id, { serialNumber: e.target.value })}
                    />
                  </td>
                  <td className="p-1.5">
                    <Input
                      type="text"
                      aria-label={`وصف المنتج للصف ${idx + 1}`}
                      placeholder="وصف المنتج..."
                      value={item.desc}
                      onChange={(e) => update(item.id, { desc: e.target.value })}
                    />
                  </td>
                  <td className="p-1.5">
                    <Input
                      type="text"
                      aria-label={`${primaryLabel} للصف ${idx + 1}`}
                      value={item.chassis}
                      onChange={(e) => update(item.id, { chassis: e.target.value })}
                    />
                  </td>
                  <td className="p-1.5">
                    <Select
                      aria-label={`حالة التصنيع للصف ${idx + 1}`}
                      value={item.mfgStatus}
                      onChange={(e) => update(item.id, { mfgStatus: e.target.value })}
                    >
                      <option value="جاهز">جاهز</option>
                      <option value="قيد التصنيع">قيد التصنيع</option>
                    </Select>
                  </td>
                  <td className="p-1.5">
                    <label className="flex items-center gap-2 cursor-pointer min-h-10 px-2 rounded-control border border-border-subtle bg-surface-muted">
                      <input
                        type="checkbox"
                        className="w-4 h-4 accent-brand-primary"
                        checked={item.isSold}
                        onChange={(e) => update(item.id, { isSold: e.target.checked })}
                      />
                      <span className="font-medium">مباع</span>
                    </label>
                  </td>
                  <td className="p-1.5">
                    <Input
                      type="text"
                      aria-label={`اسم الزبون للصف ${idx + 1}`}
                      placeholder="اسم الزبون..."
                      disabled={!item.isSold}
                      value={item.customerName}
                      onChange={(e) => update(item.id, { customerName: e.target.value })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button
          variant="soft"
          size="sm"
          icon={Plus}
          onClick={() =>
            setLegacyItems((prev) => [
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
        >
          إضافة صف آخر
        </Button>
      </div>
    </Modal>
  );
};
