-- Receipts and payments recorded on a customer's or supplier's account (not tied to one invoice) now always
-- settle that party's open invoices, oldest first, and any credit left settles invoices saved later.
-- Before this, such a voucher could stay unallocated: the account statement showed the party as settled
-- while the invoices archive still listed the invoices as unpaid. This migration settles them once.

SELECT set_config('app.is_super_admin', 'true', true);

UPDATE public.payments
SET auto_apply_credit = true
WHERE auto_apply_credit = false
  AND party_type IN ('customer', 'supplier')
  AND party_id IS NOT NULL
  AND invoice_id IS NULL
  AND purchase_invoice_id IS NULL;

DO $$
DECLARE
  party RECORD;
  credit RECORD;
  doc RECORD;
  credit_left NUMERIC(14,3);
  doc_left NUMERIC(14,3);
  share NUMERIC(14,3);
BEGIN
  FOR party IN
    SELECT DISTINCT p.tenant_id, p.party_type, p.party_id,
           COALESCE(c.name, s.name, p.party_name) AS name
    FROM public.payments p
    LEFT JOIN public.customers c ON p.party_type = 'customer' AND c.tenant_id = p.tenant_id AND c.id = p.party_id
    LEFT JOIN public.suppliers s ON p.party_type = 'supplier' AND s.tenant_id = p.tenant_id AND s.id = p.party_id
    WHERE p.auto_apply_credit AND p.party_id IS NOT NULL
  LOOP
    FOR credit IN
      SELECT p.id,
             p.amount - COALESCE((SELECT SUM(a.amount) FROM public.payment_allocations a
                                  WHERE a.tenant_id = p.tenant_id AND a.payment_id = p.id), 0) AS free
      FROM public.payments p
      WHERE p.tenant_id = party.tenant_id AND p.party_type = party.party_type AND p.auto_apply_credit
        AND (p.party_id = party.party_id OR (p.party_id IS NULL AND btrim(p.party_name) = btrim(party.name)))
      ORDER BY p.date, p.created_at, p.id
    LOOP
      credit_left := credit.free;
      CONTINUE WHEN credit_left <= 0.0005;
      IF party.party_type = 'customer' THEN
        FOR doc IN
          SELECT id, net_total - paid_amount AS open_amount FROM public.invoices
          WHERE tenant_id = party.tenant_id AND type = 'نهائية'
            AND (customer_id = party.party_id OR (customer_id IS NULL AND btrim(customer_name) = btrim(party.name)))
            AND net_total - paid_amount > 0.0005
          ORDER BY date NULLS LAST, created_at, id
        LOOP
          EXIT WHEN credit_left <= 0.0005;
          SELECT net_total - paid_amount INTO doc_left FROM public.invoices
          WHERE tenant_id = party.tenant_id AND id = doc.id;
          CONTINUE WHEN doc_left <= 0.0005;
          share := LEAST(doc_left, credit_left);
          INSERT INTO public.payment_allocations (tenant_id, payment_id, invoice_id, purchase_invoice_id, amount)
          VALUES (party.tenant_id, credit.id, doc.id, NULL, share)
          ON CONFLICT (tenant_id, payment_id, COALESCE(invoice_id, ''), COALESCE(purchase_invoice_id, ''))
          DO UPDATE SET amount = public.payment_allocations.amount + EXCLUDED.amount;
          credit_left := credit_left - share;
        END LOOP;
      ELSE
        FOR doc IN
          SELECT id FROM public.purchase_invoices
          WHERE tenant_id = party.tenant_id AND COALESCE(status, 'completed') <> 'draft'
            AND (supplier_id = party.party_id OR (supplier_id IS NULL AND btrim(supplier_name) = btrim(party.name)))
            AND net_total - paid_amount > 0.0005
          ORDER BY date NULLS LAST, created_at, id
        LOOP
          EXIT WHEN credit_left <= 0.0005;
          SELECT net_total - paid_amount INTO doc_left FROM public.purchase_invoices
          WHERE tenant_id = party.tenant_id AND id = doc.id;
          CONTINUE WHEN doc_left <= 0.0005;
          share := LEAST(doc_left, credit_left);
          INSERT INTO public.payment_allocations (tenant_id, payment_id, invoice_id, purchase_invoice_id, amount)
          VALUES (party.tenant_id, credit.id, NULL, doc.id, share)
          ON CONFLICT (tenant_id, payment_id, COALESCE(invoice_id, ''), COALESCE(purchase_invoice_id, ''))
          DO UPDATE SET amount = public.payment_allocations.amount + EXCLUDED.amount;
          credit_left := credit_left - share;
        END LOOP;
      END IF;
    END LOOP;
  END LOOP;
END $$;
