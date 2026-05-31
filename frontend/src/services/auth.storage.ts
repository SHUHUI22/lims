// role can ONLY be one of these values
export type AuthRole =
   | 'UG_STUDENT'
   | 'PG_COURSEWORK_STUDENT'
   | 'PG_RESEARCH_STUDENT'
   | 'LAB_ADMIN'
   | 'PTJ_ADMIN'
   | 'SUPER_ADMIN'
   | 'EXTERNAL_USER'
   | 'STAFF';

export interface AuthUser {
   user_id?: string;
   full_name?: string;
   email?: string;
   role?: AuthRole;
}

const TOKEN_KEY = 'token';
const USER_KEY = 'auth_user';

const authStorage = sessionStorage;

export const getToken = () => authStorage.getItem(TOKEN_KEY);

export const getUser = (): AuthUser | null => {
   const rawUser = authStorage.getItem(USER_KEY);

   if (!rawUser) {
      return null;
   }

   try {
      // Converts string → object
      return JSON.parse(rawUser) as AuthUser;
   } catch {
      return null;
   }
};

export const setAuthSession = (token: string, user?: AuthUser | null) => {
   authStorage.setItem(TOKEN_KEY, token);

   if (user) {
      // Converts object → string
      authStorage.setItem(USER_KEY, JSON.stringify(user));
   } else {
      authStorage.removeItem(USER_KEY);
   }
};

export const setAuthUser = (user: AuthUser | null) => {
   if (user) {
      authStorage.setItem(USER_KEY, JSON.stringify(user));
      return;
   }

   authStorage.removeItem(USER_KEY);
};

export const clearAuthSession = () => {
   authStorage.removeItem(TOKEN_KEY);
   authStorage.removeItem(USER_KEY);
};

export const logout = () => {
   clearAuthSession();
};

export const decodeJwtPayload = (token: string) => {
   const payload = token.split('.')[1];

   if (!payload) {
      return null;
   }

   const normalizedPayload = payload.replace(/-/g, '+').replace(/_/g, '/');
   const padding = '='.repeat((4 - (normalizedPayload.length % 4)) % 4);

   try {
      return JSON.parse(atob(normalizedPayload + padding)) as AuthUser;
   } catch {
      return null;
   }
};
