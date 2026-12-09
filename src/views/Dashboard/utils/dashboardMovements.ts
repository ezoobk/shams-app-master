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
import type { BadgeTone } from '../../../components/ui/uiClasses';

export interface ActivityTypeVisualConfig {
  label: string;
  icon: LucideIcon;
  tone: BadgeTone;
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
        tone: 'brand',
      };
    case 'فاتورة مبدئية':
      return {
        label: 'فاتورة مبدئية',
        icon: FileText,
        tone: 'warning',
      };
    case 'فاتورة نهائية':
      return {
        label: 'فاتورة نهائية',
        icon: FileCheck2,
        tone: 'success',
      };
    case 'فاتورة مشتريات':
      return {
        label: 'فاتورة مشتريات',
        icon: ShoppingBag,
        tone: 'info',
      };
    case 'أمر نقل':
      return {
        label: 'أمر نقل',
        icon: Truck,
        tone: 'info',
      };
    case 'مراسلة':
      return {
        label: 'مراسلة',
        icon: Mail,
        tone: 'neutral',
      };
    case 'تقدير سعر':
      return {
        label: 'تقدير سعر',
        icon: Calculator,
        tone: 'brand',
      };
    default:
      return {
        label: type,
        icon: FileText,
        tone: 'neutral',
      };
  }
}

export function buildLatestWorkOrderMovements(
  logs: ReadonlyArray<AuditLogEntry>,
  workOrders: ReadonlyArray<WorkOrder>,
  shippingOrders: ReadonlyArray<ShippingOrder>,
  finalInvoices: ReadonlyArray<Invoice>,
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
    let tone: BadgeTone = 'neutral';
    let icon = Factory;

    if (isWO) {
      if (log.actionType === 'create') {
        actionCategory = 'create';
        actionLabel = 'إنشاء أمر تصنيع';
        tone = 'brand';
        icon = PlusCircle;
      } else if (log.actionType === 'status_change') {
        actionCategory = 'status_change';
        const isReady = log.title?.includes('جاهز') || log.details?.includes('جاهز');
        actionLabel = isReady ? 'جاهز للبيع' : 'قيد التصنيع';
        tone = isReady ? 'success' : 'warning';
        icon = isReady ? CheckCircle2 : RefreshCw;
      } else if (log.actionType === 'delete') {
        actionCategory = 'delete';
        actionLabel = 'إلغاء أمر تصنيع';
        tone = 'danger';
        icon = Trash2;
      } else {
        actionCategory = 'other';
        actionLabel = 'تعديل أمر تصنيع';
        tone = 'info';
        icon = Edit;
      }
    } else if (isShipping) {
      actionCategory = 'shipping';
      actionLabel = log.actionType === 'delete' ? 'إلغاء نقل منتج' : 'أمر نقل وشحن';
      tone = log.actionType === 'delete' ? 'danger' : 'info';
      icon = Truck;
    } else if (isFinalInvoiceSale) {
      actionCategory = 'sale';
      actionLabel = 'بيع واعتماد منتج';
      tone = 'success';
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
      tone,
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
        tone: 'brand',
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
            tone: 'success',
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
        tone: 'info',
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
        tone: 'success',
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
