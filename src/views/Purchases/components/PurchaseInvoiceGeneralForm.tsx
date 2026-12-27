import React from 'react';
import { Plus } from 'lucide-react';
import { Field, Input, Select } from '../../../components/ui/Field';
import { Button } from '../../../components/ui/Button';
import type { Supplier } from '../../../types';

export interface PurchaseInvoiceGeneralFormProps {
  invoiceDate: string;
  setInvoiceDate: (val: string) => void;
  selectedSupplierId: string;
  onSupplierSelect: (id: string) => void;
  supplierName: string;
  setSupplierName: (val: string) => void;
  supplierInvoiceNumber: string;
  setSupplierInvoiceNumber: (val: string) => void;
  suppliers: Supplier[];
  showQuickAddSupplier: boolean;
  setShowQuickAddSupplier: (val: boolean) => void;
  quickSupplierName: string;
  setQuickSupplierName: (val: string) => void;
  quickSupplierPhone: string;
  setQuickSupplierPhone: (val: string) => void;
  onQuickAddSupplier: () => void;
}

export const PurchaseInvoiceGeneralForm: React.FC<PurchaseInvoiceGeneralFormProps> = ({
  invoiceDate,
  setInvoiceDate,
  selectedSupplierId,
  onSupplierSelect,
  supplierName,
  setSupplierName,
  supplierInvoiceNumber,
  setSupplierInvoiceNumber,
  suppliers,
  showQuickAddSupplier,
  setShowQuickAddSupplier,
  quickSupplierName,
  setQuickSupplierName,
  quickSupplierPhone,
  setQuickSupplierPhone,
  onQuickAddSupplier,
}) => {
  const missingSupplier = !supplierName;

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-surface-muted p-3 sm:p-4 rounded-control">
        <Field label="تاريخ الفاتورة" required>
          {({ id }) => (
            <Input id={id} type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
          )}
        </Field>

        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between items-center gap-2">
            <label htmlFor="purchase-supplier" className="text-sm font-medium text-ink">
              المورد
              <span className="text-danger-ink ms-0.5" aria-hidden="true">
                *
              </span>
            </label>
            <Button
              variant="ghost"
              size="sm"
              icon={Plus}
              aria-expanded={showQuickAddSupplier}
              onClick={() => setShowQuickAddSupplier(!showQuickAddSupplier)}
              className="min-h-0! py-0.5!"
            >
              مورد جديد
            </Button>
          </div>
          <Select
            id="purchase-supplier"
            invalid={missingSupplier}
            aria-describedby={missingSupplier ? 'purchase-supplier-msg' : undefined}
            className="font-semibold"
            value={selectedSupplierId}
            onChange={(e) => onSupplierSelect(e.target.value)}
          >
            <option value="">-- اختر المورد من القائمة * --</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.phone ? `(${s.phone})` : ''}
              </option>
            ))}
            <option value="__manual__">إدخال اسم مورد آخر يدوياً...</option>
          </Select>

          {selectedSupplierId === '__manual__' && (
            <Input
              type="text"
              aria-label="اسم المورد"
              placeholder="اكتب اسم المورد هنا *"
              className="font-semibold"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              autoFocus
            />
          )}
          {selectedSupplierId === '__manual__' && !missingSupplier && (
            <p className="text-xs text-ink-muted">إن لم يكن مسجّلاً فسيُضاف إلى الموردين عند حفظ الفاتورة.</p>
          )}
          {missingSupplier && (
            <p id="purchase-supplier-msg" className="text-xs text-warning-ink">
              يرجى تحديد المورد الذي تم الشراء منه.
            </p>
          )}
        </div>

        <Field label="رقم فاتورة المورد (اختياري)">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              placeholder="رقم الفاتورة الورقية"
              className="font-mono"
              value={supplierInvoiceNumber}
              onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
            />
          )}
        </Field>
      </div>

      {showQuickAddSupplier && (
        <section className="bg-brand-soft/50 p-4 rounded-control border border-brand-soft-strong space-y-3">
          <h3 className="text-sm font-bold text-ink">إضافة مورد جديد سريعة</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="اسم المورد أو الشركة" required>
              {({ id }) => (
                <Input
                  id={id}
                  type="text"
                  autoFocus
                  value={quickSupplierName}
                  onChange={(e) => setQuickSupplierName(e.target.value)}
                />
              )}
            </Field>
            <Field label="رقم الهاتف">
              {({ id }) => (
                <Input
                  id={id}
                  type="tel"
                  dir="ltr"
                  className="font-mono text-end"
                  value={quickSupplierPhone}
                  onChange={(e) => setQuickSupplierPhone(e.target.value)}
                />
              )}
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowQuickAddSupplier(false)}>
              إلغاء
            </Button>
            <Button size="sm" onClick={onQuickAddSupplier}>
              حفظ واختيار
            </Button>
          </div>
        </section>
      )}
    </>
  );
};
