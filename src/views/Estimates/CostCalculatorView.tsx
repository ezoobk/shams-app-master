import React, { useEffect, useRef } from 'react';
import { Factory, X } from 'lucide-react';
import { AttachmentsGalleryModal } from '../../components/ui/AttachmentsGalleryModal';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { useNoSections } from '../../components/guide/useNoSections';
import { useAuth } from '../../context/AuthContext';
import type { AttachmentItem } from '../../types';
import { useStarterCatalog } from '../Settings/useStarterCatalog';
import { CalculatorAttachmentsCard } from './CostCalculator/components/CalculatorAttachmentsCard';
import { CalculatorPricingFooter } from './CostCalculator/components/CalculatorPricingFooter';
import { CalculatorSectionsList } from './CostCalculator/components/CalculatorSectionsList';
import { CalculatorSectionsSidebar } from './CostCalculator/components/CalculatorSectionsSidebar';
import { NoSectionsCard } from './CostCalculator/components/NoSectionsCard';
import { CalculatorSpecsCard } from './CostCalculator/components/CalculatorSpecsCard';
import { CloseEstimatePromptModal } from './CostCalculator/components/CloseEstimatePromptModal';
import { MaterialPickerModal } from './CostCalculator/components/MaterialPickerModal';
import { PendingPriceUpdateModal, PendingSavePricesModal } from './CostCalculator/components/PendingPricesModals';
import { PendingStructureModal } from './CostCalculator/components/PendingStructureModal';
import { PriceEditorModal } from './CostCalculator/components/PriceEditorModal';
import { CalculatorSectionsBar } from './CostCalculator/components/CalculatorSectionsBar';
import { StartEstimateModal } from './CostCalculator/components/StartEstimateModal';
import { useCostCalculatorSave } from './CostCalculator/hooks/useCostCalculatorSave';
import { useCostCalculatorState } from './CostCalculator/hooks/useCostCalculatorState';
import type { CostCalculatorViewProps } from './CostCalculator/types';
import { buildSectionsToRender } from './CostCalculator/utils/costCalculatorMath';

export const CostCalculatorView: React.FC<CostCalculatorViewProps> = ({ setViewState }) => {
  const state = useCostCalculatorState();
  const saveOps = useCostCalculatorSave({
    setViewState,
    specs: state.specs,
    materials: state.materials,
    sellPrice: state.sellPrice,
    profitPercentage: state.profitPercentage,
    attachments: state.attachments,
    initialStateStr: state.initialStateStr,
    isSavingEstimate: state.isSavingEstimate,
    isUploadingAttachments: state.isUploadingAttachments,
    setIsSavingEstimate: state.setIsSavingEstimate,
    pricingBasisRef: state.pricingBasisRef,
    pendingStructureData: state.pendingStructureData,
    setPendingStructureData: state.setPendingStructureData,
    setPendingSaveData: state.setPendingSaveData,
    setShowClosePrompt: state.setShowClosePrompt,
    sectionIds: state.sectionIds,
  });

  const {
    pendingStructureData,
    setPendingStructureData,
    pendingSaveData,
    setPendingSaveData,
    pendingPriceUpdate,
    setPendingPriceUpdate,
    showClosePrompt,
    setShowClosePrompt,
    materialModal,
    setMaterialModal,
    priceModal,
    setPriceModal,
    showNewMaterialForm,
    setShowNewMaterialForm,
  } = state;

  const closeDirectlyRef = useRef(saveOps.handleCloseDirectly);
  closeDirectlyRef.current = saveOps.handleCloseDirectly;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (state.isUploadingAttachments || state.isSavingEstimate) {
        e.preventDefault();
        return;
      }
      // The start window closes itself on Escape (starting blank with every section).
      if (state.showStartChooser) return;
      if (pendingStructureData) setPendingStructureData(null);
      else if (pendingSaveData) setPendingSaveData(null);
      else if (pendingPriceUpdate) setPendingPriceUpdate(null);
      else if (showClosePrompt) setShowClosePrompt(false);
      else if (materialModal) setMaterialModal(null);
      else if (priceModal) setPriceModal(null);
      else if (showNewMaterialForm) setShowNewMaterialForm(false);
      else closeDirectlyRef.current();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [
    state.isUploadingAttachments,
    state.isSavingEstimate,
    pendingStructureData,
    setPendingStructureData,
    pendingSaveData,
    setPendingSaveData,
    pendingPriceUpdate,
    setPendingPriceUpdate,
    showClosePrompt,
    setShowClosePrompt,
    materialModal,
    setMaterialModal,
    priceModal,
    setPriceModal,
    showNewMaterialForm,
    setShowNewMaterialForm,
    state,
  ]);

  const sectionsToRender = buildSectionsToRender(state.worksOf, state.materials, state.sectionIds);
  const { currentUser, hasPermission } = useAuth();
  const { noSections } = useNoSections(currentUser?.id ?? null, state.worksOf.length, true);
  const starter = useStarterCatalog();
  const loadStarter = async () => {
    // The estimate is already open and may hold typed details: no "how to start" question once sections arrive.
    state.skipStartChooser();
    const catalog = await starter.load();
    if (catalog) state.showNewSections(catalog.worksOf, catalog.masterItems);
  };
  const isWorkOrderContext = state.editingContext?.type === 'workOrder';
  const headerTitle = isWorkOrderContext
    ? 'تعديل مواد أمر التصنيع'
    : state.editingEstimate
      ? 'تعديل التقدير'
      : 'حاسبة تكلفة منتج جديد';

  return (
    <PageContainer maxWidth="full">
      <div
        className="space-y-5"
        onKeyDown={(e) => {
          if (e.altKey && e.key === 'Enter') {
            e.preventDefault();
            state.addMaterial();
          }
        }}
      >
        <PageHeader
          title={headerTitle}
          icon={Factory}
          actions={
            <Button
              variant="secondary"
              icon={X}
              disabled={state.isUploadingAttachments || state.isSavingEstimate}
              onClick={saveOps.handleCloseDirectly}
            >
              إغلاق
            </Button>
          }
        />

        <CalculatorSpecsCard
          specs={state.specs}
          estimateCategories={state.estimateCategories}
          onChangeSpecs={state.setSpecs}
        />

        <CalculatorSectionsBar sectionIds={state.sectionIds} worksOf={state.worksOf} onAddSection={state.addLibrarySection} />

        {noSections && sectionsToRender.length === 0 && (
          <NoSectionsCard
            activityLabel={starter.activityLabel}
            canLoadStarter={hasPermission('settings', 'manage')}
            canAddSection={hasPermission('worksOf', 'create')}
            isLoadingStarter={starter.isLoading}
            onLoadStarter={() => void loadStarter()}
            onAddSection={state.addFirstSection}
          />
        )}

        <div className={sectionsToRender.length === 0 ? 'hidden' : 'flex flex-col 2xl:flex-row-reverse gap-4 items-start'}>
          <CalculatorSectionsSidebar
            sections={sectionsToRender}
            materials={state.materials}
            onClearSection={state.clearSection}
          />
          <CalculatorSectionsList
            sections={sectionsToRender}
            materials={state.materials}
            masterItems={state.masterItems}
            expandedSections={state.expandedSections}
            inputRefs={state.inputRefs}
            onToggleSection={state.toggleSection}
            onAddMaterial={state.addMaterial}
            onToggleVisibility={state.toggleVisibility}
            onUpdateMaterial={state.updateMaterial}
            onMoveMaterial={state.moveMaterial}
            onRemoveMaterial={state.removeMaterial}
            onOpenMaterialModal={(matId, worksOfId) => {
              state.setMaterialModal({ matId, worksOfId });
              state.setModalSearch('');
            }}
            onOpenPriceModal={(matId, price) => state.setPriceModal({ matId, price })}
          />
        </div>

        <CalculatorAttachmentsCard
          attachments={state.attachments}
          isUploading={state.isUploadingAttachments}
          onFileUpload={state.handleFileUpload}
          onRemoveAttachment={state.removeAttachment}
          onOpenGallery={(index) => {
            state.setGalleryIndex(index);
            state.setIsGalleryOpen(true);
          }}
        />

        <CalculatorPricingFooter
          totalCost={state.totalCost}
          profit={state.profit}
          profitPercentage={state.profitPercentage}
          sellPrice={state.sellPrice}
          isCalculatingEstimate={state.isCalculatingEstimate}
          isSavingEstimate={state.isSavingEstimate}
          isProcessingAttachments={state.isUploadingAttachments}
          isEditing={Boolean(state.editingEstimate)}
          isWorkOrderContext={isWorkOrderContext}
          onPercentageChange={state.handlePercentageChange}
          onSellPriceChange={state.handleSellPriceChange}
          onSaveClick={saveOps.handleSaveClick}
        />

        {state.pendingStructureData && (
          <PendingStructureModal
            pendingStructureData={state.pendingStructureData}
            onChange={state.setPendingStructureData}
            onCancel={() => state.setPendingStructureData(null)}
            onConfirm={saveOps.applyStructureUpdates}
          />
        )}

        {state.pendingSaveData && (
          <PendingSavePricesModal
            pendingSaveData={state.pendingSaveData}
            onChange={state.setPendingSaveData}
            onCancel={() => state.setPendingSaveData(null)}
            onConfirm={() =>
              saveOps.executeSave(
                state.pendingSaveData!.asNew,
                state.pendingSaveData!.changedMaterials,
                state.pendingSaveData!.finalMats,
                state.pendingSaveData!.newSections,
                state.pendingSaveData!.itemsToNotSave,
              )
            }
          />
        )}

        {state.pendingPriceUpdate && (
          <PendingPriceUpdateModal
            pendingPriceUpdate={state.pendingPriceUpdate}
            onChange={state.setPendingPriceUpdate}
            onCancel={() => state.setPendingPriceUpdate(null)}
            onConfirm={state.applyPriceUpdates}
          />
        )}

        {state.showClosePrompt && (
          <CloseEstimatePromptModal
            isWorkOrderContext={isWorkOrderContext}
            onSaveAndClose={(asNew) => {
              state.setShowClosePrompt(false);
              saveOps.handleSaveClick(asNew);
            }}
            onDiscardAndClose={() => {
              state.setShowClosePrompt(false);
              saveOps.discardAndExit();
            }}
            onCancel={() => state.setShowClosePrompt(false)}
          />
        )}

        {state.materialModal && (
          <MaterialPickerModal
            materialModal={state.materialModal}
            worksOf={state.worksOf}
            materials={state.materials}
            masterMaterials={state.masterMaterials}
            activeModalSuggestions={state.activeModalSuggestions}
            modalSearch={state.modalSearch}
            showNewMaterialForm={state.showNewMaterialForm}
            newMatForm={state.newMatForm}
            onSearchChange={state.setModalSearch}
            onShowNewForm={state.setShowNewMaterialForm}
            onChangeNewMatForm={state.setNewMatForm}
            onSelectMaterial={(mm) => state.selectModalMaterial(mm)}
            onSubmitNewMaterial={state.submitNewMaterial}
            onClose={() => state.setMaterialModal(null)}
          />
        )}

        {state.priceModal && (
          <PriceEditorModal
            priceModal={state.priceModal}
            materials={state.materials}
            worksOf={state.worksOf}
            masterMaterials={state.masterMaterials}
            onChangePrice={state.setPriceModal}
            onSaveLocal={state.savePriceLocal}
            onSaveMaster={state.savePriceMaster}
            onClose={() => state.setPriceModal(null)}
          />
        )}

        {state.showStartChooser && (
          <StartEstimateModal
            worksOf={state.worksOf}
            estimates={state.copySources}
            onBlank={state.startBlank}
            onCopy={state.startFromCopy}
          />
        )}

        <AttachmentsGalleryModal
          isOpen={state.isGalleryOpen}
          onClose={() => state.setIsGalleryOpen(false)}
          images={state.attachments.filter((a): a is AttachmentItem & { data: string } => Boolean(a.data))}
          initialIndex={state.galleryIndex}
          title={state.editingEstimate?.desc ? `مرفقات: ${state.editingEstimate.desc}` : 'معاينة المرفقات'}
        />
      </div>
    </PageContainer>
  );
};
