import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import EquipmentForm, { type EquipmentFormValues } from '../components/equipment/EquipmentForm';
import StatusModal from '../components/StatusModal';
import ConfirmModal from '../components/ConfirmModal';
import {
   getEquipmentById,
   regenerateEquipmentQr,
   updateEquipment,
} from '../services/equipment.management';
import { getApiErrorMessage, getApiErrorText, getApiErrorTitle, type ErrorText } from '../utils/apiMessage';
import LoadError from '../components/LoadError';
import { useErrorPopup } from '../hooks/useErrorPopup';

export default function EditEquipment() {
   const navigate = useNavigate();
   const { t } = useTranslation();
   const { equipmentId } = useParams();
   const [isGeneratingQr, setIsGeneratingQr] = useState(false);
   const [showConfirmQrModal, setShowConfirmQrModal] = useState(false);
   const [initialValues, setInitialValues] = useState<Partial<EquipmentFormValues> | undefined>();
   const [loading, setLoading] = useState(true);
   const [loadError, setLoadError] = useState<ErrorText | null>(null);
   const [reloadKey, setReloadKey] = useState(0);
   const [saving, setSaving] = useState(false);
   const { showActionError, errorPopup } = useErrorPopup();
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
            setLoadError(null);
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
               charging_type: equipment.charging_type ?? 'TIME',
               max_samples_per_day:
                  equipment.max_samples_per_day !== null ? String(equipment.max_samples_per_day) : '',
               avg_duration_per_sample: equipment.avg_duration_per_sample ?? '',
               rate_sample_internal: equipment.rate_sample_internal ?? '',
               rate_sample_external: equipment.rate_sample_external ?? '',
               processing_slots: equipment.processing_slots?.map((ps: any) => ({
                  slot_id: ps.slot_id,
                  start_time: ps.start_time,
                  end_time: ps.end_time,
                  max_sample_capacity: ps.max_sample_capacity !== null ? String(ps.max_sample_capacity) : '',
               })) || [],
               responsible_staff: equipment.pic_name ?? '',
               item_description: equipment.item_description ?? '',
               image_url: equipment.image_url,
               qr_url: equipment.qr_url,
            });
         } catch (err) {
            if (mounted) setLoadError(getApiErrorText(err, 'equipment.common.unable_to_load_equipment'));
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
   }, [equipmentId, reloadKey]);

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
         charging_type: values.charging_type,
         max_samples_per_day: values.max_samples_per_day,
         avg_duration_per_sample: values.avg_duration_per_sample,
         rate_sample_internal: values.rate_sample_internal,
         rate_sample_external: values.rate_sample_external,
         processing_slots: JSON.stringify(values.processing_slots?.map(s => ({
            slot_id: s.slot_id,
            start_time: s.start_time,
            end_time: s.end_time,
            max_sample_capacity: s.max_sample_capacity,
         })) || []),
         responsible_staff: values.responsible_staff,
         item_description: values.item_description,
         image_file: values.image_file,
         remove_image: !values.image_file && !values.image_url ? ('true' as const) : undefined,
      };

      setSaving(true);
      updateEquipment(equipmentId, payload)
         .then(() => navigate('/equipment-management'))
         .catch((err) => showActionError(err, 'common.save_failed', 'equipment.form.unable_to_update_equipment'))
         .finally(() => setSaving(false));
   };

   const handleGenerateQr = () => {
      setShowConfirmQrModal(true);
   };

   const executeGenerateQr = async () => {
      setShowConfirmQrModal(false);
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
            title: getApiErrorTitle(t, err, t('equipment.form.qr_generation_failed_title')),
            message: getApiErrorMessage(t, err, 'equipment.form.qr_generation_failed'),
         });
      } finally {
         setIsGeneratingQr(false);
      }
   };

   return (
      <div className="flex h-full flex-col">
         {loading ? (
            <div className="rounded-2xl bg-white p-8 shadow-sm">{t('equipment.common.loading_equipment')}</div>
         ) : loadError ? (
            <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)}>
               <button
                  type="button"
                  onClick={() => navigate('/equipment-management')}
                  className="cursor-pointer rounded-lg border border-light-gray bg-white px-4 py-2 text-sm font-semibold text-primary transition hover:bg-field active:scale-95"
               >
                  {t('equipment.common.back_to_list')}
               </button>
            </LoadError>
         ) : (
            <EquipmentForm
               mode="edit"
               initialValues={initialValues}
               onBack={() => navigate('/equipment-management')}
               onSubmit={handleSubmit}
               onGenerateQr={handleGenerateQr}
               isGeneratingQr={isGeneratingQr}
               isSubmitting={saving}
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

         {errorPopup}

         {showConfirmQrModal && (
            <ConfirmModal
               open={showConfirmQrModal}
               title={t('equipment.form.regenerate_qr_title') || 'Regenerate QR Code?'}
               message={t('equipment.form.regenerate_qr_msg') || 'The current QR code will become invalid. Any previously printed QR code will no longer work.'}
               confirmLabel={t('equipment.form.regenerate') || 'Regenerate'}
               cancelLabel={t('common.cancel')}
               onConfirm={executeGenerateQr}
               onCancel={() => setShowConfirmQrModal(false)}
            />
         )}
      </div>
   );
}
