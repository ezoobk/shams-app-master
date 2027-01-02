import { activeMaterials } from '../../../../config/materialDetails';
import { normalizePriceTiers } from '../../../../config/linePricing';
import { useEffect, useMemo, useState } from 'react';
import { apiCalculateInvoice } from '../../../../api/client';
import { useAuth } from '../../../../context/AuthContext';
import { useEstimates } from '../../../../context/EstimatesContext';
import { useInvoices } from '../../../../context/InvoicesContext';
import { useMaterials } from '../../../../context/MaterialsContext';
import { useNavigation } from '../../../../context/NavigationContext';
import { usePrint } from '../../../../context/PrintContext';
import { useShippingOrders } from '../../../../context/ShippingOrdersContext';
import { useWorkOrders } from '../../../../context/WorkOrdersContext';
import { useDatabaseObject } from '../../../../hooks/useDatabaseObject';
import type { Estimate, Invoice, InvoiceItem, MasterMaterial, WorkOrderItem } from '../../../../types';
import type { InvoiceClauseModalType, InvoiceEditorViewProps, InvoiceItemPickerType } from '../types';
import {
  buildInitialInvoiceDraft,
  filterAvailableEstimatesOrProducts,
  filterAvailableInvoiceMaterials,
} from '../utils/invoiceEditorMath';
import { batchLimits, productInvoiceLine } from '../utils/batchInvoiceLines';
import { useInvoiceEditorSave } from './useInvoiceEditorSave';

/** New invoice line for a material; when it has grade prices the first grade is preselected. */
function materialToInvoiceLine(mat: MasterMaterial): InvoiceItem {
  const tiers = normalizePriceTiers(mat.priceTiers);
  return {
    isMaterial: true,
    materialId: mat.id,
    desc: mat.name,
    notes: '',
    unit: mat.unit || 'قطعة',
    unitCode: mat.unitCode ?? null,
    requestedQty: 1,
    sellPrice: tiers[0]?.price ?? (Number(mat.defaultPrice) || 0),
    ...(tiers[0] ? { priceTier: tiers[0].name } : {}),
  };
}

export function useInvoiceEditorActions({
  editingInvoice,
  setEditingInvoice,
  setViewState,
  setActiveTab,
}: InvoiceEditorViewProps) {
  const { currentUser, users, hasPermission } = useAuth();
  const { setPrintData } = usePrint();
  const { navigate } = useNavigation();
  const [savedNotes, setSavedNotes] = useDatabaseObject<string[]>('shams_savedNotes', []);
  const [savedTerms, setSavedTerms] = useDatabaseObject<string[]>('shams_savedTerms', []);
  const { invoices } = useInvoices();
  const { workOrders } = useWorkOrders();
  const { estimates, estimateCategories } = useEstimates();
  const { masterMaterials } = useMaterials();
  const { shippingOrders } = useShippingOrders();

  const [inv, setInv] = useState<Invoice>(() => buildInitialInvoiceDraft(editingInvoice, currentUser, users));
  const [clauseModalType, setClauseModalType] = useState<InvoiceClauseModalType>(null);
  const [itemPickerType, setItemPickerType] = useState<InvoiceItemPickerType>(null);
  const [serverTafqeet, setServerTafqeet] = useState<string>('');
  const [isCalculatingTotals, setIsCalculatingTotals] = useState<boolean>(false);

  // Sync creator signature/stamp/jobTitle only if missing locally and updated in users store
  useEffect(() => {
    if (!users || users.length === 0) return;
    setInv((prev) => {
      if (!prev?.createdBy?.id && !prev?.createdBy?.name) return prev;
      const creatorUser = users.find(
        (x) =>
          (prev.createdBy?.id && x.id === prev.createdBy.id) ||
          (prev.createdBy?.name && (x.displayName === prev.createdBy.name || x.username === prev.createdBy.name))
      );
      if (!creatorUser) return prev;
      const needsUpdate =
        (!prev.createdBy.signature && creatorUser.signature) ||
        (!prev.createdBy.stamp && creatorUser.stamp) ||
        (!prev.createdBy.jobTitle && creatorUser.jobTitle);
      if (!needsUpdate) return prev;
      return {
        ...prev,
        createdBy: {
          ...prev.createdBy,
          signature: creatorUser.signature || prev.createdBy.signature || '',
          stamp: creatorUser.stamp || prev.createdBy.stamp || '',
          jobTitle: creatorUser.jobTitle || prev.createdBy.jobTitle || '',
        },
      };
    });
  }, [users]);

  // Debounced server-side authoritative totals & tafqeet
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setIsCalculatingTotals(true);
      const mappedItems = (inv.items || []).map((item) => ({
        sellPrice: Number(item.sellPrice) || 0,
        requestedQty: Number(item.requestedQty) || 1,
        desc: item.desc,
        serialNumber: item.serialNumber,
      }));
      const dType: 'percent' | 'fixed' = inv.discountType === 'percent' ? 'percent' : 'fixed';
      const dVal = Math.max(
        0,
        Number(dType === 'percent' ? (inv.discountValue ?? inv.discount) : inv.discount) || 0
      );

      apiCalculateInvoice({ items: mappedItems, discountType: dType, discountValue: dVal }, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted && res.success && res.data) {
            setServerTafqeet(res.data.tafqeet);
            setInv((prev) => {
              if (prev.total === res.data!.subtotal && prev.netTotal === res.data!.netTotal) return prev;
              return { ...prev, total: res.data!.subtotal, netTotal: res.data!.netTotal };
            });
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsCalculatingTotals(false);
        });
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inv.items, inv.discount, inv.discountType, inv.discountValue]);

  const handleItemChange = (index: number, field: keyof InvoiceItem, value: string | number) => {
    const newItems = [...inv.items];
    newItems[index] = {
      ...newItems[index],
      [field]: field === 'desc' || field === 'unit' || field === 'notes' ? String(value) : Number(value),
      // Typed unit text replaces the picked standard unit; a typed price drops the selected grade.
      ...(field === 'unit' ? { unitCode: null } : {}),
      ...(field === 'sellPrice' ? { priceTier: undefined } : {}),
      // A hand-typed quantity no longer matches the measured pieces.
      ...(field === 'requestedQty' ? { dimensions: undefined } : {}),
    };
    setInv({ ...inv, items: newItems });
  };

  const handleItemPatch = (index: number, patch: Partial<InvoiceItem>) => {
    setInv((prev) => {
      if (!prev.items[index]) return prev;
      const items = [...prev.items];
      items[index] = { ...items[index], ...patch };
      return { ...prev, items };
    });
  };

  const handleMoveItem = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= inv.items.length) return;
    const newItems = [...inv.items];
    const temp = newItems[index];
    newItems[index] = newItems[targetIndex];
    newItems[targetIndex] = temp;
    setInv({ ...inv, items: newItems });
  };

  const handleRemoveItem = (index: number) => {
    const newItems = [...inv.items];
    newItems.splice(index, 1);
    setInv({ ...inv, items: newItems });
  };

  const handleAddCustomItem = () => {
    setInv({
      ...inv,
      items: [...inv.items, { isCustom: true, desc: '', notes: '', unit: 'بند', requestedQty: 1, sellPrice: 0 }],
    });
  };

  const handleAddMaterialItem = (mat: MasterMaterial) => {
    setInv((prev) => ({ ...prev, items: [...prev.items, materialToInvoiceLine(mat)] }));
  };

  const handleAddMultipleMaterials = (mats: MasterMaterial[]) => {
    const newItems: InvoiceItem[] = mats.map(materialToInvoiceLine);
    setInv((prev) => ({ ...prev, items: [...prev.items, ...newItems] }));
  };

  const handleAddEstimateOrProductItem = (item: Estimate | (WorkOrderItem & { woId?: string })) => {
    const newItem = productInvoiceLine(item);
    setInv((prev) => ({ ...prev, items: [...prev.items, newItem] }));
  };

  const handleAddMultipleEstimatesOrProducts = (
    itemsToAdd: Array<Estimate | (WorkOrderItem & { woId?: string })>
  ) => {
    const newItems: InvoiceItem[] = itemsToAdd.map((item) => productInvoiceLine(item));
    setInv((prev) => ({ ...prev, items: [...prev.items, ...newItems] }));
  };

  const availableMaterials = useMemo(
    () => filterAvailableInvoiceMaterials(activeMaterials(masterMaterials), inv.items),
    [masterMaterials, inv.items]
  );

  const availableEstimatesOrProducts = useMemo(
    () =>
      filterAvailableEstimatesOrProducts({
        invoiceType: inv.type,
        invoiceId: inv.id,
        items: inv.items,
        estimates,
        workOrders,
        invoices,
        shippingOrders,
      }),
    [inv.type, inv.items, inv.id, estimates, workOrders, invoices, shippingOrders]
  );

  /** Of each batch: how many pieces this invoice may sell. */
  const batchLimitOf = useMemo(() => batchLimits(workOrders, invoices, inv.id || undefined), [workOrders, invoices, inv.id]);

  const closeEditor = () => {
    setEditingInvoice(null);
    setViewState('list');
    if (editingInvoice?.sourceTab) {
      if (setActiveTab) setActiveTab(editingInvoice.sourceTab);
      else navigate(editingInvoice.sourceTab);
    }
  };

  const saveState = useInvoiceEditorSave({ inv, editingInvoice, closeEditor });

  return {
    inv,
    setInv,
    currentUser,
    users,
    hasPermission,
    setPrintData,
    savedNotes: savedNotes || [],
    setSavedNotes,
    savedTerms: savedTerms || [],
    setSavedTerms,
    estimateCategories,
    clauseModalType,
    setClauseModalType,
    itemPickerType,
    setItemPickerType,
    serverTafqeet,
    isCalculatingTotals,
    availableMaterials,
    availableEstimatesOrProducts,
    batchLimitOf: inv.type === 'نهائية' ? batchLimitOf : undefined,
    closeEditor,
    handleItemChange,
    handleItemPatch,
    handleMoveItem,
    handleRemoveItem,
    handleAddCustomItem,
    handleAddMaterialItem,
    handleAddMultipleMaterials,
    handleAddEstimateOrProductItem,
    handleAddMultipleEstimatesOrProducts,
    ...saveState,
  };
}
