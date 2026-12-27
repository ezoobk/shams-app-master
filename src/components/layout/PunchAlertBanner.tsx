import React, { useEffect, useState } from 'react';
import { Fingerprint, Settings } from 'lucide-react';
import { fetchPunchAlert, type PunchAlert } from '../../api/agentApi';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { fetchServerCapabilities } from '../../api/client';
import { Button } from '../ui/Button';
import { BannerShell, DismissButton } from './TrialStatusBanner';

const CHECK_EVERY_MS = 15 * 60 * 1000;

const REASONS: Record<PunchAlert['reason'], (deviceName: string | null) => string> = {
  not_linked: () => 'لا يوجد وسيط مربوط. اربط كمبيوتر في شبكة جهاز البصمة.',
  agent_offline: () => 'الوسيط غير متصل. تأكد أن الكمبيوتر المثبّت عليه يعمل ومتصل بالإنترنت.',
  device_error: (name) => `الوسيط يعمل لكنه لا يقرأ الجهاز «${name ?? ''}». السبب موضح في إعدادات البصمة.`,
  no_punches: () => 'الوسيط والجهاز يعملان، لكن لم تُسجل أي بصمة. تأكد من الجهاز ومن ساعته.',
};

/** Tells the company admin, on any page, that attendance stopped arriving. */
export const PunchAlertBanner: React.FC<{ onOpenSettings: () => void }> = ({ onOpenSettings }) => {
  const { currentUser } = useAuth();
  const { hasFeature, isLoading } = useSubscription();
  const enabled = currentUser?.role === 'admin' && !isLoading && hasFeature('zkteco');
  const [alert, setAlert] = useState<PunchAlert | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const check = async () => {
      // The desktop app reads its device directly and has no agent.
      if ((await fetchServerCapabilities())?.directZkSync !== false) return;
      const res = await fetchPunchAlert();
      if (active && res.success) setAlert(res.data ?? null);
    };
    void check();
    const timer = setInterval(() => void check(), CHECK_EVERY_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [enabled]);

  if (!enabled || !alert || dismissed) return null;
  const since = new Date(alert.since).toLocaleString('ar-LY', { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <BannerShell
      tone="warning"
      role="alert"
      icon={Fingerprint}
      title={`لم تصل بصمات جديدة منذ ${since}`}
      detail={REASONS[alert.reason](alert.deviceName)}
      actions={
        <>
          <Button size="sm" variant="secondary" icon={Settings} onClick={onOpenSettings}>
            إعدادات البصمة
          </Button>
          <DismissButton onClick={() => setDismissed(true)} />
        </>
      }
    />
  );
};
