import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';
import bm from './bm.json';

const resources = {
   en: {
      translation: en,
   },
   ms: {
      translation: bm,
   },
   bm: {
      translation: bm,
   },
};

i18n.use(initReactI18next).init({
   resources,
   lng: 'en',
   fallbackLng: 'en',
   interpolation: {
      escapeValue: false,
   },
});

export default i18n;
