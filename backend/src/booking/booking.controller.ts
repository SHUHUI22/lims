import {
   Body,
   Controller,
   Delete,
   Get,
   Param,
   Patch,
   Post,
   Query,
   Req,
   UploadedFiles,
   UseGuards,
   UseInterceptors,
   UsePipes,
   ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'fs';
import { extname, join } from 'path';
import { BookingService } from './booking.service';
import { CreateBookingDto } from './dto/create-booking.dto';

const uploadInterceptorOptions = {
   storage: diskStorage({
      destination: (_req: any, file: any, callback: any) => {
         const subfolder = file.fieldname === 'payment_proof' ? 'proofs' : 'documents';
         const uploadDir = join(process.cwd(), 'uploads', 'bookings', subfolder);
         mkdirSync(uploadDir, { recursive: true });
         callback(null, uploadDir);
      },
      filename: (_req: any, file: any, callback: any) => {
         const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
         callback(null, `${uniqueSuffix}${extname(file.originalname)}`);
      },
   }),
};

@Controller('equipment-booking')
export class BookingController {
   constructor(private bookingService: BookingService) {}

   @Get('equipment')
   @UseGuards(AuthGuard('jwt'))
   listEquipments() {
      return this.bookingService.listEquipments();
   }

   @Get('credits')
   @UseGuards(AuthGuard('jwt'))
   getCredits(@Req() req: any) {
      return this.bookingService.getUserCreditDetails(req.user.user_id);
   }

   @Get('my-history')
   @UseGuards(AuthGuard('jwt'))
   getMyHistory(@Req() req: any) {
      return this.bookingService.getUserBookingHistory(req.user);
   }

   @Get('admin/applications')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   getAdminApplications(@Req() req: any) {
      return this.bookingService.getAdminApplications(req.user);
   }

   @Get(':equipmentId/availability')
   @UseGuards(AuthGuard('jwt'))
   getAvailability(
      @Param('equipmentId') equipmentId: string,
      @Query('start_date') startDate: string,
      @Query('end_date') endDate: string
   ) {
      return this.bookingService.getEquipmentAvailability(equipmentId, startDate, endDate);
   }

   @Post()
   @UseGuards(AuthGuard('jwt'))
   @UseInterceptors(
      FileFieldsInterceptor(
         [
            { name: 'payment_proof', maxCount: 1 },
            { name: 'supporting_document', maxCount: 5 },
         ],
         uploadInterceptorOptions
      )
   )
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   createBooking(
      @Req() req: any,
      @Body() body: CreateBookingDto,
      @UploadedFiles() files: { payment_proof?: any[]; supporting_document?: any[] }
   ) {
      return this.bookingService.createBooking(req.user, body, files);
   }

   @Patch(':bookingId')
   @UseGuards(AuthGuard('jwt'))
   @UseInterceptors(
      FileFieldsInterceptor(
         [
            { name: 'payment_proof', maxCount: 1 },
            { name: 'supporting_document', maxCount: 5 },
         ],
         uploadInterceptorOptions
      )
   )
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   modifyBooking(
      @Req() req: any,
      @Param('bookingId') bookingId: string,
      @Body() body: CreateBookingDto,
      @UploadedFiles() files: { payment_proof?: any[]; supporting_document?: any[] }
   ) {
      return this.bookingService.modifyBooking(req.user, bookingId, body, files);
   }

   @Post(':bookingId/cancel')
   @UseGuards(AuthGuard('jwt'))
   cancelBooking(@Req() req: any, @Param('bookingId') bookingId: string) {
      return this.bookingService.cancelBooking(req.user, bookingId);
   }

   @Post(':bookingId/decide')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   decideBooking(
      @Req() req: any,
      @Param('bookingId') bookingId: string,
      @Body() body: { action: 'APPROVE' | 'REJECT'; remark?: string }
   ) {
      return this.bookingService.decideBooking(req.user, bookingId, body.action, body.remark);
   }

   @Delete(':bookingId')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   deleteBooking(@Req() req: any, @Param('bookingId') bookingId: string) {
      return this.bookingService.deleteBooking(req.user, bookingId);
   }

   @Get(':equipmentId/check-in-status')
   @UseGuards(AuthGuard('jwt'))
   getCheckInStatus(
      @Req() req: any,
      @Param('equipmentId') equipmentId: string,
      @Query('token') token?: string,
   ) {
      return this.bookingService.getCheckInStatus(req.user, equipmentId, token);
   }

   @Post(':equipmentId/check-in')
   @UseGuards(AuthGuard('jwt'))
   checkIn(
      @Req() req: any,
      @Param('equipmentId') equipmentId: string,
      @Query('token') token?: string,
   ) {
      return this.bookingService.checkIn(req.user, equipmentId, token);
   }

   @Get(':bookingId')
   @UseGuards(AuthGuard('jwt'))
   getBookingDetails(@Req() req: any, @Param('bookingId') bookingId: string) {
      return this.bookingService.getBookingDetails(req.user, bookingId);
   }
}
