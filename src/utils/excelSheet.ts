import * as XLSX from 'xlsx';

/** Downloads one right-to-left sheet. `name` is the file's and the sheet's. */
export function downloadSheet(name: string, headers: string[], rows: Array<Array<string | number>>): void {
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  sheet['!cols'] = headers.map((h, i) => ({ wch: Math.min(50, Math.max(h.length, ...rows.map((r) => String(r[i] ?? '').length)) + 2) }));
  const book = XLSX.utils.book_new();
  book.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(book, sheet, name.slice(0, 31));
  XLSX.writeFile(book, `${name}.xlsx`);
}
