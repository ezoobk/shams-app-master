/**
 * Appends starter rows whose id or name is not already present, leaving existing rows untouched,
 * so loading an industry's starter catalog is idempotent and never overwrites tenant data.
 */
export function mergeStarterRows<T extends { id: string | number; name?: string }>(
  existing: ReadonlyArray<T>,
  starter: ReadonlyArray<T>
): T[] {
  const ids = new Set(existing.map((r) => String(r.id)));
  const names = new Set(
    existing.map((r) => String(r.name ?? '').trim().toLowerCase()).filter((n) => n !== '')
  );
  const additions = starter.filter((row) => {
    const name = String(row.name ?? '').trim().toLowerCase();
    return !ids.has(String(row.id)) && (name === '' || !names.has(name));
  });
  return [...existing, ...additions];
}
