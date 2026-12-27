import en from './locales/en';
import he from './locales/he';

export type TranslationKey = keyof typeof en;
export type LocaleDictionary = Partial<Record<TranslationKey, string>>;

export const LANGUAGE_REGISTRY = {
  en: {
    label: 'English',
    nativeName: 'English',
    direction: 'ltr',
    translations: en,
  },
  he: {
    label: 'Hebrew',
    nativeName: 'עברית',
    direction: 'rtl',
    translations: he,
  },
} as const satisfies Record<string, {
  label: string;
  nativeName: string;
  direction: 'ltr' | 'rtl';
  translations: LocaleDictionary;
}>;

export type LanguageCode = keyof typeof LANGUAGE_REGISTRY;
export type TextDirection = (typeof LANGUAGE_REGISTRY)[LanguageCode]['direction'];

export const SUPPORTED_LANGUAGES = Object.entries(LANGUAGE_REGISTRY).map(([code, language]) => ({
  code: code as LanguageCode,
  label: language.label,
  nativeName: language.nativeName,
  direction: language.direction,
}));

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === 'string' && value in LANGUAGE_REGISTRY;
}

// Add a locale file, then register its metadata and dictionary here.
export const DEFAULT_LANGUAGE: LanguageCode = 'en';
