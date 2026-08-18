import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import StatusModal from '../components/StatusModal';
import ConfirmModal from '../components/ConfirmModal';
import {
   getMyHistory,
   cancelBooking,
   getCredits,
   getEquipmentAvailability,
   modifyBooking,
   type BookingRow,
   type CreditDetails,
   type AvailabilityResponse,
} from '../services/booking';
import { getUser } from '../services/auth.storage';
import { formatDate, formatDatetime } from '../utils/dateUtils';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import {
   Calendar,
   Clock,
   Eye,
   Mail,
   FileText,
   Search,
   ArrowLeft,
   ArrowRight,
} from 'lucide-react';

const PAGE_SIZE = 10;
const STUDENT_AND_STAFF_ROLES = ['UG_STUDENT', 'PG_COURSEWORK_STUDENT', 'PG_RESEARCH_STUDENT', 'STAFF'];
const TIME_SLOTS = [
   '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
   '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
   '15:00', '15:30', '16:00', '16:30', '17:00'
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

type ModifyWizardState = {
   booking: BookingRow;
   step: number; // 1: Reselect slot, 2: Adjust form details
   currentWeekStart: Date;
   availability: AvailabilityResponse | null;
   selectedDate: Date;
   selectedStartIndex: number;
   selectedEndIndex: number;
   projectTitle: string;
   supervisor: string;
   bookingMethod: 'CREDIT' | 'PAYMENT_PROOF';
   paymentProofFile: File | null;
   supportingDocFile: File | null;
   agreedTerms: boolean;
   credits: CreditDetails | null;
   selectedProcessingSlotId?: string | null;
};

export default function MyBookings() {
   const { t } = useTranslation();
   const navigate = useNavigate();
   const currentUser = getUser();
   const isInternal = currentUser?.role ? STUDENT_AND_STAFF_ROLES.includes(currentUser.role) || currentUser.role === 'LAB_ADMIN' || currentUser.role === 'SUPER_ADMIN' : false;

   const [bookings, setBookings] = useState<BookingRow[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [page, setPage] = useState(1);

   // Modification State
   const [modifyState, setModifyState] = useState<ModifyWizardState | null>(null);
   const [actionLoading, setActionLoading] = useState(false);
   const [modifyError, setModifyError] = useState('');

   const isSampleBased = modifyState?.booking?.equipment?.charging_type === 'SAMPLE';
   const numSamples = modifyState?.booking?.num_samples ?? 1;

   const maxAllowedSamples = (() => {
      if (!modifyState) return 999;
      const equipMax = modifyState.booking.equipment.max_samples_per_day || 999;
      if (modifyState.selectedProcessingSlotId) {
         const slot = modifyState.availability?.slots?.find((s: any) => s.slot_id === modifyState.selectedProcessingSlotId);
         if (slot) {
            const pad = (n: number) => n.toString().padStart(2, '0');
            const dayStr = `${modifyState.selectedDate.getFullYear()}-${pad(modifyState.selectedDate.getMonth() + 1)}-${pad(modifyState.selectedDate.getDate())}`;

            const slotBookings = modifyState.availability?.bookings?.filter((b) => {
               const bStart = new Date(b.start_time).getTime();
               const bEnd = new Date(b.end_time).getTime();
               const origStart = new Date(modifyState.booking.start_time).getTime();
               const origEnd = new Date(modifyState.booking.end_time).getTime();
               if (bStart === origStart && bEnd === origEnd) {
                  return false;
               }
               return b.date === dayStr && b.processing_slot_id === slot.slot_id;
            }) || [];
            const totalBooked = slotBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
            const remaining = slot.max_sample_capacity - totalBooked;
            return Math.min(equipMax, remaining);
         }
      }
      return equipMax;
   })();

   // Detail Modal State
   const [selectedBooking, setSelectedBooking] = useState<BookingRow | null>(null);

   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
      onClose?: () => void;
   } | null>(null);

   const [confirmModal, setConfirmModal] = useState<{
      open: boolean;
      title: string;
      message: string;
      onConfirm: () => void;
   } | null>(null);

   const [filterStatus, setFilterStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'ALL'>('PENDING');
   const [searchQuery, setSearchQuery] = useState('');

   const isOriginalBookingSlot = (day: Date, slotIdx: number) => {
      if (!modifyState) return false;
      const slotStart = new Date(day);
      const [sh, sm] = TIME_SLOTS[slotIdx].split(':');
      slotStart.setHours(Number(sh), Number(sm), 0, 0);

      const slotEnd = new Date(day);
      const [eh, em] = TIME_SLOTS[slotIdx + 1].split(':');
      slotEnd.setHours(Number(eh), Number(em), 0, 0);

      const origStart = new Date(modifyState.booking.start_time);
      const origEnd = new Date(modifyState.booking.end_time);

      return slotStart < origEnd && slotEnd > origStart;
   };

   const getModifySlotForTime = (availability: AvailabilityResponse | null, day: Date, slotIdx: number) => {
      if (!availability || !availability.slots || availability.charging_type !== 'SAMPLE') return null;

      const slotStart = new Date(day);
      const [sh, sm] = TIME_SLOTS[slotIdx].split(':');
      slotStart.setHours(Number(sh), Number(sm), 0, 0);

      const slotEnd = new Date(day);
      const [eh, em] = TIME_SLOTS[slotIdx + 1].split(':');
      slotEnd.setHours(Number(eh), Number(em), 0, 0);

      return availability.slots.find((s: any) => {
         const sStart = new Date(day);
         const [ssh, ssm] = s.start_time.split(':');
         sStart.setHours(Number(ssh), Number(ssm), 0, 0);

         const sEnd = new Date(day);
         const [seh, sem] = s.end_time.split(':');
         sEnd.setHours(Number(seh), Number(sem), 0, 0);

         return slotStart >= sStart && slotEnd <= sEnd;
      });
   };

   const loadHistory = async () => {
      setLoading(true);
      try {
         const res = await getMyHistory();
         setBookings(res.data);
         setError('');
      } catch (err: any) {
         setError(t('unable_to_load_bookings'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      loadHistory();
   }, []);

   const handleCancel = (booking: BookingRow) => {
      const isApproved = booking.status === 'APPROVED';
      const confirmMsg = isApproved
         ? t('confirm_cancel_approved')
         : t('confirm_cancel_pending');

      setConfirmModal({
         open: true,
         title: t('cancel_booking'),
         message: confirmMsg,
         onConfirm: async () => {
            setConfirmModal(null);
            setSelectedBooking(null);
            setActionLoading(true);
            try {
               await cancelBooking(booking.booking_id);
               setStatusModal({
                  open: true,
                  type: 'success',
                  title: t('status_cancelled'),
                  message: t('cancel_success'),
                  onClose: () => {
                     loadHistory();
                  }
               });
            } catch (err: any) {
               const code = err.response?.data?.code || err.response?.data?.message || 'error';
               const errMsg = code === 'cancellation_too_late'
                  ? t('cancellation_too_late_err')
                  : t('cancellation_failed_err', { error: code });
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('cancel_booking'),
                  message: errMsg,
                  onClose: () => {
                     loadHistory();
                  }
               });
            } finally {
               setActionLoading(false);
            }
         }
      });
   };

   // Check if 3-day restriction allows cancellation of an approved booking
   const canCancelApproved = (startTimeStr: string) => {
      const start = new Date(startTimeStr);
      const limit = new Date();
      limit.setDate(limit.getDate() + 3);
      return start >= limit;
   };

   // Check if scheduled session has not passed yet to allow modification
   const canModifyRejected = (startTimeStr: string) => {
      return new Date(startTimeStr) >= new Date();
   };

   const handleContactPic = () => {
      if (!selectedBooking?.equipment?.pic_email) return;
      const subject = encodeURIComponent(`Inquiry regarding booking for ${selectedBooking.equipment.equipment_name}`);
      const body = encodeURIComponent(`Hi ${selectedBooking.equipment.pic_name || 'PIC'},\n\nI have an inquiry regarding my booking (ID: ${selectedBooking.booking_id}) scheduled on ${formatDate(selectedBooking.start_time)}.\n\nThank you.`);
      window.location.href = `mailto:${selectedBooking.equipment.pic_email}?subject=${subject}&body=${body}`;
   };

   const handleModalCancel = async () => {
      if (!selectedBooking) return;
      await handleCancel(selectedBooking);
   };

   const handleModalModify = () => {
      if (!selectedBooking) return;
      const bookingToModify = selectedBooking;
      setSelectedBooking(null);
      startModifyFlow(bookingToModify);
   };

   // ==========================================
   // MODIFICATION MODAL IMPLEMENTATION
   // ==========================================
   const startModifyFlow = async (booking: BookingRow) => {
      setModifyError('');
      setActionLoading(true);

      const bDate = new Date(booking.start_time);
      // Determine Monday of booking week
      const day = bDate.getDay();
      const diff = bDate.getDate() - day + (day === 0 ? -6 : 1);
      const mon = new Date(bDate.setDate(diff));
      mon.setHours(0, 0, 0, 0);

      // Parse start and end slot indexes
      const sTimeStr = new Date(booking.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
      const eTimeStr = new Date(booking.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });

      const getSlotIndex = (timeStr: string) => {
         const [h, m] = timeStr.split(':');
         const formatted = `${h}:${m}`;
         return TIME_SLOTS.indexOf(formatted);
      };

      const startIndex = getSlotIndex(sTimeStr);
      const endIndex = getSlotIndex(eTimeStr);

      try {
         let userCredits: CreditDetails | null = null;
         if (isInternal) {
            const crRes = await getCredits();
            userCredits = crRes.data;
         }

         const pad = (n: number) => n.toString().padStart(2, '0');
         const startWeekStr = `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}-${pad(mon.getDate())}`;
         const endWeekDate = new Date(mon.getTime() + 4 * 24 * 60 * 60 * 1000);
         const endWeekStr = `${endWeekDate.getFullYear()}-${pad(endWeekDate.getMonth() + 1)}-${pad(endWeekDate.getDate())}`;

         const avRes = await getEquipmentAvailability(booking.equipment_id, startWeekStr, endWeekStr);

         setModifyState({
            booking,
            step: 1,
            currentWeekStart: mon,
            availability: avRes.data,
            selectedDate: new Date(booking.start_time),
            selectedStartIndex: startIndex !== -1 ? startIndex : 0,
            selectedEndIndex: endIndex !== -1 ? endIndex : 1,
            projectTitle: booking.project_title,
            supervisor: booking.supervisor,
            bookingMethod: booking.booking_method,
            paymentProofFile: null,
            supportingDocFile: null,
            agreedTerms: false,
            credits: userCredits,
            selectedProcessingSlotId: booking.processing_slot_id,
         });
      } catch (err) {
         console.error('Failed to initialize modify wizard', err);
         alert(t('unable_load_details_edit'));
      } finally {
         setActionLoading(false);
      }
   };

   // Reload availability when week shifts in modal
   const reloadModifyAvailability = async (mon: Date) => {
      if (!modifyState) return;
      setActionLoading(true);
      const pad = (n: number) => n.toString().padStart(2, '0');
      const startWeekStr = `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}-${pad(mon.getDate())}`;
      const endWeekDate = new Date(mon.getTime() + 4 * 24 * 60 * 60 * 1000);
      const endWeekStr = `${endWeekDate.getFullYear()}-${pad(endWeekDate.getMonth() + 1)}-${pad(endWeekDate.getDate())}`;

      try {
         const avRes = await getEquipmentAvailability(modifyState.booking.equipment_id, startWeekStr, endWeekStr);
         setModifyState((prev) => {
            if (!prev) return null;
            return {
               ...prev,
               currentWeekStart: mon,
               availability: avRes.data,
            };
         });
      } catch (err) {
         console.error('Failed to load availability', err);
      } finally {
         setActionLoading(false);
      }
   };

   const shiftModifyWeek = (weeks: number) => {
      if (!modifyState) return;
      const next = new Date(modifyState.currentWeekStart);
      next.setDate(next.getDate() + weeks * 7);
      reloadModifyAvailability(next);
   };

   const isModifySlotUnavailable = (day: Date, slotIdx: number) => {
      if (!modifyState?.availability) return true;

      const isSampleBased = modifyState.booking.equipment.charging_type === 'SAMPLE';

      const slotStart = new Date(day);
      const [sh, sm] = TIME_SLOTS[slotIdx].split(':');
      slotStart.setHours(Number(sh), Number(sm), 0, 0);

      const slotEnd = new Date(day);
      const [eh, em] = TIME_SLOTS[slotIdx + 1].split(':');
      slotEnd.setHours(Number(eh), Number(em), 0, 0);

      // Past check
      if (slotStart < new Date()) return true;

      // Check overlap with blocked schedules
      const overlapsBlocked = modifyState.availability.blockedSchedules.some((s) => {
         const sStart = new Date(s.start_time);
         const sEnd = new Date(s.end_time);
         return slotStart < sEnd && slotEnd > sStart;
      });

      if (overlapsBlocked) return true;

      if (isSampleBased) {
         // Find processing slot
         const slot = getModifySlotForTime(modifyState.availability, day, slotIdx);
         if (!slot) return true;

         // Check if slot overlaps with own current booking start/end times
         // For sample-based, we exclude our own booking's samples from the slot's totalBooked calculation
         const pad = (n: number) => n.toString().padStart(2, '0');
         const dayStr = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

         const slotBookings = modifyState.availability.bookings.filter((b) => {
            // Exclude own booking
            const bStart = new Date(b.start_time).getTime();
            const bEnd = new Date(b.end_time).getTime();
            const origStart = new Date(modifyState.booking.start_time).getTime();
            const origEnd = new Date(modifyState.booking.end_time).getTime();
            if (bStart === origStart && bEnd === origEnd) {
               return false;
            }
            return b.date === dayStr && b.processing_slot_id === slot.slot_id;
         });

         const totalBooked = slotBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
         const remaining = slot.max_sample_capacity - totalBooked;

         if (remaining <= 0) {
            return true;
         }
      } else {
         // Check overlap with bookings, excluding the current booking being edited
         const overlapsBooking = modifyState.availability.bookings.some((b) => {
            const bStart = new Date(b.start_time);
            const bEnd = new Date(b.end_time);
            // Exclude own booking
            const bStartStr = new Date(b.start_time).toDateString();
            const origStartStr = new Date(modifyState.booking.start_time).toDateString();
            const origStart = new Date(modifyState.booking.start_time).getTime();
            const origEnd = new Date(modifyState.booking.end_time).getTime();
            if (bStartStr === origStartStr && bStart.getTime() === origStart && bEnd.getTime() === origEnd) {
               return false;
            }
            return slotStart < bEnd && slotEnd > bStart;
         });

         if (overlapsBooking) return true;
      }

      return false;
   };

   const handleNumSamplesChange = (newNumSamples: number) => {
      if (!modifyState) return;

      const isSampleBased = modifyState.booking.equipment.charging_type === 'SAMPLE';
      if (!isSampleBased) return;

      const avgDuration = Number(modifyState.booking.equipment.avg_duration_per_sample ?? 0);
      const slotsNeeded = Math.ceil(newNumSamples * avgDuration * 2);

      const day = modifyState.selectedDate;
      const startIdx = modifyState.selectedStartIndex;
      const endIdx = startIdx + slotsNeeded;

      // Check if new end index goes past day boundary
      if (endIdx > TIME_SLOTS.length - 1) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('modify_failed_title'),
            message: t('booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or reduce the number of samples.',
         });
         return;
      }

      // Check if new range overlaps with unavailable slots
      for (let i = startIdx; i < endIdx; i++) {
         if (isModifySlotUnavailable(day, i)) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('modify_failed_title'),
               message: t('booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or reduce the number of samples.',
            });
            return;
         }
      }

      setModifyState((prev) => {
         if (!prev) return null;
         return {
            ...prev,
            booking: {
               ...prev.booking,
               num_samples: newNumSamples,
            },
            selectedEndIndex: endIdx,
         };
      });
   };

   const handleModifySlotClick = (day: Date, slotIdx: number) => {
      if (!modifyState || !modifyState.availability) return;

      const isSampleBased = modifyState.booking.equipment.charging_type === 'SAMPLE';
      const numSamples = modifyState.booking.num_samples ?? 1;
      const avgDuration = Number(modifyState.booking.equipment.avg_duration_per_sample ?? 0);
      const slotsNeeded = isSampleBased ? Math.ceil(numSamples * avgDuration * 2) : 1;

      if (isSampleBased) {
         const slot = getModifySlotForTime(modifyState.availability, day, slotIdx);
         if (!slot) return;

         const startIdx = slotIdx;
         const endIdx = slotIdx + slotsNeeded;

         if (endIdx > TIME_SLOTS.length - 1) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('modify_failed_title'),
               message: t('booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or different time slot or reduce the number of samples.',
            });
            return;
         }

         // Check if the selected range exceeds the boundaries of this processing slot
         const slotEndIdx = TIME_SLOTS.indexOf(slot.end_time);
         if (endIdx > slotEndIdx) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('modify_failed_title'),
               message: t('booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or different time slot or reduce the number of samples.',
            });
            return;
         }

         // Check if the requested samples exceed the remaining capacity of the processing slot
         const pad = (n: number) => n.toString().padStart(2, '0');
         const dayStr = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

         const slotBookings = modifyState.availability.bookings.filter((b) => {
            // Exclude own booking
            const bStart = new Date(b.start_time).getTime();
            const bEnd = new Date(b.end_time).getTime();
            const origStart = new Date(modifyState.booking.start_time).getTime();
            const origEnd = new Date(modifyState.booking.end_time).getTime();
            if (bStart === origStart && bEnd === origEnd) {
               return false;
            }
            return b.date === dayStr && b.processing_slot_id === slot.slot_id;
         });

         const totalBooked = slotBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
         const remaining = slot.max_sample_capacity - totalBooked;

         if (numSamples > remaining) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('modify_failed_title'),
               message: t('booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or different time slot or reduce the number of samples.',
            });
            return;
         }

         // Check if all cells in the range are available
         for (let i = startIdx; i < endIdx; i++) {
            if (isModifySlotUnavailable(day, i)) {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('modify_failed_title'),
                  message: t('range_contains_unavailable_err') || 'The selected range contains unavailable time slots.',
               });
               return;
            }
         }

         setModifyState((prev) => {
            if (!prev) return null;
            return {
               ...prev,
               selectedDate: day,
               selectedStartIndex: startIdx,
               selectedEndIndex: endIdx,
               selectedProcessingSlotId: slot.slot_id,
            };
         });
      } else {
         if (isModifySlotUnavailable(day, slotIdx)) return;

         const sameDay = modifyState.selectedDate.toDateString() === day.toDateString();

         if (!sameDay) {
            setModifyState((prev) => {
               if (!prev) return null;
               return {
                  ...prev,
                  selectedDate: day,
                  selectedStartIndex: slotIdx,
                  selectedEndIndex: slotIdx + 1,
               };
            });
            return;
         }

         if (slotIdx === modifyState.selectedStartIndex) {
            // Deselect or do nothing
         } else if (slotIdx < modifyState.selectedStartIndex) {
            setModifyState((prev) => {
               if (!prev) return null;
               return {
                  ...prev,
                  selectedStartIndex: slotIdx,
               };
            });
         } else {
            const maxHours = (modifyState.booking.equipment.max_hours_slot ?? (modifyState.booking.equipment as any).max_hours_per_booking)
               ? Number(modifyState.booking.equipment.max_hours_slot ?? (modifyState.booking.equipment as any).max_hours_per_booking)
               : 24;
            const durationHours = (slotIdx + 1 - modifyState.selectedStartIndex) * 0.5;

            if (durationHours > maxHours) {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('modify_failed_title'),
                  message: t('max_hours_limit_err', { max: maxHours }),
               });
               return;
            }

            // Check if unavailable slots in between
            for (let i = modifyState.selectedStartIndex; i <= slotIdx; i++) {
               if (isModifySlotUnavailable(day, i)) {
                  setStatusModal({
                     open: true,
                     type: 'error',
                     title: t('modify_failed_title'),
                     message: t('range_contains_unavailable_err'),
                  });
                  return;
               }
            }

            setModifyState((prev) => {
               if (!prev) return null;
               return {
                  ...prev,
                  selectedEndIndex: slotIdx + 1,
               };
            });
         }
      }
   };

   const handleModifySubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!modifyState) return;
      if (!modifyState.agreedTerms) {
         setModifyError(t('agree_terms_err'));
         return;
      }
      if (!modifyState.projectTitle.trim() || (isInternal && !modifyState.supervisor.trim())) {
         setModifyError(isInternal ? t('project_title_supervisor_req_err') : t('project_title_req_err'));
         return;
      }

      const cost = getModifyCost();
      if (modifyState.bookingMethod === 'CREDIT' && modifyState.credits && cost > modifyState.credits.remaining_credit) {
         setModifyError(t('insufficient_credits_err'));
         return;
      }
      if (modifyState.bookingMethod === 'PAYMENT_PROOF' && !modifyState.booking.payment_proof_url && !modifyState.paymentProofFile) {
         setModifyError(t('payment_receipt_req_err'));
         return;
      }

      setActionLoading(true);
      setModifyError('');

      // Build date / times
      const day = modifyState.selectedDate;
      const startSlotStr = TIME_SLOTS[modifyState.selectedStartIndex];
      const endSlotStr = TIME_SLOTS[modifyState.selectedEndIndex];

      const start = new Date(day);
      const [sh, sm] = startSlotStr.split(':');
      start.setHours(Number(sh), Number(sm), 0, 0);

      const end = new Date(day);
      const [eh, em] = endSlotStr.split(':');
      end.setHours(Number(eh), Number(em), 0, 0);

      const pad = (n: number) => n.toString().padStart(2, '0');
      const dateStr = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

      const formData = new FormData();
      formData.append('equipment_id', modifyState.booking.equipment_id);
      formData.append('date', dateStr);
      formData.append('start_time', start.toISOString());
      formData.append('end_time', end.toISOString());
      formData.append('booking_method', modifyState.bookingMethod);
      formData.append('project_title', modifyState.projectTitle);
      formData.append('supervisor', modifyState.supervisor);

      const isSampleBased = modifyState.booking.equipment.charging_type === 'SAMPLE';
      if (isSampleBased) {
         formData.append('num_samples', String(modifyState.booking.num_samples ?? 1));
         if (modifyState.selectedProcessingSlotId) {
            formData.append('processing_slot_id', modifyState.selectedProcessingSlotId);
         }
      }

      if (modifyState.paymentProofFile) {
         formData.append('payment_proof', modifyState.paymentProofFile);
      }
      if (modifyState.supportingDocFile) {
         formData.append('supporting_document', modifyState.supportingDocFile);
      }

      try {
         await modifyBooking(modifyState.booking.booking_id, formData);
         setModifyState(null);
         setStatusModal({
            open: true,
            type: 'success',
            title: t('modify_success_title'),
            message: t('modify_success'),
            onClose: () => {
               loadHistory();
            }
         });
      } catch (err: any) {
         const code = err.response?.data?.code || err.response?.data?.message || 'error';
         setStatusModal({
            open: true,
            type: 'error',
            title: t('modify_failed_title'),
            message: t('modify_failed_err', { error: code }),
         });
      } finally {
         setActionLoading(false);
      }
   };

   // Calculations for modify state
   const getModifyHours = () => {
      if (!modifyState) return 0;
      return (modifyState.selectedEndIndex - modifyState.selectedStartIndex) * 0.5;
   };

   const getModifyRate = () => {
      if (!modifyState) return 0;
      return isInternal
         ? Number(modifyState.booking.equipment.rate_hour_internal ?? (modifyState.booking.equipment as any).rate_per_hour_internal ?? 0)
         : Number(modifyState.booking.equipment.rate_hour_external ?? (modifyState.booking.equipment as any).rate_per_hour_external ?? 0);
   };

   const getModifyCost = () => {
      if (!modifyState) return 0;
      const isSampleBased = modifyState.booking.equipment.charging_type === 'SAMPLE';
      if (isSampleBased) {
         const numSamples = modifyState.booking.num_samples ?? 1;
         const rate = isInternal
            ? Number((modifyState.booking.equipment as any).rate_per_sample_internal ?? modifyState.booking.equipment.rate_sample_internal ?? 0)
            : Number((modifyState.booking.equipment as any).rate_per_sample_external ?? modifyState.booking.equipment.rate_sample_external ?? 0);
         return numSamples * rate;
      }
      return getModifyHours() * getModifyRate();
   };

   const getFileNameFromUrl = (value?: string | null) => {
      if (!value) return '';
      const fileName = value.split('/').pop() || '';
      return fileName ? decodeURIComponent(fileName) : '';
   };

     // Filtering logic
     const filteredBookings = bookings
        .filter((b) => {
           // Status Filter
           if (filterStatus !== 'ALL' && b.status !== filterStatus) {
              return false;
           }
           // Search Query Filter (Equipment name, Lab name, Category, Project title, Supervisor)
           if (searchQuery.trim()) {
              const query = searchQuery.toLowerCase();
              const matchEquip = b.equipment?.equipment_name?.toLowerCase().includes(query) ||
                 b.equipment?.lab?.lab_name?.toLowerCase().includes(query) ||
                 b.equipment?.category?.toLowerCase().includes(query);
              const matchProject = b.project_title?.toLowerCase().includes(query) ||
                 b.supervisor?.toLowerCase().includes(query);
              return matchEquip || matchProject;
           }
           return true;
        })
        .sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());

     // Pagination & sorting logic
     const total = filteredBookings.length;
     const paginatedBookings = filteredBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

      const handleTabChange = (status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'ALL') => {
         setFilterStatus(status);
         setPage(1);
      };

      const handleBookAgain = () => {
         if (!selectedBooking) return;
         navigate('/book-equipment', { state: { bookingToRepeat: selectedBooking } });
         setSelectedBooking(null);
      };

   return (
      <div className="flex flex-col gap-6">
         {/* Header */}
         <div>
            <h1 className="text-3xl font-bold text-primary">{t('menu_my_bookings')}</h1>
            <p className="mt-1 text-secondary">
               {t('my_bookings_desc')}
            </p>
         </div>

         {/* Content */}
         {loading ? (
            <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
            </div>
         ) : error ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-red-max p-6">
               <p className="font-semibold text-lg">{error}</p>
               <button onClick={loadHistory} className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer">
                  {t('try_again')}
               </button>
            </div>
         ) : bookings.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-secondary">
               <Calendar size={48} className="mb-4 opacity-50" />
               <p className="text-lg">{t('no_bookings_submitted')}</p>
            </div>
         ) : (
            <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
               {/* Filter and Search Bar Combined inside the table card */}
               <div className="p-6 border-b border-light-gray flex flex-col md:flex-row md:items-center justify-between gap-4">
                  {/* Tabs */}
                  <div className="flex border-b border-light-gray">
                     {(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'ALL'] as const).map((status) => (
                        <button
                           key={status}
                           onClick={() => handleTabChange(status)}
                           className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                              filterStatus === status
                                 ? 'border-primary text-primary'
                                 : 'border-transparent text-secondary hover:text-primary'
                           }`}
                        >
                           {String(
                              status === 'ALL'
                                 ? t('tab_all')
                                 : status === 'PENDING'
                                 ? t('pending')
                                 : status === 'APPROVED'
                                 ? t('status_approved')
                                 : status === 'REJECTED'
                                 ? t('status_rejected')
                                 : status === 'CANCELLED'
                                 ? t('status_cancelled')
                                 : t('expired')
                           ).toLocaleUpperCase()}
                           {bookings.filter((b) => status === 'ALL' || b.status === status).length > 0 && (
                              <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                                 status === 'PENDING'
                                    ? 'bg-yellow/20 text-yellow'
                                    : status === 'APPROVED'
                                    ? 'bg-green/20 text-green'
                                    : status === 'REJECTED'
                                    ? 'bg-red/20 text-red'
                                    : status === 'CANCELLED'
                                    ? 'bg-orange/20 text-orange'
                                    : status === 'EXPIRED'
                                    ? 'bg-brown/20 text-brown'
                                    : 'bg-slate-200 text-slate-700'
                              }`}>
                                 {bookings.filter((b) => status === 'ALL' || b.status === status).length}
                              </span>
                           )}
                        </button>
                     ))}
                  </div>

                  {/* Search Input */}
                  <div className="flex-1 max-w-md relative w-full">
                     <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-secondary pointer-events-none">
                        <Search size={18} />
                     </span>
                     <input
                        type="text"
                        placeholder={t('search_equipment')}
                        value={searchQuery}
                        onChange={(e) => {
                           setSearchQuery(e.target.value);
                           setPage(1);
                        }}
                        className="w-full rounded-xl border border-light-gray bg-white pl-11 pr-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                     />
                  </div>
               </div>

               {filteredBookings.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center text-secondary p-6">
                     <FileText size={48} className="mb-4 opacity-50" />
                     <p className="text-lg">{t('no_bookings_found_apps')}</p>
                  </div>
               ) : (
                  <>
                     <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-sm font-bold text-secondary">
                           <th className="px-6 py-4">{t('equipment')}</th>
                           <th className="px-6 py-4">{t('lab_location_header')}</th>
                           <th className="px-6 py-4">{t('booking_date_time')}</th>
                           <th className="px-6 py-4 text-right">{t('cost')}</th>
                           <th className="px-6 py-4">{t('method')}</th>
                           <th className="px-6 py-4">{t('status')}</th>
                           <th className="px-6 py-4 text-center">{t('actions')}</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-light-gray text-primary">
                        {paginatedBookings.map((b) => {
                           const getStatusBadgeStyle = (status: string) => {
                              switch (status) {
                                 case 'APPROVED':
                                    return 'bg-light-green text-green border-green';
                                 case 'REJECTED':
                                    return 'bg-light-red text-red border-red';
                                 case 'CANCELLED':
                                    return 'bg-light-orange text-orange border-orange';
                                 case 'EXPIRED':
                                    return 'bg-light-brown text-brown border-brown';
                                 case 'PENDING':
                                 default:
                                    return 'bg-light-yellow text-yellow border-yellow';
                              }
                           };

                           return (
                              <tr key={b.booking_id} className="hover:bg-slate-50/50 transition">
                                 <td className="px-6 py-4 text-primary font-semibold">
                                    {b.equipment?.equipment_name}
                                 </td>
                                 <td className="px-6 py-4 text-primary">
                                    <div className="font-semibold">{b.equipment?.lab?.lab_name}</div>
                                    <div className="mt-0.5 text-secondary text-sm ">{b.equipment?.lab?.location}</div>
                                 </td>
                                 <td className="px-6 py-4 text-primary">
                                    <div className="font-semibold">{formatDate(b.start_time)}</div>
                                    <div className="mt-0.5 text-secondary text-sm ">
                                       {new Date(b.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} - {new Date(b.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
                                    </div>
                                 </td>
                                 <td className="px-6 py-4 text-right font-semibold text-primary">
                                    RM {Number(b.cost).toFixed(2)}
                                 </td>
                                 <td className="px-6 py-4 text-primary font-semibold">
                                    {b.booking_method === 'CREDIT' ? t('lims_credit') : t('payment_proof')}
                                 </td>
                                 <td className="px-6 py-4">
                                    <div className="flex flex-col gap-1">
                                       <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold w-max uppercase ${getStatusBadgeStyle(b.status)}`}>
                                          {String(t('status_' + b.status.toLowerCase())).toLocaleUpperCase()}
                                       </span>
                                    </div>
                                 </td>
                                 <td className="px-6 py-4">
                                    <div className="flex items-center justify-center gap-2">
                                       <button
                                          onClick={() => setSelectedBooking(b)}
                                          disabled={actionLoading}
                                          title={t('view_details')}
                                          className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
                                       >
                                          <Eye size={18} />
                                       </button>
                                    </div>
                                 </td>
                              </tr>
                           );
                        })}
                     </tbody>
                  </table>
               </div>

               <TablePagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={total}
                  onPrev={() => setPage((p) => Math.max(p - 1, 1))}
                  onNext={() => setPage((p) => Math.min(p + 1, Math.ceil(total / PAGE_SIZE)))}
               />
            </>
         )}
      </div>
   )}

         {/*  MODIFY REJECTED BOOKING MODAL */}
         {modifyState && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
               <div className="w-full max-w-4xl bg-white rounded-2xl p-6 shadow-2xl my-8 relative max-h-[95vh] flex flex-col">
                  <div className="mb-5 shrink-0">
                     <h3 className="text-xl font-bold text-primary">
                        {t('modify_rejected_booking')}
                     </h3>
                  </div>

                  {modifyState.step === 1 ? (
                     // STEP 1: RESELECT SLOT CALENDAR
                     <div className="flex-1 flex flex-col min-h-0 overflow-hidden space-y-4">
                        <div className="p-4 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100 shrink-0">
                           <div>
                              <div className="text-xs text-secondary font-bold">{t('equipment')}</div>
                              <div className="font-bold text-primary">{modifyState.booking.equipment.equipment_name}</div>
                           </div>
                           <div className="text-right">
                              <div className="text-xs text-secondary font-bold">
                                 {isSampleBased ? t('avg_duration_per_sample') : t('max_hours_slot')}
                              </div>
                              <div className="font-bold text-primary">
                                 {isSampleBased ? (
                                    `${modifyState.booking.equipment.avg_duration_per_sample ?? 0}h`
                                 ) : (
                                    (() => {
                                       const maxHours = modifyState.booking.equipment.max_hours_slot ?? (modifyState.booking.equipment as any).max_hours_per_booking;
                                       return maxHours ? `${maxHours} ${t('hrs')}` : t('no_limit');
                                     })()
                                  )}
                              </div>
                           </div>
                        </div>

                        {isSampleBased && (
                           <div className="p-4 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100 shrink-0">
                              <div>
                                 <div className="text-xs text-secondary font-bold">{t('num_samples')}</div>
                              </div>
                              <div className="flex items-center gap-2">
                                 <button
                                    type="button"
                                    disabled={numSamples <= 1}
                                    onClick={() => handleNumSamplesChange(Math.max(1, numSamples - 1))}
                                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-light-gray bg-white font-bold text-md text-primary hover:bg-field active:scale-95 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed select-none transition-all"
                                 >
                                    -
                                 </button>
                                 <div className="w-16 text-center bg-white rounded-xl border border-light-gray font-bold text-xs text-primary h-9 flex items-center justify-center select-none">
                                    {numSamples}
                                 </div>
                                 <button
                                    type="button"
                                    disabled={numSamples >= maxAllowedSamples}
                                    onClick={() => handleNumSamplesChange(Math.min(maxAllowedSamples, numSamples + 1))}
                                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-light-gray bg-white font-bold text-md text-primary hover:bg-field active:scale-95 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed select-none transition-all"
                                 >
                                    +
                                 </button>
                              </div>
                           </div>
                        )}

                        {/* Calendar week range selector */}
                        <div className="flex items-center justify-between shrink-0">
                           <button
                              type="button"
                              onClick={() => shiftModifyWeek(-1)}
                              className="inline-flex w-fit flex-nowrap items-center gap-1.5 whitespace-nowrap px-3 py-1.5 border border-light-gray rounded-lg bg-primary text-sm text-white hover:bg-selected cursor-pointer font-semibold active:scale-95"
                           >
                              <ArrowLeft size={14} className="shrink-0" />
                              <span>{t('prev_week')}</span>
                           </button>
                           <span className="text-sm font-bold text-primary bg-field px-4 py-1.5 rounded-lg border border-light-gray">
                              {modifyState.currentWeekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - {new Date(modifyState.currentWeekStart.getTime() + 4 * 24 * 60 * 60 * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                           </span>
                           <button
                              type="button"
                              onClick={() => shiftModifyWeek(1)}
                              className="inline-flex w-fit flex-nowrap items-center gap-1.5 whitespace-nowrap px-3 py-1.5 border border-light-gray rounded-lg bg-primary text-sm text-white hover:bg-selected cursor-pointer font-semibold active:scale-95"
                           >
                              <span>{t('next_week')}</span>
                              <ArrowRight size={14} className="shrink-0" />
                           </button>
                        </div>

                        {/* Calendar Selector Grid */}
                        <div className="calendar-scrollbar border border-light-gray rounded-xl overflow-hidden flex-1 min-h-0 overflow-y-auto">
                           {/* Cols Header */}
                           <div className="sticky top-0 z-10 grid grid-cols-6 border-b border-light-gray bg-field text-center font-bold text-sm text-secondary">
                              <div className="py-2.5 border-r border-light-gray flex items-center justify-center bg-field">
                                 <Clock size={14} />
                              </div>
                              {Array.from({ length: 5 }).map((_, idx) => {
                                 const day = new Date(modifyState.currentWeekStart);
                                 day.setDate(day.getDate() + idx);
                                 const isSelectedDay = modifyState.selectedDate.toDateString() === day.toDateString();
                                 return (
                                    <div key={idx} className={`py-2.5 border-r border-light-gray last:border-0 bg-field ${isSelectedDay ? 'bg-primary/5 text-primary' : ''}`}>
                                       <div className="text-xs text-primary font-bold">{day.getDate()}</div>
                                       <div className="text-xs mt-0.5">{day.toLocaleDateString('en-US', { weekday: 'short' })}</div>
                                    </div>
                                 );
                              })}
                           </div>

                           {/* Calendar Rows */}
                           <div className="divide-y divide-light-gray">
                              {Array.from({ length: TIME_SLOTS.length - 1 }).map((_, slotIdx) => {
                                 const startT = TIME_SLOTS[slotIdx];

                                 return (
                                    <div key={slotIdx} className="grid grid-cols-6 text-center text-xs">
                                       <div className="py-2 bg-field border-r border-light-gray text-secondary font-bold flex items-center justify-center">
                                          {formatTimeWithAmPm(startT)}
                                       </div>

                                       {Array.from({ length: 5 }).map((_, dIdx) => {
                                          const day = new Date(modifyState.currentWeekStart);
                                          day.setDate(day.getDate() + dIdx);

                                          const unavailable = isModifySlotUnavailable(day, slotIdx);
                                          const isSelected = modifyState.selectedDate.toDateString() === day.toDateString() &&
                                             slotIdx >= modifyState.selectedStartIndex &&
                                             slotIdx < modifyState.selectedEndIndex;
                                          const isPrevSelected = isOriginalBookingSlot(day, slotIdx);

                                          const isPastSlot = (() => {
                                             const slotEnd = new Date(day);
                                             const [eh, em] = TIME_SLOTS[slotIdx + 1].split(':');
                                             slotEnd.setHours(Number(eh), Number(em), 0, 0);
                                             return slotEnd < new Date();
                                          })();

                                          let cellBg = 'bg-white hover:bg-field cursor-pointer';
                                          let label = '';

                                          if (isSelected) {
                                             cellBg = 'bg-light-green text-green font-bold cursor-pointer';
                                             label = t('selected');
                                          } else if (isPrevSelected) {
                                             cellBg = 'bg-light-indigo text-indigo font-bold cursor-pointer hover:bg-light-indigo/80';
                                             label = t('previous_selected');
                                          } else if (isPastSlot) {
                                             cellBg = 'bg-slate-50 cursor-not-allowed';
                                             label = '';
                                          } else if (unavailable) {
                                             cellBg = 'bg-light-gray text-secondary font-bold cursor-not-allowed';
                                             label = t('unavailable');
                                          }

                                          const disabled = (unavailable || isPastSlot) && !isSelected && !isPrevSelected;

                                          return (
                                             <button
                                                key={dIdx}
                                                type="button"
                                                disabled={disabled}
                                                onClick={() => handleModifySlotClick(day, slotIdx)}
                                                className={`py-2 border-r border-light-gray last:border-0 h-full w-full block transition-all ${cellBg}`}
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
                        <div className="flex flex-wrap gap-4 mt-1 text-xs font-bold justify-center shrink-0">
                           {[
                              { bg: 'bg-white border border-light-gray', key: 'available' },
                              { bg: 'bg-light-green', key: 'selected' },
                              { bg: 'bg-light-indigo border border-light-gray', key: 'previous_selected' },
                              { bg: 'bg-light-gray border border-light-gray', key: 'unavailable' },
                           ].map(({ bg, key }) => (
                              <div key={key} className="flex items-center gap-1.5">
                                 <span className={`w-6 h-4 rounded ${bg} inline-block shrink-0`} />
                                 <span className="text-secondary">{t(key)}</span>
                              </div>
                           ))}
                        </div>

                        {/* Bottom Nav Bar */}
                        <div className="bg-primary rounded-xl p-4 text-white flex items-center justify-between shrink-0">
                           <div>
                              <div className="text-[10px] text-slate-300 font-semibold">{t('new_selection')}</div>
                              <div className="font-bold text-yellow text-sm mt-0.5">
                                 {formatDate(modifyState.selectedDate.toISOString())} @ {formatTimeWithAmPm(TIME_SLOTS[modifyState.selectedStartIndex])} - {formatTimeWithAmPm(TIME_SLOTS[modifyState.selectedEndIndex])} ({getModifyHours()} {t('hours')})
                              </div>
                           </div>
                           <div className="flex gap-2">
                              <button
                                 type="button"
                                 onClick={() => setModifyState(null)}
                                 className="px-6 py-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold rounded-lg text-xs cursor-pointer active:scale-95 transition"
                              >
                                 {t('close')}
                              </button>
                              <button
                                 type="button"
                                 onClick={() => {
                                    setModifyState((prev) => {
                                       if (!prev) return null;
                                       return { ...prev, step: 2 };
                                    });
                                 }}
                                 className="bg-yellow text-primary font-bold px-6 py-2 rounded-lg text-xs cursor-pointer hover:bg-light-yellow active:scale-95 transition"
                              >
                                 {t('next')} &gt;
                              </button>
                           </div>
                        </div>
                     </div>
                  ) : (
                     // STEP 2: METADATA & UPLOAD DETAILS
                     <form onSubmit={handleModifySubmit} className="flex-1 flex flex-col min-h-0 justify-between">
                        <div className="flex-1 overflow-y-auto pr-1 space-y-6 pb-4 calendar-scrollbar">
                           {modifyError && (
                              <div className="bg-red/10 text-red text-sm font-semibold p-4 rounded-xl">
                                 {modifyError}
                              </div>
                           )}

                           {/* Resubmission Schedule Summary Card */}
                           <div className="bg-field border border-light-gray rounded-xl p-5 space-y-4">
                              <div className="font-bold text-sm text-primary border-b border-light-gray pb-2">
                                 {t('resubmission_schedule_summary')}
                              </div>
                              <div className="border-b border-light-gray pb-3 mb-3">
                                 <div className="text-lg font-bold text-primary">
                                    {modifyState.booking.equipment.equipment_name}
                                 </div>
                                 {(modifyState.booking.equipment.lab?.lab_name || modifyState.booking.equipment.lab?.location) && (
                                    <div className="text-sm font-semibold text-secondary mt-1">
                                       {modifyState.booking.equipment.lab?.lab_name ?? ''}
                                       {modifyState.booking.equipment.lab?.lab_name && modifyState.booking.equipment.lab?.location ? ' @ ' : ''}
                                       {modifyState.booking.equipment.lab?.location ?? ''}
                                    </div>
                                 )}
                              </div>
                              <div className={`grid grid-cols-1 ${isSampleBased ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-4`}>
                                 <div>
                                    <span className="block text-xs font-semibold text-secondary mb-1">{t('date')}</span>
                                    <span className="block text-sm font-bold text-primary">{formatDate(modifyState.selectedDate.toISOString())}</span>
                                 </div>
                                 <div>
                                    <span className="block text-xs font-semibold text-secondary mb-1">{t('time_slot')}</span>
                                    <span className="block text-sm font-bold text-primary">
                                       {formatTimeWithAmPm(TIME_SLOTS[modifyState.selectedStartIndex])} - {formatTimeWithAmPm(TIME_SLOTS[modifyState.selectedEndIndex])}
                                    </span>
                                 </div>
                                 {isSampleBased && (
                                    <div>
                                       <span className="block text-xs font-semibold text-secondary mb-1">{t('num_samples')}</span>
                                       <span className="block text-sm font-bold text-primary">{modifyState.booking.num_samples}</span>
                                    </div>
                                 )}
                                 <div>
                                    <span className="block text-xs font-semibold text-secondary mb-1">{t('cost')}</span>
                                    <span className="block text-sm font-bold text-primary">RM {getModifyCost().toFixed(2)}</span>
                                 </div>
                              </div>
                           </div>

                           {/* Form Inputs */}
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              <div>
                                 <label className="block text-sm font-semibold text-secondary mb-2">
                                    {t('project_title')} *
                                 </label>
                                 <input
                                    required
                                    type="text"
                                    value={modifyState.projectTitle}
                                    onChange={(e) => setModifyState(prev => ({ ...prev!, projectTitle: e.target.value }))}
                                    placeholder="e.g. Project ABC"
                                    className="w-full rounded-lg border border-light-gray bg-field px-4 py-2.5 text-sm text-primary focus:border-primary focus:outline-none"
                                 />
                              </div>
                              {isInternal && (
                                 <div>
                                    <label className="block text-sm font-semibold text-secondary mb-2">
                                       {t('supervisor_req')} *
                                    </label>
                                    <input
                                       required
                                       type="text"
                                       value={modifyState.supervisor}
                                       onChange={(e) => setModifyState(prev => ({ ...prev!, supervisor: e.target.value }))}
                                       placeholder="e.g. Prof. Dr. Ahmad"
                                       className="w-full rounded-lg border border-light-gray bg-field px-4 py-2.5 text-sm text-primary focus:border-primary focus:outline-none"
                                    />
                                 </div>
                              )}
                           </div>

                           {/* Proposal Supporting Document */}
                           <div>
                              <label className="block text-sm font-semibold text-secondary mb-2">
                                 {t('supporting_document')}
                              </label>
                              <div className="border border-dashed border-light-gray rounded-xl p-4 bg-field flex items-center justify-between hover:border-primary transition">
                                 <span className="text-sm text-secondary truncate max-w-md">
                                    {modifyState.supportingDocFile ? modifyState.supportingDocFile.name : modifyState.booking.supporting_document_url ? t('keep_original_doc') : t('select_supporting_document')}
                                 </span>
                                 <label className="bg-primary text-white text-sm font-bold px-4 py-2 rounded-lg cursor-pointer hover:bg-selected transition active:scale-95">
                                    {t('browse')}
                                    <input
                                       type="file"
                                       className="hidden"
                                       onChange={(e) => {
                                          if (e.target.files && e.target.files.length > 0) {
                                             const file = e.target.files[0];
                                             setModifyState(prev => ({ ...prev!, supportingDocFile: file }));
                                          }
                                       }}
                                    />
                                 </label>
                              </div>
                           </div>

                           {/* Credits & Payment selector */}
                           <div className="space-y-4">
                              <h4 className="text-sm font-semibold text-secondary">{t('payment_method')}</h4>

                              {isInternal && modifyState.credits && modifyState.bookingMethod !== 'PAYMENT_PROOF' && (
                                 <div className="bg-field p-4 rounded-xl border border-light-gray">
                                    <div className="flex justify-between items-center mb-1.5">
                                       <span className="text-xs text-secondary font-bold">{t('lims_credit_balance')}</span>
                                       <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${modifyState.credits.remaining_credit >= getModifyCost() ? 'bg-light-green text-green border border-green' : 'bg-light-red text-red border border-red'}`}>
                                          {modifyState.credits.remaining_credit >= getModifyCost() ? t('sufficient') : t('insufficient')}
                                       </span>
                                    </div>
                                    <div className="w-full bg-light-gray rounded-full h-2 overflow-hidden mb-1.5">
                                       <div
                                          className={`h-full rounded-full ${modifyState.credits.remaining_credit >= getModifyCost() ? 'bg-green' : 'bg-red'}`}
                                          style={{ width: `${Math.min((modifyState.credits.remaining_credit / modifyState.credits.credit_balance) * 100, 100)}%` }}
                                       />
                                    </div>
                                    <div className="flex justify-between text-xs text-secondary">
                                       <span>RM {modifyState.credits.remaining_credit.toFixed(2)} {t('remaining')}</span>
                                       <span>{t('out_of')} RM {modifyState.credits.credit_balance.toFixed(2)}</span>
                                    </div>
                                 </div>
                              )}

                              <div className="flex gap-4">
                                 {isInternal && (
                                    <button
                                       type="button"
                                       onClick={() => setModifyState(prev => ({ ...prev!, bookingMethod: 'CREDIT' }))}
                                       disabled={!modifyState.credits || modifyState.credits.remaining_credit < getModifyCost()}
                                       className={`flex-1 py-2.5 rounded-lg border font-bold text-sm cursor-pointer active:scale-95 transition ${modifyState.bookingMethod === 'CREDIT'
                                          ? 'bg-primary text-white border-light-gray'
                                          : (!modifyState.credits || modifyState.credits.remaining_credit < getModifyCost())
                                             ? 'opacity-50 cursor-not-allowed border-light-gray bg-slate-50 text-slate-300'
                                             : 'bg-white text-primary border-light-gray hover:bg-light-gray'
                                          }`}
                                    >
                                       {t('lims_credit') || t('credit')}
                                    </button>
                                 )}

                                 <button
                                    type="button"
                                    onClick={() => setModifyState(prev => ({ ...prev!, bookingMethod: 'PAYMENT_PROOF' }))}
                                    className={`flex-1 py-2.5 rounded-lg border font-bold text-sm cursor-pointer active:scale-95 transition ${modifyState.bookingMethod === 'PAYMENT_PROOF'
                                       ? 'bg-primary text-white border-light-gray'
                                       : 'bg-white text-primary border-light-gray hover:bg-light-gray'
                                       }`}
                                 >
                                    {t('upload_payment_receipt')}
                                 </button>
                              </div>

                              {modifyState.bookingMethod === 'PAYMENT_PROOF' && (
                                 <div className="space-y-2">
                                    <label className="block text-sm font-semibold text-secondary mb-2">{t('payment_receipt_req')} *</label>
                                    <div className="border border-dashed border-light-gray rounded-xl p-4 bg-field flex items-center justify-between hover:border-primary transition">
                                       <span className="text-sm text-secondary truncate max-w-md">
                                          {modifyState.paymentProofFile ? modifyState.paymentProofFile.name : modifyState.booking.payment_proof_url ? t('keep_original_receipt') : t('select_receipt_file')}
                                       </span>
                                       <label className="bg-primary text-white text-sm font-bold px-4 py-2 rounded-lg cursor-pointer hover:bg-selected transition active:scale-95">
                                          {t('browse')}
                                          <input
                                             type="file"
                                             className="hidden"
                                             onChange={(e) => {
                                                if (e.target.files && e.target.files.length > 0) {
                                                   const file = e.target.files[0];
                                                   setModifyState(prev => ({ ...prev!, paymentProofFile: file }));
                                                }
                                             }}
                                          />
                                       </label>
                                    </div>
                                 </div>
                              )}
                           </div>

                           {/* Terms */}
                           <div className="flex items-start gap-2 border-t border-light-gray pt-6">
                              <input
                                 required
                                 type="checkbox"
                                 id="modify-terms"
                                 checked={modifyState.agreedTerms}
                                 onChange={(e) => setModifyState(prev => ({ ...prev!, agreedTerms: e.target.checked }))}
                                 className="mt-0.5 h-4 w-4 rounded border-light-gray text-primary focus:ring-primary cursor-pointer"
                              />
                              <label htmlFor="modify-terms" className="text-xs text-secondary font-semibold select-none cursor-pointer">
                                 {t('certify_terms_modify')}
                              </label>
                           </div>
                        </div>

                        {/* Actions */}
                        <div className="flex justify-between items-center border-t border-light-gray pt-6 shrink-0">
                           <button
                              type="button"
                              onClick={() => {
                                 setModifyState((prev) => {
                                    if (!prev) return null;
                                    return { ...prev, step: 1 };
                                 });
                              }}
                              className="px-6 py-2 border border-light-gray text-secondary hover:text-primary hover:bg-light-gray font-bold rounded-lg text-xs cursor-pointer transition active:scale-95"
                           >
                              {t('back')}
                           </button>
                           <div className="flex gap-2">
                              <button
                                 type="button"
                                 onClick={() => setModifyState(null)}
                                 className="px-6 py-2 border border-light-gray text-secondary hover:text-primary hover:bg-light-gray font-bold rounded-lg text-xs cursor-pointer transition active:scale-95"
                              >
                                 {t('close')}
                              </button>
                              <button
                                 type="submit"
                                 disabled={actionLoading}
                                 className="px-6 py-2 border border-yellow bg-yellow text-primary hover:bg-light-yellow font-bold rounded-lg text-xs cursor-pointer transition disabled:opacity-50 active:scale-95"
                              >
                                 {actionLoading ? t('saving') || 'Saving...' : t('save_changes')}
                              </button>
                           </div>
                        </div>
                     </form>
                  )}
               </div>
            </div>
         )}

         {/* VIEW BOOKING DETAILS MODAL */}
         {selectedBooking && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto">
               <div className="w-full max-w-2xl bg-white rounded-2xl p-6 shadow-2xl my-8 relative max-h-[95vh] overflow-y-auto calendar-scrollbar">
                  <h3 className="text-xl font-bold text-primary mb-6 flex items-center gap-2">
                     {t('booking_details')}
                  </h3>

                  <div className="space-y-6">
                     {/* Equipment Information */}
                     <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                        <h4 className="font-bold text-xs uppercase text-secondary tracking-wider mb-3">{t('equipment')}</h4>
                        <div className="flex gap-4 items-center">
                           {selectedBooking.equipment?.image_url && (
                              <img
                                 src={`http://localhost:3000${selectedBooking.equipment.image_url}`}
                                 alt={selectedBooking.equipment.equipment_name}
                                 className="w-30 h-25 object-cover rounded-lg border border-light-gray bg-white shrink-0 shadow-sm"
                              />
                           )}
                           <div className="space-y-1">
                              <div className="text-lg font-bold text-primary">{selectedBooking.equipment?.equipment_name}</div>
                              <div className="text-sm font-semibold text-secondary">{selectedBooking.equipment?.lab?.lab_name}</div>
                              <div className="text-sm text-secondary">{selectedBooking.equipment?.lab?.location}</div>
                           </div>
                        </div>
                     </div>

                     {/* Details Grid */}
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-6">
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('project_title')}</span>
                           <span className="block text-base font-bold text-primary leading-tight break-words">{selectedBooking.project_title}</span>
                        </div>
                        {isInternal && (
                           <div>
                              <span className="block text-sm font-semibold text-secondary mb-1">{t('supervisor_req')}</span>
                              <span className="block text-base font-bold text-primary leading-tight break-words">{selectedBooking.supervisor}</span>
                           </div>
                        )}
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('date')}</span>
                           <span className="block text-base font-bold text-primary">{formatDate(selectedBooking.start_time)}</span>
                        </div>
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('time_slot')}</span>
                           <span className="block text-base font-bold text-primary">
                              {new Date(selectedBooking.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} - {new Date(selectedBooking.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
                           </span>
                        </div>
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('cost')}</span>
                           <span className="block text-base font-bold text-primary">RM {Number(selectedBooking.cost).toFixed(2)}</span>
                        </div>
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('payment_method')}</span>
                           <span className="block text-base font-bold text-primary">
                              {selectedBooking.booking_method === 'CREDIT' ? t('lims_credit') : t('payment_proof')}
                           </span>
                        </div>
                     </div>

                     {/* Uploaded Documents */}
                     <div className="space-y-3">
                        <span className="block text-sm text-secondary font-semibold">{t('uploaded_documents')}</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                           {/* Payment Proof / Receipt */}
                           {selectedBooking.booking_method === 'PAYMENT_PROOF' && (
                              <div className="flex items-center justify-between p-3 rounded-lg border border-light-gray bg-field">
                                 <div className="flex items-center gap-2 min-w-0">
                                    <FileText size={18} className="text-primary shrink-0" />
                                    <div className="text-xs truncate">
                                       <span className="font-bold block text-primary">{t('payment_receipt_req')}</span>
                                    </div>
                                 </div>
                                 {selectedBooking.payment_proof_url ? (
                                    <a
                                       href={`http://localhost:3000${selectedBooking.payment_proof_url}`}
                                       target="_blank"
                                       rel="noreferrer"
                                       className="text-xs bg-primary text-white font-bold px-3 py-1.5 rounded hover:bg-selected transition cursor-pointer shrink-0 ml-2 active:scale-95"
                                    >
                                       {t('view_receipt')}
                                    </a>
                                 ) : (
                                    <span className="text-xs text-red font-semibold shrink-0 ml-2">{t('missing_proof')}</span>
                                 )}
                              </div>
                           )}

                           {/* Supporting Document */}
                           <div className={`flex items-center justify-between p-3 rounded-lg border border-light-gray bg-field ${selectedBooking.booking_method !== 'PAYMENT_PROOF' ? 'col-span-2' : ''}`}>
                              <div className="flex items-center gap-2 min-w-0">
                                 <FileText size={18} className="text-secondary shrink-0" />
                                 <div className="text-xs min-w-0 flex-1">
                                    <span className="font-bold block text-primary">{t('supporting_document')}</span>
                                    <span className="text-xs text-secondary truncate block">
                                       {selectedBooking.supporting_document_url
                                          ? getFileNameFromUrl(selectedBooking.supporting_document_url)
                                          : t('no_doc_uploaded')}
                                    </span>
                                 </div>
                              </div>
                              {selectedBooking.supporting_document_url && (
                                 <a
                                    href={`http://localhost:3000${selectedBooking.supporting_document_url}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs bg-primary text-white font-bold px-3 py-1.5 rounded hover:bg-selected transition cursor-pointer shrink-0 ml-2 active:scale-95"
                                 >
                                    {t('view_document')}
                                 </a>
                              )}
                           </div>
                        </div>
                     </div>

                     {/* Status & Remarks */}
                     <div className="space-y-3">
                        <div>
                           <span className="block text-sm text-secondary font-semibold">{t('status')}</span>
                           <div className="flex flex-wrap items-center gap-3 mt-1.5">
                              <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${selectedBooking.status === 'APPROVED' ? 'bg-light-green text-green' :
                                 selectedBooking.status === 'REJECTED' ? 'bg-light-red text-red' :
                                    selectedBooking.status === 'CANCELLED' ? 'bg-light-orange text-orange' : selectedBooking.status === 'EXPIRED' ? 'bg-light-brown text-brown border-brown' :
                                       'bg-light-yellow text-yellow border-yellow'
                                 }`}>
                                 {t('status_' + selectedBooking.status.toLowerCase())}
                              </span>
                              <span className="text-xs text-primary font-medium">
                                 {t('submitted_at')}: {formatDatetime(selectedBooking.submitted_at)}
                              </span>
                              {selectedBooking.status === 'APPROVED' && selectedBooking.approved_at && (
                                 <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                    {t('approved_at')}: {formatDatetime(selectedBooking.approved_at)}
                                 </span>
                              )}
                              {selectedBooking.status === 'REJECTED' && selectedBooking.rejected_at && (
                                 <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                    {t('rejected_at')}: {formatDatetime(selectedBooking.rejected_at)}
                                 </span>
                              )}
                              {selectedBooking.status === 'CANCELLED' && selectedBooking.cancelled_at && (
                                 <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                    {t('cancelled_at')}: {formatDatetime(selectedBooking.cancelled_at)}
                                 </span>
                              )}
                              {selectedBooking.status === 'EXPIRED' && selectedBooking.expired_at && (
                                 <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                    {t('expired_at')}: {formatDatetime(selectedBooking.expired_at)}
                                 </span>
                              )}
                           </div>
                        </div>

                        {(selectedBooking.status === 'REJECTED' || selectedBooking.status === 'EXPIRED') && (selectedBooking.remark || selectedBooking.status === 'EXPIRED') && (
                           <div className={`p-3 rounded-lg border text-sm ${selectedBooking.status === 'EXPIRED' ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-light-red border-red text-red-max'}`}>
                              <strong className="block mb-1">{t('remark')}:</strong>
                              {selectedBooking.remark || t('booking_expired_remark')}
                           </div>
                        )}
                     </div>

                     {/* Action Buttons in Modal */}
                     <div className="flex gap-2.5 justify-end pt-6 border-t border-light-gray">
                        {selectedBooking.equipment?.pic_email && (
                           <button
                              type="button"
                              onClick={handleContactPic}
                              className="px-4 py-2 border border-light-gray bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
                           >
                              <Mail size={14} /> {t('contact_pic')}
                           </button>
                        )}

                        {selectedBooking.status === 'EXPIRED' && (
                           <button
                              type="button"
                              onClick={handleBookAgain}
                              className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
                           >
                              {t('book_again')}
                           </button>
                        )}

                        {selectedBooking.status === 'REJECTED' && canModifyRejected(selectedBooking.start_time) && (
                           <button
                              type="button"
                              onClick={handleModalModify}
                              className="px-4 py-2 bg-light-indigo text-indigo hover:bg-light-gray text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
                           >
                              {t('modify_booking')}
                           </button>
                        )}

                        {(selectedBooking.status === 'PENDING' || (selectedBooking.status === 'APPROVED' && canCancelApproved(selectedBooking.start_time))) && (
                           <button
                              type="button"
                              onClick={handleModalCancel}
                              className="px-4 py-2 bg-red-max text-white hover:bg-red text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
                           >
                              {t('cancel_booking')}
                           </button>
                        )}

                        <button
                           type="button"
                           onClick={() => setSelectedBooking(null)}
                           className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
                        >
                           {t('close')}
                        </button>
                     </div>
                  </div>
               </div>
            </div>
         )}
         <StatusModal
            open={!!statusModal?.open}
            type={statusModal?.type || 'success'}
            title={statusModal?.title || ''}
            message={statusModal?.message || ''}
            onClose={() => {
               const cb = statusModal?.onClose;
               setStatusModal(null);
               if (cb) cb();
            }}
         />
         <ConfirmModal
            open={!!confirmModal?.open}
            title={confirmModal?.title || ''}
            message={confirmModal?.message || ''}
            onConfirm={confirmModal?.onConfirm || (() => {})}
            onCancel={() => setConfirmModal(null)}
         />
      </div>
   );
}
