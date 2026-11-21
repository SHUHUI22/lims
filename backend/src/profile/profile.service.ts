import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProfileService {
   constructor(private prisma: PrismaService) {}

   profileInclude = {
      role: true,
      internal_user: {
         include: {
            faculty: true,
            department: true,
         },
      },
      external_user: true,
   };

   async getProfile(userId: string) {
      const user = await this.prisma.user.findUnique({
         where: { user_id: userId },
         include: this.profileInclude,
      });

      if (!user) {
         throw new BadRequestException({ code: 'user_not_found' });
      }

      const isStudent = user.role.role_name.includes('STUDENT');
      const position = isStudent
         ? null
         : user.internal_user?.position || 'Staff';

      return {
         user_id: user.user_id,
         full_name: user.full_name,
         email: user.email,
         role: user.role.role_name,
         contact_number: user.contact_number,
         is_active: user.is_active,
         created_at: user.created_at,
         updated_at: user.updated_at,
         faculty: user.internal_user?.faculty?.faculty_name || null,
         department: user.internal_user?.department?.department_name || null,
         matric_or_staff_id: user.internal_user?.matric_or_staff_id || null,
         position: user.internal_user ? position : null,
      };
   }

   async updateProfile(userId: string, body: { contact_number?: string }) {

      // If frontend sends NOTHING: body = {}
      if (body.contact_number === undefined) {
         throw new BadRequestException({ code: 'no_fields_to_update' });
      }

      const normalizedContact = body.contact_number?.trim();

      // Check empty after trimming
      if (!normalizedContact) {
         throw new BadRequestException({ code: 'contact_number_required' });
      }

      if (!/^[0-9]{9,12}$/.test(normalizedContact)) {
         throw new BadRequestException({ code: 'invalid_contact_number' });
      }

      const updatedUser = await this.prisma.user.update({
         where: { user_id: userId },
         data: { contact_number: normalizedContact },
         include: this.profileInclude,
      });

      const isStudentUpdated = updatedUser.role.role_name.includes('STUDENT');
      const updatedPosition = isStudentUpdated
         ? null
         : updatedUser.internal_user?.position || 'Staff';

      return {
         code: 'profile_updated',
         profile: {
            user_id: updatedUser.user_id,
            full_name: updatedUser.full_name,
            email: updatedUser.email,
            role: updatedUser.role.role_name,
            contact_number: updatedUser.contact_number,
            is_active: updatedUser.is_active,
            created_at: updatedUser.created_at,
            updated_at: updatedUser.updated_at,
            faculty: updatedUser.internal_user?.faculty?.faculty_name || null,
            department: updatedUser.internal_user?.department?.department_name || null,
            matric_or_staff_id: updatedUser.internal_user?.matric_or_staff_id || null,
            position: updatedUser.internal_user ? updatedPosition : null,
         },
      };
   }
}
