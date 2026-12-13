export const DEFAULT_ADMIN_TEST_EMAILS = [
   'fyplims123+labadmin1@gmail.com',
   'fyplims123+labadmin2@gmail.com',
   'fyplims123@gmail.com',
];

export type AdminEmailConfig = {
   labAdminEmail: string;
   labAdmin2Email: string;
   superAdminEmail: string;
};

const normalizeEmail = (value?: string) => value?.trim().toLowerCase() || '';

const readAdminEmail = (envValue: string | undefined, fallback: string) =>
   normalizeEmail(envValue) || fallback;

export const getAdminEmailConfig = (): AdminEmailConfig => ({
   labAdminEmail: readAdminEmail(process.env.ADMIN_LAB_EMAIL, DEFAULT_ADMIN_TEST_EMAILS[0]),
   labAdmin2Email: readAdminEmail(process.env.ADMIN_LAB_2_EMAIL, DEFAULT_ADMIN_TEST_EMAILS[1]),
   superAdminEmail: readAdminEmail(process.env.ADMIN_SUPER_EMAIL, DEFAULT_ADMIN_TEST_EMAILS[2]),
});

export const getAdminEmails = () => {
   const adminEmails = getAdminEmailConfig();

   return new Set([
      adminEmails.labAdminEmail,
      adminEmails.labAdmin2Email,
      adminEmails.superAdminEmail,
   ]);
};
