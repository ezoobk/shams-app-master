import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownUp, BarChart3, Boxes, ClipboardCheck, Hammer, Megaphone, PackageX, Power, Scale, Search, Wallet, Warehouse as WarehouseIcon } from 'lucide-react';
import { updateInventorySettings } from '../../api/inventoryApi';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { StatCard } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input, Select } from '../../components/ui/Field';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SubTabNav } from '../../components/ui/SubTabNav';
import { isKitKind, normalizeMaterialId } from '../../config/compositeMaterials';
import { EPS, formatQty, roundQty, stockIn, stockLevel, stockMap } from '../../config/inventory';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useNavigation } from '../../context/NavigationContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatters';
import { normalizeSearchText } from '../../utils/searchText';
import { ActivateInventory } from './ActivateInventory';
import { Assemblies } from './Assemblies';
import { StockAdjustments } from './StockAdjustments';
import { StockLevelBadge } from './StockBadge';
import { StockCountModal } from './StockCountModal';
import { StockItemModal } from './StockItemModal';
import { StockMovements } from './StockMovements';
import { StockReport } from './StockReport';
import { Warehouses } from './Warehouses';

type Tab = 'balances' | 'movements' | 'adjustments' | 'warehouses' | 'assemblies' | 'report';
type Show = 'all' | 'short' | 'negative' | 'untracked';
const PAGE = 50;

/** Stock: what is on hand, how it moved, and the counts that corrected it. */
export function InventoryView() {
  const { hasPermission } = useAuth();
  const { masterMaterials, materialCategories } = useMaterials();
  const { state, error, refresh, severalWarehouses } = useInventory();
  const { navigate } = useNavigation();
  const { hasFeature } = useSubscription();
  const toast = useToast();
  const confirm = useConfirm();
  const [tab, setTab] = useState<Tab>('balances');
  const [show, setShow] = useState<Show>('all');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [warehouse, setWarehouse] = useState('');
  const [page, setPage] = useState(1);
  const [counting, setCounting] = useState<'set' | 'add' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const canAdjust = hasPermission('inventory', 'adjust');
  const canManage = hasPermission('inventory', 'manage');
  const canSeeProfit = hasPermission('inventory', 'view_costs');
  const canRequest = hasFeature('public_requests') && hasPermission('publicRequests', 'create');
  const shownWarehouse = severalWarehouses && state?.warehouses.some((w) => w.id === warehouse) ? warehouse : '';

  const rows = useMemo(() => {
    const items = stockMap(state?.items ?? []);
    const held = stockMap(stockIn(state?.items ?? [], shownWarehouse).map((i) => (shownWarehouse ? { ...i, value: i.qty * (i.avgCost ?? 0) } : i)));
    return masterMaterials
      .filter((m) => !isKitKind(m.kind))
      // `item` is the company's balance, which the reorder level is for; `held` is what the chosen warehouse has of it.
      .map((material) => ({ material, id: normalizeMaterialId(material.id), item: items.get(normalizeMaterialId(material.id)), held: held.get(normalizeMaterialId(material.id)) }))
      // A stopped material stays while something of it is left.
      .filter((r) => r.material.isActive !== false || (r.item && r.item.qty !== 0))
      .sort((a, b) => a.material.name.localeCompare(b.material.name, 'ar'));
  }, [masterMaterials, state, shownWarehouse]);

  const tracked = rows.filter((r) => r.item);
  const isShort = (r: (typeof rows)[number]) => !!r.item && r.item.reorderLevel != null && stockLevel(r.item) !== 'ok';
  const negativeIn = (r: (typeof rows)[number]) =>
    state?.warehouses.filter((w) => (!shownWarehouse || w.id === shownWarehouse) && (r.item?.byWarehouse[w.id] ?? 0) < -EPS) ?? [];
  const isNegative = (r: (typeof rows)[number]) => !!r.item && (negativeIn(r).length > 0 || (!shownWarehouse && stockLevel(r.item) === 'negative'));
  const words = normalizeSearchText(query).split(' ').filter(Boolean);
  const found = rows.filter((r) => {
    if (show === 'untracked' ? r.item : !r.item) return false;
    if (show === 'short' && !isShort(r)) return false;
    if (show === 'negative' && !isNegative(r)) return false;
    if (category && r.material.categoryId !== category) return false;
    const text = normalizeSearchText([r.material.name, r.material.shortName, r.material.code, r.material.barcode].filter(Boolean).join(' '));
    return words.every((w) => text.includes(w));
  });
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const current = Math.min(page, pages);
  const costs = !!state?.costsVisible;
  const total = tracked.reduce((sum, r) => sum + (r.held?.value ?? 0), 0);
  const choose = (next: Show) => {
    setShow(show === next ? 'all' : next);
    setPage(1);
  };
  const opened = openId ? rows.find((r) => r.id === openId) : undefined;

  /** Opens the public request form with what is missing of this material: enough to reach twice its reorder level. */
  const requestPurchase = ({ material, item }: (typeof rows)[number]) =>
    navigate('publicRequests', {
      purchaseRequest: { item: material.name, quantity: Math.max(1, roundQty(2 * (item?.reorderLevel ?? 0) - (item?.qty ?? 0))), unit: material.unit || '' },
    });

  const turnOff = async () => {
    const ok = await confirm({
      title: 'إيقاف المخزون',
      message: 'لن يُسجل البيع والشراء والصرف في المخزون بعد الآن. تبقى الحركات السابقة، ولتشغيله من جديد ستحتاج إلى جرد كامل.',
      confirmLabel: 'إيقاف المخزون',
      variant: 'danger',
    });
    if (!ok) return;
    const res = await updateInventorySettings({ enabled: false });
    if (!res.success) toast.error(res.error || 'تعذر الإيقاف.');
    else toast.success('توقف المخزون');
    await refresh();
  };

  return (
    <PageContainer>
      <PageHeader
        title="المخزون"
        subtitle="ما عندك من المواد، وأين ذهبت كل كمية"
        icon={Boxes}
        actions={
          state?.enabled && canAdjust ? (
            <>
              <Button variant="secondary" icon={Scale} disabled={tracked.length === 0} onClick={() => setCounting('add')}>
                تسوية
              </Button>
              <Button data-guide="inv-count" icon={ClipboardCheck} disabled={tracked.length === 0} onClick={() => setCounting('set')}>
                جرد
              </Button>
            </>
          ) : undefined
        }
      />

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
          {error}
          <Button size="sm" variant="secondary" onClick={() => void refresh()}>
            إعادة المحاولة
          </Button>
        </div>
      )}

      {!state ? (
        !error && <LoadingSkeleton />
      ) : !state.enabled ? (
        <ActivateInventory again={state.everEnabled} canManage={canManage} />
      ) : (
        <>
          <SubTabNav
            ariaLabel="أقسام المخزون"
            className="mb-0"
            tabs={[
              { id: 'balances', label: 'الأرصدة', icon: Boxes },
              { id: 'movements', label: 'الحركة', icon: ArrowDownUp },
              { id: 'adjustments', label: 'الجرد والتسويات', icon: ClipboardCheck },
              { id: 'warehouses', label: 'المخازن', icon: WarehouseIcon },
              ...(masterMaterials.some((m) => m.kind === 'semi') ? [{ id: 'assemblies', label: 'التصنيع المسبق', icon: Hammer }] : []),
              ...(canSeeProfit ? [{ id: 'report', label: 'الأرباح والتكاليف', icon: BarChart3 }] : []),
            ]}
            activeTab={tab}
            onChange={(id) => setTab(id as Tab)}
          />
          {tab === 'movements' && <StockMovements />}
          {tab === 'adjustments' && <StockAdjustments />}
          {tab === 'warehouses' && <Warehouses canManage={canManage} canAdjust={canAdjust} />}
          {tab === 'assemblies' && <Assemblies canAdjust={canAdjust} />}
          {tab === 'report' && canSeeProfit && <StockReport />}
          {tab === 'balances' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard label="مواد متابَعة" value={tracked.length} icon={Boxes} />
                <StatCard label="نواقص" value={rows.filter(isShort).length} icon={PackageX} active={show === 'short'} onClick={() => choose('short')} note="وصلت حد الطلب" />
                <StatCard label="رصيد سالب" value={rows.filter(isNegative).length} icon={AlertTriangle} active={show === 'negative'} onClick={() => choose('negative')} note="بيعت قبل تسجيل شرائها" />
                {costs && (
                  <div data-guide="inv-costs">
                    <StatCard className="h-full" label="قيمة المخزون" value={<span dir="ltr">{formatCurrency(total)}</span>} icon={Wallet} note="بمتوسط التكلفة" />
                  </div>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                  <Input
                    type="search"
                    className="ps-9"
                    aria-label="البحث في المخزون"
                    placeholder="ابحث بالاسم أو الكود أو الباركود"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                {materialCategories.length > 0 && (
                  <Select className="sm:w-48" aria-label="التصنيف" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="">كل التصنيفات</option>
                    {materialCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                )}
                {severalWarehouses && (
                  <Select
                    className="sm:w-48"
                    aria-label="المخزن"
                    value={shownWarehouse}
                    onChange={(e) => {
                      setWarehouse(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">كل المخازن</option>
                    {state.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </Select>
                )}
                <Select
                  className="sm:w-48"
                  aria-label="عرض"
                  value={show}
                  onChange={(e) => {
                    setShow(e.target.value as Show);
                    setPage(1);
                  }}
                >
                  <option value="all">المواد المتابَعة</option>
                  <option value="short">النواقص</option>
                  <option value="negative">الرصيد السالب</option>
                  <option value="untracked">غير المتابَعة</option>
                </Select>
              </div>
              {found.length === 0 ? (
                <EmptyState
                  icon={Boxes}
                  title={show === 'short' ? 'لا توجد نواقص' : show === 'negative' ? 'لا يوجد رصيد سالب' : 'لا توجد مواد'}
                  description={show === 'short' ? 'حدّد «حد الطلب» لكل مادة لتظهر هنا عندما تقل.' : undefined}
                />
              ) : (
                <div data-guide="inv-list" className="overflow-x-auto border border-border-subtle rounded-card bg-surface-card">
                  <table className="w-full text-sm">
                    <thead className="bg-surface-muted text-ink-muted">
                      <tr>
                        <th className="px-3 py-2.5 text-start font-bold">المادة</th>
                        <th className="px-3 py-2.5 text-center font-bold">الرصيد</th>
                        <th className="px-3 py-2.5 text-center font-bold hidden sm:table-cell">حد الطلب</th>
                        {costs && <th className="px-3 py-2.5 text-center font-bold hidden md:table-cell">متوسط التكلفة</th>}
                        {costs && <th className="px-3 py-2.5 text-center font-bold hidden sm:table-cell">القيمة</th>}
                        <th className="px-3 py-2.5 text-center font-bold hidden lg:table-cell">آخر شراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {found.slice((current - 1) * PAGE, current * PAGE).map(({ material, id, item, held }) => (
                        <tr key={id} className="hover:bg-surface-muted/60 cursor-pointer" onClick={() => setOpenId(id)}>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              className="font-bold text-ink text-start hover:underline focus-visible:outline-2 focus-visible:outline-brand-primary rounded"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenId(id);
                              }}
                            >
                              {material.name}
                            </button>
                            {item && (
                              <span className="ms-2">
                                {severalWarehouses && item.qty >= 0 && negativeIn({ material, id, item, held }).length > 0 ? (
                                  <Badge tone="danger">سالب في {negativeIn({ material, id, item, held }).map((w) => w.name).join('، ')}</Badge>
                                ) : (
                                  <StockLevelBadge item={item} />
                                )}
                              </span>
                            )}
                            {show === 'short' && canRequest && (
                              <Button
                                size="sm"
                                variant="soft"
                                icon={Megaphone}
                                className="ms-2"
                                title="ينشر حاجتك في صفحة «طلبات شراء» ليقدم الموردون عروضهم"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  requestPurchase({ material, id, item, held });
                                }}
                              >
                                طلب شراء عام
                              </Button>
                            )}
                            {material.code && (
                              <span className="block text-xs text-ink-muted" dir="ltr">
                                {material.code}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            {item ? (
                              <>
                                <span className={`font-bold tabular-nums ${(held?.qty ?? 0) < 0 ? 'text-danger-ink' : 'text-ink'}`} dir="ltr">
                                  {formatQty(held?.qty ?? 0)}
                                </span>{' '}
                                <span className="text-xs text-ink-muted">{material.unit}</span>
                              </>
                            ) : (
                              <span className="text-ink-muted">غير متابَعة</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center tabular-nums hidden sm:table-cell" dir="ltr">
                            {item?.reorderLevel == null ? '—' : formatQty(item.reorderLevel)}
                          </td>
                          {costs && (
                            <td className="px-3 py-2.5 text-center tabular-nums hidden md:table-cell" dir="ltr">
                              {item?.avgCost == null ? '—' : formatCurrency(item.avgCost)}
                            </td>
                          )}
                          {costs && (
                            <td className="px-3 py-2.5 text-center tabular-nums hidden sm:table-cell" dir="ltr">
                              {held ? formatCurrency(held.value ?? 0) : '—'}
                            </td>
                          )}
                          <td className="px-3 py-2.5 text-center tabular-nums hidden lg:table-cell" dir="ltr">
                            {item?.lastPurchaseOn ?? '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Pagination currentPage={current} totalPages={pages} onPageChange={setPage} />
              {canManage && (
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" icon={Power} onClick={() => void turnOff()}>
                    إيقاف المخزون
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {counting && (
        <StockCountModal
          mode={counting}
          rows={tracked.map((r) => ({ id: r.id, name: r.material.name, unit: r.material.unit || '', code: r.material.code, barcode: r.material.barcode, byWarehouse: r.item!.byWarehouse }))}
          onClose={() => setCounting(null)}
          onSaved={() => setTab('adjustments')}
        />
      )}
      {opened && <StockItemModal material={opened.material} item={opened.item} canAdjust={canAdjust} onClose={() => setOpenId(null)} />}
    </PageContainer>
  );
}
