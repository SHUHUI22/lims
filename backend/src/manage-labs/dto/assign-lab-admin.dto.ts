import { IsUUID } from 'class-validator';

export class AssignLabAdminDto {
   @IsUUID()
   user_id!: string;
}
