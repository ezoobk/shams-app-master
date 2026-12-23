import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, BadgePercent, Pencil, Plus, Save } from 'lucide-react';
import {
  fetchDiscountCodes,
  saveDiscountCode,
  type AdminPlanView,
  type DiscountCodeInput,
  type DiscountCodeView,
} from '../../../api/superAdminApi';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Field, Input, Select } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { BILLING_CYCLE_LABELS_AR, BILLING_CYCLES, type BillingCycle } from '../../../config/billingCycles';
import { DISCOUNT_CODE_PATTERN } from '../../../config/planEditing';

interface DiscountCodesCardProps {
  plans: AdminPlanView[];
  onNotify: (msg: string, isError?: boolean) => void;
}

const formatValue = (d: Pick<DiscountCodeView, 'kind' | 'value'>) =>
  d.kind === 'percent' ? `${d.value}٪` : `${d.value.toLocaleString('en-US', { maximumFractionDigits: 3 })} د.ل`;

function codeState(d: DiscountCodeView): { label: string; tone: 'success' | 'neutral' | 'warning' } {
  if (!d.isActive) return { label: 'موقوف', tone: 'neutral' };
  if (d.expiresAt && new Date(d.expiresAt).getTime() <= Date.now()) return { label: 'منتهي', tone: 'warning' };
  if (d.maxUses !== null && d.usedCount >= d.maxUses) return { label: 'استُنفد', tone: 'warning' };
  return { label: 'فعّال', tone: 'success' };
}

/** Platform-wide discount codes a company types on the subscription page before paying. */
export const DiscountCodesCard: React.FC<DiscountCodesCardProps> = ({ plans, onNotify }) => {
  const [codes, setCodes] = useState<DiscountCodeView[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<DiscountCodeView | 'new' | null>(null);

  const load = useCallback(async () => {
    const res = await fetchDiscountCodes();
    if (res.success && res.data) setCodes(res.data);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const planName = (code: string) => plans.find((p) => p.code === code)?.nameAr ?? code;

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-bold text-ink text-base">أكواد الخصم</h2>
          <p className="text-xs text-ink-muted mt-1">
            تكتبها الشركة في صفحة الاشتراك قبل الدفع. الخصم على سعر الدورة فقط، ولا يشمل رسوم الإعداد.
          </p>
        </div>
        <Button size="sm" variant="soft" icon={Plus} onClick={() => setEditing('new')}>
          كود جديد
        </Button>
      </div>
      {loaded && codes.length === 0 ? (
        <p className="text-sm text-ink-muted">لا توجد أكواد بعد.</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {codes.map((d) => {
            const state = codeState(d);
            return (
              <li key={d.id} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-bold text-ink" dir="ltr">
                  {d.code}
                </span>
                <Badge tone={state.tone}>{state.label}</Badge>
                <span className="text-sm text-ink">{formatValue(d)}</span>
                <span className="text-xs text-ink-muted flex-1 min-w-0">
                  {d.planCodes.length > 0 ? d.planCodes.map(planName).join('، ') : 'كل الباقات'}
                  {' · '}
                  {d.billingCycles.length > 0 ? d.billingCycles.map((c) => BILLING_CYCLE_LABELS_AR[c]).join('، ') : 'كل الدورات'}
                  {' · '}
                  استُخدم {d.usedCount}
                  {d.maxUses !== null ? ` من ${d.maxUses}` : ''}
                  {d.expiresAt ? ` · حتى ${new Date(d.expiresAt).toLocaleDateString('ar-LY')}` : ''}
                </span>
                <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(d)}>
                  تعديل
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <DiscountCodeModal
          code={editing === 'new' ? null : editing}
          plans={plans}
          onClose={() => setEditing(null)}
          onSaved={async (saved) => {
            setEditing(null);
            onNotify(`حُفظ كود الخصم ${saved.code}.`);
            await load();
          }}
        />
      )}
    </Card>
  );
};

const DiscountCodeModal: React.FC<{
  code: DiscountCodeView | null;
  plans: AdminPlanView[];
  onClose: () => void;
  onSaved: (saved: DiscountCodeView) => Promise<void>;
}> = ({ code, plans, onClose, onSaved }) => {
  const [text, setText] = useState(code?.code ?? '');
  const [description, setDescription] = useState(code?.description ?? '');
  const [kind, setKind] = useState<'percent' | 'fixed'>(code?.kind ?? 'percent');
  const [value, setValue] = useState(code ? String(code.value) : '');
  const [planCodes, setPlanCodes] = useState<string[]>(code?.planCodes ?? []);
  const [cycles, setCycles] = useState<BillingCycle[]>(code?.billingCycles ?? []);
  const [maxUses, setMaxUses] = useState(code?.maxUses ? String(code.maxUses) : '');
  const [expires, setExpires] = useState(code?.expiresAt ? code.expiresAt.slice(0, 10) : '');
  const [isActive, setIsActive] = useState(code?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = text.trim().toUpperCase();
    if (!DISCOUNT_CODE_PATTERN.test(normalized)) {
      setError('الكود: 3 إلى 32 حرفاً لاتينياً كبيراً أو رقماً أو - أو _.');
      return;
    }
    const n = Number(value);
    if (!(n > 0) || (kind === 'percent' && n > 100)) {
      setError(kind === 'percent' ? 'النسبة بين 1 و100.' : 'المبلغ يجب أن يكون أكبر من صفر.');
      return;
    }
    const input: DiscountCodeInput = {
      code: normalized,
      description: description.trim(),
      kind,
      value: n,
      planCodes,
      billingCycles: cycles,
      maxUses: maxUses.trim() ? Math.max(1, Math.trunc(Number(maxUses))) : null,
      // End of the chosen day, Libya time.
      expiresAt: expires ? new Date(`${expires}T23:59:59+02:00`).toISOString() : null,
      isActive,
    };
    setError('');
    setSaving(true);
    const res = await saveDiscountCode(input, code?.id);
    setSaving(false);
    if (!res.success || !res.data) {
      setError(res.error || 'تعذر حفظ الكود.');
      return;
    }
    await onSaved(res.data);
  };

  const toggle = <T extends string>(list: T[], item: T, on: boolean) => (on ? [...list, item] : list.filter((x) => x !== item));

  return (
    <Modal
      isOpen
      onClose={onClose}
      closeOnBackdrop={false}
      title={code ? `تعديل الكود ${code.code}` : 'كود خصم جديد'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="discount-code-form" icon={Save} loading={saving}>
            حفظ
          </Button>
        </>
      }
    >
      <form id="discount-code-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="الكود" required hint={code ? 'لا يتغيّر بعد الإنشاء.' : 'مثل: DUHA25'}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                dir="ltr"
                value={text}
                disabled={Boolean(code)}
                onChange={(e) => setText(e.target.value.toUpperCase())}
                maxLength={32}
                required
              />
            )}
          </Field>
          <Field label="وصف داخلي (اختياري)">
            {({ id }) => <Input id={id} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />}
          </Field>
          <Field label="نوع الخصم">
            {({ id }) => (
              <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as 'percent' | 'fixed')}>
                <option value="percent">نسبة مئوية</option>
                <option value="fixed">مبلغ ثابت (د.ل)</option>
              </Select>
            )}
          </Field>
          <Field label={kind === 'percent' ? 'النسبة ٪' : 'المبلغ'} required>
            {({ id }) => (
              <Input
                id={id}
                type="number"
                inputMode="decimal"
                dir="ltr"
                min={0}
                max={kind === 'percent' ? 100 : 1000000}
                step="0.001"
                className="text-end tabular-nums"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
              />
            )}
          </Field>
          <Field label="عدد مرات الاستخدام" hint="فارغ = بلا حد">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={1}
                className="text-end tabular-nums"
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
              />
            )}
          </Field>
          <Field label="ينتهي في" hint="فارغ = بلا تاريخ انتهاء">
            {({ id, describedBy }) => (
              <Input id={id} aria-describedby={describedBy} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
            )}
          </Field>
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-ink mb-1">الباقات (بلا اختيار = كل الباقات)</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {plans.map((p) => (
              <label key={p.code} className="flex items-center gap-2 text-sm text-ink cursor-pointer min-h-9">
                <input
                  type="checkbox"
                  checked={planCodes.includes(p.code)}
                  onChange={(e) => setPlanCodes((prev) => toggle(prev, p.code, e.target.checked))}
                  className="w-4 h-4 accent-brand-primary"
                />
                {p.nameAr}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-medium text-ink mb-1">دورات الدفع (بلا اختيار = كل الدورات)</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {BILLING_CYCLES.map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm text-ink cursor-pointer min-h-9">
                <input
                  type="checkbox"
                  checked={cycles.includes(c)}
                  onChange={(e) => setCycles((prev) => toggle(prev, c, e.target.checked))}
                  className="w-4 h-4 accent-brand-primary"
                />
                {BILLING_CYCLE_LABELS_AR[c]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm text-ink cursor-pointer min-h-11">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="w-4 h-4 accent-brand-primary" />
          <BadgePercent className="w-4 h-4 text-ink-muted" aria-hidden="true" />
          الكود فعّال
        </label>
        {error && (
          <p role="alert" className="flex items-center gap-2 rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
};
