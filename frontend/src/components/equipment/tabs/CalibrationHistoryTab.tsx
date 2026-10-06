import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   getEquipmentCalibrationHistory,
   createEquipmentCalibration,
   updateEquipmentCalibration,
   deleteEquipmentCalibration,
   type CalibrationHistory,
} from '../../../services/equipment.management';
import { formatDate, filterByDateRange, downloadCsv } from '../../../utils/dateUtils';
import { Plus, Trash2, Edit3, ExternalLink } from 'lucide-react';
import { resolveAssetUrl } from '../../../services/auth.api';
import TabLoadingSpinner from './shared/TabLoadingSpinner';
import TabError from './shared/TabError';
import DateRangeFilter from './shared/DateRangeFilter';
import ExportCsvButton from './shared/ExportCsvButton';
import ModalFooter from './shared/ModalFooter';
import TablePagination from './shared/TablePagination';
import ConfirmModal from '../../ConfirmModal';

export type CalibrationHistoryTabProps = {
   equipmentId: string;
};

const PAGE_SIZE = 4;

export default function CalibrationHistoryTab({ equipmentId }: CalibrationHistoryTabProps) {
   const { t } = useTranslation();
   const [history, setHistory] = useState<CalibrationHistory[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<string | null>(null);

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

   // Delete confirmation states
   const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
   const [isDeleting, setIsDeleting] = useState(false);

   const fetchHistory = async () => {
      try {
         setLoading(true);
         const response = await getEquipmentCalibrationHistory(equipmentId);
         setHistory(response.data || []);
         setError(null);
      } catch (err: any) {
         setError('Failed to fetch calibration history.');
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

   const handleExportCsv = () => {
      downloadCsv(
         `equipment_calibration_history_${equipmentId}`,
         ['Date Calibrated', 'Calibrated By', 'Certificate No', 'Next Calibration', 'Status'],
         filteredHistory.map((item) => [
            item.date,
            item.calibrated_by,
            item.certificate_no,
            item.next_calibration,
            item.status,
         ])
      );
   };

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
         alert(t('failed_delete_calibration_record'));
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
         alert(t('failed_save_calibration_record'));
      }
   };

   if (loading) return <TabLoadingSpinner />;
   if (error) return <TabError message={error} />;

   return (
      <div className="space-y-4">
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h3 className="text-lg font-bold text-primary">{t('calibration_history')}</h3>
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
               <ExportCsvButton onClick={handleExportCsv} disabled={filteredHistory.length === 0} />
               <button
                  type="button"
                  onClick={handleAddClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-selected active:scale-95 transition cursor-pointer"
               >
                  <Plus size={14} />
                  {t('add_record')}
               </button>
            </div>
         </div>

         <div className="overflow-x-auto rounded-2xl border border-light-gray shadow-sm">
            <table className="min-w-full">
               <thead className="bg-field">
                  <tr className="text-left text-sm font-semibold text-secondary">
                     <th className="px-6 py-3">{t('date_calibrated')}</th>
                     <th className="px-6 py-3">{t('calibrated_by')}</th>
                     <th className="px-6 py-3">{t('certificate_no')}</th>
                     <th className="px-6 py-3">{t('next_calibration')}</th>
                     <th className="px-6 py-3">{t('status')}</th>
                     <th className="px-6 py-3 text-right">{t('actions')}</th>
                  </tr>
               </thead>
               <tbody className="bg-white">
                  {paginatedHistory.length === 0 ? (
                     <tr>
                        <td className="px-6 py-8 text-center text-secondary" colSpan={6}>
                           {t('no_calibration_history')}
                        </td>
                     </tr>
                  ) : (
                     paginatedHistory.map((record) => (
                        <tr
                           key={record.calibration_id}
                           className="border-b border-light-gray bg-white text-primary hover:bg-gray-50 last:border-b-0"
                        >
                           <td className="px-6 py-4 whitespace-nowrap">
                              {formatDate(record.date)}
                           </td>
                           <td className="px-6 py-4">{record.calibrated_by}</td>
                           <td className="px-6 py-4">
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
                           <td className="px-6 py-4 whitespace-nowrap">
                              {formatDate(record.next_calibration)}
                           </td>
                           <td className="px-6 py-4">
                              <span
                                 className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold border ${record.status === 'VALID' ? 'bg-light-green border-green text-green' : 'bg-light-red border-red text-red'}`}
                              >
                                 {t(record.status === 'VALID' ? 'valid' : 'expired')}
                              </span>
                           </td>
                           <td className="px-6 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                 <button
                                    type="button"
                                    onClick={() => handleEditClick(record)}
                                    className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
                                 >
                                    <Edit3 size={18} />
                                 </button>
                                 <button
                                    type="button"
                                    onClick={() => handleDeleteClick(record.calibration_id)}
                                    className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-red-max active:scale-95 cursor-pointer"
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

         <TablePagination
            page={page}
            pageSize={PAGE_SIZE}
            total={filteredHistory.length}
            onPageChange={setPage}
            onPrev={() => setPage((p) => Math.max(1, p - 1))}
            onNext={() => setPage((p) => p + 1)}
         />

         {showModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4">
               <form
                  onSubmit={handleFormSubmit}
                  className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
               >
                  <div className="border-b border-light-gray pb-3">
                     <h3 className="text-lg font-bold text-primary">
                        {editingRecord ? t('edit_calibration_record') : t('add_calibration_record')}
                     </h3>
                  </div>
                  <div className="space-y-3">
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('date_calibrated')}
                        </span>
                        <input
                           type="date"
                           required
                           value={formDate}
                           onChange={(e) => setFormDate(e.target.value)}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary cursor-pointer"
                        />
                     </label>
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('calibrated_by')}
                        </span>
                        <input
                           type="text"
                           required
                           value={formCalibratedBy}
                           onChange={(e) => setFormCalibratedBy(e.target.value)}
                           placeholder="e.g. Standards Labs Inc."
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary"
                        />
                     </label>
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('certificate_no')}
                        </span>
                        <input
                           type="text"
                           required
                           value={formCertificateNo}
                           onChange={(e) => setFormCertificateNo(e.target.value)}
                           placeholder="e.g. CAL-2026-XXXX"
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary"
                        />
                     </label>
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('next_calibration')}
                        </span>
                        <input
                           type="date"
                           required
                           value={formNextCalibration}
                           onChange={(e) => setFormNextCalibration(e.target.value)}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary"
                        />
                     </label>
                     <div className="space-y-1.5">
                        <label className="block">
                           <span className="block text-sm font-semibold text-secondary mb-1">
                              {t('upload_certificate_file')}
                           </span>
                           <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg"
                              onChange={(e) => {
                                 const file = e.target.files?.[0] || null;
                                 setCertificateFile(file);
                                 setFormFileName(file?.name || '');
                              }}
                              className="w-full text-xs text-secondary file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-field file:text-primary hover:file:bg-light-gray cursor-pointer"
                           />
                        </label>
                        {editingRecord && editingRecord.file_url && formFileName === 'certificate.pdf' && (
                           <div className="flex items-center justify-between rounded-xl bg-field px-3 py-2 text-xs border border-light-gray animate-fadeIn">
                              <div className="flex items-center gap-1.5 text-primary min-w-0">
                                 <span className="text-secondary font-medium shrink-0">{t('existing_file')}:</span>
                                 <span className="truncate font-mono">{editingRecord.file_url.split('/').pop()}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 ml-2">
                                 <a
                                    href={resolveAssetUrl(editingRecord.file_url)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-primary hover:text-selected hover:underline font-semibold flex items-center gap-0.5"
                                 >
                                    {t('preview')}
                                    <ExternalLink size={14} />
                                 </a>
                                 <button
                                    type="button"
                                    onClick={() => {
                                       setFormFileName('');
                                       setCertificateFile(null);
                                    }}
                                    className="text-red hover:text-red-max p-0.5 rounded transition hover:bg-light-red cursor-pointer"
                                    title={t('remove') || 'Remove'}
                                 >
                                    <Trash2 size={14} />
                                 </button>
                              </div>
                           </div>
                        )}
                     </div>
                  </div>
                  <ModalFooter onCancel={() => setShowModal(false)} />
               </form>
            </div>
         )}
         {/* Confirm Delete Modal */}
         <ConfirmModal
            open={deleteTargetId !== null}
            title={t('confirm_delete') || 'Confirm Delete'}
            message={t('delete_calibration_record_confirmation')}
            confirmLabel={t('delete') || 'Delete'}
            cancelLabel={t('cancel') || 'Cancel'}
            loading={isDeleting}
            onCancel={() => setDeleteTargetId(null)}
            onConfirm={handleDeleteConfirm}
         />
      </div>
   );
}
