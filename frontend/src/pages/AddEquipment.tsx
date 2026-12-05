import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import EquipmentForm, { type EquipmentFormValues } from '../components/equipment/EquipmentForm';
import { createEquipment } from '../services/equipment.management';
import { getApiErrorMessage } from '../utils/apiMessage';

export default function AddEquipment() {
   const navigate = useNavigate();
   const { t } = useTranslation();
   const [error, setError] = useState('');
   const [saving, setSaving] = useState(false);

   const handleSubmit = async (values: EquipmentFormValues) => {
      try {
         setSaving(true);
         setError('');

         const payload = {
            ...values,
            processing_slots: JSON.stringify(values.processing_slots?.map(s => ({
               slot_id: s.slot_id,
               start_time: s.start_time,
               end_time: s.end_time,
               max_sample_capacity: s.max_sample_capacity,
            })) || []),
         };
         await createEquipment(payload as any);
         navigate('/equipment-management');
      } catch (createError: any) {
         setError(getApiErrorMessage(t, createError, 'equipment.form.unable_to_add_equipment'));
      } finally {
         setSaving(false);
      }
   };

   return (
      <div className="flex h-full flex-col gap-4">
         {error && (
            <div className="rounded-xl bg-red-100 px-4 py-3 text-sm text-red-700">{error}</div>
         )}
         <EquipmentForm
            mode="add"
            onBack={() => navigate('/equipment-management')}
            onSubmit={handleSubmit}
            isSubmitting={saving}
         />
      </div>
   );
}
