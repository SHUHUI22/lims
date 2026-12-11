import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, QrCode, Trash2, Info, FileText, FileUp, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getAvailableLabs } from '../../services/manage.labs';
import { resolveAssetUrl } from '../../services/auth.api';
import ImagePreviewModal from '../ImagePreviewModal';
import HiddenRequiredInput from '../HiddenRequiredInput';
import { IMAGE_ACCEPT } from '../../utils/validationRules';

export type EquipmentFormValues = {
   equipment_name: string;
   tag_number: string;
   category: string;
   lab_location: string;
   status: 'ACTIVE' | 'MAINTENANCE' | 'CALIBRATION' | 'IN_BREAKDOWN';
   purchase_date: string;
   purchase_value: string;
   serial_number: string;
   max_hours_slot: string;
   rate_hour_internal: string;
   rate_hour_external: string;
   charging_type: 'TIME' | 'SAMPLE';
   max_samples_per_day: string;
   avg_duration_per_sample: string;
   rate_sample_internal: string;
   rate_sample_external: string;
   processing_slots: {
      slot_id?: string;
      start_time: string;
      end_time: string;
      max_sample_capacity: string;
   }[];
   responsible_staff: string;
   responsible_staff_id?: string | null;
   item_description: string;
   image_file?: File | null;
   image_url?: string | null;
   qr_url?: string | null;
};

type EquipmentFormProps = {
   mode: 'add' | 'edit' | 'view';
   initialValues?: Partial<EquipmentFormValues>;
   onSubmit?: (values: EquipmentFormValues) => void | Promise<void>;
   onBack?: () => void;
   onEdit?: () => void;
   onGenerateQr?: () => void | Promise<void>;
   isSubmitting?: boolean;
   isGeneratingQr?: boolean;
};

type LabAdminOption = {
   user_id: string;
   full_name: string;
   email: string;
};

type SelectableLabOption = {
   lab_id: string;
   lab_name: string;
   label: string;
   admins?: LabAdminOption[];
};

type DropdownItem = {
   key: string;
   label: ReactNode;
   isSecondary?: boolean;
   onSelect: () => void;
};

type DropdownFieldProps = {
   displayValue: ReactNode;
   placeholder: ReactNode;
   isOpen: boolean;
   disabled?: boolean;
   required?: boolean;
   onToggle: () => void;
   items: DropdownItem[];
};

// First required field in a tab that the browser says is empty or invalid
function firstInvalidField(tab: HTMLElement | null) {
   return tab?.querySelector<HTMLInputElement>('input:invalid, select:invalid, textarea:invalid') ?? null;
}

function DropdownField({
   displayValue,
   placeholder,
   isOpen,
   disabled = false,
   required = false,
   onToggle,
   items,
}: DropdownFieldProps) {
   return (
      <div className="relative">
         {/* The dropdown is a button, so this lets the browser's required check cover it */}
         {required && <HiddenRequiredInput value={displayValue ? 'selected' : ''} disabled={disabled} />}
         <button
            type="button"
            onClick={onToggle}
            disabled={disabled}
            className={`${controlClassName} flex items-center justify-between text-left cursor-pointer disabled:cursor-not-allowed`}
         >
            <span>{displayValue || placeholder}</span>
            <svg className="ml-2 h-4 w-4 text-secondary" viewBox="0 0 20 20" fill="currentColor">
               <path
                  fillRule="evenodd"
                  d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.24a.75.75 0 01-1.06 0L5.21 8.29a.75.75 0 01.02-1.08z"
                  clipRule="evenodd"
               />
            </svg>
         </button>
         {isOpen && (
            <ul className="absolute z-50 mt-2 max-h-56 w-full overflow-auto rounded-md border bg-white py-1 shadow-lg">
               {items.map((item) => (
                  <li key={item.key}>
                     <button
                        type="button"
                        className={`w-full px-4 py-2 text-left text-sm ${item.isSecondary ? 'text-secondary' : 'hover:bg-field'
                           }`}
                        onClick={item.onSelect}
                     >
                        {item.label}
                     </button>
                  </li>
               ))}
            </ul>
         )}
      </div>
   );
}

const defaultValues: EquipmentFormValues = {
   equipment_name: '',
   tag_number: '',
   category: '',
   lab_location: '',
   status: 'ACTIVE',
   purchase_date: '',
   purchase_value: '',
   serial_number: '',
   max_hours_slot: '',
   rate_hour_internal: '',
   rate_hour_external: '',
   charging_type: 'TIME',
   max_samples_per_day: '',
   avg_duration_per_sample: '',
   rate_sample_internal: '',
   rate_sample_external: '',
   processing_slots: [],
   responsible_staff: '',
   responsible_staff_id: null,
   item_description: '',
   image_file: null,
   image_url: null,
   qr_url: null,
};

const statusOptions: EquipmentFormValues['status'][] = [
   'ACTIVE',
   'MAINTENANCE',
   'CALIBRATION',
   'IN_BREAKDOWN',
];

const controlClassName =
   'w-full rounded-lg border border-light-gray bg-white px-4 py-2.5 text-sm text-primary focus:border-primary focus:outline-none transition font-medium placeholder:text-secondary/60 disabled:bg-field disabled:cursor-not-allowed';

export default function EquipmentForm({
   mode,
   initialValues,
   onSubmit,
   onBack,
   onEdit,
   onGenerateQr,
   isSubmitting = false,
   isGeneratingQr = false,
}: EquipmentFormProps) {
   const { t } = useTranslation();
   const [activeTab, setActiveTab] = useState<'basic' | 'additional'>('basic');
   const [formValues, setFormValues] = useState<EquipmentFormValues>({
      ...defaultValues,
      ...initialValues,
   });
   const [imagePreview, setImagePreview] = useState('');

   const handleAddSlot = () => {
      setFormValues((prev) => ({
         ...prev,
         processing_slots: [
            ...prev.processing_slots,
            { start_time: '', end_time: '', max_sample_capacity: '' },
         ],
      }));
   };

   const handleRemoveSlot = (index: number) => {
      setFormValues((prev) => ({
         ...prev,
         processing_slots: prev.processing_slots.filter((_, i) => i !== index),
      }));
   };

   const handleUpdateSlot = (index: number, key: 'start_time' | 'end_time' | 'max_sample_capacity', value: string) => {
      setFormValues((prev) => {
         const newSlots = [...prev.processing_slots];
         newSlots[index] = {
            ...newSlots[index],
            [key]: value,
         };
         return {
            ...prev,
            processing_slots: newSlots,
         };
      });
   };
   const [qrPreview, setQrPreview] = useState('');
   const [showImagePreview, setShowImagePreview] = useState(false);
   const [showQrPreview, setShowQrPreview] = useState(false);
   const imageInputRef = useRef<HTMLInputElement | null>(null);
   const [labs, setLabs] = useState<SelectableLabOption[]>([]);
   const [labsLoading, setLabsLoading] = useState(false);
   const [labAdmins, setLabAdmins] = useState<LabAdminOption[]>([]);
   const [labAdminsLoading, setLabAdminsLoading] = useState(false);
   const [labDropdownOpen, setLabDropdownOpen] = useState(false);
   const [picDropdownOpen, setPicDropdownOpen] = useState(false);
   const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
   const [chargingTypeDropdownOpen, setChargingTypeDropdownOpen] = useState(false);
   const formRef = useRef<HTMLFormElement | null>(null);
   const basicTabRef = useRef<HTMLDivElement | null>(null);
   const additionalTabRef = useRef<HTMLDivElement | null>(null);
   const [showSlotErrors, setShowSlotErrors] = useState(false);
   const [isAdditionalComplete, setIsAdditionalComplete] = useState(true);

   // Slot rules the browser's required check cannot cover; their messages show under the slots table
   const slotCapacityTotal = formValues.processing_slots.reduce((sum, s) => sum + (Number(s.max_sample_capacity) || 0), 0);
   const slotsExceedDailyMax = slotCapacityTotal > (Number(formValues.max_samples_per_day) || 999);
   const hasInvalidSlots =
      formValues.charging_type === 'SAMPLE' && (formValues.processing_slots.length === 0 || slotsExceedDailyMax);

   // After each change, ask the browser whether the Additional tab's required fields are filled,
   // so the Basic tab's button can say Next until they are
   useEffect(() => {
      setIsAdditionalComplete(!firstInvalidField(additionalTabRef.current) && !hasInvalidSlots);
   }, [formValues, hasInvalidSlots]);

   // Both tabs stay mounted, so the browser checks required fields on the hidden tab too.
   // Show the tab that holds the first empty field, then let the browser show its message there.
   const reportInvalidTab = (tab: 'basic' | 'additional') => {
      setActiveTab(tab);
      requestAnimationFrame(() => {
         const ref = tab === 'basic' ? basicTabRef : additionalTabRef;
         firstInvalidField(ref.current)?.reportValidity();
      });
   };

   const handleFormSubmit = () => {
      if (isReadOnly) return;

      if (firstInvalidField(basicTabRef.current)) {
         reportInvalidTab('basic');
         return;
      }
      // Basic tab is complete: Next moves on to the Additional tab
      if (activeTab === 'basic' && !isAdditionalComplete) {
         setActiveTab('additional');
         return;
      }
      if (firstInvalidField(additionalTabRef.current)) {
         reportInvalidTab('additional');
         return;
      }
      if (hasInvalidSlots) {
         setActiveTab('additional');
         setShowSlotErrors(true);
         return;
      }

      handleSave();
   };

   const isReadOnly = mode === 'view';

   const title = useMemo(() => {
      if (mode === 'add') {
         return t('equipment.common.add_equipment');
      }

      if (mode === 'edit') {
         return t('equipment.form.edit_equipment_title');
      }

      return t('equipment.common.view_equipment_title');
   }, [mode, t]);

   useEffect(() => {
      // only initialize from initialValues when it's a non-empty object
      if (initialValues && Object.keys(initialValues).length > 0) {
         setFormValues({
            ...defaultValues,
            ...initialValues,
         });
      }
   }, [initialValues]);

   useEffect(() => {
      setQrPreview(resolveAssetUrl(initialValues?.qr_url));
      setImagePreview(resolveAssetUrl(initialValues?.image_url));
   }, [initialValues]);

   useEffect(() => {
      if (formValues.image_file) {
         const objectUrl = URL.createObjectURL(formValues.image_file);
         setImagePreview(objectUrl);

         return () => URL.revokeObjectURL(objectUrl);
      }

      if (!initialValues?.image_url) {
         setImagePreview('');
      }
      return undefined;
   }, [formValues.image_file]);

   useEffect(() => {
      let mounted = true;

      const loadLabs = async () => {
         try {
            setLabsLoading(true);
            const resp = await getAvailableLabs();
            if (!mounted) return;
            setLabs(
               resp.data.map((lab) => ({
                  ...lab,
                  label: `${lab.lab_name}${lab.location ? ` - ${lab.location}` : ''}`,
               }))
            );
         } catch (err) {
            setLabs([]);
         } finally {
            setLabsLoading(false);
         }
      };

      void loadLabs();

      return () => {
         mounted = false;
      };
   }, []);

   useEffect(() => {
      let mounted = true;

      const loadLabAdmins = async () => {
         if (!labs.length) {
            return;
         }

         const selectedLab = labs.find((lab) => lab.lab_id === formValues.lab_location);

         if (!selectedLab) {
            setLabAdmins([]);
            setFormValues((current) => ({
               ...current,
               responsible_staff: '',
               responsible_staff_id: null,
            }));
            return;
         }

         try {
            setLabAdminsLoading(true);
            if (!mounted) return;

            setLabAdmins(selectedLab.admins ?? []);
         } catch (err) {
            setLabAdmins([]);
         } finally {
            setLabAdminsLoading(false);
         }
      };

      void loadLabAdmins();

      return () => {
         mounted = false;
      };
   }, [labs, formValues.lab_location]);

   // when labAdmins are loaded, if we have an existing responsible_staff name, set the corresponding id
   useEffect(() => {
      if (!labAdmins.length) return;
      if (formValues.responsible_staff && !formValues.responsible_staff_id) {
         const names = formValues.responsible_staff.split(',').map((n) => n.trim()).filter(Boolean);
         const matchedIds: string[] = [];
         for (const name of names) {
            const match = labAdmins.find((a) => a.full_name === name);
            if (match) {
               matchedIds.push(match.user_id);
            }
         }
         if (matchedIds.length > 0) {
            setFormValues((current) => ({ ...current, responsible_staff_id: matchedIds.join(',') }));
         }
      }
   }, [labAdmins]);

   // when labs are loaded, convert any lab_name in formValues to lab_id for controlled select
   useEffect(() => {
      if (!labs.length) return;
      const currentLab = formValues.lab_location;
      if (!currentLab) return;

      // if currentLab matches a lab_id, keep it
      if (labs.some((l) => l.lab_id === currentLab)) return;

      // otherwise if it matches a lab_name, convert to id
      const byName = labs.find((l) => l.lab_name === currentLab);
      if (byName) {
         setFormValues((current) => ({ ...current, lab_location: byName.lab_id }));
      }
   }, [labs]);

   useEffect(() => {
      if (!labAdmins.length || !formValues.responsible_staff) {
         return;
      }

      const names = formValues.responsible_staff.split(',').map((n) => n.trim()).filter(Boolean);

      const validNames: string[] = [];
      const validIds: string[] = [];

      names.forEach((name) => {
         const admin = labAdmins.find((a) => a.full_name === name);
         if (admin) {
            validNames.push(name);
            validIds.push(admin.user_id);
         }
      });

      if (validNames.length !== names.length) {
         setFormValues((current) => ({
            ...current,
            responsible_staff: validNames.join(', '),
            responsible_staff_id: validIds.length > 0 ? validIds.join(',') : null,
         }));
      }
   }, [labAdmins, formValues.responsible_staff]);

   const resetPicSelection = () => {
      setFormValues((current) => ({
         ...current,
         responsible_staff: '',
         responsible_staff_id: null,
      }));
   };

   const selectLab = (labId: string) => {
      setFormValues((current) => ({
         ...current,
         lab_location: labId,
         responsible_staff: '',
         responsible_staff_id: null,
      }));
      setLabDropdownOpen(false);
   };

   const selectPic = (admin: LabAdminOption | null) => {
      if (!admin) {
         resetPicSelection();
         return;
      }
      const currentNames = formValues.responsible_staff
         ? formValues.responsible_staff.split(',').map((n) => n.trim()).filter(Boolean)
         : [];
      const currentIds = formValues.responsible_staff_id
         ? formValues.responsible_staff_id.split(',').map((id) => id.trim()).filter(Boolean)
         : [];

      const nameIdx = currentNames.indexOf(admin.full_name);
      if (nameIdx > -1) {
         currentNames.splice(nameIdx, 1);
         const idIdx = currentIds.indexOf(admin.user_id);
         if (idIdx > -1) {
            currentIds.splice(idIdx, 1);
         }
      } else {
         currentNames.push(admin.full_name);
         currentIds.push(admin.user_id);
      }

      setFormValues((current) => ({
         ...current,
         responsible_staff: currentNames.join(', '),
         responsible_staff_id: currentIds.length > 0 ? currentIds.join(',') : null,
      }));
   };

   const updateField = (field: keyof EquipmentFormValues, value: string) => {
      setFormValues((current) => ({
         ...current,
         [field]: value,
      }));
   };

   const getStatusLabel = (status: string) => {
      switch (status) {
         case 'ACTIVE':
            return t('common.active', 'Active');
         case 'MAINTENANCE':
            return t('equipment.common.maintenance', 'Maintenance');
         case 'CALIBRATION':
            return t('equipment.common.calibration', 'Calibration');
         case 'IN_BREAKDOWN':
            return t('equipment.common.in_breakdown', 'In Breakdown');
         default:
            return status ? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase().replaceAll('_', ' ') : '';
      }
   };

   const handleImageChange = (file: File | null) => {
      setFormValues((current) => ({
         ...current,
         image_file: file,
         image_url: file ? current.image_url : null,
      }));
      if (!file) {
         setImagePreview('');
      }
   };

   const handleSave = () => {
      if (isReadOnly || !onSubmit) {
         return;
      }

      // convert internal lab_id back to lab_name for API consumers
      const lab = labs.find((l) => l.lab_id === formValues.lab_location);
      const out = {
         ...formValues,
         lab_location: lab ? lab.lab_name : formValues.lab_location,
      } as EquipmentFormValues;

      void onSubmit(out);
   };

   return (
      <div className="flex h-full flex-col space-y-4 mb-6">
         <div className="flex items-center gap-3">
            <button
               type="button"
               onClick={onBack}
               className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
            >
               <ChevronLeft size={20} />
            </button>
            <h1 className="text-3xl font-bold text-primary">{title}</h1>
         </div>

         {/* Navigation Tabs Bar */}
         <div className="flex items-center justify-between gap-3 border-b border-light-gray pb-1 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-2 overflow-x-auto min-w-0">
               {/* Tab 1: Basic Information */}
               <button
                  type="button"
                  onClick={() => setActiveTab('basic')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'basic'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Info size={15} className={activeTab === 'basic' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('equipment.form.basic_information')}</span>
               </button>

               {/* Tab 2: Additional Information */}
               <button
                  type="button"
                  onClick={() => setActiveTab('additional')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'additional'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <FileText size={15} className={activeTab === 'additional' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('common.additional_information')}</span>
               </button>
            </div>
         </div>

         <form
            className="flex flex-1 flex-col space-y-6"
            ref={formRef}
            noValidate
            onSubmit={(e) => {
               e.preventDefault();
               handleFormSubmit();
            }}
         >
            <div ref={basicTabRef} className={`${activeTab === 'basic' ? 'flex' : 'hidden'} flex-1 flex-col gap-6`}>
                  <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.9fr)]">
                     <div className="rounded-2xl border border-light-gray bg-white p-6 shadow-sm">
                           <div className="grid gap-6 md:grid-cols-2">
                              <label className="block md:col-span-2">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.common.equipment_name')} <span className="text-red">*</span>
                                 </span>
                                 <input
                                    value={formValues.equipment_name}
                                    onChange={(event) =>
                                       updateField('equipment_name', event.target.value)
                                    }
                                    required
                                    disabled={isReadOnly}
                                    placeholder="e.g. Nanodrop"
                                    className={controlClassName}
                                 />
                              </label>

                              <label className="block">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.fields.tag_number')} <span className="text-red">*</span>
                                 </span>
                                 <input
                                    value={formValues.tag_number}
                                    onChange={(event) =>
                                       updateField('tag_number', event.target.value)
                                    }
                                    name="tag_number"
                                    required
                                    disabled={isReadOnly}
                                    placeholder="e.g. UM-LAB-001"
                                    className={controlClassName}
                                 />
                              </label>

                              <label className="block">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.common.category')} <span className="text-red">*</span>
                                 </span>
                                 <input
                                    value={formValues.category}
                                    onChange={(event) =>
                                       updateField('category', event.target.value)
                                    }
                                    name="category"
                                    required
                                    disabled={isReadOnly}
                                    placeholder="e.g. Imaging"
                                    className={controlClassName}
                                 />
                              </label>

                              <label className="block">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('common.status')} <span className="text-red">*</span>
                                 </span>
                                 <DropdownField
                                    displayValue={getStatusLabel(formValues.status)}
                                    placeholder={t('common.status')}
                                    isOpen={statusDropdownOpen}
                                    disabled={isReadOnly}
                                    onToggle={() => setStatusDropdownOpen((s) => !s)}
                                    items={statusOptions.map((status) => ({
                                       key: status,
                                       label: getStatusLabel(status),
                                       onSelect: () => {
                                          updateField('status', status);
                                          setStatusDropdownOpen(false);
                                       },
                                    }))}
                                 />
                              </label>

                              <label className="block md:col-span-2">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('common.lab')} <span className="text-red">*</span>
                                 </span>
                                 {labsLoading ? (
                                    <div className="text-sm text-secondary">
                                       {t('lab.loading_labs')}
                                    </div>
                                 ) : labs.length === 0 ? (
                                    <div className="text-sm text-secondary">
                                       {t('lab.no_labs_found')}
                                    </div>
                                 ) : (
                                    <DropdownField
                                       displayValue={
                                          labs.find((l) => l.lab_id === formValues.lab_location)
                                             ?.label
                                       }
                                       placeholder={t('equipment.form.select_lab')}
                                       required
                                       isOpen={labDropdownOpen}
                                       disabled={isReadOnly}
                                       onToggle={() => setLabDropdownOpen((s) => !s)}
                                       items={[
                                          {
                                             key: 'empty',
                                             label: t('equipment.form.select_lab'),
                                             isSecondary: true,
                                             onSelect: () => selectLab(''),
                                          },
                                          ...labs.map((lab) => ({
                                             key: lab.lab_id,
                                             label: lab.label,
                                             onSelect: () => selectLab(lab.lab_id),
                                          })),
                                       ]}
                                    />
                                 )}
                              </label>

                              <label className="block md:col-span-2">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.fields.responsible_staff')} <span className="text-red">*</span>
                                 </span>
                                 {formValues.lab_location ? (
                                    labAdminsLoading ? (
                                       <div className="text-sm text-secondary">
                                          {t('common.searching')}
                                       </div>
                                    ) : labAdmins.length === 0 ? (
                                       <div className="text-sm text-secondary">
                                          {t('lab.no_lab_admins_assigned')}
                                       </div>
                                    ) : (
                                       <DropdownField
                                          displayValue={formValues.responsible_staff}
                                          placeholder={t('equipment.form.select_pic')}
                                          required
                                          isOpen={picDropdownOpen}
                                          disabled={isReadOnly}
                                          onToggle={() => setPicDropdownOpen((s) => !s)}
                                          items={[
                                             {
                                                key: 'empty',
                                                label: t('equipment.form.select_pic'),
                                                isSecondary: true,
                                                onSelect: () => resetPicSelection(),
                                             },
                                             ...labAdmins.map((admin) => {
                                                const isSelected = formValues.responsible_staff
                                                   ? formValues.responsible_staff.split(',').map((n) => n.trim()).includes(admin.full_name)
                                                   : false;
                                                return {
                                                   key: admin.user_id,
                                                   label: (
                                                      <div className="flex items-center justify-between w-full font-semibold">
                                                         <span>
                                                            {admin.full_name}
                                                            {admin.email ? ` - ${admin.email}` : ''}
                                                         </span>
                                                         {isSelected && (
                                                            <span className="text-primary font-bold text-sm ml-2">✓</span>
                                                         )}
                                                      </div>
                                                   ),
                                                   onSelect: () => selectPic(admin),
                                                };
                                             }),
                                          ]}
                                       />
                                    )
                                 ) : (
                                    <div className="rounded-lg border border-dashed border-light-gray bg-field/60 px-4 py-2.5 text-xs text-secondary font-medium">
                                       {t('equipment.form.select_lab_first')}
                                    </div>
                                 )}
                              </label>
                           </div>
                        </div>

                        <div className="space-y-6">
                           <section className="space-y-4 rounded-2xl border border-light-gray bg-white p-5 shadow-sm">
                              <h3 className="text-sm font-semibold text-primary">
                                 {t('equipment.common.image')}
                              </h3>

                              {imagePreview ? (
                                 <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-3 py-2.5 text-xs text-primary transition shadow-2xs">
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                                       <button
                                          type="button"
                                          onClick={() => setShowImagePreview(true)}
                                          className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-light-gray bg-white hover:border-primary transition cursor-zoom-in"
                                          title={t('equipment.common.click_to_preview_image')}
                                       >
                                          <img
                                             src={imagePreview}
                                             alt={t('equipment.form.image_preview_alt')}
                                             className="h-full w-full object-cover"
                                          />
                                       </button>
                                       <button
                                          type="button"
                                          onClick={() => setShowImagePreview(true)}
                                          className="font-medium truncate hover:underline hover:text-selected text-xs text-left block min-w-0 flex-1 cursor-pointer text-primary"
                                          title={formValues.image_file?.name || t('equipment.common.image')}
                                       >
                                          {formValues.image_file?.name || t('equipment.common.image')}
                                       </button>
                                    </div>
                                    {!isReadOnly && (
                                       <div className="flex items-center gap-1 shrink-0">
                                          <button
                                             type="button"
                                             onClick={() => imageInputRef.current?.click()}
                                             className="text-secondary/70 hover:text-primary transition p-1.5 rounded-lg hover:bg-light-gray/60 cursor-pointer text-xs font-semibold"
                                             title={t('equipment.form.change_image')}
                                          >
                                             {t('common.change', 'Change')}
                                          </button>
                                          <button
                                             type="button"
                                             onClick={() => handleImageChange(null)}
                                             className="text-secondary/70 hover:text-red transition p-1.5 rounded-lg hover:bg-light-red/30 cursor-pointer"
                                             title={t('equipment.form.remove_image')}
                                          >
                                             <X size={14} />
                                          </button>
                                       </div>
                                    )}
                                    <input
                                       ref={imageInputRef}
                                       type="file"
                                       accept={IMAGE_ACCEPT}
                                       className="hidden"
                                       onChange={(event) =>
                                          handleImageChange(event.target.files?.[0] ?? null)
                                       }
                                       disabled={isReadOnly}
                                    />
                                 </div>
                              ) : (
                                 <div className="border-2 border-dashed border-light-gray rounded-xl px-4 py-5 flex items-center justify-center gap-2.5 hover:border-primary transition relative bg-slate-50/50 cursor-pointer group">
                                    <FileUp size={20} className="text-secondary group-hover:text-primary transition-colors shrink-0" />
                                    <span className="text-sm font-semibold text-secondary group-hover:text-primary transition-colors truncate">
                                       {t('common.select_or_drop_file', 'Select or drop file here')}
                                    </span>
                                    <input
                                       ref={imageInputRef}
                                       type="file"
                                       accept={IMAGE_ACCEPT}
                                       disabled={isReadOnly}
                                       className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
                                       onChange={(event) =>
                                          handleImageChange(event.target.files?.[0] ?? null)
                                       }
                                    />
                                 </div>
                              )}
                           </section>

                           <section className="space-y-4 rounded-2xl border border-light-gray bg-white p-5 shadow-sm">
                              <h3 className="text-sm font-semibold text-primary">
                                 {t('equipment.common.qr_information')}
                              </h3>

                              <p className="text-sm text-secondary">{t('equipment.form.qr_message')}</p>

                              <div className="flex items-center gap-15 rounded-2xl border border-light-gray bg-field p-4">
                                 <button
                                    type="button"
                                    onClick={() => setShowQrPreview(Boolean(qrPreview))}
                                    disabled={!qrPreview}
                                    className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-sm border border-light-gray bg-white transition hover:border-primary hover:shadow-md active:scale-95 disabled:cursor-default disabled:hover:border-light-gray disabled:hover:shadow-none cursor-zoom-in"
                                    aria-label={
                                       qrPreview ? 'Preview QR code' : 'No QR code available'
                                    }
                                 >
                                    {qrPreview ? (
                                       <img
                                          src={qrPreview}
                                          alt={t('equipment.form.qr_preview')}
                                          className="h-full w-full object-fill"
                                       />
                                    ) : (
                                       <QrCode size={32} className="text-secondary" />
                                    )}
                                 </button>
                                 <button
                                    type="button"
                                    disabled={
                                       isReadOnly ||
                                       mode === 'add' ||
                                       !onGenerateQr ||
                                       isGeneratingQr
                                    }
                                    onClick={() => {
                                       void onGenerateQr?.();
                                    }}
                                    className="rounded-xl bg-primary px-5 py-3 text-sm font-medium text-white hover:bg-selected disabled:cursor-not-allowed disabled:bg-light-gray disabled:text-secondary disabled:hover:bg-light-gray cursor-pointer"
                                 >
                                    {t('equipment.form.generate_new_qr')}
                                 </button>
                              </div>
                           </section>
                        </div>
                     </div>
                  </div>

               <ImagePreviewModal
                  open={showImagePreview}
                  src={imagePreview}
                  alt={t('equipment.form.image_preview_alt')}
                  title={t('equipment.common.image') || 'Image preview'}
                  onClose={() => setShowImagePreview(false)}
               />

               <ImagePreviewModal
                  open={showQrPreview}
                  src={qrPreview}
                  alt={t('equipment.form.qr_preview')}
                  title={t('equipment.common.qr_information')}
                  onClose={() => setShowQrPreview(false)}
               />

                  <div
                     ref={additionalTabRef}
                     className={`rounded-2xl border border-light-gray bg-white p-6 shadow-sm space-y-4 ${activeTab === 'additional' ? '' : 'hidden'}`}
                  >
                     <div className="grid gap-4 md:grid-cols-2">
                        <label className="block">
                           <span className="mb-2 block text-xs font-semibold text-secondary">
                              {t('equipment.fields.purchase_date')}
                           </span>
                           <input
                              type="date"
                              value={formValues.purchase_date}
                              onChange={(event) => updateField('purchase_date', event.target.value)}
                              disabled={isReadOnly}
                              name="purchase_date"
                              className={controlClassName}
                           />
                        </label>

                        <label className="block">
                           <span className="mb-2 block text-xs font-semibold text-secondary">
                              {t('equipment.fields.purchase_value_rm')}
                           </span>
                           <input
                              value={formValues.purchase_value}
                              onChange={(event) =>
                                 updateField('purchase_value', event.target.value)
                              }
                              disabled={isReadOnly}
                              name="purchase_value"
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="e.g. 3500.00"
                              className={controlClassName}
                           />
                        </label>

                        <label className="block">
                           <span className="mb-2 block text-xs font-semibold text-secondary">
                              {t('equipment.fields.serial_number')}
                           </span>
                           <input
                              value={formValues.serial_number}
                              onChange={(event) => updateField('serial_number', event.target.value)}
                              disabled={isReadOnly}
                              name="serial_number"
                              placeholder="e.g. 0011223344"
                              className={controlClassName}
                           />
                        </label>

                        <label className="block md:col-span-2">
                           <span className="mb-2 block text-xs font-semibold text-secondary">
                              {t('equipment.common.charging_type')} <span className="text-red">*</span>
                           </span>
                           <DropdownField
                              displayValue={
                                 formValues.charging_type === 'SAMPLE'
                                    ? t('equipment.common.per_sample')
                                    : t('equipment.common.per_hour')
                              }
                              placeholder={t('equipment.common.charging_type')}
                              isOpen={chargingTypeDropdownOpen}
                              disabled={isReadOnly}
                              onToggle={() => setChargingTypeDropdownOpen((s) => !s)}
                              items={[
                                 {
                                    key: 'TIME',
                                    label: t('equipment.common.per_hour'),
                                    onSelect: () => {
                                       updateField('charging_type', 'TIME');
                                       setChargingTypeDropdownOpen(false);
                                    },
                                 },
                                 {
                                    key: 'SAMPLE',
                                    label: t('equipment.common.per_sample'),
                                    onSelect: () => {
                                       updateField('charging_type', 'SAMPLE');
                                       setChargingTypeDropdownOpen(false);
                                    },
                                 },
                              ]}
                           />
                        </label>

                        {formValues.charging_type === 'SAMPLE' ? (
                           <>
                              <label className="block">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.common.max_samples_per_day')} <span className="text-red">*</span>
                                 </span>
                                 <input
                                    value={formValues.max_samples_per_day}
                                    onChange={(event) =>
                                       updateField('max_samples_per_day', event.target.value)
                                    }
                                    disabled={isReadOnly}
                                    name="max_samples_per_day"
                                    type="number"
                                    min="1"
                                    step="1"
                                    required
                                    placeholder="e.g. 10"
                                    className={controlClassName}
                                 />
                              </label>

                              <label className="block">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.common.avg_duration_per_sample')} <span className="text-red">*</span>
                                 </span>
                                 <input
                                    value={formValues.avg_duration_per_sample}
                                    onChange={(event) =>
                                       updateField('avg_duration_per_sample', event.target.value)
                                    }
                                    disabled={isReadOnly}
                                    name="avg_duration_per_sample"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    required
                                    placeholder="e.g. 1.0"
                                    className={controlClassName}
                                 />
                              </label>

                              <label className="block">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.fields.rate_sample_internal')} <span className="text-red">*</span>
                                 </span>
                                 <input
                                    value={formValues.rate_sample_internal}
                                    onChange={(event) =>
                                       updateField('rate_sample_internal', event.target.value)
                                    }
                                    disabled={isReadOnly}
                                    name="rate_sample_internal"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    required
                                    placeholder="e.g. 20.00"
                                    className={controlClassName}
                                 />
                              </label>

                              <label className="block">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.fields.rate_sample_external')} <span className="text-red">*</span>
                                 </span>
                                 <input
                                    value={formValues.rate_sample_external}
                                    onChange={(event) =>
                                       updateField('rate_sample_external', event.target.value)
                                    }
                                    disabled={isReadOnly}
                                    name="rate_sample_external"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    required
                                    placeholder="e.g. 35.00"
                                    className={controlClassName}
                                 />
                              </label>

                              <div className="md:col-span-2 space-y-3 mt-2">
                                 <div className="flex justify-between items-center">
                                    <span className="block text-xs font-semibold text-secondary">
                                       {t('equipment.fields.processing_slots')} <span className="text-red">*</span>
                                    </span>
                                    {!isReadOnly && (
                                       <button
                                          type="button"
                                          onClick={handleAddSlot}
                                          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-selected cursor-pointer active:scale-95 transition-all"
                                       >
                                          {t('equipment.form.add_slot')}
                                       </button>
                                    )}
                                 </div>
                                 {formValues.processing_slots.length === 0 ? (
                                    <div
                                       className={`text-sm py-3 rounded-xl border text-center ${showSlotErrors
                                          ? 'text-red font-semibold bg-light-red/30 border-red'
                                          : 'text-secondary italic bg-field border-light-gray'
                                          }`}
                                    >
                                       {t('equipment.form.no_slots_configured')}
                                    </div>
                                 ) : (
                                    <div className="overflow-x-auto rounded-xl border border-light-gray bg-white">
                                       <table className="w-full text-left text-sm">
                                          <thead>
                                             <tr className="border-b border-light-gray bg-field text-xs font-bold text-secondary">
                                                <th className="px-4 py-3">{t('common.start_time')}</th>
                                                <th className="px-4 py-3">{t('common.end_time')}</th>
                                                <th className="px-4 py-3">{t('equipment.common.max_sample_capacity')}</th>
                                                {!isReadOnly && <th className="px-4 py-3 text-right">{t('common.actions')}</th>}
                                             </tr>
                                          </thead>
                                          <tbody className="divide-y divide-light-gray">
                                             {formValues.processing_slots.map((slot, index) => (
                                                <tr key={index} className="hover:bg-field/50 transition-colors">
                                                   <td className="px-4 py-2">
                                                      <input
                                                         type="time"
                                                         value={slot.start_time}
                                                         onChange={(e) => handleUpdateSlot(index, 'start_time', e.target.value)}
                                                         disabled={isReadOnly}
                                                         required
                                                         className="rounded-lg border border-light-gray bg-white px-2 py-1 outline-none text-sm text-primary w-full max-w-[120px]"
                                                      />
                                                   </td>
                                                   <td className="px-4 py-2">
                                                      <input
                                                         type="time"
                                                         value={slot.end_time}
                                                         onChange={(e) => handleUpdateSlot(index, 'end_time', e.target.value)}
                                                         disabled={isReadOnly}
                                                         required
                                                         className="rounded-lg border border-light-gray bg-white px-2 py-1 outline-none text-sm text-primary w-full max-w-[120px]"
                                                      />
                                                   </td>
                                                   <td className="px-4 py-2">
                                                      <input
                                                         type="number"
                                                         min="1"
                                                         value={slot.max_sample_capacity}
                                                         onChange={(e) => handleUpdateSlot(index, 'max_sample_capacity', e.target.value)}
                                                         disabled={isReadOnly}
                                                         required
                                                         placeholder="e.g. 10"
                                                         className="rounded-lg border border-light-gray bg-white px-2 py-1 outline-none text-sm text-primary w-full max-w-[100px]"
                                                      />
                                                   </td>
                                                   {!isReadOnly && (
                                                      <td className="px-4 py-2 text-right">
                                                         <button
                                                            type="button"
                                                            onClick={() => handleRemoveSlot(index)}
                                                            className="ml-auto rounded-lg bg-light-gray p-1.5 text-red hover:bg-red hover:text-white transition active:scale-95 cursor-pointer flex items-center justify-center"
                                                            title={t('common.delete')}
                                                         >
                                                            <Trash2 size={14} />
                                                         </button>
                                                      </td>
                                                   )}
                                                </tr>
                                             ))}
                                          </tbody>
                                       </table>
                                    </div>
                                 )}
                                 {slotsExceedDailyMax && (
                                    <div className="text-xs text-red font-semibold mt-1">
                                       * {t('equipment.form.slot_capacity_exceeds_max_daily')}
                                    </div>
                                 )}
                              </div>
                           </>
                        ) : (
                           <>
                              <label className="block">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.fields.max_hours_slot_hours')} <span className="text-red">*</span>
                                 </span>
                                 <input
                                    value={formValues.max_hours_slot}
                                    onChange={(event) =>
                                       updateField('max_hours_slot', event.target.value)
                                    }
                                    disabled={isReadOnly}
                                    name="max_hours_slot"
                                    type="number"
                                    min="1"
                                    step="1"
                                    required
                                    placeholder="e.g. 5"
                                    className={controlClassName}
                                 />
                              </label>

                              <label className="block">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.fields.rate_hour_internal')} <span className="text-red">*</span>
                                 </span>
                                 <input
                                    value={formValues.rate_hour_internal}
                                    onChange={(event) =>
                                       updateField('rate_hour_internal', event.target.value)
                                    }
                                    disabled={isReadOnly}
                                    name="rate_hour_internal"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    required
                                    placeholder="e.g. 50.00"
                                    className={controlClassName}
                                 />
                              </label>

                              <label className="block">
                                 <span className="mb-2 block text-xs font-semibold text-secondary">
                                    {t('equipment.fields.rate_hour_external')} <span className="text-red">*</span>
                                 </span>
                                 <input
                                    value={formValues.rate_hour_external}
                                    onChange={(event) =>
                                       updateField('rate_hour_external', event.target.value)
                                    }
                                    disabled={isReadOnly}
                                    name="rate_hour_external"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    required
                                    placeholder="e.g. 80.00"
                                    className={controlClassName}
                                 />
                              </label>
                           </>
                        )}
                     </div>

                     <label className="block">
                        <span className="mb-2 block text-xs font-semibold text-secondary">
                           {t('equipment.common.item_description')}
                        </span>
                        <textarea
                           value={formValues.item_description}
                           onChange={(event) => updateField('item_description', event.target.value)}
                           disabled={isReadOnly}
                           rows={8}
                           name="item_description"
                           placeholder={t('equipment.form.item_description_placeholder')}
                           className={controlClassName}
                        />
                     </label>
                  </div>

               <div className="flex justify-end gap-3 pt-2">
                  {mode === 'view' && (
                     <button
                        type="button"
                        onClick={onEdit}
                        className="rounded-xl bg-primary px-8 py-2.5 font-semibold text-white transition hover:bg-selected cursor-pointer"
                     >
                        {t('common.edit')}
                     </button>
                  )}

                  {mode !== 'view' && (
                     <button
                        type="submit"
                        disabled={isSubmitting}
                        className="rounded-xl bg-primary px-8 py-2.5 font-semibold text-white transition hover:bg-selected active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-primary disabled:active:scale-100 cursor-pointer shadow-xs"
                     >
                        {isSubmitting
                           ? t('common.saving')
                           : activeTab === 'basic' && !isAdditionalComplete
                              ? t('common.next')
                              : t('common.save_changes')}
                     </button>
                  )}
               </div>
            </form>
      </div>
   );
}
