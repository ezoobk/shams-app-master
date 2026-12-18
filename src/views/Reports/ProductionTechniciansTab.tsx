import React, { useMemo, useState } from 'react';
import { Factory, Clock, PackageCheck, Wrench, Layers, LayoutTemplate } from 'lucide-react';
import { calculateDurationDays, formatCurrency } from '../../utils/formatters';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { KpiCard, HorizontalBarList, DonutBreakdownChart } from './ReportCharts';
import {
  filterWorkOrdersByTemplate,
  getItemLeadTimeDays,
  getWorkOrderItemCompletionDate,
  isWithinDateRange,
  leadTimeByTemplate,
  NO_TEMPLATE_REPORT_FILTER,
} from './reportUtils';
import { Select } from '../../components/ui/Field';
import { TechniciansPerformanceSection } from './components/TechniciansPerformanceSection';
import { ReadyUnsoldInventorySection } from './components/ReadyUnsoldInventorySection';
import type { Invoice, WorkOrder, WorksOf, WorkTemplate } from '../../types';
import { colorSlices } from './chartPalette';

interface ProductionTechniciansTabProps {
  workOrders: WorkOrder[];
  invoices: Invoice[];
  worksOf: WorksOf[];
  workTemplates?: WorkTemplate[];
  startDate: string;
  endDate: string;
  canViewFinancials: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

export const ProductionTechniciansTab: React.FC<ProductionTechniciansTabProps> = ({
  workOrders,
  invoices,
  worksOf,
  workTemplates = [],
  startDate,
  endDate,
  canViewFinancials,
  viewMode,
  onViewModeChange,
}) => {
  // Work template filter (docs/design/work-templates.md): narrows the work order figures to one kind of job.
  const [templateFilter, setTemplateFilter] = useState('');
  const hasTemplates =
    workTemplates.length > 0 || (workOrders || []).some((wo) => (wo.items || []).some((it) => it.templateId));
  const scopedWorkOrders = useMemo(
    () => filterWorkOrdersByTemplate(workOrders || [], templateFilter),
    [workOrders, templateFilter]
  );
  const templateLeadTimes = useMemo(
    () => (hasTemplates ? leadTimeByTemplate(workOrders || [], workTemplates, startDate, endDate) : []),
    [hasTemplates, workOrders, workTemplates, startDate, endDate]
  );

  const prod = useMemo(() => {
    const soldSNs = new Set<string>();
    (invoices || [])
      .filter(inv => inv && inv.type === 'نهائية' && Array.isArray(inv.items))
      .forEach(inv => {
        inv.items.forEach((it) => {
          if (it.serialNumber) soldSNs.add(String(it.serialNumber).trim());
          if (Array.isArray(it.serialNumbers)) {
            it.serialNumbers.forEach((sn: string) => {
              if (sn) soldSNs.add(String(sn).trim());
            });
          }
        });
      });

    let totalItems = 0;
    let readyCount = 0;
    let inProgressCount = 0;
    let soldCount = 0;
    let readyUnsoldCount = 0;
    const leadTimes: number[] = [];

    const sectionStatsMap = new Map<string, {
      name: string;
      completedCount: number;
      pendingCount: number;
      durationSum: number;
      durationCount: number;
    }>();

    const worksOfNameMap = new Map<string, string>();
    (worksOf || []).forEach(w => {
      if (w?.id) worksOfNameMap.set(String(w.id), w.name || 'قسم');
    });

    const readyUnsoldItems: Array<{
      woId: string;
      desc: string;
      serialNumber: string;
      chassis: string;
      readyDate: string;
      daysInStock: number | null;
    }> = [];

    const today = new Date();

    scopedWorkOrders.forEach(wo => {
      if (!wo || !isWithinDateRange(wo.date, startDate, endDate)) return;
      (wo.items || []).forEach((item) => {
        totalItems++;
        const mfgStatus = item.mfgStatus || (item.status === 'جاهز' ? 'جاهز' : 'قيد التصنيع');
        const sn = item.serialNumber ? String(item.serialNumber).trim() : '';
        const isSold = item.status === 'مباع' || (sn !== '' && soldSNs.has(sn));

        if (mfgStatus === 'جاهز') {
          readyCount++;
          const lt = getItemLeadTimeDays(wo.date, item);
          if (lt !== null) leadTimes.push(lt);

          if (isSold) {
            soldCount++;
          } else {
            readyUnsoldCount++;
            const readyDate = getWorkOrderItemCompletionDate(item) || wo.date || '';
            const daysInStock = readyDate ? calculateDurationDays(readyDate, today) : null;
            readyUnsoldItems.push({
              woId: wo.id,
              desc: item.desc || '--',
              serialNumber: sn || '--',
              chassis: item.chassis || '--',
              readyDate: readyDate ? String(readyDate).slice(0, 10) : '--',
              daysInStock
            });
          }
        } else {
          inProgressCount++;
        }

        if (Array.isArray(item.sectionStatuses)) {
          item.sectionStatuses.forEach((sec) => {
            if (!sec?.sectionId && !sec?.sectionName) return;
            const key = String(sec.sectionId || sec.sectionName);
            const name = worksOfNameMap.get(key) || sec.sectionName || `قسم ${key}`;
            const cur = sectionStatsMap.get(key) || {
              name,
              completedCount: 0,
              pendingCount: 0,
              durationSum: 0,
              durationCount: 0
            };
            if (sec.isCompleted) {
              cur.completedCount += 1;
              let dur = typeof sec.durationDays === 'number' ? sec.durationDays : null;
              if (dur === null && wo.date && sec.completedAt) {
                dur = calculateDurationDays(wo.date, sec.completedAt);
              }
              if (dur !== null && !isNaN(dur)) {
                cur.durationSum += dur;
                cur.durationCount += 1;
              }
            } else {
              cur.pendingCount += 1;
            }
            sectionStatsMap.set(key, cur);
          });
        }
      });
    });

    const avgLeadTime = leadTimes.length > 0
      ? leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length
      : null;

    const sectionStats = Array.from(sectionStatsMap.values())
      .map(s => ({
        ...s,
        avgDays: s.durationCount > 0 ? s.durationSum / s.durationCount : 0
      }))
      .sort((a, b) => b.avgDays - a.avgDays);

    readyUnsoldItems.sort((a, b) => (b.daysInStock || 0) - (a.daysInStock || 0));

    // Technicians / Productivity Invoices
    const techMap = new Map<string, { name: string; invoiceCount: number; unitCount: number; totalCost: number; specialties: Set<string> }>();
    const specMap = new Map<string, { name: string; unitCount: number; totalCost: number }>();
    let totalProdCost = 0;
    let totalProdUnits = 0;

    (invoices || [])
      .filter(inv => inv && inv.type === 'إنتاجية' && isWithinDateRange(inv.date, startDate, endDate))
      .forEach(inv => {
        const items = Array.isArray(inv.items) ? inv.items : [];
        const invCost = Number(inv.netTotal ?? inv.total ?? 0);
        totalProdCost += invCost;

        if (items.length === 0) {
          const tName = (inv.customerName || 'فني غير محدد').trim();
          const cur = techMap.get(tName) || { name: tName, invoiceCount: 0, unitCount: 0, totalCost: 0, specialties: new Set<string>() };
          cur.invoiceCount += 1;
          cur.totalCost += invCost;
          techMap.set(tName, cur);
          return;
        }

        const seenInvsForTech = new Set<string>();
        items.forEach((it) => {
          const tName = (it.technicianName || inv.customerName || 'فني غير محدد').trim();
          const spec = (it.specialty || 'إنتاجية عامة').trim();
          const qty = Number(it.requestedQty || 1);
          const lineCost = Number(it.sellPrice || 0) * qty;
          totalProdUnits += qty;

          const curTech = techMap.get(tName) || { name: tName, invoiceCount: 0, unitCount: 0, totalCost: 0, specialties: new Set<string>() };
          if (!seenInvsForTech.has(tName)) {
            curTech.invoiceCount += 1;
            seenInvsForTech.add(tName);
          }
          curTech.unitCount += qty;
          curTech.totalCost += lineCost;
          curTech.specialties.add(spec);
          techMap.set(tName, curTech);

          const curSpec = specMap.get(spec) || { name: spec, unitCount: 0, totalCost: 0 };
          curSpec.unitCount += qty;
          curSpec.totalCost += lineCost;
          specMap.set(spec, curSpec);
        });
      });

    const technicians = Array.from(techMap.values()).sort((a, b) => b.totalCost - a.totalCost);
    const specialties = Array.from(specMap.values()).sort((a, b) => b.totalCost - a.totalCost);

    return {
      totalItems,
      readyCount,
      inProgressCount,
      soldCount,
      readyUnsoldCount,
      avgLeadTime,
      sectionStats,
      readyUnsoldItems,
      technicians,
      specialties,
      totalProdCost,
      totalProdUnits
    };
  }, [scopedWorkOrders, invoices, worksOf, startDate, endDate]);


  return (
    <div className="space-y-6">
      {hasTemplates && (
        <div className="flex flex-wrap items-center gap-2">
          <LayoutTemplate className="w-4 h-4 text-brand-ink" aria-hidden="true" />
          <label htmlFor="production-template-filter" className="text-sm font-semibold text-ink">
            قالب الأعمال:
          </label>
          <Select
            id="production-template-filter"
            className="w-48 text-sm"
            value={templateFilter}
            onChange={(e) => setTemplateFilter(e.target.value)}
          >
            <option value="">كل الأعمال</option>
            <option value={NO_TEMPLATE_REPORT_FILTER}>بدون قالب</option>
            {workTemplates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          {templateFilter && (
            <span className="text-xs text-ink-muted">يُطبَّق على أرقام أوامر التصنيع، وليس على إنتاجية الفنيين.</span>
          )}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="إجمالي بنود التصنيع"
          value={`${prod.totalItems} وحدة`}
          subtitle={`جاهز: ${prod.readyCount} | قيد التصنيع: ${prod.inProgressCount}`}
          icon={Factory}
          theme="blue"
        />
        <KpiCard
          title="متوسط زمن دورة التصنيع"
          value={prod.avgLeadTime !== null ? `${prod.avgLeadTime.toFixed(1)} يوم` : '--'}
          subtitle="من تاريخ أمر التصنيع حتى الجاهزية"
          icon={Clock}
          theme="indigo"
        />
        <KpiCard
          title="المخزون الجاهز غير المباع"
          value={`${prod.readyUnsoldCount} وحدة`}
          subtitle={`تم بيع ${prod.soldCount} وحدة جاهزة`}
          icon={PackageCheck}
          theme="amber"
        />
        <KpiCard
          title="تكلفة إنتاجية الفنيين"
          value={canViewFinancials ? `${formatCurrency(prod.totalProdCost)} د.ل` : `${prod.totalProdUnits} وحدة منجزة`}
          subtitle={`عدد الفنيين النشطين: ${prod.technicians.length} | وحدات: ${prod.totalProdUnits}`}
          icon={Wrench}
          theme="teal"
        />
      </div>

      {/* Section Bottlenecks + Productivity by Specialty */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
          <div className="flex items-center gap-2 mb-1">
            <Layers className="w-4 h-4 text-brand-ink" />
            <h3 className="font-black text-ink text-base">متوسط مدة الإنجاز حسب القسم (اختناقات الإنتاج)</h3>
          </div>
          <p className="text-xs text-ink-muted mb-4">الأقسام التي تستغرق أطول وقت لإتمام مهامها داخل أوامر التصنيع</p>
          <HorizontalBarList
            items={prod.sectionStats.map(s => ({
              id: s.name,
              label: s.name,
              value: s.avgDays > 0 ? s.avgDays : s.completedCount,
              displayValue: s.durationCount > 0
                ? `${s.avgDays.toFixed(1)} يوم (${s.completedCount} منجز)`
                : `${s.completedCount} منجز / ${s.pendingCount} معلق`,
              subLabel: `معلق: ${s.pendingCount}`,
              colorClass: s.avgDays >= 7 ? 'bg-danger-ink' : undefined
            }))}
            emptyMessage="لا توجد بيانات مراحل أقسام مسجلة في هذه الفترة"
          />
        </div>

        <div className="rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
          <h3 className="font-black text-ink text-base mb-1">توزيع الإنتاجية حسب التخصص الفني</h3>
          <p className="text-xs text-ink-muted mb-4">حصة كل تخصص فني من فواتير الإنتاجية خلال الفترة</p>
          <DonutBreakdownChart
            slices={colorSlices(
              prod.specialties.map(sp => ({
                label: sp.name,
                value: canViewFinancials ? sp.totalCost : sp.unitCount,
                displayValue: canViewFinancials ? `${formatCurrency(sp.totalCost)} د.ل (${sp.unitCount})` : `${sp.unitCount} وحدة`,
                units: sp.unitCount,
              })),
              (total, rest) => {
                const units = rest.reduce((a, sp) => a + sp.units, 0);
                return canViewFinancials ? `${formatCurrency(total)} د.ل (${units})` : `${units} وحدة`;
              }
            )}
            centerLabel={canViewFinancials ? 'الإجمالي' : 'الوحدات'}
            centerValue={canViewFinancials ? formatCurrency(prod.totalProdCost) : String(prod.totalProdUnits)}
            emptyMessage="لا توجد فواتير إنتاجية مسجلة في هذه الفترة"
          />
        </div>
      </div>

      {hasTemplates && (
        <div className="rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
          <div className="flex items-center gap-2 mb-1">
            <LayoutTemplate className="w-4 h-4 text-brand-ink" aria-hidden="true" />
            <h3 className="font-black text-ink text-base">متوسط زمن الإنجاز حسب قالب الأعمال</h3>
          </div>
          <p className="text-xs text-ink-muted mb-4">من تاريخ أمر التصنيع حتى الجاهزية، لكل نوع من الأعمال خلال الفترة</p>
          <HorizontalBarList
            items={templateLeadTimes.map((t) => ({
              id: t.id,
              label: t.name,
              value: t.avgDays ?? 0,
              displayValue: t.avgDays !== null ? `${t.avgDays.toFixed(1)} يوم (${t.readyCount} جاهز)` : `${t.readyCount} جاهز`,
              subLabel: `قيد التصنيع: ${t.inProgressCount}`,
            }))}
            emptyMessage="لا توجد أوامر تصنيع في هذه الفترة"
          />
        </div>
      )}

      {/* Technicians Table & Ready Unsold Inventory */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TechniciansPerformanceSection
          technicians={prod.technicians}
          canViewFinancials={canViewFinancials}
          viewMode={viewMode}
          onViewModeChange={onViewModeChange}
        />

        <ReadyUnsoldInventorySection
          items={prod.readyUnsoldItems}
          viewMode={viewMode}
          onViewModeChange={onViewModeChange}
        />
      </div>
    </div>
  );
};
