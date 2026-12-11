import React from 'react';
import type { VoucherRecordView } from '../../../api/superAdminApi';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';

interface VouchersCardsGridProps {
  vouchers: VoucherRecordView[];
}

/** Mobile-first vouchers history cards view preserving code prefix, plan, status, beneficiary tenant, and creation date. */
export const VouchersCardsGrid: React.FC<VouchersCardsGridProps> = ({ vouchers }) => {
  if (vouchers.length === 0) {
    return <Card className="text-center text-ink-muted text-sm">لا توجد قسائم مسجلة حتى الآن.</Card>;
  }

  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {vouchers.map((v) => (
        <li key={v.id}>
          <Card as="article" className="h-full space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono font-bold text-ink text-sm">
                  <bdi>{v.codePrefix}••••</bdi>
                </p>
                <p className="text-xs text-ink mt-0.5 tabular-nums">
                  <span className="font-bold uppercase">{v.planCode}</span> ({v.durationDays} يوم)
                </p>
              </div>
              {v.isRedeemed ? (
                <Badge className="shrink-0">مستخدمة</Badge>
              ) : (
                <Badge tone="success" className="shrink-0">
                  متاحة للتفعيل
                </Badge>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-2 text-xs bg-surface-muted rounded-control p-2.5">
              <div>
                <dt className="text-xs text-ink-muted">الشركة المستفيدة</dt>
                <dd className="font-bold text-ink mt-0.5 break-words">
                  {v.redeemedTenantName ? `${v.redeemedTenantName} (${v.redeemedTenantSlug})` : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">تاريخ الإنشاء</dt>
                <dd className="tabular-nums text-ink mt-0.5">{new Date(v.createdAt).toLocaleDateString('ar-LY')}</dd>
              </div>
            </dl>
          </Card>
        </li>
      ))}
    </ul>
  );
};
