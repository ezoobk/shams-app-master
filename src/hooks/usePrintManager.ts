import { useState, useEffect, useRef } from 'react';
import { usePrint } from '../context/PrintContext';
import { useAuth } from '../context/AuthContext';
import { useAuditLog, logAudit } from '../context/AuditLogContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { useDatabaseObject } from './useDatabaseObject';
import { renderAndExportPDF } from '../utils/pdfExporter';
import { OutdatedPageError } from '../utils/loadChunk';
import { buildThermalReceiptData } from '../components/print/thermalPrintUtils';
import { executeThermalPrintWithFallback } from '../api/printBridgeApi';
import type { Invoice, PrintData, PrintPayload } from '../types';

export interface PrintStatsRecord {
  count: number;
  lastPrintedAt?: string;
  lastPrintedBy?: string;
}

export interface UsePrintManagerProps {
  onSilentExportComplete?: () => void;
}

export function usePrintManager(props?: UsePrintManagerProps) {
  const { onSilentExportComplete } = props || {};
  const {
    printData,
    setPrintData,
    printMode,
    setThermalNotice,
    includeStampAndSignature,
    setIncludeStampAndSignature,
  } = usePrint();
  const { currentUser } = useAuth();
  const { logs } = useAuditLog();
  const { appSettings } = useSettings();
  const toast = useToast();
  const confirm = useConfirm();

  const [printStats, setPrintStats] = useDatabaseObject<Record<string, PrintStatsRecord>>('shams_print_stats', {});
  const [excludedPages, setExcludedPages] = useState<string[]>([]);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [showPrintScaleSettings, setShowPrintScaleSettings] = useState(false);
  const [mobileFitWidth, setMobileFitWidth] = useState(true);
  const printDepsRef = useRef({ logs, currentUser, setPrintStats, setPrintData, onSilentExportComplete });
  printDepsRef.current = { logs, currentUser, setPrintStats, setPrintData, onSilentExportComplete };

  const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

  // Close preview on Escape key
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && printData) setPrintData(null);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [printData, setPrintData]);

  // Log print activities across the system
  useEffect(() => {
    if (printData && printData.type) {
      const type = printData.type;
      const data: PrintPayload = (typeof printData.data === 'object' && printData.data !== null ? printData.data : {}) as PrintPayload;
      let entityType = 'مستند';
      let entityId = '';
      let title = 'طباعة مستند';
      let details = '';

      if (type === 'INVOICE') {
        entityType = 'فواتير المبيعات';
        entityId = String(data.id || '');
        title = `طباعة فاتورة: ${data.id || ''}`;
        details = `العميل: ${data.customerName || '--'} | الإجمالي: ${data.totalAmount || '--'} د.ل`;
      } else if (type === 'WORK_ORDER') {
        entityType = 'أوامر التصنيع';
        entityId = String(data.id || '');
        title = `طباعة أمر تصنيع: ${data.id || ''}`;
        details = `عدد البنود: ${data.items?.length || 0} ${printData.excludeAttachments ? '(بدون صور)' : '(مع الصور)'}`;
      } else if (type === 'SHIPPING_ORDER') {
        entityType = 'أوامر النقل';
        entityId = String(data.id || '');
        title = `طباعة أمر نقل: ${data.id || ''}`;
        details = `السائق: ${data.driverName || '--'} | الوجهة: ${data.destination || '--'}`;
      } else if (type === 'LETTER') {
        entityType = 'المراسلات';
        entityId = String(data.id || '');
        title = `طباعة رسالة: ${data.id || ''}`;
        details = `الموضوع: ${data.subject || '--'} | الجهة: ${data.to || '--'}`;
      } else if (type === 'ESTIMATE') {
        entityType = 'التقديرات';
        entityId = String(data.id || '');
        title = `طباعة عرض سعر: ${data.desc || data.id || ''}`;
        details = `سعر البيع: ${data.sellPrice || '--'} د.ل`;
      } else if (type === 'PURCHASE_INVOICE') {
        entityType = 'المشتريات';
        entityId = String(data.invoiceNumber || data.id || '');
        title = `طباعة فاتورة مشتريات: ${data.invoiceNumber || ''}`;
        details = `المورد: ${data.supplierName || '--'} | القيمة: ${data.totalAmount || '--'} د.ل`;
      }

      logAudit({
        actionType: 'print',
        entityType,
        entityId: String(entityId),
        title,
        details,
      });

      const docId = String(entityId || data.id || '');
      if (docId) {
        const { logs: curLogs, currentUser: curUser, setPrintStats: updateStats } = printDepsRef.current;
        updateStats((prev) => {
          const pastCount = (curLogs || []).filter((l) => l.actionType === 'print' && l.entityId === String(docId)).length;
          const currentCount = (prev?.[docId]?.count || pastCount || 0) + 1;
          return {
            ...prev,
            [docId]: {
              count: currentCount,
              lastPrintedAt: new Date().toISOString(),
              lastPrintedBy: curUser?.displayName || curUser?.username || 'المستخدم',
            },
          };
        });
      }
    }
  }, [printData]);

  // Close preview after print (desktop only)
  useEffect(() => {
    if (!isMobileDevice) {
      const afterPrint = () => setPrintData(null);
      window.addEventListener('afterprint', afterPrint);
      return () => window.removeEventListener('afterprint', afterPrint);
    }
  }, [isMobileDevice, setPrintData]);

  // Page exclusion calculation based on silentExport / excludeAttachments
  useEffect(() => {
    if (printData && printData.silentExport) {
      const exclude: string[] = [];
      const dataObj = (typeof printData.data === 'object' && printData.data !== null ? printData.data : {}) as PrintPayload;
      if (printData.type === 'INVOICE') {
        (dataObj.items || []).forEach((item, idx: number) => {
          exclude.push(`spec-${idx}`);
          if (item.attachments) {
            item.attachments.forEach((_, attIdx: number) => {
              exclude.push(`att-${item.id}-${attIdx}`);
            });
          }
        });
      }
      setExcludedPages(exclude);

      setTimeout(async () => {
        const { setPrintData: clearPrintData, onSilentExportComplete: onDone } = printDepsRef.current;
        clearPrintData(null);
        if (onDone) {
          onDone();
        }
      }, 800);
    } else {
      if (printData && printData.excludeAttachments) {
        const exclude: string[] = [];
        const dataObj = (typeof printData.data === 'object' && printData.data !== null ? printData.data : {}) as PrintPayload;
        if (printData.type === 'WORK_ORDER' && dataObj.items) {
          dataObj.items.forEach((item) => {
            if (item.attachments) {
              item.attachments.forEach((_, attIdx: number) => {
                exclude.push(`wo-att-${item.serialNumber}-${attIdx}`);
              });
            }
          });
        }
        if (dataObj.attachments) {
          dataObj.attachments.forEach((_, attIdx: number) => {
            exclude.push(`shp-att-${attIdx}`);
            exclude.push(`est-att-${attIdx}`);
            exclude.push(`pur-att-${attIdx}`);
            exclude.push(`wo-att-${attIdx}`);
          });
        }
        setExcludedPages(exclude);
      } else if (printData?.type === 'INVOICE') {
        // The item sheets list material quantities, which are the workshop's own: the user may tick them back in.
        const items = (printData.data as PrintPayload | null)?.items || [];
        setExcludedPages(items.map((_, idx) => `spec-${idx}`));
      } else {
        setExcludedPages([]);
      }
    }
  }, [printData]);

  const getCleanDocFileName = (pData: PrintData | null, forShare: boolean = false): string => {
    if (!pData) return 'Document.pdf';
    const data = (typeof pData.data === 'object' && pData.data !== null ? pData.data : {}) as PrintPayload;
    let raw: string | number | undefined = data.id;

    if (!raw) {
      if (pData.type === 'WORK_ORDER' && data?.items?.[0]) {
        raw = data.items[0].serialNumber ? `WO-${data.items[0].serialNumber}` : `WO-${data.date || 'order'}`;
      } else if (pData.type === 'SHIPPING_ORDER') {
        raw = data?.refNumber || data?.id || 'Shipping-Order';
      } else if (pData.type === 'ESTIMATE') {
        raw = data?.id || 'Estimate';
      } else if (pData.type?.startsWith('HR_')) {
        raw = `${pData.type}-${data?.month || data?.date || data?.employee?.name || 'report'}`;
      } else {
        raw = 'Document';
      }
    }

    let clean = String(raw).replace(/[/\\:*?"<>|\r\n\t]/g, '-').trim();
    clean = clean.replace(/\s+/g, '_').replace(/-+/g, '-').replace(/_+/g, '_');

    if (forShare) {
      const refMatch = clean.match(/^(Ref-\d+)(?:.*?(\d{4}))?/i);
      if (refMatch) {
        clean = refMatch[2] ? `${refMatch[1]}-${refMatch[2]}` : refMatch[1];
      } else {
        const asciiClean = clean.replace(/[^\x20-\x7E]/g, '').replace(/--+/g, '-').replace(/^-|-$/g, '');
        if (asciiClean && asciiClean.length > 2) {
          clean = asciiClean;
        }
      }
    }

    if (!clean.toLowerCase().endsWith('.pdf')) {
      clean += '.pdf';
    }
    return clean;
  };

  const handleSavePDF = async () => {
    const title = getCleanDocFileName(printData);
    const originalTitle = document.title;
    document.title = title.replace(/\.pdf$/i, '');
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 4000);
  };

  const handleExportPDFBrowser = async (asShare: boolean = false) => {
    const printArea = document.getElementById('print-content-area');
    if (!printArea) {
      toast.error('تعذّر العثور على منطقة المحتوى. حاول مجدداً.');
      return;
    }

    const fileName = getCleanDocFileName(printData, asShare);

    try {
      setIsExportingPDF(true);
      const dataObj = (printData?.data && typeof printData.data === 'object' ? printData.data : {}) as PrintPayload;
      const docDesc = String(dataObj.subject || dataObj.customerName || dataObj.id || '');

      await renderAndExportPDF({
        fileName,
        printArea,
        excludedPages,
        printScale: appSettings.printScale || 90,
        asShare,
        shareTitle: docDesc || fileName,
        shareText: docDesc ? `مستند: ${docDesc}` : `مستند رقم ${fileName}`,
        onSuccess: () => setPrintData(null),
      });
    } catch (err: unknown) {
      console.error('PDF export error:', err);
      if (err instanceof OutdatedPageError) {
        // Ask first: the document may be open over a form that is not saved yet
        const reload = await confirm({
          title: 'صدر تحديث للنظام',
          message: 'فُتحت هذه الصفحة قبل التحديث، ويلزم تحديثها ليعمل تصدير PDF. احفظ عملك أولاً، فما لم يُحفظ سيضيع.',
          confirmText: 'تحديث الصفحة',
          cancelText: 'ليس الآن',
          variant: 'primary',
        });
        if (reload) window.location.reload();
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`حدث خطأ أثناء تصدير PDF: ${msg}`);
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handlePrintDirect = () => {
    if (printMode === 'thermal_80mm' && printData?.type.includes('INVOICE')) {
      const invoicePayload =
        typeof printData.data === 'object' && printData.data !== null
          ? (printData.data as Partial<Invoice>)
          : {};
      const receipt = buildThermalReceiptData(invoicePayload, appSettings);
      void executeThermalPrintWithFallback(receipt)
        .then((res) => {
          if (res.notice) setThermalNotice(res.notice);
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : 'تعذر بدء الطباعة الحرارية.';
          setThermalNotice(msg);
        });
      return;
    }

    const originalTitle = document.title;
    const dataObj = (printData?.data && typeof printData.data === 'object' ? printData.data : {}) as PrintPayload;
    if (dataObj.id) document.title = String(dataObj.id);
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 4000);
  };

  return {
    printData,
    setPrintData,
    printStats,
    setPrintStats,
    excludedPages,
    setExcludedPages,
    isExportingPDF,
    showPrintScaleSettings,
    setShowPrintScaleSettings,
    mobileFitWidth,
    setMobileFitWidth,
    isMobileDevice,
    includeStampAndSignature,
    setIncludeStampAndSignature,
    handleSavePDF,
    handleExportPDFBrowser,
    handlePrintDirect,
  };
}
