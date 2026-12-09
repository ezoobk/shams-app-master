import React from 'react';
import { Server, Database, HardDrive, Activity, Cpu } from 'lucide-react';
import type { AdminAgentDeviceView, PlatformSystemHealthView } from '../../api/superAdminApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { SuperAdminViewModeToggle } from './components/SuperAdminViewModeToggle';
import { AgentsCardsGrid, AgentStatusBadge } from './components/AgentsCardsGrid';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';

interface AgentsAndHealthTabProps {
  health: PlatformSystemHealthView | null;
  agents: AdminAgentDeviceView[];
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) return `${days}ي ${hours}س ${mins}د`;
  if (hours > 0) return `${hours}س ${mins}د`;
  return `${mins}د ${totalSeconds % 60}ث`;
}

export const AgentsAndHealthTab: React.FC<AgentsAndHealthTabProps> = ({
  health,
  agents,
  viewMode,
  onViewModeChange,
}) => {
  const stat = (label: string, Icon: typeof Database, value: React.ReactNode, detail: React.ReactNode) => (
    <Card as="article">
      <div className="flex items-center justify-between text-xs font-bold text-ink-muted mb-2">
        <h3>{label}</h3>
        <Icon className="w-4 h-4 text-brand-ink" aria-hidden="true" />
      </div>
      <p className="text-2xl font-bold text-ink tabular-nums">{value}</p>
      <p className="text-xs text-ink-muted mt-1">{detail}</p>
    </Card>
  );

  return (
    <div className="space-y-5">
      {health && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stat(
            'زمن استجابة القاعدة',
            Database,
            <bdi>{health.dbLatencyMs} ms</bdi>,
            <>
              Pool: {health.pool.totalCount} إجمالي • {health.pool.idleCount} خامل • {health.pool.waitingCount} انتظار
            </>,
          )}
          {stat(
            'التخزين الكائني والتشغيل',
            HardDrive,
            <span className="uppercase">{health.storageDriver}</span>,
            <>مدة التشغيل: {formatUptime(health.uptimeSeconds)}</>,
          )}
          {stat(
            'ذاكرة الخادم (Node.js)',
            Server,
            <bdi>{health.memoryMb.heapUsed} MB</bdi>,
            <>
              Heap: {health.memoryMb.heapUsed}/{health.memoryMb.heapTotal} MB • RSS: {health.memoryMb.rss} MB
            </>,
          )}
          {stat(
            'ملخص وكلاء البصمة والشركات',
            Activity,
            <>
              {health.agentsSummary.connected} / {health.agentsSummary.active} متصل
            </>,
            <>
              شركات: {health.totalTenants} (نشطة {health.tenantsByStatus.active || 0}، تجريبية{' '}
              {health.tenantsByStatus.trial || 0})
            </>,
          )}
        </div>
      )}

      <Card flush>
        <div className="px-4 sm:px-5 py-4 border-b border-border-subtle flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-ink-muted shrink-0" aria-hidden="true" />
            <h2 className="font-bold text-ink text-base">مراقبة وكلاء البصمة السحابيين عبر المنصة</h2>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <Badge>{agents.length} جهاز مسجل</Badge>
            <SuperAdminViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
          </div>
        </div>

        {viewMode === 'table' ? (
          <div className="relative overflow-x-auto">
            <table className="w-full text-start text-sm min-w-[52rem]">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-muted text-xs text-ink-muted">
                  <th className="py-3 px-4 text-start">الشركة</th>
                  <th className="py-3 px-3 text-start">الجهاز / IP</th>
                  <th className="py-3 px-3 text-start">بادئة المفتاح</th>
                  <th className="py-3 px-3 text-start">حالة الاتصال</th>
                  <th className="py-3 px-3 text-start">آخر نبضة</th>
                  <th className="py-3 px-4 text-start">آخر مزامنة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {agents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-ink-muted text-sm">
                      لا توجد أجهزة بصمة مسجلة حالياً في المنصة.
                    </td>
                  </tr>
                ) : (
                  agents.map((a) => (
                    <tr key={a.id} className="hover:bg-surface-muted/50">
                      <td className="py-3 px-4">
                        <p className="font-bold text-ink">{a.tenantName}</p>
                        <p className="text-xs text-ink-muted font-mono">
                          <bdi>{a.tenantSlug}</bdi>
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-ink">{a.name}</p>
                        <p className="text-xs text-ink-muted font-mono tabular-nums">
                          <bdi>
                            {a.deviceIp || '—'} {a.serialNumber ? `• ${a.serialNumber}` : ''}
                          </bdi>
                        </p>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-ink">
                        <bdi>{a.apiKeyPrefix}•••</bdi>
                      </td>
                      <td className="py-3 px-3">
                        <AgentStatusBadge agent={a} />
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-muted tabular-nums">
                        {a.lastHeartbeatAt ? new Date(a.lastHeartbeatAt).toLocaleString('ar-LY') : 'لم يتصل بعد'}
                      </td>
                      <td className="py-3 px-4 text-xs text-ink-muted tabular-nums">
                        {a.lastSyncAt
                          ? `${new Date(a.lastSyncAt).toLocaleString('ar-LY')} (${a.lastSyncCount} حركة)`
                          : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <AgentsCardsGrid agents={agents} />
        )}
      </Card>
    </div>
  );
};
