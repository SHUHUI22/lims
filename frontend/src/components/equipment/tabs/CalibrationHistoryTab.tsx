import { useEffect, useState, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
   getEquipmentCalibrationHistory,
   createEquipmentCalibration,
   updateEquipmentCalibration,
   deleteEquipmentCalibration,
   type CalibrationHistory,
} from '../../../services/equipment.management';
import { formatDate, filterByDateRange } from '../../../utils/dateUtils';
import { Plus, Trash2, Pencil, ExternalLink, FileUp, FileText } from 'lucide-react';
import { resolveAssetUrl } from '../../../services/auth.api';
import TabLoadingSpinner from './shared/TabLoadingSpinner';
import TabError from './shared/TabError';
import DateRangeFilter from './shared/DateRangeFilter';
import ModalFooter from './shared/ModalFooter';
import TablePagination from './shared/TablePagination';
import ConfirmModal from '../../ConfirmModal';
import { getApiErrorText, type ErrorText } from '../../../utils/apiMessage';
import { useErrorPopup } from '../../../hooks/useErrorPopup';
import { DOCUMENT_ACCEPT } from '../../../utils/validationRules';

export type CalibrationHistoryTabProps = {
   equipmentId: string;
};

const PAGE_SIZE = 4;

export default function CalibrationHistoryTab({ equipmentId }: CalibrationHistoryTabProps) {
   const { t } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const [history, setHistory] = useState<CalibrationHistory[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<ErrorText | null>(null);

   const [fromDate, setFromDate] = useState<string>('');
   const [toDate, setToDate] = useState<string>('');
   const [page, setPage] = useState(1);

   const [showModal, setShowModal] = useState(false);
   const [editingRecord, setEditingRecord] = useState<CalibrationHistory | null>(null);

   const [formDate, setFormDate] = useState('');
   const [formCalibratedBy, setFormCalibratedBy] = useState('');
   const [formCertificateNo, setFormCertificateNo] = useState('');
   const [formNextCalibration, setFormNextCalibration] = useState('');
   const [formFileName, setFormFileName] = useState('');
   const [certificateFile, setCertificateFile] = useState<File | null>(null);
   const fileInputRef = useRef<HTMLInputElement>(null);

   // Delete confirmation states
   const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
   const [isDeleting, setIsDeleting] = useState(false);

   const fetchHistory = async () => {
      try {
         setLoading(true);
         const response = await getEquipmentCalibrationHistory(equipmentId);
         setHistory(response.data);
         setError(null);
      } catch (err: any) {
         setError(getApiErrorText(err, 'equipment.calibration.load_failed'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      void fetchHistory();
   }, [equipmentId]);

   const filteredHistory = useMemo(
      () => filterByDateRange(history, (item) => item.date, fromDate, toDate),
      [history, fromDate, toDate]
   );

   const paginatedHistory = useMemo(
      () => filteredHistory.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      [filteredHistory, page]
   );

   const handleAddClick = () => {
      setEditingRecord(null);
      setFormDate(new Date().toISOString().split('T')[0]);
      setFormCalibratedBy('');
      setFormCertificateNo('');
      setFormNextCalibration(
         new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      );
      setFormFileName('');
      setCertificateFile(null);
      setShowModal(true);
   };

   const handleEditClick = (record: CalibrationHistory) => {
      setEditingRecord(record);
      setFormDate(record.date);
      setFormCalibratedBy(record.calibrated_by);
      setFormCertificateNo(record.certificate_no);
      setFormNextCalibration(record.next_calibration);
      setFormFileName(record.file_url ? 'certificate.pdf' : '');
      setCertificateFile(null);
      setShowModal(true);
   };

   const handleDeleteClick = (id: string) => {
      setDeleteTargetId(id);
   };

   const handleDeleteConfirm = async () => {
      if (!deleteTargetId) return;
      try {
         setIsDeleting(true);
         await deleteEquipmentCalibration(equipmentId, deleteTargetId);
         setHistory((prev) => prev.filter((item) => item.calibration_id !== deleteTargetId));
         setDeleteTargetId(null);
      } catch (err) {
         setDeleteTargetId(null);
         showActionError(err, 'common.delete_failed', 'equipment.calibration.failed_delete_calibration_record');
      } finally {
         setIsDeleting(false);
      }
   };

   const handleFormSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
         const payload = {
            date: formDate,
            calibrated_by: formCalibratedBy,
            certificate_no: formCertificateNo,
            next_calibration: formNextCalibration,
            file_url: formFileName ? (editingRecord?.file_url || null) : null,
            file: certificateFile,
         };

         if (editingRecord) {
            const response = await updateEquipmentCalibration(
               equipmentId,
               editingRecord.calibration_id,
               payload
            );
            setHistory((prev) =>
               prev.map((item) =>
                  item.calibration_id === editingRecord.calibration_id ? response.data : item
               )
            );
         } else {
            const response = await createEquipmentCalibration(equipmentId, payload);
            setHistory((prev) => [response.data, ...prev]);
         }
         setShowModal(false);
      } catch (err) {
         showActionError(err, 'common.save_failed', 'equipment.calibration.failed_save_calibration_record');
      }
   };

   if (loading) return <TabLoadingSpinner />;
   if (error) return <TabError message={error} onRetry={() => void fetchHistory()} />;

   return (
      <div className="space-y-4">
         {errorPopup}
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h3 className="text-lg font-bold text-primary">{t('equipment.common.calibration_history')}</h3>
            <div className="flex flex-wrap items-center gap-3">
               <DateRangeFilter
                  fromDate={fromDate}
                  toDate={toDate}
                  onFromChange={(v) => {
                     setFromDate(v);
                     setPage(1);
                  }}
                  onToChange={(v) => {
                     setToDate(v);
                     setPage(1);
                  }}
                  onClear={() => {
                     setFromDate('');
                     setToDate('');
                     setPage(1);
                  }}
               />
               <button
                  type="button"
                  onClick={handleAddClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-selected active:scale-95 transition cursor-pointer"
               >
                  <Plus size={14} />
                  {t('equipment.common.add_record')}
               </button>
            </div>
         </div>

         <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
            <div className="overflow-x-auto">
               <table className="w-full text-left border-collapse">
                  <thead>
                     <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                        <th className="px-6 py-3.5">{t('equipment.calibration.date_calibrated')}</th>
                        <th className="px-4 py-3.5">{t('equipment.calibration.calibrated_by')}</th>
                        <th className="px-4 py-3.5">{t('equipment.calibration.certificate_no')}</th>
                        <th className="px-4 py-3.5">{t('equipment.calibration.next_calibration')}</th>
                        <th className="px-4 py-3.5 text-center">{t('common.status')}</th>
                        <th className="px-6 py-3.5 text-right">{t('common.actions')}</th>
                     </tr>
                  </thead>
                  <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                     {paginatedHistory.length === 0 ? (
                        <tr>
                           <td className="px-6 py-8 text-center text-secondary font-medium" colSpan={6}>
                              {t('equipment.calibration.no_calibration_history')}
                           </td>
                        </tr>
                     ) : (
                        paginatedHistory.map((record) => (
                           <tr
                              key={record.calibration_id}
                              className="hover:bg-slate-50/50 transition"
                           >
                              <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">
                                 {formatDate(record.date)}
                              </td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary">{record.calibrated_by}</td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary">
                                 {record.file_url ? (
                                    <a
                                       href={resolveAssetUrl(record.file_url)}
                                       target="_blank"
                                       rel="noreferrer"
                                       className="inline-flex items-center gap-1 font-mono text-primary hover:text-selected hover:underline"
                                    >
                                       {record.certificate_no}
                                       <ExternalLink size={14} className="text-secondary" />
                                    </a>
                                 ) : (
                                    <span className="font-mono font-semibold">
                                       {record.certificate_no}
                                    </span>
                                 )}
                              </td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">
                                 {formatDate(record.next_calibration)}
                              </td>
                              <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap ${record.status === 'VALID' ? 'bg-light-green border-green/20 text-green' : 'bg-light-red border-red/20 text-red'}`}
                                 >
                                    {record.status === 'VALID' ? t('equipment.calibration.valid', 'Valid') : t('common.status_expired', 'Expired')}
                                 </span>
                              </td>
                              <td className="px-6 py-3.5 align-middle text-right whitespace-nowrap">
                                 <div className="flex items-center justify-end gap-2">
                                    <button
                                       type="button"
                                       onClick={() => handleEditClick(record)}
                                       className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                       title={t('common.edit')}
                                    >
                                       <Pencil size={18} />
                                    </button>
                                    <button
                                       type="button"
                                       onClick={() => handleDeleteClick(record.calibration_id)}
                                       className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-light-red active:scale-95 cursor-pointer flex items-center justify-center"
                                       title={t('common.delete')}
                                    >
                                       <Trash2 size={18} />
                                    </button>
                                 </div>
                              </td>
                           </tr>
                        ))
                     )}
                  </tbody>
               </table>
            </div>

            {/* Pagination (card footer) */}
            {filteredHistory.length > PAGE_SIZE && (
               <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                  <TablePagination
                     page={page}
                     pageSize={PAGE_SIZE}
                     total={filteredHistory.length}
                     onPageChange={setPage}
                     className="w-full"
                  />
               </div>
            )}
         </div>

         {/* Add/Edit Modal */}
         {showModal && (
            <div
               className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
               onClick={() => setShowModal(false)}
            >
               <div
                  className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
               >
                  {/* Modal Header */}
                  <div className="p-5 border-b border-light-gray bg-field shrink-0">
                     <h3 className="text-2xl font-semibold text-primary">
                        {editingRecord ? t('equipment.calibration.edit_calibration_record', 'Edit Calibration Record') : t('equipment.calibration.add_calibration_record', 'Add Calibration Record')}
                     </h3>
                  </div>

                  {/* Modal Body & Footer */}
                  <form onSubmit={handleFormSubmit} className="flex flex-col flex-1 min-h-0">
                     <div className="p-6 space-y-4 overflow-y-auto flex-1">
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('equipment.calibration.date_calibrated')} <span className="text-red">*</span>
                           </label>
                           <input
                              type="date"
                              required
                              value={formDate}
                              onChange={(e) => setFormDate(e.target.value)}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:scale-110"
                           />
                        </div>

                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('equipment.calibration.calibrated_by')} <span className="text-red">*</span>
                           </label>
                           <input
                              type="text"
                              required
                              value={formCalibratedBy}
                              onChange={(e) => setFormCalibratedBy(e.target.value)}
                              placeholder="e.g. Standards Labs Inc."
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>

                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('equipment.calibration.certificate_no')} <span className="text-red">*</span>
                           </label>
                           <input
                              type="text"
                              required
                              value={formCertificateNo}
                              onChange={(e) => setFormCertificateNo(e.target.value)}
                              placeholder="e.g. CAL-2026-XXXX"
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>

                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('equipment.calibration.next_calibration')} <span className="text-red">*</span>
                           </label>
                           <input
                              type="date"
                              required
                              min={formDate}
                              value={formNextCalibration}
                              onChange={(e) => setFormNextCalibration(e.target.value)}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:scale-110"
                           />
                        </div>

                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('equipment.calibration.upload_certificate_file')}
                           </label>
                           {certificateFile || (editingRecord?.file_url && formFileName) ? (
                              <div className="flex items-center justify-between gap-3 rounded-xl border border-light-gray bg-field/60 hover:bg-white hover:border-primary/40 px-3 py-2 text-xs text-primary transition shadow-2xs">
                                 <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-light-gray text-primary">
                                       <FileText size={16} />
                                    </div>
                                    <span
                                       className="font-semibold truncate text-xs text-primary"
                                       title={
                                          certificateFile
                                             ? certificateFile.name
                                             : editingRecord?.file_url
                                             ? editingRecord.file_url.split('/').pop() || formFileName
                                             : formFileName
                                       }
                                    >
                                       {certificateFile
                                          ? certificateFile.name
                                          : editingRecord?.file_url
                                          ? editingRecord.file_url.split('/').pop() || formFileName
                                          : formFileName}
                                    </span>
                                 </div>
                                 <div className="flex items-center gap-1 shrink-0">
                                    {editingRecord?.file_url && !certificateFile && (
                                       <a
                                          href={resolveAssetUrl(editingRecord.file_url)}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-secondary hover:text-selected transition p-1.5 rounded-lg hover:bg-light-gray/60 cursor-pointer flex items-center gap-1 text-xs font-semibold"
                                          title={t('equipment.calibration.preview', 'Preview')}
                                       >
                                          <ExternalLink size={14} />
                                       </a>
                                    )}
                                    <button
                                       type="button"
                                       onClick={() => fileInputRef.current?.click()}
                                       className="text-secondary/70 hover:text-primary transition p-1.5 rounded-lg hover:bg-light-gray/60 cursor-pointer text-xs font-semibold"
                                       title={t('common.change', 'Change')}
                                    >
                                       {t('common.change', 'Change')}
                                    </button>
                                    <button
                                       type="button"
                                       onClick={() => {
                                          setCertificateFile(null);
                                          setFormFileName('');
                                          if (fileInputRef.current) fileInputRef.current.value = '';
                                       }}
                                       className="text-secondary/70 hover:text-red transition p-1.5 rounded-lg hover:bg-light-red/30 cursor-pointer"
                                       title={t('common.remove', 'Remove')}
                                    >
                                       <Trash2 size={14} />
                                    </button>
                                 </div>
                                 <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept={DOCUMENT_ACCEPT}
                                    className="hidden"
                                    onChange={(e) => {
                                       const file = e.target.files?.[0] || null;
                                       setCertificateFile(file);
                                       setFormFileName(file?.name || '');
                                    }}
                                 />
                              </div>
                           ) : (
                              <div className="border-2 border-dashed border-light-gray rounded-xl px-4 py-3.5 flex items-center justify-center gap-2 hover:border-primary transition relative bg-slate-50/50 cursor-pointer group">
                                 <FileUp size={18} className="text-secondary group-hover:text-primary transition-colors shrink-0" />
                                 <span className="text-xs font-semibold text-secondary group-hover:text-primary transition-colors truncate">
                                    {t('common.select_or_drop_file', 'Select or drop file here')}
                                 </span>
                                 <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept={DOCUMENT_ACCEPT}
                                    className="absolute inset-0 opacity-0 cursor-pointer"
                                    onChange={(e) => {
                                       const file = e.target.files?.[0] || null;
                                       setCertificateFile(file);
                                       setFormFileName(file?.name || '');
                                    }}
                                 />
                              </div>
                           )}
                        </div>
                     </div>

                     <ModalFooter
                        onCancel={() => setShowModal(false)}
                        submitLabel={editingRecord ? 'common.save_changes' : 'common.save'}
                     />
                  </form>
               </div>
            </div>
         )}
         {/* Confirm Delete Modal */}
         <ConfirmModal
            open={deleteTargetId !== null}
            title={t('common.confirm_delete') || 'Confirm Delete'}
            message={t('equipment.calibration.delete_calibration_record_confirmation')}
            confirmLabel={t('common.delete') || 'Delete'}
            cancelLabel={t('common.cancel') || 'Cancel'}
            loading={isDeleting}
            onCancel={() => setDeleteTargetId(null)}
            onConfirm={handleDeleteConfirm}
         />
      </div>
   );
}
