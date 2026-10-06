import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   getEquipmentBlockedSchedules,
   createEquipmentBlockedSchedule,
   updateEquipmentBlockedSchedule,
   deleteEquipmentBlockedSchedule,
   type BlockedSchedule,
} from '../../../services/equipment.management';
import { formatDatetime } from '../../../utils/dateUtils';
import { getUser } from '../../../services/auth.storage';
import {
   Trash2,
   Edit3,
   Lock,
   AlertTriangle,
   Calendar,
   Clock,
   ArrowLeft,
   ArrowRight,
} from 'lucide-react';
import TabLoadingSpinner from './shared/TabLoadingSpinner';
import TabError from './shared/TabError';
import TablePagination from './shared/TablePagination';
import ConfirmModal from '../../ConfirmModal';
import { getEquipmentAvailability } from '../../../services/booking';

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
   const calendarLocale = i18n.resolvedLanguage?.startsWith('ms') ? 'ms-MY' : 'en-US';
   const [history, setHistory] = useState<BlockedSchedule[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<string | null>(null);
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
   const [calendarAvailability, setCalendarAvailability] = useState<any>(null);
   const [calendarAvailabilityLoading, setCalendarAvailabilityLoading] = useState(false);

   const [selectedCalSlot, setSelectedCalSlot] = useState<{
      date: Date;
      startIndex: number;
      endIndex: number;
   } | null>(null);

   const [calReason, setCalReason] = useState('');
   const [calBlockError, setCalBlockError] = useState<string | null>(null);
   const [calBlockSubmitting, setCalBlockSubmitting] = useState(false);

   // Load availability when modal is open or week changes
   const loadCalendarAvailability = async () => {
      setCalendarAvailabilityLoading(true);
      const mon = calendarWeekStart;
      const pad = (n: number) => n.toString().padStart(2, '0');
      const startWeekStr = `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}-${pad(mon.getDate())}`;
      const endWeekDate = new Date(mon.getTime() + 4 * 24 * 60 * 60 * 1000);
      const endWeekStr = `${endWeekDate.getFullYear()}-${pad(endWeekDate.getMonth() + 1)}-${pad(endWeekDate.getDate())}`;
      try {
         const res = await getEquipmentAvailability(equipmentId, startWeekStr, endWeekStr);
         setCalendarAvailability(res.data);
      } catch (err) {
         console.error('Failed to load availability for calendar blocker', err);
      } finally {
         setCalendarAvailabilityLoading(false);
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

   const shiftCalendarWeek = (weeks: number) => {
      const next = new Date(calendarWeekStart);
      next.setDate(next.getDate() + weeks * 7);
      setCalendarWeekStart(next);
      setSelectedCalSlot(null);
   };

   // Slot status
   const getSlotStatus = (day: Date, slotIdx: number) => {
      if (!calendarAvailability) return 'LOADING';

      const slotStart = new Date(day);
      const [sh, sm] = TIME_SLOTS[slotIdx].split(':');
      slotStart.setHours(Number(sh), Number(sm), 0, 0);

      const slotEnd = new Date(day);
      const nextSlot = TIME_SLOTS[slotIdx + 1];
      if (!nextSlot) return 'PAST';
      const [eh, em] = nextSlot.split(':');
      slotEnd.setHours(Number(eh), Number(em), 0, 0);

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

      if (slotEnd < new Date()) return 'PAST';

      return 'AVAILABLE';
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
         setSelectedCalSlot({ date: day, startIndex: slotIdx, endIndex: selectedCalSlot.endIndex });
      } else {
         for (let i = selectedCalSlot.startIndex; i <= slotIdx; i++) {
            const s = getSlotStatus(day, i);
            if (s !== 'AVAILABLE' && s !== 'EDITING') {
               alert('The selected range contains unavailable or booked slots.');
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
         const code = err?.response?.data?.code;
         if (code === 'blocked_schedule_overlap') {
            setCalBlockError('This timeframe overlaps with an existing blocked schedule.');
         } else {
            setCalBlockError(
               `Failed to ${editingRecord ? 'update' : 'create'} blocked schedule. Please try again.`
            );
         }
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
         alert(t('past_blocked_slots_cannot_edit'));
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
         alert(t('past_blocked_slots_cannot_remove'));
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
         setDeleteTargetId(null);
      } catch (err) {
         alert(t('failed_remove_blocked_schedule'));
      } finally {
         setIsDeleting(false);
      }
   };

   // Fetch list
   const fetchHistory = async () => {
      try {
         setLoading(true);
         const response = await getEquipmentBlockedSchedules(equipmentId);
         setHistory(
            (response.data || []).sort(
               (a: BlockedSchedule, b: BlockedSchedule) =>
                  new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
            )
         );
         setError(null);
      } catch (err: any) {
         setError('Failed to fetch blocked schedules.');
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

   const formatCalendarWeekday = (date: Date) => {
      const opts: Intl.DateTimeFormatOptions = { weekday: 'long' };
      return date.toLocaleDateString(calendarLocale, opts).toUpperCase();
   };

   if (loading) return <TabLoadingSpinner />;
   if (error) return <TabError message={error} />;

   return (
      <div className="space-y-4">
         {/* Header */}
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h3 className="text-lg font-bold text-primary">{t('manage_availability')}</h3>

            {isAdmin && (
               <button
                  type="button"
                  onClick={openCalendarForCreate}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-light-gray bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-selected active:scale-95 transition cursor-pointer"
               >
                  <Calendar size={14} />
                  {t('view_calendar_block')}
               </button>
            )}
         </div>

         {/* Table */}
         <div className="overflow-x-auto rounded-2xl border border-light-gray shadow-sm">
            <table className="min-w-full">
               <thead className="bg-field">
                  <tr className="text-left text-sm font-semibold text-secondary">
                     <th className="px-6 py-3">{t('start_date_time')}</th>
                     <th className="px-6 py-3">{t('end_date_time')}</th>
                     <th className="px-6 py-3">{t('reason_description')}</th>
                     <th className="px-6 py-3">{t('status')}</th>
                     {isAdmin && <th className="px-6 py-3 text-right">{t('actions')}</th>}
                  </tr>
               </thead>
               <tbody className="bg-white">
                  {paginatedHistory.length === 0 ? (
                     <tr>
                        <td
                           className="px-6 py-8 text-center text-secondary"
                           colSpan={isAdmin ? 5 : 4}
                        >
                           {t('no_blocked_schedules')}
                        </td>
                     </tr>
                  ) : (
                     paginatedHistory.map((record) => {
                        const past = isPast(record.end_time);
                        return (
                           <tr
                              key={record.block_id}
                              className={`border-b border-light-gray bg-white text-primary hover:bg-gray-50 last:border-b-0 ${past ? 'opacity-50 bg-slate-50/50' : ''}`}
                           >
                              <td className="px-6 py-4 whitespace-nowrap">
                                 {formatDatetime(record.start_time)}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                 {formatDatetime(record.end_time)}
                              </td>
                              <td className="px-6 py-4 max-w-xs truncate text-primary">
                                 {record.reason || t('blocked')}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                 {past ? (
                                    <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold border bg-red-50 border-red text-red">
                                       <Lock size={14} className="mr-1" />
                                       {t('past')}
                                    </span>
                                 ) : (
                                    <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold border bg-emerald-50 border-green text-green">
                                       {t('active_future')}
                                    </span>
                                 )}
                              </td>
                              {isAdmin && (
                                 <td className="px-6 py-4 text-right">
                                    <div className="flex items-center justify-end gap-2">
                                       <button
                                          type="button"
                                          onClick={() => handleEditClick(record)}
                                          disabled={past}
                                          className={`rounded-lg bg-light-gray p-2 transition active:scale-95 ${past ? 'cursor-not-allowed text-secondary' : 'text-primary hover:bg-secondary cursor-pointer'}`}
                                          title={
                                             past
                                                ? t('past_blocked_slots_cannot_edit')
                                                : t('edit_blocked_slot_title')
                                          }
                                       >
                                          <Edit3 size={14} />
                                       </button>
                                       <button
                                          type="button"
                                          onClick={() =>
                                             handleDeleteClick(record.block_id, record.end_time)
                                          }
                                          disabled={past}
                                          className={`rounded-lg bg-light-gray p-2 transition active:scale-95 ${past ? 'cursor-not-allowed text-red' : 'text-red hover:bg-red-max cursor-pointer'}`}
                                          title={
                                             past
                                                ? t('past_blocked_slots_cannot_remove')
                                                : t('remove_blocked_slot_title')
                                          }
                                       >
                                          <Trash2 size={14} />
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

         <TablePagination
            page={page}
            pageSize={PAGE_SIZE}
            total={history.length}
            onPageChange={setPage}
            onPrev={() => setPage((p) => Math.max(1, p - 1))}
            onNext={() => setPage((p) => p + 1)}
         />

         {/* Confirm Delete Modal */}
         <ConfirmModal
            open={deleteTargetId !== null}
            title={t('confirm_delete') || 'Confirm Delete'}
            message={t('delete_blocked_schedule_confirmation')}
            confirmLabel={t('delete') || 'Delete'}
            cancelLabel={t('cancel') || 'Cancel'}
            loading={isDeleting}
            onCancel={() => setDeleteTargetId(null)}
            onConfirm={handleDeleteConfirm}
         />

         {/* Calendar Modal (Create & Edit) */}
         {showCalendarModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
               <div className="w-full max-w-4xl bg-white rounded-2xl p-6 shadow-2xl relative max-h-[95vh] flex flex-col">
                  {/* Title */}
                  <div className="mb-5 shrink-0">
                     <h3 className="text-xl font-bold text-primary flex items-center gap-2">
                        <Calendar className="text-primary" />
                        {editingRecord ? t('edit_blocked_slot') : t('view_calendar_block')}
                     </h3>
                  </div>

                  {calendarAvailabilityLoading ? (
                     <div className="flex-1 flex items-center justify-center py-20">
                        <div className="h-10 w-10 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
                     </div>
                  ) : (
                     <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                        {/* Week Navigation */}
                        <div className="flex items-center justify-between mb-4 shrink-0">
                           <button
                              type="button"
                              onClick={() => shiftCalendarWeek(-1)}
                              className="inline-flex w-fit flex-nowrap items-center gap-1.5 whitespace-nowrap px-3 py-1.5 border border-light-gray rounded-lg bg-primary text-sm text-white hover:bg-selected cursor-pointer font-semibold active:scale-95"
                           >
                              <ArrowLeft size={14} className="shrink-0" />
                              <span>{t('prev_week')}</span>
                           </button>
                           <span className="text-sm font-bold text-primary bg-field px-4 py-1.5 rounded-lg border border-light-gray">
                              {formatCalendarRange(calendarWeekDays[0], calendarWeekDays[4])}
                           </span>
                           <button
                              type="button"
                              onClick={() => shiftCalendarWeek(1)}
                              className="inline-flex w-fit flex-nowrap items-center gap-1.5 whitespace-nowrap px-3 py-1.5 border border-light-gray rounded-lg bg-primary text-sm text-white hover:bg-selected cursor-pointer font-semibold active:scale-95"
                           >
                              <span>{t('next_week')}</span>
                              <ArrowRight size={14} className="shrink-0" />
                           </button>
                        </div>

                        {/* Calendar Grid */}
                        <div className="calendar-scrollbar border border-light-gray rounded-xl overflow-hidden flex-1 min-h-0 overflow-y-auto">
                           {/* Header row */}
                           <div className="sticky top-0 z-10 grid grid-cols-6 border-b border-light-gray bg-field text-center font-bold text-sm text-secondary">
                              <div className="py-2.5 border-r border-light-gray flex items-center justify-center bg-field">
                                 <Clock size={14} />
                              </div>
                              {calendarWeekDays.map((day, idx) => {
                                 const isSelectedDay =
                                    selectedCalSlot &&
                                    selectedCalSlot.date.toDateString() === day.toDateString();
                                 return (
                                    <div
                                       key={idx}
                                       className={`py-2.5 border-r border-light-gray last:border-0 bg-field ${isSelectedDay ? 'bg-primary/5' : ''}`}
                                    >
                                       <div className="text-xs text-primary font-bold">
                                          {day.getDate()}
                                       </div>
                                       <div className="text-xs uppercase mt-0.5">
                                          {formatCalendarWeekday(day)}
                                       </div>
                                    </div>
                                 );
                              })}
                           </div>

                           {/* Body */}
                           <div className="divide-y divide-light-gray">
                              {Array.from({ length: TIME_SLOTS.length - 1 }).map((_, slotIdx) => {
                                 const startT = TIME_SLOTS[slotIdx];
                                 return (
                                    <div
                                       key={slotIdx}
                                       className="grid grid-cols-6 text-center text-xs"
                                    >
                                       <div className="py-2 bg-field border-r border-light-gray text-secondary font-bold flex items-center justify-center">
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
                                          let labelKey: string | null = null;

                                          if (isSelected) {
                                             cellBg =
                                                'bg-light-green text-green font-bold cursor-pointer';
                                             labelKey = 'selected';
                                          } else if (status === 'EDITING') {
                                             // Previous slot being edited — indigo background
                                             cellBg =
                                                'bg-light-indigo text-indigo font-bold cursor-pointer hover:bg-light-indigo/80';
                                             labelKey = 'previous_selected';
                                          } else if (status === 'PAST') {
                                             cellBg = 'bg-slate-50 cursor-not-allowed';
                                             labelKey = null;
                                          } else if (status === 'BOOKED') {
                                             cellBg =
                                                'bg-light-orange text-orange font-bold cursor-not-allowed';
                                             labelKey = 'booked';
                                          } else if (status === 'BLOCKED') {
                                             cellBg =
                                                'bg-light-gray text-secondary font-bold cursor-not-allowed';
                                             labelKey = 'blocked';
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
                                                className={`py-2 border-r border-light-gray last:border-0 h-full w-full block transition-all ${cellBg}`}
                                             >
                                                {labelKey ? t(labelKey) : null}
                                             </button>
                                          );
                                       })}
                                    </div>
                                 );
                              })}
                           </div>
                        </div>

                        {/* Legend */}
                        <div className="flex flex-wrap gap-4 mt-3 text-xs font-bold justify-center shrink-0">
                           {[
                              { bg: 'bg-white border border-light-gray', key: 'available' },
                              { bg: 'bg-light-green', key: 'selected' },
                              ...(editingRecord
                                 ? [
                                      {
                                         bg: 'bg-light-indigo border border-light-gray',
                                         key: 'previous_selected',
                                      },
                                   ]
                                 : []),
                              { bg: 'bg-light-gray border border-light-gray', key: 'blocked' },
                              { bg: 'bg-light-orange border border-light-gray', key: 'booked' },
                           ].map(({ bg, key }) => (
                              <div key={key} className="flex items-center gap-1">
                                 <span className={`w-6 h-4 rounded ${bg} inline-block shrink-0`} />
                                 <span className="text-secondary">{t(key)}</span>
                              </div>
                           ))}
                        </div>
                     </div>
                  )}

                  {/* Selection + Reason + Actions */}
                  <div className="mt-4 border-t border-yellow pt-4 shrink-0 space-y-3">
                     {/* Selection summary */}
                     <div className="flex items-center gap-2 text-sm">
                        <span className="text-secondary font-bold whitespace-nowrap">
                           {t(editingRecord ? 'new_selection_label' : 'selection_label')}
                        </span>
                        {selectedCalSlot ? (
                           <span className="font-bold text-primary">
                              {selectedCalSlot.date.toLocaleDateString(calendarLocale, {
                                 weekday: 'long',
                                 month: 'short',
                                 day: 'numeric',
                              })}
                              &nbsp;@&nbsp;
                              {formatTimeWithAmPm(TIME_SLOTS[selectedCalSlot.startIndex])} –{' '}
                              {formatTimeWithAmPm(TIME_SLOTS[selectedCalSlot.endIndex])}
                           </span>
                        ) : (
                           <span className="text-secondary italic">
                              {editingRecord
                                 ? 'Click a slot to pick a new time range (or re-click the current block).'
                                 : 'No slots selected. Click available slots above.'}
                           </span>
                        )}
                     </div>

                     {/* Reason */}
                     <div>
                        <label className="block text-sm font-bold text-secondary mb-1">
                           {t('reason_description')}{' '}
                           <span className="font-bold text-secondary"></span>
                        </label>
                        <textarea
                           value={calReason}
                           onChange={(e) => setCalReason(e.target.value)}
                           placeholder={t('reason_description_placeholder')}
                           rows={2}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary text-sm resize-none"
                        />
                     </div>

                     {/* Error */}
                     {calBlockError && (
                        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                           <AlertTriangle size={16} className="shrink-0" />
                           <span>{calBlockError}</span>
                        </div>
                     )}

                     {/* Buttons */}
                      <div className="flex justify-end gap-2">
                         <button
                            type="button"
                            onClick={closeCalendarModal}
                            className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
                         >
                            {t('close')}
                         </button>
                        <button
                           type="button"
                           disabled={!selectedCalSlot || calBlockSubmitting}
                           onClick={handleCalendarBlockSubmit}
                           className={`px-5 py-2 rounded-xl bg-primary font-bold text-sm text-white transition ${
                              selectedCalSlot && !calBlockSubmitting
                                 ? 'hover:bg-selected cursor-pointer active:scale-95'
                                 : 'opacity-50 cursor-not-allowed'
                           }`}
                        >
                           {calBlockSubmitting
                              ? editingRecord
                                 ? 'Updating...'
                                 : 'Blocking...'
                              : editingRecord
                                ? t('save_changes')
                                : t('block_slot')}
                        </button>
                     </div>
                  </div>
               </div>
            </div>
         )}
      </div>
   );
}
