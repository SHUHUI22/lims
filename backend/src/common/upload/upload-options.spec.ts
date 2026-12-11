import { BadRequestException } from '@nestjs/common';
import { diskUploadOptions, IMAGE_TYPES, MAX_UPLOAD_BYTES } from './upload-options';

type FilterCallback = (error: Error | null, accept: boolean) => void;

// runs the options' file filter for a file name and returns what it decided
function check(options: ReturnType<typeof diskUploadOptions>, originalname: string) {
   const callback = jest.fn<void, Parameters<FilterCallback>>();
   const filter = options.fileFilter as (req: unknown, file: unknown, cb: FilterCallback) => void;
   filter({}, { fieldname: 'file', originalname }, callback);
   const [error, accept] = callback.mock.calls[0];
   return { error, accept };
}

describe('diskUploadOptions', () => {
   it('accepts documents and images, in any letter case', () => {
      const options = diskUploadOptions('results');
      for (const name of [
         'report.pdf',
         'photo.JPG',
         'scan.png',
         'notes.docx',
         'data.xlsx',
         'data.csv',
      ]) {
         expect(check(options, name)).toEqual({ error: null, accept: true });
      }
   });

   it('rejects other file types with invalid_file_type', () => {
      const { error, accept } = check(diskUploadOptions('results'), 'setup.exe');
      expect(accept).toBe(false);
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toEqual({ code: 'invalid_file_type' });
   });

   it('accepts only images when given IMAGE_TYPES', () => {
      const options = diskUploadOptions('equipment', IMAGE_TYPES);
      expect(check(options, 'photo.webp').accept).toBe(true);
      expect(check(options, 'manual.pdf').accept).toBe(false);
   });

   it('limits the file size to 10 MB', () => {
      expect(diskUploadOptions('results').limits).toEqual({ fileSize: MAX_UPLOAD_BYTES });
      expect(MAX_UPLOAD_BYTES).toBe(10 * 1024 * 1024);
   });
});
