import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Field, Input, Textarea } from '../../components/ui/Field';
import {
  MAX_DEADLINE_DAYS,
  PURCHASE_REQUEST_LIMITS as L,
  libyaToday,
  type PurchaseRequestInput,
} from '../../config/purchaseRequests';

type Key = keyof PurchaseRequestInput;

interface Props {
  isOpen: boolean;
  title: string;
  initial: PurchaseRequestInput;
  saving: boolean;
  error: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (value: PurchaseRequestInput) => void;
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Create / edit form of a public purchase request. */
export const PurchaseRequestFormModal: React.FC<Props> = ({ isOpen, title, initial, saving, error, submitLabel, onClose, onSubmit }) => {
  const [value, setValue] = useState<PurchaseRequestInput>(initial);
  const today = libyaToday();
  const set = <K extends Key>(k: K, v: PurchaseRequestInput[K]) => setValue((p) => ({ ...p, [k]: v }));

  const text = (k: Exclude<Key, 'quantity'>, label: string, max: number, opts: { dir?: 'ltr'; type?: string; hint?: string; required?: boolean } = {}) => (
    <Field label={label} hint={opts.hint} required={opts.required}>
      {(ids) => (
        <Input
          id={ids.id}
          aria-describedby={ids.describedBy}
          type={opts.type ?? 'text'}
          dir={opts.dir}
          maxLength={max}
          required={opts.required}
          value={String(value[k] ?? '')}
          onChange={(e) => set(k, e.target.value)}
        />
      )}
    </Field>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      description="يُنشر الطلب فوراً في صفحة «طلبات شراء» بالموقع التعريفي، ويختفي تلقائياً بعد آخر موعد."
      size="lg"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            إلغاء
          </Button>
          <Button type="submit" form="ppr-form" loading={saving}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id="ppr-form"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(value);
        }}
      >
        <fieldset className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <legend className="mb-2 text-sm font-bold text-ink">الطلب</legend>
          <div className="md:col-span-2">{text('item', 'الصنف المطلوب', L.item, { required: true, hint: 'مثال: صاج مجلفن 1.5 مم' })}</div>
          <Field label="الكمية" required>
            {(ids) => (
              <Input
                id={ids.id}
                aria-describedby={ids.describedBy}
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                required
                value={Number.isFinite(value.quantity) && value.quantity > 0 ? value.quantity : ''}
                onChange={(e) => set('quantity', Number(e.target.value))}
              />
            )}
          </Field>
          {text('unit', 'الوحدة', L.unit, { hint: 'لوح، طن، متر…' })}
          {text('city', 'المدينة', L.city)}
          <Field label="آخر موعد لاستقبال العروض" required hint={`حتى ${MAX_DEADLINE_DAYS} يوماً`}>
            {(ids) => (
              <Input
                id={ids.id}
                aria-describedby={ids.describedBy}
                type="date"
                required
                min={today}
                max={addDays(today, MAX_DEADLINE_DAYS)}
                value={value.deadline}
                onChange={(e) => set('deadline', e.target.value)}
              />
            )}
          </Field>
          <div className="md:col-span-2">
            <Field label="ملاحظات للمورّد" hint="المواصفات، مكان التسليم، طريقة الدفع…">
              {(ids) => (
                <Textarea
                  id={ids.id}
                  aria-describedby={ids.describedBy}
                  rows={3}
                  maxLength={L.note}
                  value={value.note}
                  onChange={(e) => set('note', e.target.value)}
                />
              )}
            </Field>
          </div>
        </fieldset>

        <fieldset className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <legend className="mb-1 text-sm font-bold text-ink">بيانات التواصل الظاهرة للموردين</legend>
          <p className="md:col-span-2 -mt-1 text-xs text-ink-muted">
            يراها زوار الموقع ليتواصلوا معك مباشرة، ويمكنهم أيضاً إرسال عرض من النموذج فيصلك هنا.
          </p>
          {text('contactName', 'اسم المسؤول', L.contactName)}
          {text('contactPhone', 'الهاتف', L.contactPhone, { dir: 'ltr' })}
          {text('contactWhatsapp', 'واتساب', L.contactWhatsapp, { dir: 'ltr' })}
          {text('contactEmail', 'البريد الإلكتروني', L.contactEmail, { dir: 'ltr', type: 'email' })}
        </fieldset>

        {error && (
          <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
};
