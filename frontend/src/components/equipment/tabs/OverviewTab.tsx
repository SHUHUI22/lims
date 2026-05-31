import { useTranslation } from 'react-i18next';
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

export type OverviewTabProps = {
   equipment: {
      equipment_name: string;
      tag_number: string | null;
      category: string;
      pic_name: string | null;
      status: string;
      purchase_date: string | null;
      purchase_value: string | null;
      serial_number: string | null;
      max_hours_slot: number | null;
      rate_hour_internal: string | null;
      rate_hour_external: string | null;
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

   const formatDate = (val?: string | null) => {
      if (!val) return '-';
      try {
         const date = new Date(val);
         if (isNaN(date.getTime())) return val;
         return date.toLocaleDateString('en-MY', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
         });
      } catch {
         return val;
      }
   };

   const details = [
      {
         label: t('tag_number'),
         value: equipment.tag_number || '-',
         icon: <Tag className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('category'),
         value: equipment.category || '-',
         icon: <Layers className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('rate_hour_internal'),
         value: equipment.rate_hour_internal
            ? `${formatCurrency(equipment.rate_hour_internal)} / Hour`
            : '-',
         icon: <DollarSign className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('rate_hour_external'),
         value: equipment.rate_hour_external
            ? `${formatCurrency(equipment.rate_hour_external)} / Hour`
            : '-',
         icon: <DollarSign className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('responsible_staff'),
         value: equipment.pic_name || '-',
         icon: <User className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('max_hours_slot_hours') || 'Max Hours/Slot',
         value: equipment.max_hours_slot ? `${equipment.max_hours_slot} Hours` : '-',
         icon: <Clock className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('purchase_date'),
         value: formatDate(equipment.purchase_date),
         icon: <Calendar className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('purchase_value_rm') || 'Purchase Value (RM)',
         value: formatCurrency(equipment.purchase_value),
         icon: <CircleDollarSign className="h-5 w-5 text-secondary" />,
      },
      {
         label: t('serial_number'),
         value: equipment.serial_number || '-',
         icon: <Barcode className="h-5 w-5 text-secondary" />,
      },
   ];

   return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
         {/* Details Grid (Left) */}
         <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-sm lg:col-span-7">
            <h3 className="mb-4 text-lg font-bold text-primary">{t('specifications')}</h3>
            <div className="grid gap-4 sm:grid-cols-2">
               {details.map((detail, index) => (
                  <div key={index} className="flex items-start gap-3">
                     <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                        {detail.icon}
                     </div>
                     <div className="space-y-0.5">
                        <span className="text-sm font-medium text-secondary block">
                           {detail.label}
                        </span>
                        <span className="font-medium text-primary block">{detail.value}</span>
                     </div>
                  </div>
               ))}
            </div>
         </div>

         {/* Description (Right) */}
         <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-sm lg:col-span-5 flex flex-col">
            <h3 className="mb-4 text-lg font-bold  text-primary flex items-center gap-2">
               <FileText className="h-5 w-5 text-secondary" />
               {t('item_description')}
            </h3>
            <div className="rounded-xl bg-field p-4 flex-1 min-h-[200px]">
               {equipment.item_description ? (
                  <p className="leading-relaxed text-primary whitespace-pre-wrap text-sm font-mono">
                     {equipment.item_description}
                  </p>
               ) : (
                  <p className="text-base italic text-secondary">{t('no_description_available')}</p>
               )}
            </div>
         </div>
      </div>
   );
}
