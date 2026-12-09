import { useEffect, useState, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, Edit, Trash2, Download, MapPin, ImageIcon, QrCode, Info, Calendar, Clock, Wrench, Sliders, AlertTriangle } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import LoadError from '../components/LoadError';
import { useErrorPopup } from '../hooks/useErrorPopup';
import ImagePreviewModal from '../components/ImagePreviewModal';
import { resolveAssetUrl } from '../services/auth.api';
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
import { getApiErrorText, type ErrorText } from '../utils/apiMessage';

export default function EquipmentDetails() {
   const { t } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const navigate = useNavigate();
   const { equipmentId } = useParams<{ equipmentId: string }>();

   const [equipment, setEquipment] = useState<EquipmentDetailResponse['equipment'] | null>(null);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<ErrorText | null>(null);
   const [reloadKey, setReloadKey] = useState(0);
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
            setError(null);
            const response = await getEquipmentById(equipmentId);
            if (mounted) {
               setEquipment(response.data.equipment);
            }
         } catch (err: any) {
            if (mounted) {
               setError(getApiErrorText(err, 'equipment.common.unable_to_load_equipment'));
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
   }, [equipmentId, t, reloadKey]);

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
         showActionError(err, 'common.download_failed', 'equipment.management.qr_download_failed');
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
         setShowDeleteModal(false);
         showActionError(err, 'common.delete_failed', 'equipment.management.unable_to_delete_equipment');
      } finally {
         setDeleting(false);
      }
   };

   const statusBadgeStyle = useMemo(() => {
      if (!equipment) return '';
      switch (equipment.status) {
         case 'ACTIVE':
            return 'bg-light-green text-green border-green/20';
         case 'MAINTENANCE':
            return 'bg-light-yellow text-yellow border-yellow/20';
         case 'CALIBRATION':
            return 'bg-light-orange text-orange border-orange/20';
         case 'IN_BREAKDOWN':
            return 'bg-light-red text-red border-red/20';
         default:
            return 'bg-field text-secondary border-light-gray';
      }
   }, [equipment]);

   const statusLabel = useMemo(() => {
      if (!equipment) return '';
      switch (equipment.status) {
         case 'ACTIVE':
            return t('common.active', 'Active');
         case 'MAINTENANCE':
            return t('equipment.common.maintenance', 'Maintenance');
         case 'CALIBRATION':
            return t('equipment.common.calibration', 'Calibration');
         case 'IN_BREAKDOWN':
            return t('equipment.common.in_breakdown', 'In Breakdown');
         default:
            return equipment.status.replaceAll('_', ' ');
      }
   }, [equipment, t]);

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
         <LoadError
            message={error || t('equipment.common.unable_to_load_equipment')}
            onRetry={() => setReloadKey((k) => k + 1)}
         >
            <button
               type="button"
               onClick={() => navigate('/equipment-management')}
               className="cursor-pointer rounded-lg border border-light-gray bg-white px-4 py-2 text-sm font-semibold text-primary transition hover:bg-field active:scale-95"
            >
               {t('equipment.common.back_to_list')}
            </button>
         </LoadError>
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
               <h1 className="text-3xl font-bold text-primary">{t('equipment.common.view_equipment_title')}</h1>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={() => navigate(`/equipment-management/${equipmentId}/edit`)}
                  className="inline-flex items-center gap-2 rounded-xl border border-light-gray bg-white px-5 py-2.5 text-sm font-semibold text-primary shadow-sm hover:bg-field active:scale-95 transition cursor-pointer"
               >
                  <Edit size={16} />
                  {t('common.edit')}
               </button>
               <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-red px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-max active:scale-95 transition cursor-pointer"
               >
                  <Trash2 size={16} />
                  {t('common.delete')}
               </button>
            </div>
         </div>

         {/* Header Cards Grid */}
         <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Left Card: Details Card */}
            <div className="md:col-span-8 rounded-2xl border border-light-gray bg-white p-5 shadow-sm flex flex-col sm:flex-row gap-6 items-center sm:items-start">
               {/* Equipment Image */}
               <button
                  type="button"
                  onClick={() => setShowImagePreview(Boolean(equipment.image_url))}
                  disabled={!equipment.image_url}
                  className="w-35 h-35 shrink-0 overflow-hidden rounded-2xl border border-light-gray bg-field flex items-center justify-center transition hover:border-primary hover:shadow-md active:scale-95 disabled:cursor-default disabled:hover:border-light-gray disabled:hover:shadow-none cursor-zoom-in"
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
               <div className="flex-1 space-y-6 text-center sm:text-left w-full ml-5">
                  <div>
                     <h2 className="text-2xl font-bold text-primary">{equipment.equipment_name}</h2>
                  </div>

                  {/* Status Badge */}
                  <div>
                     <span
                        className={`inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap ${statusBadgeStyle}`}
                     >
                        {statusLabel}
                     </span>
                  </div>

                  {/* Location label */}
                  <div className="flex items-center justify-center sm:justify-start gap-2 text-md text-secondary font-bold">
                     <MapPin size={18} className="shrink-0" />
                     <span>{formattedLocation}</span>
                  </div>
               </div>
            </div>

            {/* Right Card: QR Card */}
            <div className="md:col-span-4 rounded-2xl border border-light-gray bg-white p-5 shadow-sm flex flex-col items-center justify-center">
               <button
                  type="button"
                  onClick={() => setShowQrPreview(Boolean(equipment.qr_url))}
                  disabled={!equipment.qr_url}
                  className="w-22 h-22 border border-light-gray rounded-xl overflow-hidden bg-white flex items-center justify-center shrink-0 transition hover:border-primary hover:shadow-md active:scale-95 disabled:cursor-default disabled:hover:border-light-gray disabled:hover:shadow-none cursor-zoom-in"
                  aria-label={equipment.qr_url ? 'QR code preview' : 'No QR code available'}
               >
                  {equipment.qr_url ? (
                     <img
                        src={resolveAssetUrl(equipment.qr_url)}
                        alt={t('equipment.management.qr_code_alt')}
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
                  {t('equipment.management.download_qr')}
               </button>
            </div>
         </div>

         {/* Navigation Tabs Bar */}
         <div className="flex items-center justify-between gap-3 border-b border-light-gray pb-1 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-2 overflow-x-auto min-w-0">
               <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'overview'
                        ? 'border-primary text-primary bg-white shadow-2xs'
                        : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Info size={15} className={activeTab === 'overview' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('equipment.management.overview') || 'Overview'}</span>
               </button>
               <button
                  type="button"
                  onClick={() => setActiveTab('availability')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'availability'
                        ? 'border-primary text-primary bg-white shadow-2xs'
                        : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Calendar size={15} className={activeTab === 'availability' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('equipment.common.manage_availability') || 'Manage Availability'}</span>
               </button>
               <button
                  type="button"
                  onClick={() => setActiveTab('usage')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'usage'
                        ? 'border-primary text-primary bg-white shadow-2xs'
                        : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Clock size={15} className={activeTab === 'usage' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('equipment.common.usage_logs') || 'Usage Logs'}</span>
               </button>
               <button
                  type="button"
                  onClick={() => setActiveTab('maintenance')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'maintenance'
                        ? 'border-primary text-primary bg-white shadow-2xs'
                        : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Wrench size={15} className={activeTab === 'maintenance' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('equipment.common.maintenance_history') || 'Maintenance'}</span>
               </button>
               <button
                  type="button"
                  onClick={() => setActiveTab('calibration')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'calibration'
                        ? 'border-primary text-primary bg-white shadow-2xs'
                        : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Sliders size={15} className={activeTab === 'calibration' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('equipment.common.calibration_history') || 'Calibration'}</span>
               </button>
               <button
                  type="button"
                  onClick={() => setActiveTab('breakdown')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'breakdown'
                        ? 'border-primary text-primary bg-white shadow-2xs'
                        : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <AlertTriangle size={15} className={activeTab === 'breakdown' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('equipment.common.breakdown_history') || 'Breakdowns'}</span>
               </button>
            </div>
         </div>

         {/* Tab Panel Content */}
         <div>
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

         {/* Confirm Delete Modal */}
         <ConfirmModal
            open={showDeleteModal}
            title={t('common.confirm_delete')}
            message={t('equipment.management.delete_equipment_confirmation_message', {
               equipment_name: equipment.equipment_name,
            })}
            confirmLabel={t('common.delete')}
            cancelLabel={t('common.cancel')}
            loading={deleting}
            onCancel={() => setShowDeleteModal(false)}
            onConfirm={handleDeleteConfirm}
         />
         {errorPopup}

         <ImagePreviewModal
            open={showImagePreview}
            src={resolveAssetUrl(equipment.image_url)}
            alt={equipment.equipment_name}
            title={t('equipment.common.image') || 'Image preview'}
            onClose={() => setShowImagePreview(false)}
         />

         <ImagePreviewModal
            open={showQrPreview}
            src={resolveAssetUrl(equipment.qr_url)}
            alt={t('equipment.management.qr_code_alt')}
            title={t('equipment.common.qr_information') || 'QR preview'}
            onClose={() => setShowQrPreview(false)}
         />
      </div>
   );
}
