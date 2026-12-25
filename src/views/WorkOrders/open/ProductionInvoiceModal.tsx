import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { bulkUpsert } from '../../../api/client';
import { Modal } from '../../../components/ui/Modal';
import { Button, IconButton } from '../../../components/ui/Button';
import { Field, Input, MultilineInput, Select, Textarea } from '../../../components/ui/Field';
import type { OpenOrderLine } from '../../../config/openWorkOrder';
import {
  buildProductionInvoice,
  PRODUCTION_INVOICE_TYPE,
  productionInvoiceProblem,
  productionRowsTotal,
  type ProductionInvoiceRow,
} from '../../../config/productionInvoice';
import { logAudit } from '../../../context/AuditLogContext';
import { useAuth } from '../../../context/AuthContext';
import { useInvoices } from '../../../context/InvoicesContext';
import { useSettings } from '../../../context/SettingsContext';
import { useToast } from '../../../context/ToastContext';
import { formatCurrency } from '../../../utils/formatters';
import { localDateTimeISO } from '../../../utils/localDate';
import { extractProductivitySpecialties } from '../utils/workOrderHelpers';

export interface ProductionInvoiceModalProps {
  order: { id: string; title: string };
  /** The order's cost lines: their description and quantity may be copied, never their price. */
  lines: OpenOrderLine[];
  onClose: () => void;
}

const newRow = (desc = '', qty = 1): ProductionInvoiceRow => ({
  id: `P${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  desc,
  qty,
  price: '',
});

/** What a technician is owed for work on an open order. Stays outside the order's lines and the customer's invoice. */
export const ProductionInvoiceModal: React.FC<ProductionInvoiceModalProps> = ({ order, lines, onClose }) => {
  const { currentUser } = useAuth();
  const { invoices, setInvoices } = useInvoices();
  const { generateIdAsync } = useSettings();
  const toast = useToast();
  const [technicianName, setTechnicianName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [rows, setRows] = useState<ProductionInvoiceRow[]>(() => [newRow()]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const specialties = useMemo(() => extractProductivitySpecialties(invoices), [invoices]);
  const technicians = useMemo(
    () => [...new Set(invoices.filter((i) => i.type === PRODUCTION_INVOICE_TYPE).map((i) => i.customerName).filter(Boolean))],
    [invoices]
  );
  const copyable = lines.filter((l) => l.desc.trim());

  const patchRow = (id: string, p: Partial<ProductionInvoiceRow>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...p } : r)));

  const copyLine = (lineId: string) => {
    const line = copyable.find((l) => l.id === lineId);
    if (!line) return;
    // The first blank row is filled instead of being left behind.
    setRows((prev) => [...prev.filter((r) => r.desc.trim() || r.price !== ''), newRow(line.desc, line.qty || 1)]);
  };

  const save = async () => {
    const problem = productionInvoiceProblem(technicianName, rows);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const invoice = buildProductionInvoice({
        id: await generateIdAsync('invTech', technicianName.trim()),
        date: localDateTimeISO(),
        order,
        technicianName,
        specialty,
        rows,
        notes,
        createdBy: currentUser
          ? {
              id: currentUser.id,
              name: currentUser.displayName,
              jobTitle: currentUser.jobTitle || '',
              signature: currentUser.signature || '',
              stamp: currentUser.stamp || '',
            }
          : undefined,
      });
      const res = await bulkUpsert('invoices', [invoice]);
      if (!res.success) throw new Error(res.error || 'تعذر حفظ فاتورة الإنتاجية.');
      setInvoices((prev) => [invoice, ...prev.filter((i) => i.id !== invoice.id)]);
      logAudit({
        actionType: 'create',
        entityType: 'فواتير المبيعات',
        entityId: invoice.id,
        title: `إنشاء فاتورة إنتاجية: ${invoice.id}`,
        details: `الفني: ${invoice.customerName} | أمر العمل: ${order.id} | الإجمالي: ${formatCurrency(invoice.netTotal)} د.ل`,
        targetCollection: 'invoices',
        nextState: invoice,
      });
      toast.success(`صدرت فاتورة الإنتاجية ${invoice.id}`);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ فاتورة الإنتاجية.');
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      closeOnBackdrop={false}
      size="lg"
      title="فاتورة إنتاجية"
      description="مستحقات فني عن هذا الأمر. لا تدخل في بنود الأمر ولا في فاتورة العميل."
      footer={
        <div className="flex flex-wrap items-center gap-2 w-full">
          <span className="me-auto text-sm text-ink-muted">
            الإجمالي: <bdi className="font-mono font-bold text-ink">{formatCurrency(productionRowsTotal(rows))}</bdi>
          </span>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            إلغاء
          </Button>
          <Button onClick={() => void save()} loading={saving}>
            إصدار الفاتورة
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {error && (
          <div role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="اسم الفني" required>
            {(ids) => (
              <Input
                id={ids.id}
                list="owo-technicians"
                value={technicianName}
                maxLength={120}
                onChange={(e) => setTechnicianName(e.target.value)}
              />
            )}
          </Field>
          <Field label="التخصص">
            {(ids) => (
              <Input
                id={ids.id}
                list="owo-specialties"
                value={specialty}
                maxLength={80}
                placeholder="مثال: أعمال كهرباء"
                onChange={(e) => setSpecialty(e.target.value)}
              />
            )}
          </Field>
          <datalist id="owo-technicians">
            {technicians.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <datalist id="owo-specialties">
            {specialties.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>

        <section aria-labelledby="owo-production-rows" className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id="owo-production-rows" className="font-bold text-ink me-auto">
              البنود
            </h3>
            {copyable.length > 0 && (
              <Select
                aria-label="نسخ بند من الأمر"
                className="w-full! sm:w-60!"
                value=""
                onChange={(e) => copyLine(e.target.value)}
              >
                <option value="">نسخ بند من الأمر…</option>
                {copyable.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.desc.split('\n')[0]} ({l.qty})
                  </option>
                ))}
              </Select>
            )}
            <Button size="sm" variant="soft" icon={Plus} onClick={() => setRows((prev) => [...prev, newRow()])}>
              إضافة بند
            </Button>
          </div>
          <ul className="space-y-3">
            {rows.map((r, i) => (
              <li key={r.id} className="grid grid-cols-[1fr_1fr_auto] sm:grid-cols-[1fr_6rem_8rem_auto] gap-2 items-end">
                <label className="col-span-3 sm:col-span-1 self-start">
                  <span className="block text-xs text-ink-muted mb-1">البيان</span>
                  <MultilineInput
                    value={r.desc}
                    maxLength={300}
                    placeholder="العمل المنجز"
                    onChange={(e) => patchRow(r.id, { desc: e.target.value })}
                  />
                </label>
                <label className="self-start">
                  <span className="block text-xs text-ink-muted mb-1">الكمية</span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={r.qty || ''}
                    onChange={(e) => patchRow(r.id, { qty: Number(e.target.value) || 0 })}
                  />
                </label>
                <label className="self-start">
                  <span className="block text-xs text-ink-muted mb-1">سعر الفني للوحدة</span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.001"
                    value={r.price}
                    onChange={(e) => patchRow(r.id, { price: e.target.value === '' ? '' : Number(e.target.value) })}
                  />
                </label>
                <IconButton
                  icon={Trash2}
                  variant="ghost"
                  label={`حذف البند ${i + 1}`}
                  disabled={rows.length === 1}
                  onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                />
              </li>
            ))}
          </ul>
        </section>

        <Field label="ملاحظات">
          {(ids) => <Textarea id={ids.id} rows={2} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
      </div>
    </Modal>
  );
};
