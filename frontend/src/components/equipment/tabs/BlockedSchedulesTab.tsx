import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FIELD_LABEL_CLASS, TEXTAREA_CLASS } from '../../../utils/formStyles';
import {
   getEquipmentBlockedSchedules,
   createEquipmentBlockedSchedule,
   updateEquipmentBlockedSchedule,
   deleteEquipmentBlockedSchedule,
   type BlockedSchedule,
} from '../../../services/equipment.management';
import { formatDatetime, formatWeekday } from '../../../utils/dateUtils';
import { getUser } from '../../../services/auth.storage';
import {
   Trash2,
   Pencil,
   Lock,
   AlertTriangle,
   Calendar,
   Clock,
   ChevronLeft,
   ChevronRight,
} from 'lucide-react';
import LoadingState from '../../LoadingState';
import LoadError from '../../LoadError';
import InlineError from '../../InlineError';
import TablePagination from './shared/TablePagination';
import ConfirmModal from '../../ConfirmModal';
import { useModalDismiss } from '../../../hooks/useModalDismiss';
import { getEquipmentAvailability, type AvailabilityResponse } from '../../../services/booking';
import { bookedSamplesInSlot, findProcessingSlot } from '../../../utils/sampleSlots';
import { getApiErrorText, type ErrorText } from '../../../utils/apiMessage';
import { useErrorPopup } from '../../../hooks/useErrorPopup';

const PAGE_SIZE = 4;

const TIME_SLOTS = [
   '08:00',
   '08:30',
   '09:00',
   '09:30',
   '10:00',
   '10:30',
   '11:00',
   '11:30',
   '12:00',
   '12:30',
   '13:00',
   '13:30',
   '14:00',
   '14:30',
   '15:00',
   '15:30',
   '16:00',
   '16:30',
   '17:00',
];

const formatTimeWithAmPm = (timeStr: string) => {
   if (!timeStr) return '';
   const [hStr, mStr] = timeStr.split(':');
   let h = Number(hStr);
   const ampm = h >= 12 ? 'PM' : 'AM';
   h = h % 12;
   if (h === 0) h = 12;
   const hFormatted = h.toString().padStart(2, '0');
   return `${hFormatted}:${mStr} ${ampm}`;
};

/** Return the Monday of the week containing the given date */
const getMondayOf = (date: Date): Date => {
   const d = new Date(date);
   const day = d.getDay();
   const diff = d.getDate() - day + (day === 0 ? -6 : 1);
   d.setDate(diff);
   d.setHours(0, 0, 0, 0);
   return d;
};

/** Find the TIME_SLOTS index whose time string matches HH:MM */
const slotIndexOf = (isoOrHHMM: string): number => {
   // Accept ISO or 'HH:MM'
   let hhmm = isoOrHHMM;
   if (isoOrHHMM.includes('T')) {
      const d = new Date(isoOrHHMM);
      const hh = d.getHours().toString().padStart(2, '0');
      const mm = d.getMinutes().toString().padStart(2, '0');
      hhmm = `${hh}:${mm}`;
   }
   return TIME_SLOTS.indexOf(hhmm);
};

export type BlockedSchedulesTabProps = {
   equipmentId: string;
};

export default function BlockedSchedulesTab({ equipmentId }: BlockedSchedulesTabProps) {
   const { t, i18n } = useTranslation();
   const { showActionError, showErrorMessage, errorPopup } = useErrorPopup();
   const calendarLocale = i18n.resolvedLanguage?.startsWith('ms') ? 'ms-MY' : 'en-US';
   const [history, setHistory] = useState<BlockedSchedule[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<ErrorText | null>(null);
   const [page, setPage] = useState(1);

   // Delete confirmation states
   const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
   const [isDeleting, setIsDeleting] = useState(false);

   const user = getUser();
   const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'LAB_ADMIN';

   // Calendar modal (used for both create & edit)
   const [showCalendarModal, setShowCalendarModal] = useState(false);
   /** If non-null we are editing this record; otherwise creating a new one */
   const [editingRecord, setEditingRecord] = useState<BlockedSchedule | null>(null);

   const [calendarWeekStart, setCalendarWeekStart] = useState<Date>(getMondayOf(new Date()));
   const [calendarAvailability, setCalendarAvailability] = useState<AvailabilityResponse | null>(null);

   const [selectedCalSlot, setSelectedCalSlot] = useState<{
      date: Date;
      startIndex: number;
      endIndex: number;
   } | null>(null);

   const [calReason, setCalReason] = useState('');
   const [calBlockError, setCalBlockError] = useState<string | null>(null);
   const [calAvailabilityError, setCalAvailabilityError] = useState<ErrorText | null>(null);
   const [calBlockSubmitting, setCalBlockSubmitting] = useState(false);

   // Load availability when modal is open or week changes
   const loadCalendarAvailability = async () => {
      const mon = calendarWeekStart;
      const pad = (n: number) => n.toString().padStart(2, '0');
      const startWeekStr = `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}-${pad(mon.getDate())}`;
      const endWeekDate = new Date(mon.getTime() + 4 * 24 * 60 * 60 * 1000);
      const endWeekStr = `${endWeekDate.getFullYear()}-${pad(endWeekDate.getMonth() + 1)}-${pad(endWeekDate.getDate())}`;
      try {
         setCalAvailabilityError(null);
         const res = await getEquipmentAvailability(equipmentId, startWeekStr, endWeekStr);
         setCalendarAvailability(res.data);
      } catch (err) {
         console.error('Failed to load availability for calendar blocker', err);
         // no stale week: the slots must not look free when they could not be checked
         setCalendarAvailability(null);
         setCalAvailabilityError(getApiErrorText(err, 'booking.book.availability_load_failed'));
      }
   };

   useEffect(() => {
      if (showCalendarModal) {
         void loadCalendarAvailability();
      }
   }, [showCalendarModal, calendarWeekStart]);

   const calendarWeekDays = Array.from({ length: 5 }).map((_, idx) => {
      const d = new Date(calendarWeekStart);
      d.setDate(d.getDate() + idx);
      return d;
   });

   const isCurrentWeek =
      getMondayOf(new Date()).toDateString() === calendarWeekStart.toDateString();

   const handleToday = () => {
      setCalendarWeekStart(getMondayOf(new Date()));
      setSelectedCalSlot(null);
   };

   const shiftCalendarWeek = (weeks: number) => {
      const next = new Date(calendarWeekStart);
      next.setDate(next.getDate() + weeks * 7);
      setCalendarWeekStart(next);
      setSelectedCalSlot(null);
   };

   // Slot status
   const getSlotStatus = (day: Date, slotIdx: number) => {
      const slotStart = new Date(day);
      const [sh, sm] = TIME_SLOTS[slotIdx].split(':');
      slotStart.setHours(Number(sh), Number(sm), 0, 0);

      const slotEnd = new Date(day);
      const nextSlot = TIME_SLOTS[slotIdx + 1];
      if (!nextSlot) return 'PAST';
      const [eh, em] = nextSlot.split(':');
      slotEnd.setHours(Number(eh), Number(em), 0, 0);

      // past slots need no availability data, so they stay greyed out even when it has not loaded
      if (!calendarAvailability) return slotEnd < new Date() ? 'PAST' : 'LOADING';

      const overlapsBooking = calendarAvailability.bookings.some((b: any) => {
         const bStart = new Date(b.start_time);
         const bEnd = new Date(b.end_time);
         return slotStart < bEnd && slotEnd > bStart;
      });
      if (overlapsBooking) return 'BOOKED';

      // When editing, treat the *currently-being-edited* block as available so
      // the admin can re-select the same range or pick a different one.
      // The availability API doesn't return block_id, so we exclude by time overlap.
      const editStart = editingRecord ? new Date(editingRecord.start_time) : null;
      const editEnd = editingRecord ? new Date(editingRecord.end_time) : null;

      const overlapsBlocked = calendarAvailability.blockedSchedules.some((s: any) => {
         const sStart = new Date(s.start_time);
         const sEnd = new Date(s.end_time);
         // Skip the record currently being edited (match by exact time range)
         if (
            editStart &&
            editEnd &&
            sStart.getTime() === editStart.getTime() &&
            sEnd.getTime() === editEnd.getTime()
         ) {
            return false;
         }
         return slotStart < sEnd && slotEnd > sStart;
      });
      if (overlapsBlocked) return 'BLOCKED';

      // Mark the original slot being edited so admin can see the "before" state
      if (editStart && editEnd && slotStart < editEnd && slotEnd > editStart) {
         return 'EDITING';
      }

      // Charged by sample: users book only inside processing slots, up to each slot's sample capacity
      if (calendarAvailability.charging_type === 'SAMPLE') {
         const slot = findProcessingSlot(calendarAvailability.slots, day, slotStart, slotEnd);
         if (!slot) return 'UNAVAILABLE';
         if (
            bookedSamplesInSlot(calendarAvailability.bookings, day, slot.slot_id) >=
            slot.max_sample_capacity
         ) {
            return 'FULL';
         }
      }

      if (slotEnd < new Date()) return 'PAST';

      return 'AVAILABLE';
   };

   // Hover text for a cell inside a processing slot: how many of its samples are booked
   const getSampleTooltip = (day: Date, slotIdx: number): string | undefined => {
      if (calendarAvailability?.charging_type !== 'SAMPLE' || !TIME_SLOTS[slotIdx + 1]) return undefined;
      const cellStart = new Date(day);
      const [sh, sm] = TIME_SLOTS[slotIdx].split(':');
      cellStart.setHours(Number(sh), Number(sm), 0, 0);
      const cellEnd = new Date(day);
      const [eh, em] = TIME_SLOTS[slotIdx + 1].split(':');
      cellEnd.setHours(Number(eh), Number(em), 0, 0);

      const slot = findProcessingSlot(calendarAvailability.slots, day, cellStart, cellEnd);
      if (!slot) return undefined;
      return t('common.calendar.slot_samples_tooltip', {
         booked: bookedSamplesInSlot(calendarAvailability.bookings, day, slot.slot_id),
         capacity: slot.max_sample_capacity,
         start: formatTimeWithAmPm(slot.start_time),
         end: formatTimeWithAmPm(slot.end_time),
      });
   };

   // Slot click handler
   const handleCalendarSlotClick = (day: Date, slotIdx: number) => {
      const status = getSlotStatus(day, slotIdx);
      // Allow clicking AVAILABLE and EDITING cells (the current block being edited)
      if (status !== 'AVAILABLE' && status !== 'EDITING') return;

      if (!selectedCalSlot || selectedCalSlot.date.toDateString() !== day.toDateString()) {
         setSelectedCalSlot({ date: day, startIndex: slotIdx, endIndex: slotIdx + 1 });
         return;
      }

      if (slotIdx === selectedCalSlot.startIndex) {
         setSelectedCalSlot(null);
      } else if (slotIdx < selectedCalSlot.startIndex) {
         for (let i = slotIdx; i < selectedCalSlot.startIndex; i++) {
            const s = getSlotStatus(day, i);
            if (s !== 'AVAILABLE' && s !== 'EDITING') {
               setCalBlockError(t('equipment.blocked_schedule.range_unavailable'));
               return;
            }
         }
         setSelectedCalSlot({ date: day, startIndex: slotIdx, endIndex: selectedCalSlot.endIndex });
      } else {
         for (let i = selectedCalSlot.startIndex; i <= slotIdx; i++) {
            const s = getSlotStatus(day, i);
            if (s !== 'AVAILABLE' && s !== 'EDITING') {
               setCalBlockError(t('equipment.blocked_schedule.range_unavailable'));
               return;
            }
         }
         setSelectedCalSlot({
            date: day,
            startIndex: selectedCalSlot.startIndex,
            endIndex: slotIdx + 1,
         });
      }
   };

   // Submit (create or update)
   const handleCalendarBlockSubmit = async () => {
      if (!selectedCalSlot) return;
      setCalBlockError(null);
      setCalBlockSubmitting(true);

      const day = selectedCalSlot.date;
      const startSlotStr = TIME_SLOTS[selectedCalSlot.startIndex];
      const endSlotStr = TIME_SLOTS[selectedCalSlot.endIndex];

      const start = new Date(day);
      const [sh, sm] = startSlotStr.split(':');
      start.setHours(Number(sh), Number(sm), 0, 0);

      const end = new Date(day);
      const [eh, em] = endSlotStr.split(':');
      end.setHours(Number(eh), Number(em), 0, 0);

      const payload = {
         start_time: start.toISOString(),
         end_time: end.toISOString(),
         reason: calReason,
      };

      try {
         if (editingRecord) {
            const response = await updateEquipmentBlockedSchedule(
               equipmentId,
               editingRecord.block_id,
               payload
            );
            setHistory((prev) =>
               prev.map((item) => (item.block_id === editingRecord.block_id ? response.data : item))
            );
         } else {
            const response = await createEquipmentBlockedSchedule(equipmentId, payload);
            setHistory((prev) =>
               [...prev, response.data].sort(
                  (a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
               )
            );
         }
         closeCalendarModal();
      } catch (err: any) {
         showActionError(err, 'common.save_failed', editingRecord ? 'equipment.blocked_schedule.blocked_schedule_update_failed' : 'equipment.blocked_schedule.blocked_schedule_create_failed');
      } finally {
         setCalBlockSubmitting(false);
      }
   };

   const closeCalendarModal = () => {
      setShowCalendarModal(false);
      setEditingRecord(null);
      setSelectedCalSlot(null);
      setCalReason('');
      setCalBlockError(null);
   };
   const { layerProps, markDirty } = useModalDismiss({
      open: showCalendarModal,
      busy: calBlockSubmitting,
      onClose: closeCalendarModal,
   });

   // Open for create
   const openCalendarForCreate = () => {
      setEditingRecord(null);
      setCalendarWeekStart(getMondayOf(new Date()));
      setSelectedCalSlot(null);
      setCalReason('');
      setCalBlockError(null);
      setShowCalendarModal(true);
   };

   // Open for edit
   const handleEditClick = (record: BlockedSchedule) => {
      if (isPast(record.end_time)) {
         showErrorMessage('common.not_allowed', 'equipment.blocked_schedule.past_blocked_slots_cannot_edit');
         return;
      }
      // Navigate to the week that contains the blocked slot
      const recordWeekStart = getMondayOf(new Date(record.start_time));
      setCalendarWeekStart(recordWeekStart);
      setEditingRecord(record);
      setCalReason(record.reason || '');
      setCalBlockError(null);

      // Pre-select the existing range if it falls on a weekday (Mon–Fri)
      const startDate = new Date(record.start_time);
      const startIdx = slotIndexOf(record.start_time);
      const endIdx = slotIndexOf(record.end_time);
      if (startIdx >= 0 && endIdx > startIdx) {
         setSelectedCalSlot({ date: startDate, startIndex: startIdx, endIndex: endIdx });
      } else {
         setSelectedCalSlot(null);
      }

      setShowCalendarModal(true);
   };

   // Delete
   const handleDeleteClick = (id: string, endTime: string) => {
      if (isPast(endTime)) {
         showErrorMessage('common.not_allowed', 'equipment.blocked_schedule.past_blocked_slots_cannot_remove');
         return;
      }
      setDeleteTargetId(id);
   };

   const handleDeleteConfirm = async () => {
      if (!deleteTargetId) return;
      try {
         setIsDeleting(true);
         await deleteEquipmentBlockedSchedule(equipmentId, deleteTargetId);
         setHistory((prev) => prev.filter((item) => item.block_id !== deleteTargetId));
      } catch (err) {
         showActionError(err, 'common.delete_failed', 'equipment.blocked_schedule.failed_delete_blocked_schedule');
      } finally {
         setIsDeleting(false);
         setDeleteTargetId(null);
      }
   };

   // Fetch list
   const fetchHistory = async () => {
      try {
         setLoading(true);
         const response = await getEquipmentBlockedSchedules(equipmentId);
         setHistory(
            response.data.sort(
               (a: BlockedSchedule, b: BlockedSchedule) =>
                  new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
            )
         );
         setError(null);
      } catch (err: any) {
         setError(getApiErrorText(err, 'equipment.blocked_schedule.load_failed'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      void fetchHistory();
   }, [equipmentId]);

   const isPast = (endTimeIso: string) => new Date(endTimeIso).getTime() < Date.now();

   const paginatedHistory = useMemo(
      () => history.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      [history, page]
   );

   const formatCalendarRange = (start: Date, end: Date) => {
      return `${start.toLocaleDateString(calendarLocale, { month: 'short', day: 'numeric' }).toUpperCase()} – ${end.toLocaleDateString(calendarLocale, { month: 'short', day: 'numeric' }).toUpperCase()}`;
   };

   if (loading) return <LoadingState />;
   if (error) return <LoadError message={error} onRetry={() => void fetchHistory()} />;

   return (
      <div className="space-y-4">
         {errorPopup}
         {/* Header */}
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h3 className="text-lg font-bold text-primary">{t('equipment.common.manage_availability')}</h3>

            {isAdmin && (
               <button
                  type="button"
                  onClick={openCalendarForCreate}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-light-gray bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-selected active:scale-95 transition cursor-pointer"
               >
                  <Calendar size={14} />
                  {t('equipment.blocked_schedule.view_calendar_block')}
               </button>
            )}
         </div>

         {/* Table */}
         <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
            <div className="overflow-x-auto">
               <table className="w-full text-left border-collapse">
                  <thead>
                     <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                        <th className="px-6 py-3.5">{t('equipment.blocked_schedule.start_date_time')}</th>
                        <th className="px-4 py-3.5">{t('equipment.blocked_schedule.end_date_time')}</th>
                        <th className="px-4 py-3.5">{t('equipment.blocked_schedule.reason_description')}</th>
                        <th className="px-4 py-3.5 text-center">{t('common.status')}</th>
                        {isAdmin && <th className="px-6 py-3.5 text-right">{t('common.actions')}</th>}
                     </tr>
                  </thead>
                  <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                     {paginatedHistory.length === 0 ? (
                        <tr>
                           <td
                              className="px-6 py-8 text-center text-secondary font-medium"
                              colSpan={isAdmin ? 5 : 4}
                           >
                              {t('equipment.blocked_schedule.no_blocked_schedules')}
                           </td>
                        </tr>
                     ) : (
                        paginatedHistory.map((record) => {
                           const past = isPast(record.end_time);
                           return (
                              <tr
                                 key={record.block_id}
                                 className={`hover:bg-slate-50/50 transition ${past ? 'opacity-60 bg-slate-50/30' : ''}`}
                              >
                                 <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">
                                    {formatDatetime(record.start_time)}
                                 </td>
                                 <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">
                                    {formatDatetime(record.end_time)}
                                 </td>
                                 <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary max-w-xs truncate">
                                    {record.reason || t('common.calendar.blocked')}
                                 </td>
                                 <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                                    {past ? (
                                       <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap bg-light-red text-red border-red/20">
                                          <Lock size={12} className="mr-1" />
                                          {t('equipment.blocked_schedule.past')}
                                       </span>
                                    ) : (
                                       <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap bg-light-green text-green border-green/20">
                                          {t('equipment.blocked_schedule.active_future')}
                                       </span>
                                    )}
                                 </td>
                                 {isAdmin && (
                                    <td className="px-6 py-3.5 align-middle text-right whitespace-nowrap">
                                       <div className="flex items-center justify-end gap-2">
                                          <button
                                             type="button"
                                             onClick={() => handleEditClick(record)}
                                             disabled={past}
                                             className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center disabled:cursor-not-allowed disabled:text-secondary"
                                             title={
                                                past
                                                   ? t('equipment.blocked_schedule.past_blocked_slots_cannot_edit')
                                                   : t('equipment.blocked_schedule.edit_blocked_slot_title')
                                             }
                                          >
                                             <Pencil size={18} />
                                          </button>
                                          <button
                                             type="button"
                                             onClick={() =>
                                                handleDeleteClick(record.block_id, record.end_time)
                                             }
                                             disabled={past}
                                             className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-light-red active:scale-95 cursor-pointer flex items-center justify-center disabled:cursor-not-allowed disabled:text-secondary"
                                             title={
                                                past
                                                   ? t('equipment.blocked_schedule.past_blocked_slots_cannot_remove')
                                                   : t('equipment.blocked_schedule.remove_blocked_slot_title')
                                             }
                                          >
                                             <Trash2 size={18} />
                                          </button>
                                       </div>
                                    </td>
                                 )}
                              </tr>
                           );
                        })
                     )}
                  </tbody>
               </table>
            </div>

            {/* Pagination (card footer) */}
            {history.length > PAGE_SIZE && (
               <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                  <TablePagination
                     page={page}
                     pageSize={PAGE_SIZE}
                     total={history.length}
                     onPageChange={setPage}
                     className="w-full"
                  />
               </div>
            )}
         </div>

         {/* Confirm Delete Modal */}
         <ConfirmModal
            open={deleteTargetId !== null}
            variant="danger"
            message={t('equipment.blocked_schedule.delete_blocked_schedule_confirmation')}
            loading={isDeleting}
            onCancel={() => setDeleteTargetId(null)}
            onConfirm={handleDeleteConfirm}
         />

         {/* Calendar Modal (Create & Edit) */}
         {showCalendarModal && (
            <div
               {...layerProps}
               className="fixed inset-0 z-[100] flex items-center justify-center bg-primary/40 p-4 backdrop-blur-xs"
            >
               <div
                  role="dialog"
                  aria-modal="true"
                  onInput={markDirty}
                  className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-white shadow-xl overflow-hidden border border-light-gray animate-modal-in"
               >
                  {/* Modal Header Banner */}
                  <div className="p-5 border-b border-light-gray bg-field shrink-0">
                     <h2 className="text-xl font-bold text-primary">
                        {editingRecord ? t('equipment.blocked_schedule.edit_blocked_slot', 'Edit Blocked Schedule') : t('equipment.blocked_schedule.view_calendar_block', 'View Calendar & Block Schedule')}
                     </h2>
                  </div>

                  {/* Scroll Area / Content */}
                  <div className="flex-1 overflow-y-auto p-5 space-y-4 thin-scrollbar flex flex-col min-h-0">
                     {calAvailabilityError && (
                        <InlineError message={calAvailabilityError} onRetry={() => void loadCalendarAvailability()} className="shrink-0" />
                     )}
                     {/* Calendar Week Nav */}
                     <div className="relative flex items-center justify-between shrink-0 gap-3">
                        <div className="flex items-center">
                           <button
                              type="button"
                              onClick={handleToday}
                              disabled={isCurrentWeek}
                              title={t('common.calendar.jump_to_current_week', 'Jump to current week')}
                              className={`inline-flex items-center gap-1.5 px-3.5 h-[34px] rounded-xl text-xs font-bold transition active:scale-95 shadow-2xs ${isCurrentWeek
                                 ? 'opacity-40 cursor-not-allowed bg-primary text-white'
                                 : 'bg-primary hover:bg-selected text-white cursor-pointer'
                                 }`}
                           >
                              <Calendar size={13} className="text-white shrink-0" />
                              <span>{t('common.calendar.today', 'Today')}</span>
                           </button>
                        </div>

                        <div className="absolute left-1/2 -translate-x-1/2 pointer-events-none">
                           <span className="h-[34px] inline-flex items-center justify-center text-xs font-bold text-primary bg-field px-4 rounded-xl border border-light-gray text-center pointer-events-auto">
                              {formatCalendarRange(calendarWeekDays[0], calendarWeekDays[4])}
                           </span>
                        </div>

                        <div className="inline-flex items-center h-[34px] rounded-xl bg-primary p-0.5 shadow-2xs text-white">
                           <button
                              type="button"
                              onClick={() => shiftCalendarWeek(-1)}
                              title={t('common.calendar.prev_week')}
                              aria-label={t('common.calendar.prev_week')}
                              className="flex h-full w-7.5 items-center justify-center rounded-lg text-white hover:bg-selected active:scale-95 cursor-pointer transition font-bold"
                           >
                              <ChevronLeft size={18} className="shrink-0" />
                           </button>
                           <div className="h-4 w-px bg-white/70 my-auto" />
                           <button
                              type="button"
                              onClick={() => shiftCalendarWeek(1)}
                              title={t('common.calendar.next_week')}
                              aria-label={t('common.calendar.next_week')}
                              className="flex h-full w-7.5 items-center justify-center rounded-lg text-white hover:bg-selected active:scale-95 cursor-pointer transition font-bold"
                           >
                              <ChevronRight size={18} className="shrink-0" />
                           </button>
                        </div>
                     </div>

                     {/* Calendar Grid */}
                     <div className="border border-light-gray rounded-xl overflow-hidden flex-1 min-h-[340px] max-h-[460px] overflow-y-auto thin-scrollbar flex flex-col">
                        {/* Header row */}
                        <div className="sticky top-0 z-10 grid grid-cols-6 border-b border-light-gray bg-field text-center font-semibold text-xs text-secondary shrink-0">
                           <div className="py-2 border-r border-light-gray bg-field flex items-center justify-center">
                              <Clock size={16} />
                           </div>
                           {calendarWeekDays.map((day, idx) => {
                              const isSelectedDay =
                                 selectedCalSlot &&
                                 selectedCalSlot.date.toDateString() === day.toDateString();
                              const isToday = new Date().toDateString() === day.toDateString();
                              const dayNum = day.getDate();
                              const dayName = formatWeekday(day);
                              return (
                                 <div
                                    key={idx}
                                    className={`py-2 border-r border-light-gray last:border-0 ${isToday ? 'bg-primary/10' : isSelectedDay ? 'bg-primary/5' : 'bg-field'
                                       }`}
                                 >
                                    {isToday ? (
                                       <div className="mx-auto flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold bg-primary text-white shadow-xs">
                                          {dayNum}
                                       </div>
                                    ) : (
                                       <div className="text-xs text-primary font-semibold h-6 flex items-center justify-center">
                                          {dayNum}
                                       </div>
                                    )}
                                    <div
                                       className={`text-xs mt-0.5 ${isToday ? 'text-primary font-bold' : 'text-secondary font-semibold'
                                          }`}
                                    >
                                       {dayName}
                                    </div>
                                 </div>
                              );
                           })}
                        </div>

                        {/* Time Rows */}
                        <div className="divide-y divide-light-gray flex flex-col flex-1">
                           {Array.from({ length: TIME_SLOTS.length - 1 }).map((_, slotIdx) => {
                              const startT = TIME_SLOTS[slotIdx];
                              return (
                                 <div
                                    key={slotIdx}
                                    className="grid grid-cols-6 text-center text-xs flex-1 min-h-[30px]"
                                 >
                                    <div className="py-1 bg-field border-r border-light-gray text-secondary font-semibold flex items-center justify-center">
                                       {formatTimeWithAmPm(startT)}
                                    </div>

                                    {calendarWeekDays.map((day, dIdx) => {
                                       const status = getSlotStatus(day, slotIdx);
                                       const isSelected =
                                          selectedCalSlot &&
                                          selectedCalSlot.date.toDateString() ===
                                          day.toDateString() &&
                                          slotIdx >= selectedCalSlot.startIndex &&
                                          slotIdx < selectedCalSlot.endIndex;

                                       let cellBg = 'bg-white hover:bg-field cursor-pointer';
                                       let label = '';

                                       if (isSelected) {
                                          cellBg =
                                             'bg-emerald-100 border border-emerald-400 text-emerald-800 text-xs font-bold cursor-pointer';
                                          label = t('common.calendar.selected', 'Selected');
                                       } else if (status === 'EDITING') {
                                          cellBg =
                                             'bg-light-indigo text-indigo font-bold cursor-pointer hover:bg-light-indigo/80';
                                          label = t('common.calendar.previous_selected', 'Previous Selected');
                                       } else if (status === 'BLOCKED') {
                                          cellBg =
                                             'bg-slate-50 bg-[repeating-linear-gradient(45deg,_transparent,_transparent_5px,_rgba(148,163,184,0.14)_5px,_rgba(148,163,184,0.14)_10px)] text-slate-400 text-[11px] font-medium cursor-not-allowed';
                                          label = t('common.calendar.blocked', 'Blocked');
                                       } else if (status === 'BOOKED') {
                                          cellBg =
                                             'bg-light-orange/60 text-orange font-bold text-[11px] cursor-not-allowed border border-orange/20';
                                          label = t('common.calendar.booked', 'Booked');
                                       } else if (status === 'FULL') {
                                          cellBg =
                                             'bg-light-orange/60 text-orange font-bold text-[11px] cursor-not-allowed border border-orange/20';
                                          label = t('common.calendar.full');
                                       } else if (status === 'UNAVAILABLE') {
                                          cellBg =
                                             'bg-slate-50 bg-[repeating-linear-gradient(45deg,_transparent,_transparent_5px,_rgba(148,163,184,0.14)_5px,_rgba(148,163,184,0.14)_10px)] text-slate-400 text-[11px] font-medium cursor-not-allowed';
                                          label = t('common.calendar.unavailable');
                                       } else if (status === 'PAST') {
                                          cellBg = 'bg-slate-50 cursor-not-allowed';
                                       }

                                       const disabled =
                                          status !== 'AVAILABLE' &&
                                          status !== 'EDITING' &&
                                          !isSelected;

                                       return (
                                          <button
                                             key={dIdx}
                                             type="button"
                                             disabled={disabled}
                                             onClick={() =>
                                                handleCalendarSlotClick(day, slotIdx)
                                             }
                                             title={getSampleTooltip(day, slotIdx)}
                                             className={`py-1.5 px-1 border-r border-light-gray last:border-0 h-full w-full flex items-center justify-center transition-all ${cellBg}`}
                                          >
                                             {label}
                                          </button>
                                       );
                                    })}
                                 </div>
                              );
                           })}
                        </div>
                     </div>

                     {/* Legend */}
                     <div className="flex flex-wrap gap-4 text-xs font-bold justify-center shrink-0">
                        {[
                           { bg: 'bg-white border border-light-gray', key: 'available' },
                           { bg: 'border border-emerald-400 bg-emerald-100', key: 'selected' },
                           ...(editingRecord
                              ? [
                                 {
                                    bg: 'bg-light-indigo border border-light-gray',
                                    key: 'previous_selected',
                                 },
                              ]
                              : []),
                           { bg: 'border border-slate-200 bg-slate-50 bg-[repeating-linear-gradient(45deg,_transparent,_transparent_3px,_rgba(148,163,184,0.18)_3px,_rgba(148,163,184,0.18)_6px)]', key: 'blocked' },
                           { bg: 'border border-orange/30 bg-light-orange/60', key: 'booked' },
                           ...(calendarAvailability?.charging_type === 'SAMPLE'
                              ? [
                                 { bg: 'border border-orange/30 bg-light-orange/60', key: 'full' },
                                 { bg: 'border border-slate-200 bg-slate-50 bg-[repeating-linear-gradient(45deg,_transparent,_transparent_3px,_rgba(148,163,184,0.18)_3px,_rgba(148,163,184,0.18)_6px)]', key: 'unavailable' },
                              ]
                              : []),
                        ].map(({ bg, key }) => (
                           <div key={key} className="flex items-center gap-1">
                              <span className={`w-6 h-4 rounded ${bg} inline-block shrink-0`} />
                              <span className="text-secondary">{t(`common.calendar.${key}`)}</span>
                           </div>
                        ))}
                     </div>
                     {/* Selection Banner & Form */}
                     <div className="space-y-3 shrink-0 pt-1">
                        {/* Selection Summary (1 row: Label and Value) */}
                        <div className="flex flex-wrap items-center gap-2">
                           <span className="text-xs font-semibold text-secondary whitespace-nowrap">
                              {t(editingRecord ? 'common.calendar.new_selection_label' : 'common.calendar.selection_label', editingRecord ? 'New Selection:' : 'Selection:')}
                           </span>
                           {selectedCalSlot ? (
                              <span className="text-xs font-bold text-primary">
                                 {selectedCalSlot.date.toLocaleDateString(
                                    calendarLocale === 'ms-MY' ? 'ms-MY' : 'en-GB',
                                    {
                                       weekday: 'long',
                                       day: 'numeric',
                                       month: 'long',
                                       year: 'numeric',
                                    }
                                 )}
                                 {' @ '}
                                 {formatTimeWithAmPm(TIME_SLOTS[selectedCalSlot.startIndex])} –{' '}
                                 {formatTimeWithAmPm(TIME_SLOTS[selectedCalSlot.endIndex])}
                              </span>
                           ) : (
                              <span className="text-xs text-secondary italic">
                                 {editingRecord
                                    ? t('equipment.blocked_schedule.click_slot_edit_prompt', 'Click an available slot to pick a new time range (or re-click the current block).')
                                    : t('common.calendar.select_slot_prompt', 'No slots selected. Click available slots above.')}
                              </span>
                           )}
                        </div>

                        {/* Reason */}
                        <div className="space-y-2">
                           <label className={`${FIELD_LABEL_CLASS} block`}>
                              {t('equipment.blocked_schedule.reason_description', 'Reason / Description')}
                           </label>
                           <textarea
                              value={calReason}
                              onChange={(e) => setCalReason(e.target.value)}
                              placeholder={t('common.reason_description_placeholder', 'e.g., Scheduled equipment maintenance or lab renovation')}
                              rows={2}
                              className={TEXTAREA_CLASS}
                           />
                        </div>

                        {/* Error */}
                        {calBlockError && (
                           <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-red-700 animate-fadeIn">
                              <AlertTriangle size={15} className="shrink-0" />
                              <span>{calBlockError}</span>
                           </div>
                        )}
                     </div>
                  </div>

                  {/* Modal Footer (matching Edit Maintenance Record modal) */}
                  <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-field">
                     <button
                        type="button"
                        onClick={closeCalendarModal}
                        disabled={calBlockSubmitting}
                        className="px-4 py-2 bg-secondary text-white hover:bg-gray-500 text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
                     >
                        {t('common.cancel')}
                     </button>
                     {isAdmin && (
                        <button
                           type="button"
                           disabled={!selectedCalSlot || calBlockSubmitting}
                           onClick={handleCalendarBlockSubmit}
                           className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                           {editingRecord ? t('common.save_changes') : t('equipment.blocked_schedule.block_slot')}
                           {calBlockSubmitting && '...'}
                        </button>
                     )}
                  </div>
               </div>
            </div>
         )}
      </div>
   );
}
