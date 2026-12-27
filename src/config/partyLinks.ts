import type { ApiResult } from '../api/client';
import { findDuplicateParty, findSimilarParties } from './partyNames';

/** The customer or supplier the server tied a saved invoice to (server/services/partyDocumentLink.ts). */
interface PartyLink {
  documentId: string;
  partyId: string;
  partyName: string;
  created: boolean;
}

type PartyKind = 'customer' | 'supplier';
/** A sales or purchase invoice, as far as its party is concerned. */
interface PartyDocument {
  id?: string | number;
  type?: string;
  customerId?: string;
  customerName?: string;
  supplierId?: string;
  supplierName?: string;
}

const linkFor = (doc: PartyDocument, result: ApiResult): PartyLink | undefined =>
  (result.data as { partyLinks?: PartyLink[] } | undefined)?.partyLinks?.find((l) => l.documentId === String(doc.id));

/** The invoice as the server stored it: with its party's id. */
export function withPartyLink<T extends PartyDocument>(kind: PartyKind, doc: T, result: ApiResult): T {
  const link = linkFor(doc, result);
  if (!link) return doc;
  return { ...doc, [kind === 'customer' ? 'customerId' : 'supplierId']: link.partyId };
}

/** What to tell the user when saving registered a party, or used one with a matching name. */
export function partyLinkNotice(kind: PartyKind, doc: PartyDocument, result: ApiResult): string | null {
  const link = linkFor(doc, result);
  if (!link) return null;
  const typed = ((kind === 'customer' ? doc.customerName : doc.supplierName) || '').trim();
  const chosen = kind === 'customer' ? doc.customerId : doc.supplierId;
  if (link.created) {
    return `سُجّل «${link.partyName}» في ${kind === 'customer' ? 'العملاء' : 'الموردين'}، وستجد حسابه في «الحسابات».`;
  }
  // A proforma is not counted on anyone.
  if (!chosen && link.partyName.trim() !== typed && doc.type !== 'مبدئية') {
    return `حُسبت الفاتورة على ${kind === 'customer' ? 'العميل' : 'المورد'} المسجّل «${link.partyName}».`;
  }
  return null;
}

/**
 * Registered parties whose names look like a newly typed one, when saving would register it as new. Empty when
 * the name is registered, or is the same business in another spelling (the server uses that record).
 */
export function lookalikeParties<T extends { id: string | number; name: string; isCash?: boolean }>(
  typedName: string,
  parties: readonly T[]
): T[] {
  const name = typedName.trim();
  if (!name || parties.some((p) => p.name.trim() === name)) return [];
  const others = parties.filter((p) => !p.isCash);
  return findDuplicateParty(name, others) ? [] : findSimilarParties(name, others);
}

/** The question to ask before registering a name that looks like someone already registered. */
export function lookalikeQuestion(kind: PartyKind, typedName: string, lookalikes: ReadonlyArray<{ name: string }>) {
  const names = lookalikes.slice(0, 3).map((p) => `«${p.name}»`).join('، ');
  const [party, parties, asNew] =
    kind === 'customer' ? ['عميل', 'عملاء', 'عميلاً جديداً'] : ['مورد', 'موردون', 'مورداً جديداً'];
  return {
    title: `اسم مشابه ل${party} موجود`,
    message: `«${typedName.trim()}» غير مسجّل، ويوجد ${parties} بأسماء مشابهة: ${names}. هل هذا ${party} جديد فعلاً؟`,
    confirmLabel: `نعم، سجّله ${asNew}`,
    cancelLabel: 'رجوع للاختيار',
    variant: 'primary' as const,
  };
}
