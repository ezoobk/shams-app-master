import React, { useEffect, useState } from 'react';
import { Check, MessageCircle, Phone, X } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { formatCurrency } from '../../utils/formatters';
import { whatsappDigits, firstPhoneNumber } from '../../config/publicProfile';
import { OFFER_STATUS_LABELS, type PurchaseOfferView, type PurchaseRequestView } from '../../config/purchaseRequests';
import { decideOffer, fetchRequestOffers } from '../../api/purchaseRequestApi';
import { useConfirm } from '../../context/ConfirmContext';
import { useToast } from '../../context/ToastContext';

interface Props {
  request: PurchaseRequestView;
  canDecide: boolean;
  onClose: () => void;
  onChanged: (updated: PurchaseRequestView) => void;
}

const toneOf = { new: 'info', accepted: 'success', rejected: 'neutral' } as const;

/** Offers received for one request; opening it marks them seen. */
export const OffersModal: React.FC<Props> = ({ request, canDecide, onClose, onChanged }) => {
  const [offers, setOffers] = useState<PurchaseOfferView[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const confirm = useConfirm();
  const toast = useToast();

  useEffect(() => {
    let alive = true;
    void fetchRequestOffers(request.id).then((res) => {
      if (!alive) return;
      if (res.success && res.data) setOffers(res.data);
      else setError(res.error || 'تعذر تحميل العروض.');
    });
    return () => {
      alive = false;
    };
  }, [request.id]);

  const decide = async (offer: PurchaseOfferView, decision: 'accepted' | 'rejected') => {
    if (decision === 'accepted') {
      const ok = await confirm({
        title: 'قبول العرض',
        message: `قبول عرض «${offer.supplierName}» يغلق الطلب ويكتب عليه «تمت الترسية»، ويختفي من الموقع. هل تريد المتابعة؟`,
        confirmLabel: 'قبول وإغلاق الطلب',
        variant: 'primary',
      });
      if (!ok) return;
    }
    setBusy(offer.id);
    const res = await decideOffer(request.id, offer.id, decision);
    setBusy(null);
    if (!res.success || !res.data) {
      toast.error(res.error || 'تعذر الحفظ.');
      return;
    }
    setOffers((list) => (list ?? []).map((o) => (o.id === offer.id ? { ...o, status: decision, isNew: false } : o)));
    onChanged(res.data);
    toast.success(decision === 'accepted' ? 'قُبل العرض وتمت ترسية الطلب.' : 'رُفض العرض.');
  };

  const awarded = request.status === 'awarded';

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={`العروض على «${request.item}»`}
      description={awarded ? 'تمت ترسية هذا الطلب.' : 'وصلت من نموذج صفحة «طلبات شراء». تواصل مع المورّد ثم اقبل العرض المناسب.'}
      footer={
        <Button variant="secondary" onClick={onClose}>
          إغلاق
        </Button>
      }
    >
      {!offers ? (
        <p className="text-sm text-ink-muted" role={error ? 'alert' : 'status'}>
          {error || 'جارٍ التحميل…'}
        </p>
      ) : offers.length === 0 ? (
        <p className="text-sm text-ink-muted">لم يصل أي عرض بعد. قد يتواصل بعض الموردين معك مباشرة على بيانات التواصل.</p>
      ) : (
        <ul className="space-y-3">
          {offers.map((o) => {
            const wa = whatsappDigits(o.supplierPhone);
            const tel = firstPhoneNumber(o.supplierPhone);
            return (
              <li key={o.id} className="rounded-card border border-border-subtle bg-surface-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-ink">
                      {o.supplierName}
                      {o.supplierCompany && <span className="font-normal text-ink-muted"> · {o.supplierCompany}</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      <bdi>{new Date(o.createdAt).toLocaleString('ar-LY', { dateStyle: 'medium', timeStyle: 'short' })}</bdi>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {o.isNew && o.status === 'new' && <Badge tone="brand">جديد</Badge>}
                    {o.status !== 'new' && <Badge tone={toneOf[o.status]}>{OFFER_STATUS_LABELS[o.status]}</Badge>}
                    <span className="text-lg font-bold tabular-nums text-ink">{o.price === null ? 'بدون سعر' : formatCurrency(o.price)}</span>
                  </div>
                </div>
                {o.note && <p className="mt-2 whitespace-pre-line text-sm text-ink">{o.note}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {tel && (
                    <a href={`tel:${tel}`} className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-ink hover:underline">
                      <Phone className="h-4 w-4" aria-hidden /> <bdi dir="ltr">{o.supplierPhone}</bdi>
                    </a>
                  )}
                  {wa && (
                    <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-ink hover:underline">
                      <MessageCircle className="h-4 w-4" aria-hidden /> واتساب
                    </a>
                  )}
                  {canDecide && !awarded && (
                    <span className="ms-auto flex gap-2">
                      {o.status !== 'rejected' && (
                        <Button size="sm" variant="ghost" icon={X} loading={busy === o.id} onClick={() => void decide(o, 'rejected')}>
                          رفض
                        </Button>
                      )}
                      <Button size="sm" icon={Check} loading={busy === o.id} onClick={() => void decide(o, 'accepted')}>
                        قبول
                      </Button>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
};
