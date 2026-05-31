import { useTranslation } from 'react-i18next';
import { getUser, type AuthRole } from '../services/auth.storage';

const ADMIN_ROLES: AuthRole[] = ['LAB_ADMIN', 'PTJ_ADMIN', 'SUPER_ADMIN'];

const Dashboard = () => {
   const { t } = useTranslation();
   const user = getUser();
   const displayName = user?.full_name?.trim();
   const welcomeText = displayName ? t('welcome_message', { name: displayName }) : t('welcome_back');
   const isAdmin = user?.role ? ADMIN_ROLES.includes(user.role) : false;
   const isExternalUser = user?.role === 'EXTERNAL_USER';
   const showCredits = !isExternalUser;

   if (isAdmin) {
      return (
         <div className="flex flex-col h-full">
            <div className="bg-primary py-6 px-10 rounded-2xl shadow">
               <h1 className="text-4xl font-bold text-yellow">{welcomeText}</h1>
            </div>

            <div className="grid grid-cols-2 gap-6 mt-8 flex-1 min-h-0 h-full">
               <div className="bg-white p-6 rounded-2xl shadow h-full" />
               <div className="bg-white p-6 rounded-2xl shadow h-full">Card 2</div>
               <div className="bg-white p-6 rounded-2xl shadow h-full">Card 3</div>
               <div className="bg-white p-6 rounded-2xl shadow h-full">Card 4</div>
            </div>
         </div>
      );
   }

   return (
      <div className="flex flex-col h-full">
         <div className="bg-primary py-6  px-10 rounded-2xl shadow">
            <div className="flex justify-between items-start">
               <h1 className="text-4xl font-bold text-yellow">
                  {welcomeText}
               </h1>
               {showCredits && (
                  <h1 className="text-xl text-secondary font-medium text-right">{t('available_credits')}</h1>
               )}
            </div>

            <div className="flex justify-between items-center mt-2">
               <h1 className="text-xl text-secondary font-medium">{t('dashboard_message')}</h1>
               {showCredits && <h1 className="text-4xl font-bold text-yellow">RM 100.00</h1>}
            </div>
         </div>

         <div className="grid grid-cols-2 gap-6 mt-8 flex-1 min-h-0 h-full">
            <div className="grid grid-rows-2 gap-6 h-full">
               <div className="bg-white p-6 rounded-2xl shadow">Card 1</div>

               <div className="bg-white p-6 rounded-2xl shadow">Card 1</div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow">Card 2</div>
         </div>
      </div>
   );
};

export default Dashboard;