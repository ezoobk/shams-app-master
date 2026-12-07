-- Payments recorded against invoices that carried only the party's name were saved without party_id,
-- so they were missing from account statements. Link them to the party when exactly one party in the
-- same tenant has that name.

UPDATE public.payments p
SET party_id = c.id
FROM public.customers c
WHERE p.party_type = 'customer'
  AND p.party_id IS NULL
  AND c.tenant_id = p.tenant_id
  AND btrim(c.name) = btrim(p.party_name)
  AND (SELECT count(*) FROM public.customers c2 WHERE c2.tenant_id = p.tenant_id AND btrim(c2.name) = btrim(p.party_name)) = 1;

UPDATE public.payments p
SET party_id = s.id
FROM public.suppliers s
WHERE p.party_type = 'supplier'
  AND p.party_id IS NULL
  AND s.tenant_id = p.tenant_id
  AND btrim(s.name) = btrim(p.party_name)
  AND (SELECT count(*) FROM public.suppliers s2 WHERE s2.tenant_id = p.tenant_id AND btrim(s2.name) = btrim(p.party_name)) = 1;
