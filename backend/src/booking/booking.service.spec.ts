import { Test, TestingModule } from '@nestjs/testing';
import { BookingService } from './booking.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { StorageService } from '../storage/storage.service';
import { BookingStatus, BookingMethod, CreditApplicationStatus, CreditTransactionType, Prisma } from '@prisma/client';

describe('BookingService - Credit Expiration & Hold Unit Tests', () => {
   let service: BookingService;
   let prisma: any;

   const mockPrisma = {
      booking: {
         findMany: jest.fn(),
         update: jest.fn(),
      },
      creditApplication: {
         findMany: jest.fn(),
         findFirst: jest.fn(),
      },
      creditBalance: {
         findUnique: jest.fn(),
         update: jest.fn(),
         create: jest.fn(),
      },
      creditTransaction: {
         create: jest.fn(),
         findFirst: jest.fn(),
         deleteMany: jest.fn(),
      },
      equipmentUsageLog: {
         findFirst: jest.fn(),
         create: jest.fn(),
         deleteMany: jest.fn(),
      },
   };

   const mockNotification = {
      createNotification: jest.fn(),
      createBookingNotification: jest.fn(),
      createResultNotification: jest.fn(),
      dispatchNotification: jest.fn(),
   };

   const mockStorage = {
      uploadFile: jest.fn(),
   };

   beforeEach(async () => {
      jest.clearAllMocks();
      const module: TestingModule = await Test.createTestingModule({
         providers: [
            BookingService,
            { provide: PrismaService, useValue: mockPrisma },
            { provide: NotificationService, useValue: mockNotification },
            { provide: StorageService, useValue: mockStorage },
         ],
      }).compile();

      service = module.get<BookingService>(BookingService);
      prisma = module.get<PrismaService>(PrismaService);
   });

   describe('Credit Expiry Handling', () => {
      it('should detect expired credit when valid_until is in the past, zero out balance, and log an EXPIRED transaction', async () => {
         const pastDate = new Date();
         pastDate.setDate(pastDate.getDate() - 5); // 5 days ago

         mockPrisma.booking.findMany.mockImplementation((args: any) => {
            if (args?.where?.status?.lt) return []; // stale bookings check
            if (args?.where?.status?.in) return []; // activeBookings
            if (args?.where?.status === BookingStatus.PENDING) return []; // pending bookings
            return [];
         });

         mockPrisma.creditApplication.findMany.mockResolvedValue([
            {
               credit_application_id: 'app-1',
               approved_amount: new Prisma.Decimal(50),
               requested_amount: new Prisma.Decimal(50),
               academic_period: { end_date: pastDate },
            },
         ]);

         mockPrisma.creditBalance.findUnique.mockResolvedValue({
            user_id: 'user-1',
            balance: new Prisma.Decimal(50),
            total_approved: new Prisma.Decimal(50),
            total_used: new Prisma.Decimal(0),
            valid_until: pastDate,
         });

         const details = await service.getUserCreditDetails('user-1');

         expect(details.is_expired).toBe(true);
         expect(details.remaining_credit).toBe(0);
         expect(details.available_credit).toBe(0);
         expect(details.expired_amount).toBe(50);

         // Verify that an EXPIRED transaction was created
         expect(mockPrisma.creditTransaction.create).toHaveBeenCalledWith(
            expect.objectContaining({
               data: expect.objectContaining({
                  user_id: 'user-1',
                  transaction_type: CreditTransactionType.EXPIRED,
                  amount: new Prisma.Decimal(50),
                  balance_after: new Prisma.Decimal(0),
               }),
            })
         );

         // Verify that balance was updated to 0
         expect(mockPrisma.creditBalance.update).toHaveBeenCalledWith(
            expect.objectContaining({
               where: { user_id: 'user-1' },
               data: expect.objectContaining({
                  balance: new Prisma.Decimal(0),
               }),
            })
         );
      });

      it('should NOT expire credit when valid_until is in the future, and correctly reserve credit on hold for pending bookings', async () => {
         const futureDate = new Date();
         futureDate.setDate(futureDate.getDate() + 30); // 30 days in future

         mockPrisma.booking.findMany.mockImplementation((args: any) => {
            if (args?.where?.status?.lt) return []; // stale bookings
            if (args?.where?.status?.in) return []; // activeBookings (no deductions yet)
            if (args?.where?.status === BookingStatus.PENDING) {
               // 1 pending booking costing RM 20
               return [{ cost: new Prisma.Decimal(20) }];
            }
            return [];
         });

         mockPrisma.creditApplication.findMany.mockResolvedValue([
            {
               credit_application_id: 'app-2',
               approved_amount: new Prisma.Decimal(50),
               requested_amount: new Prisma.Decimal(50),
               academic_period: { end_date: futureDate },
            },
         ]);

         mockPrisma.creditBalance.findUnique.mockResolvedValue({
            user_id: 'user-2',
            balance: new Prisma.Decimal(50),
            total_approved: new Prisma.Decimal(50),
            total_used: new Prisma.Decimal(0),
            valid_until: futureDate,
         });

         const details = await service.getUserCreditDetails('user-2');

         expect(details.is_expired).toBe(false);
         expect(details.remaining_credit).toBe(50);
         expect(details.pending_hold).toBe(20);
         expect(details.available_credit).toBe(30); // 50 - 20 = 30 available

         // Should NOT create any EXPIRED transaction
         expect(mockPrisma.creditTransaction.create).not.toHaveBeenCalled();
      });

      it('should return 0 available credit for expired user in getUserRemainingCredit', async () => {
         const pastDate = new Date();
         pastDate.setDate(pastDate.getDate() - 10);

         mockPrisma.booking.findMany.mockResolvedValue([]);
         mockPrisma.creditApplication.findMany.mockResolvedValue([
            {
               credit_application_id: 'app-3',
               approved_amount: new Prisma.Decimal(80),
               academic_period: { end_date: pastDate },
            },
         ]);
         mockPrisma.creditBalance.findUnique.mockResolvedValue({
            user_id: 'user-3',
            balance: new Prisma.Decimal(80),
            total_approved: new Prisma.Decimal(80),
            valid_until: pastDate,
         });

         const remaining = await (service as any).getUserRemainingCredit('user-3');
         expect(remaining).toBe(0);
      });
   });
});
