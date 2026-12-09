import { useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../sidebar';
import Topbar from '../topbar';
import ErrorBoundary from '../ErrorBoundary';
import { getToken } from '../../services/auth.storage';

export default function AppLayout() {
   const token = getToken();
   const location = useLocation();
   const [mobileOpen, setMobileOpen] = useState(false);

   if (!token) {
      return <Navigate to="/login" replace />;
   }

   return (
      <div className="app-layout-root flex h-screen w-full max-w-full bg-slate-100 overflow-hidden relative">
         {/* Backdrop Overlay for Mobile Sidebar */}
         {mobileOpen && (
            <div
               className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs md:hidden transition-opacity duration-200"
               onClick={() => setMobileOpen(false)}
            />
         )}

         {/* Sidebar with mobile state */}
         <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

         <div className="app-layout-main flex h-screen flex-1 min-w-0 flex-col overflow-hidden bg-slate-100">
            {/* Topbar */}
            <Topbar onToggleSidebar={() => setMobileOpen(!mobileOpen)} />

            <div className="app-layout-content flex-1 overflow-y-auto px-4 py-4 md:px-8 bg-slate-100">
               {/* keyed by route: a crash on one page clears when the user navigates away */}
               <ErrorBoundary key={location.pathname}>
                  <Outlet />
               </ErrorBoundary>
            </div>
         </div>
      </div>
   );
}
