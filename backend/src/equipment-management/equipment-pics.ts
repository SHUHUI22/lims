// Shared helpers for an equipment's persons in charge (PIC), stored in the EquipmentPic table.
//
// One rule decides who handles an equipment's bookings, results and notices:
// its PICs, or every admin of its lab when it has no PIC (for example after its only PIC
// was taken off the lab), so a machine's bookings never get stuck.
import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Prisma include for an equipment's PICs with the details every page shows. */
export const PIC_INCLUDE = {
   include: { user: { select: { user_id: true, full_name: true, email: true } } },
} as const;

export type PicUser = { user_id: string; full_name: string; email: string };

/** The PICs of an equipment loaded with PIC_INCLUDE, as plain user details. */
export const mapPics = (pics?: { user: PicUser }[] | null): PicUser[] =>
   (pics ?? []).map((p) => p.user);

/**
 * Whether a lab admin of the equipment's lab handles it: they are a PIC, or it has no PIC.
 * Check that the user is an admin of the lab first.
 */
export const isEquipmentHandler = (pics: { user_id: string }[] | undefined, userId: string) =>
   !pics?.length || pics.some((p) => p.user_id === userId);

/**
 * Prisma filter for equipment this user handles: they are a PIC, or it has no PIC.
 * Combine it with the labs the user is an admin of.
 */
export const handledBy = (userId: string) => ({
   OR: [{ pics: { some: { user_id: userId } } }, { pics: { none: {} } }],
});

/** Who gets an equipment's notices: its PICs, or every admin of its lab when it has none. */
export const equipmentHandlerIds = async (
   prisma: PrismaService,
   equipment: { lab_id: string; pics?: { user_id: string }[] | null }
): Promise<string[]> => {
   const picIds = (equipment.pics ?? []).map((p) => p.user_id);
   if (picIds.length > 0) return picIds;
   const labAdmins = await prisma.labAdmin.findMany({
      where: { lab_id: equipment.lab_id },
      select: { user_id: true },
   });
   return labAdmins.map((la) => la.user_id);
};

/** The user ids the equipment form sends, as "id1,id2": trimmed, without blanks or repeats. */
export const parsePicUserIds = (raw?: string) => [
   ...new Set(
      (raw ?? '')
         .split(',')
         .map((id) => id.trim())
         .filter(Boolean)
   ),
];

type HandlerUser = { user_id: string; role: string };
// pics is required, so a caller cannot forget to load them (no pics would mean "no PIC: every admin")
type HandledEquipment = { lab_id: string; pics: { user_id: string }[] };

/**
 * Whether the user may view this equipment's bookings: the Super Admin, or any admin of
 * its lab (PIC or not). Acting on them needs handlesEquipment.
 */
export const canViewEquipmentBookings = async (
   prisma: PrismaService,
   user: HandlerUser,
   equipment: { lab_id: string }
): Promise<boolean> => {
   if (user.role === 'SUPER_ADMIN') return true;
   if (user.role !== 'LAB_ADMIN') return false;
   const labAdmin = await prisma.labAdmin.findFirst({
      where: { user_id: user.user_id, lab_id: equipment.lab_id },
   });
   return !!labAdmin;
};

/**
 * Whether the user may act on this equipment's bookings and results: the Super Admin,
 * or an admin of its lab who handles it (one of its PICs, or it has no PIC).
 */
export const handlesEquipment = async (
   prisma: PrismaService,
   user: HandlerUser,
   equipment: HandledEquipment
): Promise<boolean> => {
   if (user.role === 'SUPER_ADMIN') return true;
   return (
      (await canViewEquipmentBookings(prisma, user, equipment)) &&
      isEquipmentHandler(equipment.pics, user.user_id)
   );
};

/** Throws 403 unless the user handles this equipment (see handlesEquipment). */
export const assertHandlesEquipment = async (
   prisma: PrismaService,
   user: HandlerUser,
   equipment: HandledEquipment
) => {
   if (!(await handlesEquipment(prisma, user, equipment))) {
      throw new ForbiddenException({ code: 'forbidden' });
   }
};
