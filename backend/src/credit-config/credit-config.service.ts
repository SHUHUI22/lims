import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCreditRuleDto } from './dto/create-credit-rule.dto';
import { UpdateCreditRuleDto } from './dto/update-credit-rule.dto';
import { CreateAcademicPeriodDto } from './dto/create-academic-period.dto';
import { UpdateAcademicPeriodDto } from './dto/update-academic-period.dto';
import { CreditValidityType, AcademicPeriodType, AcademicPeriodStatus } from '@prisma/client';

@Injectable()
export class CreditConfigService {
   constructor(private prisma: PrismaService) {}

   // --- Credit Rules CRUD ---
   async getRules() {
      return this.prisma.creditRule.findMany({
         orderBy: { user_category: 'asc' },
      });
   }

   async createRule(dto: CreateCreditRuleDto) {
      const existing = await this.prisma.creditRule.findUnique({
         where: { user_category: dto.user_category },
      });
      if (existing) {
         throw new BadRequestException({
            code: 'category_already_exists',
            message: 'Rule for this user category already exists.',
         });
      }

      return this.prisma.creditRule.create({
         data: {
            user_category: dto.user_category,
            max_credit_limit: dto.max_credit_limit,
            validity_type: dto.validity_type,
            max_application: dto.max_application,
            max_lifetime_grants: dto.max_lifetime_grants ?? null,
         },
      });
   }

   async updateRule(configId: string, dto: UpdateCreditRuleDto) {
      const existing = await this.prisma.creditRule.findUnique({
         where: { config_id: configId },
      });
      if (!existing) {
         throw new NotFoundException({ code: 'rule_not_found', message: 'Credit rule not found.' });
      }

      if (dto.user_category && dto.user_category !== existing.user_category) {
         const catConflict = await this.prisma.creditRule.findUnique({
            where: { user_category: dto.user_category },
         });
         if (catConflict) {
            throw new BadRequestException({
               code: 'category_already_exists',
               message: 'Rule for this user category already exists.',
            });
         }
      }

      return this.prisma.creditRule.update({
         where: { config_id: configId },
         data: {
            user_category: dto.user_category,
            max_credit_limit: dto.max_credit_limit,
            validity_type: dto.validity_type,
            max_application: dto.max_application,
            max_lifetime_grants: dto.max_lifetime_grants !== undefined ? dto.max_lifetime_grants : undefined,
         },
      });
   }

   async deleteRule(configId: string) {
      const existing = await this.prisma.creditRule.findUnique({
         where: { config_id: configId },
      });
      if (!existing) {
         throw new NotFoundException({ code: 'rule_not_found', message: 'Credit rule not found.' });
      }

      return this.prisma.creditRule.delete({
         where: { config_id: configId },
      });
   }

   // --- Academic Periods CRUD ---
   async getPeriods() {
      return this.prisma.academicPeriod.findMany({
         orderBy: { start_date: 'desc' },
      });
   }

   async createPeriod(dto: CreateAcademicPeriodDto) {
      const startDate = new Date(dto.start_date);
      const endDate = new Date(dto.end_date);

      if (startDate > endDate) {
         throw new BadRequestException({
            code: 'invalid_dates',
            message: 'Start date must be before end date.',
         });
      }

      if (dto.status === AcademicPeriodStatus.ACTIVE) {
         await this.deactivateOtherPeriods(dto.period_type);
      }

      return this.prisma.academicPeriod.create({
         data: {
            period_name: dto.period_name,
            period_type: dto.period_type,
            start_date: startDate,
            end_date: endDate,
            status: dto.status,
         },
      });
   }

   async updatePeriod(periodId: string, dto: UpdateAcademicPeriodDto) {
      const existing = await this.prisma.academicPeriod.findUnique({
         where: { period_id: periodId },
      });
      if (!existing) {
         throw new NotFoundException({
            code: 'period_not_found',
            message: 'Academic period not found.',
         });
      }

      const updatedData: any = {};
      if (dto.period_name !== undefined) updatedData.period_name = dto.period_name;
      if (dto.period_type !== undefined) updatedData.period_type = dto.period_type;

      const finalType = dto.period_type ?? existing.period_type;

      if (dto.start_date !== undefined || dto.end_date !== undefined) {
         const start = dto.start_date ? new Date(dto.start_date) : existing.start_date;
         const end = dto.end_date ? new Date(dto.end_date) : existing.end_date;
         if (start > end) {
            throw new BadRequestException({
               code: 'invalid_dates',
               message: 'Start date must be before end date.',
            });
         }
         if (dto.start_date !== undefined) updatedData.start_date = start;
         if (dto.end_date !== undefined) updatedData.end_date = end;
      }

      if (dto.status !== undefined) {
         updatedData.status = dto.status;
         if (dto.status === AcademicPeriodStatus.ACTIVE) {
            await this.deactivateOtherPeriods(finalType, periodId);
         }
      }

      return this.prisma.academicPeriod.update({
         where: { period_id: periodId },
         data: updatedData,
      });
   }

   async deletePeriod(periodId: string) {
      const existing = await this.prisma.academicPeriod.findUnique({
         where: { period_id: periodId },
      });
      if (!existing) {
         throw new NotFoundException({
            code: 'period_not_found',
            message: 'Academic period not found.',
         });
      }

      return this.prisma.academicPeriod.delete({
         where: { period_id: periodId },
      });
   }

   async activatePeriod(periodId: string) {
      const existing = await this.prisma.academicPeriod.findUnique({
         where: { period_id: periodId },
      });
      if (!existing) {
         throw new NotFoundException({
            code: 'period_not_found',
            message: 'Academic period not found.',
         });
      }

      await this.deactivateOtherPeriods(existing.period_type, periodId);

      return this.prisma.academicPeriod.update({
         where: { period_id: periodId },
         data: { status: AcademicPeriodStatus.ACTIVE },
      });
   }

   private async deactivateOtherPeriods(periodType: AcademicPeriodType, excludePeriodId?: string) {
      await this.prisma.academicPeriod.updateMany({
         where: {
            period_type: periodType,
            status: AcademicPeriodStatus.ACTIVE,
            NOT: excludePeriodId ? { period_id: excludePeriodId } : undefined,
         },
         data: {
            status: AcademicPeriodStatus.PASSED,
         },
      });
   }
}
