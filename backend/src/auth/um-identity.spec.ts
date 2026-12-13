import { isAllowedUmLoginEmail, isUmEmail } from './um-identity';
import { getAdminEmailConfig } from './admin-emails.config';

describe('UM email checks', () => {
   it('knows UM student and staff addresses, in any capitals', () => {
      expect(isUmEmail('23004975@siswa.um.edu.my')).toBe(true);
      expect(isUmEmail('lecturer@um.edu.my')).toBe(true);
      expect(isUmEmail('Lecturer@UM.EDU.MY')).toBe(true);
   });

   it('does not take look-alike or other addresses as UM', () => {
      expect(isUmEmail('someone@gmail.com')).toBe(false);
      expect(isUmEmail('someone@um.edu.my.evil.com')).toBe(false);
      expect(isUmEmail('someone@notum.edu.my')).toBe(false);
   });

   it('lets the configured admin emails use UM login, but not other outside emails', () => {
      const { superAdminEmail } = getAdminEmailConfig();
      expect(isAllowedUmLoginEmail(superAdminEmail.toUpperCase())).toBe(true);
      expect(isAllowedUmLoginEmail('lecturer@um.edu.my')).toBe(true);
      expect(isAllowedUmLoginEmail('someone@gmail.com')).toBe(false);
   });
});
