import React from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import type { AdminAgentDeviceView } from '../../../api/superAdminApi';

interface AgentsCardsGridProps {
  agents: AdminAgentDeviceView[];
}

/** Mobile-first biometric agents cards view preserving tenant, IP/serial, key prefix, connectivity status, heartbeat, and sync info. */
export const AgentsCardsGrid: React.FC<AgentsCardsGridProps> = ({ agents }) => {
  if (agents.length === 0) {
    return (
      <div className="p-8 text-center text-slate-500 text-sm">
        لا توجد أجهزة بصمة مسجلة حالياً في المنصة.
      </div>
    );
  }

  return (
    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {agents.map((a) => (
        <div key={a.id} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold text-slate-800 text-sm break-words">{a.tenantName}</div>
              <div className="text-xs text-slate-500 font-mono break-all">{a.tenantSlug}</div>
            </div>
            <div className="shrink-0">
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
            </div>
          </div>

          <div className="rounded-xl bg-white p-2.5 border border-slate-200/70 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-800">{a.name}</span>
              <span className="font-mono text-[11px] text-slate-600">{a.apiKeyPrefix}•••</span>
            </div>
            <div className="text-slate-500 font-mono tabular-nums break-all">
              {a.deviceIp || '—'} {a.serialNumber ? `• ${a.serialNumber}` : ''}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-white p-2 border border-slate-100">
              <div className="text-[10px] text-slate-500">آخر نبضة</div>
              <div className="text-slate-700 font-mono tabular-nums mt-0.5">
                {a.lastHeartbeatAt ? new Date(a.lastHeartbeatAt).toLocaleString('ar-LY') : 'لم يتصل بعد'}
              </div>
            </div>
            <div className="rounded-lg bg-white p-2 border border-slate-100">
              <div className="text-[10px] text-slate-500">آخر مزامنة</div>
              <div className="text-slate-700 font-mono tabular-nums mt-0.5">
                {a.lastSyncAt
                  ? `${new Date(a.lastSyncAt).toLocaleString('ar-LY')} (${a.lastSyncCount} حركة)`
                  : '—'}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
