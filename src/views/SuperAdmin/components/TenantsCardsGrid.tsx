import React from 'react';
import { ArrowUpCircle, Ban, Blocks, Building2, Cpu, PlayCircle, Users } from 'lucide-react';
import type { AdminTenantSummary } from '../../../api/superAdminApi';
import { TENANT_STATUS_BADGE } from '../constants';

interface TenantsCardsGridProps {
  tenants: AdminTenantSummary[];
  currentTenantId: string | null;
  busyId: string | null;
  onOpenPlanModal: (tenant: AdminTenantSummary) => void;
  onOpenFeaturesModal: (tenant: AdminTenantSummary) => void;
  onActivate: (tenant: AdminTenantSummary) => void;
  onOpenFreezeModal: (tenant: AdminTenantSummary) => void;
}

/** Mobile-first tenant cards view preserving every table column, status badge, and admin action. */
export const TenantsCardsGrid: React.FC<TenantsCardsGridProps> = ({
  tenants,
  currentTenantId,
  busyId,
  onOpenPlanModal,
  onOpenFeaturesModal,
  onActivate,
  onOpenFreezeModal,
}) => {
  if (tenants.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-sm shadow-sm">
        لا توجد شركات مطابقة للبحث أو التصفية.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {tenants.map((t) => {
        const badge = TENANT_STATUS_BADGE[t.status] || TENANT_STATUS_BADGE.trial;
        const isSelfPlatform = Boolean(
          currentTenantId && t.id.toLowerCase() === currentTenantId.toLowerCase(),
        );
        const expiry = t.status === 'trial' ? t.trialEndsAt : t.currentPeriodEnd;

        return (
          <div
            key={t.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between space-y-3"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800 flex-wrap">
                    <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="break-words">{t.name}</span>
                    {isSelfPlatform && (
                      <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full">
                        شركة المنصة
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5 break-all">{t.slug}</div>
                </div>

                <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border shrink-0 ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>

              {t.pendingReceiptsCount > 0 && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 font-bold tabular-nums">
                  {t.pendingReceiptsCount} إيصال معلق للمراجعة
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                <div>
                  <div className="text-[10px] text-slate-500">الباقة</div>
                  <div className="font-bold uppercase text-slate-800 mt-0.5">{t.planCode}</div>
                  <div className="text-[11px] text-slate-500">{t.planNameAr}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">نهاية الفترة</div>
                  <div className="font-mono tabular-nums font-bold text-slate-700 mt-0.5">
                    {expiry ? new Date(expiry).toLocaleDateString('ar-LY') : 'مفتوح'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-bold text-slate-700">
                <div className="flex items-center gap-1.5 bg-slate-50 rounded-xl px-2.5 py-2 border border-slate-100 tabular-nums">
                  <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>المقاعد:</span>
                  <span className="font-mono">{t.activeUsersCount} / {t.maxUsers === null ? '∞' : t.maxUsers}</span>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-50 rounded-xl px-2.5 py-2 border border-slate-100 tabular-nums">
                  <Cpu className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>الوكلاء:</span>
                  <span className="font-mono">{t.connectedAgentsCount}/{t.agentsCount}</span>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2 flex-wrap">
              <button
                type="button"
                disabled={busyId === t.id}
                onClick={() => onOpenPlanModal(t)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold cursor-pointer"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                <span>الباقة</span>
              </button>
              <button
                type="button"
                disabled={busyId === t.id}
                onClick={() => onOpenFeaturesModal(t)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 text-xs font-bold cursor-pointer"
              >
                <Blocks className="w-3.5 h-3.5" />
                <span>الوحدات</span>
              </button>
              {t.status === 'suspended' || t.status === 'cancelled' ? (
                <button
                  type="button"
                  disabled={busyId === t.id}
                  onClick={() => onActivate(t)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold cursor-pointer"
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  <span>تفعيل</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyId === t.id || isSelfPlatform}
                  title={isSelfPlatform ? 'محمي: لا يمكن تجميد شركة مدير المنصة' : 'تجميد حساب الشركة'}
                  onClick={() => onOpenFreezeModal(t)}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                    isSelfPlatform
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>تجميد</span>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
