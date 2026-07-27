import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import EquipmentForm, { type EquipmentFormValues } from '../components/equipment/EquipmentForm';
import StatusModal from '../components/StatusModal';
import {
   getEquipmentById,
   regenerateEquipmentQr,
   updateEquipment,
} from '../services/equipment.management';

export default function EditEquipment() {
   const navigate = useNavigate();
   const { t } = useTranslation();
   const { equipmentId } = useParams();
   const [isGeneratingQr, setIsGeneratingQr] = useState(false);
   const [initialValues, setInitialValues] = useState<Partial<EquipmentFormValues> | undefined>();
   const [loading, setLoading] = useState(true);
   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
   } | null>(null);

   useEffect(() => {
      let mounted = true;

      const loadEquipment = async () => {
         if (!equipmentId) {
            setLoading(false);
            return;
         }

         try {
            setLoading(true);
            const response = await getEquipmentById(equipmentId);
            if (!mounted) return;

            const equipment = response.data.equipment;
            setInitialValues({
               equipment_name: equipment.equipment_name,
               tag_number: equipment.tag_number ?? '',
               category: equipment.category,
               lab_location: equipment.lab_id,
               status: equipment.status as EquipmentFormValues['status'],
               purchase_date: equipment.purchase_date ? equipment.purchase_date.slice(0, 10) : '',
               purchase_value: equipment.purchase_value ?? '',
               serial_number: equipment.serial_number ?? '',
               max_hours_slot:
                  equipment.max_hours_slot !== null ? String(equipment.max_hours_slot) : '',
               rate_hour_internal: equipment.rate_hour_internal ?? '',
               rate_hour_external: equipment.rate_hour_external ?? '',
               responsible_staff: equipment.pic_name ?? '',
               item_description: equipment.item_description ?? '',
               image_url: equipment.image_url,
               qr_url: equipment.qr_url,
            });
         } finally {
            if (mounted) {
               setLoading(false);
            }
         }
      };

      void loadEquipment();

      return () => {
         mounted = false;
      };
   }, [equipmentId]);

   const handleSubmit = (values: EquipmentFormValues) => {
      if (!equipmentId) {
         return;
      }

      const payload = {
         equipment_name: values.equipment_name,
         tag_number: values.tag_number,
         category: values.category,
         lab_location: values.lab_location,
         status: values.status,
         purchase_date: values.purchase_date,
         purchase_value: values.purchase_value,
         serial_number: values.serial_number,
         max_hours_slot: values.max_hours_slot,
         rate_hour_internal: values.rate_hour_internal,
         rate_hour_external: values.rate_hour_external,
         responsible_staff: values.responsible_staff,
         item_description: values.item_description,
         image_file: values.image_file,
      };

      void updateEquipment(equipmentId, payload).then(() => {
         navigate('/equipment-management');
      });
   };

   const handleGenerateQr = async () => {
      if (!equipmentId) {
         return;
      }

      try {
         setIsGeneratingQr(true);
         const response = await regenerateEquipmentQr(equipmentId);
         const qrUrl = response.data.equipment.qr_url;
         const cacheBustedQrUrl = qrUrl ? `${qrUrl}?t=${Date.now()}` : null;
         setInitialValues((prev) =>
            prev
               ? {
                    ...prev,
                    qr_url: cacheBustedQrUrl,
                 }
               : undefined
         );
      } catch (err: any) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('qr_generation_failed_title'),
            message: t('qr_generation_failed'),
         });
      } finally {
         setIsGeneratingQr(false);
      }
   };

   return (
      <div className="flex h-full flex-col">
         {loading ? (
            <div className="rounded-2xl bg-white p-8 shadow-sm">Loading equipment...</div>
         ) : (
            <EquipmentForm
               mode="edit"
               initialValues={initialValues}
               onBack={() => navigate('/equipment-management')}
               onSubmit={handleSubmit}
               onGenerateQr={handleGenerateQr}
               isGeneratingQr={isGeneratingQr}
            />
         )}

         {statusModal && (
            <StatusModal
               open={statusModal.open}
               type={statusModal.type}
               title={statusModal.title}
               message={statusModal.message}
               onClose={() => setStatusModal(null)}
            />
         )}
      </div>
   );
}
