import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import logo from '../../assets/logo.png';
import LanguageSwitcher from '../LanguageSwitcher';

interface Props {
   children: ReactNode;
}

const AuthLayout = ({ children }: Props) => {
   const { t } = useTranslation();

   return (
      <div className="min-h-screen bg-background flex flex-col items-center">
         <div className="w-full max-w-3xl px-4 pt-6 md:pt-10">
            <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 md:gap-4">
               <div />

               <Link
                  to="/login"
                  className="flex items-center justify-center gap-3 md:gap-4 hover:opacity-90 transition-opacity"
               >
                  <img
                     src={logo}
                     alt="UM Logo"
                     className="w-28 h-20 object-contain md:w-40 md:h-24"
                  />

                  <div className="w-px h-10 bg-gray-300 md:h-12" />

                  <div className="leading-tight">
                     <h1 className="text-3xl font-bold text-primary md:text-4xl">LIMS</h1>
                     <p className="text-sm text-secondary md:text-md">
                        {t('common.rfac_name')}
                     </p>
                  </div>
               </Link>

               <div className="justify-self-end self-center">
                  <LanguageSwitcher />
               </div>
            </div>
         </div>

         <div className="w-full max-w-md bg-white rounded-2xl shadow-lg overflow-hidden mt-30">
            {children}
         </div>
      </div>
   );
};

export default AuthLayout;
