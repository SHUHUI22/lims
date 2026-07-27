import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';

import { LogOut, Menu } from 'lucide-react';

import { clearAuthSession, getUser } from '../services/auth.storage';
import { getMenusForRole, type MenuItem } from '../config/navigation';
import { useTranslation } from 'react-i18next';

export default function Sidebar() {
   const [collapsed, setCollapsed] = useState(false);

   const navigate = useNavigate();
   const location = useLocation();
   const user = getUser();

   const role = user?.role;

   const menus: MenuItem[] = getMenusForRole(role);
   const { t } = useTranslation();

   const handleLogout = () => {
      clearAuthSession();
      navigate('/login', { replace: true });
   };

   return (
      <div
         className={`flex h-screen flex-col bg-primary text-white transition-all duration-300
         ${collapsed ? 'w-20' : 'w-72'}`}
      >
         {/* Header */}
         <div className="flex items-center justify-between border-b border-selected p-4">
            {!collapsed && (
               <div className="flex items-center justify-center gap-3">
                  <h1 className="text-2xl text-yellow font-bold tracking-wide">LIMS</h1>
                  <div className="w-px h-10 bg-yellow md:h-12" />
                  <p className="text-xs text-yellow">Research Facility Centre</p>
               </div>
            )}

            <button
               onClick={() => setCollapsed(!collapsed)}
               className="rounded-md p-2 hover:bg-selected transition-all duration-200 active:scale-95 cursor-pointer"
            >
               <Menu size={20} />
            </button>
         </div>

         {/* Menu */}
         <div className="flex-1 space-y-2 overflow-y-auto p-2">
            {menus.map((menu) => {
               const isActive =
                  location.pathname === menu.path ||
                  (menu.path !== '/' && location.pathname.startsWith(menu.path + '/'));

               return (
                  <Link
                     key={menu.path}
                     to={menu.path}
                     className={`flex items-center gap-3 rounded-lg px-4 py-3 transition
                        ${isActive ? 'bg-selected' : 'hover:bg-selected'}
                        ${collapsed ? 'justify-center' : ''}
                     `}
                  >
                     {menu.icon}

                     {!collapsed && <span>{t(menu.labelKey)}</span>}
                  </Link>
               );
            })}
         </div>

         {/* Logout */}
         <button
            onClick={handleLogout}
            className={`flex items-center gap-3 border-t border-selected p-4 transition hover:bg-red cursor-pointer
               ${collapsed ? 'justify-center' : ''}
            `}
         >
            <LogOut size={20} />
            {!collapsed && <span>{t('logout') || 'Log Out'}</span>}
         </button>
      </div>
   );
}
