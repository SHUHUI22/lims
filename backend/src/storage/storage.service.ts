import { Injectable } from '@nestjs/common';
import { existsSync, rmSync, mkdirSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';

@Injectable()
export class StorageService {
   /**
    * Deletes a file from the storage (local or cloud).
    * @param fileUrl The relative path or URL of the file.
    */
   deleteFile(fileUrl?: string | null): void {
      if (!fileUrl) return;
      const relativePath = fileUrl.startsWith('/') ? fileUrl.slice(1) : fileUrl;
      const absolutePath = join(process.cwd(), relativePath);
      if (existsSync(absolutePath)) {
         try {
            rmSync(absolutePath, { force: true });
         } catch (e) {
            console.error('Failed to remove file:', absolutePath, e);
         }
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
}
