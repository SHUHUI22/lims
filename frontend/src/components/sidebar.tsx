import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';

import { LogOut, Menu, X } from 'lucide-react';

import { clearAuthSession, getUser } from '../services/auth.storage';
import { getMenusForRole, type MenuItem } from '../config/navigation';
import { useTranslation } from 'react-i18next';

interface SidebarProps {
   mobileOpen?: boolean;
   onCloseMobile?: () => void;
}

export default function Sidebar({ mobileOpen = false, onCloseMobile }: SidebarProps) {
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
         className={`
            fixed inset-y-0 left-0 z-50 flex h-screen flex-col bg-primary text-white transition-all duration-300 shrink-0
            md:static md:z-auto md:flex
            ${mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'}
            ${collapsed ? 'w-72 md:w-20' : 'w-72 md:w-72'}
         `}
      >
         {/* Header */}
         <div className="flex items-center justify-between border-b border-selected p-4">
            {(!collapsed || mobileOpen) && (
               <div className="flex items-center justify-center gap-3">
                  <h1 className="text-2xl text-yellow font-bold tracking-wide">LIMS</h1>
                  <div className="w-px h-10 bg-yellow md:h-12" />
                  <p className="text-xs text-yellow">{t('common.rfac_short_name')}</p>
               </div>
            )}

            {/* Desktop toggle button */}
            <button
               onClick={() => setCollapsed(!collapsed)}
               className="hidden md:block rounded-md p-2 hover:bg-selected transition-all duration-200 active:scale-95 cursor-pointer"
            >
               <Menu size={20} />
            </button>

            {/* Mobile close button */}
            <button
               onClick={onCloseMobile}
               className="block md:hidden rounded-md p-2 hover:bg-selected transition-all duration-200 active:scale-95 cursor-pointer"
               aria-label={t('common.close_menu')}
            >
               <X size={20} />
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
                     onClick={onCloseMobile}
                     className={`flex items-center gap-3 rounded-lg px-4 py-3 transition
                        ${isActive ? 'bg-selected' : 'hover:bg-selected'}
                        ${collapsed ? 'md:justify-center' : ''}
                     `}
                  >
                     {menu.icon}

                     {/* Text label: hidden only when collapsed on desktop */}
                     <span className={collapsed ? 'md:hidden' : 'inline'}>
                        {t(menu.labelKey)}
                     </span>
                  </Link>
               );
            })}
         </div>

         {/* Logout */}
         <button
            onClick={() => {
               onCloseMobile?.();
               handleLogout();
            }}
            className={`flex items-center gap-3 border-t border-selected p-4 transition hover:bg-red cursor-pointer w-full
               ${collapsed ? 'md:justify-center' : ''}
            `}
         >
            <LogOut size={20} />
            <span className={collapsed ? 'md:hidden' : 'inline'}>
               {t('common.logout')}
            </span>
         </button>
      </div>
   );
}
