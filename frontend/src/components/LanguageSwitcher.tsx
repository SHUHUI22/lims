import i18n from 'i18next';
import { useState } from 'react';

const LanguageSwitcher = () => {
   const [lang, setLang] = useState(i18n.language || 'en');

   const changeLang = (l: string) => {
      i18n.changeLanguage(l);
      setLang(l);
   };

   const base = 'px-3 py-1 text-sm cursor-pointer transition rounded-md';

   const active = 'font-bold bg-primary text-white';
   const inactive = 'font-bold text-secondary hover:bg-light-gray';

   return (
      <div className="flex items-center rounded-lg overflow-hidden bg-light-gray">
         <button
            onClick={() => changeLang('en')}
            className={`${base} ${lang === 'en' ? active : inactive}`}
         >
            EN
         </button>

         <button
            onClick={() => changeLang('ms')}
            className={`${base} ${lang === 'ms' ? active : inactive}`}
         >
            BM
         </button>
      </div>
   );
};

export default LanguageSwitcher;
