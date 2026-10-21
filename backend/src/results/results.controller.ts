import {
   Controller,
   Get,
   Post,
   Delete,
   Body,
   Param,
   Req,
   UseGuards,
   UseInterceptors,
   UploadedFile,
   ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'fs';
import { extname, join } from 'path';
import { ResultsService } from './results.service';
import { StorageService } from '../storage/storage.service';
import { ResultClassification } from '@prisma/client';

const uploadInterceptorOptions = {
   storage: diskStorage({
      destination: (_req: any, _file: any, callback: any) => {
         const uploadDir = join(process.cwd(), 'uploads', 'results');
         mkdirSync(uploadDir, { recursive: true });
         callback(null, uploadDir);
      },
      filename: (_req: any, file: any, callback: any) => {
         const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
         callback(null, `${uniqueSuffix}${extname(file.originalname)}`);
      },
   }),
};

@Controller('results')
export class ResultsController {
   constructor(
      private resultsService: ResultsService,
      private storageService: StorageService
   ) {}

   // 1. Get completed bookings for results dashboard (Admin/Lab Admin only)
   @Get('admin')
   @UseGuards(AuthGuard('jwt'))
   getAdminCompletedBookings(@Req() req: any) {
      return this.resultsService.getAdminCompletedBookings(req.user);
   }

   // 2. Upload/create result (Admin/Lab Admin only)
   @Post('upload')
   @UseGuards(AuthGuard('jwt'))
   @UseInterceptors(FileInterceptor('file', uploadInterceptorOptions))
   uploadResult(
      @Req() req: any,
      @Body() body: { booking_id: string; classification: ResultClassification; remark?: string },
      @UploadedFile() file?: any
   ) {
      if (req.user.role !== 'SUPER_ADMIN' && req.user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException('Unauthorized access');
      }

      const fileUrl = file
         ? JSON.stringify({
              file_url: `/uploads/results/${file.filename}`,
              original_name: file.originalname,
           })
         : null;
      return this.resultsService.uploadResult(
         req.user.user_id,
         body.booking_id,
         body.classification,
         fileUrl,
         body.remark || null
      );
   }

   // 3. Delete result (Admin/Lab Admin only)
   @Delete(':resultId')
   @UseGuards(AuthGuard('jwt'))
   async deleteResult(@Req() req: any, @Param('resultId') resultId: string) {
      const fileUrl = await this.resultsService.deleteResult(req.user, resultId);
      if (fileUrl) {
         this.storageService.deleteFile(fileUrl);
      }
      return { success: true };
   }

   // 4. Download / check survey before downloading (General User & Admins)
   @Get('download/:bookingId')
   @UseGuards(AuthGuard('jwt'))
   downloadResult(@Req() req: any, @Param('bookingId') bookingId: string) {
      return this.resultsService.downloadResult(req.user, bookingId);
   }
}
