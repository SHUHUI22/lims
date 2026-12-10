import { IsNotEmpty, IsString } from 'class-validator';

export class AssignLabAdminDto {
   @IsString()
   @IsNotEmpty()
   user_id!: string;
}
