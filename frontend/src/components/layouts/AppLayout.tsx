import { Navigate, Outlet } from 'react-router-dom';
import Sidebar from '../sidebar';
import Topbar from '../topbar';
import { getToken } from '../../services/auth.storage';

export default function AppLayout() {
   const token = getToken();

   if (!token) {
      return <Navigate to="/login" replace />;
   }

   return (
      <div className="flex min-h-screen bg-slate-100">
         <Sidebar />

         <div className="flex min-h-screen flex-1 flex-col overflow-hidden">
            <Topbar />

            <div className="flex-1 overflow-y-auto px-8 py-4">
               <Outlet />
            </div>
         </div>
      </div>
   );
}
