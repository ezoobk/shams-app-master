import React from 'react';
import { Server, Database, HardDrive, Activity, Cpu, Wifi, WifiOff } from 'lucide-react';
import type {
  AdminAgentDeviceView,
  PlatformSystemHealthView,
} from '../../api/superAdminApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { SuperAdminViewModeToggle } from './components/SuperAdminViewModeToggle';
import { AgentsCardsGrid } from './components/AgentsCardsGrid';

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
  return (
    <div className="space-y-5">
      {health && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-2">
              <span>زمن استجابة القاعدة</span>
              <Database className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-black text-slate-800">{health.dbLatencyMs} ms</div>
            <div className="text-[11px] text-slate-500 mt-1">
              Pool: {health.pool.totalCount} إجمالي • {health.pool.idleCount} خامل • {health.pool.waitingCount} انتظار
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-2">
              <span>التخزين الكائني والتشغيل</span>
              <HardDrive className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-slate-800 uppercase">{health.storageDriver}</div>
            <div className="text-[11px] text-slate-500 mt-1">
              مدة التشغيل: {formatUptime(health.uptimeSeconds)}
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-2">
              <span>ذاكرة الخادم (Node.js)</span>
              <Server className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-black text-slate-800">{health.memoryMb.heapUsed} MB</div>
            <div className="text-[11px] text-slate-500 mt-1">
              Heap: {health.memoryMb.heapUsed}/{health.memoryMb.heapTotal} MB • RSS: {health.memoryMb.rss} MB
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-2">
              <span>ملخص وكلاء البصمة والشركات</span>
              <Activity className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-black text-slate-800">
              {health.agentsSummary.connected} / {health.agentsSummary.active} متصل
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              شركات: {health.totalTenants} (نشطة {health.tenantsByStatus.active || 0}، تجريبية {health.tenantsByStatus.trial || 0})
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-slate-700 shrink-0" />
            <h3 className="font-black text-slate-800 text-base">مراقبة وكلاء البصمة السحابيين عبر المنصة</h3>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-bold bg-slate-100 text-slate-700 px-3 py-1 rounded-full tabular-nums">
              {agents.length} جهاز مسجل
            </span>
            <SuperAdminViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
          </div>
        </div>

        {viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="py-3 px-4">الشركة</th>
                  <th className="py-3 px-3">الجهاز / IP</th>
                  <th className="py-3 px-3">بادئة المفتاح</th>
                  <th className="py-3 px-3">حالة الاتصال</th>
                  <th className="py-3 px-3">آخر نبضة</th>
                  <th className="py-3 px-4">آخر مزامنة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {agents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                      لا توجد أجهزة بصمة مسجلة حالياً في المنصة.
                    </td>
                  </tr>
                ) : (
                  agents.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{a.tenantName}</div>
                        <div className="text-xs text-slate-500 font-mono">{a.tenantSlug}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-800">{a.name}</div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {a.deviceIp || '—'} {a.serialNumber ? `• ${a.serialNumber}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700">{a.apiKeyPrefix}•••</td>
                      <td className="py-3 px-3">
                        {a.status === 'revoked' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">ملغى</span>
                        ) : a.isConnected ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Wifi className="w-3 h-3" /> متصل
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <WifiOff className="w-3 h-3" /> منقطع
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 tabular-nums">
                        {a.lastHeartbeatAt ? new Date(a.lastHeartbeatAt).toLocaleString('ar-LY') : 'لم يتصل بعد'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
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
      </div>
    </div>
  );
};
