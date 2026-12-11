// Input rules shared by the forms. The backend checks the same rules again.

// at least 8 characters, with a number and one of !@#$%^&* (as AuthService checks)
export const PASSWORD_REGEX = /^(?=.*[0-9])(?=.*[!@#$%^&*])[A-Za-z0-9!@#$%^&*]{8,}$/;

// file types the upload endpoints accept (see backend common/upload/upload-options.ts)
export const DOCUMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.csv';
export const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp';
