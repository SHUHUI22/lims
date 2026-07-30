import {
   Body,
   Controller,
   Delete,
   ForbiddenException,
   Get,
   Param,
   Patch,
   Post,
   Req,
   UseGuards,
   UsePipes,
   ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CreditConfigService } from './credit-config.service';
import { CreateCreditRuleDto } from './dto/create-credit-rule.dto';
import { UpdateCreditRuleDto } from './dto/update-credit-rule.dto';
import { CreateAcademicPeriodDto } from './dto/create-academic-period.dto';
import { UpdateAcademicPeriodDto } from './dto/update-academic-period.dto';

@Controller('credit-configuration')
@UseGuards(AuthGuard('jwt'))
export class CreditConfigController {
   constructor(private readonly service: CreditConfigService) {}

   private assertSuperAdmin(user: { role?: string }) {
      if (user.role !== 'SUPER_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }
   }

   // --- Rules ---
   @Get('rules')
   getRules(@Req() req: any) {
      this.assertSuperAdmin(req.user);
      return this.service.getRules();
   }

   @Post('rules')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   createRule(@Req() req: any, @Body() dto: CreateCreditRuleDto) {
      this.assertSuperAdmin(req.user);
      return this.service.createRule(dto);
   }

   @Patch('rules/:configId')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   updateRule(
      @Req() req: any,
      @Param('configId') configId: string,
      @Body() dto: UpdateCreditRuleDto
   ) {
      this.assertSuperAdmin(req.user);
      return this.service.updateRule(configId, dto);
   }

   @Delete('rules/:configId')
   deleteRule(@Req() req: any, @Param('configId') configId: string) {
      this.assertSuperAdmin(req.user);
      return this.service.deleteRule(configId);
   }

   // --- Periods ---
   @Get('periods')
   getPeriods(@Req() req: any) {
      this.assertSuperAdmin(req.user);
      return this.service.getPeriods();
   }

   @Post('periods')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   createPeriod(@Req() req: any, @Body() dto: CreateAcademicPeriodDto) {
      this.assertSuperAdmin(req.user);
      return this.service.createPeriod(dto);
   }

   @Patch('periods/:periodId')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   updatePeriod(
      @Req() req: any,
      @Param('periodId') periodId: string,
      @Body() dto: UpdateAcademicPeriodDto
   ) {
      this.assertSuperAdmin(req.user);
      return this.service.updatePeriod(periodId, dto);
   }

   @Delete('periods/:periodId')
   deletePeriod(@Req() req: any, @Param('periodId') periodId: string) {
      this.assertSuperAdmin(req.user);
      return this.service.deletePeriod(periodId);
   }

   @Post('periods/:periodId/activate')
   activatePeriod(@Req() req: any, @Param('periodId') periodId: string) {
      this.assertSuperAdmin(req.user);
      return this.service.activatePeriod(periodId);
   }
}
