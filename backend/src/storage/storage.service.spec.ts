import { StorageService } from './storage.service';

describe('StorageService.deleteFiles', () => {
   let service: StorageService;
   let deleteFile: jest.SpyInstance<void, [fileUrl?: string | null]>;

   beforeEach(() => {
      service = new StorageService();
      deleteFile = jest.spyOn(service, 'deleteFile').mockImplementation(() => undefined);
   });

   const deleted = () => deleteFile.mock.calls.map(([fileUrl]) => fileUrl);

   it('deletes a single path', () => {
      service.deleteFiles('/uploads/bookings/a.pdf');
      expect(deleted()).toEqual(['/uploads/bookings/a.pdf']);
   });

   it('deletes the file of a { file_url } or { url } object, given as an object or as JSON text', () => {
      service.deleteFiles({ file_url: '/uploads/star/a.png', original_name: 'a.png' });
      service.deleteFiles(JSON.stringify({ url: '/uploads/star/b.png' }));
      expect(deleted()).toEqual(['/uploads/star/a.png', '/uploads/star/b.png']);
   });

   it('deletes every file of a list, given as an array or as JSON text', () => {
      service.deleteFiles(['/uploads/star/a.png', { file_url: '/uploads/star/b.png' }]);
      service.deleteFiles(
         JSON.stringify([{ file_url: '/uploads/bookings/c.pdf' }, '/uploads/bookings/d.pdf'])
      );
      expect(deleted()).toEqual([
         '/uploads/star/a.png',
         '/uploads/star/b.png',
         '/uploads/bookings/c.pdf',
         '/uploads/bookings/d.pdf',
      ]);
   });

   it('deletes each of comma-separated paths', () => {
      service.deleteFiles('/uploads/star/a.png, /uploads/star/b.png');
      expect(deleted()).toEqual(['/uploads/star/a.png', '/uploads/star/b.png']);
   });

   it('ignores empty values and anything outside an uploads folder', () => {
      service.deleteFiles(null);
      service.deleteFiles('');
      service.deleteFiles('https://example.com/report.pdf');
      service.deleteFiles('../secrets.env');
      service.deleteFiles({ original_name: 'no-path.pdf' });
      expect(deleted()).toEqual([]);
   });

   it('treats text that only looks like JSON as a path', () => {
      service.deleteFiles('{not json');
      expect(deleted()).toEqual([]);
   });
});

describe('StorageService.resolveUploadPath', () => {
   const service = new StorageService();

   it('accepts a path inside uploads, with or without a leading slash', () => {
      expect(service.resolveUploadPath('/uploads/star/a.png')).not.toBeNull();
      expect(service.resolveUploadPath('uploads/star/a.png', 'star')).not.toBeNull();
   });

   it('refuses paths that leave uploads (or the given subfolder) through ".."', () => {
      expect(service.resolveUploadPath('uploads/star/../../.env')).toBeNull();
      expect(service.resolveUploadPath('uploads/star/../bookings/a.pdf', 'star')).toBeNull();
      expect(service.resolveUploadPath('src/main.ts')).toBeNull();
      expect(service.resolveUploadPath('uploads')).toBeNull();
   });

   it('refuses JSON text, so it cannot smuggle a path past the check', () => {
      expect(service.resolveUploadPath('{"x":"uploads/star/","file_url":"src/main.ts"}', 'star')).toBeNull();
   });
});
