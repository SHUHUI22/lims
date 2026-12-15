// Where the app is reachable, from .env, so the same code runs on a laptop and on a server.
// Without a setting, the laptop defaults are used (frontend on 5173, backend on 3000).

const LOCAL_FRONTEND_URL = 'http://localhost:5173';
const LOCAL_GOOGLE_CALLBACK_URL = 'http://localhost:3000/auth/google/callback';

/** Every address the frontend is served from (FRONTEND_URL, comma separated), without a trailing "/". */
export const getFrontendUrls = (): string[] => {
   const urls = (process.env.FRONTEND_URL || LOCAL_FRONTEND_URL)
      .split(',')
      .map((url) => url.trim().replace(/\/+$/, ''))
      .filter(Boolean);
   return urls.length > 0 ? urls : [LOCAL_FRONTEND_URL];
};

/** The main frontend address: for links in emails, QR codes and the redirect after UM login. */
export const getFrontendUrl = (): string => getFrontendUrls()[0];

/** Where Google sends the user back after UM login; must also be listed in the Google Cloud Console. */
export const getGoogleCallbackUrl = (): string =>
   process.env.GOOGLE_CALLBACK_URL?.trim() || LOCAL_GOOGLE_CALLBACK_URL;

/** Whether UM login through Google is set up (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env). */
export const isGoogleLoginConfigured = (): boolean =>
   !!process.env.GOOGLE_CLIENT_ID?.trim() && !!process.env.GOOGLE_CLIENT_SECRET?.trim();
