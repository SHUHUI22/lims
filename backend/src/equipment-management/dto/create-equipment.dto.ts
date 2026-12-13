import {
   IsDateString,
   IsEnum,
   IsIn,
   IsNotEmpty,
   IsOptional,
   IsString,
   Matches,
   ValidateIf,
} from 'class-validator';
import { EquipmentStatus, ChargingType } from '@prisma/client';
import { Trim } from '../../common/validation/trim.decorator';

// numbers arrive as text in multipart form data, and an empty field as ''
// (the database keeps 2 decimal places; EquipmentForm has the same min and step)
const MONEY_OR_EMPTY = /^(\d+(\.\d{1,2})?)?$/;
// more than zero, at most 2 decimal places: rates and time per sample
const POSITIVE_DECIMAL = /^(?=.*[1-9])\d+(\.\d{1,2})?$/;
// 1 or more: max hours and max samples
const POSITIVE_WHOLE_NUMBER = /^[1-9]\d*$/;

// Each charging type's own fields are required for it and ignored for the other (the form shows only one set).
// A missing charging_type means TIME, as EquipmentManagementService saves it.
const isTimeCharged = (o: CreateEquipmentDto) => o.charging_type !== 'SAMPLE';
const isSampleCharged = (o: CreateEquipmentDto) => o.charging_type === 'SAMPLE';

export class CreateEquipmentDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   equipment_name!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   tag_number!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   category!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   lab_location!: string;

   @IsEnum(EquipmentStatus)
   @IsOptional()
   status?: EquipmentStatus;

   // optional: the form sends '' when no date is given, which @IsOptional would still check
   @ValidateIf((o: CreateEquipmentDto) => Boolean(o.purchase_date))
   @IsDateString()
   purchase_date?: string;

   @Matches(MONEY_OR_EMPTY)
   @IsOptional()
   purchase_value?: string;

   @Trim()
   @IsString()
   @IsOptional()
   serial_number?: string;

   @ValidateIf(isTimeCharged)
   @IsNotEmpty()
   @Matches(POSITIVE_WHOLE_NUMBER)
   max_hours_slot?: string;

   @ValidateIf(isTimeCharged)
   @IsNotEmpty()
   @Matches(POSITIVE_DECIMAL)
   rate_hour_internal?: string;

   @ValidateIf(isTimeCharged)
   @IsNotEmpty()
   @Matches(POSITIVE_DECIMAL)
   rate_hour_external?: string;

   @IsEnum(ChargingType)
   @IsOptional()
   charging_type?: ChargingType;

   @ValidateIf(isSampleCharged)
   @IsNotEmpty()
   @Matches(POSITIVE_WHOLE_NUMBER)
   max_samples_per_day?: string;

   @ValidateIf(isSampleCharged)
   @IsNotEmpty()
   @Matches(POSITIVE_DECIMAL)
   avg_duration_per_sample?: string;

   @ValidateIf(isSampleCharged)
   @IsNotEmpty()
   @Matches(POSITIVE_DECIMAL)
   rate_sample_internal?: string;

   @ValidateIf(isSampleCharged)
   @IsNotEmpty()
   @Matches(POSITIVE_DECIMAL)
   rate_sample_external?: string;

   // the PICs' user ids, comma separated ("id1,id2"): at least one, each a lab admin of the lab
   @Trim()
   @IsString()
   @IsNotEmpty()
   pic_user_ids!: string;

   @Trim()
   @IsString()
   @IsOptional()
   item_description?: string;

   // JSON list of slots; EquipmentManagementService checks the slots themselves
   @ValidateIf(isSampleCharged)
   @IsString()
   @IsNotEmpty()
   processing_slots?: string;

   // Sent on update when the user removes the current image
   @IsIn(['true'])
   @IsOptional()
   remove_image?: string;
}
