import React, { useState, useMemo } from 'react';
import { X, Wrench, AlertTriangle, CheckCircle2, Plus, Trash2, ArrowLeft } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import type { WorkOrderItem, Invoice, InvoiceItem } from '../../types';
import { ProductSpecsInline } from '../../components/ui/ProductSpecsInline';
import { batchQtyOf, isBatchLine } from '../../config/productionBatch';
import { invoiceItemQty } from '../../utils/invoiceItemQty';
import { Modal } from '../../components/ui/Modal';
import { Button, IconButton } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';

interface TechnicianInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedItems: WorkOrderItem[];
  allInvoices: Invoice[];
  onConfirm: (invoiceData: { technicianName: string; specialty: string; items: InvoiceItem[]; notes?: string }) => void;
}

const DEFAULT_SPECIALTIES = [
  'أعمال كهرباء',
  'أعمال سباكة',
  'أعمال حدادة وتصنيع',
  'أعمال نجارة وتشطيب',
  'أعمال دهان وديكور',
  'أعمال تكييف وتهوية',
];

export const TechnicianInvoiceModal: React.FC<TechnicianInvoiceModalProps> = ({
  isOpen,
  onClose,
  selectedItems,
  allInvoices,
  onConfirm,
}) => {
  const toast = useToast();
  const confirm = useConfirm();
  const [specialties, setSpecialties] = useLocalStorage<string[]>('shams_technician_specialties', DEFAULT_SPECIALTIES);

  const [technicianName, setTechnicianName] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState(specialties[0] || 'أعمال كهرباء');
  const [showAddSpecialty, setShowAddSpecialty] = useState(false);
  const [newSpecialtyInput, setNewSpecialtyInput] = useState('');
  const [defaultPrice, setDefaultPrice] = useState<number | ''>('');
  const [itemPrices, setItemPrices] = useState<Record<string, number>>({});
  const [excludedSNs, setExcludedSNs] = useState<Set<string>>(new Set());
  const [invoiceNotes, setInvoiceNotes] = useState('');

  // Extract all existing productivity invoice items
  const productivityHistory = useMemo(() => {
    const map = new Map<
      string,
      Array<{
        invoiceId: string;
        date: string;
        technicianName: string;
        specialty: string;
        price: number;
        qty: number;
      }>
    >();

    (allInvoices || [])
      .filter((inv) => inv.type === 'إنتاجية' && Array.isArray(inv.items))
      .forEach((inv) => {
        inv.items.forEach((item: InvoiceItem) => {
          if (item.serialNumber) {
            const list = map.get(item.serialNumber) || [];
            list.push({
              invoiceId: inv.id,
              date: inv.date,
              technicianName: item.technicianName || inv.customerName || 'غير محدد',
              specialty: item.specialty || 'إنتاجية',
              price: Number(item.sellPrice || 0),
              qty: invoiceItemQty(item),
            });
            map.set(item.serialNumber, list);
          }
        });
      });

    return map;
  }, [allInvoices]);

  const [itemQtys, setItemQtys] = useState<Record<string, string>>({});
  /** Pieces of the product already on a production invoice of this specialty. */
  const invoicedQty = (serialNumber: string) =>
    (productivityHistory.get(serialNumber) || [])
      .filter((h) => h.specialty.trim().toLowerCase() === selectedSpecialty.trim().toLowerCase())
      .reduce((s, h) => s + h.qty, 0);
  /** A batch is invoiced by quantity: what this specialty has not been paid for, until another is typed. */
  const qtyOf = (item: WorkOrderItem) =>
    isBatchLine(item)
      ? Number(itemQtys[item.serialNumber] ?? Math.max(1, batchQtyOf(item) - invoicedQty(item.serialNumber)))
      : 1;

  // Active items (not excluded)
  const activeItems = useMemo(() => {
    return selectedItems.filter((item) => !excludedSNs.has(item.serialNumber));
  }, [selectedItems, excludedSNs]);

  // Check conflicts for each item based on current technician and specialty
  const itemConflictStatus = useMemo(() => {
    const statusMap = new Map<
      string,
      {
        hasExactConflict: boolean;
        exactConflictDetails?: { invoiceId: string; technicianName: string; date: string; specialty: string };
        otherSpecialties: string[];
        historyCount: number;
      }
    >();

    selectedItems.forEach((item) => {
      const history = productivityHistory.get(item.serialNumber) || [];
      const exactMatch = history.find(
        (h) => h.specialty.trim().toLowerCase() === selectedSpecialty.trim().toLowerCase(),
      );

      const otherSpecs = Array.from(
        new Set(
          history
            .filter((h) => h.specialty.trim().toLowerCase() !== selectedSpecialty.trim().toLowerCase())
            .map((h) => `${h.specialty} (${h.technicianName})`),
        ),
      );

      statusMap.set(item.serialNumber, {
        // A batch conflicts only when the pieces paid in this specialty would exceed it.
        hasExactConflict: isBatchLine(item)
          ? invoicedQty(item.serialNumber) + qtyOf(item) > batchQtyOf(item)
          : !!exactMatch,
        exactConflictDetails: exactMatch,
        otherSpecialties: otherSpecs,
        historyCount: history.length,
      });
    });

    return statusMap;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- qtyOf and invoicedQty read only these
  }, [selectedItems, productivityHistory, selectedSpecialty, itemQtys]);

  const hasAnyExactConflictInActive = useMemo(() => {
    return activeItems.some((item) => {
      const st = itemConflictStatus.get(item.serialNumber);
      return st?.hasExactConflict;
    });
  }, [activeItems, itemConflictStatus]);

  if (!isOpen) return null;

  const handleApplyDefaultPriceToAll = () => {
    if (defaultPrice === '' || isNaN(Number(defaultPrice))) return;
    const num = Number(defaultPrice);
    const updated: Record<string, number> = {};
    selectedItems.forEach((item) => {
      updated[item.serialNumber] = num;
    });
    setItemPrices(updated);
  };

  const handlePriceChange = (serialNumber: string, val: string) => {
    const num = val === '' ? 0 : Number(val);
    setItemPrices((prev) => ({ ...prev, [serialNumber]: num }));
  };

  const toggleExcludeSN = (serialNumber: string) => {
    setExcludedSNs((prev) => {
      const next = new Set(prev);
      if (next.has(serialNumber)) next.delete(serialNumber);
      else next.add(serialNumber);
      return next;
    });
  };

  const handleAddNewSpecialty = () => {
    const clean = newSpecialtyInput.trim();
    if (!clean) return;
    if (!specialties.includes(clean)) {
      const updated = [...specialties, clean];
      setSpecialties(updated);
      setSelectedSpecialty(clean);
    } else {
      setSelectedSpecialty(clean);
    }
    setNewSpecialtyInput('');
    setShowAddSpecialty(false);
  };

  const calculateTotal = () => {
    return activeItems.reduce((sum, item) => {
      const price = itemPrices[item.serialNumber] ?? (defaultPrice !== '' ? Number(defaultPrice) : 0);
      return sum + price * (qtyOf(item) || 0);
    }, 0);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!technicianName.trim()) {
      toast.warning('الرجاء إدخال اسم الفني / المستفيد.');
      return;
    }

    if (activeItems.length === 0) {
      toast.warning('الرجاء تحديد منتج واحد على الأقل لإصدار الفاتورة.');
      return;
    }

    const badQty = activeItems.find((i) => !(Number.isInteger(qtyOf(i)) && qtyOf(i) >= 1));
    if (badQty) {
      toast.warning(`اكتب كمية «${badQty.desc || badQty.serialNumber}» عدداً صحيحاً من 1 فأكثر.`);
      return;
    }

    if (hasAnyExactConflictInActive) {
      const confirmForce = await confirm({
        title: 'تنبيه تعارض فاتورة إنتاجية',
        message:
          'تنبيه: هناك منتجات تم إصدار فاتورة إنتاجية سابقة لها في نفس هذا المجال بالتحديد!\nهل أنت متأكد من المتابعة والاستمرار؟',
        confirmLabel: 'متابعة',
        variant: 'danger',
      });
      if (!confirmForce) return;
    }

    const itemsForInvoice = activeItems.map((item) => {
      const unitPrice = itemPrices[item.serialNumber] ?? (defaultPrice !== '' ? Number(defaultPrice) : 0);
      return {
        desc: item.desc || 'منتج تصنيع',
        chassis: item.chassis || '',
        length: item.length || '',
        width: item.width || '',
        height: item.height || '',
        serialNumber: item.serialNumber,
        mfgStatus: item.mfgStatus || item.status || 'جاهز',
        specialty: selectedSpecialty,
        technicianName: technicianName.trim(),
        unit: 'بند',
        requestedQty: qtyOf(item),
        ...(isBatchLine(item) ? { batchQty: item.batchQty } : {}),
        sellPrice: unitPrice,
        notes: `إنتاجية (${selectedSpecialty}) - رقم التصنيع: ${item.serialNumber}`,
        materials: item.materials || [],
      };
    });

    onConfirm({
      technicianName: technicianName.trim(),
      specialty: selectedSpecialty,
      items: itemsForInvoice,
      notes: invoiceNotes.trim(),
    });
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="xl"
      closeOnBackdrop={false}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <Wrench className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          إصدار فاتورة إنتاجية للفنيين
          <Badge tone="brand">{selectedItems.length} منتج محدد</Badge>
        </span>
      }
      description="تصدير المنتجات المختارة إلى محرر الفواتير بأرقام تصنيعهم وحالتهم وتسعيرة الإنتاجية"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          <dl className="flex items-center gap-6">
            <div>
              <dt className="text-xs text-ink-muted">إجمالي المنتجات المفوترة</dt>
              <dd className="font-bold text-ink">{activeItems.length} بند</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">إجمالي المستحقات</dt>
              <dd className="font-bold text-brand-ink text-lg">{formatCurrency(calculateTotal())} د.ل</dd>
            </div>
          </dl>
          <div className="flex items-center gap-2 justify-end">
            <Button variant="ghost" onClick={onClose}>
              إلغاء
            </Button>
            <Button iconEnd={ArrowLeft} onClick={handleSubmit}>
              تأكيد والتحويل لمحرر الفواتير
            </Button>
          </div>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-surface-muted p-4 rounded-control">
          <Field label="اسم الفني / المستفيد" required>
            {({ id }) => (
              <Input
                id={id}
                data-autofocus
                type="text"
                required
                value={technicianName}
                onChange={(e) => setTechnicianName(e.target.value)}
                placeholder="مثال: فني الكهرباء أحمد سالم..."
              />
            )}
          </Field>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="tech-invoice-specialty" className="text-sm font-medium text-ink">
                المجال / التخصص
                <span className="text-danger-ink ms-0.5" aria-hidden="true">
                  *
                </span>
              </label>
              <Button
                variant="ghost"
                size="sm"
                icon={Plus}
                aria-expanded={showAddSpecialty}
                onClick={() => setShowAddSpecialty(!showAddSpecialty)}
                className="min-h-0! py-0.5!"
              >
                إضافة مجال جديد
              </Button>
            </div>
            {showAddSpecialty ? (
              <div className="flex items-center gap-2">
                <Input
                  id="tech-invoice-specialty"
                  type="text"
                  autoFocus
                  value={newSpecialtyInput}
                  onChange={(e) => setNewSpecialtyInput(e.target.value)}
                  placeholder="اكتب التخصص الجديد..."
                  className="flex-1"
                />
                <Button variant="soft" onClick={handleAddNewSpecialty}>
                  إضافة
                </Button>
                <IconButton
                  icon={X}
                  label="إلغاء إضافة المجال"
                  variant="ghost"
                  onClick={() => setShowAddSpecialty(false)}
                />
              </div>
            ) : (
              <Select
                id="tech-invoice-specialty"
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value)}
              >
                {specialties.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </Select>
            )}
          </div>

          <div className="sm:col-span-2 pt-3 border-t border-border-subtle flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2">
              <Field label="تسعيرة الوحدة الافتراضية (د.ل)">
                {({ id }) => (
                  <Input
                    id={id}
                    type="number"
                    min="0"
                    step="any"
                    value={defaultPrice}
                    onChange={(e) => setDefaultPrice(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="0"
                    className="w-32 text-center font-mono"
                  />
                )}
              </Field>
              <Button variant="secondary" onClick={handleApplyDefaultPriceToAll}>
                تطبيق السعر على جميع المنتجات
              </Button>
            </div>
            <p className="text-xs text-ink-muted">يمكنك أيضاً تعديل سعر كل منتج على حدة في الجدول أدناه</p>
          </div>
        </div>

        {hasAnyExactConflictInActive && (
          <div
            role="alert"
            className="p-3 bg-danger-soft text-danger-ink rounded-control flex items-start gap-3 text-xs"
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold text-sm mb-0.5">تنبيه تعارض في الفوترة!</p>
              <p>
                بعض المنتجات المحددة صُرفت لها فاتورة سابقة لنفس التخصص (<strong>{selectedSpecialty}</strong>). يُنصح
                باستبعادها لتجنب ازدواجية الصرف، أو تغيير التخصص/المجال.
              </p>
            </div>
          </div>
        )}

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-ink text-sm">
              المنتجات المحددة للفاتورة ({activeItems.length} من {selectedItems.length})
            </h3>
            <p className="text-xs text-ink-muted">اضغط على زر الاستبعاد لاستثناء أي منتج من هذه الفاتورة</p>
          </div>

          <div className="relative overflow-x-auto rounded-control border border-border-subtle">
            <table className="w-full min-w-[52rem] text-start text-xs">
              <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
                <tr>
                  <th className="p-2.5 text-center w-10">#</th>
                  <th className="p-2.5 w-36 text-start">رقم التصنيع S/N</th>
                  <th className="p-2.5 text-start">البيان والمواصفات</th>
                  <th className="p-2.5 text-center w-28">حالة التصنيع</th>
                  {selectedItems.some((i) => isBatchLine(i)) && <th className="p-2.5 text-center w-24">الكمية</th>}
                  <th className="p-2.5 text-center w-32">تسعيرة الإنتاجية (د.ل)</th>
                  <th className="p-2.5 w-60 text-start">سجل الفواتير السابقة</th>
                  <th className="p-2.5 text-center w-14">استبعاد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {selectedItems.map((item, idx) => {
                  const isExcluded = excludedSNs.has(item.serialNumber);
                  const conflict = itemConflictStatus.get(item.serialNumber);
                  const price = itemPrices[item.serialNumber] ?? (defaultPrice !== '' ? Number(defaultPrice) : 0);
                  const status = item.mfgStatus || item.status || 'جاهز';
                  const isReady = item.mfgStatus === 'جاهز' || item.status === 'جاهز';

                  return (
                    <tr
                      key={item.serialNumber}
                      className={`transition-colors ${
                        isExcluded
                          ? 'bg-surface-muted opacity-60'
                          : conflict?.hasExactConflict
                            ? 'bg-danger-soft/40'
                            : 'hover:bg-surface-muted/50'
                      }`}
                    >
                      <td className="p-2.5 text-center text-ink-muted">{idx + 1}</td>
                      <td className="p-2.5">
                        <Badge tone="neutral" className="font-mono">
                          <bdi>{item.serialNumber}</bdi>
                        </Badge>
                      </td>
                      <td className="p-2.5">
                        <p className={`font-bold text-ink ${isExcluded ? 'line-through' : ''}`}>{item.desc}</p>
                        <p className="text-ink-muted mt-0.5">
                          <ProductSpecsInline item={item} separator=" • " valueClassName="" />
                        </p>
                      </td>
                      <td className="p-2.5 text-center">
                        <Badge tone={isReady ? 'success' : 'warning'}>{status}</Badge>
                      </td>
                      {selectedItems.some((i) => isBatchLine(i)) && (
                        <td className="p-2.5 text-center">
                          {isBatchLine(item) ? (
                            <>
                              <Input
                                type="number"
                                min="1"
                                step="1"
                                aria-label={`الكمية لـ ${item.serialNumber}`}
                                disabled={isExcluded}
                                value={itemQtys[item.serialNumber] ?? String(qtyOf(item))}
                                onChange={(e) => setItemQtys((prev) => ({ ...prev, [item.serialNumber]: e.target.value }))}
                                className="w-20 mx-auto text-center font-mono px-1!"
                              />
                              <span className="text-ink-muted">من {batchQtyOf(item)}</span>
                            </>
                          ) : (
                            1
                          )}
                        </td>
                      )}
                      <td className="p-2.5 text-center">
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          aria-label={`تسعيرة الإنتاجية لـ ${item.serialNumber}`}
                          disabled={isExcluded}
                          value={price}
                          onChange={(e) => handlePriceChange(item.serialNumber, e.target.value)}
                          className="w-24 mx-auto text-center font-mono px-1!"
                        />
                      </td>
                      <td className="p-2.5">
                        {conflict?.hasExactConflict ? (
                          <div className="bg-danger-soft text-danger-ink p-1.5 rounded-control">
                            <p className="font-bold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              {isBatchLine(item) ? `تجاوز كمية الدفعة في (${selectedSpecialty})` : <>تكرار لمجال ({selectedSpecialty})</>}
                            </p>
                            <p className="mt-0.5">
                              فاتورة: <bdi>{conflict.exactConflictDetails?.invoiceId}</bdi> للفني (
                              {conflict.exactConflictDetails?.technicianName})
                            </p>
                          </div>
                        ) : conflict && conflict.otherSpecialties.length > 0 ? (
                          <div className="bg-info-soft text-info-ink p-1.5 rounded-control">
                            <span className="font-bold">سبق صرف:</span> {conflict.otherSpecialties.join('، ')}
                          </div>
                        ) : (
                          <span className="text-ink-muted flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-success-ink" aria-hidden="true" />
                            لا توجد فواتير إنتاجية سابقة
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        <IconButton
                          icon={isExcluded ? Plus : Trash2}
                          label={
                            isExcluded ? `إعادة تضمين ${item.serialNumber}` : `استبعاد ${item.serialNumber} من الفاتورة`
                          }
                          title={isExcluded ? 'إعادة التضمين' : 'استبعاد من الفاتورة'}
                          size="sm"
                          variant={isExcluded ? 'soft' : 'ghost'}
                          className={isExcluded ? '' : 'text-danger-ink'}
                          onClick={() => toggleExcludeSN(item.serialNumber)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <Field label="ملاحظات الفاتورة (اختياري)">
          {({ id }) => (
            <Textarea
              id={id}
              rows={2}
              value={invoiceNotes}
              onChange={(e) => setInvoiceNotes(e.target.value)}
              placeholder="أي ملاحظات إضافية على أمر العمل أو مستحقات الفني..."
            />
          )}
        </Field>
      </form>
    </Modal>
  );
};
