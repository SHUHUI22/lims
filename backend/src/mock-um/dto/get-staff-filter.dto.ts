import { UmPositionCode } from '../data/um-staff-list.mock';

export class GetStaffFilterDto {
   faculty_name?: string;
   department_name?: string;
   position_code?: UmPositionCode | string;
   search?: string;
}
