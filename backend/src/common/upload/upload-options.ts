import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { mkdirSync } from 'fs';
import { diskStorage } from 'multer';
import { extname, join } from 'path';

// File types the upload endpoints accept, by extension (the frontend's `accept` lists match these)
export const DOCUMENT_TYPES = [
   '.pdf',
   '.jpg',
   '.jpeg',
   '.png',
   '.doc',
   '.docx',
   '.xls',
   '.xlsx',
   '.csv',
];
export const IMAGE_TYPES = ['.jpg', '.jpeg', '.png', '.webp'];

// A larger file is rejected with 413, which the exception filter sends as `file_too_large`
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

type UploadRequest = { query?: Record<string, unknown> };
type UploadFile = { fieldname: string; originalname: string };

/**
 * Multer options shared by every upload endpoint: saves the file under `uploads/<folder>` with a
 * unique name, rejects a file type not in `allowedTypes` (400 `invalid_file_type`), and limits the size.
 * @param folder the folder under `uploads`, or a function choosing it from the request and file
 */
export function diskUploadOptions(
   folder: string | ((req: UploadRequest, file: UploadFile) => string),
   allowedTypes: string[] = DOCUMENT_TYPES
): MulterOptions {
   return {
      storage: diskStorage({
         destination: (req, file, callback) => {
            const subfolder = typeof folder === 'string' ? folder : folder(req, file);
            const uploadDir = join(process.cwd(), 'uploads', subfolder);
            mkdirSync(uploadDir, { recursive: true });
            callback(null, uploadDir);
         },
         filename: (_req, file, callback) => {
            const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
            callback(null, `${uniqueSuffix}${extname(file.originalname).toLowerCase()}`);
         },
      }),
      limits: { fileSize: MAX_UPLOAD_BYTES },
      fileFilter: (_req, file, callback) => {
         if (allowedTypes.includes(extname(file.originalname).toLowerCase())) {
            callback(null, true);
         } else {
            callback(new BadRequestException({ code: 'invalid_file_type' }), false);
         }
      },
   };
}
