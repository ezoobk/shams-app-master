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
