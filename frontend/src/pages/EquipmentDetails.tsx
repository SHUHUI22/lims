import { useEffect, useState, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, Edit, Trash2, Download, MapPin, ImageIcon, QrCode } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import ImagePreviewModal from '../components/ImagePreviewModal';
import {
   getEquipmentById,
   deleteEquipment,
   type EquipmentDetailResponse,
} from '../services/equipment.management';
import OverviewTab from '../components/equipment/tabs/OverviewTab';
import UsageLogsTab from '../components/equipment/tabs/UsageLogsTab';
import MaintenanceHistoryTab from '../components/equipment/tabs/MaintenanceHistoryTab';
import CalibrationHistoryTab from '../components/equipment/tabs/CalibrationHistoryTab';
import BreakdownHistoryTab from '../components/equipment/tabs/BreakdownHistoryTab';
import BlockedSchedulesTab from '../components/equipment/tabs/BlockedSchedulesTab';

const backendOrigin = 'http://localhost:3000';

const resolveAssetUrl = (value?: string | null) => {
   if (!value) return '';
   return value.startsWith('http://') || value.startsWith('https://')
      ? value
      : `${backendOrigin}${value}`;
};

export default function EquipmentDetails() {
   const { t } = useTranslation();
   const navigate = useNavigate();
   const { equipmentId } = useParams<{ equipmentId: string }>();

   const [equipment, setEquipment] = useState<EquipmentDetailResponse['equipment'] | null>(null);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [activeTab, setActiveTab] = useState<
      'overview' | 'availability' | 'usage' | 'maintenance' | 'calibration' | 'breakdown'
   >('overview');
   const [showDeleteModal, setShowDeleteModal] = useState(false);
   const [deleting, setDeleting] = useState(false);
   const [showImagePreview, setShowImagePreview] = useState(false);
   const [showQrPreview, setShowQrPreview] = useState(false);

   useEffect(() => {
      let mounted = true;
      const loadEquipmentData = async () => {
         if (!equipmentId) return;
         try {
            setLoading(true);
            setError('');
            const response = await getEquipmentById(equipmentId);
            if (mounted) {
               setEquipment(response.data.equipment);
            }
         } catch (err: any) {
            if (mounted) {
               const code = err?.response?.data?.code;
               setError(code ? t(code) : t('unable_to_load_equipment'));
            }
         } finally {
            if (mounted) {
               setLoading(false);
            }
         }
      };

      void loadEquipmentData();
      return () => {
         mounted = false;
      };
   }, [equipmentId, t]);

   const handleDownloadQr = async () => {
      if (!equipment?.qr_url) return;
      try {
         const url = resolveAssetUrl(equipment.qr_url);
         const res = await fetch(url, { mode: 'cors' });
         if (!res.ok) {
            throw new Error(`QR download failed with status ${res.status}`);
         }
         const blob = await res.blob();
         const blobUrl = URL.createObjectURL(blob);
         const link = document.createElement('a');
         link.href = blobUrl;
         link.download = `${equipment.equipment_name.replace(/[\\/:*?"<>|]+/g, '_')}_QR.png`;
         document.body.appendChild(link);
         link.click();
         document.body.removeChild(link);
         window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      } catch (err) {
         console.error('Failed to download QR code', err);
      }
   };

   const handleDeleteConfirm = async () => {
      if (!equipmentId) return;
      try {
         setDeleting(true);
         await deleteEquipment(equipmentId);
         setShowDeleteModal(false);
         navigate('/equipment-management');
      } catch (err: any) {
         const code = err?.response?.data?.code;
         setError(code ? t(code) : t('unable_to_delete_laboratory'));
         setShowDeleteModal(false);
      } finally {
         setDeleting(false);
      }
   };

   const statusBadgeStyle = useMemo(() => {
      if (!equipment) return '';
      switch (equipment.status) {
         case 'ACTIVE':
            return 'bg-emerald-50 text-green border-green';
         case 'MAINTENANCE':
            return 'bg-yellow-50 text-yellow border-yellow';
         case 'CALIBRATION':
            return 'bg-amber-50 text-orange border-orange';
         case 'IN_BREAKDOWN':
            return 'bg-red-50 text-red border-red';
         default:
            return 'bg-field text-secondary border-light-gray';
      }
   }, [equipment]);

   const statusLabel = useMemo(() => {
      if (!equipment) return '';
      return equipment.status.replaceAll('_', ' ');
   }, [equipment]);

   const formattedLocation = useMemo(() => {
      if (!equipment) return '';
      const labName = equipment.lab_name || '';
      const labLoc = equipment.lab_location || '';
      return labLoc ? `${labName}, ${labLoc}` : `${labName}`;
   }, [equipment]);

   if (loading) {
      return (
         <div className="flex h-full items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
         </div>
      );
   }

   if (error || !equipment) {
      return (
         <div className="flex h-full flex-col items-center justify-center space-y-4">
            <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-red-700 shadow-sm max-w-md">
               <h2 className="text-lg font-bold mb-2">{t('error')}</h2>
               <p className="text-sm">{error || t('unable_to_load_equipment')}</p>
            </div>
            <button
               onClick={() => navigate('/equipment-management')}
               className="rounded-xl bg-primary px-6 py-2.5 font-semibold text-white transition hover:bg-selected cursor-pointer active:scale-95"
            >
               {t('back_to_list')}
            </button>
         </div>
      );
   }

   return (
      <div className="flex flex-col space-y-5 pb-6">
         {/* Top bar */}
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={() => navigate('/equipment-management')}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
               >
                  <ChevronLeft size={20} />
               </button>
               <h1 className="text-3xl font-bold text-primary">{t('view_equipment_title')}</h1>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={() => navigate(`/equipment-management/${equipmentId}/edit`)}
                  className="inline-flex items-center gap-2 rounded-xl border border-light-gray bg-white px-5 py-2.5 text-sm font-semibold text-primary shadow-sm hover:bg-field active:scale-95 transition cursor-pointer"
               >
                  <Edit size={16} />
                  {t('edit')}
               </button>
               <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-red px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-max active:scale-95 transition cursor-pointer"
               >
                  <Trash2 size={16} />
                  {t('delete')}
               </button>
            </div>
         </div>

         {/* Header Cards Grid */}
         <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Left Card: Details Card */}
            <div className="md:col-span-8 rounded-2xl border border-light-gray bg-white p-6 shadow-sm flex flex-col sm:flex-row gap-6 items-center sm:items-start">
               {/* Equipment Image */}
               <button
                  type="button"
                  onClick={() => setShowImagePreview(Boolean(equipment.image_url))}
                  disabled={!equipment.image_url}
                  className="w-40 h-40 shrink-0 overflow-hidden rounded-2xl border border-light-gray bg-field flex items-center justify-center transition hover:border-primary hover:shadow-md active:scale-95 disabled:cursor-default disabled:hover:border-light-gray disabled:hover:shadow-none cursor-zoom-in"
                  aria-label={
                     equipment.image_url
                        ? `${equipment.equipment_name} image preview`
                        : 'No image available'
                  }
               >
                  {equipment.image_url ? (
                     <img
                        src={resolveAssetUrl(equipment.image_url)}
                        alt={equipment.equipment_name}
                        className="h-full w-full object-cover"
                     />
                  ) : (
                     <ImageIcon size={32} className="text-secondary" />
                  )}
               </button>

               {/* Equipment Main Info */}
               <div className="flex-1 space-y-8 text-center sm:text-left w-full ml-5">
                  <div>
                     <h2 className="text-3xl font-bold text-primary">{equipment.equipment_name}</h2>
                  </div>

                  {/* Status Badge */}
                  <div>
                     <span
                        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold border ${statusBadgeStyle}`}
                     >
                        {statusLabel}
                     </span>
                  </div>

                  {/* Location label */}
                  <div className="flex items-center justify-center sm:justify-start gap-2 text-md text-secondary">
                     <MapPin size={18} className="shrink-0" />
                     <span>{formattedLocation}</span>
                  </div>
               </div>
            </div>

            {/* Right Card: QR Card */}
            <div className="md:col-span-4 rounded-2xl border border-light-gray bg-white p-6 shadow-sm flex flex-col items-center justify-center">
               <button
                  type="button"
                  onClick={() => setShowQrPreview(Boolean(equipment.qr_url))}
                  disabled={!equipment.qr_url}
                  className="w-28 h-28 border border-light-gray rounded-xl overflow-hidden bg-white flex items-center justify-center shrink-0 transition hover:border-primary hover:shadow-md active:scale-95 disabled:cursor-default disabled:hover:border-light-gray disabled:hover:shadow-none cursor-zoom-in"
                  aria-label={equipment.qr_url ? 'QR code preview' : 'No QR code available'}
               >
                  {equipment.qr_url ? (
                     <img
                        src={resolveAssetUrl(equipment.qr_url)}
                        alt="QR Code"
                        className="h-full w-full object-contain"
                     />
                  ) : (
                     <QrCode size={32} className="text-secondary" />
                  )}
               </button>

               <button
                  type="button"
                  onClick={handleDownloadQr}
                  disabled={!equipment.qr_url}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-light-gray bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-selected active:scale-95 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
               >
                  <Download size={18} />
                  {t('download_qr')}
               </button>
            </div>
         </div>

         {/* Navigation Tabs */}
         <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden">
            <div className="flex border-b border-light-gray px-6 overflow-x-auto whitespace-nowrap scrollbar-none">
               <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className={`border-b-2 px-4 py-4 text-sm font-semibold transition cursor-pointer ${
                     activeTab === 'overview'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-secondary hover:text-primary'
                  }`}
               >
                  {t('overview') || 'Overview'}
               </button>
               <button
                  type="button"
                  onClick={() => setActiveTab('availability')}
                  className={`border-b-2 px-4 py-4 text-sm font-semibold transition cursor-pointer ${
                     activeTab === 'availability'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-secondary hover:text-primary'
                  }`}
               >
                  {t('manage_availability') || 'Manage Availability'}
               </button>
               <button
                  type="button"
                  onClick={() => setActiveTab('usage')}
                  className={`border-b-2 px-4 py-4 text-sm font-semibold transition cursor-pointer ${
                     activeTab === 'usage'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-secondary hover:text-primary'
                  }`}
               >
                  {t('usage_logs') || 'Usage Logs'}
               </button>
               <button
                  type="button"
                  onClick={() => setActiveTab('maintenance')}
                  className={`border-b-2 px-4 py-4 text-sm font-semibold transition cursor-pointer ${
                     activeTab === 'maintenance'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-secondary hover:text-primary'
                  }`}
               >
                  {t('maintenance_history') || 'Maintenance'}
               </button>
               <button
                  type="button"
                  onClick={() => setActiveTab('calibration')}
                  className={`border-b-2 px-4 py-4 text-sm font-semibold transition cursor-pointer ${
                     activeTab === 'calibration'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-secondary hover:text-primary'
                  }`}
               >
                  {t('calibration_history') || 'Calibration'}
               </button>
               <button
                  type="button"
                  onClick={() => setActiveTab('breakdown')}
                  className={`border-b-2 px-4 py-4 text-sm font-semibold transition cursor-pointer ${
                     activeTab === 'breakdown'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-secondary hover:text-primary'
                  }`}
               >
                  {t('breakdown_history') || 'Breakdowns'}
               </button>
            </div>

            {/* Tab Panel Content */}
            <div className="p-5">
               {activeTab === 'overview' && <OverviewTab equipment={equipment} />}
               {activeTab === 'availability' && equipmentId && (
                  <BlockedSchedulesTab equipmentId={equipmentId} />
               )}
               {activeTab === 'usage' && equipmentId && <UsageLogsTab equipmentId={equipmentId} />}
               {activeTab === 'maintenance' && equipmentId && (
                  <MaintenanceHistoryTab equipmentId={equipmentId} />
               )}
               {activeTab === 'calibration' && equipmentId && (
                  <CalibrationHistoryTab equipmentId={equipmentId} />
               )}
               {activeTab === 'breakdown' && equipmentId && (
                  <BreakdownHistoryTab equipmentId={equipmentId} />
               )}
            </div>
         </div>

         {/* Confirm Delete Modal */}
         <ConfirmModal
            open={showDeleteModal}
            title={t('confirm_delete')}
            message={t('delete_equipment_confirmation_message', {
               equipment_name: equipment.equipment_name,
            })}
            confirmLabel={t('delete')}
            cancelLabel={t('cancel')}
            loading={deleting}
            onCancel={() => setShowDeleteModal(false)}
            onConfirm={handleDeleteConfirm}
         />

         <ImagePreviewModal
            open={showImagePreview}
            src={resolveAssetUrl(equipment.image_url)}
            alt={equipment.equipment_name}
            title={t('image') || 'Image preview'}
            onClose={() => setShowImagePreview(false)}
         />

         <ImagePreviewModal
            open={showQrPreview}
            src={resolveAssetUrl(equipment.qr_url)}
            alt="QR Code"
            title={t('qr_information') || 'QR preview'}
            onClose={() => setShowQrPreview(false)}
         />
      </div>
   );
}
