import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import AuthLayout from '../components/layouts/AuthLayout';
import { Link } from 'react-router-dom';
import { resetPassword } from '../services/auth.api';
import { useTranslation } from 'react-i18next';
import { getApiKey } from '../utils/apiMessage';
import { PASSWORD_REGEX } from '../utils/validationRules';

const ResetPassword = () => {
   const { t } = useTranslation();

   // ======================
   // States
   // ======================

   const [showNewPassword, setShowNewPassword] = useState(false);
   const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);

   const [newPassword, setNewPassword] = useState('');
   const [confirmNewPassword, setConfirmNewPassword] = useState('');

   const [newPasswordError, setNewPasswordError] = useState('');
   const [confirmPasswordError, setConfirmPasswordError] = useState('');

   const [successMessage, setSuccessMessage] = useState('');
   const [errorMessage, setErrorMessage] = useState('');
   const [submitting, setSubmitting] = useState(false);

   const { token: pathToken } = useParams();
   const [searchParams] = useSearchParams();

   const navigate = useNavigate();

   const token = pathToken || searchParams.get('token');

   // ======================
   // Password Validation
   // ======================

   const validatePassword = (value: string) => {

      setNewPassword(value);

      if (!PASSWORD_REGEX.test(value)) {
         setNewPasswordError('auth.password_validation');
      } else {
         setNewPasswordError('');
      }

      // re-check confirm password
      if (confirmNewPassword && value !== confirmNewPassword) {
         setConfirmPasswordError('auth.password_not_match');
      } else {
         setConfirmPasswordError('');
      }
   };

   // ======================
   // Confirm Password Validation
   // ======================

   const validateConfirmPassword = (value: string) => {
      setConfirmNewPassword(value);

      if (value !== newPassword) {
         setConfirmPasswordError('auth.password_not_match');
      } else {
         setConfirmPasswordError('');
      }
   };

   // ======================
   // Form Validation
   // ======================

   // required covers empty fields; these are the strength and match rules
   const isFormInvalid = !!newPasswordError || !!confirmPasswordError;

   // ======================
   // Submit
   // ======================

   const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();

      if (isFormInvalid) return;

      try {
         setSubmitting(true);
         setErrorMessage('');
         setSuccessMessage('');

         const res = await resetPassword({
            token,
            newPassword: newPassword,
         });

         setSuccessMessage(getApiKey(res, 'api.password_reset_success'));

         // clear form
         setNewPassword('');
         setConfirmNewPassword('');

         // redirect after success
         setTimeout(() => {
            navigate('/login-external');
         }, 3000);
      } catch (err: any) {
         setErrorMessage(getApiKey(err, 'auth.invalid_or_expired_token'));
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

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-6">
               {/* New Password */}
               <div>
                  <div className="relative">
                     <input
                        type={showNewPassword ? 'text' : 'password'}
                        placeholder={t('auth.new_password')}
                        value={newPassword}
                        onChange={(e) => validatePassword(e.target.value)}
                        required
                        className={`w-full bg-field rounded-lg p-3 pr-12 border ${
                           newPasswordError ? 'border-red-500' : 'border-light-gray'
                        }`}
                     />

                     <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                     >
                        {showNewPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                     </button>
                  </div>

                  {newPasswordError && (
                     <p className="text-red-500 text-sm mt-1">{t(newPasswordError)}</p>
                  )}
               </div>

               {/* Confirm new password */}
               <div>
                  <div className="relative">
                     <input
                        type={showConfirmNewPassword ? 'text' : 'password'}
                        placeholder={t('auth.confirm_new_password')}
                        value={confirmNewPassword}
                        onChange={(e) => validateConfirmPassword(e.target.value)}
                        required
                        className={`w-full bg-field rounded-lg p-3 pr-12 border ${
                           confirmPasswordError ? 'border-red-500' : 'border-light-gray'
                        }`}
                     />

                     <button
                        type="button"
                        onClick={() => setShowConfirmNewPassword(!showConfirmNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                     >
                        {showConfirmNewPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                     </button>
                  </div>

                  {confirmPasswordError && (
                     <p className="text-red-500 text-sm mt-1">{t(confirmPasswordError)}</p>
                  )}
               </div>

               {/* Submit button */}
               <button
                  type="submit"
                  disabled={submitting}
                  className="
                     w-full bg-primary text-white py-2 rounded-lg font-medium
                     hover:bg-selected transition-all duration-200
                     active:scale-95 cursor-pointer disabled:opacity-50
                  "
               >
                  {t('auth.reset_password')}{submitting && '...'}
               </button>
            </form>

            {/* Login link */}
            <p className="text-center text-md mt-6 text-secondary">
               {t('auth.remember_password')}{' '}
               <Link to="/login-external" className="font-bold text-primary hover:underline">
                  {t('auth.login')}
               </Link>
            </p>
         </div>
      </AuthLayout>
   );
};

export default ResetPassword;
