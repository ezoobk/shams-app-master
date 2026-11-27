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
    return (
      <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
        {t('twoFa.superAdminUnsupported')}
      </div>
    );
  }

  return (
    <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">{t('twoFa.title')}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('twoFa.subtitle')}</p>
          </div>
        </div>

        {loading || !status ? (
          <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
        ) : (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              status.enabled
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {status.enabled ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
            {status.enabled ? t('twoFa.statusEnabled') : t('twoFa.statusDisabled')}
          </span>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs font-bold ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {backupCodes && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-amber-900">{t('twoFa.backupCodesTitle')}</div>
              <div className="text-xs text-amber-800 mt-0.5">{t('twoFa.backupCodesWarning')}</div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(backupCodes.join('\n'), 'backup')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
            >
              {copiedFlag === 'backup' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedFlag === 'backup' ? t('twoFa.copied') : t('twoFa.copyAllBackupCodes')}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" dir="ltr">
            {backupCodes.map((code) => (
              <div
                key={code}
                className="rounded-lg border border-amber-200 bg-white py-1.5 px-2 text-center font-mono text-xs font-bold text-slate-800"
              >
                {code}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setBackupCodes(null)}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100"
          >
            {t('twoFa.doneBtn')}
          </button>
        </div>
      )}

      {!status?.enabled && !setupData && (
        <div>
          <button
            type="button"
            disabled={submitting || loading}
            onClick={() => void handleStartSetup()}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            {t('twoFa.setupBtn')}
          </button>
        </div>
      )}

      {setupData && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
          <div className="text-xs font-bold text-slate-700">{t('twoFa.scanQrHint')}</div>
          <div className="flex flex-col sm:flex-row items-center gap-5">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="TOTP QR"
                className="h-44 w-44 rounded-lg border border-slate-300 bg-white p-1.5 shadow-xs"
              />
            )}
            <div className="flex-1 w-full space-y-3">
              <div>
                <div className="text-xs font-bold text-slate-600 mb-1">{t('twoFa.manualSecretLabel')}</div>
                <div className="flex items-center gap-2">
                  <code
                    dir="ltr"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold text-slate-800 break-all select-all"
                  >
                    {setupData.manualSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopy(setupData.manualSecret, 'secret')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 shrink-0"
                  >
                    {copiedFlag === 'secret' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedFlag === 'secret' ? t('twoFa.copied') : t('twoFa.copySecret')}
                  </button>
                </div>
              </div>

              <form onSubmit={(e) => void handleConfirm(e)} className="flex flex-wrap items-end gap-2">
                <label className="flex flex-1 min-w-[180px] flex-col gap-1 text-xs font-bold text-slate-700">
                  {t('twoFa.confirmCodeLabel')}
                  <input
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={8}
                    value={confirmCode}
                    onChange={(e) => setConfirmCode(e.target.value)}
                    placeholder="000000"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-center font-mono text-sm tracking-widest outline-none focus:border-indigo-500"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting || confirmCode.trim().length < 6}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t('twoFa.confirmBtn')}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {status?.enabled && (
        <div className="space-y-3 pt-1">
          <div className="text-xs font-bold text-slate-600">
            {t('twoFa.backupRemaining')}:{' '}
            <span className="font-mono text-indigo-700">{status.backupCodesRemaining} / 8</span>
          </div>

          <form
            onSubmit={(e) => void handleDisable(e)}
            className="rounded-xl border border-red-200 bg-red-50/40 p-4 space-y-3"
          >
            <div className="text-xs font-bold text-red-900">{t('twoFa.disableTitle')}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                {t('twoFa.disableCurrentPassword')}
                <input
                  type="password"
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                {t('twoFa.disableCodeLabel')}
                <input
                  type="text"
                  dir="ltr"
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                  placeholder="123456 or XXXX-XXXX"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-left font-mono text-sm outline-none focus:border-red-400"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting || !disablePassword || !disableCode.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t('twoFa.disableBtn')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
