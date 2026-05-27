export const DEFAULT_ADMIN_TEST_EMAILS = [
   'm-220930@moe-dl.edu.my',
   'gohshuhui22@gmail.com',
   'huishuigoh@gmail.com',
];

export type AdminSeedConfig = {
   labAdminEmail: string;
   ptjAdminEmail: string;
   superAdminEmail: string;
};

const normalizeEmail = (value?: string) => value?.trim().toLowerCase() || '';

const readAdminEmail = (envValue: string | undefined, fallback: string) =>
   normalizeEmail(envValue) || fallback;

export const getAdminSeedConfig = (): AdminSeedConfig => ({
   labAdminEmail: readAdminEmail(process.env.ADMIN_LAB_EMAIL, DEFAULT_ADMIN_TEST_EMAILS[0]),
   ptjAdminEmail: readAdminEmail(process.env.ADMIN_PTJ_EMAIL, DEFAULT_ADMIN_TEST_EMAILS[1]),
   superAdminEmail: readAdminEmail(process.env.ADMIN_SUPER_EMAIL, DEFAULT_ADMIN_TEST_EMAILS[2]),
});

export const getAllowedSsoEmails = () => {
   const adminSeedConfig = getAdminSeedConfig();

   return new Set([
      adminSeedConfig.labAdminEmail,
      adminSeedConfig.ptjAdminEmail,
      adminSeedConfig.superAdminEmail,
   ]);
};
