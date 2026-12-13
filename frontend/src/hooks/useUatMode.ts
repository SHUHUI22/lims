import { useEffect, useState } from 'react';
import { getUatStatus } from '../services/auth.api';

// Asked once per page load and shared by every component that needs it
let uatModeRequest: Promise<boolean> | null = null;

const fetchUatMode = () => {
   if (!uatModeRequest) {
      uatModeRequest = getUatStatus()
         .then((res) => res.data.uat_mode === true)
         .catch(() => false);
   }
   return uatModeRequest;
};

/** Whether the server runs in UAT mode; false until the server answers, or if it cannot be reached. */
export default function useUatMode() {
   const [uatMode, setUatMode] = useState(false);

   useEffect(() => {
      let active = true;
      fetchUatMode().then((value) => {
         if (active) setUatMode(value);
      });
      return () => {
         active = false;
      };
   }, []);

   return uatMode;
}
