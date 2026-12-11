import React, { useState } from 'react';
import { Check, Copy, KeyRound, Link2, XCircle } from 'lucide-react';
import { buildPasswordResetUrl } from '../../api/passwordResetApi';
import {
  dismissAdminPasswordReset,
  issueAdminPasswordReset,
  type AdminPasswordResetView,
} from '../../api/superAdminApi';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';

interface PasswordResetsTabProps {
  requests: AdminPasswordResetView[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

const STATUS: Record<AdminPasswordResetView['status'], { label: string; tone: BadgeTone }> = {
  pending: { label: 'بانتظار التحقق', tone: 'warning' },
  issued: { label: 'أُصدر الرابط', tone: 'info' },
  completed: { label: 'تم التغيير', tone: 'success' },
  dismissed: { label: 'مغلق', tone: 'neutral' },
};

const formatTime = (iso: string) => new Date(iso).toLocaleString('ar-LY');

/** What the requester typed, next to what the company has on file. */
const ContactRows: React.FC<{ request: AdminPasswordResetView }> = ({ request: r }) => (
  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
    <div>
      <dt className="text-ink-muted">الرقم المكتوب في الطلب</dt>
      <dd className="font-bold text-ink break-words">
        <bdi>{r.contact}</bdi>
      </dd>
    </div>
    <div>
      <dt className="text-ink-muted">المسجّل في بيانات الشركة</dt>
      <dd className="font-bold text-ink break-words">
        {r.registeredPhones || r.registeredEmail ? (
          <bdi>{[r.registeredPhones, r.registeredEmail].filter(Boolean).join(' · ')}</bdi>
        ) : (
          'لا يوجد رقم أو بريد مسجّل'
        )}
      </dd>
    </div>
  </dl>
);

/** Review queue for password recovery: check the requester, then issue a single-use link to send them. */
export const PasswordResetsTab: React.FC<PasswordResetsTabProps> = ({ requests, onRefresh, onNotify }) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<AdminPasswordResetView | null>(null);
  const [issued, setIssued] = useState<{ url: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleIssue = async () => {
    if (!confirmTarget) return;
    setBusyId(confirmTarget.id);
    const res = await issueAdminPasswordReset(confirmTarget.id);
    setBusyId(null);
    setConfirmTarget(null);
    if (!res.success || !res.data) {
      onNotify(res.error || 'تعذر إصدار الرابط.', true);
      return;
    }
    setCopied(false);
    setIssued({ url: buildPasswordResetUrl(res.data.token), expiresAt: res.data.expiresAt });
    await onRefresh();
  };

  const handleDismiss = async (request: AdminPasswordResetView) => {
    setBusyId(request.id);
    const res = await dismissAdminPasswordReset(request.id);
    setBusyId(null);
    onNotify(res.success ? 'أُغلق الطلب دون تغيير كلمة المرور.' : res.error || 'تعذر إغلاق الطلب.', !res.success);
    if (res.success) await onRefresh();
  };

  const handleCopy = async () => {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.url);
      setCopied(true);
    } catch {
      onNotify('تعذر النسخ. حدّد الرابط وانسخه يدوياً.', true);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="font-bold text-ink text-base">طلبات استعادة كلمة المرور</h2>
        <p className="text-xs text-ink-muted mt-1 leading-relaxed">
          اتصل بالرقم المسجّل في بيانات الشركة، لا بالرقم المكتوب في الطلب، وتأكد أن مدير الشركة هو من طلب. بعدها أصدر
          الرابط وأرسله إليه.
        </p>
      </Card>

      {requests.length === 0 ? (
        <Card flush>
          <EmptyState icon={KeyRound} title="لا توجد طلبات استعادة." />
        </Card>
      ) : (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {requests.map((r) => (
            <li key={r.id}>
              <Card className="h-full space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-ink break-words">{r.tenantName}</p>
                    <p className="text-xs text-ink-muted break-words">
                      {r.displayName} · <bdi className="font-mono">{r.username}</bdi>
                      {r.isOwner && ' · مالك الحساب'}
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums">{formatTime(r.createdAt)}</p>
                  </div>
                  <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                </div>
                <ContactRows request={r} />
                {(r.status === 'pending' || r.status === 'issued') && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" icon={Link2} disabled={busyId === r.id} onClick={() => setConfirmTarget(r)}>
                      {r.status === 'issued' ? 'إصدار رابط جديد' : 'إصدار رابط'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={XCircle}
                      className="text-danger-ink"
                      disabled={busyId === r.id}
                      onClick={() => void handleDismiss(r)}
                    >
                      إغلاق الطلب
                    </Button>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        title="هل تأكدت من هوية صاحب الطلب؟"
        description="من يحصل على الرابط يستطيع الدخول إلى حساب الشركة كاملاً."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmTarget(null)}>
              إلغاء
            </Button>
            <Button icon={Link2} loading={busyId !== null} onClick={() => void handleIssue()}>
              نعم، أصدر الرابط
            </Button>
          </>
        }
      >
        {confirmTarget && (
          <div className="space-y-3">
            <p className="font-bold text-ink">{confirmTarget.tenantName}</p>
            <ContactRows request={confirmTarget} />
          </div>
        )}
      </Modal>

      <Modal
        isOpen={issued !== null}
        onClose={() => setIssued(null)}
        closeOnBackdrop={false}
        title="رابط الاستعادة جاهز"
        description="يظهر الرابط هنا مرة واحدة. انسخه وأرسله إلى مدير الشركة."
        footer={
          <Button variant="secondary" onClick={() => setIssued(null)}>
            تم
          </Button>
        }
      >
        {issued && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Input
                aria-label="رابط الاستعادة"
                dir="ltr"
                readOnly
                value={issued.url}
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-xs"
              />
              <Button icon={copied ? Check : Copy} onClick={() => void handleCopy()}>
                {copied ? 'تم النسخ' : 'نسخ'}
              </Button>
            </div>
            <p className="text-xs text-ink-muted">
              صالح حتى {formatTime(issued.expiresAt)}، ويعمل مرة واحدة. إصدار رابط جديد يلغي هذا الرابط.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
};
