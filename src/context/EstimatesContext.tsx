import React, { createContext, useContext } from 'react';
import { useDatabaseCollection } from '../hooks/useDatabaseCollection';
import { useDatabaseObject } from '../hooks/useDatabaseObject';
import type {
  Estimate,
  EstimateCategory,
  EstimateCartItem,
  EditableEstimateItem,
  EstimateEditingContext,
  EstimateCalculatorDraft,
  WorkTemplate,
} from '../types';

interface EstimatesContextType {
  estimates: Estimate[];
  setEstimates: React.Dispatch<React.SetStateAction<Estimate[]>>;
  estimateCategories: EstimateCategory[];
  setEstimateCategories: React.Dispatch<React.SetStateAction<EstimateCategory[]>>;
  workTemplates: WorkTemplate[];
  setWorkTemplates: React.Dispatch<React.SetStateAction<WorkTemplate[]>>;
  cart: EstimateCartItem[];
  setCart: React.Dispatch<React.SetStateAction<EstimateCartItem[]>>;
  editingEstimate: EditableEstimateItem | null;
  setEditingEstimate: React.Dispatch<React.SetStateAction<EditableEstimateItem | null>>;
  editingContext: EstimateEditingContext | null;
  setEditingContext: React.Dispatch<React.SetStateAction<EstimateEditingContext | null>>;
  calculatorDraftRef: React.MutableRefObject<EstimateCalculatorDraft | null>;
}

const EstimatesContext = createContext<EstimatesContextType | undefined>(undefined);

export const EstimatesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [estimates, setEstimates] = useDatabaseCollection<Estimate>('estimates', []);
  // No sample rows: new tenants start empty and load industry starter data from Settings.
  const [estimateCategories, setEstimateCategories] = useDatabaseCollection<EstimateCategory>('estimate_categories', []);
  const [workTemplates, setWorkTemplates] = useDatabaseCollection<WorkTemplate>('work_templates', []);
  const [cart, setCart] = useDatabaseObject<EstimateCartItem[]>('shams_cart', []);
  const [editingEstimate, setEditingEstimate] = React.useState<EditableEstimateItem | null>(null);
  const [editingContext, setEditingContext] = React.useState<EstimateEditingContext | null>(null);
  const calculatorDraftRef = React.useRef<EstimateCalculatorDraft | null>(null);

  return (
    <EstimatesContext.Provider value={{ 
      estimates, setEstimates, 
      estimateCategories, setEstimateCategories, 
      workTemplates, setWorkTemplates,
      cart, setCart,
      editingEstimate, setEditingEstimate,
      editingContext, setEditingContext,
      calculatorDraftRef
    }}>
      {children}
    </EstimatesContext.Provider>
  );
};

export const useEstimates = () => {
  const context = useContext(EstimatesContext);
  if (context === undefined) {
    throw new Error('useEstimates must be used within a EstimatesProvider');
  }
  return context;
};
