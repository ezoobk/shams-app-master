import React, { useMemo, useState } from 'react';
import { ShoppingBag, Truck, AlertCircle, MapPin } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { KpiCard, HorizontalBarList } from './ReportCharts';
import { getSafeAmount, isWithinDateRange } from './reportUtils';
import { MaterialPriceVarianceSection } from './components/MaterialPriceVarianceSection';
import { PartyBalancesSection } from './components/PartyBalancesSection';
import { useSuppliers } from '../../context/SuppliersContext';
import type { Driver, PurchaseInvoice, ShippingOrder } from '../../types';

interface PurchasesLogisticsTabProps {
  purchaseInvoices: PurchaseInvoice[];
  shippingOrders: ShippingOrder[];
  drivers: Driver[];
  startDate: string;
  endDate: string;
  canViewFinancials: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

export const PurchasesLogisticsTab: React.FC<PurchasesLogisticsTabProps> = ({
  purchaseInvoices,
  shippingOrders,
  drivers,
  startDate,
  endDate,
  canViewFinancials,
  viewMode,
  onViewModeChange,
}) => {
  const [materialSearch, setMaterialSearch] = useState('');

  const { suppliers } = useSuppliers();

  const data = useMemo(() => {
    const filteredPurchases = (purchaseInvoices || []).filter(p => p && isWithinDateRange(p.date, startDate, endDate));
    const completed = filteredPurchases.filter(p => p.status !== 'draft');
    const drafts = filteredPurchases.filter(p => p.status === 'draft');

    let totalPurchases = 0;
    let totalPurchaseDiscounts = 0;

    const supplierMap = new Map<string, { name: string; count: number; totalNet: number; discount: number; lastDate: string }>();
    const materialPriceMap = new Map<string, {
      name: string;
      unit: string;
      totalQty: number;
      totalSpend: number;
      minPrice: number;
      maxPrice: number;
      firstDate: string;
      firstPrice: number;
      latestDate: string;
      latestPrice: number;
      occurrences: number;
    }>();

    // One row per supplier, under the name they have now.
    const nameById = new Map(suppliers.map(s => [s.id, s.name.trim()]));

    completed.forEach(pinv => {
      const net = getSafeAmount(pinv, ['netTotal', 'total']);
      const disc = Number(pinv.discount || 0);
      totalPurchases += net;
      totalPurchaseDiscounts += disc;

      const sName = (pinv.supplierId && nameById.get(pinv.supplierId)) || (pinv.supplierName || 'مورد غير محدد').trim();
      const sCur = supplierMap.get(sName) || { name: sName, count: 0, totalNet: 0, discount: 0, lastDate: '' };
      sCur.count += 1;
      sCur.totalNet += net;
      sCur.discount += disc;
      if (pinv.date && (!sCur.lastDate || String(pinv.date) > sCur.lastDate)) {
        sCur.lastDate = String(pinv.date);
      }
      supplierMap.set(sName, sCur);

      if (Array.isArray(pinv.items)) {
        pinv.items.forEach((it) => {
          const itemName = (it.itemName || '').trim();
          const unitPrice = Number(it.unitPrice || 0);
          const qty = Number(it.qty || 0);
          const totalPrice = Number(it.totalPrice || unitPrice * qty);
          if (!itemName) return;

          const pDate = String(pinv.date || '');
          const cur = materialPriceMap.get(itemName);
          if (!cur) {
            materialPriceMap.set(itemName, {
              name: itemName,
              unit: it.unit || '--',
              totalQty: qty,
              totalSpend: totalPrice,
              minPrice: unitPrice,
              maxPrice: unitPrice,
              firstDate: pDate,
              firstPrice: unitPrice,
              latestDate: pDate,
              latestPrice: unitPrice,
              occurrences: 1
            });
          } else {
            cur.totalQty += qty;
            cur.totalSpend += totalPrice;
            cur.occurrences += 1;
            if (unitPrice > 0 && (cur.minPrice === 0 || unitPrice < cur.minPrice)) cur.minPrice = unitPrice;
            if (unitPrice > cur.maxPrice) cur.maxPrice = unitPrice;
            if (pDate && (!cur.firstDate || pDate < cur.firstDate)) {
              cur.firstDate = pDate;
              cur.firstPrice = unitPrice;
            }
            if (pDate && (!cur.latestDate || pDate >= cur.latestDate)) {
              cur.latestDate = pDate;
              cur.latestPrice = unitPrice;
            }
          }
        });
      }
    });

    const suppliersList = Array.from(supplierMap.values()).sort((a, b) => b.totalNet - a.totalNet);
    const materialsList = Array.from(materialPriceMap.values())
      .map(m => {
        const changePct = m.firstPrice > 0 && m.occurrences > 1
          ? ((m.latestPrice - m.firstPrice) / m.firstPrice) * 100
          : 0;
        return { ...m, changePct };
      })
      .sort((a, b) => b.totalSpend - a.totalSpend);

    // Shipping & Drivers
    const filteredShipping = (shippingOrders || []).filter(so => so && isWithinDateRange(so.date, startDate, endDate));
    const driverInfoMap = new Map<string, Driver>();
    (drivers || []).forEach(d => {
      if (d?.name) driverInfoMap.set(d.name.trim(), d);
    });

    const driverTripsMap = new Map<string, { name: string; truckNumber: string; trips: number; itemsShipped: number }>();
    const destMap = new Map<string, number>();

    filteredShipping.forEach(so => {
      const dName = (so.driver?.name || so.driverName || 'سائق غير محدد').trim();
      const truck = so.driver?.truckNumber || so.truckNumber || driverInfoMap.get(dName)?.truckNumber || '--';
      const itemsCount = Array.isArray(so.items) ? so.items.length : 0;

      const curD = driverTripsMap.get(dName) || { name: dName, truckNumber: truck, trips: 0, itemsShipped: 0 };
      curD.trips += 1;
      curD.itemsShipped += itemsCount;
      driverTripsMap.set(dName, curD);

      const dest = (so.destination || 'غير محددة').trim();
      destMap.set(dest, (destMap.get(dest) || 0) + 1);
    });

    const driversRanking = Array.from(driverTripsMap.values()).sort((a, b) => b.trips - a.trips);
    const destinationsRanking = Array.from(destMap.entries())
      .map(([dest, count]) => ({ dest, count }))
      .sort((a, b) => b.count - a.count);

    return {
      completedCount: completed.length,
      draftCount: drafts.length,
      totalPurchases,
      totalPurchaseDiscounts,
      suppliersList,
      materialsList,
      shippingCount: filteredShipping.length,
      driversRanking,
      destinationsRanking
    };
  }, [purchaseInvoices, suppliers, shippingOrders, drivers, startDate, endDate]);

  const filteredMaterials = useMemo(() => {
    const q = materialSearch.trim().toLowerCase();
    if (!q) return data.materialsList;
    return data.materialsList.filter(m => m.name.toLowerCase().includes(q));
  }, [data.materialsList, materialSearch]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="المشتريات المعتمدة"
          value={canViewFinancials ? `${formatCurrency(data.totalPurchases)} د.ل` : `${data.completedCount} فاتورة`}
          subtitle={`${data.completedCount} فاتورة | خصومات: ${canViewFinancials ? formatCurrency(data.totalPurchaseDiscounts) : '--'}`}
          icon={ShoppingBag}
          theme="amber"
        />
        <KpiCard
          title="فواتير مشتريات مسودة"
          value={`${data.draftCount} مسودة`}
          subtitle="بانتظار الاعتماد والاستكمال"
          icon={AlertCircle}
          theme={data.draftCount > 0 ? 'rose' : 'slate'}
        />
        <KpiCard
          title="أوامر النقل والشحن"
          value={`${data.shippingCount} رحلة`}
          subtitle={`سائقون نشطون: ${data.driversRanking.length}`}
          icon={Truck}
          theme="blue"
        />
        <KpiCard
          title="أكثر وجهة شحناً"
          value={data.destinationsRanking[0]?.dest || '--'}
          subtitle={data.destinationsRanking[0] ? `${data.destinationsRanking[0].count} أمر نقل` : 'لا توجد رحلات'}
          icon={MapPin}
          theme="teal"
        />
      </div>

      {/* Suppliers & Shipping Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
          <h3 className="font-black text-ink text-base mb-1">كبار الموردين</h3>
          <p className="text-xs text-ink-muted mb-4">أكثر الموردين تعاملاً من حيث القيمة وعدد فواتير الشراء</p>
          <HorizontalBarList
            items={data.suppliersList.slice(0, 7).map(s => ({
              id: s.name,
              label: s.name,
              value: canViewFinancials ? s.totalNet : s.count,
              displayValue: canViewFinancials ? `${formatCurrency(s.totalNet)} د.ل (${s.count})` : `${s.count} فاتورة`,
              subLabel: `آخر فاتورة: ${s.lastDate || '--'}`
            }))}
            emptyMessage="لا توجد فواتير مشتريات معتمدة في هذه الفترة"
          />
        </div>

        <div className="rounded-card border border-border-subtle bg-surface-card p-5 shadow-card space-y-6">
          <div>
            <h3 className="font-black text-ink text-base mb-1">أداء السائقين وأوامر النقل</h3>
            <p className="text-xs text-ink-muted mb-4">عدد الرحلات والوحدات المنقولة لكل سائق</p>
            <HorizontalBarList
              items={data.driversRanking.slice(0, 5).map(d => ({
                id: d.name,
                label: d.name,
                value: d.trips,
                displayValue: `${d.trips} رحلة (${d.itemsShipped} بند)`,
                subLabel: d.truckNumber !== '--' ? `شاحنة: ${d.truckNumber}` : undefined
              }))}
              emptyMessage="لا توجد أوامر نقل مسجلة في هذه الفترة"
            />
          </div>

          {data.destinationsRanking.length > 0 && (
            <div className="pt-4 border-t border-border-subtle">
              <div className="text-xs font-black text-ink mb-2">أهم الوجهات:</div>
              <div className="flex flex-wrap gap-2">
                {data.destinationsRanking.slice(0, 8).map(d => (
                  <span key={d.dest} className="text-xs font-bold bg-surface-muted text-ink px-3 py-1 rounded-full border border-border-subtle">
                    {d.dest} <span className="whitespace-nowrap text-brand-ink font-mono ms-1">({d.count})</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {canViewFinancials && <PartyBalancesSection partyType="supplier" asOf={endDate} viewMode={viewMode} />}

      <MaterialPriceVarianceSection
        materials={filteredMaterials}
        materialSearch={materialSearch}
        onSearchChange={setMaterialSearch}
        canViewFinancials={canViewFinancials}
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
      />
    </div>
  );
};
