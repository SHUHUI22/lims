import { useTranslation } from 'react-i18next';
import useUatMode from '../hooks/useUatMode';
import AuthLayout from '../components/layouts/AuthLayout';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useEffect } from 'react';
import { getToken } from '../services/auth.storage';
import { backendOrigin } from '../services/auth.api';
import { apiCodeKey } from '../utils/apiMessage';

const Login = () => {
   const { t } = useTranslation();
   const uatMode = useUatMode();
   const navigate = useNavigate();
   const [searchParams] = useSearchParams();
   const ssoError = searchParams.get('error');
   const errorMessage = ssoError ? (apiCodeKey(ssoError) ?? 'auth.login_failed') : '';

   useEffect(() => {
      if (getToken()) {
         const pendingCheckIn = localStorage.getItem('pending_check_in_equipment_id');
         if (pendingCheckIn) {
            localStorage.removeItem('pending_check_in_equipment_id');
            navigate(`/scan-check-in/${pendingCheckIn}`, { replace: true });
         } else {
            navigate('/dashboard', { replace: true });
         }
      }
   }, [navigate]);

   const handleSSOLogin = () => {
      const pendingCheckIn = localStorage.getItem('pending_check_in_equipment_id');
      const ssoUrl = pendingCheckIn
         ? `${backendOrigin}/auth/google?state=${pendingCheckIn}`
         : `${backendOrigin}/auth/google`;
      window.location.href = ssoUrl;
   };

   return (
      <AuthLayout>
         <div className="p-8">
            <h1 className="text-2xl font-bold text-center text-secondary mb-6">{t('auth.login')}</h1>

            {uatMode && (
               <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  {t('auth.uat_login_hint')}
               </div>
            )}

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
