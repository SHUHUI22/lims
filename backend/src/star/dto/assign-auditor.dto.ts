import { IsOptional, IsUUID } from 'class-validator';

export class AssignAuditorDto {
   @IsOptional()
   @IsUUID()
   auditor_user_id?: string | null;
}
