import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AuthLayout from '../components/layouts/AuthLayout';
import LoadingState from '../components/LoadingState';
import { decodeJwtPayload, setAuthSession, setAuthUser } from '../services/auth.storage';
import { getProfile } from '../services/profile.api';

const SsoSuccess = () => {
   const [searchParams] = useSearchParams();

   const navigate = useNavigate();

   useEffect(() => {
      const token = searchParams.get('token');
      const pendingCheckInParam = searchParams.get('pending_check_in_equipment_id');
      console.log('[SsoSuccess] token exists:', !!token, 'pendingCheckInParam:', pendingCheckInParam);

      // no token means the SSO hand-off failed: show the normal login error instead of waiting forever
      if (!token) {
         navigate('/login?error=sso_login_failed', { replace: true });
         return;
      }

      const finishLogin = async () => {
         // store token first so subsequent API calls include Authorization header
         setAuthSession(token);

         try {
            const resp = await getProfile();

            // populate auth_user with server canonical profile
            const profile = resp.data;
            setAuthUser({
               user_id: profile.user_id,
               full_name: profile.full_name,
               email: profile.email,
               role: profile.role as any,
            });
         } catch {
            // best-effort: if fetching profile fails, fall back to decoded token
            const decoded = decodeJwtPayload(token);
            if (decoded) setAuthUser(decoded);
         }

         // Use pendingCheckInParam directly from URL (most reliable source)
         // Also clear any stale localStorage entry
         localStorage.removeItem('pending_check_in_equipment_id');

         if (pendingCheckInParam) {
            console.log('[SsoSuccess] navigating to check-in page:', pendingCheckInParam);
            navigate(`/scan-check-in/${pendingCheckInParam}`, { replace: true });
         } else {
            navigate('/dashboard', { replace: true });
         }
      };

      finishLogin();
   }, [navigate, searchParams]);

   return (
      <AuthLayout>
         <LoadingState bare />
      </AuthLayout>
   );
};

export default SsoSuccess;
