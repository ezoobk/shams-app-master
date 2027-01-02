import React, { useEffect, useState } from 'react';
import { Landmark, MessageCircle, Plus, Save, Trash2 } from 'lucide-react';
import { fetchPlatformBillingSettings, savePlatformBillingSettings } from '../../api/superAdminApi';
import { Button, IconButton } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Field, Input } from '../../components/ui/Field';
import type { PlatformBillingSettings } from '../../config/platformBilling';

type AccountForm = PlatformBillingSettings['bankAccounts'][number];

const emptyAccount = (): AccountForm => ({
  id: `bank_${Date.now()}`,
  bankName: '',
  accountName: '',
  accountNumber: '',
  iban: '',
  branch: '',
  currency: 'د.ل',
  notes: '',
});

const FIELDS: Array<{ key: 'bankName' | 'accountName' | 'accountNumber' | 'iban' | 'branch' | 'notes'; label: string; ltr?: boolean; required?: boolean }> = [
  { key: 'bankName', label: 'اسم المصرف', required: true },
  { key: 'accountName', label: 'اسم صاحب الحساب', required: true },
  { key: 'accountNumber', label: 'رقم الحساب', ltr: true },
  { key: 'iban', label: 'IBAN', ltr: true },
  { key: 'branch', label: 'الفرع' },
  { key: 'notes', label: 'ملاحظة للمشترك' },
];

/** Bank accounts and WhatsApp number shown to companies on their subscription page. */
export const PaymentSettingsTab: React.FC<{ onNotify: (msg: string, isError?: boolean) => void }> = ({ onNotify }) => {
  const [accounts, setAccounts] = useState<AccountForm[]>([]);
  const [whatsapp, setWhatsapp] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const show = (settings: PlatformBillingSettings) => {
    setAccounts(settings.bankAccounts);
    setWhatsapp(settings.whatsapp);
  };

  useEffect(() => {
    let active = true;
    void fetchPlatformBillingSettings().then((res) => {
      if (!active) return;
      if (res.success && res.data) show(res.data);
      setState(res.success && res.data ? 'ready' : 'failed');
    });
    return () => {
      active = false;
    };
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    const res = await savePlatformBillingSettings({ bankAccounts: accounts, whatsapp });
    setSaving(false);
    if (!res.success || !res.data) {
      setError(res.error || 'تعذر حفظ بيانات الدفع.');
      return;
    }
    show(res.data);
    onNotify('حُفظت بيانات الدفع، وتظهر الآن في صفحة الاشتراك لدى الشركات.');
  };

  if (state === 'loading') return <Card className="text-sm text-ink-muted">جارٍ التحميل…</Card>;
  // Saving an empty form over accounts that failed to load would erase them.
  if (state === 'failed') return <Card className="text-sm text-danger-ink">تعذر تحميل بيانات الدفع. أعد فتح التبويب.</Card>;

  return (
    <form onSubmit={(e) => void save(e)} className="space-y-4">
      <Card>
        <CardHeader
          title="الحسابات المصرفية"
          icon={Landmark}
          description="تظهر للشركات في صفحة الاشتراك ليحوّلوا إليها ويرفعوا إشعار التحويل."
          actions={
            <Button size="sm" variant="soft" icon={Plus} onClick={() => setAccounts([...accounts, emptyAccount()])}>
              إضافة حساب
            </Button>
          }
        />
        {accounts.length === 0 ? (
          <p className="text-sm text-ink-muted">لا توجد حسابات. ستظهر للشركات محادثة واتساب بدلاً منها إن أدخلت الرقم أدناه.</p>
        ) : (
          <ul className="space-y-4">
            {accounts.map((account, i) => (
              <li key={account.id} className="rounded-control border border-border-subtle p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink">حساب {i + 1}</span>
                  <IconButton
                    icon={Trash2}
                    size="sm"
                    label={`حذف الحساب ${i + 1}`}
                    className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                    onClick={() => setAccounts(accounts.filter((a) => a.id !== account.id))}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {FIELDS.map((f) => (
                    <Field key={f.key} label={f.label} required={f.required}>
                      {({ id }) => (
                        <Input
                          id={id}
                          required={f.required}
                          dir={f.ltr ? 'ltr' : undefined}
                          value={account[f.key] ?? ''}
                          onChange={(e) =>
                            setAccounts(accounts.map((a) => (a.id === account.id ? { ...a, [f.key]: e.target.value } : a)))
                          }
                        />
                      )}
                    </Field>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader
          title="واتساب للدفع اليدوي"
          icon={MessageCircle}
          description="زر في صفحة الاشتراك يفتح محادثة معك، وفيها اسم الشركة والباقة والمبلغ. اتركه فارغاً لإخفاء الزر."
        />
        <Field label="رقم واتساب" hint="مثال: 0912345678، أو الرقم الدولي بمفتاح الدولة.">
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="tel"
              dir="ltr"
              className="max-w-xs"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
            />
          )}
        </Field>
      </Card>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-ink bg-danger-soft rounded-control p-2.5">
          {error}
        </p>
      )}
      <Button type="submit" icon={Save} loading={saving}>
        حفظ بيانات الدفع
      </Button>
    </form>
  );
};
