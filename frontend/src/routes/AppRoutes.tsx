import { BrowserRouter, Navigate, Outlet, Routes, Route } from 'react-router-dom';

import Login from '../pages/Login';
import Register from '../pages/Register';
import LoginExternal from '../pages/LoginExternal';
import ForgotPassword from '../pages/ForgotPassword';
import ResetPassword from '../pages/ResetPassword';
import SsoSuccess from '../pages/SSOsuccess';
import Dashboard from '../pages/Dashboard';
import BookEquipment from '../pages/BookEquipment';
import MyBookings from '../pages/MyBookings';
import CreditOverview from '../pages/CreditOverview';
import Result from '../pages/Result';
import Profile from '../pages/Profile';
import ManageLabs from '../pages/ManageLabs';
import EquipmentManagement from '../pages/EquipmentManagement';
import AddEquipment from '../pages/AddEquipment';
import EditEquipment from '../pages/EditEquipment';
import EquipmentDetails from '../pages/EquipmentDetails';
import AppLayout from '../components/layouts/AppLayout';
import { getToken, getUser, type AuthRole } from '../services/auth.storage';
import {
   ALL_AUTHENTICATED_ROLES,
   EXTERNAL_USER_ROLES,
   LAB_ADMIN_ROLES,
   STUDENT_AND_STAFF_ROLES,
   PTJ_ADMIN_ROLES,
   SUPER_ADMIN_ROLES,
} from '../config/navigation';

type RoleGateProps = {
   allowedRoles: AuthRole[];
};

const RoleGate = ({ allowedRoles }: RoleGateProps) => {
   const token = getToken();
   const user = getUser();

   if (!token || !user?.role) {
      return <Navigate to="/login" replace />;
   }

   if (!allowedRoles.includes(user.role)) {
      return <Navigate to="/dashboard" replace />;
   }

   return <Outlet />;
};

const AppRoutes = () => {
   const token = getToken();

   return (
      <BrowserRouter>
         <Routes>
            <Route path="/" element={<Navigate to={token ? '/dashboard' : '/login'} replace />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/login-external" element={<LoginExternal />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/reset-password/:token" element={<ResetPassword />} />
            <Route path="/sso-success" element={<SsoSuccess />} />
            <Route element={<AppLayout />}>
               <Route element={<RoleGate allowedRoles={ALL_AUTHENTICATED_ROLES} />}>
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/dashboard" element={<Dashboard />} />
               </Route>

               <Route
                  element={
                     <RoleGate
                        allowedRoles={[...STUDENT_AND_STAFF_ROLES, ...EXTERNAL_USER_ROLES]}
                     />
                  }
               >
                  <Route path="/book-equipment" element={<BookEquipment />} />
                  <Route path="/my-bookings" element={<MyBookings />} />
                  <Route path="/result" element={<Result />} />
               </Route>

               <Route element={<RoleGate allowedRoles={STUDENT_AND_STAFF_ROLES} />}>
                  <Route path="/credit-overview" element={<CreditOverview />} />
               </Route>

               <Route
                  element={<RoleGate allowedRoles={[...LAB_ADMIN_ROLES, ...SUPER_ADMIN_ROLES]} />}
               >
                  <Route
                     path="/booking-applications"
                     element={
                        <div className="rounded-2xl bg-white p-8 shadow-sm">
                           Booking Application Management
                        </div>
                     }
                  />
                  <Route path="/equipment-management" element={<EquipmentManagement />} />
                  <Route path="/equipment-management/add" element={<AddEquipment />} />
                  <Route path="/equipment-management/:equipmentId" element={<EquipmentDetails />} />
                  <Route
                     path="/equipment-management/:equipmentId/edit"
                     element={<EditEquipment />}
                  />
                  <Route
                     path="/result-management"
                     element={
                        <div className="rounded-2xl bg-white p-8 shadow-sm">Result Management</div>
                     }
                  />
               </Route>

               <Route
                  element={
                     <RoleGate
                        allowedRoles={[
                           ...LAB_ADMIN_ROLES,
                           ...PTJ_ADMIN_ROLES,
                           ...SUPER_ADMIN_ROLES,
                        ]}
                     />
                  }
               >
                  <Route
                     path="/reports"
                     element={<div className="rounded-2xl bg-white p-8 shadow-sm">Reports</div>}
                  />
               </Route>

               <Route
                  element={<RoleGate allowedRoles={[...PTJ_ADMIN_ROLES, ...SUPER_ADMIN_ROLES]} />}
               >
                  <Route
                     path="/credit-applications"
                     element={
                        <div className="rounded-2xl bg-white p-8 shadow-sm">
                           Credit Application Management
                        </div>
                     }
                  />
               </Route>

               <Route element={<RoleGate allowedRoles={SUPER_ADMIN_ROLES} />}>
                  <Route
                     path="/credit-configuration"
                     element={
                        <div className="rounded-2xl bg-white p-8 shadow-sm">
                           Credit Configuration
                        </div>
                     }
                  />
                  <Route path="/manage-labs" element={<ManageLabs />} />
                  <Route
                     path="/user-management"
                     element={
                        <div className="rounded-2xl bg-white p-8 shadow-sm">User Management</div>
                     }
                  />
               </Route>
            </Route>
         </Routes>
      </BrowserRouter>
   );
};

export default AppRoutes;
