import { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Plus,
  Check,
  Package,
  FileText,
  Factory,
  Filter,
  CheckSquare,
  Square,
  Calendar,
  Layers,
  Clock,
} from 'lucide-react';
import { batchQtyOf, isBatchLine, readyQtyOf } from '../../config/productionBatch';
import { formatCurrency, parseDateSafely } from '../../utils/formatters';
import { useProductFields } from '../../hooks/useProductFields';
import { getPrimaryFieldLabel } from '../../config/industryProfiles';
import { ProductSpecsInline } from '../../components/ui/ProductSpecsInline';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input, Select } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';

export interface PickerItemBase {
  code?: string | null;
  barcode?: string | null;
  id?: string | number;
  name?: string;
  shortName?: string;
  unit?: string;
  defaultPrice?: number;
  worksOfIds?: string[];
  desc?: string;
  chassis?: string;
  length?: string | number;
  width?: string | number;
  height?: string | number;
  sellPrice?: number;
  categoryId?: string | null;
  serialNumber?: string;
  mfgStatus?: string;
  status?: string;
  batchQty?: number;
  readyQty?: number;
  /** Pieces of a batch not sold yet. */
  availableQty?: number;
  notes?: string;
  woId?: string;
  date?: string;
  lastUpdated?: string;
}

interface InvoiceItemPickerModalProps<T extends PickerItemBase = PickerItemBase> {
  isOpen: boolean;
  onClose: () => void;
  type: 'materials' | 'estimatesOrProducts';
  invoiceType: 'مبدئية' | 'نهائية';
  availableItems: T[];
  onAddSingle: (item: T) => void;
  onAddMultiple: (items: T[]) => void;
  estimateCategories?: { id: string; name: string }[];
}

export function InvoiceItemPickerModal<T extends PickerItemBase>({
  isOpen,
  onClose,
  type,
  invoiceType,
  availableItems,
  onAddSingle,
  onAddMultiple,
  estimateCategories = [],
}: InvoiceItemPickerModalProps<T>) {
  const { fields: productFields } = useProductFields();
  const primaryLabel = getPrimaryFieldLabel(productFields);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUnit, setSelectedUnit] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'lastUpdated' | 'dateDesc' | 'dateAsc'>('lastUpdated');
  const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set());
  const [addedIds, setAddedIds] = useState<Set<string | number>>(new Set());

  // Reset local state when modal opens or type changes
  useEffect(() => {
    if (isOpen) {
      setSearchTerm('');
      setSelectedUnit('all');
      setSelectedCategory('all');
      setSortBy('lastUpdated');
      setSelectedIds(new Set());
      setAddedIds(new Set());
    }
  }, [isOpen, type]);

  // Extract unique units for materials filter
  const availableUnits = useMemo(() => {
    if (type !== 'materials') return [];
    const units = new Set<string>();
    availableItems.forEach((item) => {
      if (item.unit && item.unit.trim()) {
        units.add(item.unit.trim());
      }
    });
    return Array.from(units);
  }, [availableItems, type]);

  // Helper to get item's unique key for selection
  const getItemKey = (item: T): string | number => {
    if (type === 'materials') return item.id ?? '';
    if (invoiceType === 'مبدئية') return item.id || `${item.desc}_${item.chassis}`;
    return item.serialNumber || item.id || '';
  };

  // Filtered items
  const filteredItems = useMemo(() => {
    let result = availableItems;

    // Filter by unit (for materials)
    if (type === 'materials' && selectedUnit !== 'all') {
      result = result.filter((item) => (item.unit || '').trim() === selectedUnit);
    }

    // Filter by category (for estimates)
    if (type === 'estimatesOrProducts' && invoiceType === 'مبدئية' && selectedCategory !== 'all') {
      result = result.filter((item) => item.categoryId === selectedCategory);
    }

    // Text search filter
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      result = result.filter((item) => {
        if (type === 'materials') {
          return (
            (item.name && item.name.toLowerCase().includes(q)) ||
            (item.shortName && item.shortName.toLowerCase().includes(q)) ||
            (item.code && item.code.toLowerCase().includes(q)) ||
            (item.barcode && item.barcode.toLowerCase().includes(q)) ||
            (item.unit && item.unit.toLowerCase().includes(q)) ||
            String(item.defaultPrice || '').includes(q)
          );
        } else if (invoiceType === 'مبدئية') {
          return (
            (item.desc && item.desc.toLowerCase().includes(q)) ||
            (item.chassis && item.chassis.toLowerCase().includes(q)) ||
            String(item.length || '').includes(q) ||
            String(item.width || '').includes(q) ||
            String(item.height || '').includes(q) ||
            String(item.sellPrice || '').includes(q)
          );
        } else {
          // Final invoice: products from work orders
          return (
            (item.serialNumber && item.serialNumber.toLowerCase().includes(q)) ||
            (item.desc && item.desc.toLowerCase().includes(q)) ||
            (item.chassis && item.chassis.toLowerCase().includes(q)) ||
            (item.notes && item.notes.toLowerCase().includes(q)) ||
            (item.woId && item.woId.toLowerCase().includes(q))
          );
        }
      });
    }

    // Date sorting (Default: lastUpdated descending)
    result = [...result].sort((a, b) => {
      const getTimestamp = (item: T, mode: 'lastUpdated' | 'dateDesc' | 'dateAsc') => {
        if (mode === 'lastUpdated') {
          const val = item.lastUpdated || item.date || item.id;
          return parseDateSafely(String(val || '')).getTime();
        } else {
          const val = item.date || item.id || item.lastUpdated;
          return parseDateSafely(String(val || '')).getTime();
        }
      };

      if (sortBy === 'lastUpdated') {
        const timeA = getTimestamp(a, 'lastUpdated');
        const timeB = getTimestamp(b, 'lastUpdated');
        if (timeB !== timeA) return timeB - timeA;
        return String(b.id || '').localeCompare(String(a.id || ''));
      } else if (sortBy === 'dateDesc') {
        const timeA = getTimestamp(a, 'dateDesc');
        const timeB = getTimestamp(b, 'dateDesc');
        if (timeB !== timeA) return timeB - timeA;
        return String(b.id || '').localeCompare(String(a.id || ''));
      } else if (sortBy === 'dateAsc') {
        const timeA = getTimestamp(a, 'dateAsc');
        const timeB = getTimestamp(b, 'dateAsc');
        if (timeA !== timeB) return timeA - timeB;
        return String(a.id || '').localeCompare(String(b.id || ''));
      }
      return 0;
    });

    return result;
  }, [availableItems, searchTerm, selectedUnit, selectedCategory, sortBy, type, invoiceType]);

  if (!isOpen) return null;

  // Toggle selection for multiple addition
  const toggleSelectItem = (key: string | number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds(new Set());
    } else {
      const allKeys = new Set(filteredItems.map((item) => getItemKey(item)));
      setSelectedIds(allKeys);
    }
  };

  // Add single item handler
  const handleAddSingleClick = (item: T) => {
    const key = getItemKey(item);
    setAddedIds((prev) => new Set(prev).add(key));
    onAddSingle(item);
  };

  // Add multiple items handler
  const handleAddMultipleClick = () => {
    const itemsToAdd = filteredItems.filter((item) => selectedIds.has(getItemKey(item)));
    if (itemsToAdd.length === 0) return;
    onAddMultiple(itemsToAdd);
    setSelectedIds(new Set());
    onClose();
  };

  const isMaterialType = type === 'materials';
  const isEstimateType = type === 'estimatesOrProducts' && invoiceType === 'مبدئية';
  const isReadyProductType = type === 'estimatesOrProducts' && invoiceType === 'نهائية';

  const allSelected = selectedIds.size === filteredItems.length && filteredItems.length > 0;
  const priceOf = (item: T) =>
    isMaterialType
      ? formatCurrency(item.defaultPrice || 0) + ' د.ل'
      : isEstimateType
        ? formatCurrency(item.sellPrice || 0) + ' د.ل'
        : item.sellPrice
          ? formatCurrency(item.sellPrice) + ' د.ل'
          : '';
  const dateAr = (v?: string) => (v ? parseDateSafely(v).toLocaleDateString('ar-LY') : '');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      title={
        <span className="flex flex-wrap items-center gap-2">
          {isMaterialType && <Package className="w-5 h-5 text-brand-primary" aria-hidden="true" />}
          {isEstimateType && <FileText className="w-5 h-5 text-brand-primary" aria-hidden="true" />}
          {isReadyProductType && <Factory className="w-5 h-5 text-brand-primary" aria-hidden="true" />}
          {isMaterialType && 'اختيار مواد من المخزن'}
          {isEstimateType && 'اختيار من التقديرات المعتمدة'}
          {isReadyProductType && 'اختيار منتجات من أوامر التصنيع'}
          <Badge tone="neutral">
            <span className="tabular-nums">{filteredItems.length}</span> متاح
          </Badge>
        </span>
      }
      description={
        isMaterialType
          ? 'اختر المواد لإدراجها في الفاتورة (يمكن إضافة المادة نفسها أكثر من مرة بدرجة أو قياسات مختلفة)'
          : isEstimateType
            ? 'اختر التقدير لإدراجه بالفاتورة المبدئية مع كامل أبعاده ومواصفاته'
            : 'اختر منتجاً غير مباع من جدول أوامر التصنيع لإدراجه في الفاتورة النهائية'
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="text-xs text-ink-muted" role="status">
            {selectedIds.size > 0 ? (
              <span className="text-brand-ink font-semibold">
                تم تحديد <span className="tabular-nums">{selectedIds.size}</span> عنصر
              </span>
            ) : (
              <span>انقر على أي عنصر لتحديده أو اضغط زر «إضافة» للإدراج الفوري</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              إغلاق
            </Button>
            {selectedIds.size > 0 && (
              <Button icon={Plus} onClick={handleAddMultipleClick}>
                إضافة العناصر المحددة (<span className="tabular-nums">{selectedIds.size}</span>)
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-wrap items-end gap-3 pb-4 mb-4 border-b border-border-subtle">
        <div className="relative flex-1 min-w-56">
          <Search
            className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="بحث"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              isMaterialType
                ? 'بحث باسم المادة، الرمز، الوحدة...'
                : isEstimateType
                  ? `بحث ببيان التقدير${primaryLabel ? `، ${primaryLabel}` : ''}...`
                  : `بحث برقم السيريال S/N، البيان${primaryLabel ? `، ${primaryLabel}` : ''}...`
            }
            className="ps-9"
          />
        </div>

        {isMaterialType && availableUnits.length > 0 && (
          <label className="flex flex-col gap-1 text-xs text-ink-muted">
            <span className="flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" aria-hidden="true" /> الوحدة
            </span>
            <Select value={selectedUnit} onChange={(e) => setSelectedUnit(e.target.value)} className="w-auto text-sm">
              <option value="all">كل الوحدات</option>
              {availableUnits.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </Select>
          </label>
        )}

        {isEstimateType && estimateCategories.length > 0 && (
          <label className="flex flex-col gap-1 text-xs text-ink-muted">
            <span className="flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" /> التصنيف
            </span>
            <Select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-auto text-sm"
            >
              <option value="all">كل التصنيفات</option>
              {estimateCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          </label>
        )}

        <label className="flex flex-col gap-1 text-xs text-ink-muted">
          <span className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" /> الترتيب
          </span>
          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'lastUpdated' | 'dateDesc' | 'dateAsc')}
            className="w-auto text-sm"
          >
            <option value="lastUpdated">الأحدث حسب آخر تحديث (افتراضي)</option>
            <option value="dateDesc">تاريخ الإنشاء (الأحدث أولاً)</option>
            <option value="dateAsc">تاريخ الإنشاء (الأقدم أولاً)</option>
          </Select>
        </label>

        {filteredItems.length > 0 && (
          <Button
            variant="secondary"
            icon={allSelected ? CheckSquare : Square}
            onClick={toggleSelectAll}
            aria-pressed={allSelected}
          >
            {allSelected ? 'إلغاء تحديد الكل' : 'تحديد الكل'}
          </Button>
        )}
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState
          icon={Search}
          title={
            availableItems.length === 0
              ? isReadyProductType
                ? 'لا توجد منتجات غير مباعة متاحة في أوامر التصنيع، أو جميع المنتجات مضافة للفاتورة بالفعل.'
                : 'جميع البنود مضافة بالفعل إلى الفاتورة، أو لا توجد عناصر مسجلة.'
              : 'لا توجد نتائج مطابقة لشروط البحث أو التصفية.'
          }
          action={
            searchTerm ? (
              <Button variant="ghost" size="sm" onClick={() => setSearchTerm('')}>
                إعادة ضبط البحث
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="space-y-2">
          {filteredItems.map((item) => {
            const key = getItemKey(item);
            const isSelected = selectedIds.has(key);
            const isJustAdded = addedIds.has(key);
            const label = isMaterialType
              ? item.name
              : isReadyProductType
                ? `${item.serialNumber} ${item.desc ?? ''}`
                : item.desc;
            const ready = item.mfgStatus === 'جاهز' || item.status === 'جاهز';

            return (
              <li
                key={key}
                onClick={() => toggleSelectItem(key)}
                className={`p-3 rounded-control border transition-colors cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-brand-soft border-brand-primary'
                    : 'bg-surface-card border-border-subtle hover:bg-surface-muted'
                }`}
              >
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`تحديد ${label ?? ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelectItem(key);
                    }}
                    className="p-0.5 -m-0.5 rounded-control shrink-0 focus-visible:outline-2 focus-visible:outline-brand-primary"
                  >
                    {isSelected ? (
                      <CheckSquare className="w-5 h-5 text-brand-primary" aria-hidden="true" />
                    ) : (
                      <Square className="w-5 h-5 text-ink-muted" aria-hidden="true" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    {isMaterialType && (
                      <>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-ink text-sm">{item.name}</span>
                          {item.shortName && <Badge tone="neutral">{item.shortName}</Badge>}
                          <Badge tone="info">{item.unit || 'قطعة'}</Badge>
                        </div>
                        {(item.worksOfIds?.length ?? 0) > 0 && (
                          <div className="text-xs text-ink-muted mt-1">مرتبطة بأعمال تصنيع</div>
                        )}
                      </>
                    )}

                    {isEstimateType && (
                      <>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-ink text-sm">{item.desc}</span>
                          <ProductSpecsInline
                            item={item}
                            exclude={['length', 'width', 'height']}
                            className="text-xs bg-brand-soft text-brand-ink px-2 py-0.5 rounded-full font-medium"
                            valueClassName=""
                          />
                        </div>
                        <div className="text-xs text-ink-muted mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <ProductSpecsInline
                            item={item}
                            exclude={['chassis']}
                            className="bg-surface-muted px-2 py-0.5 rounded-control text-ink tabular-nums"
                            valueClassName=""
                          />
                          {item.date && (
                            <span className="flex items-center gap-1 whitespace-nowrap">
                              <Calendar className="w-3 h-3" aria-hidden="true" />
                              {dateAr(item.date)}
                            </span>
                          )}
                          {item.lastUpdated && item.lastUpdated !== item.date && (
                            <span className="flex items-center gap-1 whitespace-nowrap">
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              تحديث: {dateAr(item.lastUpdated)}
                            </span>
                          )}
                        </div>
                      </>
                    )}

                    {isReadyProductType && (
                      <>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="brand">
                            S/N: <span dir="ltr">{item.serialNumber}</span>
                          </Badge>
                          <span className="font-semibold text-ink text-sm">{item.desc}</span>
                          <Badge tone={ready ? 'success' : 'warning'}>
                            {isBatchLine(item)
                              ? `جاهز ${readyQtyOf(item)} من ${batchQtyOf(item)}`
                              : item.mfgStatus || (item.status === 'جاهز' ? 'جاهز' : 'قيد التصنيع')}
                          </Badge>
                          <Badge tone="info">{isBatchLine(item) ? `المتبقي للبيع: ${item.availableQty ?? 0}` : 'غير مباعة'}</Badge>
                          {item.woId && (
                            <Badge tone="neutral">
                              <span dir="ltr">{item.woId}</span>
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-ink-muted mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <ProductSpecsInline item={item} valueClassName="font-semibold text-ink" />
                          {item.notes && (
                            <span>
                              ملاحظات: <span className="text-ink">{item.notes}</span>
                            </span>
                          )}
                          {(item.date || item.lastUpdated) && (
                            <span className="flex items-center gap-1 whitespace-nowrap">
                              <Calendar className="w-3 h-3" aria-hidden="true" />
                              {dateAr(item.lastUpdated || item.date)}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                  <span className="font-bold text-sm text-ink tabular-nums whitespace-nowrap">{priceOf(item)}</span>
                  <Button
                    size="sm"
                    variant={isJustAdded ? 'soft' : 'secondary'}
                    icon={isJustAdded ? Check : Plus}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddSingleClick(item);
                    }}
                    title="إضافة هذا البند مباشرة للفاتورة"
                  >
                    {isJustAdded ? 'تمت الإضافة' : 'إضافة'}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
