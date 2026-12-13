import { useTranslation } from 'react-i18next';
import { picNames, type EquipmentPic } from '../../../services/equipment.management';
import { formatDate } from '../../../utils/dateUtils';
import {
   Tag,
   Layers,
   DollarSign,
   Clock,
   User,
   Calendar,
   FileText,
   Barcode,
   CircleDollarSign,
} from 'lucide-react';
import { FIELD_LABEL_CLASS } from '../../../utils/formStyles';

export type OverviewTabProps = {
   equipment: {
      equipment_name: string;
      tag_number: string | null;
      category: string;
      pics: EquipmentPic[];
      status: string;
      purchase_date: string | null;
      purchase_value: string | null;
      serial_number: string | null;
      max_hours_slot: number | null;
      rate_hour_internal: string | null;
      rate_hour_external: string | null;
      charging_type?: 'TIME' | 'SAMPLE';
      max_samples_per_day?: number | null;
      avg_duration_per_sample?: string | null;
      rate_sample_internal?: string | null;
      rate_sample_external?: string | null;
      processing_slots?: Array<{
         slot_id?: string;
         start_time: string;
         end_time: string;
         max_sample_capacity: number;
      }>;
      item_description: string | null;
   };
};

export default function OverviewTab({ equipment }: OverviewTabProps) {
   const { t } = useTranslation();

   const formatCurrency = (val?: string | null) => {
      if (!val) return '-';
      const num = parseFloat(val);
      if (isNaN(num)) return '-';
      return new Intl.NumberFormat('en-MY', {
         style: 'currency',
         currency: 'MYR',
      }).format(num);
   };

   const details = [
      {
         label: t('equipment.fields.tag_number'),
         value: equipment.tag_number || '-',
         icon: <Tag className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('equipment.common.category'),
         value: equipment.category || '-',
         icon: <Layers className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('equipment.common.charging_type'),
         value: equipment.charging_type === 'SAMPLE' ? t('equipment.common.per_sample') : t('equipment.common.per_hour'),
         icon: <Layers className="h-5 w-5 text-secondary" />,
      },
   ];

   if (equipment.charging_type === 'SAMPLE') {
      details.push(
         {
            label: t('equipment.common.max_samples_per_day'),
            value: equipment.max_samples_per_day ? String(equipment.max_samples_per_day) : '-',
            icon: <Clock className="h-5 w-5 text-secondary" />,
         },
         {
            label: t('equipment.fields.rate_sample_internal'),
            value: equipment.rate_sample_internal
               ? `${formatCurrency(equipment.rate_sample_internal)} / Sample`
               : '-',
            icon: <DollarSign className="h-5 w-5 text-secondary" />,
         },
         {
            label: t('equipment.fields.rate_sample_external'),
            value: equipment.rate_sample_external
               ? `${formatCurrency(equipment.rate_sample_external)} / Sample`
               : '-',
            icon: <DollarSign className="h-5 w-5 text-secondary" />,
         },
         {
            label: t('equipment.common.avg_duration_per_sample'),
            value: equipment.avg_duration_per_sample ? `${equipment.avg_duration_per_sample} Hours` : '-',
            icon: <Clock className="h-5 w-5 text-secondary" />,
         }
      );
   } else {
      details.push(
         {
            label: t('equipment.fields.max_hours_slot_hours') || 'Max Hours/Slot',
            value: equipment.max_hours_slot ? `${equipment.max_hours_slot} Hours` : '-',
            icon: <Clock className="h-5 w-5 text-secondary" />,
         },
         {
            label: t('equipment.fields.rate_hour_internal'),
            value: equipment.rate_hour_internal
               ? `${formatCurrency(equipment.rate_hour_internal)} / Hour`
               : '-',
            icon: <DollarSign className="h-5 w-5 text-secondary" />,
         },
         {
            label: t('equipment.fields.rate_hour_external'),
            value: equipment.rate_hour_external
               ? `${formatCurrency(equipment.rate_hour_external)} / Hour`
               : '-',
            icon: <DollarSign className="h-5 w-5 text-secondary" />,
         }
      );
   }

   details.push(
      {
         label: t('equipment.fields.responsible_staff'),
         value: picNames(equipment.pics) || '-',
         icon: <User className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('equipment.fields.purchase_date'),
         value: formatDate(equipment.purchase_date),
         icon: <Calendar className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('equipment.fields.purchase_value_rm') || 'Purchase Value (RM)',
         value: formatCurrency(equipment.purchase_value),
         icon: <CircleDollarSign className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('equipment.fields.serial_number'),
         value: equipment.serial_number || '-',
         icon: <Barcode className="h-5 w-5 text-secondary" />,
      }
   );

   const col1 = details.slice(0, 5);
   const col2 = details.slice(5, 10);

   // Interleave col1 and col2 for a row-by-row grid layout to align elements
   const gridItems = [];
   const maxLen = Math.max(col1.length, col2.length);
   for (let i = 0; i < maxLen; i++) {
      if (i < col1.length) {
         gridItems.push(col1[i]);
      } else {
         gridItems.push(null);
      }
      if (i < col2.length) {
         gridItems.push(col2[i]);
      } else {
         gridItems.push(null);
      }
   }

   const hasCol3 = details.length > 10;
   const hasSlots = equipment.charging_type === 'SAMPLE' && equipment.processing_slots && equipment.processing_slots.length > 0;

   return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
         {/* Details Grid (Left) */}
         <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-sm lg:col-span-8">
            <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3 mb-4">{t('equipment.fields.specifications')}</h3>
            <div className={`grid gap-4 ${hasCol3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
               {/* Left side: Grid of Column 1 & Column 2 (aligned row-by-row) */}
               <div className="sm:col-span-2 grid grid-cols-2 gap-4 self-start">
                  {gridItems.map((detail, index) => {
                     if (!detail) return <div key={index} />;
                     return (
                        <div key={index} className="flex items-start gap-3">
                           <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                              {detail.icon}
                           </div>
                           <div className="space-y-0.5">
                              <span className={`${FIELD_LABEL_CLASS} block whitespace-nowrap`}>
                                 {detail.label}
                              </span>
                              <span className="text-sm font-bold text-primary block">{detail.value}</span>
                           </div>
                        </div>
                     );
                  })}
               </div>

               {/* Right side: Column 3 (Scrollable) */}
               {hasCol3 && (
                  <div className="flex flex-col gap-4 max-h-[270px] overflow-y-auto calendar-scrollbar pr-1 self-start">
                     {details.slice(10).map((detail, index) => (
                        <div key={index} className="flex items-start gap-3">
                           <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                              {detail.icon}
                           </div>
                           <div className="space-y-0.5">
                              <span className={`${FIELD_LABEL_CLASS} block whitespace-nowrap`}>
                                 {detail.label}
                              </span>
                              <span className="text-sm font-bold text-primary block">{detail.value}</span>
                           </div>
                        </div>
                     ))}
                  </div>
               )}
            </div>
         </div>

         {/* Description & Slots (Right) */}
         <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-sm lg:col-span-4 flex flex-col gap-5">
            {hasSlots && (
               <div>
                  <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3 mb-3">{t('equipment.fields.processing_slots')}</h3>
                  <div className="overflow-x-auto rounded-xl border border-light-gray bg-white">
                     <table className="w-full text-left text-sm">
                        <thead>
                           <tr className="border-b border-light-gray bg-field text-xs font-bold text-secondary">
                              <th className="px-4 py-2.5">{t('common.start_time')}</th>
                              <th className="px-4 py-2.5">{t('common.end_time')}</th>
                              <th className="px-4 py-2.5">{t('equipment.fields.capacity')}</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-light-gray bg-white">
                           {equipment.processing_slots?.map((slot, index) => (
                              <tr key={index} className="hover:bg-field/50 transition-colors">
                                 <td className="px-4 py-2 font-semibold text-primary">{slot.start_time}</td>
                                 <td className="px-4 py-2 font-semibold text-primary">{slot.end_time}</td>
                                 <td className="px-4 py-2 text-primary font-bold">{slot.max_sample_capacity}</td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  </div>
               </div>
            )}

            <div className="flex-1 flex flex-col min-h-0">
               <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3 mb-3 flex items-center gap-2">
                  <FileText className="h-5 w-5 text-secondary" />
                  {t('equipment.common.item_description')}
               </h3>
               <div className={`rounded-xl bg-field p-4 flex-1 overflow-y-auto calendar-scrollbar ${hasSlots ? 'max-h-[220px] min-h-[120px]' : 'min-h-[200px]'}`}>
                  {equipment.item_description ? (
                     <p className="leading-relaxed text-primary whitespace-pre-wrap text-sm font-mono">
                        {equipment.item_description}
                     </p>
                  ) : (
                     <p className="text-base italic text-secondary">{t('equipment.common.no_description_available')}</p>
                  )}
               </div>
            </div>
         </div>
      </div>
   );
}
