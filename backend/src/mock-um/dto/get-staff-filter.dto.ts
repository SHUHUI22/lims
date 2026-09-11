import { UmPositionCode } from '../data/um-staff-list.mock';

export class GetStaffFilterDto {
   ptj_code?: string;
   jab_code?: string;
   position_code?: UmPositionCode | string;
   search?: string;
}
