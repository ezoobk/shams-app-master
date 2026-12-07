import React, { createContext, useContext } from 'react';
import { useDatabaseCollection } from '../hooks/useDatabaseCollection';
import type { MasterMaterial, WorksOf, MasterItem } from '../types';

interface MaterialsContextType {
  masterMaterials: MasterMaterial[];
  setMasterMaterials: React.Dispatch<React.SetStateAction<MasterMaterial[]>>;
  worksOf: WorksOf[];
  setWorksOf: React.Dispatch<React.SetStateAction<WorksOf[]>>;
  masterItems: MasterItem[];
  setMasterItems: React.Dispatch<React.SetStateAction<MasterItem[]>>;
}

const MaterialsContext = createContext<MaterialsContextType | undefined>(undefined);

export const MaterialsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // No sample rows: new tenants start empty and load industry starter data from Settings.
  const [masterMaterials, setMasterMaterials] = useDatabaseCollection<MasterMaterial>('master_materials', []);
  const [worksOf, setWorksOf] = useDatabaseCollection<WorksOf>('works_of', []);
  const [masterItems, setMasterItems] = useDatabaseCollection<MasterItem>('master_items', []);

  return (
    <MaterialsContext.Provider value={{ masterMaterials, setMasterMaterials, worksOf, setWorksOf, masterItems, setMasterItems }}>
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
