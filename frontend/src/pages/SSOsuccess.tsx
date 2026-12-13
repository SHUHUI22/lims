import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AuthLayout from '../components/layouts/AuthLayout';
import LoadingState from '../components/LoadingState';
import { decodeJwtPayload, setAuthSession, setAuthUser } from '../services/auth.storage';
import { getProfile } from '../services/profile.api';
import { takePostLoginPath } from '../utils/postLoginRedirect';

const SsoSuccess = () => {
   const [searchParams] = useSearchParams();

   const navigate = useNavigate();

   useEffect(() => {
      const token = searchParams.get('token');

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

         navigate(takePostLoginPath(), { replace: true });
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
