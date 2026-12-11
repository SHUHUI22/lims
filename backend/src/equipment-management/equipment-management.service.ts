import { EquipmentStatus, Prisma } from '@prisma/client';
import {
   ForbiddenException,
   Injectable,
   NotFoundException,
   BadRequestException,
} from '@nestjs/common';
import * as QRCode from 'qrcode';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEquipmentDto } from './dto/create-equipment.dto';
import { StorageService } from '../storage/storage.service';

type EquipmentListUser = {
   user_id: string;
   role: string;
};

type EquipmentDeleteUser = EquipmentListUser;

@Injectable()
export class EquipmentManagementService {
   constructor(
      private prisma: PrismaService,
      private storageService: StorageService,
   ) {}

   private mapEquipment(equipment: any) {
      return {
         equipment_id: equipment.equipment_id,
         equipment_name: equipment.equipment_name,
         tag_number: equipment.tag_number,
         category: equipment.category,
         pic_name: equipment.pic_name,
         status: equipment.status,
         purchase_date: equipment.purchase_date,
         purchase_value: equipment.purchase_value,
         serial_number: equipment.serial_number,
         max_hours_slot: equipment.max_hours_per_booking,
         rate_hour_internal: equipment.rate_per_hour_internal,
         rate_hour_external: equipment.rate_per_hour_external,
         charging_type: equipment.charging_type,
         max_samples_per_day: equipment.max_samples_per_day,
         avg_duration_per_sample: equipment.avg_duration_per_sample,
         rate_sample_internal: equipment.rate_per_sample_internal,
         rate_sample_external: equipment.rate_per_sample_external,
         item_description: equipment.description,
         image_url: equipment.image_url,
         qr_url: equipment.qr_url,
         lab_id: equipment.lab.lab_id,
         lab_name: equipment.lab.lab_name,
         lab_location: equipment.lab.location,
         processing_slots: equipment.processing_slots?.map((ps: any) => ({
            slot_id: ps.slot_id,
            start_time: ps.start_time,
            end_time: ps.end_time,
            max_sample_capacity: ps.max_sample_capacity,
         })) || [],
      };
   }

   // Helper method to create QR code file for an equipment
   private async createQrCodeFile(equipmentId: string, qrToken: string) {
      const fileName = `${equipmentId}.png`;
      const rawUrls = process.env.FRONTEND_URL || 'http://localhost:5173';
      const frontendUrl = rawUrls.split(',')[0].trim();
      const qrContent = `${frontendUrl}/scan-check-in/${equipmentId}?token=${qrToken}`;
      const buffer = await QRCode.toBuffer(qrContent, {
         width: 320,
         margin: 1,
      });

      return this.storageService.uploadBuffer(buffer, `uploads/equipment/qrs/${fileName}`);
   }

   // Checks a per-sample equipment's processing slots, which the form sends as a JSON list, before anything is saved:
   // at least one slot, each with a start, an end and a whole-number capacity of 1 or more,
   // and a total capacity no larger than the samples per day. Other charging types have no slots.
   private parseProcessingSlots(body: CreateEquipmentDto) {
      if (body.charging_type !== 'SAMPLE') return undefined;

      let raw: unknown;
      try {
         raw = JSON.parse(body.processing_slots ?? '');
      } catch {
         raw = null;
      }
      if (!Array.isArray(raw) || raw.length === 0) {
         throw new BadRequestException({ code: 'invalid_processing_slots' });
      }

      const slots = raw.map(
         (slot: { start_time?: unknown; end_time?: unknown; max_sample_capacity?: unknown }) => {
            const capacity = Number(slot.max_sample_capacity);
            if (
               typeof slot.start_time !== 'string' ||
               !slot.start_time.trim() ||
               typeof slot.end_time !== 'string' ||
               !slot.end_time.trim() ||
               !Number.isInteger(capacity) ||
               capacity < 1
            ) {
               throw new BadRequestException({ code: 'invalid_processing_slots' });
            }
            return {
               start_time: slot.start_time,
               end_time: slot.end_time,
               max_sample_capacity: capacity,
            };
         }
      );

      const totalCapacity = slots.reduce((sum, slot) => sum + slot.max_sample_capacity, 0);
      if (totalCapacity > Number(body.max_samples_per_day)) {
         throw new BadRequestException({ code: 'slot_capacity_exceeds_daily_max' });
      }
      return slots;
   }

   private async resolveLaboratory(user: EquipmentListUser, labLocation: string) {
      // CreateEquipmentDto has already trimmed lab_location and rejected an empty one
      const normalized = labLocation;

      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
         normalized
      );
      const orConditions: Prisma.LaboratoryWhereInput[] = [
         { lab_name: { equals: normalized, mode: 'insensitive' } },
         { location: { equals: normalized, mode: 'insensitive' } },
      ];
      if (isUuid) {
         orConditions.push({ lab_id: normalized });
      }

      const lab = await this.prisma.laboratory.findFirst({
         where:
            user.role === 'SUPER_ADMIN'
               ? {
                    OR: orConditions,
                 }
               : {
                    OR: orConditions,
                    lab_admins: {
                       some: {
                          user_id: user.user_id,
                       },
                    },
                 },
      });

      if (!lab) {
         throw new NotFoundException({ code: 'lab_not_found' });
      }

      return lab;
   }

   async listEquipments(user: EquipmentListUser) {
      const where =
         user.role === 'SUPER_ADMIN'
            ? {}
            : {
                 lab: {
                    lab_admins: {
                       some: {
                          user_id: user.user_id,
                       },
                    },
                 },
              };

      const equipments = await this.prisma.equipment.findMany({
         where,
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
               },
            },
            processing_slots: true,
         },
         orderBy: {
            equipment_name: 'asc',
         },
      });

      return equipments.map((equipment) => this.mapEquipment(equipment));
   }

   async getEquipmentById(user: EquipmentListUser, equipmentId: string) {
      const equipment = await this.prisma.equipment.findUnique({
         where: { equipment_id: equipmentId },
         include: {
            lab: {
               include: {
                  lab_admins: {
                     select: {
                        user_id: true,
                     },
                  },
               },
            },
            processing_slots: true,
         },
      });

      if (!equipment) {
         throw new NotFoundException({ code: 'no_equipment_found' });
      }

      if (
         user.role !== 'SUPER_ADMIN' &&
         !equipment.lab.lab_admins.some((admin) => admin.user_id === user.user_id)
      ) {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      return {
         code: 'equipment_found',
         equipment: this.mapEquipment(equipment),
      };
   }

   async createEquipment(user: EquipmentListUser, body: CreateEquipmentDto, image?: any) {
      const processingSlots = this.parseProcessingSlots(body);
      const lab = await this.resolveLaboratory(user, body.lab_location);

      const imageUrl = image ? `/uploads/equipment/${image.filename}` : null;

      let picEmail: string | null = null;
      const picName = body.responsible_staff;
      if (picName) {
         const names = picName.split(',').map((n) => n.trim()).filter(Boolean);
         const picEmails: string[] = [];
         for (const name of names) {
            const picUser = await this.prisma.user.findFirst({
               where: { full_name: { equals: name, mode: 'insensitive' } },
            });
            if (picUser) {
               picEmails.push(picUser.email);
            }
         }
         if (picEmails.length > 0) {
            picEmail = picEmails.join(', ');
         }
      }

      const equipment = await this.prisma.equipment.create({
         data: {
            lab_id: lab.lab_id,
            tag_number: body.tag_number,
            category: body.category,
            equipment_name: body.equipment_name,
            status: body.status ?? EquipmentStatus.ACTIVE,
            purchase_date: body.purchase_date ? new Date(body.purchase_date) : null,
            purchase_value: body.purchase_value ? new Prisma.Decimal(body.purchase_value) : null,
            serial_number: body.serial_number || null,
            description: body.item_description || null,
            charging_type: body.charging_type ?? 'TIME',
            rate_per_hour_internal: (body.charging_type !== 'SAMPLE' && body.rate_hour_internal)
               ? new Prisma.Decimal(body.rate_hour_internal)
               : null,
            rate_per_hour_external: (body.charging_type !== 'SAMPLE' && body.rate_hour_external)
               ? new Prisma.Decimal(body.rate_hour_external)
               : null,
            max_hours_per_booking: (body.charging_type !== 'SAMPLE' && body.max_hours_slot)
               ? Number.parseInt(body.max_hours_slot, 10)
               : null,
            max_samples_per_day: (body.charging_type === 'SAMPLE' && body.max_samples_per_day)
               ? Number.parseInt(body.max_samples_per_day, 10)
               : null,
            avg_duration_per_sample: (body.charging_type === 'SAMPLE' && body.avg_duration_per_sample)
               ? new Prisma.Decimal(body.avg_duration_per_sample)
               : null,
            rate_per_sample_internal: (body.charging_type === 'SAMPLE' && body.rate_sample_internal)
               ? new Prisma.Decimal(body.rate_sample_internal)
               : null,
            rate_per_sample_external: (body.charging_type === 'SAMPLE' && body.rate_sample_external)
               ? new Prisma.Decimal(body.rate_sample_external)
               : null,
            pic_name: picName || null,
            pic_email: picEmail,
            image_url: imageUrl,
            qr_url: null,
            processing_slots: processingSlots ? { create: processingSlots } : undefined,
         },
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
               },
            },
            processing_slots: true,
         },
      });

      const qrToken = randomUUID();
      const qrUrl = await this.createQrCodeFile(equipment.equipment_id, qrToken);

      const equipmentWithQr = await this.prisma.equipment.update({
         where: {
            equipment_id: equipment.equipment_id,
         },
         data: {
            qr_url: qrUrl,
            qr_token: qrToken,
         },
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
               },
            },
            processing_slots: true,
         },
      });

      return {
         code: 'equipment_created',
         equipment: this.mapEquipment(equipmentWithQr),
      };
   }

   async updateEquipment(
      user: EquipmentListUser,
      equipmentId: string,
      body: CreateEquipmentDto,
      image?: any
   ) {
      const processingSlots = this.parseProcessingSlots(body);
      const existingEquipment = await this.prisma.equipment.findUnique({
         where: { equipment_id: equipmentId },
         include: {
            lab: {
               include: {
                  lab_admins: {
                     select: { user_id: true },
                  },
               },
            },
         },
      });

      if (!existingEquipment) {
         throw new NotFoundException({ code: 'no_equipment_found' });
      }

      if (
         user.role !== 'SUPER_ADMIN' &&
         !existingEquipment.lab.lab_admins.some((admin) => admin.user_id === user.user_id)
      ) {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      const lab = await this.resolveLaboratory(user, body.lab_location);
      const removeImage = !image && body.remove_image === 'true';
      const nextImageUrl = image
         ? `/uploads/equipment/${image.filename}`
         : removeImage
           ? null
           : existingEquipment.image_url;

      let picEmail: string | null = null;
      const picName = body.responsible_staff;
      if (picName) {
         const names = picName.split(',').map((n) => n.trim()).filter(Boolean);
         const picEmails: string[] = [];
         for (const name of names) {
            const picUser = await this.prisma.user.findFirst({
               where: { full_name: { equals: name, mode: 'insensitive' } },
            });
            if (picUser) {
               picEmails.push(picUser.email);
            }
         }
         if (picEmails.length > 0) {
            picEmail = picEmails.join(', ');
         }
      }

      // Delete existing processing slots first
      await this.prisma.equipmentProcessingSlot.deleteMany({
         where: { equipment_id: equipmentId },
      });

      const updatedEquipment = await this.prisma.equipment.update({
         where: { equipment_id: equipmentId },
         data: {
            lab_id: lab.lab_id,
            tag_number: body.tag_number,
            category: body.category,
            equipment_name: body.equipment_name,
            status: body.status ?? EquipmentStatus.ACTIVE,
            purchase_date: body.purchase_date ? new Date(body.purchase_date) : null,
            purchase_value: body.purchase_value ? new Prisma.Decimal(body.purchase_value) : null,
            serial_number: body.serial_number || null,
            description: body.item_description || null,
            charging_type: body.charging_type ?? 'TIME',
            rate_per_hour_internal: (body.charging_type !== 'SAMPLE' && body.rate_hour_internal)
               ? new Prisma.Decimal(body.rate_hour_internal)
               : null,
            rate_per_hour_external: (body.charging_type !== 'SAMPLE' && body.rate_hour_external)
               ? new Prisma.Decimal(body.rate_hour_external)
               : null,
            max_hours_per_booking: (body.charging_type !== 'SAMPLE' && body.max_hours_slot)
               ? Number.parseInt(body.max_hours_slot, 10)
               : null,
            max_samples_per_day: (body.charging_type === 'SAMPLE' && body.max_samples_per_day)
               ? Number.parseInt(body.max_samples_per_day, 10)
               : null,
            avg_duration_per_sample: (body.charging_type === 'SAMPLE' && body.avg_duration_per_sample)
               ? new Prisma.Decimal(body.avg_duration_per_sample)
               : null,
            rate_per_sample_internal: (body.charging_type === 'SAMPLE' && body.rate_sample_internal)
               ? new Prisma.Decimal(body.rate_sample_internal)
               : null,
            rate_per_sample_external: (body.charging_type === 'SAMPLE' && body.rate_sample_external)
               ? new Prisma.Decimal(body.rate_sample_external)
               : null,
            pic_name: picName || null,
            pic_email: picEmail,
            image_url: nextImageUrl,
            processing_slots: processingSlots ? { create: processingSlots } : undefined,
         },
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
               },
            },
            processing_slots: true,
         },
      });

      if ((image || removeImage) && existingEquipment.image_url) {
         this.storageService.deleteFile(existingEquipment.image_url);
      }

      return {
         code: 'equipment_updated',
         equipment: this.mapEquipment(updatedEquipment),
      };
   }

   async regenerateEquipmentQr(user: EquipmentListUser, equipmentId: string) {
      const equipment = await this.prisma.equipment.findUnique({
         where: { equipment_id: equipmentId },
         include: {
            lab: {
               include: {
                  lab_admins: {
                     select: {
                        user_id: true,
                     },
                  },
               },
            },
         },
      });

      if (!equipment) {
         throw new NotFoundException({ code: 'no_equipment_found' });
      }

      if (
         user.role !== 'SUPER_ADMIN' &&
         !equipment.lab.lab_admins.some((admin) => admin.user_id === user.user_id)
      ) {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      this.storageService.deleteFile(equipment.qr_url);

      const qrToken = randomUUID();
      const qrUrl = await this.createQrCodeFile(equipment.equipment_id, qrToken);

      const updatedEquipment = await this.prisma.equipment.update({
         where: { equipment_id: equipmentId },
         data: { 
            qr_url: qrUrl,
            qr_token: qrToken,
         },
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
               },
            },
            processing_slots: true,
         },
      });

      return {
         code: 'equipment_qr_regenerated',
         equipment: this.mapEquipment(updatedEquipment),
      };
   }

   async deleteEquipment(user: EquipmentDeleteUser, equipmentId: string) {
      const equipment = await this.prisma.equipment.findUnique({
         where: { equipment_id: equipmentId },
         include: {
            lab: {
               include: {
                  lab_admins: {
                     select: {
                        user_id: true,
                     },
                  },
               },
            },
         },
      });

      if (!equipment) {
         throw new NotFoundException({ code: 'no_equipment_found' });
      }

      if (
         user.role !== 'SUPER_ADMIN' &&
         !equipment.lab.lab_admins.some((admin) => admin.user_id === user.user_id)
      ) {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      this.storageService.deleteFile(equipment.image_url);
      this.storageService.deleteFile(equipment.qr_url);

      await this.prisma.equipment.delete({
         where: { equipment_id: equipmentId },
      });

      return {
         code: 'equipment_deleted',
      };
   }
}
