import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { NotificationService } from './notification.service';
import { PrismaService } from '../prisma/prisma.service';
import { MailerService } from '@nestjs-modules/mailer';

describe('NotificationService - Module 10: Notification Module', () => {
  let service: NotificationService;
  let mockPrisma: any;
  let mockMailer: any;

  const mockUser = {
    user_id: 'user-23004975',
    email: '23004975@siswa.um.edu.my',
    full_name: 'Student User',
  };

  beforeEach(async () => {
    mockPrisma = {
      notification: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
    };

    mockMailer = {
      sendMail: jest.fn().mockResolvedValue({ messageId: 'mock-mail-id' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: MailerService, useValue: mockMailer },
      ],
    }).compile();

    service = module.get<NotificationService>(NotificationService);
  });

  it('UT-10-001: Send in-app and email notifications when a system event or activity update occurs', async () => {
    const message = 'Your booking application for Autoclave (Booking ID: 9AF657CB ... ) has been rejected.';
    const notificationType = 'BOOKING';

    mockPrisma.notification.create.mockResolvedValue({
      notification_id: 'notif-001',
      user_id: mockUser.user_id,
      message,
      type: notificationType,
      is_read: false,
      created_at: new Date('2026-11-29T10:00:00Z'),
    });

    mockPrisma.user.findUnique.mockResolvedValue({
      email: mockUser.email,
      full_name: mockUser.full_name,
    });

    const result = await service.createNotification(mockUser.user_id, message, notificationType);

    // Verify in-app notification creation
    expect(mockPrisma.notification.create).toHaveBeenCalledWith({
      data: {
        user_id: mockUser.user_id,
        message,
        type: notificationType,
        is_read: false,
      },
    });
    expect(result.notification_id).toBe('notif-001');
    expect(result.is_read).toBe(false);

    // Verify email dispatch trigger
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
      where: { user_id: mockUser.user_id },
      select: { email: true, full_name: true },
    });
    expect(mockMailer.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: mockUser.email,
        subject: expect.stringContaining('LIMS Notification'),
        html: expect.stringContaining(message),
      }),
    );
  });

  it('UT-10-002: Retrieve and display notifications in reverse chronological order based on timestamp', async () => {
    const mockNotifications = [
      {
        notification_id: 'notif-3',
        user_id: mockUser.user_id,
        message: 'Notification 3',
        type: 'BOOKING',
        is_read: false,
        created_at: new Date('2026-11-29T11:15:00Z'),
      },
      {
        notification_id: 'notif-2',
        user_id: mockUser.user_id,
        message: 'Notification 2',
        type: 'BOOKING',
        is_read: true,
        created_at: new Date('2026-11-29T10:30:00Z'),
      },
      {
        notification_id: 'notif-1',
        user_id: mockUser.user_id,
        message: 'Notification 1',
        type: 'BOOKING',
        is_read: true,
        created_at: new Date('2026-11-29T09:00:00Z'),
      },
    ];

    mockPrisma.notification.findMany.mockResolvedValue(mockNotifications);

    const results = await service.getNotifications(mockUser.user_id);

    expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
      where: { user_id: mockUser.user_id },
      orderBy: { created_at: 'desc' },
    });
    expect(results).toHaveLength(3);
    expect(results[0].notification_id).toBe('notif-3');
    expect(results[1].notification_id).toBe('notif-2');
    expect(results[2].notification_id).toBe('notif-1');
    expect(new Date(results[0].created_at).getTime()).toBeGreaterThan(new Date(results[1].created_at).getTime());
    expect(new Date(results[1].created_at).getTime()).toBeGreaterThan(new Date(results[2].created_at).getTime());
  });

  it('UT-10-003: Mark a single notification as read', async () => {
    const notificationId = 'notif-001';
    mockPrisma.notification.findFirst.mockResolvedValue({
      notification_id: notificationId,
      user_id: mockUser.user_id,
      message: 'Your booking application for Autoclave (Booking ID: 9AF657CB ... ) has been rejected.',
      type: 'BOOKING',
      is_read: false,
    });

    mockPrisma.notification.update.mockResolvedValue({
      notification_id: notificationId,
      user_id: mockUser.user_id,
      is_read: true,
    });

    const result = await service.markAsRead(notificationId, mockUser.user_id);

    expect(mockPrisma.notification.findFirst).toHaveBeenCalledWith({
      where: { notification_id: notificationId, user_id: mockUser.user_id },
    });
    expect(mockPrisma.notification.update).toHaveBeenCalledWith({
      where: { notification_id: notificationId },
      data: { is_read: true },
    });
    expect(result.is_read).toBe(true);
  });

  it('UT-10-004: Mark all unread notifications as read', async () => {
    mockPrisma.notification.updateMany.mockResolvedValue({
      count: 3,
    });

    const result = await service.markAllAsRead(mockUser.user_id);

    expect(mockPrisma.notification.updateMany).toHaveBeenCalledWith({
      where: { user_id: mockUser.user_id, is_read: false },
      data: { is_read: true },
    });
    expect(result.count).toBe(3);
  });

  it('UT-10-005: Delete a single notification', async () => {
    const notificationId = 'notif-001';
    mockPrisma.notification.findFirst.mockResolvedValue({
      notification_id: notificationId,
      user_id: mockUser.user_id,
      message: 'Your booking application for Autoclave (Booking ID: 9AF657CB ... ) has been rejected.',
    });

    mockPrisma.notification.delete.mockResolvedValue({
      notification_id: notificationId,
    });

    const result = await service.deleteNotification(notificationId, mockUser.user_id);

    expect(mockPrisma.notification.findFirst).toHaveBeenCalledWith({
      where: { notification_id: notificationId, user_id: mockUser.user_id },
    });
    expect(mockPrisma.notification.delete).toHaveBeenCalledWith({
      where: { notification_id: notificationId },
    });
    expect(result.notification_id).toBe(notificationId);
  });

  it('UT-10-006: Clear all notifications', async () => {
    mockPrisma.deleteMany = mockPrisma.notification.deleteMany.mockResolvedValue({
      count: 3,
    });

    const result = await service.clearAll(mockUser.user_id);

    expect(mockPrisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { user_id: mockUser.user_id },
    });
    expect(result.count).toBe(3);
  });
});
