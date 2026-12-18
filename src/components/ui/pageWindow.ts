/**
 * Page numbers to show in a numbered pager: every page up to 7, otherwise the first, the last
 * and the neighbours of the current page, with '...' marking each gap.
 */
export function pageWindow(currentPage: number, totalPages: number): (number | '...')[] {
  const pages: (number | '...')[] = [];
  let prev = 0;
  for (let page = 1; page <= totalPages; page++) {
    const keep = totalPages <= 7 || page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1;
    if (!keep) continue;
    if (prev && page - prev > 1) pages.push('...');
    pages.push(page);
    prev = page;
  }
  return pages;
}

/** One page of a list (pages counted from 1), with the page clamped to the range that exists. */
export function pageSlice<T>(
  items: T[],
  page: number,
  pageSize: number
): { pageItems: T[]; page: number; totalPages: number; from: number; to: number } {
  const size = Math.max(1, Math.floor(pageSize));
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const start = (current - 1) * size;
  const pageItems = items.slice(start, start + size);
  return {
    pageItems,
    page: current,
    totalPages,
    from: items.length === 0 ? 0 : start + 1,
    to: start + pageItems.length,
  };
}
