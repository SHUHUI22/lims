// When someone scans an equipment QR code before logging in, ScanCheckIn saves the equipment id
// here. The browser keeps it through every login (password, UM login via Google, test user),
// so after login we can send them straight back to that check-in page.
const PENDING_CHECK_IN_KEY = 'pending_check_in_equipment_id';

/** Where to go after login: the waiting check-in page (once), otherwise the dashboard. */
export const takePostLoginPath = (): string => {
   const equipmentId = localStorage.getItem(PENDING_CHECK_IN_KEY);
   if (!equipmentId) return '/dashboard';
   localStorage.removeItem(PENDING_CHECK_IN_KEY);
   return `/scan-check-in/${encodeURIComponent(equipmentId)}`;
};

/** Remember the equipment a not-logged-in user scanned, for after login. */
export const savePendingCheckIn = (equipmentId: string) => {
   localStorage.setItem(PENDING_CHECK_IN_KEY, equipmentId);
};

/** Forget a waiting check-in (the user cancelled it). */
export const clearPendingCheckIn = () => {
   localStorage.removeItem(PENDING_CHECK_IN_KEY);
};
