import { useState } from 'react';
import type { ApiResult } from '../../api/client';
import { INDUSTRY_PROFILES, resolveIndustryKey } from '../../config/industryProfiles';
import { useEstimates } from '../../context/EstimatesContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { mergeStarterCatalog, type StarterCatalog } from './industryStarterData';

/** Loads the starter catalog of the company's activity (used in the settings and in an empty calculator). */
export function useStarterCatalog() {
  const { appSettings } = useSettings();
  const { estimateCategories, setEstimateCategories } = useEstimates();
  const { masterMaterials, setMasterMaterials, worksOf, setWorksOf, masterItems, setMasterItems } = useMaterials();
  const toast = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const profile = INDUSTRY_PROFILES[resolveIndustryKey(appSettings.industry)];

  /** The company's catalog with the starter rows added, or null when it could not be saved. */
  const load = async (): Promise<StarterCatalog | null> => {
    setIsLoading(true);
    try {
      // Merged together so starter items land under the tenant's own sections.
      const merged = mergeStarterCatalog({ estimateCategories, masterMaterials, worksOf, masterItems }, profile.starter);
      // Context setters persist through the collection diff/upsert pipeline (they return results at runtime).
      const results = (await Promise.all([
        setEstimateCategories(merged.estimateCategories),
        setMasterMaterials(merged.masterMaterials),
        setWorksOf(merged.worksOf),
        setMasterItems(merged.masterItems),
      ])) as Array<ApiResult | void>;
      if (results.some((r) => r && !r.success)) throw new Error('starter catalog not saved');
      toast.success('تم تحميل البيانات الأولية للنشاط بنجاح.');
      return merged;
    } catch {
      toast.error('تعذر حفظ بعض البيانات الأولية. يرجى المحاولة مرة أخرى.');
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  return { load, isLoading, activityLabel: profile.labelAr };
}
