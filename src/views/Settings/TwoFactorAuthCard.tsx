import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Loader2, ShieldAlert, ShieldCheck, Smartphone } from 'lucide-react';
import QRCode from 'qrcode';
import {
  confirmTwoFactor,
  disableTwoFactor,
  fetchTwoFactorStatus,
  setupTwoFactor,
  type TwoFactorSetupView,
  type TwoFactorStatusView,
} from '../../api/twoFactorApi';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input } from '../../components/ui/Field';
import { StatusNote } from './SettingsParts';

export const TwoFactorAuthCard: React.FC = () => {
  const { currentUser } = useAuth();
  const { t } = useI18n();
  const isTenantUser = Boolean(currentUser && currentUser.role !== 'super_admin');

  const [status, setStatus] = useState<TwoFactorStatusView | null>(null);
  const [setupData, setSetupData] = useState<TwoFactorSetupView | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [confirmCode, setConfirmCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState<'secret' | 'backup' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadStatus = useCallback(async () => {
    if (!isTenantUser) return;
    setLoading(true);
    const res = await fetchTwoFactorStatus();
    if (res.success && res.data) {
      setStatus(res.data);
    }
    setLoading(false);
  }, [isTenantUser]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!setupData?.otpauthUrl) {
      setQrDataUrl('');
      return;
    }
    let mounted = true;
    QRCode.toDataURL(setupData.otpauthUrl, { width: 196, margin: 2 })
      .then((url) => {
        if (mounted) setQrDataUrl(url);
      })
      .catch(() => {
        if (mounted) setQrDataUrl('');
      });
    return () => {
      mounted = false;
    };
  }, [setupData]);

  const handleCopy = async (text: string, kind: 'secret' | 'backup') => {
    if (!navigator.clipboard) return;
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopiedFlag(kind);
    window.setTimeout(() => setCopiedFlag(null), 2000);
  };

  const handleStartSetup = async () => {
    setFeedback(null);
    setBackupCodes(null);
    setSubmitting(true);
    const res = await setupTwoFactor();
    setSubmitting(false);
    if (!res.success || !res.data) {
      setFeedback({ type: 'error', text: res.error || 'تعذر بدء إعداد 2FA.' });
      return;
    }
    setSetupData(res.data);
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    const res = await confirmTwoFactor(confirmCode.trim());
    setSubmitting(false);
    if (!res.success || !res.data) {
      setFeedback({ type: 'error', text: res.error || 'رمز التأكيد غير صحيح.' });
      return;
    }
    setBackupCodes(res.data.backupCodes);
    setSetupData(null);
    setConfirmCode('');
    await loadStatus();
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    const res = await disableTwoFactor(disablePassword, disableCode.trim());
    setSubmitting(false);
    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'تعذر تعطيل التحقق بخطوتين.' });
      return;
    }
    setDisablePassword('');
    setDisableCode('');
    setBackupCodes(null);
    setFeedback({ type: 'success', text: 'تم تعطيل التحقق بخطوتين بنجاح.' });
    await loadStatus();
  };

  if (!isTenantUser) {
    return <EmptyState icon={Smartphone} title={t('twoFa.superAdminUnsupported')} />;
  }

  return (
    <Card>
      <CardHeader
        title={t('twoFa.title')}
        description={t('twoFa.subtitle')}
        icon={Smartphone}
        actions={
          loading || !status ? (
            <Loader2 className="h-4 w-4 animate-spin text-ink-muted" aria-label="جارٍ التحميل" />
          ) : (
            <Badge tone={status.enabled ? 'success' : 'neutral'}>
              {status.enabled ? (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {status.enabled ? t('twoFa.statusEnabled') : t('twoFa.statusDisabled')}
            </Badge>
          )
        }
      />

      <div className="space-y-4">
        {feedback && <StatusNote type={feedback.type}>{feedback.text}</StatusNote>}

        {backupCodes && (
          <div className="rounded-control bg-warning-soft p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-warning-ink">{t('twoFa.backupCodesTitle')}</div>
                <div className="text-xs text-warning-ink mt-0.5">{t('twoFa.backupCodesWarning')}</div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                icon={copiedFlag === 'backup' ? Check : Copy}
                onClick={() => void handleCopy(backupCodes.join('\n'), 'backup')}
              >
                {copiedFlag === 'backup' ? t('twoFa.copied') : t('twoFa.copyAllBackupCodes')}
              </Button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" dir="ltr">
              {backupCodes.map((code) => (
                <div
                  key={code}
                  className="rounded-control border border-border-subtle bg-surface-card py-1.5 px-2 text-center font-mono text-xs font-bold text-ink"
                >
                  {code}
                </div>
              ))}
            </div>
            <Button variant="secondary" size="sm" onClick={() => setBackupCodes(null)}>
              {t('twoFa.doneBtn')}
            </Button>
          </div>
        )}

        {!status?.enabled && !setupData && (
          <div>
            <Button icon={KeyRound} loading={submitting} disabled={loading} onClick={() => void handleStartSetup()}>
              {t('twoFa.setupBtn')}
            </Button>
          </div>
        )}

        {setupData && (
          <div className="rounded-control border border-border-subtle bg-surface-muted p-4 space-y-4">
            <div className="text-sm font-medium text-ink">{t('twoFa.scanQrHint')}</div>
            <div className="flex flex-col sm:flex-row items-center gap-5">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="TOTP QR"
                  className="h-44 w-44 rounded-control border border-border-subtle bg-white p-1.5"
                />
              )}
              <div className="flex-1 w-full space-y-3">
                <div>
                  <div className="text-sm font-medium text-ink mb-1.5">{t('twoFa.manualSecretLabel')}</div>
                  <div className="flex items-center gap-2">
                    <code
                      dir="ltr"
                      className="flex-1 rounded-control border border-border-subtle bg-surface-card px-3 py-2 font-mono text-xs font-bold text-ink break-all select-all"
                    >
                      {setupData.manualSecret}
                    </code>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={copiedFlag === 'secret' ? Check : Copy}
                      onClick={() => void handleCopy(setupData.manualSecret, 'secret')}
                    >
                      {copiedFlag === 'secret' ? t('twoFa.copied') : t('twoFa.copySecret')}
                    </Button>
                  </div>
                </div>

                <form onSubmit={(e) => void handleConfirm(e)} className="flex flex-wrap items-end gap-2">
                  <Field label={t('twoFa.confirmCodeLabel')} className="flex-1 min-w-[180px]">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="text"
                        dir="ltr"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={8}
                        value={confirmCode}
                        onChange={(e) => setConfirmCode(e.target.value)}
                        placeholder="000000"
                        className="text-center font-mono tracking-widest"
                      />
                    )}
                  </Field>
                  <Button type="submit" loading={submitting} disabled={confirmCode.trim().length < 6}>
                    {t('twoFa.confirmBtn')}
                  </Button>
                </form>
              </div>
            </div>
          </div>
        )}

        {status?.enabled && (
          <div className="space-y-3">
            <div className="text-sm text-ink-muted">
              {t('twoFa.backupRemaining')}:{' '}
              <span className="font-bold text-ink tabular-nums" dir="ltr">
                {status.backupCodesRemaining} / 8
              </span>
            </div>

            <form
              onSubmit={(e) => void handleDisable(e)}
              className="rounded-control border border-border-subtle bg-surface-muted p-4 space-y-3"
            >
              <div className="text-sm font-bold text-danger-ink">{t('twoFa.disableTitle')}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label={t('twoFa.disableCurrentPassword')}>
                  {({ id }) => (
                    <Input
                      id={id}
                      type="password"
                      autoComplete="current-password"
                      value={disablePassword}
                      onChange={(e) => setDisablePassword(e.target.value)}
                    />
                  )}
                </Field>
                <Field label={t('twoFa.disableCodeLabel')}>
                  {({ id }) => (
                    <Input
                      id={id}
                      type="text"
                      dir="ltr"
                      value={disableCode}
                      onChange={(e) => setDisableCode(e.target.value)}
                      placeholder="123456 or XXXX-XXXX"
                      className="font-mono"
                    />
                  )}
                </Field>
              </div>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                loading={submitting}
                disabled={!disablePassword || !disableCode.trim()}
              >
                {t('twoFa.disableBtn')}
              </Button>
            </form>
          </div>
        )}
      </div>
    </Card>
  );
};
