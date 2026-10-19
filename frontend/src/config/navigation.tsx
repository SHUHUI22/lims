import type { ReactNode } from 'react';

import {
   LayoutDashboard,
   CalendarDays,
   ClipboardList,
   CreditCard,
   FlaskConical,
   FileBarChart,
   Users,
   Building2,
   ClipboardCheck,
   BookText,
   Layers3,
   Star,
} from 'lucide-react';

import type { AuthRole } from '../services/auth.storage';

export type MenuItem = {
   labelKey: string;
   path: string;
   icon: ReactNode;
};

export const STUDENT_AND_STAFF_ROLES: AuthRole[] = [
   'UG_STUDENT',
   'PG_COURSEWORK_STUDENT',
   'PG_RESEARCH_STUDENT',
   'STAFF',
];
export const EXTERNAL_USER_ROLES: AuthRole[] = ['EXTERNAL_USER'];
export const LAB_ADMIN_ROLES: AuthRole[] = ['LAB_ADMIN'];
export const PTJ_ADMIN_ROLES: AuthRole[] = ['PTJ_ADMIN'];
export const SUPER_ADMIN_ROLES: AuthRole[] = ['SUPER_ADMIN'];
export const ALL_AUTHENTICATED_ROLES: AuthRole[] = [
   'UG_STUDENT',
   'PG_COURSEWORK_STUDENT',
   'PG_RESEARCH_STUDENT',
   'LAB_ADMIN',
   'PTJ_ADMIN',
   'SUPER_ADMIN',
   'EXTERNAL_USER',
   'STAFF',
];

const END_USER_MENU: MenuItem[] = [
   { labelKey: 'menu_dashboard', path: '/dashboard', icon: <LayoutDashboard size={20} /> },
   { labelKey: 'menu_book_equipment', path: '/book-equipment', icon: <CalendarDays size={20} /> },
   { labelKey: 'menu_my_bookings', path: '/my-bookings', icon: <ClipboardList size={20} /> },
   { labelKey: 'menu_credit_overview', path: '/credit-overview', icon: <CreditCard size={20} /> },
   { labelKey: 'menu_result', path: '/result', icon: <BookText size={20} /> },
];

const STAFF_MENU: MenuItem[] = [
   { labelKey: 'menu_dashboard', path: '/dashboard', icon: <LayoutDashboard size={20} /> },
   { labelKey: 'menu_book_equipment', path: '/book-equipment', icon: <CalendarDays size={20} /> },
   { labelKey: 'menu_my_bookings', path: '/my-bookings', icon: <ClipboardList size={20} /> },
   { labelKey: 'menu_credit_overview', path: '/credit-overview', icon: <CreditCard size={20} /> },
   { labelKey: 'menu_credit_applications', path: '/credit-applications', icon: <CreditCard size={20} /> },
   { labelKey: 'menu_result', path: '/result', icon: <BookText size={20} /> },
];

export const menuByRole: Record<AuthRole, MenuItem[]> = {
   UG_STUDENT: END_USER_MENU,
   PG_COURSEWORK_STUDENT: END_USER_MENU,
   PG_RESEARCH_STUDENT: END_USER_MENU,
   STAFF: STAFF_MENU,
   EXTERNAL_USER: [
      { labelKey: 'menu_dashboard', path: '/dashboard', icon: <LayoutDashboard size={20} /> },
      { labelKey: 'menu_book_equipment', path: '/book-equipment', icon: <CalendarDays size={20} /> },
      { labelKey: 'menu_my_bookings', path: '/my-bookings', icon: <ClipboardList size={20} /> },
      { labelKey: 'menu_result', path: '/result', icon: <BookText size={20} /> },
   ],
   LAB_ADMIN: [
      { labelKey: 'menu_dashboard', path: '/dashboard', icon: <LayoutDashboard size={20} /> },
      { labelKey: 'menu_booking_applications', path: '/booking-applications', icon: <ClipboardCheck size={20} /> },
      { labelKey: 'menu_equipment_management', path: '/equipment-management', icon: <FlaskConical size={20} /> },
      { labelKey: 'menu_result_management', path: '/result-management', icon: <BookText size={20} /> },
      { labelKey: 'menu_star', path: '/star', icon: <Star size={20} /> },
      { labelKey: 'menu_reports', path: '/reports', icon: <FileBarChart size={20} /> },
   ],
   PTJ_ADMIN: [
      { labelKey: 'menu_dashboard', path: '/dashboard', icon: <LayoutDashboard size={20} /> },
      { labelKey: 'menu_credit_applications', path: '/credit-applications', icon: <CreditCard size={20} /> },
      { labelKey: 'menu_star', path: '/star', icon: <Star size={20} /> },
      { labelKey: 'menu_reports', path: '/reports', icon: <FileBarChart size={20} /> },
   ],
   SUPER_ADMIN: [
      { labelKey: 'menu_dashboard', path: '/dashboard', icon: <LayoutDashboard size={20} /> },
      { labelKey: 'menu_booking_applications', path: '/booking-applications', icon: <ClipboardCheck size={20} /> },
      { labelKey: 'menu_credit_configuration', path: '/credit-configuration', icon: <Layers3 size={20} /> },
      { labelKey: 'menu_credit_applications', path: '/credit-applications', icon: <CreditCard size={20} /> },
      { labelKey: 'menu_manage_labs', path: '/manage-labs', icon: <Building2 size={20} /> },
      { labelKey: 'menu_equipment_management', path: '/equipment-management', icon: <FlaskConical size={20} /> },
      // { labelKey: 'menu_user_management', path: '/user-management', icon: <Users size={20} /> },
      { labelKey: 'menu_result_management', path: '/result-management', icon: <BookText size={20} /> },
      { labelKey: 'menu_star', path: '/star', icon: <Star size={20} /> },
      { labelKey: 'menu_reports', path: '/reports', icon: <FileBarChart size={20} /> },
   ],

};

export const getMenusForRole = (role?: AuthRole | null) => {
   if (!role) {
      return [];
   }

   return menuByRole[role] || [];
};
