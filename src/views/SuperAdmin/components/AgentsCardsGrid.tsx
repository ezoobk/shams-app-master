import React from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import type { AdminAgentDeviceView } from '../../../api/superAdminApi';
import { Badge } from '../../../components/ui/Badge';

interface AgentsCardsGridProps {
  agents: AdminAgentDeviceView[];
}

/** Connection state of a biometric agent: revoked, connected or offline. */
export const AgentStatusBadge: React.FC<{ agent: AdminAgentDeviceView }> = ({ agent }) =>
  agent.status === 'revoked' ? (
    <Badge tone="danger">ملغى</Badge>
  ) : agent.isConnected ? (
    <Badge tone="success">
      <Wifi className="w-3 h-3" aria-hidden="true" /> متصل
    </Badge>
  ) : (
    <Badge tone="warning">
      <WifiOff className="w-3 h-3" aria-hidden="true" /> منقطع
    </Badge>
  );

/** Mobile-first biometric agents cards view preserving tenant, IP/serial, key prefix, connectivity status, heartbeat, and sync info. */
export const AgentsCardsGrid: React.FC<AgentsCardsGridProps> = ({ agents }) => {
  if (agents.length === 0) {
    return <p className="p-8 text-center text-ink-muted text-sm">لا توجد أجهزة بصمة مسجلة حالياً في المنصة.</p>;
  }

  return (
    <ul className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {agents.map((a) => (
        <li key={a.id} className="rounded-card border border-border-subtle bg-surface-muted p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-bold text-ink text-sm break-words">{a.tenantName}</p>
              <p className="text-xs text-ink-muted font-mono break-all">
                <bdi>{a.tenantSlug}</bdi>
              </p>
            </div>
            <div className="shrink-0">
              <AgentStatusBadge agent={a} />
            </div>
          </div>

          <div className="rounded-control bg-surface-card p-2.5 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-ink">{a.name}</span>
              <bdi className="font-mono text-xs text-ink-muted">{a.apiKeyPrefix}•••</bdi>
            </div>
            <p className="text-ink-muted font-mono tabular-nums break-all" dir="ltr">
              {a.deviceIp || '—'} {a.serialNumber ? `• ${a.serialNumber}` : ''}
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-control bg-surface-card p-2">
              <dt className="text-xs text-ink-muted">آخر نبضة</dt>
              <dd className="text-ink tabular-nums mt-0.5">
                {a.lastHeartbeatAt ? new Date(a.lastHeartbeatAt).toLocaleString('ar-LY') : 'لم يتصل بعد'}
              </dd>
            </div>
            <div className="rounded-control bg-surface-card p-2">
              <dt className="text-xs text-ink-muted">آخر مزامنة</dt>
              <dd className="text-ink tabular-nums mt-0.5">
                {a.lastSyncAt ? `${new Date(a.lastSyncAt).toLocaleString('ar-LY')} (${a.lastSyncCount} حركة)` : '—'}
              </dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
};
