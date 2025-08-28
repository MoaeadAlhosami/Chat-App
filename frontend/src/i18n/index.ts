import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from './locales/en/common.json';
import ar from './locales/ar/common.json';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en: { common: en }, ar: { common: ar } },
    ns: ['common'],
    defaultNS: 'common',
    fallbackLng: 'en',
    supportedLngs: ['en', 'ar'],
    detection: { order: ['localStorage', 'querystring', 'navigator', 'htmlTag'] },
    interpolation: { escapeValue: false }
  });

// Set dir attribute on load and on change
function applyDir(lang: string) {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.dir = dir;
}
applyDir(i18n.resolvedLanguage || 'en');
i18n.on('languageChanged', applyDir);

export default i18n;
