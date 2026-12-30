import { API_BASE_URL, fetchServerCapabilities, getAuthToken } from '../api/client';
import { loadChunk } from './loadChunk';

export interface PDFExportOptions {
  fileName: string;
  printArea: HTMLElement;
  excludedPages: string[];
  printScale: number;
  asShare?: boolean;
  shareTitle?: string;
  shareText?: string;
  onSuccess?: () => void;
}

export async function renderAndExportPDF(options: PDFExportOptions): Promise<void> {
  const { fileName, printArea, excludedPages, printScale, asShare = false, shareTitle, shareText, onSuccess } = options;

  // Collect all non-excluded print pages
  const printPages = Array.from(printArea.querySelectorAll<HTMLElement>('.print-page'));
  const visiblePages = printPages.filter((page) => {
    const pageId = page.getAttribute('data-page-id') || '';
    return !excludedPages.includes(pageId);
  });

  const pagesToCapture = visiblePages.length > 0 ? visiblePages : [printArea];
  const visibleHtml = pagesToCapture.map((p) => p.outerHTML).join('\n');

  // Collect all styles loaded in the document
  const collectAllStyles = (): string => {
    const cssBlocks: string[] = [];

    try {
      for (let i = 0; i < document.styleSheets.length; i++) {
        const sheet = document.styleSheets[i];
        try {
          const legacySheet = sheet as CSSStyleSheet & { rules?: CSSRuleList };
          const rules = sheet.cssRules || legacySheet.rules;
          if (rules) {
            let sheetCss = '';
            for (let j = 0; j < rules.length; j++) {
              sheetCss += rules[j].cssText + '\n';
            }
            if (sheetCss) cssBlocks.push(sheetCss);
          }
        } catch {
          if (sheet.href) {
            cssBlocks.push(`@import url("${sheet.href}");`);
          }
        }
      }
    } catch (e) {
      console.warn('Could not read styleSheets rules:', e);
    }

    const inlineStyles = Array.from(document.querySelectorAll('style'))
      .map((s) => s.innerHTML)
      .join('\n');
    if (inlineStyles) cssBlocks.push(inlineStyles);

    return `<style>\n${cssBlocks.join('\n')}\n</style>`;
  };

  const styles = collectAllStyles();
  let pdfBlob: Blob | null = null;

  // 1. Native Chromium PDF engine (enabled only when backend declares `capabilities.nativePdf !== false`)
  const capabilities = await fetchServerCapabilities();
  const token = getAuthToken();
  if (capabilities?.nativePdf === true && token) {
    try {
      const res = await fetch(`${API_BASE_URL}/api/render-pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          html: visibleHtml,
          styles,
          printScale: printScale || 90,
          fileName,
        }),
      });

      if (res.ok) {
        pdfBlob = await res.blob();
      }
    } catch (serverErr) {
      console.warn('Server PDF render unavailable, using client fallback:', serverErr);
    }
  }

  // 2. Client fallback via html2canvas-pro + jsPDF
  if (!pdfBlob) {
    const [{ default: html2canvas }, jspdfModule] = await Promise.all([
      loadChunk(() => import('html2canvas-pro')),
      loadChunk(() => import('jspdf')),
    ]);

    const jsPDFModuleTyped = jspdfModule as {
      jsPDF?: typeof jspdfModule.jsPDF;
      default?: typeof jspdfModule.jsPDF & { jsPDF?: typeof jspdfModule.jsPDF };
    };
    const jsPDF = jsPDFModuleTyped.jsPDF || jsPDFModuleTyped.default?.jsPDF || jsPDFModuleTyped.default;
    if (!jsPDF) throw new Error('تعذر تحميل مشغل jsPDF');

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    const stagingDiv = document.createElement('div');
    stagingDiv.id = 'pdf-render-staging';
    stagingDiv.dir = 'rtl';
    stagingDiv.style.cssText =
      'position:fixed;left:-9999px;top:0;width:794px;background:#ffffff;z-index:-9999;overflow:visible;direction:rtl;text-align:right;';
    document.body.appendChild(stagingDiv);

    try {
      for (let i = 0; i < pagesToCapture.length; i++) {
        const page = pagesToCapture[i];
        const clone = page.cloneNode(true) as HTMLElement;
        clone.dir = 'rtl';
        clone.style.margin = '0';
        clone.style.boxShadow = 'none';
        clone.style.border = 'none';
        clone.style.width = '794px';
        clone.style.minWidth = '794px';
        clone.style.maxWidth = '794px';
        clone.style.background = '#ffffff';
        clone.style.direction = 'rtl';
        clone.style.textAlign = 'right';

        stagingDiv.innerHTML = '';
        stagingDiv.appendChild(clone);

        // Wait briefly for all images inside the print clone (including signed URLs) to decode
        const cloneImgs = Array.from(clone.querySelectorAll('img'));
        await Promise.race([
          Promise.all(
            cloneImgs.map((img) => {
              if (img.complete) {
                return typeof img.decode === 'function' ? img.decode().catch(() => undefined) : Promise.resolve();
              }
              return new Promise<void>((resolve) => {
                const done = () => resolve();
                img.addEventListener('load', done, { once: true });
                img.addEventListener('error', done, { once: true });
              });
            })
          ),
          new Promise<void>((resolve) => setTimeout(resolve, 2500)),
        ]);

        await new Promise((r) => setTimeout(r, 60));

        const canvas = await html2canvas(clone, {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          width: 794,
          windowWidth: 1200,
        });

        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        const imgAspect = canvas.height / canvas.width;
        const imgHeightMM = pdfWidth * imgAspect;

        if (i > 0) pdf.addPage();

        if (imgHeightMM <= pdfHeight) {
          pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, imgHeightMM);
        } else if (imgHeightMM <= pdfHeight * 1.15) {
          const scale = pdfHeight / imgHeightMM;
          const scaledWidth = pdfWidth * scale;
          const xOffset = (pdfWidth - scaledWidth) / 2;
          pdf.addImage(imgData, 'JPEG', xOffset, 0, scaledWidth, pdfHeight);
        } else {
          const pxPerMM = canvas.width / pdfWidth;
          let yPx = 0;
          let pageNum = i;
          while (yPx < canvas.height) {
            const sliceHeightPx = Math.min(pdfHeight * pxPerMM, canvas.height - yPx);
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvas.width;
            sliceCanvas.height = sliceHeightPx;
            const ctx = sliceCanvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(canvas, 0, yPx, canvas.width, sliceHeightPx, 0, 0, canvas.width, sliceHeightPx);
              const sliceData = sliceCanvas.toDataURL('image/jpeg', 0.95);
              if (pageNum > i) pdf.addPage();
              pdf.addImage(sliceData, 'JPEG', 0, 0, pdfWidth, sliceHeightPx / pxPerMM);
            }
            yPx += sliceHeightPx;
            pageNum++;
          }
        }
      }
      pdfBlob = pdf.output('blob');
    } finally {
      if (stagingDiv.parentNode) {
        document.body.removeChild(stagingDiv);
      }
    }
  }

  if (!pdfBlob) {
    throw new Error('فشل إنشاء ملف PDF');
  }

  // Web Share API
  if (asShare && typeof navigator !== 'undefined' && navigator.canShare) {
    try {
      const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: shareTitle || fileName,
          text: shareText || `مستند رقم ${fileName}`,
        });
        if (onSuccess) onSuccess();
        return;
      }
    } catch (shareErr: unknown) {
      if (shareErr instanceof Error && shareErr.name === 'AbortError') {
        return;
      }
      console.warn('Share failed, fallback to save:', shareErr);
    }
  }

  // File Download
  const url = URL.createObjectURL(pdfBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  if (onSuccess) onSuccess();
}
