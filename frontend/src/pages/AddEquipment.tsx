import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import EquipmentForm, { type EquipmentFormValues } from '../components/equipment/EquipmentForm';
import { createEquipment } from '../services/equipment.management';
import { useErrorPopup } from '../hooks/useErrorPopup';

export default function AddEquipment() {
   const navigate = useNavigate();
   const { showActionError, errorPopup } = useErrorPopup();
   const [saving, setSaving] = useState(false);

   const handleSubmit = async (values: EquipmentFormValues) => {
      try {
         setSaving(true);

         const payload = {
            ...values,
            processing_slots: JSON.stringify(values.processing_slots?.map(s => ({
               slot_id: s.slot_id,
               start_time: s.start_time,
               end_time: s.end_time,
               max_sample_capacity: s.max_sample_capacity,
            })) || []),
            pic_user_ids: values.pic_user_ids.join(','),
         };
         await createEquipment(payload as any);
         navigate('/equipment-management');
      } catch (createError: any) {
         showActionError(createError, 'common.save_failed', 'equipment.form.unable_to_add_equipment');
      } finally {
         setSaving(false);
      }
   };

   return (
      <div className="flex h-full flex-col gap-4">
         <EquipmentForm
            mode="add"
            onBack={() => navigate('/equipment-management')}
            onSubmit={handleSubmit}
            isSubmitting={saving}
         />
         {errorPopup}
      </div>
   );
}
