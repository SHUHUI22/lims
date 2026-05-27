import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { decodeJwtPayload, setAuthSession } from '../services/auth.storage';

const SsoSuccess = () => {
   const [searchParams] = useSearchParams();

   const navigate = useNavigate();

   useEffect(() => {
      const token = searchParams.get('token');

      if (token) {
         const decoded = decodeJwtPayload(token);
         setAuthSession(token, decoded);
         navigate('/dashboard');
      }
   }, [navigate, searchParams]);

   return <div>Logging in...</div>;
};

export default SsoSuccess;