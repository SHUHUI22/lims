import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookingStatus, EquipmentStatus } from '@prisma/client';

@Injectable()
export class DashboardService {
   constructor(private prisma: PrismaService) {}

   async getAdminStats(user: any, labId?: string, period: 'weekly' | 'monthly' = 'monthly') {
      // 1. Verify access permissions
      const isSuperOrPtj = user.role === 'SUPER_ADMIN' || user.role === 'PTJ_ADMIN';
      const isLabAdmin = user.role === 'LAB_ADMIN';

      if (!isSuperOrPtj && !isLabAdmin) {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      // Find authorized labs for this user
      let authorizedLabIds: string[] = [];
      let ptjFacultyId: string | null = null;

      if (user.role === 'PTJ_ADMIN') {
         const internalUser = await this.prisma.internalUser.findUnique({
            where: { user_id: user.user_id },
            select: { faculty_id: true },
         });
         ptjFacultyId = internalUser?.faculty_id || null;
         if (ptjFacultyId) {
            const facultyLabs = await this.prisma.laboratory.findMany({
               where: { faculty_id: ptjFacultyId },
               select: { lab_id: true },
            });
            authorizedLabIds = facultyLabs.map((l) => l.lab_id);
         }
      } else if (isLabAdmin) {
         const labAdmins = await this.prisma.labAdmin.findMany({
            where: { user_id: user.user_id },
            select: { lab_id: true },
         });
         authorizedLabIds = labAdmins.map((la) => la.lab_id);

         // If the lab admin manages nothing, return empty dashboard
         if (authorizedLabIds.length === 0) {
            return this.getEmptyStats();
         }
      }

      // If a specific lab is requested, verify authorization
      let targetLabId = labId;
      if (labId === 'ALL') {
         targetLabId = undefined;
      }

      if (targetLabId) {
         if ((isLabAdmin || user.role === 'PTJ_ADMIN') && !authorizedLabIds.includes(targetLabId)) {
            throw new ForbiddenException({ code: 'forbidden' });
         }
         // Verify lab exists
         const labExists = await this.prisma.laboratory.findUnique({
            where: { lab_id: targetLabId },
         });
         if (!labExists) {
            throw new NotFoundException({ code: 'lab_not_found' });
         }
      }

      // Determine active lab filter
      const activeLabIds = targetLabId ? [targetLabId] : (user.role === 'PTJ_ADMIN' || isLabAdmin ? authorizedLabIds : []);

      // 2. Compute Header Metrics
      let totalLabs = 0;
      let pendingBookings = 0;
      let pendingResultUploads = 0;
      let activeLabName = '';
      let activeLabLocation = '';
      let userEmail = '';

      if (isLabAdmin) {
         const dbUser = await this.prisma.user.findUnique({
            where: { user_id: user.user_id },
            select: { email: true },
         });
         userEmail = dbUser?.email || '';
      }

      if (user.role === 'SUPER_ADMIN' && !targetLabId) {
         // Global Super Admin View
         totalLabs = await this.prisma.laboratory.count();
      } else if (user.role === 'PTJ_ADMIN' && !targetLabId) {
         // Global PTJ Admin View for their faculty
         totalLabs = authorizedLabIds.length;
      } else {
         // Single Lab View / Filtering active
         const resolvedLabId = targetLabId || (authorizedLabIds.length > 0 ? authorizedLabIds[0] : null);
         if (resolvedLabId) {
            const lab = await this.prisma.laboratory.findUnique({
               where: { lab_id: resolvedLabId },
            });
            if (lab) {
               activeLabName = lab.lab_name;
               activeLabLocation = lab.location;
            }
         }

         const pendingWhere: any = { status: BookingStatus.PENDING };
         if (isLabAdmin) {
            pendingWhere.equipment = {
               lab_id: { in: activeLabIds },
               pic_email: { contains: userEmail, mode: 'insensitive' },
            };
         } else if (activeLabIds.length > 0) {
            pendingWhere.equipment = { lab_id: { in: activeLabIds } };
         }
         pendingBookings = await this.prisma.booking.count({ where: pendingWhere });

         // Pending result uploads = COMPLETED bookings that do not have a test result uploaded yet
         const pendingResultWhere: any = {
            status: BookingStatus.COMPLETED,
            result: null,
         };
         if (isLabAdmin) {
            pendingResultWhere.equipment = {
               lab_id: { in: activeLabIds },
               pic_email: { contains: userEmail, mode: 'insensitive' },
            };
         } else if (activeLabIds.length > 0) {
            pendingResultWhere.equipment = { lab_id: { in: activeLabIds } };
         }
         pendingResultUploads = await this.prisma.booking.count({ where: pendingResultWhere });
      }

      // 3. Compute Chart: Laboratory Equipment Usage & Revenue (both Weekly & Monthly)
      const now = new Date();
      const currentYear = now.getFullYear();

      // --- Monthly Calculations ---
      const monthlyLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const monthlyUsage = Array(12).fill(0);
      let monthlyRevenueCredit = Array(12).fill(0);
      let monthlyRevenueCash = Array(12).fill(0);

      const startOfYear = new Date(currentYear, 0, 1);
      const endOfYear = new Date(currentYear, 11, 31, 23, 59, 59, 999);

      const monthlyBookings = await this.prisma.booking.findMany({
         where: {
            equipment: activeLabIds.length > 0 ? { lab_id: { in: activeLabIds } } : undefined,
            start_time: { gte: startOfYear, lte: endOfYear },
            status: { in: [BookingStatus.APPROVED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW] },
         },
         select: {
            start_time: true,
            end_time: true,
            cost: true,
            status: true,
            booking_method: true,
         },
      });

      monthlyBookings.forEach((b) => {
         const m = b.start_time.getMonth(); // 0 to 11
         if (b.status === BookingStatus.COMPLETED) {
            const startMs = new Date(b.start_time).getTime();
            const endMs = new Date(b.end_time).getTime();
            const durationHours =
               !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs
                  ? (endMs - startMs) / (1000 * 60 * 60)
                  : 0;
            monthlyUsage[m] += durationHours;
         }
         if (b.booking_method === 'CREDIT') {
            monthlyRevenueCredit[m] += Number(b.cost);
         } else {
            monthlyRevenueCash[m] += Number(b.cost);
         }
      });

      // Round monthly usage hours to 1 decimal place
      for (let i = 0; i < 12; i++) {
         monthlyUsage[i] = Math.round(monthlyUsage[i] * 10) / 10;
      }

      // --- Weekly Calculations (Mon - Sun of Current Week) ---
      const weeklyLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const weeklyUsage = Array(7).fill(0);
      let weeklyRevenueCredit = Array(7).fill(0);
      let weeklyRevenueCash = Array(7).fill(0);

      const currentDay = now.getDay(); // 0 is Sunday, 1 is Monday...
      const distanceToMonday = currentDay === 0 ? -6 : 1 - currentDay;

      const monday = new Date(now);
      monday.setDate(now.getDate() + distanceToMonday);
      monday.setHours(0, 0, 0, 0);

      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);

      const weeklyBookings = await this.prisma.booking.findMany({
         where: {
            equipment: activeLabIds.length > 0 ? { lab_id: { in: activeLabIds } } : undefined,
            start_time: { gte: monday, lte: sunday },
            status: { in: [BookingStatus.APPROVED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW] },
         },
         select: {
            start_time: true,
            end_time: true,
            cost: true,
            status: true,
            booking_method: true,
         },
      });

      weeklyBookings.forEach((b) => {
         // getDay(): 0 is Sunday, 1 is Monday... 6 is Saturday
         // Map to: Monday=0, Tuesday=1 ... Sunday=6
         const dayIndex = (b.start_time.getDay() + 6) % 7;
         if (b.status === BookingStatus.COMPLETED) {
            const startMs = new Date(b.start_time).getTime();
            const endMs = new Date(b.end_time).getTime();
            const durationHours =
               !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs
                  ? (endMs - startMs) / (1000 * 60 * 60)
                  : 0;
            weeklyUsage[dayIndex] += durationHours;
         }
         if (b.booking_method === 'CREDIT') {
            weeklyRevenueCredit[dayIndex] += Number(b.cost);
         } else {
            weeklyRevenueCash[dayIndex] += Number(b.cost);
         }
      });

      // Round weekly usage hours to 1 decimal place
      for (let i = 0; i < 7; i++) {
         weeklyUsage[i] = Math.round(weeklyUsage[i] * 10) / 10;
      }

      // Round revenues to 2 decimals
      monthlyRevenueCredit = monthlyRevenueCredit.map((r) => Math.round(r * 100) / 100);
      monthlyRevenueCash = monthlyRevenueCash.map((r) => Math.round(r * 100) / 100);
      weeklyRevenueCredit = weeklyRevenueCredit.map((r) => Math.round(r * 100) / 100);
      weeklyRevenueCash = weeklyRevenueCash.map((r) => Math.round(r * 100) / 100);

      // 4. Compute User Type Distribution (Strictly DB data)
      const userDistribution = {
         undergraduate: 0,
         postgraduateCoursework: 0,
         postgraduateResearch: 0,
         staff: 0,
         external: 0,
      };

      // 4. Compute User Type Distribution (Strictly DB data, Weekly & Monthly)
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

      const userTypeDistribution = {
         weekly: await this.getUserDistribution(activeLabIds, monday, sunday),
         monthly: await this.getUserDistribution(activeLabIds, startOfMonth, endOfMonth),
      };

      // 5. Compute Equipment Health Breakdown (Strictly DB data)
      const healthFilter: any = {};
      if (activeLabIds.length > 0) {
         healthFilter.lab_id = { in: activeLabIds };
      }

      const activeEquipCount = await this.prisma.equipment.count({
         where: { ...healthFilter, status: EquipmentStatus.ACTIVE },
      });
      const maintenanceEquipCount = await this.prisma.equipment.count({
         where: { ...healthFilter, status: EquipmentStatus.MAINTENANCE },
      });
      const calibrationEquipCount = await this.prisma.equipment.count({
         where: { ...healthFilter, status: EquipmentStatus.CALIBRATION },
      });
      const breakdownEquipCount = await this.prisma.equipment.count({
         where: { ...healthFilter, status: EquipmentStatus.IN_BREAKDOWN },
      });

      const equipmentHealth = {
         active: activeEquipCount,
         maintenance: maintenanceEquipCount,
         calibration: calibrationEquipCount,
         breakdown: breakdownEquipCount,
      };

      // 6. Dynamic metrics based on actual DB records
      // Pending credit top-up / subsidy applications awaiting review:
      // For Super Admin: count stage reviews that are PENDING and assigned to them or stage 3 pending
      // For other roles: count pending reviews assigned to user
      let pendingCreditCount = 0;
      if (user.role === 'SUPER_ADMIN') {
         pendingCreditCount = await this.prisma.creditApplicationStageReview.count({
            where: {
               status: 'PENDING',
               credit_application: { status: 'PENDING' },
               OR: [
                  { assigned_approver_id: user.user_id },
                  { assigned_approver_id: null, stage_order: 3 },
               ],
            },
         });
      } else {
         pendingCreditCount = await this.prisma.creditApplicationStageReview.count({
            where: {
               status: 'PENDING',
               credit_application: { status: 'PENDING' },
               assigned_approver_id: user.user_id,
            },
         });
      }

      return {
         metrics: {
            totalLabs,
            pendingCreditApplications: pendingCreditCount,
            pendingBookings,
            pendingResultUploads,
            labName: activeLabName,
            location: activeLabLocation,
         },
         charts: {
            equipmentUsage: {
               monthly: { labels: monthlyLabels, data: monthlyUsage },
               weekly: { labels: weeklyLabels, data: weeklyUsage },
            },
            revenueGeneration: {
               monthly: {
                  credit: { labels: monthlyLabels, data: monthlyRevenueCredit },
                  revenue: { labels: monthlyLabels, data: monthlyRevenueCash },
                  payment_proof: { labels: monthlyLabels, data: monthlyRevenueCash },
               },
               weekly: {
                  credit: { labels: weeklyLabels, data: weeklyRevenueCredit },
                  revenue: { labels: weeklyLabels, data: weeklyRevenueCash },
                  payment_proof: { labels: weeklyLabels, data: weeklyRevenueCash },
               },
            },
            userTypeDistribution,
            equipmentHealth,
         },
      };
   }

   private async getUserDistribution(activeLabIds: string[], startDate?: Date, endDate?: Date) {
      const distribution = {
         undergraduate: 0,
         postgraduateCoursework: 0,
         postgraduateResearch: 0,
         staff: 0,
         external: 0,
      };

      if (activeLabIds.length === 0 && !startDate && !endDate) {
         // Global distribution of all users in the system
         const users = await this.prisma.user.findMany({
            select: {
               role: {
                  select: {
                     role_name: true,
                  },
               },
            },
         });

         users.forEach((u) => {
            const role = u.role?.role_name;
            if (role === 'UG_STUDENT') distribution.undergraduate += 1;
            else if (role === 'PG_COURSEWORK_STUDENT') distribution.postgraduateCoursework += 1;
            else if (role === 'PG_RESEARCH_STUDENT') distribution.postgraduateResearch += 1;
            else if (role === 'STAFF') distribution.staff += 1;
            else if (role === 'EXTERNAL_USER') distribution.external += 1;
         });

         const total = Object.values(distribution).reduce((a, b) => a + b, 0);
         return { total, breakdown: distribution };
      }

      // Filtered by bookings in a date range or lab
      const whereClause: any = {
         status: BookingStatus.COMPLETED,
      };
      if (activeLabIds.length > 0) {
         whereClause.equipment = { lab_id: { in: activeLabIds } };
      }
      if (startDate || endDate) {
         whereClause.start_time = {};
         if (startDate) whereClause.start_time.gte = startDate;
         if (endDate) whereClause.start_time.lte = endDate;
      }

      const bookingsWithUsers = await this.prisma.booking.findMany({
         where: whereClause,
         select: {
            user: {
               select: {
                  role: {
                     select: {
                        role_name: true,
                     },
                  },
               },
            },
         },
         distinct: ['user_id'],
      });

      bookingsWithUsers.forEach((b) => {
         const role = b.user?.role?.role_name;
         if (role === 'UG_STUDENT') distribution.undergraduate += 1;
         else if (role === 'PG_COURSEWORK_STUDENT') distribution.postgraduateCoursework += 1;
         else if (role === 'PG_RESEARCH_STUDENT') distribution.postgraduateResearch += 1;
         else if (role === 'STAFF') distribution.staff += 1;
         else if (role === 'EXTERNAL_USER') distribution.external += 1;
      });

      const total = Object.values(distribution).reduce((a, b) => a + b, 0);
      return {
         total,
         breakdown: distribution,
      };
   }

   private getEmptyStats() {
      return {
         metrics: {
            totalLabs: 0,
            pendingCreditApplications: 0,
            pendingBookings: 0,
            pendingResultUploads: 0,
            labName: '',
            location: '',
         },
         charts: {
            equipmentUsage: {
               monthly: { labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], data: Array(12).fill(0) },
               weekly: { labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], data: Array(7).fill(0) },
            },
            revenueGeneration: {
               monthly: {
                  credit: { labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], data: Array(12).fill(0) },
                  revenue: { labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], data: Array(12).fill(0) },
                  payment_proof: { labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], data: Array(12).fill(0) },
               },
               weekly: {
                  credit: { labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], data: Array(7).fill(0) },
                  revenue: { labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], data: Array(7).fill(0) },
                  payment_proof: { labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], data: Array(7).fill(0) },
               },
            },
            userTypeDistribution: {
               weekly: {
                  total: 0,
                  breakdown: {
                     undergraduate: 0,
                     postgraduateCoursework: 0,
                     postgraduateResearch: 0,
                     staff: 0,
                     external: 0,
                  },
               },
               monthly: {
                  total: 0,
                  breakdown: {
                     undergraduate: 0,
                     postgraduateCoursework: 0,
                     postgraduateResearch: 0,
                     staff: 0,
                     external: 0,
                  },
               },
            },
            equipmentHealth: {
               active: 0,
               maintenance: 0,
               calibration: 0,
               breakdown: 0,
            },
         },
      };
   }
}

