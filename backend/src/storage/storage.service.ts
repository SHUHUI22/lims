import { Injectable } from '@nestjs/common';
import { existsSync, rmSync, mkdirSync, writeFileSync } from 'fs';
import { join, dirname, extname, resolve, sep } from 'path';

@Injectable()
export class StorageService {
   /**
    * Deletes a file from the storage (local or cloud).
    * @param fileUrl The relative path or URL of the file.
    */
   deleteFile(fileUrl?: string | null): void {
      if (!fileUrl) return;
      let targetPath = fileUrl;
      if (typeof targetPath === 'string' && targetPath.trim().startsWith('{')) {
         try {
            const parsed = JSON.parse(targetPath);
            targetPath = parsed.file_url || parsed.url || targetPath;
         } catch {
            // treat as plain string
         }
      }
      const absolutePath = this.resolveUploadPath(targetPath);
      if (absolutePath && existsSync(absolutePath)) {
         try {
            rmSync(absolutePath, { force: true });
         } catch (e) {
            console.error('Failed to remove file:', absolutePath, e);
         }
      }
   }

   /**
    * The absolute path of a stored file, or null when the path leads outside
    * the uploads folder (or outside `uploads/<subfolder>` when one is given), e.g. with "..".
    */
   resolveUploadPath(fileUrl: string, subfolder = ''): string | null {
      const root = resolve(process.cwd(), 'uploads', subfolder);
      const relativePath = fileUrl.trim().replace(/^\/+/, '');
      const absolutePath = resolve(process.cwd(), relativePath);
      return absolutePath.startsWith(root + sep) ? absolutePath : null;
   }

   /**
    * Deletes every stored file a saved value points to: a path, a `{ file_url }` or `{ url }` object,
    * a list of those, the same as JSON text, or comma-separated paths.
    * Only paths inside an uploads folder are deleted.
    */
   deleteFiles(value: unknown): void {
      if (!value) return;
      if (Array.isArray(value)) {
         value.forEach((item) => this.deleteFiles(item));
         return;
      }
      if (typeof value === 'object') {
         const file = value as { file_url?: unknown; url?: unknown };
         this.deleteFiles(file.file_url || file.url);
         return;
      }
      if (typeof value !== 'string') return;

      const text = value.trim();
      if (text.startsWith('[') || text.startsWith('{')) {
         try {
            this.deleteFiles(JSON.parse(text));
            return;
         } catch {
            // not JSON: treat it as a path below
         }
      }
      if (text.includes(',')) {
         text.split(',').forEach((part) => this.deleteFiles(part));
         return;
      }
      if (text.includes('uploads/')) {
         this.deleteFile(text);
      }
   }

   /**
    * Uploads a raw buffer to storage (local disk or cloud).
    * @param buffer The file buffer to write.
    * @param relativePath The target relative path (e.g., 'uploads/equipment/qrs/123.png').
    */
   async uploadBuffer(buffer: Buffer, relativePath: string): Promise<string> {
      const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
      const absolutePath = join(process.cwd(), cleanPath);
      const dir = dirname(absolutePath);
      
      if (!existsSync(dir)) {
         mkdirSync(dir, { recursive: true });
      }

      writeFileSync(absolutePath, buffer);
      return relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
   }

   /**
    * Uploads or normalizes a Multer file to storage (local disk or cloud).
    * @param file Express.Multer.File
    * @param subfolder e.g. 'star/self-audit', 'star/rtp', 'star/sc', 'results'
    */
   async uploadFile(
      file: any,
      subfolder = 'general'
   ): Promise<{ file_url: string; original_name: string }> {
      const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      const ext = extname(file.originalname || '');
      const relativePath = `uploads/${subfolder}/${uniqueSuffix}${ext}`;

      if (file.buffer) {
         const fileUrl = await this.uploadBuffer(file.buffer, relativePath);
         return {
            file_url: fileUrl,
            original_name: file.originalname,
         };
      }

      if (file.filename) {
         return {
            file_url: `/uploads/${subfolder}/${file.filename}`,
            original_name: file.originalname,
         };
      }

      return {
         file_url: `/${relativePath}`,
         original_name: file.originalname,
      };
   }
}
