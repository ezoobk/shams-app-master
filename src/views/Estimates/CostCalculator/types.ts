import type { EstimateMaterial, WorksOf } from '../../../types';

export interface MissingStructureSection {
  id: string;
  name: string;
  action: 'delete' | 'keep' | 'restore';
}

export interface MissingStructureItem {
  worksOfId: string;
  name: string;
  sectionName?: string;
  /** 'template': add to the library and to the estimate's work template. */
  action: 'delete' | 'keep' | 'restore' | 'template';
}

export interface PendingStructureState {
  asNew: boolean;
  missingSections: MissingStructureSection[];
  missingItems: MissingStructureItem[];
  originalMaterials: EstimateMaterial[];
}

export interface PriceChangeEntry {
  matId?: number | string;
  idx: number;
  masterId?: number | string | null;
  name: string;
  oldPrice: number;
  newPrice: number;
  modifiedPrice: number;
  action: string;
}

export interface PendingSaveState {
  asNew: boolean;
  changedMaterials: PriceChangeEntry[];
  finalMats: EstimateMaterial[];
  newSections: WorksOf[];
  itemsToNotSave: Array<{ worksOfId: string; name: string }>;
}

export interface PendingPriceUpdateState {
  changedMaterials: PriceChangeEntry[];
}

export interface MaterialModalState {
  matId: number | string;
  worksOfId: string;
}

export interface PriceModalState {
  matId: number | string;
  price: number | string;
}

export interface NewMaterialFormState {
  name: string;
  shortName: string;
  defaultPrice: string;
  unit: string;
}

export type SectionViewItem = WorksOf & { isDeleted?: boolean };

export interface CostCalculatorViewProps {
  setViewState: (state: string) => void;
}
