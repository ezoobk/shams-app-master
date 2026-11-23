import React, { useState, useEffect, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
import shamsLogo from './assets/shamsLogo.png';
import { createPortal } from 'react-dom';
import {
  Search, Plus, Trash2, Edit, Package, Users,
  FileText, ShoppingCart, Settings, Printer, Download,
  X, Factory, LayoutDashboard, Check, Save, Copy, FileEdit, FileCheck2, Eye, EyeOff, Archive, ArrowUp, ArrowDown, ChevronUp, ChevronDown, ChevronsUpDown, List, Grid, Truck, MapPin, RefreshCw, Database, Mail, FilterX, Tags,
  Building2, ShoppingBag, Layers, Loader2, Sliders, Share2, ZoomIn, ZoomOut
} from 'lucide-react';

import { formatCurrency, numberToArabicWords } from './utils/formatters';

import {
  WorkOrderPrintTemplate,
  InvoicePrintTemplate,
  ShippingOrderPrintTemplate,
  LetterPrintTemplate,
  EstimatePrintTemplate,
  PurchaseInvoicePrintTemplate,
  HRPayrollPrintTemplate,
  HRTimecardPrintTemplate,
  HRPayslipsPrintTemplate,
  HRSettlementPrintTemplate,
  HROvertimePrintTemplate,
} from './components/print';

import { PortalDropdown } from './components/ui/PortalDropdown';
import { SubTabNav } from './components/ui/SubTabNav';

class ErrorBoundary extends React.Component<{ children: React.ReactNode; title?: string }, { hasError: boolean; error: any; errorInfo: any }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }
  static getDerivedStateFromError(error: any) { return { hasError: true, error }; }
  componentDidCatch(error: any, errorInfo: any) { this.setState({ errorInfo }); }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 text-red-600 font-bold bg-red-50 border border-red-200 rounded-xl max-w-4xl mx-auto my-8 text-right" dir="rtl">
          <h1 className="text-2xl mb-2 text-red-800">{this.props.title || 'حدث خطأ أثناء عرض المحتوى'}</h1>
          <p className="mb-4 text-slate-700 text-sm">واجه التطبيق مشكلة أثناء عرض هذا الجزء.</p>
          <p className="mb-4 text-slate-800 font-mono text-xs bg-white p-3 rounded border border-red-200 text-left" dir="ltr">
            {this.state.error && this.state.error.toString()}
          </p>
          <div className="flex gap-3 justify-end">
            <button onClick={() => this.setState({ hasError: false, error: null, errorInfo: null })} className="px-4 py-2 bg-slate-700 hover:bg-slate-800 text-white rounded-lg text-sm font-bold">
              إعادة المحاولة
            </button>
            <button onClick={() => window.location.reload()} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-bold">
              تحديث التطبيق
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

import { useDatabaseObject } from './hooks/useDatabaseObject';
import { getMigrationStatus, checkServerHealth, API_BASE_URL, setupRealtimeSync } from './api/client';

import { SettingsView } from './views/Settings/SettingsView';
import { CustomersView } from './views/Customers/CustomersView';
import { useCustomers } from './context/CustomersContext';
import { SuppliersView } from './views/Suppliers/SuppliersView';
import { useSuppliers } from './context/SuppliersContext';
import { PurchasesView } from './views/Purchases/PurchasesView';
import { usePurchases } from './context/PurchasesContext';
import { DriversView } from './views/Drivers/DriversView';
import { useDrivers } from './context/DriversContext';
import { useSettings } from './context/SettingsContext';
import { usePrint } from './context/PrintContext';
import { useMaterials } from './context/MaterialsContext';
import { useEstimates } from './context/EstimatesContext';
import { useWorkOrders } from './context/WorkOrdersContext';
import { useInvoices } from './context/InvoicesContext';
import { LettersView } from './views/Letters/LettersView';
import { CustomerSelect } from './components/ui/CustomerSelect';
import { MaterialsView } from './views/Materials/MaterialsView';
import { EstimatesView } from './views/Estimates/EstimatesView';
import { CostCalculatorView } from './views/Estimates/CostCalculatorView';
import { EstimateCategoriesView } from './views/Estimates/EstimateCategoriesView';
import { WorkOrdersView } from './views/WorkOrders/WorkOrdersView';
import { InvoiceEditorView } from './views/Invoices/InvoiceEditorView';
import { OutboundLogView } from './views/Invoices/OutboundLogView';
import { WorksOfView } from './views/WorksOf/WorksOfView';
import { DashboardView } from './views/Dashboard/DashboardView';
import { DriverSelect } from './components/ui/DriverSelect';

import { useLocalStorage } from './hooks/useLocalStorage';
import { useAuth } from './context/AuthContext';
import { LoginView } from './views/Auth/LoginView';
import { UsersView } from './views/Auth/UsersView';
import { AuditLogView } from './views/Audit/AuditLogView';
import { HRView } from './views/HR/HRView';
import { ReportsView } from './views/Reports/ReportsView';
import { logAudit, useAuditLog } from './context/AuditLogContext';
import { UserCog, LogOut, ShieldOff, ShieldCheck, UserCheck, BarChart3 } from 'lucide-react';



export default function App() {
  const { currentUser, logout, hasPermission, users } = useAuth();
  const { logs } = useAuditLog();
  const [printStats, setPrintStats] = useDatabaseObject<Record<string, { count: number; lastPrintedAt?: string; lastPrintedBy?: string }>>('shams_print_stats', {});
  const [activeTab, setActiveTab] = useLocalStorage('shams_activeTab', 'dashboard');
  const [hrRefreshKey, setHrRefreshKey] = useState(0);
  const [tabStates, setTabStates] = useState<Record<string, string>>({});
  const viewState = (tabStates as any)[activeTab] || 'list';
  const setViewState = (state: any, targetTab?: any) => setTabStates(prev => ({ ...prev, [targetTab || activeTab]: state }));
  const { printData, setPrintData } = usePrint();
  const [excludedPages, setExcludedPages] = useState<string[]>([]);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [showPrintScaleSettings, setShowPrintScaleSettings] = useState(false);
  const [mobileFitWidth, setMobileFitWidth] = useState(true);

  const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);


  const isTabPermitted = (tab: string) => {
    if (tab === 'purchases') return hasPermission('purchases', 'view') || hasPermission('suppliers', 'view');
    if (tab === 'customers') return hasPermission('customers', 'view') || hasPermission('drivers', 'view');
    if (tab === 'estimates') return hasPermission('estimates', 'view') || hasPermission('estimateCategories', 'view');
    if (tab === 'materials') return hasPermission('materials', 'view') || hasPermission('worksOf', 'view');
    return hasPermission(tab, 'view');
  };

  const isPermitted = isTabPermitted(activeTab);

  useEffect(() => {
    const handler = e => {
      if (e.key === 'Escape' && printData) setPrintData(null);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [printData]);

  // Log print activities across the system
  useEffect(() => {
    if (printData && printData.type) {
      const type = printData.type;
      const data = printData.data;
      let entityType = 'مستند';
      let entityId = '';
      let title = 'طباعة مستند';
      let details = '';

      if (type === 'INVOICE') {
        entityType = 'فواتير المبيعات';
        entityId = data?.id || '';
        title = `طباعة فاتورة: ${data?.id || ''}`;
        details = `العميل: ${data?.customerName || '--'} | الإجمالي: ${data?.totalAmount || '--'} د.ل`;
      } else if (type === 'WORK_ORDER') {
        entityType = 'أوامر التصنيع';
        entityId = data?.id || '';
        title = `طباعة أمر تصنيع: ${data?.id || ''}`;
        details = `عدد البنود: ${data?.items?.length || 0} ${printData.excludeAttachments ? '(بدون صور)' : '(مع الصور)'}`;
      } else if (type === 'SHIPPING_ORDER') {
        entityType = 'أوامر النقل';
        entityId = data?.id || '';
        title = `طباعة أمر نقل: ${data?.id || ''}`;
        details = `السائق: ${data?.driverName || '--'} | الوجهة: ${data?.destination || '--'}`;
      } else if (type === 'LETTER') {
        entityType = 'المراسلات';
        entityId = data?.id || '';
        title = `طباعة رسالة: ${data?.id || ''}`;
        details = `الموضوع: ${data?.subject || '--'} | الجهة: ${data?.to || '--'}`;
      } else if (type === 'ESTIMATE') {
        entityType = 'التقديرات';
        entityId = String(data?.id || '');
        title = `طباعة عرض سعر: ${data?.desc || data?.id || ''}`;
        details = `سعر البيع: ${data?.sellPrice || '--'} د.ل`;
      } else if (type === 'PURCHASE_INVOICE') {
        entityType = 'المشتريات';
        entityId = data?.invoiceNumber || data?.id || '';
        title = `طباعة فاتورة مشتريات: ${data?.invoiceNumber || ''}`;
        details = `المورد: ${data?.supplierName || '--'} | القيمة: ${data?.totalAmount || '--'} د.ل`;
      }

      logAudit({
        actionType: 'print',
        entityType,
        entityId: String(entityId),
        title,
        details
      });

      const docId = entityId || data?.id;
      if (docId) {
        setPrintStats(prev => {
          const pastCount = (logs || []).filter(l => l.actionType === 'print' && l.entityId === String(docId)).length;
          const currentCount = (prev?.[docId]?.count || pastCount || 0) + 1;
          return {
            ...prev,
            [docId]: {
              count: currentCount,
              lastPrintedAt: new Date().toISOString(),
              lastPrintedBy: currentUser?.displayName || currentUser?.username || 'المستخدم'
            }
          };
        });
      }
    }
  }, [printData]);
  
  const [migrationToast, setMigrationToast] = useState(false);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    // Migration notification (first run after JSON → SQLite migration)
    getMigrationStatus().then(status => {
      if (status) {
        setMigrationToast(true);
        setTimeout(() => setMigrationToast(false), 10000);
      }
    });

    const handleConnStatus = (e: any) => {
      if (typeof e.detail?.online === 'boolean') {
        setServerOnline(e.detail.online);
      }
    };

    const handleSyncFailed = (e: any) => {
      setSyncErrorMessage(e.detail?.error || 'فشل مزامنة البيانات مع الخادم الرئيسي وتم التراجع عن العملية محلياً.');
      setTimeout(() => setSyncErrorMessage(null), 7000);
    };

    window.addEventListener('shams-connection-status', handleConnStatus);
    window.addEventListener('shams-sync-failed', handleSyncFailed);

    let intervalId: any;
    let cleanupSync: (() => void) | undefined;

    // Check server connectivity once on mount and every 5 seconds
    checkServerHealth().then(online => setServerOnline(online));
    intervalId = setInterval(async () => {
      const online = await checkServerHealth();
      setServerOnline(online);
    }, 5000);
    cleanupSync = setupRealtimeSync();

    return () => {
      window.removeEventListener('shams-connection-status', handleConnStatus);
      window.removeEventListener('shams-sync-failed', handleSyncFailed);
      if (intervalId) clearInterval(intervalId);
      if (cleanupSync) cleanupSync();
    };
  }, []);

  const [selectedWorkId, setSelectedWorkId] = useState(null);

  const { appSettings, setAppSettings, idCountersRef: idCounters, generateId } = useSettings();
  const { customers, setCustomers } = useCustomers();
  const { drivers, setDrivers } = useDrivers();
  const { suppliers } = useSuppliers();
  const [shippingOrders, setShippingOrders] = useDatabaseObject('shams_shippingOrders', []);
  const { masterMaterials, setMasterMaterials, worksOf, setWorksOf, masterItems, setMasterItems } = useMaterials();
  const { estimates, setEstimates, estimateCategories, setEstimateCategories, cart, setCart, editingEstimate, setEditingEstimate, editingContext, setEditingContext, calculatorDraftRef } = useEstimates();
  const { workOrders, setWorkOrders } = useWorkOrders();
  const { invoices, setInvoices, deletedInvoices, setDeletedInvoices } = useInvoices();
  const { purchaseInvoices } = usePurchases();
  const [letters, setLetters] = useDatabaseObject('shams_letters', []);
  const [savedNotes, setSavedNotes] = useDatabaseObject('shams_savedNotes', []);
  const [savedTerms, setSavedTerms] = useDatabaseObject('shams_savedTerms', []);
  const [editingInvoice, setEditingInvoice] = useState(null);

  // ── Sub-tab states for unified pages ─────────────────────────────────────────
  const [purchasesSubTab, setPurchasesSubTab] = useLocalStorage<'invoices' | 'suppliers'>('shams_purchases_subtab', 'invoices');
  const [customersSubTab, setCustomersSubTab] = useLocalStorage<'customers' | 'drivers'>('shams_customers_subtab', 'customers');
  const [estimatesSubTab, setEstimatesSubTab] = useLocalStorage<'estimates' | 'categories'>('shams_estimates_subtab', 'estimates');
  const [materialsSubTab, setMaterialsSubTab] = useLocalStorage<'materials' | 'worksOf'>('shams_materials_subtab', 'materials');

  // Backward-compatibility redirect for legacy stored tabs
  useEffect(() => {
    if (activeTab === 'suppliers') {
      setActiveTab('purchases');
      setPurchasesSubTab('suppliers');
    } else if (activeTab === 'drivers') {
      setActiveTab('customers');
      setCustomersSubTab('drivers');
    } else if (activeTab === 'estimateCategories') {
      setActiveTab('estimates');
      setEstimatesSubTab('categories');
    } else if (activeTab === 'worksOf') {
      setActiveTab('materials');
      setMaterialsSubTab('worksOf');
    }
  }, [activeTab]);

  const [lastSeen, setLastSeen] = useState(() => {
    try {
      const stored = localStorage.getItem('shams_last_seen');
      return stored ? JSON.parse(stored) : {};
    } catch { return {}; }
  });

  useEffect(() => {
    setLastSeen(prev => {
      const updated = { ...prev, [activeTab]: Date.now() };
      localStorage.setItem('shams_last_seen', JSON.stringify(updated));
      return updated;
    });
  }, [activeTab, estimates, workOrders, invoices, letters, shippingOrders, purchaseInvoices]);

  const getNewCount = (tabId) => {
    if (activeTab === tabId) return 0;
    const timestamp = lastSeen[tabId] || 0;
    const isNew = (item) => new Date(item.date || item.lastUpdated || 0).getTime() > timestamp;
    
    if (tabId === 'estimates') return (estimates || []).filter(isNew).length;
    if (tabId === 'workOrders') return (workOrders || []).filter(isNew).length;
    if (tabId === 'purchases') return (purchaseInvoices || []).filter(isNew).length;
    if (tabId === 'invoices') return (invoices || []).filter(isNew).length + (letters || []).filter(isNew).length + (shippingOrders || []).filter(isNew).length;
    return 0;
  };


  const formatDateYMD = (dVal: any): string => {
    if (!dVal) return '';
    const d = new Date(dVal);
    if (isNaN(d.getTime())) return String(dVal);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}/${m}/${day}`;
  };

  const getCleanDocFileName = (pData: any, forShare: boolean = false): string => {
    if (!pData) return 'Document.pdf';
    const data = pData.data;
    let raw = data?.id;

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

    // تنظيف الاسم من الرموز الممنوعة
    let clean = String(raw).replace(/[\/\\:*?"<>|\r\n\t]/g, '-').trim();
    clean = clean.replace(/\s+/g, '_').replace(/-+/g, '-').replace(/_+/g, '_');

    // إذا كان للمشاركة عبر الهاتف (واتساب)، فإن أنظمة أندرويد تحول الحروف العربية إلى رموز مشوهة %D8...
    // لذلك نستخرج الرقم الإشاري الصريح النظيف (مثل Ref-434-2026.pdf) ليظهر أنيقاً ومنضبطاً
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
    setTimeout(() => { document.title = originalTitle; }, 4000);
  };

  // تصدير PDF مباشر مع دعم محرك Chromium الأصلي لتشبيك الحروف العربية بدقة 100%
  const handleExportPDFBrowser = async (asShare: boolean = false) => {
    const printArea = document.getElementById('print-content-area');
    if (!printArea) {
      alert('تعذّر العثور على منطقة المحتوى. حاول مجدداً.');
      return;
    }

    const fileName = getCleanDocFileName(printData, asShare);

    try {
      setIsExportingPDF(true);

      // جمع كل صفحات الطباعة غير المستبعدة
      const printPages = Array.from(printArea.querySelectorAll<HTMLElement>('.print-page'));
      const visiblePages = printPages.filter(page => {
        const pageId = page.getAttribute('data-page-id') || '';
        return !excludedPages.includes(pageId);
      });

      const pagesToCapture = visiblePages.length > 0 ? visiblePages : [printArea];
      const visibleHtml = pagesToCapture.map(p => p.outerHTML).join('\n');
      // استخراج كافة قواعد CSS المترجمة والمحملة في المتصفح لضمان ظهور التنسيق بالكامل في PDF
      const collectAllStyles = (): string => {
        let cssBlocks: string[] = [];

        // 1. قراءة قواعد الـ stylesheets المحملة في الذاكرة (قواعد Tailwind v4 بالكامل)
        try {
          for (let i = 0; i < document.styleSheets.length; i++) {
            const sheet = document.styleSheets[i];
            try {
              const rules = sheet.cssRules || (sheet as any).rules;
              if (rules) {
                let sheetCss = '';
                for (let j = 0; j < rules.length; j++) {
                  sheetCss += rules[j].cssText + '\n';
                }
                if (sheetCss) cssBlocks.push(sheetCss);
              }
            } catch (sheetErr) {
              if (sheet.href) {
                cssBlocks.push(`@import url("${sheet.href}");`);
              }
            }
          }
        } catch (e) {
          console.warn('Could not read styleSheets rules:', e);
        }

        // 2. قراءة كل وسوم <style> المباشرة في الصفحة
        const inlineStyles = Array.from(document.querySelectorAll('style'))
          .map(s => s.innerHTML)
          .join('\n');
        if (inlineStyles) cssBlocks.push(inlineStyles);

        return `<style>\n${cssBlocks.join('\n')}\n</style>`;
      };

      const styles = collectAllStyles();

      let pdfBlob: Blob | null = null;

      // 1. الخيار الأول (الأعلى جودة): إرسال المستند لخادم Chromium لإنشاء PDF نقي فيكتور مع ربط الحروف العربية
      try {
        const res = await fetch(`${API_BASE_URL}/api/render-pdf`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            html: visibleHtml,
            styles,
            printScale: appSettings.printScale || 90,
            fileName
          })
        });

        if (res.ok) {
          pdfBlob = await res.blob();
        }
      } catch (serverErr) {
        console.warn('Server PDF render unavailable, using client fallback:', serverErr);
      }

      // 2. الخيار الثاني (Fallback محلي): في حال تعذر الاتصال بالسيرفر
      if (!pdfBlob) {
        const [{ default: html2canvas }, jspdfModule] = await Promise.all([
          import('html2canvas-pro'),
          import('jspdf'),
        ]);

        const jsPDF = (jspdfModule as any).jsPDF || (jspdfModule as any).default?.jsPDF || (jspdfModule as any).default;
        if (!jsPDF) throw new Error('تعذر تحميل مشغل jsPDF');

        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();

        // حاوية مؤقتة معزولة ونظيفة لالتقاط الصفحة بدقة A4 باتجاه اليمين لليسار RTL
        const stagingDiv = document.createElement('div');
        stagingDiv.id = 'pdf-render-staging';
        stagingDiv.dir = 'rtl';
        stagingDiv.style.cssText = 'position:fixed;left:-9999px;top:0;width:794px;background:#ffffff;z-index:-9999;overflow:visible;direction:rtl;text-align:right;';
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

            await new Promise(r => setTimeout(r, 60));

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
              // إذا كان الارتفاع يزيد بنسبة بسيطة (أقل من 15%)، نقوم بملاءمة الصفحة كاملة بدلاً من قص التوقيع في صفحة جديدة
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
                  pdf.addImage(sliceData, 'JPEG', 0, 0, pdfWidth, (sliceHeightPx / pxPerMM));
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

      // خيار المشاركة المباشرة عبر تطبيقات الهاتف (واتساب / إيميل / تيليجرام / حفظ في الملفات)
      if (asShare && typeof navigator !== 'undefined' && navigator.canShare) {
        try {
          const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
          if (navigator.canShare({ files: [file] })) {
            const docDesc = printData.data?.subject || printData.data?.customerName || printData.data?.id || '';
            await navigator.share({
              files: [file],
              title: docDesc || fileName,
              text: docDesc ? `مستند: ${docDesc}` : `مستند رقم ${fileName}`
            });
            setPrintData(null);
            return;
          }
        } catch (shareErr: any) {
          if (shareErr.name === 'AbortError') {
            return;
          }
          console.warn('Share failed, fallback to save:', shareErr);
        }
      }

      // التنزيل المباشر كملف
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setPrintData(null);
    } catch (err: any) {
      console.error('PDF export error:', err);
      alert(`حدث خطأ أثناء تصدير PDF: ${err?.message || err}`);
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handlePrintDirect = async () => {
    const originalTitle = document.title;
    if (printData.data && printData.data.id) document.title = printData.data.id;
    window.print();
    setTimeout(() => { document.title = originalTitle; }, 4000);
  };

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [purchasesSupplierFilter, setPurchasesSupplierFilter] = useState('');

  useEffect(() => {
    // إغلاق المعاينة بعد الطباعة فقط على الكمبيوتر؛ على الهواتف يترك للمستخدم زر الإلغاء لمنع إغلاق الطباعة قبل فتحها
    if (!isMobileDevice) {
      const afterPrint = () => setPrintData(null);
      window.addEventListener('afterprint', afterPrint);
      return () => window.removeEventListener('afterprint', afterPrint);
    }
  }, [isMobileDevice]);

  useEffect(() => {
    if (printData && printData.silentExport) {
      // Find pages to exclude (all specs and attachments)
      const exclude = [];
      if (printData.type === 'INVOICE') {
        printData.data.items.forEach((item, idx) => {
          exclude.push(`spec-${idx}`);
          if (item.attachments) {
            item.attachments.forEach((_, attIdx) => {
              exclude.push(`att-${item.id}-${attIdx}`);
            });
          }
        });
      }
      setExcludedPages(exclude);

      // Give React time to render with excluded pages hidden
      setTimeout(async () => {
        setPrintData(null);
        if (activeTab === 'invoices') {
          setEditingInvoice(null);
        }
      }, 800);
    } else {
      if (printData && printData.excludeAttachments) {
        const exclude: string[] = [];
        if (printData.type === 'WORK_ORDER' && printData.data?.items) {
          printData.data.items.forEach((item: any) => {
            if (item.attachments) {
              item.attachments.forEach((_: any, attIdx: number) => {
                exclude.push(`wo-att-${item.serialNumber}-${attIdx}`);
              });
            }
          });
        }
        if (printData.data?.attachments) {
          printData.data.attachments.forEach((_: any, attIdx: number) => {
            exclude.push(`shp-att-${attIdx}`);
            exclude.push(`est-att-${attIdx}`);
            exclude.push(`purch-att-${attIdx}`);
            exclude.push(`wo-att-${attIdx}`);
          });
        }
        setExcludedPages(exclude);
      } else {
        setExcludedPages([]);
      }
    }
  }, [printData]);

  if (printData) {
    const availablePages = [];
    if (printData.type === 'LETTER') {
      availablePages.push({ id: 'letter-main', title: `رسالة: ${printData.data.subject}` });
    } else if (printData.type === 'ESTIMATE') {
      availablePages.push({ id: 'est-main', title: `تقدير تكلفة: ${printData.data.desc}` });
      if (printData.data.attachments) {
        printData.data.attachments.filter(att => att.type.startsWith('image/')).forEach((att, attIdx) => {
          availablePages.push({ id: `est-att-${attIdx}`, title: `مرفق تقدير` });
        });
      }
    } else if (printData.type === 'WORK_ORDER') {
      printData.data.items.forEach((item, idx) => {
        availablePages.push({ id: `wo-${item.serialNumber}`, title: `أمر تصنيع: ${item.desc}` });
        if (item.attachments) {
          item.attachments.filter((att: any) => att.type?.startsWith('image/') || att.data).forEach((att: any, attIdx: number) => {
            availablePages.push({ id: `wo-att-${item.serialNumber}-${attIdx}`, title: `مرفق صورة (${attIdx + 1}) - ${item.desc}` });
          });
        }
      });
    } else if (printData.type.includes('INVOICE')) {
      availablePages.push({ id: `main-invoice`, title: `الفاتورة الرئيسية` });
      printData.data.items.forEach((item, idx) => {
        if (!item.isCustom) {
          const visibleMaterials = (item.materials || []).filter(m => m.isVisible !== false);
          if (visibleMaterials.length > 0) {
            availablePages.push({ id: `spec-${idx}`, title: `مواصفات: ${item.desc}` });
          }
        }
        if (item.attachments) {
          item.attachments.filter(att => att.type.startsWith('image/')).forEach((att, attIdx) => {
            availablePages.push({ id: `att-${item.id}-${attIdx}`, title: `مرفق الفاتورة` });
          });
        }
      });
    } else if (printData.type === 'SHIPPING_ORDER') {
      availablePages.push({ id: 'shipping-order-driver', title: 'أمر نقل - نسخة السائق' });
      availablePages.push({ id: 'shipping-order-customer', title: 'إيصال استلام - نسخة الزبون' });
      if (printData.data.attachments) {
        printData.data.attachments.filter((att: any) => att.type?.startsWith('image/') || att.data).forEach((att: any, attIdx: number) => {
          availablePages.push({ id: `shp-att-${attIdx}`, title: `مرفق صورة (${attIdx + 1})` });
        });
      }
    } else if (printData.type === 'HR_PAYROLL') {
      availablePages.push({ id: 'hr-payroll-sheet', title: `مسير رواتب: ${printData.data.month || ''}` });
    } else if (printData.type === 'HR_TIMECARD') {
      availablePages.push({ id: 'hr-timecard-sheet', title: `بطاقة حضور: ${printData.data.employee?.name || ''}` });
    } else if (printData.type === 'HR_PAYSLIPS') {
      (printData.data.slips || []).forEach((slip: any, idx: number) => {
        availablePages.push({ id: `hr-payslip-${slip.employee?.id || idx}`, title: `قسيمة راتب: ${slip.employee?.name || slip.item?.employeeName || idx + 1}` });
      });
    } else if (printData.type === 'HR_SETTLEMENT') {
      availablePages.push({ id: 'hr-settlement-sheet', title: `مخالصة نهائية: ${printData.data.settlement?.employeeName || ''}` });
    } else if (printData.type === 'HR_OVERTIME_DAILY') {
      availablePages.push({ id: 'hr-overtime-sheet', title: `كشف العمل الإضافي: ${printData.data.date || ''}` });
    }

    return (
      <ErrorBoundary>
      <div className="bg-slate-800 min-h-screen text-black font-sans flex flex-col print:bg-white print:min-h-0 print:h-auto" dir="rtl">
        {/* شريط الأدوات العلوي — مثبت بالأعلى ضمن تسلسل الصفحة لمنع حجب المستند نهائياً */}
        <div className="print:hidden sticky top-0 left-0 w-full bg-slate-900 text-white p-3 sm:p-4 shadow-xl flex flex-col gap-3 z-50 shrink-0 border-b border-slate-700">
          <div className="flex justify-between items-center">
            <div className="font-bold flex items-center gap-2"><Printer className="w-5 h-5 text-blue-400" /> معاينة الطباعة للنسخة الورقية</div>
            <div className="flex flex-wrap items-center gap-2 md:gap-3">
              <button onClick={() => setPrintData(null)} className="bg-slate-700 hover:bg-slate-600 px-4 md:px-5 py-2 rounded-lg font-bold transition-colors text-sm md:text-base">إلغاء والرجوع</button>

              {/* زر إعدادات تنسيق ومقياس المطبوعات */}
              <button
                type="button"
                onClick={() => setShowPrintScaleSettings(prev => !prev)}
                className={`px-3 md:px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition-all text-sm md:text-base ${
                  showPrintScaleSettings
                    ? 'bg-amber-600 text-white shadow-md ring-2 ring-amber-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40'
                }`}
                title="تعديل مقياس وحجم خط المطبوعات"
              >
                <Sliders className="w-4 h-4 md:w-5 md:h-5 text-amber-400" />
                <span>تنسيق المطبوعات <span className="font-mono text-xs bg-slate-900/80 px-1.5 py-0.5 rounded border border-amber-500/30 font-bold">{appSettings.printScale || 90}%</span></span>
              </button>

              {/* زر PDF — يعمل على كل المتصفحات بما فيها الهاتف */}
              <button
                onClick={() => handleExportPDFBrowser(false)}
                disabled={isExportingPDF}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed px-4 md:px-5 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors text-sm md:text-base shadow-sm"
              >
                {isExportingPDF ? <Loader2 className="w-4 h-4 md:w-5 md:h-5 animate-spin" /> : <Download className="w-4 h-4 md:w-5 md:h-5" />}
                {isExportingPDF ? 'جاري التصدير...' : 'حفظ كـ PDF'}
              </button>

              {/* زر مشاركة PDF (لإرساله مباشرة عبر واتساب / التطبيقات في الهاتف) */}
              <button
                onClick={() => handleExportPDFBrowser(true)}
                disabled={isExportingPDF}
                className="bg-teal-600 hover:bg-teal-500 disabled:opacity-50 disabled:cursor-not-allowed px-3 md:px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors text-sm md:text-base shadow-sm"
                title="مشاركة أو إرسال الملف مباشرة عبر واتساب أو التطبيقات"
              >
                <Share2 className="w-4 h-4 md:w-5 md:h-5" />
                <span>مشاركة</span>
              </button>

              {/* زر ملاءمة العرض للهاتف */}
              {isMobileDevice && (
                <button
                  type="button"
                  onClick={() => setMobileFitWidth(!mobileFitWidth)}
                  className={`px-3 py-2 rounded-lg font-bold flex items-center gap-1.5 transition-colors text-xs sm:text-sm shadow-sm ${
                    mobileFitWidth
                      ? 'bg-cyan-600 text-white ring-2 ring-cyan-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40'
                  }`}
                  title={mobileFitWidth ? 'عرض بالحجم الكامل 100%' : 'ملاءمة الصفحة لعرض شاشة الهاتف'}
                >
                  {mobileFitWidth ? <ZoomIn className="w-4 h-4" /> : <ZoomOut className="w-4 h-4" />}
                  <span>{mobileFitWidth ? 'تكبير 100%' : 'ملاءمة الشاشة'}</span>
                </button>
              )}

              {/* زر الطباعة — لأجهزة الكمبيوتر */}
              {!isMobileDevice && (
                <button
                  onClick={() => { const d = printData.data?.id; const o = document.title; if(d) document.title = d; window.print(); setTimeout(() => { document.title = o; }, 4000); }}
                  className="bg-blue-600 hover:bg-blue-500 px-4 md:px-5 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors text-sm md:text-base shadow-sm"
                >
                  <Printer className="w-4 h-4 md:w-5 md:h-5" /> طباعة
                </button>
              )}
            </div>
          </div>

          {/* لوحة إعدادات تنسيق المطبوعات المنسدلة */}
          {showPrintScaleSettings && (
            <div className="bg-slate-800/95 border border-amber-500/40 p-3.5 rounded-xl text-white shadow-2xl flex flex-col gap-3 animate-in fade-in slide-in-from-top-2">
              <div className="flex flex-wrap justify-between items-center gap-2 pb-2 border-b border-slate-700/80">
                <div className="font-bold text-sm text-amber-300 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-amber-400" />
                  <span>إعدادات تنسيق المطبوعات والخطوط (Print Layout & Scale)</span>
                </div>
                <div className="text-xs text-slate-400">
                  اضبط مقياس الصفحة ليناسب عدد البنود مع صندوق الاعتماد في صفحة واحدة دون انقسام.
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[
                  { scale: 80, label: '80%', desc: 'مدمج جداً (14-16 بند)' },
                  { scale: 85, label: '85%', desc: 'مدمج (12-14 بند)' },
                  { scale: 90, label: '90% ⭐', desc: 'مضغوط (موصى به - 10-12 بند)' },
                  { scale: 95, label: '95%', desc: 'شبه عادي (8-10 بنود)' },
                  { scale: 100, label: '100%', desc: 'عادي (للمستندات القصيرة)' }
                ].map(item => (
                  <button
                    key={item.scale}
                    type="button"
                    onClick={() => setAppSettings(prev => ({ ...prev, printScale: item.scale }))}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-all flex items-center gap-1.5 ${
                      (appSettings.printScale || 90) === item.scale
                        ? 'border-amber-400 bg-amber-500/25 text-amber-200 ring-2 ring-amber-400/50 shadow-sm'
                        : 'border-slate-700 bg-slate-900/60 hover:bg-slate-700 text-slate-300'
                    }`}
                  >
                    <span className="font-mono">{item.label}</span>
                    <span className="text-[10px] text-slate-400 font-normal">({item.desc})</span>
                  </button>
                ))}

                <div className="mr-auto flex items-center gap-2.5 bg-slate-900/90 px-3 py-1.5 rounded-lg border border-slate-700">
                  <span className="text-xs font-bold text-slate-300 shrink-0">ضبط يدوي:</span>
                  <input
                    type="range"
                    min="75"
                    max="105"
                    step="1"
                    value={appSettings.printScale || 90}
                    onChange={(e) => setAppSettings(prev => ({ ...prev, printScale: parseInt(e.target.value) || 90 }))}
                    className="w-24 sm:w-32 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                  />
                  <span className="text-xs font-mono font-black text-amber-300 min-w-[38px] text-center">
                    {appSettings.printScale || 90}%
                  </span>
                </div>
              </div>
            </div>
          )}
          <div className="bg-slate-800 p-3 rounded-lg border border-slate-700 flex flex-wrap gap-2 items-center">
            <div className="text-sm font-bold text-slate-300 ml-2">تضمين في الطباعة:</div>
            {availablePages.map(page => {
              const isExcluded = excludedPages.includes(page.id);
              return (
                <label key={page.id} className={`flex items-center gap-2 text-sm cursor-pointer select-none px-4 py-1.5 rounded-full border transition-colors ${isExcluded ? 'bg-slate-700 border-slate-600 text-slate-400 line-through' : 'bg-blue-600 border-blue-500 text-white font-bold hover:bg-blue-500'}`}>
                  <input type="checkbox" className="hidden" checked={!isExcluded} onChange={() => {
                    setExcludedPages(prev => isExcluded ? prev.filter(p => p !== page.id) : [...prev, page.id]);
                  }} />
                  {page.title}
                </label>
              );
            })}
          </div>
        </div>
        <div
          id="print-content-area"
          className="w-full flex-1 bg-slate-800 p-4 sm:p-8 md:p-12 print:p-0 print:pt-0 print:bg-white overflow-x-auto flex flex-col items-center print-scaled-container"
          style={{
            ['--print-zoom' as any]: (appSettings.printScale || 90) / 100,
            ...(isMobileDevice && mobileFitWidth
              ? {
                  zoom: Math.min(1, Math.max(0.35, ((typeof window !== 'undefined' ? window.innerWidth : 390) - 24) / 794)),
                }
              : {
                  zoom: (appSettings.printScale || 90) / 100,
                }),
          }}
        >        {printData.type === 'WORK_ORDER' && (
          <WorkOrderPrintTemplate
            data={printData.data}
            appSettings={appSettings}
            worksOf={worksOf}
            excludedPages={excludedPages}
          />
        )}
        {printData.type.includes('INVOICE') && (
          <InvoicePrintTemplate
            data={printData.data}
            appSettings={appSettings}
            worksOf={worksOf}
            excludedPages={excludedPages}
            users={users}
            logs={logs}
            currentUser={currentUser}
            printStats={printStats}
          />
        )}
        {printData.type === 'SHIPPING_ORDER' && (
          <ShippingOrderPrintTemplate
            data={printData.data}
            appSettings={appSettings}
            excludedPages={excludedPages}
            currentUser={currentUser}
            logs={logs}
            printStats={printStats}
          />
        )}
        {printData.type === 'LETTER' && (
          <LetterPrintTemplate
            data={printData.data}
            appSettings={appSettings}
            excludedPages={excludedPages}
          />
        )}
        {printData.type === 'ESTIMATE' && (
          <EstimatePrintTemplate
            data={printData.data}
            appSettings={appSettings}
            worksOf={worksOf}
            excludedPages={excludedPages}
          />
        )}
        {printData.type === 'PURCHASE_INVOICE' && (
          <PurchaseInvoicePrintTemplate
            data={printData.data}
            appSettings={appSettings}
            excludedPages={excludedPages}
          />
        )}
        {printData.type === 'HR_PAYROLL' && (
          <HRPayrollPrintTemplate
            data={printData.data}
            appSettings={appSettings}
            excludedPages={excludedPages}
            currentUser={currentUser}
          />
        )}
        {printData.type === 'HR_TIMECARD' && (
          <HRTimecardPrintTemplate
            data={printData.data}
            appSettings={appSettings}
            excludedPages={excludedPages}
          />
        )}
        {printData.type === 'HR_PAYSLIPS' && (
          <HRPayslipsPrintTemplate
            data={printData.data}
            appSettings={appSettings}
            excludedPages={excludedPages}
          />
        )}
        {printData.type === 'HR_SETTLEMENT' && (
          <HRSettlementPrintTemplate
            data={printData.data}
            appSettings={appSettings}
            excludedPages={excludedPages}
            currentUser={currentUser}
          />
        )}
        {printData.type === 'HR_OVERTIME_DAILY' && (
          <HROvertimePrintTemplate
            data={printData.data}
            appSettings={appSettings}
            excludedPages={excludedPages}
            currentUser={currentUser}
          />
        )}
        </div>
      </div>
      </ErrorBoundary>
    );
  }


  // Auth gate — placed here AFTER all hooks so React rules are not violated
  if (!currentUser) return <LoginView />;

  return (
    <div className={`min-h-screen bg-slate-50 text-slate-900 font-sans flex print:hidden`} dir="rtl">
      {migrationToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 bg-emerald-600 text-white px-6 py-3 rounded-lg shadow-2xl z-50 flex items-center gap-3 w-11/12 md:w-auto">
          <Database className="w-5 h-5 flex-shrink-0" />
          <div className="font-bold text-sm md:text-base">تم ترحيل البيانات بنجاح إلى قاعدة بيانات SQLite!</div>
          <button onClick={() => setMigrationToast(false)} className="mr-auto hover:bg-emerald-700 p-1 rounded-full"><X className="w-4 h-4"/></button>
        </div>
      )}
      {syncErrorMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 bg-amber-600 text-white px-6 py-3 rounded-lg shadow-2xl z-[110] flex items-center gap-3 w-11/12 md:w-auto border border-amber-400">
          <RefreshCw className="w-5 h-5 flex-shrink-0 animate-spin" />
          <div className="font-bold text-sm md:text-base">{syncErrorMessage}</div>
          <button onClick={() => setSyncErrorMessage(null)} className="mr-auto hover:bg-amber-700 p-1 rounded-full"><X className="w-4 h-4"/></button>
        </div>
      )}
      {serverOnline === false && (
        <div className="fixed top-0 left-0 right-0 bg-red-600 text-white text-center py-2.5 px-4 text-xs md:text-sm font-bold z-[100] flex flex-wrap items-center justify-center gap-3 shadow-lg">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>انقطع الاتصال بالخادم الرئيسي ({API_BASE_URL})! لحماية الأرقام والبيانات، تم إيقاف إصدار أرقام جديدة مؤقتاً لحين عودة الاتصال.</span>
          <button onClick={() => checkServerHealth().then(ok => setServerOnline(ok))} className="bg-white text-red-700 px-3 py-1 rounded text-xs font-bold hover:bg-red-50 transition-colors shadow-sm">إعادة المحاولة الآن</button>
        </div>
      )}
      {serverOnline === true && (
        <div className="fixed bottom-4 left-4 bg-emerald-700/90 text-white text-xs px-3 py-1.5 rounded-full z-40 flex items-center gap-1.5 shadow-lg backdrop-blur">
          <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse inline-block"/>
          متصل بالخادم الرئيسي
        </div>
      )}

      {/* Mobile Top Bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-slate-900 text-white z-30 flex items-center justify-between px-4 shadow-lg">
        <h1 className="text-lg font-black flex items-center gap-2"><LayoutDashboard className="w-5 h-5 text-blue-500" /> شمس للأعمال المعدنية</h1>
        <button onClick={() => setIsSidebarOpen(true)} className="p-2 bg-slate-800 rounded-lg text-white">
          <List className="w-6 h-6" />
        </button>
      </div>

      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div className="md:hidden fixed inset-0 bg-black/60 z-40" onClick={() => setIsSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={`w-64 bg-slate-900 text-slate-300 flex flex-col shadow-2xl z-50 fixed h-full top-0 right-0 transform transition-transform duration-300 md:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="p-6 bg-slate-950/50 flex justify-between items-center">
          <h1 className="text-lg font-black text-white flex items-center gap-2.5"><LayoutDashboard className="w-6 h-6 text-blue-500 flex-shrink-0" /> شمس للأعمال المعدنية</h1>
          <button onClick={() => setIsSidebarOpen(false)} className="md:hidden text-slate-400 hover:text-white p-1 rounded">
            <X className="w-6 h-6" />
          </button>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {/* Main Operational Navigation */}
          <div className="space-y-1">
            {[
              { id: 'dashboard', icon: LayoutDashboard, label: 'لوحة التحكم', permitted: hasPermission('dashboard', 'view') },
              { id: 'estimates', icon: FileText, label: 'التقديرات والعروض', permitted: hasPermission('estimates', 'view') || hasPermission('estimateCategories', 'view') },
              { id: 'workOrders', icon: Factory, label: 'أوامر التصنيع', permitted: hasPermission('workOrders', 'view') },
              { id: 'invoices', icon: Archive, label: 'سجل الصادر', permitted: hasPermission('invoices', 'view') },
              { id: 'purchases', icon: ShoppingBag, label: 'المشتريات والتوريد', permitted: hasPermission('purchases', 'view') || hasPermission('suppliers', 'view') },
              { id: 'customers', icon: Users, label: 'العملاء والسائقون', permitted: hasPermission('customers', 'view') || hasPermission('drivers', 'view') },
              { id: 'materials', icon: Package, label: 'المواد والأصناف', permitted: hasPermission('materials', 'view') || hasPermission('worksOf', 'view') },
              { id: 'hr', icon: UserCheck, label: 'الموارد البشرية', permitted: hasPermission('hr', 'view') },
              { id: 'reports', icon: BarChart3, label: 'التقارير والأداء', permitted: hasPermission('reports', 'view') },
            ]
              .filter(item => item.permitted)
              .map(item => {
                const badgeCount = getNewCount(item.id);
                const isActive = activeTab === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (item.id === 'hr') {
                        setHrRefreshKey(prev => prev + 1);
                      }
                      setActiveTab(item.id);
                      setIsSidebarOpen(false);
                      window.scrollTo(0, 0);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all text-sm font-medium ${
                      isActive ? 'bg-blue-600 text-white shadow-md font-bold' : 'hover:bg-slate-800 hover:text-white text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                      <span>{item.label}</span>
                    </div>
                    {badgeCount > 0 && (
                      <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center justify-center animate-in zoom-in">
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>

          {/* Admin System Management Section */}
          {(() => {
            const adminItems = [
              { id: 'auditLog', icon: ShieldCheck, label: 'سجل حركات النظام', permitted: hasPermission('auditLog', 'view') },
              { id: 'users', icon: UserCog, label: 'إدارة المستخدمين', permitted: hasPermission('users', 'view') },
              { id: 'settings', icon: Settings, label: 'الإعدادات العامة', permitted: hasPermission('settings', 'view') },
            ].filter(item => item.permitted);

            if (adminItems.length === 0) return null;

            return (
              <div className="pt-4">
                <div className="px-3 pb-2 flex items-center gap-2">
                  <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">إدارة النظام</span>
                  <div className="flex-1 h-px bg-slate-800/80" />
                </div>
                <div className="space-y-1">
                  {adminItems.map(item => {
                    const isActive = activeTab === item.id;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        onClick={() => { setActiveTab(item.id); setIsSidebarOpen(false); window.scrollTo(0, 0); }}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all text-sm font-medium ${
                          isActive ? 'bg-blue-600 text-white shadow-md font-bold' : 'hover:bg-slate-800 hover:text-white text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                          <span>{item.label}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </nav>
        {/* User info & logout */}
        <div className="px-4 py-4 border-t border-slate-800">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white font-black text-sm flex-shrink-0">
              {currentUser.displayName.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-white font-bold text-sm truncate">{currentUser.displayName}</div>
              <div className="text-slate-400 text-xs truncate">{currentUser.role === 'admin' ? '🛡 مدير' : 'مستخدم'}</div>
            </div>
          </div>
          <button onClick={logout} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-slate-400 hover:bg-red-900/30 hover:text-red-400 transition-colors text-sm font-medium">
            <LogOut className="w-4 h-4" /> تسجيل الخروج
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-4 md:p-8 md:mr-64 min-h-screen pt-20 md:pt-8 w-full ">
        <div className="w-full xl:max-w-[1400px] 2xl:max-w-[1800px] mx-auto">
          {!isPermitted ? (
            <div className="flex flex-col items-center justify-center h-[60vh] text-center animate-in fade-in zoom-in-95 duration-300">
              <div className="bg-red-50 p-6 rounded-full mb-6">
                <ShieldOff className="w-16 h-16 text-red-500" />
              </div>
              <h2 className="text-3xl font-black text-slate-800 mb-3">عذراً، غير مصرح بالدخول</h2>
              <p className="text-slate-500 text-lg max-w-md">ليس لديك الصلاحيات الكافية لعرض هذه الصفحة. تواصل مع مدير النظام لتعديل صلاحياتك.</p>
            </div>
          ) : (
            <ErrorBoundary>
              <>
                {/* 1. Dashboard */}
                {activeTab === 'dashboard' && <DashboardView setActiveTab={setActiveTab} />}

              {/* 2. Estimates & Categories */}
              {activeTab === 'estimates' && viewState !== 'calculator' && (
                <div>
                  <SubTabNav
                    tabs={[
                      ...(hasPermission('estimates', 'view') ? [{ id: 'estimates', label: 'عروض الأسعار والتقديرات', icon: FileText, count: estimates?.length }] : []),
                      ...(hasPermission('estimateCategories', 'view') ? [{ id: 'categories', label: 'تصنيفات التقديرات', icon: Tags, count: estimateCategories?.length }] : [])
                    ]}
                    activeTab={!hasPermission('estimates', 'view') ? 'categories' : estimatesSubTab}
                    onChange={(id) => setEstimatesSubTab(id as any)}
                    title="التقديرات والعروض"
                    description="إدارة عروض الأسعار والتصنيفات"
                  />
                  {(!hasPermission('estimates', 'view') || estimatesSubTab === 'categories') && hasPermission('estimateCategories', 'view') ? (
                    <EstimateCategoriesView />
                  ) : (
                    <EstimatesView setViewState={setViewState} setActiveTab={setActiveTab} setTabStates={setTabStates} setEditingInvoice={setEditingInvoice} />
                  )}
                </div>
              )}
              {(activeTab === 'estimates' || activeTab === 'workOrders') && viewState === 'calculator' && <CostCalculatorView setViewState={setViewState} />}

              {/* 3. Work Orders */}
              {activeTab === 'workOrders' && viewState !== 'calculator' && <WorkOrdersView setViewState={setViewState} setEditingInvoice={setEditingInvoice} setActiveTab={setActiveTab} setTabStates={setTabStates} />}

              {/* 4. Invoices */}
              {activeTab === 'invoices' && viewState !== 'edit_invoice' && <OutboundLogView setEditingInvoice={setEditingInvoice} setActiveTab={setActiveTab} setViewState={setViewState} />}
              {activeTab === 'invoices' && viewState === 'edit_invoice' && editingInvoice && <InvoiceEditorView editingInvoice={editingInvoice} setEditingInvoice={setEditingInvoice} setViewState={setViewState} setActiveTab={setActiveTab} />}

              {/* 5. Purchases & Suppliers */}
              {activeTab === 'purchases' && (
                <div>
                  <SubTabNav
                    tabs={[
                      ...(hasPermission('purchases', 'view') ? [{ id: 'invoices', label: 'فواتير المشتريات', icon: ShoppingBag, count: purchaseInvoices?.length }] : []),
                      ...(hasPermission('suppliers', 'view') ? [{ id: 'suppliers', label: 'دليل الموردين', icon: Building2, count: suppliers?.length }] : [])
                    ]}
                    activeTab={!hasPermission('purchases', 'view') ? 'suppliers' : purchasesSubTab}
                    onChange={(id) => setPurchasesSubTab(id as any)}
                    title="المشتريات والتوريد"
                    description="سجل فواتير المشتريات ودليل الموردين والشركات"
                  />
                  {(!hasPermission('purchases', 'view') || purchasesSubTab === 'suppliers') && hasPermission('suppliers', 'view') ? (
                    <SuppliersView
                      onViewSupplierInvoices={(supplierIdOrName: string) => {
                        setPurchasesSupplierFilter(supplierIdOrName);
                        setPurchasesSubTab('invoices');
                        window.scrollTo(0, 0);
                      }}
                    />
                  ) : (
                    <PurchasesView
                      initialSupplierFilter={purchasesSupplierFilter}
                      onClearSupplierFilter={() => setPurchasesSupplierFilter('')}
                    />
                  )}
                </div>
              )}

              {/* 6. Customers & Drivers */}
              {activeTab === 'customers' && (
                <div>
                  <SubTabNav
                    tabs={[
                      ...(hasPermission('customers', 'view') ? [{ id: 'customers', label: 'دليل العملاء', icon: Users, count: customers?.length }] : []),
                      ...(hasPermission('drivers', 'view') ? [{ id: 'drivers', label: 'سجل السائقين والسيارات', icon: Truck, count: drivers?.length }] : [])
                    ]}
                    activeTab={!hasPermission('customers', 'view') ? 'drivers' : customersSubTab}
                    onChange={(id) => setCustomersSubTab(id as any)}
                    title="العملاء والنقل"
                    description="دليل العملاء وبيانات السائقين ووسائل النقل"
                  />
                  {(!hasPermission('customers', 'view') || customersSubTab === 'drivers') && hasPermission('drivers', 'view') ? (
                    <DriversView />
                  ) : (
                    <CustomersView />
                  )}
                </div>
              )}

              {/* 7. Materials & Works */}
              {activeTab === 'materials' && viewState !== 'edit_invoice' && (
                <div>
                  <SubTabNav
                    tabs={[
                      ...(hasPermission('materials', 'view') ? [{ id: 'materials', label: 'قائمة المواد والتسعير', icon: Package, count: masterMaterials?.length }] : []),
                      ...(hasPermission('worksOf', 'view') ? [{ id: 'worksOf', label: 'أنواع الأعمال والبنود الرئيسية', icon: Layers, count: worksOf?.length }] : [])
                    ]}
                    activeTab={!hasPermission('materials', 'view') ? 'worksOf' : materialsSubTab}
                    onChange={(id) => setMaterialsSubTab(id as any)}
                    title="المواد والأصناف"
                    description="تسعير المواد وتهيئة أقسام وبنود الأعمال"
                  />
                  {(!hasPermission('materials', 'view') || materialsSubTab === 'worksOf') && hasPermission('worksOf', 'view') ? (
                    <WorksOfView selectedWorkId={selectedWorkId} setSelectedWorkId={setSelectedWorkId} />
                  ) : (
                    <MaterialsView setActiveTab={setActiveTab} setViewState={setViewState} setEditingInvoice={setEditingInvoice} />
                  )}
                </div>
              )}
              {activeTab === 'materials' && viewState === 'edit_invoice' && editingInvoice && <InvoiceEditorView editingInvoice={editingInvoice} setEditingInvoice={setEditingInvoice} setViewState={setViewState} setActiveTab={setActiveTab} />}

              {/* 7. Human Resources (HR) */}
              {activeTab === 'hr' && <HRView refreshKey={hrRefreshKey} />}

              {/* 8. Reports & Performance Analytics */}
              {activeTab === 'reports' && <ReportsView setActiveTab={setActiveTab} printStats={printStats} />}

              {/* 9. Admin: Settings, Users, AuditLog */}
              {activeTab === 'settings' && <SettingsView />}
              {activeTab === 'users' && <UsersView />}
              {activeTab === 'auditLog' && <AuditLogView />}
            </>
            </ErrorBoundary>
          )}
        </div>
      </main>
    </div>
  );
}

