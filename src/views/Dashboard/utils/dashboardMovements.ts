import {
  Calculator,
  CheckCircle2,
  Edit,
  Factory,
  FileCheck2,
  FileText,
  Mail,
  PlusCircle,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import type { AuditLogEntry, Invoice, ShippingOrder, WorkOrder } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import type { WorkOrderMovement } from '../types';

export interface ActivityTypeVisualConfig {
  label: string;
  icon: LucideIcon;
  badgeClass: string;
  gradientBar: string;
  hoverBg: string;
}

export function formatDashboardDate(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('ar-LY', { year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch {
    return dateStr;
  }
}

export function formatDashboardTimeAgo(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const diffMs = new Date().getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / (60 * 1000));
    const diffHours = Math.floor(diffMs / (60 * 60 * 1000));
    const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));

    if (diffMins < 1) return 'الآن';
    if (diffMins < 60) return `منذ ${diffMins} دقيقة`;
    if (diffHours < 24) return `منذ ${diffHours} س`;
    if (diffDays === 1) return 'أمس';
    if (diffDays < 7) return `منذ ${diffDays} أيام`;
    return d.toLocaleDateString('ar-LY', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

export function getActivityTypeConfig(type: string): ActivityTypeVisualConfig {
  switch (type) {
    case 'أمر تصنيع':
      return {
        label: 'أمر تصنيع',
        icon: Factory,
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
        gradientBar: 'from-blue-500 to-indigo-500',
        hoverBg: 'hover:bg-blue-50/40',
      };
    case 'فاتورة مبدئية':
      return {
        label: 'فاتورة مبدئية',
        icon: FileText,
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        gradientBar: 'from-amber-500 to-orange-500',
        hoverBg: 'hover:bg-amber-50/40',
      };
    case 'فاتورة نهائية':
      return {
        label: 'فاتورة نهائية',
        icon: FileCheck2,
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        gradientBar: 'from-emerald-500 to-teal-500',
        hoverBg: 'hover:bg-emerald-50/40',
      };
    case 'فاتورة مشتريات':
      return {
        label: 'فاتورة مشتريات',
        icon: ShoppingBag,
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        gradientBar: 'from-indigo-500 to-violet-500',
        hoverBg: 'hover:bg-indigo-50/40',
      };
    case 'أمر نقل':
      return {
        label: 'أمر نقل',
        icon: Truck,
        badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
        gradientBar: 'from-cyan-500 to-sky-500',
        hoverBg: 'hover:bg-cyan-50/40',
      };
    case 'مراسلة':
      return {
        label: 'مراسلة',
        icon: Mail,
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
        gradientBar: 'from-purple-500 to-pink-500',
        hoverBg: 'hover:bg-purple-50/40',
      };
    case 'تقدير سعر':
      return {
        label: 'تقدير سعر',
        icon: Calculator,
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
        gradientBar: 'from-sky-500 to-blue-500',
        hoverBg: 'hover:bg-sky-50/40',
      };
    default:
      return {
        label: type,
        icon: FileText,
        badgeClass: 'bg-slate-50 text-slate-700 border-slate-200',
        gradientBar: 'from-slate-400 to-slate-500',
        hoverBg: 'hover:bg-slate-50/40',
      };
  }
}

export function buildLatestWorkOrderMovements(
  logs: ReadonlyArray<AuditLogEntry>,
  workOrders: ReadonlyArray<WorkOrder>,
  shippingOrders: ReadonlyArray<ShippingOrder>,
  finalInvoices: ReadonlyArray<Invoice>
): WorkOrderMovement[] {
  const movements: WorkOrderMovement[] = [];
  const seenKeys = new Set<string>();

  // 1. Audit Logs (high fidelity with user display name, timestamp, and specific title)
  (logs || []).forEach((log) => {
    const isWO = log.entityType === 'أوامر التصنيع' || log.targetCollection === 'work_orders';
    const isShipping = log.entityType === 'أوامر النقل' || log.targetCollection === 'shipping_orders';
    const isFinalInvoiceSale =
      (log.entityType === 'فواتير المبيعات' || log.targetCollection === 'invoices') &&
      (log.title?.includes('نهائية') || log.details?.includes('SN') || log.details?.includes('نهائية'));

    if (!isWO && !isShipping && !isFinalInvoiceSale) return;

    let actionCategory: WorkOrderMovement['actionCategory'] = 'other';
    let actionLabel = 'حركة تصنيع';
    let badgeClass = 'bg-slate-50 text-slate-700 border-slate-200';
    let icon = Factory;

    if (isWO) {
      if (log.actionType === 'create') {
        actionCategory = 'create';
        actionLabel = 'إنشاء أمر تصنيع';
        badgeClass = 'bg-blue-50 text-blue-700 border-blue-200';
        icon = PlusCircle;
      } else if (log.actionType === 'status_change') {
        actionCategory = 'status_change';
        const isReady = log.title?.includes('جاهز') || log.details?.includes('جاهز');
        actionLabel = isReady ? 'جاهز للبيع' : 'قيد التصنيع';
        badgeClass = isReady
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-amber-50 text-amber-700 border-amber-200';
        icon = isReady ? CheckCircle2 : RefreshCw;
      } else if (log.actionType === 'delete') {
        actionCategory = 'delete';
        actionLabel = 'إلغاء أمر تصنيع';
        badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
        icon = Trash2;
      } else {
        actionCategory = 'other';
        actionLabel = 'تعديل أمر تصنيع';
        badgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
        icon = Edit;
      }
    } else if (isShipping) {
      actionCategory = 'shipping';
      actionLabel = log.actionType === 'delete' ? 'إلغاء نقل منتج' : 'أمر نقل وشحن';
      badgeClass =
        log.actionType === 'delete'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-cyan-50 text-cyan-700 border-cyan-200';
      icon = Truck;
    } else if (isFinalInvoiceSale) {
      actionCategory = 'sale';
      actionLabel = 'بيع واعتماد منتج';
      badgeClass = 'bg-purple-50 text-purple-700 border-purple-200';
      icon = FileCheck2;
    }

    const key = `${log.entityId || log.title}-${log.actionType}-${(log.timestamp || '').slice(0, 16)}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    movements.push({
      id: log.id,
      timestamp: log.timestamp || new Date().toISOString(),
      actionCategory,
      actionLabel,
      badgeClass,
      icon,
      title: log.title || 'حركة في خط الإنتاج',
      details: log.details,
      userName: log.userDisplayName || log.userName,
      entityId: log.entityId,
      rawData: log,
    });
  });

  // 2. Synthesize/supplement from live entities
  (workOrders || []).forEach((wo) => {
    const woKey = `wo-create-${wo.id}`;
    if (!seenKeys.has(woKey)) {
      seenKeys.add(woKey);
      movements.push({
        id: woKey,
        timestamp: wo.date || new Date().toISOString(),
        actionCategory: 'create',
        actionLabel: 'إنشاء أمر تصنيع',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
        icon: PlusCircle,
        title: `أمر تصنيع: ${wo.customerName || 'عميل عام'}`,
        details: wo.items?.length
          ? `يتضمن ${wo.items.length} منتجات (${wo.items
              .map((i) => i.desc)
              .slice(0, 2)
              .join('، ')})`
          : undefined,
        entityId: wo.id,
        rawData: wo,
      });
    }

    (wo.items || []).forEach((item) => {
      const itemDate = item.lastUpdated || item.date || wo.date;
      if (item.mfgStatus === 'جاهز' || item.status === 'جاهز') {
        const itemKey = `wo-item-ready-${item.serialNumber}`;
        if (!seenKeys.has(itemKey)) {
          seenKeys.add(itemKey);
          movements.push({
            id: itemKey,
            timestamp: itemDate || new Date().toISOString(),
            actionCategory: 'status_change',
            actionLabel: 'جاهز للبيع',
            badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            icon: CheckCircle2,
            title: `اكتمال تصنيع: ${item.desc || 'منتج جاهز'}`,
            details: `الرقم التسلسلي: ${item.serialNumber || '--'} | أمر تصنيع: ${wo.id}`,
            entityId: item.serialNumber,
            rawData: item,
          });
        }
      }
    });
  });

  (shippingOrders || []).forEach((so) => {
    const soKey = `so-ship-${so.id}`;
    if (!seenKeys.has(soKey)) {
      seenKeys.add(soKey);
      movements.push({
        id: soKey,
        timestamp: so.date || new Date().toISOString(),
        actionCategory: 'shipping',
        actionLabel: 'أمر نقل وشحن',
        badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
        icon: Truck,
        title: `أمر نقل إلى: ${so.destination || 'وجهة التسليم'}`,
        details: `السائق: ${so.driver?.name || so.driverName || '--'} | عدد البنود: ${so.items?.length || 0}`,
        entityId: so.id,
        rawData: so,
      });
    }
  });

  (finalInvoices || []).forEach((inv) => {
    const invKey = `inv-sale-${inv.id}`;
    if (!seenKeys.has(invKey)) {
      seenKeys.add(invKey);
      movements.push({
        id: invKey,
        timestamp: inv.date || new Date().toISOString(),
        actionCategory: 'sale',
        actionLabel: 'بيع واعتماد منتج',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
        icon: FileCheck2,
        title: `فاتورة بيع نهائية: ${inv.customerName || 'عميل'}`,
        details: `رقم الفاتورة: ${inv.id} | القيمة: ${inv.netTotal ? formatCurrency(inv.netTotal) : '--'} د.ل`,
        entityId: inv.id,
        rawData: inv,
      });
    }
  });

  movements.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return movements.slice(0, 5);
}
