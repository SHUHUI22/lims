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
   ParseUUIDPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { BookingService } from './booking.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { DecideBookingDto } from './dto/decide-booking.dto';
import { AvailabilityQueryDto } from './dto/availability-query.dto';
import { diskUploadOptions } from '../common/upload/upload-options';

const uploadInterceptorOptions = diskUploadOptions((_req, file) =>
   file.fieldname === 'payment_proof' ? 'bookings/proofs' : 'bookings/documents',
);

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
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Query() query: AvailabilityQueryDto
   ) {
      return this.bookingService.getEquipmentAvailability(
         equipmentId,
         query.start_date,
         query.end_date
      );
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
   modifyBooking(
      @Req() req: any,
      @Param('bookingId', ParseUUIDPipe) bookingId: string,
      @Body() body: CreateBookingDto,
      @UploadedFiles() files: { payment_proof?: any[]; supporting_document?: any[] }
   ) {
      return this.bookingService.modifyBooking(req.user, bookingId, body, files);
   }

   @Post(':bookingId/cancel')
   @UseGuards(AuthGuard('jwt'))
   cancelBooking(@Req() req: any, @Param('bookingId', ParseUUIDPipe) bookingId: string) {
      return this.bookingService.cancelBooking(req.user, bookingId);
   }

   @Post(':bookingId/decide')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   decideBooking(
      @Req() req: any,
      @Param('bookingId', ParseUUIDPipe) bookingId: string,
      @Body() body: DecideBookingDto
   ) {
      return this.bookingService.decideBooking(req.user, bookingId, body.action, body.remark);
   }

   @Delete(':bookingId')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   deleteBooking(@Req() req: any, @Param('bookingId', ParseUUIDPipe) bookingId: string) {
      return this.bookingService.deleteBooking(req.user, bookingId);
   }

   @Get(':equipmentId/check-in-status')
   @UseGuards(AuthGuard('jwt'))
   getCheckInStatus(
      @Req() req: any,
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Query('token') token?: string
   ) {
      return this.bookingService.getCheckInStatus(req.user, equipmentId, token);
   }

   @Post(':equipmentId/check-in')
   @UseGuards(AuthGuard('jwt'))
   checkIn(
      @Req() req: any,
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Query('token') token?: string
   ) {
      return this.bookingService.checkIn(req.user, equipmentId, token);
   }

   @Get(':bookingId')
   @UseGuards(AuthGuard('jwt'))
   getBookingDetails(@Req() req: any, @Param('bookingId', ParseUUIDPipe) bookingId: string) {
      return this.bookingService.getBookingDetails(req.user, bookingId);
   }
}
