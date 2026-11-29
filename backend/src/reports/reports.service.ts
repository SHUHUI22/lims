import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GetBookingReportDto } from './dto/get-booking-report.dto';
import { GetEquipmentReportDto } from './dto/get-equipment-report.dto';
import { GetCreditRevenueReportDto } from './dto/get-credit-revenue-report.dto';
import { GetSurveyReportDto } from './dto/get-survey-report.dto';
import { GetStarReportDto } from './dto/get-star-report.dto';
import { AuditStage, StarAuditStatus, StarRtpStatus } from '@prisma/client';

@Injectable()
export class ReportsService {
   constructor(private prisma: PrismaService) { }

   /**
    * Resolve the user's role-based laboratory and faculty scope.
    */
   private async resolveUserScope(user: any) {
      if (user.role === 'SUPER_ADMIN') {
         return {
            isSuperAdmin: true,
            isPtjAdmin: false,
            isLabAdmin: false,
            facultyId: null,
            allowedLabIds: [] as string[],
            canViewMultipleLabs: true,
         };
      }

      if (user.role === 'PTJ_ADMIN') {
         const internalUser = await this.prisma.internalUser.findUnique({
            where: { user_id: user.user_id },
            select: { faculty_id: true },
         });

         if (!internalUser?.faculty_id) {
            throw new ForbiddenException('No faculty assigned to this PTJ Administrator.');
         }

         const labs = await this.prisma.laboratory.findMany({
            where: { faculty_id: internalUser.faculty_id },
            select: { lab_id: true },
         });

         const allowedLabIds = labs.map((l) => l.lab_id);

         return {
            isSuperAdmin: false,
            isPtjAdmin: true,
            isLabAdmin: false,
            facultyId: internalUser.faculty_id,
            allowedLabIds,
            canViewMultipleLabs: allowedLabIds.length > 1,
         };
      }

      if (user.role === 'LAB_ADMIN') {
         const labAdmins = await this.prisma.labAdmin.findMany({
            where: { user_id: user.user_id },
            select: { lab_id: true },
         });

         const allowedLabIds = labAdmins.map((la) => la.lab_id);

         return {
            isSuperAdmin: false,
            isPtjAdmin: false,
            isLabAdmin: true,
            facultyId: null,
            allowedLabIds,
            canViewMultipleLabs: allowedLabIds.length > 1,
         };
      }

      throw new ForbiddenException('Access denied: You do not have permission to view reports.');
   }

   /**
    * Get available filter options for the user based on their permissions.
    */
   async getFilterOptions(user: any) {
      const scope = await this.resolveUserScope(user);

      // Query distinct cycle years for STAR audits
      const cycleYearRecords = await this.prisma.labAuditCycle.findMany({
         select: { cycle_year: true },
         distinct: ['cycle_year'],
         orderBy: { cycle_year: 'desc' },
      });
      const currentYear = new Date().getFullYear();
      const yearsSet = new Set<number>(cycleYearRecords.map((c) => c.cycle_year));
      yearsSet.add(currentYear);
      yearsSet.add(currentYear - 1);
      const distinctYears = Array.from(yearsSet).sort((a, b) => b - a);

      if (scope.isSuperAdmin) {
         const [faculties, laboratories, equipments] = await Promise.all([
            this.prisma.faculty.findMany({
               select: { faculty_id: true, faculty_name: true },
               orderBy: { faculty_name: 'asc' },
            }),
            this.prisma.laboratory.findMany({
               select: { lab_id: true, lab_name: true, faculty_id: true },
               orderBy: { lab_name: 'asc' },
            }),
            this.prisma.equipment.findMany({
               select: { equipment_id: true, equipment_name: true, lab_id: true },
               orderBy: { equipment_name: 'asc' },
            }),
         ]);

         return {
            user_scope: {
               role: user.role,
               fixed_faculty_id: null,
               fixed_lab_id: null,
               can_view_multiple_labs: true,
            },
            faculties,
            laboratories,
            equipments,
            audit_cycle_years: distinctYears,
         };
      }

      if (scope.isPtjAdmin) {
         const [faculties, laboratories, equipments] = await Promise.all([
            this.prisma.faculty.findMany({
               where: { faculty_id: scope.facultyId! },
               select: { faculty_id: true, faculty_name: true },
            }),
            this.prisma.laboratory.findMany({
               where: { faculty_id: scope.facultyId! },
               select: { lab_id: true, lab_name: true, faculty_id: true },
               orderBy: { lab_name: 'asc' },
            }),
            this.prisma.equipment.findMany({
               where: { lab: { faculty_id: scope.facultyId! } },
               select: { equipment_id: true, equipment_name: true, lab_id: true },
               orderBy: { equipment_name: 'asc' },
            }),
         ]);

         return {
            user_scope: {
               role: user.role,
               fixed_faculty_id: scope.facultyId,
               fixed_lab_id: null,
               can_view_multiple_labs: scope.canViewMultipleLabs,
            },
            faculties,
            laboratories,
            equipments,
            audit_cycle_years: distinctYears,
         };
      }

      // LAB_ADMIN
      const laboratories = await this.prisma.laboratory.findMany({
         where: { lab_id: { in: scope.allowedLabIds } },
         select: {
            lab_id: true,
            lab_name: true,
            faculty_id: true,
            faculty: { select: { faculty_id: true, faculty_name: true } },
         },
         orderBy: { lab_name: 'asc' },
      });

      const facultyMap = new Map<string, string>();
      laboratories.forEach((l) => {
         if (l.faculty) {
            facultyMap.set(l.faculty.faculty_id, l.faculty.faculty_name);
         }
      });

      const faculties = Array.from(facultyMap.entries()).map(([id, name]) => ({
         faculty_id: id,
         faculty_name: name,
      }));

      const equipments = await this.prisma.equipment.findMany({
         where: { lab_id: { in: scope.allowedLabIds } },
         select: { equipment_id: true, equipment_name: true, lab_id: true },
         orderBy: { equipment_name: 'asc' },
      });

      return {
         user_scope: {
            role: user.role,
            fixed_faculty_id: faculties.length === 1 ? faculties[0].faculty_id : null,
            fixed_lab_id: laboratories.length === 1 ? laboratories[0].lab_id : null,
            can_view_multiple_labs: scope.canViewMultipleLabs,
         },
         faculties,
         laboratories: laboratories.map((l) => ({
            lab_id: l.lab_id,
            lab_name: l.lab_name,
            faculty_id: l.faculty_id,
         })),
         equipments,
         audit_cycle_years: distinctYears,
      };
   }

   /**
    * Generate Booking Report data with infographic summaries, charts, and record table.
    */
   async getBookingReport(user: any, dto: GetBookingReportDto) {
      const scope = await this.resolveUserScope(user);

      // Validate date inputs
      const fromDate = new Date(`${dto.date_from}T00:00:00.000Z`);
      const toDate = new Date(`${dto.date_to}T23:59:59.999Z`);

      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
         throw new ForbiddenException('Invalid date range parameters provided.');
      }

      if (fromDate > toDate) {
         throw new BadRequestException('Start date cannot be later than end date.');
      }

      // Build database query conditions
      const where: any = {
         date: {
            gte: fromDate,
            lte: toDate,
         },
         equipment: {},
      };

      // Equipment filter
      if (dto.equipment_id && dto.equipment_id !== 'ALL') {
         where.equipment_id = dto.equipment_id;
      }

      // Laboratory filter & role restrictions
      if (scope.isLabAdmin) {
         if (scope.allowedLabIds.length === 0) {
            return this.buildEmptyReport(scope.canViewMultipleLabs, Boolean(dto.lab_id));
         }

         if (dto.lab_id && dto.lab_id !== 'ALL') {
            if (!scope.allowedLabIds.includes(dto.lab_id)) {
               throw new ForbiddenException('Access denied: You do not manage this laboratory.');
            }
            where.equipment.lab_id = dto.lab_id;
         } else {
            where.equipment.lab_id = { in: scope.allowedLabIds };
         }
      } else if (scope.isPtjAdmin) {
         if (dto.faculty_id && dto.faculty_id !== 'ALL' && dto.faculty_id !== scope.facultyId) {
            throw new ForbiddenException('Access denied: You can only view reports for your faculty.');
         }

         if (dto.lab_id && dto.lab_id !== 'ALL') {
            if (!scope.allowedLabIds.includes(dto.lab_id)) {
               throw new ForbiddenException('Access denied: Laboratory does not belong to your faculty.');
            }
            where.equipment.lab_id = dto.lab_id;
         } else {
            where.equipment.lab = { faculty_id: scope.facultyId };
         }
      } else {
         // SUPER_ADMIN
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            where.equipment.lab_id = dto.lab_id;
         } else if (dto.faculty_id && dto.faculty_id !== 'ALL') {
            where.equipment.lab = { faculty_id: dto.faculty_id };
         }
      }

      // Fetch bookings matching the criteria
      const bookings = await this.prisma.booking.findMany({
         where,
         include: {
            equipment: {
               include: {
                  lab: {
                     include: {
                        faculty: true,
                     },
                  },
               },
            },
            user: {
               select: {
                  user_id: true,
                  full_name: true,
                  email: true,
               },
            },
         },
         orderBy: [
            { date: 'desc' },
            { start_time: 'desc' },
         ],
      });

      // 1. Metric Cards
      const totalBookings = bookings.length;
      const completedCount = bookings.filter((b) => b.status === 'COMPLETED').length;
      const completedRate = totalBookings > 0 ? (completedCount / totalBookings) * 100 : 0;

      const noShowCount = bookings.filter((b) => b.status === 'NO_SHOW').length;
      const noShowDenom = completedCount + noShowCount;
      const noShowRate = noShowDenom > 0 ? (noShowCount / noShowDenom) * 100 : 0;

      // 2. Bookings per month (Vertical Bar Chart)
      const monthlyMap = new Map<string, number>();
      const currentMonth = new Date(fromDate);
      currentMonth.setDate(1);

      while (currentMonth <= toDate) {
         const monthKey = currentMonth.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (!monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, 0);
         }
         currentMonth.setMonth(currentMonth.getMonth() + 1);
      }

      bookings.forEach((b) => {
         const bDate = new Date(b.date);
         const monthKey = bDate.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, (monthlyMap.get(monthKey) || 0) + 1);
         }
      });

      const bookingsPerMonth = Array.from(monthlyMap.entries()).map(([month, count]) => ({
         month,
         count,
      }));

      // 3. Booking Status Breakdown (Pie Chart)
      const statusCounts: Record<string, number> = {
         COMPLETED: 0,
         APPROVED: 0,
         PENDING: 0,
         NO_SHOW: 0,
         CANCELLED: 0,
         REJECTED: 0,
         EXPIRED: 0,
      };

      bookings.forEach((b) => {
         if (statusCounts[b.status] !== undefined) {
            statusCounts[b.status]++;
         } else {
            statusCounts[b.status] = 1;
         }
      });

      const statusLabels: Record<string, string> = {
         APPROVED: 'Approved',
         PENDING: 'Pending',
         COMPLETED: 'Completed',
         CANCELLED: 'Cancelled',
         REJECTED: 'Rejected',
         EXPIRED: 'Expired',
         NO_SHOW: 'No Show',
      };

            const orderedStatuses = [
               'APPROVED',
               'PENDING',
               'COMPLETED',
               'CANCELLED',
               'REJECTED',
               'EXPIRED',
               'NO_SHOW',
            ];

            const bookingStatusData = orderedStatuses.map((status) => {
               const count = statusCounts[status] || 0;
               return {
                  status,
                  name: statusLabels[status] || status,
                  count,
                  percentage: totalBookings > 0 ? Math.round((count / totalBookings) * 100) : 0,
   };
});

// 4. Most-booked Laboratories OR Most-booked Equipment (Horizontal Bar Chart)
const isSpecificLabSelected = Boolean(dto.lab_id && dto.lab_id !== 'ALL');
const showLabBreakdown = !isSpecificLabSelected && scope.canViewMultipleLabs;

let rankingData: { name: string; count: number }[] = [];

if (showLabBreakdown) {
   const labCounts = new Map<string, number>();
   bookings.forEach((b) => {
      const labName = b.equipment?.lab?.lab_name || 'Unknown Lab';
      labCounts.set(labName, (labCounts.get(labName) || 0) + 1);
   });

   rankingData = Array.from(labCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
} else {
   const eqCounts = new Map<string, number>();
   bookings.forEach((b) => {
      const eqName = b.equipment?.equipment_name || 'Unknown Equipment';
      eqCounts.set(eqName, (eqCounts.get(eqName) || 0) + 1);
   });

   rankingData = Array.from(eqCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
}

// 5. Payment Method Breakdown & Monthly Revenue Trend (Line Chart)
let creditCount = 0;
let paymentProofCount = 0;

const monthlyRevenueMap = new Map<string, { credit: number; payment_proof: number; total: number }>();
const currentRevMonth = new Date(fromDate);
currentRevMonth.setDate(1);

while (currentRevMonth <= toDate) {
   const monthKey = currentRevMonth.toLocaleDateString('en-GB', {
      month: 'short',
      year: 'numeric',
   });
   if (!monthlyRevenueMap.has(monthKey)) {
      monthlyRevenueMap.set(monthKey, { credit: 0, payment_proof: 0, total: 0 });
   }
   currentRevMonth.setMonth(currentRevMonth.getMonth() + 1);
}

bookings.forEach((b) => {
   if (b.booking_method === 'CREDIT') {
      creditCount++;
   } else {
      paymentProofCount++;
   }

   if (['APPROVED', 'COMPLETED', 'NO_SHOW'].includes(b.status)) {
      const bDate = new Date(b.date);
      const monthKey = bDate.toLocaleDateString('en-GB', {
         month: 'short',
         year: 'numeric',
      });
      const costNum = Number(b.cost ?? 0);
      const monthData = monthlyRevenueMap.get(monthKey);
      if (monthData) {
         if (b.booking_method === 'CREDIT') {
            monthData.credit += costNum;
         } else {
            monthData.payment_proof += costNum;
         }
         monthData.total += costNum;
      }
   }
});

const monthlyRevenueData = Array.from(monthlyRevenueMap.entries()).map(([month, data]) => ({
   month,
   credit: Number(data.credit.toFixed(2)),
   payment_proof: Number(data.payment_proof.toFixed(2)),
   total: Number(data.total.toFixed(2)),
}));

const paymentMethodData = [
   {
      method: 'CREDIT',
      name: 'Credit',
      count: creditCount,
      percentage: totalBookings > 0 ? Math.round((creditCount / totalBookings) * 100) : 0,
   },
   {
      method: 'PAYMENT_PROOF',
      name: 'Payment Proof',
      count: paymentProofCount,
      percentage: totalBookings > 0 ? Math.round((paymentProofCount / totalBookings) * 100) : 0,
   },
].filter((p) => p.count > 0);

      // 6. Booking Records Table
      const records = bookings.map((b) => {
         const startTime = new Date(b.start_time);
         const endTime = new Date(b.end_time);

         const formatTime = (d: Date) => {
            if (Number.isNaN(d.getTime())) return '—';
            let hours = d.getHours();
            const minutes = String(d.getMinutes()).padStart(2, '0');
            const ampm = hours >= 12 ? 'PM' : 'AM';
            hours = hours % 12;
            hours = hours ? hours : 12;
            return `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
         };

         const durationHours =
            !Number.isNaN(startTime.getTime()) && !Number.isNaN(endTime.getTime())
               ? Math.max(0, (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60))
               : 0;

         const formattedDate = new Date(b.date).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
         });

   return {
      booking_id: b.booking_id,
      date: formattedDate,
      raw_date: b.date,
      time: `${formatTime(startTime)} - ${formatTime(endTime)}`,
      laboratory: b.equipment?.lab?.lab_name || '—',
      equipment: b.equipment?.equipment_name || '—',
      user: b.user?.full_name || b.user?.email || '—',
      user_email: b.user?.email || '',
      hours: Number(durationHours.toFixed(1)),
      cost: Number(b.cost),
      method: b.booking_method,
      status: b.status,
   };
});

return {
   summary: {
      total_bookings: totalBookings,
      completed: completedCount,
      completed_rate: Number(completedRate.toFixed(1)),
      no_show: noShowCount,
      no_show_rate: Number(noShowRate.toFixed(1)),
   },
   charts: {
      bookings_per_month: bookingsPerMonth,
      booking_status: bookingStatusData,
      ranking: {
         type: showLabBreakdown ? ('LABORATORIES' as const) : ('EQUIPMENT' as const),
         title: showLabBreakdown ? 'Most-booked Laboratories' : 'Most-booked Equipment',
         data: rankingData,
      },
      monthly_revenue: monthlyRevenueData,
      payment_methods: paymentMethodData,
   },
   records,
};
   }

   private buildEmptyReport(canViewMultipleLabs: boolean, isSpecificLabSelected: boolean) {
   const showLabBreakdown = !isSpecificLabSelected && canViewMultipleLabs;
   return {
      summary: {
         total_bookings: 0,
         completed: 0,
         completed_rate: 0,
         no_show: 0,
         no_show_rate: 0,
      },
      charts: {
         bookings_per_month: [],
         booking_status: [],
         ranking: {
            type: showLabBreakdown ? ('LABORATORIES' as const) : ('EQUIPMENT' as const),
            title: showLabBreakdown ? 'Most-booked Laboratories' : 'Most-booked Equipment',
            data: [],
         },
         monthly_revenue: [],
         payment_methods: [],
      },
      records: [],
   };
}

   /**
    * Generate Equipment Overview & Utilization Report.
    */
   async getEquipmentOverviewReport(user: any, dto: GetEquipmentReportDto) {
      const scope = await this.resolveUserScope(user);

      // Validate date inputs
      const fromDate = new Date(`${dto.date_from}T00:00:00.000Z`);
      const toDate = new Date(`${dto.date_to}T23:59:59.999Z`);

      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
         throw new ForbiddenException('Invalid date range parameters provided.');
      }

      if (fromDate > toDate) {
         throw new BadRequestException('Start date cannot be later than end date.');
      }

      // Build equipment query conditions
      const equipmentWhere: any = {};

      if (dto.equipment_id && dto.equipment_id !== 'ALL') {
         equipmentWhere.equipment_id = dto.equipment_id;
      }

      if (scope.isLabAdmin) {
         if (scope.allowedLabIds.length === 0) {
            return this.buildEmptyEquipmentOverviewReport();
         }
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            if (!scope.allowedLabIds.includes(dto.lab_id)) {
               throw new ForbiddenException('Access denied: You do not manage this laboratory.');
            }
            equipmentWhere.lab_id = dto.lab_id;
         } else {
            equipmentWhere.lab_id = { in: scope.allowedLabIds };
         }
      } else if (scope.isPtjAdmin) {
         if (dto.faculty_id && dto.faculty_id !== 'ALL' && dto.faculty_id !== scope.facultyId) {
            throw new ForbiddenException('Access denied: You can only view reports for your faculty.');
         }
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            if (!scope.allowedLabIds.includes(dto.lab_id)) {
               throw new ForbiddenException('Access denied: Laboratory does not belong to your faculty.');
            }
            equipmentWhere.lab_id = dto.lab_id;
         } else {
            equipmentWhere.lab = { faculty_id: scope.facultyId };
         }
      } else {
         // SUPER_ADMIN
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            equipmentWhere.lab_id = dto.lab_id;
         } else if (dto.faculty_id && dto.faculty_id !== 'ALL') {
            equipmentWhere.lab = { faculty_id: dto.faculty_id };
         }
      }

      // Fetch equipment along with laboratory and filtered bookings
      const equipments = await this.prisma.equipment.findMany({
         where: equipmentWhere,
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
                  faculty: {
                     select: { faculty_id: true, faculty_name: true },
                  },
               },
            },
            bookings: {
               where: {
                  date: {
                     gte: fromDate,
                     lte: toDate,
                  },
               },
               select: {
                  booking_id: true,
                  status: true,
                  start_time: true,
                  end_time: true,
               },
            },
         },
         orderBy: { equipment_name: 'asc' },
      });

      if (equipments.length === 0) {
         return this.buildEmptyEquipmentOverviewReport();
      }

      // 1. Process records & aggregates
      let perHourCount = 0;
      let perSampleCount = 0;

      const statusCounts: Record<string, number> = {
         ACTIVE: 0,
         MAINTENANCE: 0,
         CALIBRATION: 0,
         IN_BREAKDOWN: 0,
      };

      const records = equipments.map((eq) => {
         // Status
         if (statusCounts[eq.status] !== undefined) {
            statusCounts[eq.status]++;
         } else {
            statusCounts[eq.status] = 1;
         }

         // Charging Type: TIME vs SAMPLE
         const isSample = eq.charging_type === 'SAMPLE';
         if (isSample) {
            perSampleCount++;
         } else {
            perHourCount++;
         }

         // Rates
         const rateInternal = isSample
            ? Number(eq.rate_per_sample_internal ?? 0)
            : Number(eq.rate_per_hour_internal ?? 0);
         const rateExternal = isSample
            ? Number(eq.rate_per_sample_external ?? 0)
            : Number(eq.rate_per_hour_external ?? 0);

         // Bookings calculation:
         // Bookings = Count of Approved + Completed + No Show bookings within selected period
         // Total Hours = Sum of completed booking durations within selected period
         let totalBookings = 0;
         let totalHours = 0;

         eq.bookings.forEach((b) => {
            if (b.status === 'APPROVED' || b.status === 'COMPLETED' || b.status === 'NO_SHOW') {
               totalBookings++;
            }
            if (b.status === 'COMPLETED') {
               const st = new Date(b.start_time);
               const et = new Date(b.end_time);
               if (!Number.isNaN(st.getTime()) && !Number.isNaN(et.getTime())) {
                  const duration = Math.max(0, (et.getTime() - st.getTime()) / (1000 * 60 * 60));
                  totalHours += duration;
               }
            }
         });

         return {
            equipment_id: eq.equipment_id,
            equipment_name: eq.equipment_name,
            tag_number: eq.tag_number,
            laboratory: eq.lab?.lab_name || '—',
            status: eq.status, // ACTIVE, MAINTENANCE, CALIBRATION, IN_BREAKDOWN
            charging_type: isSample ? 'SAMPLE' : 'TIME',
            charging_type_label: isSample ? 'Per Sample' : 'Per Hour',
            rate_internal: rateInternal,
            rate_external: rateExternal,
            total_bookings: totalBookings,
            total_hours: Number(totalHours.toFixed(1)),
         };
      });

      // 2. Infographic 1: Equipment By Charging Type
      const totalEquipments = equipments.length;
      const chargingTypeData = [
         {
            type: 'TIME',
            name: 'Per Hour',
            count: perHourCount,
            percentage: totalEquipments > 0 ? Math.round((perHourCount / totalEquipments) * 100) : 0,
         },
         {
            type: 'SAMPLE',
            name: 'Per Sample',
            count: perSampleCount,
            percentage: totalEquipments > 0 ? Math.round((perSampleCount / totalEquipments) * 100) : 0,
         },
      ].filter((c) => c.count > 0);

      // 3. Infographic 2: Equipment Status Breakdown
      // Active, Under Maintenance, Under Calibration, Breakdown
      const statusLabels: Record<string, string> = {
         ACTIVE: 'Active',
         MAINTENANCE: 'Under Maintenance',
         CALIBRATION: 'Under Calibration',
         IN_BREAKDOWN: 'Breakdown',
      };

      const orderedEquipmentStatuses = ['ACTIVE', 'MAINTENANCE', 'CALIBRATION', 'IN_BREAKDOWN'];
      const equipmentStatusData = orderedEquipmentStatuses.map((st) => {
         const count = statusCounts[st] || 0;
         return {
            status: st,
            name: statusLabels[st] || st,
            count,
            percentage: totalEquipments > 0 ? Math.round((count / totalEquipments) * 100) : 0,
         };
      });

      // 4. Infographic 3: Most Frequently Used Equipment (Top 5 by hours)
      const mostUsedData = [...records]
         .sort((a, b) => b.total_hours - a.total_hours)
         .slice(0, 5)
         .map((r) => ({
            name: r.equipment_name,
            hours: r.total_hours,
            tag_number: r.tag_number,
         }));

      return {
         charts: {
            charging_types: chargingTypeData,
            equipment_status: equipmentStatusData,
            most_used: mostUsedData,
         },
         records,
      };
   }

   private buildEmptyEquipmentOverviewReport() {
      return {
         charts: {
            charging_types: [],
            equipment_status: [
               { status: 'ACTIVE', name: 'Active', count: 0, percentage: 0 },
               { status: 'MAINTENANCE', name: 'Under Maintenance', count: 0, percentage: 0 },
               { status: 'CALIBRATION', name: 'Under Calibration', count: 0, percentage: 0 },
               { status: 'IN_BREAKDOWN', name: 'Breakdown', count: 0, percentage: 0 },
            ],
            most_used: [],
         },
         records: [],
      };
   }

   /**
    * Generate Equipment Usage Logs Report (Strictly COMPLETED bookings only).
    */
   async getEquipmentUsageLogsReport(user: any, dto: GetEquipmentReportDto) {
      const scope = await this.resolveUserScope(user);

      // Validate date inputs
      const fromDate = new Date(`${dto.date_from}T00:00:00.000Z`);
      const toDate = new Date(`${dto.date_to}T23:59:59.999Z`);

      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
         throw new ForbiddenException('Invalid date range parameters provided.');
      }

      if (fromDate > toDate) {
         throw new BadRequestException('Start date cannot be later than end date.');
      }

      // Build query conditions (COMPLETED bookings only)
      const where: any = {
         status: 'COMPLETED',
         date: {
            gte: fromDate,
            lte: toDate,
         },
         equipment: {},
      };

      if (dto.equipment_id && dto.equipment_id !== 'ALL') {
         where.equipment_id = dto.equipment_id;
      }

      if (scope.isLabAdmin) {
         if (scope.allowedLabIds.length === 0) {
            return this.buildEmptyEquipmentUsageLogsReport();
         }
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            if (!scope.allowedLabIds.includes(dto.lab_id)) {
               throw new ForbiddenException('Access denied: You do not manage this laboratory.');
            }
            where.equipment.lab_id = dto.lab_id;
         } else {
            where.equipment.lab_id = { in: scope.allowedLabIds };
         }
      } else if (scope.isPtjAdmin) {
         if (!scope.facultyId) {
            return this.buildEmptyEquipmentUsageLogsReport();
         }
         if (dto.faculty_id && dto.faculty_id !== 'ALL' && dto.faculty_id !== scope.facultyId) {
            throw new ForbiddenException('Access denied: You can only view reports for your faculty.');
         }

         if (dto.lab_id && dto.lab_id !== 'ALL') {
            if (!scope.allowedLabIds.includes(dto.lab_id)) {
               throw new ForbiddenException('Access denied: Laboratory does not belong to your faculty.');
            }
            where.equipment.lab_id = dto.lab_id;
         } else {
            where.equipment.lab = { faculty_id: scope.facultyId };
         }
      } else {
         // SUPER_ADMIN
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            where.equipment.lab_id = dto.lab_id;
         } else if (dto.faculty_id && dto.faculty_id !== 'ALL') {
            where.equipment.lab = { faculty_id: dto.faculty_id };
         }
      }

      const bookings = await this.prisma.booking.findMany({
         where,
         include: {
            equipment: {
               include: {
                  lab: {
                     include: {
                        faculty: true,
                     },
                  },
               },
            },
            user: {
               select: {
                  user_id: true,
                  full_name: true,
                  email: true,
                  role: {
                     select: {
                        role_name: true,
                     },
                  },
               },
            },
         },
         orderBy: [
            { date: 'desc' },
            { start_time: 'desc' },
         ],
      });

      // 1. Metric Cards
      const totalUsageSessions = bookings.length;
      let totalUtilizationHours = 0;
      const uniqueUserIds = new Set<string>();

      // Monthly map for usage hours
      const monthlyMap = new Map<string, number>();
      const currentMonth = new Date(fromDate);
      currentMonth.setDate(1);

      while (currentMonth <= toDate) {
         const monthKey = currentMonth.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (!monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, 0);
         }
         currentMonth.setMonth(currentMonth.getMonth() + 1);
      }

      // Peak usage hours slots
      const slotCounts: Record<string, number> = {
         '08:00 - 10:00': 0,
         '10:00 - 12:00': 0,
         '12:00 - 14:00': 0,
         '14:00 - 17:00': 0,
      };

      // User types distribution
      const userTypeCounts: Record<string, number> = {
         UG_STUDENT: 0,
         PG_COURSEWORK_STUDENT: 0,
         PG_RESEARCH_STUDENT: 0,
         STAFF: 0,
         EXTERNAL_USER: 0,
      };

      const records = bookings.map((b) => {
         if (b.user_id) {
            uniqueUserIds.add(b.user_id);
         }

         const startTime = new Date(b.start_time);
         const endTime = new Date(b.end_time);

         const formatTime = (d: Date) => {
            if (Number.isNaN(d.getTime())) return '—';
            let hours = d.getHours();
            const minutes = String(d.getMinutes()).padStart(2, '0');
            const ampm = hours >= 12 ? 'PM' : 'AM';
            hours = hours % 12;
            hours = hours ? hours : 12;
            return `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
         };

         const durationHours =
            !Number.isNaN(startTime.getTime()) && !Number.isNaN(endTime.getTime())
               ? Math.max(0, (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60))
               : 0;

         totalUtilizationHours += durationHours;

         // Accumulate monthly hours
         const bDate = new Date(b.date);
         const monthKey = bDate.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, Number(((monthlyMap.get(monthKey) || 0) + durationHours).toFixed(1)));
         }

         // Peak usage hours bucket
         if (!Number.isNaN(startTime.getTime())) {
            const minutes = startTime.getHours() * 60 + startTime.getMinutes();
            if (minutes < 10 * 60) {
               slotCounts['08:00 - 10:00']++;
            } else if (minutes < 12 * 60) {
               slotCounts['10:00 - 12:00']++;
            } else if (minutes < 14 * 60) {
               slotCounts['12:00 - 14:00']++;
            } else {
               slotCounts['14:00 - 17:00']++;
            }
         }

         // User type bucket
         const role = b.user?.role?.role_name;
         if (role === 'UG_STUDENT') userTypeCounts.UG_STUDENT++;
         else if (role === 'PG_COURSEWORK_STUDENT') userTypeCounts.PG_COURSEWORK_STUDENT++;
         else if (role === 'PG_RESEARCH_STUDENT') userTypeCounts.PG_RESEARCH_STUDENT++;
         else if (role === 'EXTERNAL_USER') userTypeCounts.EXTERNAL_USER++;
         else userTypeCounts.STAFF++;

         const formattedDate = new Date(b.date).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
         });

         return {
            booking_id: b.booking_id,
            date: formattedDate,
            raw_date: b.date,
            time: `${formatTime(startTime)} - ${formatTime(endTime)}`,
            laboratory: b.equipment?.lab?.lab_name || '—',
            equipment: b.equipment?.equipment_name || '—',
            user: b.user?.full_name || b.user?.email || '—',
            user_email: b.user?.email || '',
            hours: Number(durationHours.toFixed(1)),
         };
      });

      const usageHoursPerMonth = Array.from(monthlyMap.entries()).map(([month, hours]) => ({
         month,
         hours: Number(hours.toFixed(1)),
      }));

      const peakUsageHours = [
         { slot: '08:00 - 10:00', count: slotCounts['08:00 - 10:00'] },
         { slot: '10:00 - 12:00', count: slotCounts['10:00 - 12:00'] },
         { slot: '12:00 - 14:00', count: slotCounts['12:00 - 14:00'] },
         { slot: '14:00 - 17:00', count: slotCounts['14:00 - 17:00'] },
      ];

      const userTypeLabels: Record<string, string> = {
         UG_STUDENT: 'Undergraduate',
         PG_COURSEWORK_STUDENT: 'Postgraduate Coursework',
         PG_RESEARCH_STUDENT: 'Postgraduate Research',
         STAFF: 'Staff',
         EXTERNAL_USER: 'External User',
      };

      const usageByUserType = Object.keys(userTypeCounts).map((type) => {
         const count = userTypeCounts[type];
         return {
            type,
            name: userTypeLabels[type],
            count,
            percentage: totalUsageSessions > 0 ? Math.round((count / totalUsageSessions) * 100) : 0,
         };
      });

      return {
         summary: {
            total_utilization_hours: Number(totalUtilizationHours.toFixed(1)),
            total_usage_sessions: totalUsageSessions,
            total_users: uniqueUserIds.size,
         },
         charts: {
            usage_hours_per_month: usageHoursPerMonth,
            peak_usage_hours: peakUsageHours,
            usage_by_user_type: usageByUserType,
         },
         records,
      };
   }

   private buildEmptyEquipmentUsageLogsReport() {
      return {
         summary: {
            total_utilization_hours: 0,
            total_usage_sessions: 0,
            total_users: 0,
         },
         charts: {
            usage_hours_per_month: [],
            peak_usage_hours: [
               { slot: '08:00 - 10:00', count: 0 },
               { slot: '10:00 - 12:00', count: 0 },
               { slot: '12:00 - 14:00', count: 0 },
               { slot: '14:00 - 17:00', count: 0 },
            ],
            usage_by_user_type: [
               { type: 'UG_STUDENT', name: 'Undergraduate', count: 0, percentage: 0 },
               { type: 'PG_COURSEWORK_STUDENT', name: 'Postgraduate Coursework', count: 0, percentage: 0 },
               { type: 'PG_RESEARCH_STUDENT', name: 'Postgraduate Research', count: 0, percentage: 0 },
               { type: 'STAFF', name: 'Staff', count: 0, percentage: 0 },
               { type: 'EXTERNAL_USER', name: 'External User', count: 0, percentage: 0 },
            ],
         },
         records: [],
      };
   }

   async getEquipmentMaintenanceHistoryReport(user: any, dto: GetEquipmentReportDto) {
      const scope = await this.resolveUserScope(user);

      // Validate date inputs
      const fromDate = new Date(`${dto.date_from}T00:00:00.000Z`);
      const toDate = new Date(`${dto.date_to}T23:59:59.999Z`);

      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
         throw new ForbiddenException('Invalid date range parameters provided.');
      }

      if (fromDate > toDate) {
         throw new BadRequestException('Start date cannot be later than end date.');
      }

      // Build query conditions
      const where: any = {
         date: {
            gte: fromDate,
            lte: toDate,
         },
         equipment: {},
      };

      if (dto.equipment_id && dto.equipment_id !== 'ALL') {
         where.equipment_id = dto.equipment_id;
      }

      if (scope.isLabAdmin) {
         if (scope.allowedLabIds.length === 0) {
            return this.buildEmptyEquipmentMaintenanceHistoryReport();
         }
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            if (!scope.allowedLabIds.includes(dto.lab_id)) {
               throw new ForbiddenException('Access to laboratory denied.');
            }
            where.equipment.lab_id = dto.lab_id;
         } else {
            where.equipment.lab_id = { in: scope.allowedLabIds };
         }
      } else {
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            where.equipment.lab_id = dto.lab_id;
         }
      }

      if (dto.faculty_id && dto.faculty_id !== 'ALL') {
         where.equipment.lab = {
            faculty_id: dto.faculty_id,
         };
      }

      const maintenanceRecords = await this.prisma.maintenanceRecord.findMany({
         where,
         include: {
            equipment: {
               select: {
                  equipment_name: true,
                  lab: {
                     select: {
                        lab_name: true,
                        faculty: {
                           select: {
                              faculty_name: true,
                           },
                        },
                     },
                  },
               },
            },
         },
         orderBy: [
            { date: 'desc' },
         ],
      });

      // Monthly map for maintenance activities
      const monthlyMap = new Map<string, number>();
      const currentMonth = new Date(fromDate);
      currentMonth.setDate(1);

      while (currentMonth <= toDate) {
         const monthKey = currentMonth.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (!monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, 0);
         }
         currentMonth.setMonth(currentMonth.getMonth() + 1);
      }

      // Maintenance Types Breakdown counts
      const typeCounts: Record<string, number> = {
         PREVENTIVE: 0,
         CORRECTIVE: 0,
      };

      // Equipment maintenance count map (for All Equipment horizontal bar chart)
      const equipmentCountsMap = new Map<string, number>();

      const totalActivities = maintenanceRecords.length;

      const records = maintenanceRecords.map((m) => {
         const mDate = new Date(m.date);
         const monthKey = mDate.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, (monthlyMap.get(monthKey) || 0) + 1);
         }

         const typeUpper = (m.type || '').toUpperCase();
         if (typeUpper.includes('PREVENTIVE')) {
            typeCounts.PREVENTIVE += 1;
         } else if (typeUpper.includes('CORRECTIVE')) {
            typeCounts.CORRECTIVE += 1;
         } else {
            if (!typeCounts[typeUpper]) typeCounts[typeUpper] = 0;
            typeCounts[typeUpper] += 1;
         }

         const equipName = m.equipment?.equipment_name || 'Unknown Equipment';
         equipmentCountsMap.set(equipName, (equipmentCountsMap.get(equipName) || 0) + 1);

         return {
            maintenance_id: m.maintenance_id,
            date: m.date.toISOString().split('T')[0],
            laboratory: m.equipment?.lab?.lab_name || '—',
            equipment: equipName,
            type: m.type,
            performed_by: m.performed_by || '—',
            description: m.description || '—',
            status: m.status,
         };
      });

      const activitiesByMonth = Array.from(monthlyMap.entries()).map(([month, count]) => ({
         month,
         count,
      }));

      const typesBreakdown = [
         {
            type: 'PREVENTIVE',
            name: 'Preventive',
            count: typeCounts.PREVENTIVE,
            percentage: totalActivities > 0 ? Math.round((typeCounts.PREVENTIVE / totalActivities) * 100) : 0,
         },
         {
            type: 'CORRECTIVE',
            name: 'Corrective',
            count: typeCounts.CORRECTIVE,
            percentage: totalActivities > 0 ? Math.round((typeCounts.CORRECTIVE / totalActivities) * 100) : 0,
         },
      ];

      // Top 5 most maintained equipment (sorted descending)
      const activitiesByEquipment = Array.from(equipmentCountsMap.entries())
         .map(([equipment_name, count]) => ({
            equipment_name,
            count,
         }))
         .sort((a, b) => b.count - a.count)
         .slice(0, 5);

      return {
         charts: {
            activities_by_month: activitiesByMonth,
            types_breakdown: typesBreakdown,
            activities_by_equipment: activitiesByEquipment,
         },
         records,
      };
   }

   private buildEmptyEquipmentMaintenanceHistoryReport() {
      return {
         charts: {
            activities_by_month: [],
            types_breakdown: [
               { type: 'PREVENTIVE', name: 'Preventive', count: 0, percentage: 0 },
               { type: 'CORRECTIVE', name: 'Corrective', count: 0, percentage: 0 },
            ],
            activities_by_equipment: [],
         },
         records: [],
      };
   }

   async getEquipmentCalibrationHistoryReport(user: any, dto: GetEquipmentReportDto) {
      const scope = await this.resolveUserScope(user);

      // Validate date inputs
      const fromDate = new Date(`${dto.date_from}T00:00:00.000Z`);
      const toDate = new Date(`${dto.date_to}T23:59:59.999Z`);

      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
         throw new ForbiddenException('Invalid date range parameters provided.');
      }

      if (fromDate > toDate) {
         throw new BadRequestException('Start date cannot be later than end date.');
      }

      // Build query conditions
      const where: any = {
         date: {
            gte: fromDate,
            lte: toDate,
         },
         equipment: {},
      };

      if (dto.equipment_id && dto.equipment_id !== 'ALL') {
         where.equipment_id = dto.equipment_id;
      }

      if (scope.isLabAdmin) {
         if (scope.allowedLabIds.length === 0) {
            return this.buildEmptyEquipmentCalibrationHistoryReport();
         }
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            if (!scope.allowedLabIds.includes(dto.lab_id)) {
               throw new ForbiddenException('Access to laboratory denied.');
            }
            where.equipment.lab_id = dto.lab_id;
         } else {
            where.equipment.lab_id = { in: scope.allowedLabIds };
         }
      } else {
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            where.equipment.lab_id = dto.lab_id;
         }
      }

      if (dto.faculty_id && dto.faculty_id !== 'ALL') {
         where.equipment.lab = {
            faculty_id: dto.faculty_id,
         };
      }

      const calibrationRecords = await this.prisma.calibrationRecord.findMany({
         where,
         include: {
            equipment: {
               select: {
                  equipment_id: true,
                  equipment_name: true,
                  lab: {
                     select: {
                        lab_name: true,
                        faculty: {
                           select: {
                              faculty_name: true,
                           },
                        },
                     },
                  },
               },
            },
         },
         orderBy: [
            { date: 'desc' },
            { next_calibration: 'desc' },
         ],
      });

      // Helper for status and days calculation
      const calculateStatusAndDays = (nextCalDate: Date) => {
         const today = new Date();
         today.setHours(0, 0, 0, 0);
         const nextDate = new Date(nextCalDate);
         nextDate.setHours(0, 0, 0, 0);
         const diffMs = nextDate.getTime() - today.getTime();
         const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
         if (diffDays < 0) {
            return {
               status: 'EXPIRED' as const,
               label: 'Expired',
               diffDays,
               dueText: `${Math.abs(diffDays)} days overdue`,
            };
         } else if (diffDays <= 30) {
            return {
               status: 'DUE_SOON' as const,
               label: 'Due Soon',
               diffDays,
               dueText: diffDays === 0 ? 'Due today' : `${diffDays} days left`,
            };
         } else {
            return {
               status: 'VALID' as const,
               label: 'Valid',
               diffDays,
               dueText: `${diffDays} days left`,
            };
         }
      };

      // Monthly map for calibration activities
      const monthlyMap = new Map<string, number>();
      const currentMonth = new Date(fromDate);
      currentMonth.setDate(1);

      while (currentMonth <= toDate) {
         const monthKey = currentMonth.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (!monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, 0);
         }
         currentMonth.setMonth(currentMonth.getMonth() + 1);
      }

      // Track latest calibration record for each equipment
      const latestRecordByEquipment = new Map<string, any>();

      const records = calibrationRecords.map((c) => {
         const cDate = new Date(c.date);
         const monthKey = cDate.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, (monthlyMap.get(monthKey) || 0) + 1);
         }

         const stat = calculateStatusAndDays(c.next_calibration);

         // Since records are ordered date: 'desc', first one encountered is the latest
         if (!latestRecordByEquipment.has(c.equipment_id)) {
            latestRecordByEquipment.set(c.equipment_id, {
               equipment_id: c.equipment_id,
               equipment_name: c.equipment?.equipment_name || 'Unknown Equipment',
               laboratory: c.equipment?.lab?.lab_name || '—',
               next_calibration: c.next_calibration.toISOString().split('T')[0],
               next_calibration_raw: c.next_calibration,
               most_recent_calibration: c.date.toISOString().split('T')[0],
               diff_days: stat.diffDays,
               due_text: stat.dueText,
               status: stat.status,
               status_label: stat.label,
            });
         }

         return {
            calibration_id: c.calibration_id,
            date: c.date.toISOString().split('T')[0],
            laboratory: c.equipment?.lab?.lab_name || '—',
            equipment: c.equipment?.equipment_name || 'Unknown Equipment',
            calibrated_by: c.calibrated_by || '—',
            certificate_no: c.certificate_no || '—',
            next_calibration: c.next_calibration.toISOString().split('T')[0],
            diff_days: stat.diffDays,
            due_text: stat.dueText,
            status: stat.status,
            status_label: stat.label,
            file_url: c.file_url,
         };
      });

      const activitiesByMonth = Array.from(monthlyMap.entries()).map(([month, count]) => ({
         month,
         count,
      }));

      // Calibration Status Breakdown (Valid vs Due Soon vs Expired from latest record only)
      const statusCounts = {
         VALID: 0,
         DUE_SOON: 0,
         EXPIRED: 0,
      };

      const latestRecordsList = Array.from(latestRecordByEquipment.values());
      for (const item of latestRecordsList) {
         if (item.status === 'VALID') statusCounts.VALID += 1;
         else if (item.status === 'DUE_SOON') statusCounts.DUE_SOON += 1;
         else if (item.status === 'EXPIRED') statusCounts.EXPIRED += 1;
      }

      const totalEquipmentEvaluated = latestRecordsList.length;

      const statusBreakdown = [
         {
            status: 'VALID',
            name: 'Valid',
            count: statusCounts.VALID,
            percentage: totalEquipmentEvaluated > 0 ? Math.round((statusCounts.VALID / totalEquipmentEvaluated) * 100) : 0,
         },
         {
            status: 'DUE_SOON',
            name: 'Due Soon (≤ 30 days)',
            count: statusCounts.DUE_SOON,
            percentage: totalEquipmentEvaluated > 0 ? Math.round((statusCounts.DUE_SOON / totalEquipmentEvaluated) * 100) : 0,
         },
         {
            status: 'EXPIRED',
            name: 'Expired',
            count: statusCounts.EXPIRED,
            percentage: totalEquipmentEvaluated > 0 ? Math.round((statusCounts.EXPIRED / totalEquipmentEvaluated) * 100) : 0,
         },
      ];

      // Next Calibration Due list: sorted by urgency (closest next_calibration / most overdue first)
      const nextCalibrationDue = latestRecordsList
         .sort((a, b) => new Date(a.next_calibration_raw).getTime() - new Date(b.next_calibration_raw).getTime())
         .slice(0, 4)
         .map(({ next_calibration_raw, ...rest }) => rest);

      return {
         charts: {
            activities_by_month: activitiesByMonth,
            status_breakdown: statusBreakdown,
            next_calibration_due: nextCalibrationDue,
         },
         records,
      };
   }

   private buildEmptyEquipmentCalibrationHistoryReport() {
      return {
         charts: {
            activities_by_month: [],
            status_breakdown: [
               { status: 'VALID', name: 'Valid', count: 0, percentage: 0 },
               { status: 'DUE_SOON', name: 'Due Soon (≤ 30 days)', count: 0, percentage: 0 },
               { status: 'EXPIRED', name: 'Expired', count: 0, percentage: 0 },
            ],
            next_calibration_due: [],
         },
         records: [],
      };
   }

   async getEquipmentBreakdownHistoryReport(user: any, dto: GetEquipmentReportDto) {
      const scope = await this.resolveUserScope(user);

      const fromDate = new Date(`${dto.date_from}T00:00:00.000Z`);
      const toDate = new Date(`${dto.date_to}T23:59:59.999Z`);

      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
         throw new ForbiddenException('Invalid date range parameters provided.');
      }

      if (fromDate > toDate) {
         throw new BadRequestException('Start date cannot be later than end date.');
      }

      const where: any = {
         date_reported: {
            gte: fromDate,
            lte: toDate,
         },
         equipment: {},
      };

      if (dto.equipment_id && dto.equipment_id !== 'ALL') {
         where.equipment_id = dto.equipment_id;
      }

      if (scope.isLabAdmin) {
         if (scope.allowedLabIds.length === 0) {
            return this.buildEmptyEquipmentBreakdownHistoryReport();
         }
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            if (!scope.allowedLabIds.includes(dto.lab_id)) {
               throw new ForbiddenException('Access to laboratory denied.');
            }
            where.equipment.lab_id = dto.lab_id;
         } else {
            where.equipment.lab_id = { in: scope.allowedLabIds };
         }
      } else {
         if (dto.lab_id && dto.lab_id !== 'ALL') {
            where.equipment.lab_id = dto.lab_id;
         }
      }

      if (dto.faculty_id && dto.faculty_id !== 'ALL') {
         where.equipment.lab = {
            faculty_id: dto.faculty_id,
         };
      }

      const breakdownRecords = await this.prisma.breakdownRecord.findMany({
         where,
         include: {
            equipment: {
               select: {
                  equipment_id: true,
                  equipment_name: true,
                  lab: {
                     select: {
                        lab_name: true,
                        faculty: {
                           select: {
                              faculty_name: true,
                           },
                        },
                     },
                  },
               },
            },
         },
         orderBy: [
            { date_reported: 'desc' },
         ],
      });

      // Monthly map for breakdown records
      const monthlyMap = new Map<string, number>();
      const currentMonth = new Date(fromDate);
      currentMonth.setDate(1);

      while (currentMonth <= toDate) {
         const monthKey = currentMonth.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (!monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, 0);
         }
         currentMonth.setMonth(currentMonth.getMonth() + 1);
      }

      const equipmentMap = new Map<string, { equipment: string; count: number }>();
      let resolvedCount = 0;
      let ongoingCount = 0;

      const resolutionBuckets: Record<string, number> = {
         '1–3 days': 0,
         '4–7 days': 0,
         '8–14 days': 0,
         '15–30 days': 0,
         '>30 days': 0,
      };

      const records = breakdownRecords.map((b) => {
         const dRep = new Date(b.date_reported);
         const mKey = dRep.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (monthlyMap.has(mKey)) {
            monthlyMap.set(mKey, (monthlyMap.get(mKey) || 0) + 1);
         }

         const isResolved = b.status?.toUpperCase() === 'RESOLVED';
         const statusKey = isResolved ? 'RESOLVED' : 'ONGOING';
         const statusLabel = isResolved ? 'Resolved' : 'Ongoing';

         let daysToResolve: number | null = null;
         if (isResolved && b.resolved_date) {
            const dRes = new Date(b.resolved_date);
            if (!Number.isNaN(dRes.getTime())) {
               daysToResolve = Math.max(1, Math.round((dRes.getTime() - dRep.getTime()) / (1000 * 60 * 60 * 24)));
            }
         }

         // Equipment breakdown counts
         const eqName = b.equipment?.equipment_name || 'Unknown Equipment';
         if (!equipmentMap.has(b.equipment_id)) {
            equipmentMap.set(b.equipment_id, {
               equipment: eqName,
               count: 0,
            });
         }
         equipmentMap.get(b.equipment_id)!.count += 1;

         // Status & resolution time bucket counts
         if (isResolved) {
            resolvedCount += 1;
            if (daysToResolve !== null) {
               if (daysToResolve <= 3) resolutionBuckets['1–3 days'] += 1;
               else if (daysToResolve <= 7) resolutionBuckets['4–7 days'] += 1;
               else if (daysToResolve <= 14) resolutionBuckets['8–14 days'] += 1;
               else if (daysToResolve <= 30) resolutionBuckets['15–30 days'] += 1;
               else resolutionBuckets['>30 days'] += 1;
            }
         } else {
            ongoingCount += 1;
         }

         return {
            breakdown_id: b.breakdown_id,
            date_reported: b.date_reported.toISOString().split('T')[0],
            laboratory: b.equipment?.lab?.lab_name || '—',
            equipment: eqName,
            issue: b.issue,
            action_taken: b.action_taken || '—',
            resolved_date: b.resolved_date ? b.resolved_date.toISOString().split('T')[0] : null,
            days_to_resolve: daysToResolve,
            status: statusKey,
            status_label: statusLabel,
         };
      });

      const recordsByMonth = Array.from(monthlyMap.entries()).map(([month, count]) => ({
         month,
         count,
      }));

      // Top 5 equipment by breakdown count (sorted descending)
      const breakdownsByEquipment = Array.from(equipmentMap.values())
         .sort((a, b) => b.count - a.count)
         .slice(0, 5);

      const totalStatus = resolvedCount + ongoingCount;
      const breakdownStatus = [
         {
            status: 'RESOLVED',
            name: 'Resolved',
            count: resolvedCount,
            percentage: totalStatus > 0 ? Math.round((resolvedCount / totalStatus) * 100) : 0,
         },
         {
            status: 'ONGOING',
            name: 'Ongoing',
            count: ongoingCount,
            percentage: totalStatus > 0 ? Math.round((ongoingCount / totalStatus) * 100) : 0,
         },
      ];

      const resolutionTime = [
         { range: '1–3 days', count: resolutionBuckets['1–3 days'] },
         { range: '4–7 days', count: resolutionBuckets['4–7 days'] },
         { range: '8–14 days', count: resolutionBuckets['8–14 days'] },
         { range: '15–30 days', count: resolutionBuckets['15–30 days'] },
         { range: '>30 days', count: resolutionBuckets['>30 days'] },
      ];

      return {
         charts: {
            records_by_month: recordsByMonth,
            breakdowns_by_equipment: breakdownsByEquipment,
            breakdown_status: breakdownStatus,
            resolution_time: resolutionTime,
         },
         records,
      };
   }

   private buildEmptyEquipmentBreakdownHistoryReport() {
      return {
         charts: {
            records_by_month: [],
            breakdowns_by_equipment: [],
            breakdown_status: [
               { status: 'RESOLVED', name: 'Resolved', count: 0, percentage: 0 },
               { status: 'ONGOING', name: 'Ongoing', count: 0, percentage: 0 },
            ],
            resolution_time: [
               { range: '1–3 days', count: 0 },
               { range: '4–7 days', count: 0 },
               { range: '8–14 days', count: 0 },
               { range: '15–30 days', count: 0 },
               { range: '>30 days', count: 0 },
            ],
         },
         records: [],
      };
   }

   async getCreditRevenueReport(user: any, dto: GetCreditRevenueReportDto) {
      const scope = await this.resolveUserScope(user);

      if (scope.isLabAdmin) {
         throw new ForbiddenException('Access denied: Credit reports are not accessible by Laboratory Administrators.');
      }

      const fromDate = new Date(`${dto.date_from}T00:00:00.000Z`);
      const toDate = new Date(`${dto.date_to}T23:59:59.999Z`);

      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
         throw new ForbiddenException('Invalid date range parameters provided.');
      }

      if (fromDate > toDate) {
         throw new BadRequestException('Start date cannot be later than end date.');
      }

      let targetFacultyId: string | undefined = undefined;
      if (scope.isPtjAdmin) {
         if (dto.faculty_id && dto.faculty_id !== 'ALL' && dto.faculty_id !== scope.facultyId) {
            throw new ForbiddenException('Access denied: You can only view reports for your faculty.');
         }
         targetFacultyId = scope.facultyId ?? undefined;
      } else if (dto.faculty_id && dto.faculty_id !== 'ALL') {
         targetFacultyId = dto.faculty_id;
      }

      // 1. Initialize Monthly Revenue breakdown structure (Chronological)
      const monthlyRevenueMap = new Map<string, { credit: number; payment_proof: number; total: number }>();
      const currentMonth = new Date(fromDate);
      currentMonth.setDate(1);

      while (currentMonth <= toDate) {
         const monthKey = currentMonth.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (!monthlyRevenueMap.has(monthKey)) {
            monthlyRevenueMap.set(monthKey, { credit: 0, payment_proof: 0, total: 0 });
         }
         currentMonth.setMonth(currentMonth.getMonth() + 1);
      }

      // 2. Query Credit Deduction Transactions in Date Range (Credit Consumed)
      let totalCreditConsumed = 0;
      let totalPaymentRevenue = 0;

      const userTypeUsageMap: Record<string, number> = {
         UG_STUDENT: 0,
         PG_COURSEWORK_STUDENT: 0,
         PG_RESEARCH_STUDENT: 0,
         STAFF: 0,
         OTHER: 0,
      };

      const deductionWhere: any = {
         transaction_type: 'DEDUCTION',
         created_at: {
            gte: fromDate,
            lte: toDate,
         },
      };

      if (targetFacultyId) {
         deductionWhere.user = {
            internal_user: {
               is: {
                  faculty_id: targetFacultyId,
               },
            },
         };
      }

      const deductionTransactions = await this.prisma.creditTransaction.findMany({
         where: deductionWhere,
         include: {
            user: {
               include: {
                  role: true,
                  internal_user: true,
               },
            },
            booking: true,
         },
      });

      const processedCreditBookingIds = new Set<string>();

      deductionTransactions.forEach((tx) => {
         const amountNum = Number(tx.amount ?? 0);
         totalCreditConsumed += amountNum;

         if (tx.booking_id) {
            processedCreditBookingIds.add(tx.booking_id);
         }

         const txDate = new Date(tx.created_at);
         const monthKey = txDate.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });

         const monthData = monthlyRevenueMap.get(monthKey);
         if (monthData) {
            monthData.credit += amountNum;
            monthData.total += amountNum;
         }

         const roleName = tx.user?.role?.role_name || '';
         if (roleName === 'UG_STUDENT') {
            userTypeUsageMap.UG_STUDENT += amountNum;
         } else if (roleName === 'PG_COURSEWORK_STUDENT') {
            userTypeUsageMap.PG_COURSEWORK_STUDENT += amountNum;
         } else if (roleName === 'PG_RESEARCH_STUDENT') {
            userTypeUsageMap.PG_RESEARCH_STUDENT += amountNum;
         } else if (['STAFF', 'LAB_ADMIN', 'PTJ_ADMIN', 'SUPER_ADMIN'].includes(roleName)) {
            userTypeUsageMap.STAFF += amountNum;
         } else {
            userTypeUsageMap.OTHER += amountNum;
         }
      });

      // 2b. Also check any approved/completed/no-show CREDIT bookings in date range not covered by transaction records
      const creditBookingWhere: any = {
         booking_method: 'CREDIT',
         status: {
            in: ['APPROVED', 'COMPLETED', 'NO_SHOW'],
         },
         OR: [
            { approved_at: { gte: fromDate, lte: toDate } },
            { date: { gte: fromDate, lte: toDate } },
         ],
      };

      if (targetFacultyId) {
         creditBookingWhere.user = {
            internal_user: {
               is: {
                  faculty_id: targetFacultyId,
               },
            },
         };
      }

      const fallbackCreditBookings = await this.prisma.booking.findMany({
         where: creditBookingWhere,
         include: {
            user: {
               include: {
                  role: true,
                  internal_user: true,
               },
            },
         },
      });

      fallbackCreditBookings.forEach((b) => {
         if (processedCreditBookingIds.has(b.booking_id)) return;
         const costNum = Number(b.cost ?? 0);
         totalCreditConsumed += costNum;

         const bDate = new Date(b.approved_at ?? b.date);
         const monthKey = bDate.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });

         const monthData = monthlyRevenueMap.get(monthKey);
         if (monthData) {
            monthData.credit += costNum;
            monthData.total += costNum;
         }

         const roleName = b.user?.role?.role_name || '';
         if (roleName === 'UG_STUDENT') {
            userTypeUsageMap.UG_STUDENT += costNum;
         } else if (roleName === 'PG_COURSEWORK_STUDENT') {
            userTypeUsageMap.PG_COURSEWORK_STUDENT += costNum;
         } else if (roleName === 'PG_RESEARCH_STUDENT') {
            userTypeUsageMap.PG_RESEARCH_STUDENT += costNum;
         } else if (['STAFF', 'LAB_ADMIN', 'PTJ_ADMIN', 'SUPER_ADMIN'].includes(roleName)) {
            userTypeUsageMap.STAFF += costNum;
         } else {
            userTypeUsageMap.OTHER += costNum;
         }
      });

      // 2c. Query Completed, Approved & No-Show Payment Proof Bookings in Date Range (Payment Revenue)
      const paymentProofWhere: any = {
         booking_method: 'PAYMENT_PROOF',
         status: {
            in: ['APPROVED', 'COMPLETED', 'NO_SHOW'],
         },
         OR: [
            { approved_at: { gte: fromDate, lte: toDate } },
            { date: { gte: fromDate, lte: toDate } },
         ],
      };

      if (targetFacultyId) {
         paymentProofWhere.user = {
            internal_user: {
               is: {
                  faculty_id: targetFacultyId,
               },
            },
         };
      }

      const paymentProofBookings = await this.prisma.booking.findMany({
         where: paymentProofWhere,
      });

      paymentProofBookings.forEach((b) => {
         const costNum = Number(b.cost ?? 0);
         totalPaymentRevenue += costNum;

         const bDate = new Date(b.approved_at ?? b.date);
         const monthKey = bDate.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });

         const monthData = monthlyRevenueMap.get(monthKey);
         if (monthData) {
            monthData.payment_proof += costNum;
            monthData.total += costNum;
         }
      });

      // 3. Query Credit Top-ups / Applications Granted in Date Range
      const topUpWhere: any = {
         transaction_type: 'TOP_UP',
         created_at: {
            gte: fromDate,
            lte: toDate,
         },
      };

      if (targetFacultyId) {
         topUpWhere.user = {
            internal_user: {
               is: {
                  faculty_id: targetFacultyId,
               },
            },
         };
      }

      const topUpTransactions = await this.prisma.creditTransaction.findMany({
         where: topUpWhere,
         include: {
            user: {
               include: {
                  role: true,
               },
            },
         },
      });

      let totalCreditGranted = topUpTransactions.reduce((acc, tx) => acc + Number(tx.amount ?? 0), 0);

      const userTypeGrantedMap: Record<string, number> = {
         UG_STUDENT: 0,
         PG_COURSEWORK_STUDENT: 0,
         PG_RESEARCH_STUDENT: 0,
         STAFF: 0,
         OTHER: 0,
      };

      topUpTransactions.forEach((tx) => {
         const amountNum = Number(tx.amount ?? 0);
         const roleName = tx.user?.role?.role_name || '';
         if (roleName === 'UG_STUDENT') {
            userTypeGrantedMap.UG_STUDENT += amountNum;
         } else if (roleName === 'PG_COURSEWORK_STUDENT') {
            userTypeGrantedMap.PG_COURSEWORK_STUDENT += amountNum;
         } else if (roleName === 'PG_RESEARCH_STUDENT') {
            userTypeGrantedMap.PG_RESEARCH_STUDENT += amountNum;
         } else if (['STAFF', 'LAB_ADMIN', 'PTJ_ADMIN', 'SUPER_ADMIN'].includes(roleName)) {
            userTypeGrantedMap.STAFF += amountNum;
         } else {
            userTypeGrantedMap.OTHER += amountNum;
         }
      });

      // If transactions are sparse, also check approved CreditApplications in date range
      if (totalCreditGranted === 0) {
         const appWhere: any = {
            status: 'APPROVED',
            finalized_at: {
               gte: fromDate,
               lte: toDate,
            },
         };
         if (targetFacultyId) {
            appWhere.user = { internal_user: { is: { faculty_id: targetFacultyId } } };
         }
         const approvedApps = await this.prisma.creditApplication.findMany({
            where: appWhere,
            include: {
               user: {
                  include: {
                     role: true,
                  },
               },
            },
         });
         totalCreditGranted = approvedApps.reduce(
            (acc, a) => acc + Number(a.approved_amount ?? a.requested_amount ?? 0),
            0,
         );
         approvedApps.forEach((app) => {
            const amountNum = Number(app.approved_amount ?? app.requested_amount ?? 0);
            const roleName = app.user?.role?.role_name || '';
            if (roleName === 'UG_STUDENT') {
               userTypeGrantedMap.UG_STUDENT += amountNum;
            } else if (roleName === 'PG_COURSEWORK_STUDENT') {
               userTypeGrantedMap.PG_COURSEWORK_STUDENT += amountNum;
            } else if (roleName === 'PG_RESEARCH_STUDENT') {
               userTypeGrantedMap.PG_RESEARCH_STUDENT += amountNum;
            } else if (['STAFF', 'LAB_ADMIN', 'PTJ_ADMIN', 'SUPER_ADMIN'].includes(roleName)) {
               userTypeGrantedMap.STAFF += amountNum;
            } else {
               userTypeGrantedMap.OTHER += amountNum;
            }
         });
      }

      // Query Expired Credit Transactions in Date Range
      const expiredWhere: any = {
         transaction_type: 'EXPIRED',
         created_at: {
            gte: fromDate,
            lte: toDate,
         },
      };
      if (targetFacultyId) {
         expiredWhere.user = { internal_user: { is: { faculty_id: targetFacultyId } } };
      }
      const expiredTransactions = await this.prisma.creditTransaction.findMany({ where: expiredWhere });
      let totalCreditExpired = expiredTransactions.reduce((acc, tx) => acc + Number(tx.amount ?? 0), 0);

      // 4. Query Internal Users Who Have Received Credit for Current User Credit Balances Table
      const userWhere: any = {
         internal_user: targetFacultyId
            ? { is: { faculty_id: targetFacultyId } }
            : { isNot: null },
         OR: [
            {
               credit_balance: {
                  OR: [
                     { total_approved: { gt: 0 } },
                     { balance: { gt: 0 } },
                     { total_used: { gt: 0 } },
                  ],
               },
            },
            {
               credit_applications: {
                  some: {
                     status: 'APPROVED',
                  },
               },
            },
         ],
      };

      const internalUsers = await this.prisma.user.findMany({
         where: userWhere,
         include: {
            role: true,
            internal_user: {
               include: {
                  faculty: true,
                  department: true,
               },
            },
            credit_balance: true,
            credit_applications: {
               where: { status: 'APPROVED' },
               orderBy: { submitted_at: 'desc' },
               take: 1,
               include: { academic_period: true },
            },
         },
         orderBy: { full_name: 'asc' },
      });

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      let totalRemainingActiveBalance = 0;

      const userCreditBalances = internalUsers.map((u) => {
         const cb = u.credit_balance;
         const totalAllocated = Number(cb?.total_approved ?? 0);
         const totalUsed = Number(cb?.total_used ?? 0);
         const rawBalance = Number(cb?.balance ?? 0);

         const validUntil = cb?.valid_until ?? u.credit_applications[0]?.academic_period?.end_date ?? null;

         let remainingBalance = 0;
         let validUntilDisplay = 'No allocation';
         let validUntilDate: string | null = null;
         let statusKey: 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED' | 'NO_ALLOCATION' = 'NO_ALLOCATION';

         if (!cb && totalAllocated === 0 && u.credit_applications.length === 0) {
            // Situation 1: No allocation has ever been granted
            remainingBalance = 0;
            validUntilDisplay = 'No allocation';
            statusKey = 'NO_ALLOCATION';
         } else if (validUntil) {
            const expDate = new Date(validUntil);
            validUntilDate = expDate.toISOString().split('T')[0];

            if (expDate < today) {
               // Situation 4 & 5: Allocation expired
               remainingBalance = 0;
               validUntilDisplay = 'Expired';
               statusKey = 'EXPIRED';
            } else {
               // Active allocation (expDate >= today)
               if (rawBalance > 0) {
                  // Situation 2 & 6: Active allocation with remaining balance
                  remainingBalance = rawBalance;
                  validUntilDisplay = validUntilDate;
                  statusKey = 'ACTIVE';
                  totalRemainingActiveBalance += remainingBalance;
               } else {
                  // Situation 3: Active allocation, fully used
                  remainingBalance = 0;
                  validUntilDisplay = 'Exhausted';
                  statusKey = 'EXHAUSTED';
               }
            }
         } else {
            // Has allocated amount but no valid_until date
            if (rawBalance > 0) {
               remainingBalance = rawBalance;
               validUntilDisplay = 'Active';
               statusKey = 'ACTIVE';
               totalRemainingActiveBalance += remainingBalance;
            } else if (totalAllocated > 0) {
               remainingBalance = 0;
               validUntilDisplay = 'Exhausted';
               statusKey = 'EXHAUSTED';
            } else {
               remainingBalance = 0;
               validUntilDisplay = 'No allocation';
               statusKey = 'NO_ALLOCATION';
            }
         }

         const roleName = u.role?.role_name || '';
         let userCategory = 'Other';
         if (roleName === 'UG_STUDENT') userCategory = 'Undergraduate';
         else if (roleName === 'PG_COURSEWORK_STUDENT') userCategory = 'PG Coursework';
         else if (roleName === 'PG_RESEARCH_STUDENT') userCategory = 'PG Research';
         else if (['STAFF', 'LAB_ADMIN', 'PTJ_ADMIN', 'SUPER_ADMIN'].includes(roleName)) userCategory = 'Staff';

         return {
            user_id: u.user_id,
            user_name: u.full_name,
            email: u.email,
            faculty: u.internal_user?.faculty?.faculty_name || '—',
            department: u.internal_user?.department?.department_name || '—',
            user_category: userCategory,
            total_allocated: totalAllocated,
            total_used: totalUsed,
            remaining_balance: remainingBalance,
            valid_until: validUntilDate,
            valid_until_display: validUntilDisplay,
            status: statusKey,
         };
      }).filter((item) => item.status !== 'NO_ALLOCATION' && (item.total_allocated > 0 || item.remaining_balance > 0 || item.total_used > 0));

      // 5. Chart 1 & 2: Monthly Revenue (Breakdown & Trend)
      const monthlyRevenue = Array.from(monthlyRevenueMap.entries()).map(([month, data]) => ({
         month,
         credit: Math.round(data.credit * 100) / 100,
         payment_proof: Math.round(data.payment_proof * 100) / 100,
         total: Math.round(data.total * 100) / 100,
      }));

      // 6. Chart 3: Credit Granted by User Type (Pie/Donut: Undergraduate, PG Coursework, PG Research, Staff)
      const totalUserTypeGranted =
         userTypeGrantedMap.UG_STUDENT +
         userTypeGrantedMap.PG_COURSEWORK_STUDENT +
         userTypeGrantedMap.PG_RESEARCH_STUDENT +
         userTypeGrantedMap.STAFF +
         userTypeGrantedMap.OTHER;

      const creditGrantedByUserType = [
         {
            type: 'UG_STUDENT',
            name: 'Undergraduate',
            amount: Math.round(userTypeGrantedMap.UG_STUDENT * 100) / 100,
            percentage: totalUserTypeGranted > 0 ? Math.round((userTypeGrantedMap.UG_STUDENT / totalUserTypeGranted) * 100) : 0,
         },
         {
            type: 'PG_COURSEWORK_STUDENT',
            name: 'PG Coursework',
            amount: Math.round(userTypeGrantedMap.PG_COURSEWORK_STUDENT * 100) / 100,
            percentage: totalUserTypeGranted > 0 ? Math.round((userTypeGrantedMap.PG_COURSEWORK_STUDENT / totalUserTypeGranted) * 100) : 0,
         },
         {
            type: 'PG_RESEARCH_STUDENT',
            name: 'PG Research',
            amount: Math.round(userTypeGrantedMap.PG_RESEARCH_STUDENT * 100) / 100,
            percentage: totalUserTypeGranted > 0 ? Math.round((userTypeGrantedMap.PG_RESEARCH_STUDENT / totalUserTypeGranted) * 100) : 0,
         },
         {
            type: 'STAFF',
            name: 'Staff',
            amount: Math.round((userTypeGrantedMap.STAFF + userTypeGrantedMap.OTHER) * 100) / 100,
            percentage: totalUserTypeGranted > 0 ? Math.round(((userTypeGrantedMap.STAFF + userTypeGrantedMap.OTHER) / totalUserTypeGranted) * 100) : 0,
         },
      ];

      // 7. Chart 4: Credit Utilization Ratio (Pie Chart: Granted vs Consumed vs Remaining Active Balance vs Expired)
      const totalRatioSum = totalCreditGranted + totalCreditConsumed + totalRemainingActiveBalance + totalCreditExpired;

      const creditUtilizationRatio = [
         {
            key: 'GRANTED',
            name: 'Granted',
            amount: Math.round(totalCreditGranted * 100) / 100,
            percentage: totalRatioSum > 0 ? Math.round((totalCreditGranted / totalRatioSum) * 100) : 0,
         },
         {
            key: 'CONSUMED',
            name: 'Consumed',
            amount: Math.round(totalCreditConsumed * 100) / 100,
            percentage: totalRatioSum > 0 ? Math.round((totalCreditConsumed / totalRatioSum) * 100) : 0,
         },
         {
            key: 'REMAINING_ACTIVE',
            name: 'Remaining Active Balance',
            amount: Math.round(totalRemainingActiveBalance * 100) / 100,
            percentage: totalRatioSum > 0 ? Math.round((totalRemainingActiveBalance / totalRatioSum) * 100) : 0,
         },
         {
            key: 'EXPIRED',
            name: 'Expired',
            amount: Math.round(totalCreditExpired * 100) / 100,
            percentage: totalRatioSum > 0 ? Math.round((totalCreditExpired / totalRatioSum) * 100) : 0,
         },
      ];

      return {
         cards: {
            credit_granted: Math.round(totalCreditGranted * 100) / 100,
            credit_consumed: Math.round(totalCreditConsumed * 100) / 100,
            payment_revenue: Math.round(totalPaymentRevenue * 100) / 100,
         },
         charts: {
            monthly_revenue: monthlyRevenue,
            credit_granted_by_user_type: creditGrantedByUserType,
            credit_usage_by_user_type: creditGrantedByUserType,
            credit_utilization_ratio: creditUtilizationRatio,
         },
         records: userCreditBalances,
      };
   }

   /**
    * Customer Survey & Satisfaction Report
    */
   async getSurveyReport(user: any, query: GetSurveyReportDto) {
      const scope = await this.resolveUserScope(user);

      const fromDate = new Date(query.date_from);
      fromDate.setHours(0, 0, 0, 0);

      const toDate = new Date(query.date_to);
      toDate.setHours(23, 59, 59, 999);

      let targetFacultyId: string | null = null;
      let targetLabId: string | null = null;
      let allowedLabIds: string[] | null = null;

      if (scope.isSuperAdmin) {
         if (query.faculty_id && query.faculty_id !== 'ALL') {
            targetFacultyId = query.faculty_id;
         }
         if (query.lab_id && query.lab_id !== 'ALL') {
            targetLabId = query.lab_id;
         }
      } else if (scope.isPtjAdmin) {
         targetFacultyId = scope.facultyId;
         if (query.lab_id && query.lab_id !== 'ALL') {
            targetLabId = query.lab_id;
         }
      } else if (scope.isLabAdmin) {
         allowedLabIds = scope.allowedLabIds;
         if (query.lab_id && query.lab_id !== 'ALL') {
            if (!allowedLabIds.includes(query.lab_id)) {
               throw new ForbiddenException('Access denied: You cannot view reports for this laboratory.');
            }
            targetLabId = query.lab_id;
         }
      }

      // 1. Build Booking Scope Filter based on scheduled session date (booking.date)
      const bookingWhere: any = {
         date: {
            gte: fromDate,
            lte: toDate,
         },
      };

      if (targetLabId) {
         bookingWhere.equipment = {
            lab_id: targetLabId,
         };
      } else if (targetFacultyId) {
         bookingWhere.equipment = {
            lab: {
               faculty_id: targetFacultyId,
            },
         };
      } else if (allowedLabIds && allowedLabIds.length > 0) {
         bookingWhere.equipment = {
            lab_id: {
               in: allowedLabIds,
            },
         };
      }

      // 2. Query Total Completed Bookings in the timeframe
      const totalCompletedBookings = await this.prisma.booking.count({
         where: {
            ...bookingWhere,
            status: 'COMPLETED',
         },
      });

      // 3. Query All Active Survey Questions
      const questions = await this.prisma.surveyQuestion.findMany({
         where: { is_active: true },
         orderBy: { display_order: 'asc' },
         select: {
            question_id: true,
            section: true,
            description: true,
            display_order: true,
         },
      });

      // 4. Query All Survey Responses in timeframe
      const responses = await this.prisma.surveyResponse.findMany({
         where: {
            booking: bookingWhere,
         },
         include: {
            booking: {
               include: {
                  equipment: {
                     include: {
                        lab: {
                           include: {
                              faculty: true,
                           },
                        },
                     },
                  },
               },
            },
            answers: {
               include: {
                  question: true,
               },
            },
         },
         orderBy: {
            submitted_at: 'desc',
         },
      });

      const totalResponses = responses.length;
      const surveyResponseRate = totalCompletedBookings > 0
         ? Math.round((totalResponses / totalCompletedBookings) * 100)
         : 0;

      // 5. Category Aggregations
      // Categories: SERVICE, STAFF, GENERAL, OVERALL
      const categoryOrder = ['SERVICE', 'STAFF', 'GENERAL', 'OVERALL'];

      const categoryStats: Record<string, {
         name: string;
         ratingsCount: number;
         ratingsSum: number;
         very_poor: number;  // 1
         poor: number;       // 2
         satisfied: number;  // 3
         good: number;       // 4
         excellent: number;  // 5
      }> = {
         SERVICE: { name: 'Service', ratingsCount: 0, ratingsSum: 0, very_poor: 0, poor: 0, satisfied: 0, good: 0, excellent: 0 },
         STAFF: { name: 'Staff', ratingsCount: 0, ratingsSum: 0, very_poor: 0, poor: 0, satisfied: 0, good: 0, excellent: 0 },
         GENERAL: { name: 'General', ratingsCount: 0, ratingsSum: 0, very_poor: 0, poor: 0, satisfied: 0, good: 0, excellent: 0 },
         OVERALL: { name: 'Overall Service Satisfactory', ratingsCount: 0, ratingsSum: 0, very_poor: 0, poor: 0, satisfied: 0, good: 0, excellent: 0 },
      };

      questions.forEach((q) => {
         const sec = q.section.toUpperCase();
         if (!categoryStats[sec]) {
            categoryStats[sec] = {
               name: q.section,
               ratingsCount: 0,
               ratingsSum: 0,
               very_poor: 0,
               poor: 0,
               satisfied: 0,
               good: 0,
               excellent: 0,
            };
            categoryOrder.push(sec);
         }
      });

      // Continuous Monthly Map for Monthly Trend Line Chart
      const monthlyDataMap = new Map<string, { total_rating: number; count: number; response_count: number }>();
      const currentMonth = new Date(fromDate);
      currentMonth.setDate(1);
      const endMonth = new Date(toDate);
      endMonth.setDate(1);

      while (currentMonth <= endMonth) {
         const monthKey = currentMonth.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         if (!monthlyDataMap.has(monthKey)) {
            monthlyDataMap.set(monthKey, { total_rating: 0, count: 0, response_count: 0 });
         }
         currentMonth.setMonth(currentMonth.getMonth() + 1);
      }

      // Process each survey response
      const records = responses.map((r) => {
         let responseRatingSum = 0;
         let responseRatingCount = 0;
         let overallServiceRating: number | null = null;
         const criteriaRatings: Record<string, number | null> = {};

         r.answers.forEach((ans) => {
            const rating = Number(ans.rating);
            if (rating >= 1 && rating <= 5) {
               responseRatingSum += rating;
               responseRatingCount++;

               criteriaRatings[ans.question_id] = rating;

               const sec = (ans.question?.section || '').toUpperCase();
               if (sec === 'OVERALL' || (ans.question?.description || '').toLowerCase().includes('overall')) {
                  overallServiceRating = rating;
               }

               if (categoryStats[sec]) {
                  categoryStats[sec].ratingsCount++;
                  categoryStats[sec].ratingsSum += rating;
                  if (rating === 1) categoryStats[sec].very_poor++;
                  else if (rating === 2) categoryStats[sec].poor++;
                  else if (rating === 3) categoryStats[sec].satisfied++;
                  else if (rating === 4) categoryStats[sec].good++;
                  else if (rating === 5) categoryStats[sec].excellent++;
               }
            }
         });

         const responseAverage = responseRatingCount > 0
            ? Math.round((responseRatingSum / responseRatingCount) * 100) / 100
            : 0;

         // Accumulate Monthly Overall Service Satisfactory Trend based on booking session date
         const bDate = new Date(r.booking.date);
         const monthKey = bDate.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
         });
         const monthEntry = monthlyDataMap.get(monthKey);
         if (monthEntry && overallServiceRating !== null) {
            monthEntry.total_rating += overallServiceRating;
            monthEntry.count += 1;
            monthEntry.response_count += 1;
         }

         return {
            survey_id: r.survey_id,
            booking_id: r.booking_id,
            laboratory: r.booking?.equipment?.lab?.lab_name || '—',
            ratings: criteriaRatings,
            average_rating: responseAverage,
         };
      });

      // Compute Category Averages
      let highestCategory = { name: '—', average: 0 };
      let lowestCategory = { name: '—', average: 5 };
      let hasAnyRatings = false;

      const satisfactionRatingDistribution: any[] = [];
      const averageRatingByCategory: any[] = [];

      categoryOrder.forEach((sec) => {
         const stats = categoryStats[sec];
         if (!stats) return;

         const avg = stats.ratingsCount > 0
            ? Math.round((stats.ratingsSum / stats.ratingsCount) * 100) / 100
            : 0;

         if (stats.ratingsCount > 0) {
            hasAnyRatings = true;
            if (avg > highestCategory.average) {
               highestCategory = { name: stats.name, average: avg };
            }
            if (avg < lowestCategory.average) {
               lowestCategory = { name: stats.name, average: avg };
            }
         }

         satisfactionRatingDistribution.push({
            category: stats.name,
            section: sec,
            very_poor: stats.very_poor,
            poor: stats.poor,
            satisfied: stats.satisfied,
            good: stats.good,
            excellent: stats.excellent,
            total: stats.ratingsCount,
         });

         averageRatingByCategory.push({
            category: stats.name,
            section: sec,
            average_rating: avg,
         });
      });

      if (!hasAnyRatings) {
         highestCategory = { name: '—', average: 0 };
         lowestCategory = { name: '—', average: 0 };
      }

      // Format Monthly Overall Satisfaction Trend (Line chart)
      const monthlySatisfactionTrend = Array.from(monthlyDataMap.entries()).map(([month, data]) => ({
         month,
         average_rating: data.count > 0 ? Math.round((data.total_rating / data.count) * 100) / 100 : 0,
         total_responses: data.response_count,
      }));

      return {
         cards: {
            total_responses: totalResponses,
            survey_response_rate: surveyResponseRate,
            total_completed_bookings: totalCompletedBookings,
            highest_rated_category: {
               name: highestCategory.name,
               average_rating: highestCategory.average,
            },
            lowest_rated_category: {
               name: lowestCategory.name,
               average_rating: lowestCategory.average,
            },
         },
         charts: {
            satisfaction_rating_distribution: satisfactionRatingDistribution,
            average_rating_by_category: averageRatingByCategory,
            monthly_satisfaction_trend: monthlySatisfactionTrend,
         },
         questions: questions,
         records: records,
      };
   }

   /**
    * Generate STAR Report data:
    * - All Laboratories view: Star rating distribution, status breakdown donut, and records table.
    * - Single Laboratory view: Latest attempt full audit dossier across all stages, RTPs, scoring comparison, and history.
    */
   async getStarReport(user: any, query: GetStarReportDto) {
      const scope = await this.resolveUserScope(user);
      const currentYear = new Date().getFullYear();
      const cycleYear = query.cycle_year ? Number(query.cycle_year) : currentYear;
      const now = new Date();

      const isSingleLab = Boolean(query.lab_id && query.lab_id !== 'ALL');

      if (isSingleLab) {
         const labId = query.lab_id!;

         // Validate access
         if (!scope.isSuperAdmin) {
            if (scope.isPtjAdmin) {
               const lab = await this.prisma.laboratory.findUnique({
                  where: { lab_id: labId },
                  select: { faculty_id: true },
               });
               if (lab?.faculty_id !== scope.facultyId) {
                  throw new ForbiddenException('You do not have access to this laboratory.');
               }
            } else if (scope.isLabAdmin) {
               if (!scope.allowedLabIds.includes(labId)) {
                  throw new ForbiddenException('You do not have access to this laboratory.');
               }
            }
         }

         const lab = await this.prisma.laboratory.findUnique({
            where: { lab_id: labId },
            include: {
               faculty: true,
               department: true,
            },
         });

         if (!lab) {
            throw new ForbiddenException('Laboratory not found.');
         }

         // Fetch active cycle for this lab and cycle year
         const activeCycle = await this.prisma.labAuditCycle.findUnique({
            where: {
               lab_id_cycle_year: {
                  lab_id: labId,
                  cycle_year: cycleYear,
               },
            },
            include: {
               committee_decision: {
                  include: {
                     recorder: {
                        select: {
                           user_id: true,
                           full_name: true,
                           email: true,
                        },
                     },
                  },
               },
               sc_responses: {
                  include: {
                     sc_item: true,
                     rtp: true,
                  },
               },
               audits: {
                  include: {
                     assigned_auditor: {
                        select: {
                           user_id: true,
                           full_name: true,
                           email: true,
                        },
                     },
                     element_scores: {
                        include: { element: true },
                     },
                     responses: {
                        include: {
                           checklist_item: {
                              include: { element: true },
                           },
                           rtp: true,
                        },
                     },
                  },
               },
               rtps: {
                  include: {
                     responsible_user: {
                        select: {
                           user_id: true,
                           full_name: true,
                           email: true,
                        },
                     },
                     audit_response: {
                        include: { checklist_item: true },
                     },
                     sc_response: {
                        include: { sc_item: true },
                     },
                  },
                  orderBy: { created_at: 'asc' },
               },
            },
         });

         // Rating history across all audit cycle years.
         const allCycles = await this.prisma.labAuditCycle.findMany({
            where: {
               lab_id: labId,
               committee_decision: { isNot: null },
            },
            include: { committee_decision: true },
            orderBy: { cycle_year: 'asc' },
         });

         const ratingHistory = allCycles
            .filter((c) => c.committee_decision?.awarded_star !== null && c.committee_decision?.awarded_star !== undefined)
            .map((c) => ({
               cycle_year: String(c.cycle_year),
               final_awarded_rating: Number(c.committee_decision!.awarded_star),
            }));

         // Canonical 15 SC items
         const allScItems = await this.prisma.starSafetyComplianceItem.findMany({
            orderBy: { sc_code: 'asc' },
         });

         // Canonical 10 Elements and 158 checklist items
         const allElements = await this.prisma.starChecklistElement.findMany({
            orderBy: { element_code: 'asc' },
            include: {
               checklist_items: {
                  orderBy: { item_number: 'asc' },
               },
            },
         });

         // Audits
         const selfAudit = activeCycle?.audits.find((a) => a.stage === AuditStage.SELF_AUDIT) || null;
         const verificationAudit = activeCycle?.audits.find((a) => a.stage === AuditStage.VERIFICATION_AUDIT) || null;

         // Determine Proposed Star Rating & Final Awarded Rating
         let proposedStarRating: number | null = null;
         if (verificationAudit && verificationAudit.element_scores.length > 0) {
            const sumContribution = verificationAudit.element_scores.reduce(
               (acc, s) => acc + Number(s.contribution_rating || 0),
               0
            );
            proposedStarRating = Math.round(sumContribution * 100) / 100;
         } else if (selfAudit && selfAudit.element_scores.length > 0) {
            const sumContribution = selfAudit.element_scores.reduce(
               (acc, s) => acc + Number(s.contribution_rating || 0),
               0
            );
            proposedStarRating = Math.round(sumContribution * 100) / 100;
         }

         const decision = activeCycle?.committee_decision || null;
         const finalAwardedRating = decision?.awarded_star ? Number(decision.awarded_star) : null;

         // Check latest completed cycle strictly prior to cycleYear for previous accreditation info (if activeCycle has none)
         const latestCompletedCycle = allCycles
            .filter((c) => c.cycle_year < cycleYear && c.committee_decision?.awarded_star !== null && c.committee_decision?.awarded_star !== undefined)
            .sort((a, b) => b.cycle_year - a.cycle_year)[0] || null;

         const prevDecision = latestCompletedCycle?.committee_decision || null;
         const isPrevExpired = Boolean(
            prevDecision &&
            prevDecision.valid_until &&
            new Date(prevDecision.valid_until) < now
         );

         // Determine status badge
         const isCompleted = Boolean(activeCycle?.completed_at && decision);
         const isExpired = Boolean(
            decision &&
            decision.valid_until &&
            new Date(decision.valid_until) < now
         );
         let currentStatusBadge = 'Not Started';
         if (!activeCycle && isPrevExpired) {
            currentStatusBadge = 'Expired';
         } else if (isExpired) {
            currentStatusBadge = 'Expired';
         } else if (isCompleted) {
            currentStatusBadge = 'Completed';
         } else if (activeCycle) {
            if (activeCycle.current_stage === AuditStage.SAFETY_COMPLIANCE) {
               currentStatusBadge = 'Stage 1: Safety Compliance';
            } else if (activeCycle.current_stage === AuditStage.SELF_AUDIT) {
               currentStatusBadge = 'Stage 2: 10-Element Audit';
            } else if (activeCycle.current_stage === AuditStage.VERIFICATION_AUDIT) {
               currentStatusBadge = 'Stage 3: Audit Verification';
            } else if (activeCycle.current_stage === AuditStage.COMMITTEE_DECISION) {
               currentStatusBadge = 'Stage 4: Committee Decision';
            }
         }

         // Map Table 1: Safety Compliance
         const scMap = new Map<string, any>();
         (activeCycle?.sc_responses || []).forEach((r) => {
            scMap.set(r.sc_item_id, r);
         });
         const safetyComplianceItems = allScItems.map((item, idx) => {
            const resp = scMap.get(item.sc_id);
            return {
               no: idx + 1,
               sc_code: item.sc_code,
               sc_item: item.sc_item,
               sc_item_en: item.sc_item_en,
               is_violate: resp ? resp.is_violate : false,
               evaluation: resp ? (resp.is_violate ? 'Violation' : 'No Violation') : '-',
               evidence_url: resp?.evidence_url || null,
               remark: resp?.remark || null,
               rtp_status: resp?.rtp?.status || null,
            };
         });

         // Map Table 2: Checklist Audit Responses (158 items)
         const selfRespMap = new Map<string, any>();
         (selfAudit?.responses || []).forEach((r) => {
            selfRespMap.set(r.checklist_item_id, r);
         });

         const verRespMap = new Map<string, any>();
         (verificationAudit?.responses || []).forEach((r) => {
            verRespMap.set(r.checklist_item_id, r);
         });

         const checklistItems: any[] = [];
         for (const el of allElements) {
            const sortedItems = [...el.checklist_items].sort((a, b) =>
               a.item_number.localeCompare(b.item_number, undefined, { numeric: true, sensitivity: 'base' })
            );
            for (const item of sortedItems) {
               const sResp = selfRespMap.get(item.checklist_item_id);
               const vResp = verRespMap.get(item.checklist_item_id);
               checklistItems.push({
                  element_code: el.element_code,
                  element_name: el.element_name,
                  item_no: item.item_number,
                  sub_element_title: item.sub_element_title,
                  checklist_item: item.checklist_item,
                  lab_self_audit: sResp?.audit_response || null,
                  self_audit_remark: sResp?.remark || null,
                  self_audit_evidence: sResp?.audit_evidence_url || null,
                  auditor_assessment: vResp?.audit_response || null,
                  auditor_remark: vResp?.remark || null,
                  auditor_evidence: vResp?.audit_evidence_url || null,
                  evidence_url: vResp?.audit_evidence_url || sResp?.audit_evidence_url || null,
                  rtp_status: vResp?.rtp?.status || sResp?.rtp?.status || null,
               });
            }
         }

         // Map Table 3: Corrective Action Plans (RTP)
         const rtpItems = (activeCycle?.rtps || []).map((r) => {
            let refAndSource = 'Audit';
            if (r.sc_response?.sc_item?.sc_code) {
               refAndSource = r.sc_response.sc_item.sc_code;
            } else if (r.audit_response?.checklist_item?.item_number) {
               refAndSource = r.audit_response.checklist_item.item_number;
            }
            return {
               rtp_id: r.rtp_id,
               ref_and_source: refAndSource,
               issue: r.issue_description || '-',
               corrective_action: r.corrective_action || '-',
               assigned_pic: r.responsible_user?.full_name || '-',
               target_date: r.target_date ? new Date(r.target_date).toISOString() : null,
               completed_date: r.completion_date ? new Date(r.completion_date).toISOString() : null,
               fix_evidence: r.fix_evidence_url || null,
               remark: r.completion_remark || r.verification_remark || r.revision_remark || null,
               status: r.status,
            };
         });

         // Map Table 4: Audit summary — Self-Audit vs Audit-Verification (10 Elements)
         const selfScoreMap = new Map<string, any>();
         (selfAudit?.element_scores || []).forEach((s) => {
            selfScoreMap.set(s.element_id, s);
         });

         const verScoreMap = new Map<string, any>();
         (verificationAudit?.element_scores || []).forEach((s) => {
            verScoreMap.set(s.element_id, s);
         });

         let totalSelfContribution = 0;
         let totalVerContribution = 0;

         const auditSummaryElements = allElements.map((el) => {
            const sScore = selfScoreMap.get(el.element_id);
            const vScore = verScoreMap.get(el.element_id);

            const sContrib = Number(sScore?.contribution_rating || 0);
            const vContrib = Number(vScore?.contribution_rating || 0);
            totalSelfContribution += sContrib;
            totalVerContribution += vContrib;

            const totalOriginal = Number(el.total_original_list || el.checklist_items?.length || 0);

            return {
               element_code: el.element_code,
               element_name: el.element_name,
               weightage_display: `${Math.round(Number(el.weightage) * 100)}%`,
               self_audit: {
                  total_original_list: totalOriginal,
                  num_of_na: sScore ? Number(sScore.num_of_na || 0) : '-',
                  total_after_na: sScore ? Number(sScore.total_list_after_deduct_na || 0) : '-',
                  num_yes: sScore ? Number(sScore.num_yes_only || 0) : '-',
                  percentage_yes: sScore ? Number(sScore.percentage_yes).toFixed(1) + '%' : '-',
                  rating: sScore ? sScore.rating : 0,
                  contribution_rating: sScore ? sContrib.toFixed(2) : '0.00',
               },
               audit_verification: {
                  total_original_list: totalOriginal,
                  num_of_na: vScore ? Number(vScore.num_of_na || 0) : '-',
                  total_after_na: vScore ? Number(vScore.total_list_after_deduct_na || 0) : '-',
                  num_yes: vScore ? Number(vScore.num_yes_only || 0) : '-',
                  percentage_yes: vScore ? Number(vScore.percentage_yes).toFixed(1) + '%' : '-',
                  rating: vScore ? vScore.rating : 0,
                  contribution_rating: vScore ? vContrib.toFixed(2) : '0.00',
               },
            };
         });

         // Stage Reach Statuses
         const isSafetyComplianceReached = Boolean(
            activeCycle?.sc_submitted_at ||
            (activeCycle?.sc_responses && activeCycle.sc_responses.length > 0)
         );
         const isChecklistAuditReached = Boolean(
            selfAudit && (selfAudit.status === StarAuditStatus.SUBMITTED || (selfAudit.responses && selfAudit.responses.length > 0))
         );
         const isRtpReached = rtpItems.length > 0;
         const isAuditSummaryReached = Boolean(
            (selfAudit && selfAudit.element_scores.length > 0) ||
            (verificationAudit && verificationAudit.element_scores.length > 0)
         );
         const isCommitteeDecisionReached = Boolean(decision);

         return {
            view_mode: 'SINGLE_LAB',
            cycle_year: cycleYear,
            lab_profile: {
               lab_id: lab.lab_id,
               lab_name: lab.lab_name,
               faculty_name: lab.faculty?.faculty_name || '-',
               department_name: lab.department?.department_name || '-',
               location: lab.location || '-',
               cycle_year: cycleYear,
               current_status_badge: currentStatusBadge,
               has_active_cycle: Boolean(activeCycle),
               proposed_star_rating: proposedStarRating !== null ? proposedStarRating.toFixed(2) : '-',
               final_awarded_rating: finalAwardedRating !== null ? finalAwardedRating.toFixed(2) : '-',
               valid_from: decision?.valid_from ? new Date(decision.valid_from).toISOString() : null,
               valid_until: decision?.valid_until ? new Date(decision.valid_until).toISOString() : null,
               previous_accreditation: prevDecision
                  ? {
                       cycle_year: latestCompletedCycle!.cycle_year,
                       awarded_rating: Number(prevDecision.awarded_star).toFixed(2),
                       valid_from: prevDecision.valid_from ? new Date(prevDecision.valid_from).toISOString() : null,
                       valid_until: prevDecision.valid_until ? new Date(prevDecision.valid_until).toISOString() : null,
                       is_expired: isPrevExpired,
                    }
                  : null,
            },
            rating_history: ratingHistory,
            safety_compliance: {
               is_reached: isSafetyComplianceReached,
               submitted_at: activeCycle?.sc_submitted_at || activeCycle?.sc_passed_at || null,
               items: safetyComplianceItems,
            },
            checklist_audit: {
               is_reached: isChecklistAuditReached,
               self_audit_submitted_at: selfAudit?.submitted_at || null,
               verification_submitted_at: verificationAudit?.submitted_at || null,
               auditor_name: verificationAudit?.assigned_auditor?.full_name || selfAudit?.assigned_auditor?.full_name || null,
               auditor_email: verificationAudit?.assigned_auditor?.email || selfAudit?.assigned_auditor?.email || null,
               items: checklistItems,
            },
            rtps: {
               is_reached: isRtpReached,
               items: rtpItems,
            },
            audit_summary: {
               is_reached: isAuditSummaryReached,
               elements: auditSummaryElements,
               final_self_star_rating: totalSelfContribution.toFixed(2),
               final_verified_star_rating: totalVerContribution.toFixed(2),
            },
            committee_decision: {
               is_reached: isCommitteeDecisionReached,
               decision: decision?.decision || null,
               decision_label: decision?.decision === 'AWARD_AS_PROPOSED' ? 'Award as proposed' : decision?.decision === 'CHANGE_STAR_RATING' ? 'Change Star Rating' : '-',
               proposed_star_rating: decision?.proposed_star ? Number(decision.proposed_star).toFixed(2) : '-',
               final_awarded_rating: decision?.awarded_star ? Number(decision.awarded_star).toFixed(2) : '-',
               valid_from: decision?.valid_from ? new Date(decision.valid_from).toISOString() : null,
               valid_until: decision?.valid_until ? new Date(decision.valid_until).toISOString() : null,
               meeting_date: decision?.meeting_date ? new Date(decision.meeting_date).toISOString() : null,
               meeting_minutes: decision?.meeting_minutes || null,
               recorded_by_name: decision?.recorder?.full_name || null,
               recorded_by_email: decision?.recorder?.email || null,
               recorded_at: decision?.recorded_at ? new Date(decision.recorded_at).toISOString() : null,
            },
         };
      }

      // --- ALL LABORATORIES VIEW ---
      const whereClause: any = {};
      if (scope.isPtjAdmin) {
         whereClause.faculty_id = scope.facultyId;
      } else if (scope.isLabAdmin) {
         whereClause.lab_id = { in: scope.allowedLabIds };
      } else if (query.faculty_id && query.faculty_id !== 'ALL') {
         whereClause.faculty_id = query.faculty_id;
      }

      const labs = await this.prisma.laboratory.findMany({
         where: whereClause,
         include: {
            faculty: true,
            department: true,
            audit_cycles: {
               where: { cycle_year: cycleYear },
               include: {
                  committee_decision: true,
                  audits: {
                     include: {
                        element_scores: true,
                     },
                  },
               },
            },
         },
         orderBy: { lab_name: 'asc' },
      });

      // Also get all cycles for these labs to resolve current live status (independent of selected cycle year)
      const allLiveCycles = await this.prisma.labAuditCycle.findMany({
         where: { lab_id: { in: labs.map((l) => l.lab_id) } },
         include: { committee_decision: true },
         orderBy: { cycle_year: 'desc' },
      });

      const latestCyclePerLab = new Map<string, (typeof allLiveCycles)[number]>();
      for (const cycle of allLiveCycles) {
         if (!latestCyclePerLab.has(cycle.lab_id)) {
            latestCyclePerLab.set(cycle.lab_id, cycle);
         }
      }

      const isValidAwarded = (decision: (typeof allLiveCycles)[number]['committee_decision']) =>
         Boolean(
            decision &&
               decision.valid_from &&
               decision.valid_until &&
               new Date(decision.valid_from) <= now &&
               new Date(decision.valid_until) >= now
         );

      // Table records for the selected cycle_year
      const records = labs.map((lab) => {
         const activeCycle = lab.audit_cycles?.[0] || null;
         const decision = activeCycle?.committee_decision || null;
         const audits = activeCycle?.audits || [];
         const verAudit = audits.find((a) => a.stage === AuditStage.VERIFICATION_AUDIT);
         const selfAud = audits.find((a) => a.stage === AuditStage.SELF_AUDIT);

         let proposedRating: number | null = null;
         if (verAudit && verAudit.element_scores.length > 0) {
            const sum = verAudit.element_scores.reduce((acc, s) => acc + Number(s.contribution_rating || 0), 0);
            proposedRating = Math.round(sum * 100) / 100;
         } else if (selfAud && selfAud.element_scores.length > 0) {
            const sum = selfAud.element_scores.reduce((acc, s) => acc + Number(s.contribution_rating || 0), 0);
            proposedRating = Math.round(sum * 100) / 100;
         }

         const finalAwarded = decision?.awarded_star ? Number(decision.awarded_star) : null;
         const isComp = Boolean(activeCycle?.completed_at && decision);
         const isExp = Boolean(decision && decision.valid_until && new Date(decision.valid_until) < now);

         const priorCycle = allLiveCycles.find(
            (c) => c.lab_id === lab.lab_id && c.cycle_year < cycleYear && c.committee_decision?.awarded_star !== null && c.committee_decision?.awarded_star !== undefined
         ) || null;
         const prevDec = priorCycle?.committee_decision || null;
         const isPrevExp = Boolean(
            !activeCycle &&
            prevDec &&
            prevDec.valid_until &&
            new Date(prevDec.valid_until) < now
         );

         let currentStageStatus = 'Not Started';
         if (!activeCycle && isPrevExp) {
            currentStageStatus = 'Expired';
         } else if (isExp) {
            currentStageStatus = 'Expired';
         } else if (isComp) {
            currentStageStatus = 'Completed';
         } else if (activeCycle) {
            if (activeCycle.current_stage === AuditStage.SAFETY_COMPLIANCE) currentStageStatus = 'Stage 1: Safety Compliance';
            else if (activeCycle.current_stage === AuditStage.SELF_AUDIT) currentStageStatus = 'Stage 2: 10-Element Audit';
            else if (activeCycle.current_stage === AuditStage.VERIFICATION_AUDIT) currentStageStatus = 'Stage 3: Audit Verification';
            else if (activeCycle.current_stage === AuditStage.COMMITTEE_DECISION) currentStageStatus = 'Stage 4: Committee Decision';
         }

         const displayAwarded = finalAwarded !== null
            ? finalAwarded.toFixed(2)
            : (!activeCycle && isPrevExp && prevDec?.awarded_star ? Number(prevDec.awarded_star).toFixed(2) : '-');

         const displayAwardDate = decision?.meeting_date
            ? new Date(decision.meeting_date).toISOString()
            : (!activeCycle && isPrevExp && prevDec?.meeting_date ? new Date(prevDec.meeting_date).toISOString() : null);

         const displayValidUntil = decision?.valid_until
            ? new Date(decision.valid_until).toISOString()
            : (!activeCycle && isPrevExp && prevDec?.valid_until ? new Date(prevDec.valid_until).toISOString() : null);

         return {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            faculty_id: lab.faculty_id,
            faculty_name: lab.faculty?.faculty_name || '-',
            cycle_year: cycleYear,
            current_stage_status: currentStageStatus,
            proposed_rating: proposedRating !== null ? proposedRating.toFixed(2) : '-',
            final_awarded_rating: displayAwarded,
            award_date: displayAwardDate,
            valid_until: displayValidUntil,
            _raw_rating: finalAwarded,
         };
      });

      // 1st row right: STAR Status Breakdown (live status across all cycle years).
      const statusCounts = {
         SAFETY_COMPLIANCE: 0,
         SELF_AUDIT: 0,
         VERIFICATION_AUDIT: 0,
         COMMITTEE_DECISION: 0,
         COMPLETED: 0,
         EXPIRED: 0,
         NOT_STARTED: 0,
      };

      for (const lab of labs) {
         const latestCycle = latestCyclePerLab.get(lab.lab_id);
         if (!latestCycle) {
            statusCounts.NOT_STARTED++;
            continue;
         }

         const decision = latestCycle.committee_decision;
         const isExpired = Boolean(decision?.valid_until && new Date(decision.valid_until) < now);
         const isCompleted = Boolean(latestCycle.completed_at && decision);

         if (isExpired) {
            statusCounts.EXPIRED++;
         } else if (isCompleted && isValidAwarded(decision)) {
            statusCounts.COMPLETED++;
         } else if (latestCycle.current_stage === AuditStage.SAFETY_COMPLIANCE) {
            statusCounts.SAFETY_COMPLIANCE++;
         } else if (latestCycle.current_stage === AuditStage.SELF_AUDIT) {
            statusCounts.SELF_AUDIT++;
         } else if (latestCycle.current_stage === AuditStage.VERIFICATION_AUDIT) {
            statusCounts.VERIFICATION_AUDIT++;
         } else if (latestCycle.current_stage === AuditStage.COMMITTEE_DECISION) {
            statusCounts.COMMITTEE_DECISION++;
         } else {
            statusCounts.NOT_STARTED++;
         }
      }

      const starStatusBreakdown = [
         {
            status: 'SAFETY_COMPLIANCE',
            label: 'Safety Compliance',
            count: statusCounts.SAFETY_COMPLIANCE,
            color: '#f97316',
         },
         {
            status: 'SELF_AUDIT',
            label: 'Self-Audit',
            count: statusCounts.SELF_AUDIT,
            color: '#a855f7',
         },
         {
            status: 'VERIFICATION_AUDIT',
            label: 'Audit Verification',
            count: statusCounts.VERIFICATION_AUDIT,
            color: '#0d9488',
         },
         {
            status: 'COMMITTEE_DECISION',
            label: 'Committee Decision',
            count: statusCounts.COMMITTEE_DECISION,
            color: '#16a34a',
         },
         {
            status: 'COMPLETED',
            label: 'Completed',
            count: statusCounts.COMPLETED,
            color: '#2563eb',
         },
         { status: 'EXPIRED', label: 'Expired', count: statusCounts.EXPIRED, color: '#dc2626' },
         {
            status: 'NOT_STARTED',
            label: 'Not Started',
            count: statusCounts.NOT_STARTED,
            color: '#94a3b8',
         },
      ];

      // 1st row left: Laboratory Star Rating Distribution (Bar chart)
      // Whole-number ranges:
      // 6★ (6.00)
      // 5★ (5.00–5.99)
      // 4★ (4.00–4.99)
      // 3★ (3.00–3.99)
      // 2★ (2.00–2.99)
      // 1★ (1.00–1.99)
      const starRatingDistributionCounts = {
         six_star: 0,
         five_star: 0,
         four_star: 0,
         three_star: 0,
         two_star: 0,
         one_star: 0,
      };

      for (const r of records) {
         const rating = r._raw_rating;
         if (rating !== null && rating !== undefined) {
            if (rating === 6) starRatingDistributionCounts.six_star++;
            else if (rating >= 5 && rating < 6) starRatingDistributionCounts.five_star++;
            else if (rating >= 4 && rating < 5) starRatingDistributionCounts.four_star++;
            else if (rating >= 3 && rating < 4) starRatingDistributionCounts.three_star++;
            else if (rating >= 2 && rating < 3) starRatingDistributionCounts.two_star++;
            else if (rating >= 1 && rating < 2) starRatingDistributionCounts.one_star++;
         }
      }

      const starRatingDistribution = [
         { star: '6★', label: '6★ (6.00)', count: starRatingDistributionCounts.six_star, color: '#34d399' },
         { star: '5★', label: '5★ (5.00-5.99)', count: starRatingDistributionCounts.five_star, color: '#c084fc' },
         { star: '4★', label: '4★ (4.00-4.99)', count: starRatingDistributionCounts.four_star, color: '#38bdf8' },
         { star: '3★', label: '3★ (3.00-3.99)', count: starRatingDistributionCounts.three_star, color: '#fbbf24' },
         { star: '2★', label: '2★ (2.00-2.99)', count: starRatingDistributionCounts.two_star, color: '#fb923c' },
         { star: '1★', label: '1★ (1.00-1.99)', count: starRatingDistributionCounts.one_star, color: '#fb7185' },
      ];

      return {
         view_mode: 'ALL_LABS',
         cycle_year: cycleYear,
         charts: {
            star_rating_distribution: starRatingDistribution,
            star_status_breakdown: starStatusBreakdown,
         },
         records: records.map(({ _raw_rating, ...rest }) => rest),
      };
   }

   /**
    * Format report data into printable PDF document payload (UT-09-013).
    */
   exportReportToPdf(category: string, data: any) {
      if (!data) {
         throw new BadRequestException('No report data available to export as PDF.');
      }
      return {
         success: true,
         format: 'PDF',
         category,
         title: `${category} Report`,
         filename: `UM_LIMS_${category}_Report.pdf`,
         generated_at: new Date().toISOString(),
         summary: data.summary || {},
         records_count: data.records ? data.records.length : 0,
      };
   }

   /**
    * Format report data into structured Excel (XLSX) workbook payload (UT-09-014).
    */
   exportReportToXlsx(category: string, data: any) {
      if (!data) {
         throw new BadRequestException('No report data available to export as Excel.');
      }
      return {
         success: true,
         format: 'XLSX',
         category,
         sheets: [
            {
               name: `${category} Report`,
               headers: data.records && data.records.length > 0 ? Object.keys(data.records[0]) : [],
               rows_count: data.records ? data.records.length : 0,
            },
         ],
         filename: `UM_LIMS_${category}_Report.xlsx`,
         generated_at: new Date().toISOString(),
      };
   }
}
