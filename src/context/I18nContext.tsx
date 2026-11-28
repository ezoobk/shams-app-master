import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AR_TRANSLATIONS } from '../i18n/ar';
import { EN_TRANSLATIONS } from '../i18n/en';
import type { AppLanguage, TranslationKey } from '../i18n/i18nTypes';

export const APP_LANGUAGE_STORAGE_KEY = 'shams_app_lang';

interface I18nContextValue {
  language: AppLanguage;
  isRtl: boolean;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
  t: (key: TranslationKey) => string;
}

// oxlint-disable-next-line react/only-export-components
export const LANGUAGE_SWITCHER_ENABLED = false;

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

function resolveInitialLanguage(): AppLanguage {
  if (!LANGUAGE_SWITCHER_ENABLED) return 'ar';
  if (typeof window === 'undefined' || !window.localStorage) return 'ar';
  try {
    const stored = window.localStorage.getItem(APP_LANGUAGE_STORAGE_KEY);
    return stored === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(resolveInitialLanguage);

  useEffect(() => {
    const activeLanguage: AppLanguage = LANGUAGE_SWITCHER_ENABLED ? language : 'ar';
    if (typeof document !== 'undefined') {
      document.documentElement.dir = activeLanguage === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.lang = activeLanguage;
    }
    if (LANGUAGE_SWITCHER_ENABLED && typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, activeLanguage);
      } catch {
        // Ignore storage quota errors in restricted browsing modes.
      }
    }
  }, [language]);

  const setLanguage = useCallback((lang: AppLanguage) => {
    if (!LANGUAGE_SWITCHER_ENABLED) return;
    setLanguageState(lang);
  }, []);

  const toggleLanguage = useCallback(() => {
    if (!LANGUAGE_SWITCHER_ENABLED) return;
    setLanguageState((prev) => (prev === 'ar' ? 'en' : 'ar'));
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => {
      const dict = language === 'en' ? EN_TRANSLATIONS : AR_TRANSLATIONS;
      return dict[key] ?? AR_TRANSLATIONS[key] ?? key;
    },
    [language]
  );

  return (
    <I18nContext.Provider
      value={{
        language,
        isRtl: language === 'ar',
        setLanguage,
        toggleLanguage,
        t,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

// oxlint-disable-next-line react/only-export-components
export const useI18n = (): I18nContextValue => {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      language: 'ar',
      isRtl: true,
      setLanguage: () => undefined,
      toggleLanguage: () => undefined,
      t: (key: TranslationKey) => AR_TRANSLATIONS[key] ?? key,
    };
  }
  return ctx;
};
