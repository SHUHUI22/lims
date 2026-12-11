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
   ParseUUIDPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FileInterceptor } from '@nestjs/platform-express';
import { ResultsService } from './results.service';
import { StorageService } from '../storage/storage.service';
import { UploadResultDto } from './dto/upload-result.dto';
import { diskUploadOptions } from '../common/upload/upload-options';

const uploadInterceptorOptions = diskUploadOptions('results');

@Controller('results')
export class ResultsController {
   constructor(
      private resultsService: ResultsService,
      private storageService: StorageService
   ) {}

   // 1. Get completed bookings for results dashboard (Admin/Lab Admin only)
   @Get('admin')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   getAdminCompletedBookings(@Req() req: any) {
      return this.resultsService.getAdminCompletedBookings(req.user);
   }

   // 2. Upload/create result (Admin/Lab Admin only)
   @Post('upload')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @UseInterceptors(FileInterceptor('file', uploadInterceptorOptions))
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   uploadResult(@Req() req: any, @Body() body: UploadResultDto, @UploadedFile() file?: any) {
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
   async deleteResult(@Req() req: any, @Param('resultId', ParseUUIDPipe) resultId: string) {
      const fileUrl = await this.resultsService.deleteResult(req.user, resultId);
      if (fileUrl) {
         this.storageService.deleteFile(fileUrl);
      }
      return { success: true };
   }

   // 4. Download / check survey before downloading (General User & Admins)
   @Get('download/:bookingId')
   @UseGuards(AuthGuard('jwt'))
   downloadResult(@Req() req: any, @Param('bookingId', ParseUUIDPipe) bookingId: string) {
      return this.resultsService.downloadResult(req.user, bookingId);
   }
}
