import React from 'react';
import { ArrowUpCircle, Ban, BadgePercent, Blocks, Building2, Cpu, PlayCircle, Users } from 'lucide-react';
import type { AdminTenantSummary } from '../../../api/superAdminApi';
import { isPlatformTenant, TENANT_STATUS_BADGE } from '../constants';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';

interface TenantsCardsGridProps {
  tenants: AdminTenantSummary[];
  currentTenantId: string | null;
  busyId: string | null;
  onOpenPlanModal: (tenant: AdminTenantSummary) => void;
  onOpenFeaturesModal: (tenant: AdminTenantSummary) => void;
  onOpenPricingModal: (tenant: AdminTenantSummary) => void;
  onActivate: (tenant: AdminTenantSummary) => void;
  onOpenFreezeModal: (tenant: AdminTenantSummary) => void;
}

export const TenantStatusBadge: React.FC<{ tenant: AdminTenantSummary; className?: string }> = ({
  tenant,
  className,
}) => {
  const badge = TENANT_STATUS_BADGE[tenant.status] || TENANT_STATUS_BADGE.trial;
  return (
    <Badge tone={badge.tone} className={className}>
      {badge.label}
    </Badge>
  );
};

/** Plan, modules and activate/freeze buttons for one tenant. */
export const TenantActionButtons: React.FC<
  Omit<TenantsCardsGridProps, 'tenants'> & { tenant: AdminTenantSummary; className?: string }
> = ({
  tenant: t,
  currentTenantId,
  busyId,
  onOpenPlanModal,
  onOpenFeaturesModal,
  onOpenPricingModal,
  onActivate,
  onOpenFreezeModal,
  className = '',
}) => {
  const isSelfPlatform = isPlatformTenant(t, currentTenantId);
  const busy = busyId === t.id;
  return (
    <div className={`flex items-center gap-2 flex-wrap ${className}`}>
      <Button size="sm" variant="secondary" icon={ArrowUpCircle} disabled={busy} onClick={() => onOpenPlanModal(t)}>
        الباقة
      </Button>
      <Button size="sm" variant="secondary" icon={Blocks} disabled={busy} onClick={() => onOpenFeaturesModal(t)}>
        النشاط والوحدات
      </Button>
      <Button
        size="sm"
        variant={t.customPrices && Object.keys(t.customPrices).length > 0 ? 'soft' : 'secondary'}
        icon={BadgePercent}
        disabled={busy}
        title="سعر خاص لهذه الشركة"
        onClick={() => onOpenPricingModal(t)}
      >
        السعر
      </Button>
      {t.status === 'suspended' || t.status === 'cancelled' ? (
        <Button size="sm" variant="soft" icon={PlayCircle} disabled={busy} onClick={() => onActivate(t)}>
          تفعيل
        </Button>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          icon={Ban}
          className={isSelfPlatform ? undefined : 'text-danger-ink'}
          disabled={busy || isSelfPlatform}
          title={isSelfPlatform ? 'محمي: لا يمكن تجميد شركة مدير المنصة' : 'تجميد حساب الشركة'}
          onClick={() => onOpenFreezeModal(t)}
        >
          تجميد
        </Button>
      )}
    </div>
  );
};

/** Mobile-first tenant cards view preserving every table column, status badge, and admin action. */
export const TenantsCardsGrid: React.FC<TenantsCardsGridProps> = ({ tenants, ...actions }) => {
  if (tenants.length === 0) {
    return <Card className="text-center text-ink-muted text-sm">لا توجد شركات مطابقة للبحث أو التصفية.</Card>;
  }

  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {tenants.map((t) => {
        const expiry = t.status === 'trial' ? t.trialEndsAt : t.currentPeriodEnd;
        return (
          <li key={t.id}>
            <Card as="article" className="h-full flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-1.5 font-bold text-ink flex-wrap">
                      <Building2 className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
                      <span className="break-words">{t.name}</span>
                      {isPlatformTenant(t, actions.currentTenantId) && <Badge tone="brand">شركة المنصة</Badge>}
                    </h3>
                    <p className="text-xs text-ink-muted font-mono mt-0.5 break-all">
                      <bdi>{t.slug}</bdi>
                    </p>
                    {t.contactPhone && (
                      <a href={`tel:${t.contactPhone}`} dir="ltr" className="text-xs font-mono text-brand-ink hover:underline">
                        {t.contactPhone}
                      </a>
                    )}
                  </div>
                  <TenantStatusBadge tenant={t} className="shrink-0" />
                </div>

                {t.pendingReceiptsCount > 0 && (
                  <p className="text-xs text-warning-ink bg-warning-soft rounded-control px-2.5 py-1 font-bold tabular-nums">
                    {t.pendingReceiptsCount} إيصال معلق للمراجعة
                  </p>
                )}

                <dl className="grid grid-cols-2 gap-2 text-xs bg-surface-muted rounded-control p-2.5">
                  <div>
                    <dt className="text-xs text-ink-muted">الباقة</dt>
                    <dd className="font-bold uppercase text-ink mt-0.5">{t.planCode}</dd>
                    <dd className="text-xs text-ink-muted">{t.planNameAr}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">نهاية الفترة</dt>
                    <dd className="tabular-nums font-bold text-ink mt-0.5">
                      {expiry ? new Date(expiry).toLocaleDateString('ar-LY') : 'مفتوح'}
                    </dd>
                  </div>
                </dl>

                <dl className="grid grid-cols-2 gap-2 text-xs font-bold text-ink">
                  <div className="flex items-center gap-1.5 bg-surface-muted rounded-control px-2.5 py-2 tabular-nums">
                    <Users className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                    <dt>المقاعد:</dt>
                    <dd>
                      {t.activeUsersCount} / {t.maxUsers === null ? '∞' : t.maxUsers}
                    </dd>
                  </div>
                  <div className="flex items-center gap-1.5 bg-surface-muted rounded-control px-2.5 py-2 tabular-nums">
                    <Cpu className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                    <dt>الوكلاء:</dt>
                    <dd>
                      {t.connectedAgentsCount}/{t.agentsCount}
                    </dd>
                  </div>
                </dl>
              </div>

              <TenantActionButtons tenant={t} {...actions} className="pt-2 border-t border-border-subtle justify-end" />
            </Card>
          </li>
        );
      })}
    </ul>
  );
};
