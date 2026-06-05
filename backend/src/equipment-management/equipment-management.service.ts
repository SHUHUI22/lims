import { EquipmentStatus, Prisma } from '@prisma/client';
import {
   BadRequestException,
   ForbiddenException,
   Injectable,
   NotFoundException,
} from '@nestjs/common';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import * as QRCode from 'qrcode';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEquipmentDto } from './dto/create-equipment.dto';

type EquipmentListUser = {
   user_id: string;
   role: string;
};

type EquipmentDeleteUser = EquipmentListUser;

@Injectable()
export class EquipmentManagementService {
   constructor(private prisma: PrismaService) {}

   private normalizeText(value?: string | null) {
      return value?.trim() ?? '';
   }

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
         item_description: equipment.description,
         image_url: equipment.image_url,
         qr_url: equipment.qr_url,
         lab_id: equipment.lab.lab_id,
         lab_name: equipment.lab.lab_name,
         lab_location: equipment.lab.location,
      };
   }

   // Helper method to create QR code file for an equipment
   private async createQrCodeFile(equipmentId: string) {
      const qrDirectory = join(process.cwd(), 'uploads', 'equipment', 'qrs');
      mkdirSync(qrDirectory, { recursive: true });

      const fileName = `${equipmentId}.png`;
      const filePath = join(qrDirectory, fileName);
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
      const qrContent = `${frontendUrl}/equipment-management/${equipmentId}?v=${Date.now()}`;
      await QRCode.toFile(filePath, qrContent, {
         width: 320,
         margin: 1,
      });

      return `/uploads/equipment/qrs/${fileName}`;
   }

   private removeStoredFile(fileUrl?: string | null) {
      if (!fileUrl) {
         return;
      }

      const relativePath = fileUrl.startsWith('/') ? fileUrl.slice(1) : fileUrl;
      const absolutePath = join(process.cwd(), relativePath);

      if (existsSync(absolutePath)) {
         rmSync(absolutePath, { force: true });
      }
   }

   private async resolveLaboratory(user: EquipmentListUser, labLocation: string) {
      const normalized = this.normalizeText(labLocation);

      if (!normalized) {
         throw new BadRequestException({ code: 'lab_location_required' });
      }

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
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }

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
         },
         orderBy: {
            equipment_name: 'asc',
         },
      });

      return equipments.map((equipment) => this.mapEquipment(equipment));
   }

   async getEquipmentById(user: EquipmentListUser, equipmentId: string) {
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }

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

      return {
         code: 'equipment_found',
         equipment: this.mapEquipment(equipment),
      };
   }

   async createEquipment(user: EquipmentListUser, body: CreateEquipmentDto, image?: any) {
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      const lab = await this.resolveLaboratory(user, body.lab_location);

      const imageUrl = image ? `/uploads/equipment/${image.filename}` : null;

      let picEmail: string | null = null;
      const normalizedPicName = this.normalizeText(body.responsible_staff);
      if (normalizedPicName) {
         const names = normalizedPicName.split(',').map((n) => n.trim()).filter(Boolean);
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
            tag_number: this.normalizeText(body.tag_number),
            category: this.normalizeText(body.category),
            equipment_name: this.normalizeText(body.equipment_name),
            status: body.status ?? EquipmentStatus.ACTIVE,
            purchase_date: body.purchase_date ? new Date(body.purchase_date) : null,
            purchase_value: body.purchase_value ? new Prisma.Decimal(body.purchase_value) : null,
            serial_number: this.normalizeText(body.serial_number) || null,
            description: this.normalizeText(body.item_description) || null,
            rate_per_hour_internal: body.rate_hour_internal
               ? new Prisma.Decimal(body.rate_hour_internal)
               : null,
            rate_per_hour_external: body.rate_hour_external
               ? new Prisma.Decimal(body.rate_hour_external)
               : null,
            max_hours_per_booking: body.max_hours_slot
               ? Number.parseInt(body.max_hours_slot, 10)
               : null,
            pic_name: normalizedPicName || null,
            pic_email: picEmail,
            image_url: imageUrl,
            qr_url: null,
         },
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
               },
            },
         },
      });

      const qrUrl = await this.createQrCodeFile(equipment.equipment_id);

      const equipmentWithQr = await this.prisma.equipment.update({
         where: {
            equipment_id: equipment.equipment_id,
         },
         data: {
            qr_url: qrUrl,
         },
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
               },
            },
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
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }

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
      const nextImageUrl = image
         ? `/uploads/equipment/${image.filename}`
         : existingEquipment.image_url;

      let picEmail: string | null = null;
      const normalizedPicName = this.normalizeText(body.responsible_staff);
      if (normalizedPicName) {
         const names = normalizedPicName.split(',').map((n) => n.trim()).filter(Boolean);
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

      const updatedEquipment = await this.prisma.equipment.update({
         where: { equipment_id: equipmentId },
         data: {
            lab_id: lab.lab_id,
            tag_number: this.normalizeText(body.tag_number),
            category: this.normalizeText(body.category),
            equipment_name: this.normalizeText(body.equipment_name),
            status: body.status ?? EquipmentStatus.ACTIVE,
            purchase_date: body.purchase_date ? new Date(body.purchase_date) : null,
            purchase_value: body.purchase_value ? new Prisma.Decimal(body.purchase_value) : null,
            serial_number: this.normalizeText(body.serial_number) || null,
            description: this.normalizeText(body.item_description) || null,
            rate_per_hour_internal: body.rate_hour_internal
               ? new Prisma.Decimal(body.rate_hour_internal)
               : null,
            rate_per_hour_external: body.rate_hour_external
               ? new Prisma.Decimal(body.rate_hour_external)
               : null,
            max_hours_per_booking: body.max_hours_slot
               ? Number.parseInt(body.max_hours_slot, 10)
               : null,
            pic_name: normalizedPicName || null,
            pic_email: picEmail,
            image_url: nextImageUrl,
         },
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
               },
            },
         },
      });

      if (image && existingEquipment.image_url) {
         this.removeStoredFile(existingEquipment.image_url);
      }

      return {
         code: 'equipment_updated',
         equipment: this.mapEquipment(updatedEquipment),
      };
   }

   async regenerateEquipmentQr(user: EquipmentListUser, equipmentId: string) {
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }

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

      this.removeStoredFile(equipment.qr_url);

      const qrUrl = await this.createQrCodeFile(equipment.equipment_id);

      const updatedEquipment = await this.prisma.equipment.update({
         where: { equipment_id: equipmentId },
         data: { qr_url: qrUrl },
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
               },
            },
         },
      });

      return {
         code: 'equipment_qr_regenerated',
         equipment: this.mapEquipment(updatedEquipment),
      };
   }

   async deleteEquipment(user: EquipmentDeleteUser, equipmentId: string) {
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }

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

      this.removeStoredFile(equipment.image_url);
      this.removeStoredFile(equipment.qr_url);

      await this.prisma.equipment.delete({
         where: { equipment_id: equipmentId },
      });

      return {
         code: 'equipment_deleted',
      };
   }
}
