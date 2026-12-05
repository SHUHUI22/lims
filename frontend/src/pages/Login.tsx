import { useTranslation } from 'react-i18next';
import AuthLayout from '../components/layouts/AuthLayout';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { getToken } from '../services/auth.storage';
import { apiCodeKey } from '../utils/apiMessage';

const Login = () => {
   const { t } = useTranslation();
   const navigate = useNavigate();
   const [searchParams] = useSearchParams();
   const [errorMessage, setErrorMessage] = useState('');

   useEffect(() => {
      if (getToken()) {
         const pendingCheckIn = localStorage.getItem('pending_check_in_equipment_id');
         if (pendingCheckIn) {
            localStorage.removeItem('pending_check_in_equipment_id');
            navigate(`/scan-check-in/${pendingCheckIn}`, { replace: true });
         } else {
            navigate('/dashboard', { replace: true });
         }
         return;
      }

      const ssoError = searchParams.get('error');
      setErrorMessage(ssoError ? (apiCodeKey(ssoError) ?? 'auth.login_failed') : '');
   }, [navigate, searchParams]);

   const handleSSOLogin = () => {
      const pendingCheckIn = localStorage.getItem('pending_check_in_equipment_id');
      // VITE_API_URL is set in .env / .env.production — falls back to current hostname
      const backendUrl = import.meta.env.VITE_API_URL || 
         `${window.location.protocol}//${window.location.hostname}:3000`;
      const ssoUrl = pendingCheckIn
         ? `${backendUrl}/auth/google?state=${pendingCheckIn}`
         : `${backendUrl}/auth/google`;
      window.location.href = ssoUrl;
   };

   return (
      <AuthLayout>
         <div className="p-8">
            <h1 className="text-2xl font-bold text-center text-secondary mb-6">{t('auth.login')}</h1>

            {errorMessage && (
               <div className="mb-4 rounded-lg bg-red-100 p-3 text-sm text-red-700">
                  {t(errorMessage)}
               </div>
            )}

            <button
               className="w-full bg-primary py-2 rounded-lg font-medium text-white hover:bg-selected transition-all duration-200 active:scale-95 cursor-pointer"
               onClick={handleSSOLogin}
            >
               {t('auth.um_user')}
            </button>

            <div className="my-6 font-bold text-center text-secondary">{t('auth.or')}</div>

            <button
               className="w-full bg-primary py-2 rounded-lg font-medium text-white hover:bg-selected transition-all duration-200 active:scale-95 cursor-pointer"
               onClick={() => navigate('/login-external')}
            >
               {t('auth.public_user')}
            </button>

            <p className="text-center text-md mt-6 text-secondary">
               {t('auth.no_account')}{' '}
               <Link to="/register" className="font-bold text-primary hover:underline">
                  {t('auth.register_here')}
               </Link>
            </p>
         </div>
      </AuthLayout>
   );
};

export default Login;
