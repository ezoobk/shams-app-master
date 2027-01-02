import { useState, type ReactNode } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { Invoice } from '../types';
import { ConvertToFinalModal } from '../InvoiceEditor/components/ConvertToFinalModal';
import { isFullyConverted } from '../InvoiceEditor/utils/proformaConversion';

/** Row button that turns a saved proforma into a final invoice; `fallback` (or nothing) for any other invoice. */
export function ConvertProformaButton({
  invoice,
  canCreate,
  fallback = null,
}: {
  invoice: Invoice;
  canCreate: boolean;
  fallback?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const convertible = invoice.type === 'مبدئية' && !invoice.isDraft && (invoice.items || []).length > 0;
  if (!canCreate || !convertible || isFullyConverted(invoice)) return fallback;
  return (
    <>
      <Button variant="soft" size="sm" icon={ArrowLeftRight} onClick={() => setOpen(true)}>
        تحويل إلى نهائية
      </Button>
      {open && (
        <ConvertToFinalModal proforma={invoice} onClose={() => setOpen(false)} onConverted={() => setOpen(false)} />
      )}
    </>
  );
}
