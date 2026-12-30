import { useMemo } from 'react';
import { withStockCosts } from '../config/inventory';
import { useInventory } from '../context/InventoryContext';
import { useMaterials } from '../context/MaterialsContext';
import type { MasterMaterial } from '../types';

/**
 * Materials as an estimate costs them: `defaultPrice` is the average cost in stock where there is one, else the
 * price on the card. For reading only — never save this list, or averages would overwrite the prices.
 */
export function useCostMaterials(): MasterMaterial[] {
  const { masterMaterials } = useMaterials();
  const { enabled, state } = useInventory();
  return useMemo(
    () => (enabled && state?.costsVisible ? withStockCosts(masterMaterials, state.items) : masterMaterials),
    [masterMaterials, enabled, state]
  );
}
