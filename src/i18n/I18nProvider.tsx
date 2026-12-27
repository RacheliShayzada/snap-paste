import { createContext, useCallback, useContext, useLayoutEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import en from './locales/en';
import { LANGUAGE_REGISTRY, SUPPORTED_LANGUAGES } from './config';
import type { LanguageCode, LocaleDictionary, TextDirection, TranslationKey } from './config';

export interface TranslationValues {
  [name: string]: string | number;
}

interface TranslationContextValue {
  t: (key: TranslationKey, values?: TranslationValues) => string;
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  direction: TextDirection;
  supportedLanguages: typeof SUPPORTED_LANGUAGES;
}

interface I18nProviderProps {
  language: LanguageCode;
  onLanguageChange: (language: LanguageCode) => void;
  children: ReactNode;
}

const TranslationContext = createContext<TranslationContextValue | null>(null);

export function I18nProvider({ language, onLanguageChange, children }: I18nProviderProps) {
  const metadata = LANGUAGE_REGISTRY[language];
  const direction = metadata.direction;

  const t = useCallback((key: TranslationKey, values: TranslationValues = {}) => {
    const dictionary = metadata.translations as LocaleDictionary;
    const template = dictionary[key] ?? en[key];
    return template.replace(/{{\s*(\w+)\s*}}/g, (placeholder, name: string) =>
      Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : placeholder,
    );
  }, [metadata]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = direction;
    document.title = t('common.appName');
  }, [direction, language, t]);

  const value = useMemo<TranslationContextValue>(() => ({
    t,
    language,
    setLanguage: onLanguageChange,
    direction,
    supportedLanguages: SUPPORTED_LANGUAGES,
  }), [direction, language, onLanguageChange, t]);

  return <TranslationContext.Provider value={value}>{children}</TranslationContext.Provider>;
}

export function useTranslation(): TranslationContextValue {
  const context = useContext(TranslationContext);
  if (!context) {
    throw new Error('useTranslation must be used within an I18nProvider');
  }
  return context;
}
