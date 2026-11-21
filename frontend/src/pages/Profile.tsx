import { useEffect, useState } from 'react';
import { getProfile, updateProfile, type ProfileResponse } from '../services/profile.api';
import { getUser, setAuthUser, type AuthRole } from '../services/auth.storage';
import { useTranslation } from 'react-i18next';

const contactNumberPattern = /^[0-9]{9,12}$/;

const Profile = () => {
   const { t } = useTranslation();

   const [profile, setProfile] = useState<ProfileResponse | null>(null);
   const [contactNumber, setContactNumber] = useState('');
   const [loading, setLoading] = useState(true);
   const [saving, setSaving] = useState(false);

   // edit mode state
   const [isEditing, setIsEditing] = useState(false);

   const [errorMessage, setErrorMessage] = useState('');
   const [successMessage, setSuccessMessage] = useState('');

   useEffect(() => {
      const loadProfile = async () => {
         try {
            setLoading(true);
            setErrorMessage('');

            const response = await getProfile();
            setProfile(response.data);
            setContactNumber(response.data.contact_number || '');
         } catch (error: any) {
            setErrorMessage(error.response?.data?.code || 'failed_to_load_profile');
         } finally {
            setLoading(false);
         }
      };

      loadProfile();
   }, []);

   const handleSubmit = async (event: React.FormEvent) => {
      event.preventDefault();

      const normalizedContact = contactNumber.trim();

      if (!normalizedContact) {
         setErrorMessage('contact_number_required');
         return;
      }

      if (!contactNumberPattern.test(normalizedContact)) {
         setErrorMessage('invalid_contact_number');
         return;
      }

      try {
         setSaving(true);
         setErrorMessage('');
         setSuccessMessage('');

         const response = await updateProfile({ contact_number: normalizedContact });

         setProfile(response.data.profile);
         setSuccessMessage('profile_updated');

         // auto exit edit mode after save
         setIsEditing(false);

         setAuthUser({
            ...getUser(),
            user_id: response.data.profile.user_id,
            full_name: response.data.profile.full_name,
            email: response.data.profile.email,
            role: response.data.profile.role as AuthRole,
         });
      } catch (error: any) {
         setErrorMessage(error.response?.data?.code || 'profile_update_failed');
      } finally {
         setSaving(false);
      }
   };

   // cancel edit
   const handleCancel = () => {
      setIsEditing(false);
      setContactNumber(profile?.contact_number || '');
      setErrorMessage('');
   };

   if (loading) {
      return <div className="rounded-2xl bg-white p-8 shadow-sm">{t('profile_loading')}</div>;
   }

   return (
      <div>
         <div className="mb-8">
            <h1 className="text-3xl font-bold text-primary">{t('profile_title')}</h1>
            <p className="mt-2 text-secondary">{t('profile_description')}</p>
         </div>

         <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
            <div className="space-y-6 rounded-2xl bg-white p-6 shadow-sm">
               {/* Messages */}
               {errorMessage && (
                  <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                     {t(errorMessage)}
                  </div>
               )}

               {successMessage && (
                  <div className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-700">
                     {t(successMessage)}
                  </div>
               )}

               {/* Full name */}
               <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-secondary">
                     {t('full_name')}
                  </label>
                  <input
                     value={profile?.full_name || ''}
                     disabled
                     className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium disabled:bg-field disabled:cursor-not-allowed"
                  />
               </div>

               {/* Email */}
               <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-secondary">
                     {t('email')}
                  </label>
                  <input
                     value={profile?.email || ''}
                     disabled
                     className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium disabled:bg-field disabled:cursor-not-allowed"
                  />
               </div>

               {/* Role */}
               <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-secondary">
                     {t('profile_role')}
                  </label>
                  <input
                     value={profile?.role ? t(`role_${profile.role.toLowerCase()}`) : '-'}
                     disabled
                     className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium disabled:bg-field disabled:cursor-not-allowed"
                  />
               </div>

               {/* Contact number (ONLY CHANGE HERE) */}
               <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-secondary">
                     {t('profile_contact_number')}
                  </label>
                  <input
                     value={contactNumber}
                     disabled={!isEditing}
                     onChange={(event) => setContactNumber(event.target.value.replace(/\D/g, ''))}
                     placeholder="e.g. 0123456789"
                     inputMode="numeric"
                     pattern="[0-9]*"
                     className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium disabled:bg-field disabled:cursor-not-allowed"
                  />
               </div>

               <div className="flex justify-end gap-2">
                  {/* Edit button */}
                  {!isEditing && (
                     <button
                        type="button"
                        onClick={() => setIsEditing(true)}
                        className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white hover:bg-selected transition active:scale-95 cursor-pointer shadow-xs"
                     >
                        {t('edit')}
                     </button>
                  )}

                  {/* Cancel button */}
                  {isEditing && (
                     <button
                        type="button"
                        onClick={handleCancel}
                        className="rounded-xl bg-secondary px-5 py-3 text-sm font-bold text-white hover:bg-light-gray hover:text-secondary transition active:scale-95 cursor-pointer disabled:opacity-50"
                     >
                        {t('cancel')}
                     </button>
                  )}

                  {/* Save button */}
                  {isEditing && (
                     <button
                        type="submit"
                        disabled={saving}
                        className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white hover:bg-selected transition active:scale-95 shadow-xs cursor-pointer disabled:opacity-50"
                     >
                        {saving ? 'Saving...' : t('save_changes')}
                     </button>
                  )}
               </div>
            </div>

            <div className="space-y-5 rounded-2xl bg-white p-6 shadow-sm">
               <h2 className="text-lg font-bold text-primary">{t('additional_info')}</h2>

               <div className="space-y-3 text-primary">
                  <div>
                     <div className="text-sm font-semibold text-secondary">{t('profile_faculty')}</div>
                     <div className="font-medium">{profile?.faculty || '-'}</div>
                  </div>

                  <div>
                     <div className="text-sm font-semibold text-secondary">{t('profile_department')}</div>
                     <div className="font-medium">{profile?.department || '-'}</div>
                  </div>

                  <div>
                     <div className="text-sm font-semibold text-secondary">{t('profile_staff_id')}</div>
                     <div className="font-medium">{profile?.matric_or_staff_id || '-'}</div>
                  </div>

                  <div>
                     <div className="text-sm font-semibold text-secondary">{t('profile_account_status')}</div>
                     <div className="font-medium">{profile?.is_active ? 'Active' : 'Inactive'}</div>
                  </div>
               </div>
            </div>
         </form>
      </div>
   );
};

export default Profile;
