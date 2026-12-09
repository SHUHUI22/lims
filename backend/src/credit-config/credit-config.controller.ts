import {
   Body,
   Controller,
   Delete,
   Get,
   Param,
   Patch,
   Post,
   UseGuards,
   UsePipes,
   ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreditConfigService } from './credit-config.service';
import { CreateCreditRuleDto } from './dto/create-credit-rule.dto';
import { UpdateCreditRuleDto } from './dto/update-credit-rule.dto';
import { CreateAcademicPeriodDto } from './dto/create-academic-period.dto';
import { UpdateAcademicPeriodDto } from './dto/update-academic-period.dto';

@Controller('credit-configuration')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class CreditConfigController {
   constructor(private readonly service: CreditConfigService) {}

   // --- Rules ---
   @Get('rules')
   getRules() {
      return this.service.getRules();
   }

   @Post('rules')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   @Roles('SUPER_ADMIN')
   createRule(@Body() dto: CreateCreditRuleDto) {
      return this.service.createRule(dto);
   }

   @Patch('rules/:configId')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   @Roles('SUPER_ADMIN')
   updateRule(
      @Param('configId') configId: string,
      @Body() dto: UpdateCreditRuleDto
   ) {
      return this.service.updateRule(configId, dto);
   }

   @Delete('rules/:configId')
   @Roles('SUPER_ADMIN')
   deleteRule(@Param('configId') configId: string) {
      return this.service.deleteRule(configId);
   }

   // --- Periods ---
   @Get('periods')
   getPeriods() {
      return this.service.getPeriods();
   }

   @Post('periods')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   @Roles('SUPER_ADMIN')
   createPeriod(@Body() dto: CreateAcademicPeriodDto) {
      return this.service.createPeriod(dto);
   }

   @Patch('periods/:periodId')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   @Roles('SUPER_ADMIN')
   updatePeriod(
      @Param('periodId') periodId: string,
      @Body() dto: UpdateAcademicPeriodDto
   ) {
      return this.service.updatePeriod(periodId, dto);
   }

   @Delete('periods/:periodId')
   @Roles('SUPER_ADMIN')
   deletePeriod(@Param('periodId') periodId: string) {
      return this.service.deletePeriod(periodId);
   }

   @Post('periods/:periodId/activate')
   @Roles('SUPER_ADMIN')
   activatePeriod(@Param('periodId') periodId: string) {
      return this.service.activatePeriod(periodId);
   }
}
