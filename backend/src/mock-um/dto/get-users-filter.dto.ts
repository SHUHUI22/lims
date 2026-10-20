import { UmPositionCode, UmUserCategory } from '../data/um-users.mock';

export class GetUsersFilterDto {
   user_category?: UmUserCategory;
   faculty_name?: string;
   department_name?: string;
   position_code?: UmPositionCode | string;
   search?: string;
   is_active?: boolean;
}
