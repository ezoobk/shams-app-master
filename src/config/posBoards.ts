import type { IndustryKey } from './industryProfiles';
import type { PosButton, PosLayout, PosPage, PosSettings } from './posSale';

/**
 * Arranging quick sale boards (docs/design/quick-sale-pos.md, phase 3): pure helpers behind the layout
 * editor, plus the services each activity usually charges at the counter.
 */

/** Suggested fixed items per activity. They have no price: the cashier types it, or the company sets one. */
export const POS_SUGGESTED_SERVICES: Record<IndustryKey, readonly string[]> = {
  trailers: ['أجرة لحام', 'أجرة صيانة', 'فحص وكشف', 'توصيل'],
  aluminum: ['قص زجاج', 'تركيب بالموقع', 'أجرة صيانة', 'توصيل'],
  blacksmith: ['أجرة لحام', 'قص وثني', 'دهان', 'تركيب بالموقع'],
  carpentry: ['قص ألواح', 'تركيب بالموقع', 'أجرة صيانة', 'توصيل'],
  contracting: ['معاينة', 'أجرة عمالة', 'نقل مواد'],
  general: ['أجرة خدمة', 'توصيل'],
};

export const POS_BUTTON_COLORS = [
  '#2563eb',
  '#0d9488',
  '#16a34a',
  '#ca8a04',
  '#ea580c',
  '#dc2626',
  '#9333ea',
  '#64748b',
] as const;

let seq = 0;
export const newBoardId = (prefix: string): string =>
  `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The services page of a board that the company has not arranged yet. */
export function suggestedServicesPage(industry: IndustryKey): PosPage {
  return {
    id: 'services',
    name: 'خدمات',
    buttons: POS_SUGGESTED_SERVICES[industry].map((label, i) => ({
      id: `service-${i}`,
      kind: 'fixed',
      label,
      price: 0,
      unit: 'خدمة',
    })),
  };
}

/** Moves the item at `from` so that it ends up at `to` (both clamped to the list). */
export function moveItem<T>(list: ReadonlyArray<T>, from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || from >= next.length) return next;
  const target = Math.max(0, Math.min(next.length - 1, to));
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}

/** Drops a button on another button's place in the same page. */
export function reorderButton(pages: ReadonlyArray<PosPage>, buttonId: string, overId: string): PosPage[] {
  return pages.map((p) => {
    const from = p.buttons.findIndex((b) => b.id === buttonId);
    const to = p.buttons.findIndex((b) => b.id === overId);
    return from < 0 || to < 0 ? p : { ...p, buttons: moveItem(p.buttons, from, to) };
  });
}

/** Moves a button to the end of another page. */
export function moveButtonToPage(pages: ReadonlyArray<PosPage>, buttonId: string, pageId: string): PosPage[] {
  const source = pages.find((p) => p.buttons.some((b) => b.id === buttonId));
  const button = source?.buttons.find((b) => b.id === buttonId);
  if (!source || !button || source.id === pageId || !pages.some((p) => p.id === pageId)) return [...pages];
  return pages.map((p) => {
    if (p.id === source.id) return { ...p, buttons: p.buttons.filter((b) => b.id !== buttonId) };
    if (p.id === pageId) return { ...p, buttons: [...p.buttons, button] };
    return p;
  });
}

/** Adds a button to a page, or replaces the one with the same id wherever it is. */
export function putButton(pages: ReadonlyArray<PosPage>, pageId: string, button: PosButton): PosPage[] {
  const exists = pages.some((p) => p.buttons.some((b) => b.id === button.id));
  return pages.map((p) => {
    if (exists) return { ...p, buttons: p.buttons.map((b) => (b.id === button.id ? button : b)) };
    return p.id === pageId ? { ...p, buttons: [...p.buttons, button] } : p;
  });
}

export function removeButton(pages: ReadonlyArray<PosPage>, buttonId: string): PosPage[] {
  return pages.map((p) => ({ ...p, buttons: p.buttons.filter((b) => b.id !== buttonId) }));
}

/** A new layout made from pages (the board on screen, or a copy of another layout). */
export function draftLayout(name: string, pages: ReadonlyArray<PosPage>, settings: Partial<PosSettings> = {}): PosLayout {
  return {
    id: newBoardId('pl'),
    name,
    pages: pages.map((p) => ({
      id: newBoardId('pg'),
      name: p.name,
      buttons: p.buttons.map((b) => ({ ...b, id: newBoardId('b') })),
    })),
    settings: { ...settings },
    isDefault: false,
    assignedUserIds: [],
  };
}

/**
 * The layouts after saving one: exactly one default (the first layout always is), and each user assigned
 * to one layout only, so it is never a matter of order which board a cashier gets.
 */
export function withSavedLayout(layouts: ReadonlyArray<PosLayout>, saved: PosLayout): PosLayout[] {
  const exists = layouts.some((l) => l.id === saved.id);
  const others = layouts.filter((l) => l.id !== saved.id);
  const hasOtherDefault = others.some((l) => l.isDefault);
  const isDefault = saved.isDefault || !hasOtherDefault;
  const taken = new Set((saved.assignedUserIds ?? []).map(String));
  const lastIndex = layouts.reduce((max, l) => Math.max(max, Number(l.orderIndex) || 0), 0);
  const next: PosLayout = {
    ...saved,
    name: saved.name.trim() || 'لوحة',
    isDefault,
    orderIndex: exists ? (Number(saved.orderIndex) || 0) : lastIndex + 1,
  };
  const updated = layouts.map((l) => {
    if (l.id === saved.id) return next;
    const assigned = (l.assignedUserIds ?? []).map(String);
    const clash = assigned.some((id) => taken.has(id));
    if (!clash && !(isDefault && l.isDefault)) return l;
    return {
      ...l,
      isDefault: isDefault ? false : l.isDefault,
      assignedUserIds: clash ? assigned.filter((id) => !taken.has(id)) : l.assignedUserIds,
    };
  });
  return exists ? updated : [...updated, next];
}

/** The layouts after deleting one; another becomes the default if the default was deleted. */
export function withoutLayout(layouts: ReadonlyArray<PosLayout>, id: string): PosLayout[] {
  const rest = layouts.filter((l) => l.id !== id);
  if (rest.length === 0 || rest.some((l) => l.isDefault)) return rest;
  return rest.map((l, i) => (i === 0 ? { ...l, isDefault: true } : l));
}
