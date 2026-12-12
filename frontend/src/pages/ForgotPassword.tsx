import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '../components/layouts/AuthLayout';
import { useTranslation } from 'react-i18next';
import { forgotPassword } from '../services/auth.api';
import { getApiKey } from '../utils/apiMessage';

const ForgotPassword = () => {
   const { t } = useTranslation();
   const [email, setEmail] = useState('');
   const [successMessage, setSuccessMessage] = useState('');
   const [errorMessage, setErrorMessage] = useState('');
   const [submitting, setSubmitting] = useState(false);

   const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();

      try {
         setSubmitting(true);
         setSuccessMessage('');
         setErrorMessage('');

         const res = await forgotPassword({
            email,
         });

         setSuccessMessage(getApiKey(res, 'api.reset_email_sent'));
         setEmail('');
      } catch (err: any) {
         setErrorMessage(getApiKey(err, 'auth.send_reset_link_failed'));
      } finally {
         setSubmitting(false);
      }
   };

   return (
      <AuthLayout>
         <div className="bg-primary w-full py-3 center">
            <h1 className="text-2xl font-bold text-center text-white">{t('auth.reset_password')}</h1>
         </div>
         <div className="p-8">
            <p className="text-center text-secondary mb-6">{t('auth.forgot_password_instruction')}</p>

            {/* Success message */}
            {successMessage && (
               <div className="mb-4 rounded-lg bg-green-100 p-3 text-sm text-green-700">
                  {t(successMessage)}
               </div>
            )}

            {/* Error message */}
            {errorMessage && (
               <div className="mb-4 rounded-lg bg-red-100 p-3 text-sm text-red-700">
                  {t(errorMessage)}
               </div>
            )}

            {/* Forgot password form */}
            <form onSubmit={handleSubmit} className="space-y-6">
               <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  placeholder={t('common.email')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-field rounded-lg p-3 border border-light-gray"
               />

               <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-primary text-white py-2 rounded-lg font-medium hover:bg-selected transition cursor-pointer disabled:opacity-50"
               >
                  {t('auth.send_reset_link')}{submitting && '...'}
               </button>
            </form>

            <p className="text-center text-md mt-6 text-secondary">
               {t('auth.have_account')}{' '}
               <Link to="/login-external" className="font-bold text-primary hover:underline">
                  {t('auth.login')}
               </Link>
            </p>
         </div>
      </AuthLayout>
   );
};

export default ForgotPassword;
