import { useMemo } from 'react';
import { useSettings } from '../context/SettingsContext';
import {
  getIndustryProfile,
  resolveProductFields,
  type IndustryProfile,
  type ProductFieldConfig,
} from '../config/industryProfiles';

export interface ProductFieldsState {
  fields: ProductFieldConfig[];
  profile: IndustryProfile;
}

/** The tenant's product spec field configuration (labels/visibility) and industry profile. */
export function useProductFields(): ProductFieldsState {
  const { appSettings } = useSettings();
  return useMemo(
    () => ({
      fields: resolveProductFields(appSettings),
      profile: getIndustryProfile(appSettings?.industry),
    }),
    [appSettings]
  );
}
