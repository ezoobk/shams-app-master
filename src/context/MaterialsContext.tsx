import React, { createContext, useCallback, useContext } from 'react';
import { useDatabaseCollection, type CollectionSetter } from '../hooks/useDatabaseCollection';
import { withCompositeCosts } from '../config/compositeMaterials';
import type { MasterMaterial, MaterialCategory, WorksOf, MasterItem } from '../types';

interface MaterialsContextType {
  masterMaterials: MasterMaterial[];
  /** Saves materials; composite (kit) prices are re-rolled from their components before sending. */
  setMasterMaterials: CollectionSetter<MasterMaterial>;
  materialCategories: MaterialCategory[];
  setMaterialCategories: CollectionSetter<MaterialCategory>;
  worksOf: WorksOf[];
  setWorksOf: React.Dispatch<React.SetStateAction<WorksOf[]>>;
  masterItems: MasterItem[];
  setMasterItems: React.Dispatch<React.SetStateAction<MasterItem[]>>;
}

const MaterialsContext = createContext<MaterialsContextType | undefined>(undefined);

export const MaterialsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // No sample rows: new tenants start empty and load industry starter data from Settings.
  const [masterMaterials, saveMasterMaterialsRaw] = useDatabaseCollection<MasterMaterial>('master_materials', []);
  const setMasterMaterials = useCallback<CollectionSetter<MasterMaterial>>(
    (value, options) =>
      saveMasterMaterialsRaw((prev) => withCompositeCosts(typeof value === 'function' ? value(prev) : value), options),
    [saveMasterMaterialsRaw]
  );
  const [materialCategories, setMaterialCategories] = useDatabaseCollection<MaterialCategory>('material_categories', []);
  const [worksOf, setWorksOf] = useDatabaseCollection<WorksOf>('works_of', []);
  const [masterItems, setMasterItems] = useDatabaseCollection<MasterItem>('master_items', []);

  return (
    <MaterialsContext.Provider value={{ masterMaterials, setMasterMaterials, materialCategories, setMaterialCategories, worksOf, setWorksOf, masterItems, setMasterItems }}>
      {children}
    </MaterialsContext.Provider>
  );
};

export const useMaterials = () => {
  const context = useContext(MaterialsContext);
  if (context === undefined) {
    throw new Error('useMaterials must be used within a MaterialsProvider');
  }
  return context;
};
