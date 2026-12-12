import { useTranslation } from 'react-i18next';
import AuthLayout from '../components/layouts/AuthLayout';
import { Link } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { registerUser } from '../services/auth.api';
import { getApiKey } from '../utils/apiMessage';
import { PASSWORD_REGEX } from '../utils/validationRules';

const Register = () => {
   const { t } = useTranslation();

   // ======================
   // States
   // ======================
   const [name, setName] = useState('');
   const [email, setEmail] = useState('');

   const [showPassword, setShowPassword] = useState(false);
   const [showConfirmPassword, setShowConfirmPassword] = useState(false);

   const [password, setPassword] = useState('');
   const [confirmPassword, setConfirmPassword] = useState('');

   const [passwordError, setPasswordError] = useState('');
   const [confirmPasswordError, setConfirmPasswordError] = useState('');

   const [successMessage, setSuccessMessage] = useState('');
   const [errorMessage, setErrorMessage] = useState('');
   const [submitting, setSubmitting] = useState(false);

   // ======================
   // Password Validation
   // ======================
   const validatePassword = (value: string) => {

      setPassword(value);

      if (!PASSWORD_REGEX.test(value)) {
         setPasswordError('auth.password_validation');
      } else {
         setPasswordError('');
      }

      if (confirmPassword && value !== confirmPassword) {
         setConfirmPasswordError('auth.password_not_match');
      } else {
         setConfirmPasswordError('');
      }
   };

   // ======================
   // Confirm Password Validation
   // ======================
   const validateConfirmPassword = (value: string) => {
      setConfirmPassword(value);

      if (value !== password) {
         setConfirmPasswordError('auth.password_not_match');
      } else {
         setConfirmPasswordError('');
      }
   };

   // ======================
   // Form Validation
   // ======================
   // required covers empty fields; these are the strength and match rules
   const isFormInvalid = !!passwordError || !!confirmPasswordError;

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

         const res = await registerUser({
            full_name: name,
            email: email,
            password: password,
         });

         setSuccessMessage(getApiKey(res, 'api.register_success'));

         setName('');
         setEmail('');
         setPassword('');
         setConfirmPassword('');
      } catch (err: any) {
         setErrorMessage(getApiKey(err, 'auth.register_failed'));
      } finally {
         setSubmitting(false);
      }
   };

   return (
      <AuthLayout>
         <div className="bg-primary w-full py-3 center">
            <h1 className="text-2xl font-bold text-center text-white">{t('auth.register')}</h1>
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
               {/* Name */}
               <input
                  id="name"
                  name="name"
                  type="text"
                  placeholder={t('common.full_name')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full bg-field rounded-lg p-3 border border-light-gray"
               />

               {/* Email */}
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

               {/* Password */}
               <div>
                  <div className="relative">
                     <input
                        id="password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder={t('auth.password')}
                        value={password}
                        onChange={(e) => validatePassword(e.target.value)}
                        required
                        className={`w-full bg-field rounded-lg p-3 pr-12 border ${
                           passwordError ? 'border-red-500' : 'border-light-gray'
                        }`}
                     />

                     <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                     >
                        {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                     </button>
                  </div>

                  {passwordError && <p className="text-red-500 text-sm mt-1">{t(passwordError)}</p>}
               </div>

               {/* Confirm Password */}
               <div>
                  <div className="relative">
                     <input
                        id="confirmPassword"
                        name="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        placeholder={t('auth.confirm_password')}
                        value={confirmPassword}
                        onChange={(e) => validateConfirmPassword(e.target.value)}
                        required
                        className={`w-full bg-field rounded-lg p-3 pr-12 border ${
                           confirmPasswordError ? 'border-red-500' : 'border-light-gray'
                        }`}
                     />

                     <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                     >
                        {showConfirmPassword ? <EyeOff size={20} /> : <Eye size={20} />}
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
                  {t('auth.register')}{submitting && '...'}
               </button>
            </form>

            {/* Login link */}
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

export default Register;
