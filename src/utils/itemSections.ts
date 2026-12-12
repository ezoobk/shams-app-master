/**
 * The sections (works_of) a product passes through, in order.
 *
 * A product built from a work template keeps its own list (`sectionIds`, docs/design/work-templates.md):
 * only those sections, in that order, then any section its rows still use that is not listed. Other
 * products follow every company section, as before.
 */
export interface SectionRef {
  id: string;
  name: string;
  /** In the product's list but no longer in the company library. */
  isDeleted?: boolean;
}

export interface ItemWithSections {
  sectionIds?: ReadonlyArray<string | number> | null;
  materials?: ReadonlyArray<{ worksOf?: string | number | null }> | null;
}

export function hasOwnSections(item: ItemWithSections | null | undefined): boolean {
  return Array.isArray(item?.sectionIds);
}

export function itemSections(
  item: ItemWithSections | null | undefined,
  worksOf: ReadonlyArray<{ id: string | number; name?: string }>
): SectionRef[] {
  const nameOf = (id: string) => worksOf.find((w) => String(w.id) === id)?.name;
  if (!item || !Array.isArray(item.sectionIds)) {
    return worksOf.map((w) => ({ id: String(w.id), name: w.name || 'قسم بدون اسم' }));
  }
  const listed = item.sectionIds.map(String);
  const used = (item.materials || [])
    .map((m) => (m?.worksOf == null ? '' : String(m.worksOf)))
    .filter((id) => id !== '' && !listed.includes(id));
  return [...new Set([...listed, ...used])].map((id) => {
    const name = nameOf(id);
    return name ? { id, name } : { id, name: 'قسم محذوف', isDeleted: true };
  });
}
