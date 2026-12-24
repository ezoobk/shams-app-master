import React, { useCallback, useEffect, useState } from 'react';
import { Fingerprint, RefreshCw } from 'lucide-react';
import { fetchFingerprintSetup, type FingerprintSetupData } from '../../../api/agentApi';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { PageHeader } from '../../../components/ui/PageHeader';
import { useSubscription } from '../../../context/SubscriptionContext';
import { useToast } from '../../../context/ToastContext';
import { AgentCard, type PairingCode } from './components/AgentCard';
import { DevicesCard } from './components/DevicesCard';

const REFRESH_MS = 30_000;
const REFRESH_WAITING_MS = 4_000;

/** Where the company admin links the agent on a company PC and adds the fingerprint devices it reads. */
export const FingerprintSetup: React.FC = () => {
  const { hasFeature, isLoading } = useSubscription();
  const toast = useToast();
  const allowed = hasFeature('zkteco');
  const [setup, setSetup] = useState<FingerprintSetupData | null>(null);
  const [error, setError] = useState('');
  // The agent there was when the code was made: a different one means the code was used.
  const [pairing, setPairing] = useState<(PairingCode & { previousAgentId: string | null }) | null>(null);

  const load = useCallback(async () => {
    const res = await fetchFingerprintSetup();
    if (res.success && res.data) {
      setSetup(res.data);
      setError('');
    } else setError(res.error || 'تعذر تحميل إعدادات البصمة.');
  }, []);

  const agent = setup?.agent ?? null;
  const waiting =
    pairing !== null ||
    (agent !== null && agent.lastHeartbeatAt === null) ||
    Boolean(
      setup?.devices.some(
        (d) => (d.command && !d.command.doneAt) || (agent?.isConnected && !d.lastOkAt && !d.lastErrorCode),
      ),
    );

  useEffect(() => {
    if (!allowed) return;
    void load();
    const timer = setInterval(() => void load(), waiting ? REFRESH_WAITING_MS : REFRESH_MS);
    return () => clearInterval(timer);
  }, [allowed, load, waiting]);

  useEffect(() => {
    if (pairing && agent && agent.id !== pairing.previousAgentId) {
      setPairing(null);
      toast.success(`تم ربط الوسيط على ${agent.hostName || 'الكمبيوتر'}`);
    } else if (pairing && Date.parse(pairing.expiresAt) < Date.now()) setPairing(null);
  }, [pairing, agent, setup, toast]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title="إعدادات البصمة" subtitle="ربط أجهزة البصمة في شركتك بضُحى" icon={Fingerprint} />
      {!isLoading && !allowed ? (
        <EmptyState icon={Fingerprint} title="أجهزة البصمة غير متاحة في باقتك الحالية" description="يمكنك تغيير الباقة من صفحة الاشتراك." />
      ) : (
        <>
          {error && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger-ink">
              {error}
              <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => void load()}>
                إعادة المحاولة
              </Button>
            </div>
          )}
          {setup && (
            <>
              <AgentCard
                key={agent?.id ?? 'none'}
                setup={setup}
                pairing={pairing}
                onPairingChange={(next) => setPairing(next && { ...next, previousAgentId: agent?.id ?? null })}
                onChanged={() => void load()}
              />
              <DevicesCard devices={setup.devices} agent={agent} onChanged={() => void load()} />
            </>
          )}
        </>
      )}
    </div>
  );
};
