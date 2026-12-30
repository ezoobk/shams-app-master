import { code128Svg } from '../../config/barcode';

export type LabelSize = 'a4' | 'roll';

export interface BarcodeLabel {
  name: string;
  barcode: string;
  price: string | null;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A printable page of labels: a sheet of 24, or one label per page for a label printer. */
export function barcodeLabelsHtml(labels: ReadonlyArray<BarcodeLabel>, size: LabelSize): string {
  const roll = size === 'roll';
  const cells = labels
    .map(
      (l) =>
        `<div class="label"><div class="name">${escapeHtml(l.name)}</div><div class="bars">${code128Svg(l.barcode) ?? ''}</div><div class="code">${escapeHtml(l.barcode)}</div>${
          l.price ? `<div class="price">${escapeHtml(l.price)}</div>` : ''
        }</div>`
    )
    .join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>ملصقات الباركود</title><style>
@page { size: ${roll ? '50mm 30mm' : 'A4'}; margin: ${roll ? '0' : '8mm'}; }
* { box-sizing: border-box; margin: 0; }
body { font-family: Tahoma, Arial, sans-serif; color: #000; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { ${roll ? '' : 'display: grid; grid-template-columns: repeat(3, 1fr);'} }
.label { ${roll ? 'width: 50mm; height: 30mm; page-break-after: always;' : 'height: 34.5mm; break-inside: avoid;'} padding: 2mm 3mm; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.8mm; overflow: hidden; text-align: center; }
.label:last-child { page-break-after: auto; }
.name { font-size: 9pt; font-weight: 700; line-height: 1.2; max-height: 2.4em; overflow: hidden; }
.bars { width: 100%; max-width: 44mm; height: 10mm; direction: ltr; }
.bars svg { width: 100%; height: 100%; display: block; }
.code { font: 8pt Consolas, monospace; direction: ltr; letter-spacing: 0.5mm; }
.price { font-size: 9pt; font-weight: 700; }
</style></head><body><div class="sheet">${cells}</div></body></html>`;
}
