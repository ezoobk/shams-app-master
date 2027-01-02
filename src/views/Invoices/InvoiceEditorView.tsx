import React, { useEffect, useMemo, useState } from 'react';
import { useInvoices } from '../../context/InvoicesContext';
import { useMaterials } from '../../context/MaterialsContext';
import { FileEdit, Package, X } from 'lucide-react';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import type { Estimate, MasterMaterial, WorkOrderItem } from '../../types';
import { ClausesTransferModal } from './ClausesTransferModal';
import { InvoiceItemPickerModal } from './InvoiceItemPickerModal';
import { ClausesDisplayCard } from './InvoiceEditor/components/ClausesDisplayCard';
import { InvoiceCreatorSignoffCard } from './InvoiceEditor/components/InvoiceCreatorSignoffCard';
import { InvoiceCustomerSelector } from './InvoiceEditor/components/InvoiceCustomerSelector';
import { InvoiceItemsDesktopTable } from './InvoiceEditor/components/InvoiceItemsDesktopTable';
import { InvoiceItemsMobileList } from './InvoiceEditor/components/InvoiceItemsMobileList';
import { InvoiceItemsToolbar } from './InvoiceEditor/components/InvoiceItemsToolbar';
import { ConvertToFinalModal } from './InvoiceEditor/components/ConvertToFinalModal';
import { OverStockNotice } from '../Inventory/OverStockNotice';
import { WarehouseField } from '../Inventory/WarehouseField';
import { InvoiceSummaryFooter } from './InvoiceEditor/components/InvoiceSummaryFooter';
import { NewCustomerModal } from './InvoiceEditor/components/NewCustomerModal';
import { DEFAULT_INVOICE_NOTES, DEFAULT_INVOICE_TERMS } from './InvoiceEditor/constants';
import { useInvoiceCustomerPicker } from './InvoiceEditor/hooks/useInvoiceCustomerPicker';
import { useInvoiceEditorActions } from './InvoiceEditor/hooks/useInvoiceEditorActions';
import { isFullyConverted } from './InvoiceEditor/utils/proformaConversion';
import type { InvoiceEditorViewProps } from './InvoiceEditor/types';

export type { InvoiceEditorViewProps } from './InvoiceEditor/types';

export const InvoiceEditorView: React.FC<InvoiceEditorViewProps> = ({
  editingInvoice,
  setEditingInvoice,
  setViewState,
  setActiveTab,
}) => {
  const { masterMaterials } = useMaterials();
  const materialsById = useMemo(
    () => new Map(masterMaterials.map((m) => [String(m.id).replace(/\.0$/, '').trim(), m])),
    [masterMaterials],
  );
  const editor = useInvoiceEditorActions({
    editingInvoice,
    setEditingInvoice,
    setViewState,
    setActiveTab,
  });

  const customerPicker = useInvoiceCustomerPicker(editor.inv.customerName, editor.setInv);
  const { setNewCustomerModalOpen, customerDropdownOpen, setCustomerDropdownOpen, newCustomerModalOpen } =
    customerPicker;
  const { clauseModalType, setClauseModalType, itemPickerType, setItemPickerType } = editor;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (newCustomerModalOpen) setNewCustomerModalOpen(false);
      else if (itemPickerType) setItemPickerType(null);
      else if (clauseModalType) setClauseModalType(null);
      else if (customerDropdownOpen) setCustomerDropdownOpen(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [
    newCustomerModalOpen,
    setNewCustomerModalOpen,
    itemPickerType,
    setItemPickerType,
    clauseModalType,
    setClauseModalType,
    customerDropdownOpen,
    setCustomerDropdownOpen,
  ]);

  const { inv } = editor;
  const showSerialNumber = (inv.type === 'نهائية' || inv.type === 'إنتاجية') && !inv.isMaterialsInvoice;
  const headerTitle =
    inv.type === 'إنتاجية'
      ? 'محرر فواتير الإنتاجية للفنيين'
      : inv.isMaterialsInvoice
        ? `محرر فواتير بيع المواد (${inv.type})`
        : `محرر الفواتير الذكي (${inv.type})`;
  // FSI/PDI isolate the mixed Arabic/Latin invoice id so it keeps its own order.
  const headerSubtitle = inv.id ? `رقم الفاتورة: ⁨${inv.id}⁩ (${inv.type})` : `إنشاء فاتورة ${inv.type} جديدة`;

  const { invoices } = useInvoices();
  const [convertOpen, setConvertOpen] = useState(false);
  // Converts the saved proforma (not unsaved edits in the editor).
  const savedProforma = invoices.find((i) => i.id === inv.id && i.type === 'مبدئية' && !i.isDraft);
  const convertibleProforma =
    inv.type === 'مبدئية' && savedProforma && !isFullyConverted(savedProforma) ? savedProforma : null;

  return (
    <PageContainer maxWidth="full" className="space-y-5">
      <PageHeader
        title={headerTitle}
        subtitle={headerSubtitle}
        icon={FileEdit}
        actions={
          <>
            {inv.isMaterialsInvoice && <Badge tone="info">بيع مواد</Badge>}
            <Badge tone={inv.type === 'نهائية' ? 'success' : inv.type === 'إنتاجية' ? 'warning' : 'neutral'}>
              {inv.type}
            </Badge>
            <Button variant="secondary" icon={X} onClick={editor.closeEditor} title="إلغاء وإغلاق">
              إغلاق
            </Button>
          </>
        }
      />

      <Card className="space-y-4">
        <InvoiceCustomerSelector
          invoiceType={inv.type}
          customerName={inv.customerName || ''}
          customersCount={customerPicker.customersCount}
          filteredCustomers={customerPicker.filteredCustomers}
          exactCustomerMatch={customerPicker.exactCustomerMatch}
          dropdownOpen={customerPicker.customerDropdownOpen}
          dropdownRef={customerPicker.customerDropdownRef}
          successMsg={customerPicker.customerSuccessMsg}
          onChangeName={(name, customer) =>
            editor.setInv({ ...inv, customerName: name, customerId: customer && !customer.isCash ? customer.id : undefined })
          }
          onSetDropdownOpen={customerPicker.setCustomerDropdownOpen}
          onOpenNewCustomerModal={customerPicker.openNewCustomerModal}
          onQuickAddCustomer={customerPicker.handleQuickAddCustomer}
        />

        <InvoiceCreatorSignoffCard
          createdBy={inv.createdBy}
          currentUserId={editor.currentUser?.id}
          users={editor.users}
          onSelectUser={(u) =>
            editor.setInv({
              ...inv,
              createdBy: {
                id: u.id,
                name: u.displayName,
                jobTitle: u.jobTitle || '',
                signature: u.signature || '',
                stamp: u.stamp || '',
              },
            })
          }
        />
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ClausesDisplayCard
          label="ملاحظات الفاتورة"
          value={inv.notes || ''}
          onChange={(val) => editor.setInv({ ...inv, notes: val })}
          onOpenModal={() => editor.setClauseModalType('notes')}
          placeholder="أضف أي ملاحظات إضافية هنا..."
        />
        <ClausesDisplayCard
          label="الشروط والأحكام"
          value={inv.terms || ''}
          onChange={(val) => editor.setInv({ ...inv, terms: val })}
          onOpenModal={() => editor.setClauseModalType('terms')}
          placeholder="مثال: الضمان، شروط الدفع، الخ..."
        />
      </div>

      <ClausesTransferModal
        isOpen={editor.clauseModalType !== null}
        onClose={() => editor.setClauseModalType(null)}
        title={editor.clauseModalType === 'notes' ? 'إدارة ونقل ملاحظات الفاتورة' : 'إدارة ونقل الشروط والأحكام'}
        currentText={editor.clauseModalType === 'notes' ? inv.notes || '' : inv.terms || ''}
        onSave={(newText) => {
          if (editor.clauseModalType === 'notes') editor.setInv({ ...inv, notes: newText });
          else if (editor.clauseModalType === 'terms') editor.setInv({ ...inv, terms: newText });
        }}
        savedLibrary={editor.clauseModalType === 'notes' ? editor.savedNotes : editor.savedTerms}
        onUpdateLibrary={(newLib) => {
          if (editor.clauseModalType === 'notes') editor.setSavedNotes(newLib);
          else if (editor.clauseModalType === 'terms') editor.setSavedTerms(newLib);
        }}
        defaultSuggestions={editor.clauseModalType === 'notes' ? DEFAULT_INVOICE_NOTES : DEFAULT_INVOICE_TERMS}
      />

      <Card>
        <CardHeader
          title={
            <>
              بنود ومواد الفاتورة <span className="tabular-nums text-ink-muted font-normal">({inv.items.length})</span>
            </>
          }
          icon={Package}
        />

        <InvoiceItemsMobileList
          items={inv.items}
          onItemPatch={editor.handleItemPatch}
          materialsById={materialsById}
          batchLimitOf={editor.batchLimitOf}
          invoiceType={inv.type}
          showSerialNumber={showSerialNumber}
          onItemChange={editor.handleItemChange}
          onMoveItem={editor.handleMoveItem}
          onRemoveItem={editor.handleRemoveItem}
        />

        <InvoiceItemsDesktopTable
          items={inv.items}
          onItemPatch={editor.handleItemPatch}
          materialsById={materialsById}
          batchLimitOf={editor.batchLimitOf}
          invoiceType={inv.type}
          showSerialNumber={showSerialNumber}
          onItemChange={editor.handleItemChange}
          onMoveItem={editor.handleMoveItem}
          onRemoveItem={editor.handleRemoveItem}
        />

        <InvoiceItemsToolbar
          invoiceType={inv.type}
          availableMaterialsCount={editor.availableMaterials.length}
          availableEstimatesOrProductsCount={editor.availableEstimatesOrProducts.length}
          onOpenPicker={editor.setItemPickerType}
          onAddCustomItem={editor.handleAddCustomItem}
        />

        {editor.itemPickerType === 'materials' && (
          <InvoiceItemPickerModal<MasterMaterial>
            isOpen={true}
            onClose={() => editor.setItemPickerType(null)}
            type="materials"
            invoiceType={inv.type === 'نهائية' ? 'نهائية' : 'مبدئية'}
            availableItems={editor.availableMaterials}
            onAddSingle={editor.handleAddMaterialItem}
            onAddMultiple={editor.handleAddMultipleMaterials}
            estimateCategories={editor.estimateCategories}
          />
        )}

        {editor.itemPickerType === 'estimatesOrProducts' && (
          <InvoiceItemPickerModal<Estimate | (WorkOrderItem & { woId?: string })>
            isOpen={true}
            onClose={() => editor.setItemPickerType(null)}
            type="estimatesOrProducts"
            invoiceType={inv.type === 'نهائية' ? 'نهائية' : 'مبدئية'}
            availableItems={editor.availableEstimatesOrProducts}
            onAddSingle={editor.handleAddEstimateOrProductItem}
            onAddMultiple={editor.handleAddMultipleEstimatesOrProducts}
            estimateCategories={editor.estimateCategories}
          />
        )}
      </Card>

      {inv.type === 'نهائية' && (
        <>
          {inv.items.some((l) => l.isMaterial) && (
            <WarehouseField className="sm:w-72" label="تخرج المواد من" value={inv.warehouseId} onChange={(warehouseId) => editor.setInv({ ...inv, warehouseId })} />
          )}
          <OverStockNotice
            lines={inv.items}
            warehouseId={inv.warehouseId}
            saved={
              editingInvoice.isDraft || editingInvoice.type !== 'نهائية' || (editingInvoice.warehouseId ?? null) !== (inv.warehouseId ?? null)
                ? undefined
                : editingInvoice.items
            }
          />
        </>
      )}

      <InvoiceSummaryFooter
        inv={inv}
        saveError={editor.saveError}
        serverTafqeet={editor.serverTafqeet}
        isCalculatingTotals={editor.isCalculatingTotals}
        isSaving={editor.isSaving}
        onChangeDiscount={(discount) => editor.setInv({ ...inv, discount })}
        onSave={editor.saveChanges}
        onConvertToFinal={convertibleProforma ? () => setConvertOpen(true) : undefined}
      />

      {convertOpen && convertibleProforma && (
        <ConvertToFinalModal
          proforma={convertibleProforma}
          onClose={() => setConvertOpen(false)}
          onConverted={() => {
            setConvertOpen(false);
            editor.closeEditor();
          }}
        />
      )}

      {customerPicker.newCustomerModalOpen && (
        <NewCustomerModal
          form={customerPicker.newCustomerForm}
          onChangeForm={customerPicker.setNewCustomerForm}
          onSubmit={customerPicker.handleSaveDetailedCustomer}
          onClose={() => customerPicker.setNewCustomerModalOpen(false)}
        />
      )}
    </PageContainer>
  );
};
