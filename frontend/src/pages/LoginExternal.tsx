import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/layouts/AuthLayout';
import { useTranslation } from 'react-i18next';
import { loginExternalUser } from '../services/auth.api';
import { getToken, setAuthSession } from '../services/auth.storage';
import { getApiKey } from '../utils/apiMessage';

const LoginExternal = () => {
   const { t } = useTranslation();
   const [email, setEmail] = useState('');
   const [password, setPassword] = useState('');
   const [showPassword, setShowPassword] = useState(false);
   const [errorMessage, setErrorMessage] = useState('');
   const [submitting, setSubmitting] = useState(false);
   const navigate = useNavigate();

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

   const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();

      try {
         setSubmitting(true);
         setErrorMessage('');

         const res = await loginExternalUser({
            email,
            password,
         });

         setAuthSession(res.data.access_token, res.data.user);

         const pendingCheckIn = localStorage.getItem('pending_check_in_equipment_id');
         if (pendingCheckIn) {
            localStorage.removeItem('pending_check_in_equipment_id');
            navigate(`/scan-check-in/${pendingCheckIn}`);
         } else {
            navigate('/dashboard');
         }
      } catch (err: any) {
         setErrorMessage(getApiKey(err, 'auth.login_failed'));
      } finally {
         setSubmitting(false);
      }
   };

   return (
      <AuthLayout>
         <div className="bg-primary w-full py-3 center">
            <h1 className="text-2xl font-bold text-center text-white">{t('auth.login')}</h1>
         </div>

         <div className="p-8">
            <p className="text-center text-secondary mb-6">{t('common.welcome_back')}</p>

            {/* Error message */}
            {errorMessage && (
               <div className="mb-4 rounded-lg bg-red-100 p-3 text-sm text-red-700">
                  {t(errorMessage)}
               </div>
            )}

            {/* Login form */}
            <form onSubmit={handleSubmit} className="space-y-6">
               <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder={t('common.email')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full bg-field rounded-lg p-3 border border-light-gray"
               />

               <div className="relative">
                  <input
                     id="password"
                     name="password"
                     type={showPassword ? 'text' : 'password'}
                     placeholder={t('auth.password')}
                     value={password}
                     onChange={(e) => setPassword(e.target.value)}
                     required
                     className="w-full bg-field rounded-lg p-3 pr-12 border border-light-gray"
                  />

                  <button
                     type="button"
                     onClick={() => setShowPassword(!showPassword)}
                     className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                  >
                     {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
               </div>

               <div className="text-right">
                  <Link
                     to="/forgot-password"
                     className=" font-bold text-sm text-primary hover:underline"
                  >
                     {t('auth.forgot_password')}
                  </Link>
               </div>

               <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-primary text-white py-2 rounded-lg font-medium hover:bg-selected transition-all duration-200 active:scale-95 cursor-pointer disabled:opacity-50"
               >
                  {t('auth.login')}{submitting && '...'}
               </button>
            </form>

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

export default LoginExternal;
