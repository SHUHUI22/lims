import {
   getFrontendUrl,
   getFrontendUrls,
   getGoogleCallbackUrl,
   isGoogleLoginConfigured,
} from './app-urls';

describe('app addresses from .env', () => {
   const saved = { ...process.env };
   afterEach(() => {
      process.env = { ...saved };
   });

   it('uses the laptop addresses when nothing is set', () => {
      delete process.env.FRONTEND_URL;
      delete process.env.GOOGLE_CALLBACK_URL;
      expect(getFrontendUrl()).toBe('http://localhost:5173');
      expect(getGoogleCallbackUrl()).toBe('http://localhost:3000/auth/google/callback');
   });

   it('reads the server addresses, first FRONTEND_URL is the main one', () => {
      process.env.FRONTEND_URL = ' https://lims.um.edu.my/ , http://10.0.0.5 ';
      process.env.GOOGLE_CALLBACK_URL = 'https://lims.um.edu.my/api/auth/google/callback';
      expect(getFrontendUrls()).toEqual(['https://lims.um.edu.my', 'http://10.0.0.5']);
      expect(getFrontendUrl()).toBe('https://lims.um.edu.my');
      expect(getGoogleCallbackUrl()).toBe('https://lims.um.edu.my/api/auth/google/callback');
   });

   it('knows whether UM login through Google is set up', () => {
      process.env.GOOGLE_CLIENT_ID = 'id';
      process.env.GOOGLE_CLIENT_SECRET = ' ';
      expect(isGoogleLoginConfigured()).toBe(false);
      process.env.GOOGLE_CLIENT_SECRET = 'secret';
      expect(isGoogleLoginConfigured()).toBe(true);
   });
});
