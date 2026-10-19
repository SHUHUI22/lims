import { useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useLocation } from 'react-router-dom';
import { getUser } from '../services/auth.storage';
import {
   getEquipmentForBooking,
   getCredits,
   getEquipmentAvailability,
   createBooking,
   modifyBooking,
   type CreditDetails,
   type AvailabilityResponse,
   type BookingRow,
} from '../services/booking';
import { getAvailableLabs } from '../services/manage.labs';
import { formatDate } from '../utils/dateUtils';
import { Search, MapPin, Calendar, Clock, ChevronLeft, ArrowRight as NavArrowRight, FileText, CircleAlert } from 'lucide-react';
import ImagePreviewModal from '../components/ImagePreviewModal';
import { resolveAssetUrl } from '../services/auth.api';
import StatusModal from '../components/StatusModal';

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

const getFileNameFromUrl = (value?: string | null) => {
   if (!value) return '';
   const fileName = value.split('/').pop() || '';
   return fileName ? decodeURIComponent(fileName) : '';
};

const fileUrlToFile = async (url: string) => {
   const response = await fetch(`http://localhost:3000${url}`);
   if (!response.ok) {
      throw new Error(`Failed to load file from ${url}`);
   }
   const blob = await response.blob();
   return new File([blob], getFileNameFromUrl(url) || 'attachment', {
      type: blob.type || 'application/octet-stream',
   });
};

type SelectedSlot = {
   date: Date;
   startIndex: number;
   endIndex: number;
   slot_id?: string;
};

export default function BookEquipment() {
   const { t } = useTranslation();
   const navigate = useNavigate();
   const location = useLocation();
   const bookingToModify = location.state?.bookingToModify as BookingRow | undefined;

   const user = getUser();
   const isInternal = user?.role
      ? STUDENT_AND_STAFF_ROLES.includes(user.role) || user.role === 'LAB_ADMIN' || user.role === 'SUPER_ADMIN'
      : false;

   const [step, setStep] = useState(0);
   const [equipments, setEquipments] = useState<any[]>([]);
   const [loading, setLoading] = useState(true);
   const [searchQuery, setSearchQuery] = useState('');
   const [selectedLabId, setSelectedLabId] = useState('');
   const [labs, setLabs] = useState<Array<{ lab_id: string; lab_name: string }>>([]);
   const [credits, setCredits] = useState<CreditDetails | null>(null);
   const [selectedEquipment, setSelectedEquipment] = useState<any>(null);
   const [currentWeekStart, setCurrentWeekStart] = useState<Date>(() => {
      const today = new Date();
      const day = today.getDay();
      const diff = today.getDate() - day + (day === 0 ? -6 : 1);
      return new Date(today.setDate(diff));
   });
   const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(null);
   const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
   const [showImagePreview, setShowImagePreview] = useState(false);
   const [projectTitle, setProjectTitle] = useState('');
   const [supervisor, setSupervisor] = useState('');
   const [bookingMethod, setBookingMethod] = useState<'CREDIT' | 'PAYMENT_PROOF'>('CREDIT');
   const [repeatBookingPrefersPaymentProof, setRepeatBookingPrefersPaymentProof] = useState(false);
   const [agreedTerms, setAgreedTerms] = useState(false);
   const [paymentProof, setPaymentProof] = useState<File | null>(null);
   const [supportingDoc, setSupportingDoc] = useState<File | null>(null);
   const [formError, setFormError] = useState('');
   const [submitting, setSubmitting] = useState(false);
   const [numSamples, setNumSamples] = useState<number | ''>(1);
   const effectiveNumSamples = numSamples === '' ? 1 : numSamples;
   const isSampleType = selectedEquipment?.charging_type === 'SAMPLE';
   const maxAllowedSamples = (() => {
      if (!selectedEquipment) return 999;
      if (selectedSlot?.slot_id) {
         const slot = availability?.slots?.find((s: any) => s.slot_id === selectedSlot.slot_id);
         if (slot) {
            const slotBookings = availability?.bookings?.filter((b) => {
               const bDate = new Date(b.start_time);
               return bDate.toDateString() === selectedSlot.date.toDateString() && b.processing_slot_id === slot.slot_id;
            }) || [];
            const totalBooked = slotBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
            return slot.max_sample_capacity - totalBooked;
         }
      }
      return selectedEquipment.max_samples_per_day || 999;
   })();
   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
   } | null>(null);

   const weekDays = Array.from({ length: 5 }, (_, i) => {
      const d = new Date(currentWeekStart);
      d.setDate(d.getDate() + i);
      return d;
   });

   const loadEquipmentsAndCredits = async () => {
      setLoading(true);
      try {
         const eqRes = await getEquipmentForBooking();
         setEquipments(eqRes.data);

         // Fetch all available labs in the system
         const labsRes = await getAvailableLabs();
         const sortedLabs = (labsRes.data || []).sort((a, b) => a.lab_name.localeCompare(b.lab_name));
         setLabs(sortedLabs);

         if (isInternal) {
            const crRes = await getCredits();
            setCredits(crRes.data);
            setBookingMethod('CREDIT');
            setRepeatBookingPrefersPaymentProof(false);
         } else {
            setBookingMethod('PAYMENT_PROOF');
            setRepeatBookingPrefersPaymentProof(false);
         }

         // Auto-select equipment from navigation state if present
         const stateEqId = location.state?.equipmentId;
         const repeatBooking = location.state?.bookingToRepeat;
         const modifyBooking = location.state?.bookingToModify;
         const targetBooking = modifyBooking || repeatBooking;
         const repeatEquipmentId = targetBooking?.equipment_id || stateEqId;
         if (repeatEquipmentId) {
            const matchedEq = eqRes.data.find((e: any) => e.equipment_id === repeatEquipmentId);
            const equipmentSource = matchedEq || targetBooking?.equipment;
            if (equipmentSource && equipmentSource.status === 'ACTIVE') {
               setSelectedEquipment(equipmentSource);
               setSelectedSlot(null);
               setProjectTitle(targetBooking?.project_title || '');
               setSupervisor(targetBooking?.supervisor || '');
               if (targetBooking?.num_samples) {
                  setNumSamples(targetBooking.num_samples);
               }
               const shouldUsePaymentProof = !!targetBooking?.payment_proof_url || targetBooking?.booking_method === 'PAYMENT_PROOF';
               setRepeatBookingPrefersPaymentProof(shouldUsePaymentProof);
               setBookingMethod(shouldUsePaymentProof ? 'PAYMENT_PROOF' : (targetBooking?.booking_method || (isInternal ? 'CREDIT' : 'PAYMENT_PROOF')));

               if (modifyBooking) {
                  const bDate = new Date(modifyBooking.start_time);
                  const day = bDate.getDay();
                  const diff = bDate.getDate() - day + (day === 0 ? -6 : 1);
                  const mon = new Date(bDate.setDate(diff));
                  mon.setHours(0, 0, 0, 0);
                  setCurrentWeekStart(mon);
               }

               if (targetBooking?.supporting_document_url) {
                  try {
                     setSupportingDoc(await fileUrlToFile(targetBooking.supporting_document_url));
                  } catch (fileErr) {
                     console.error('Failed to restore supporting document', fileErr);
                     setSupportingDoc(null);
                  }
               }

               if (targetBooking?.booking_method === 'PAYMENT_PROOF' && targetBooking?.payment_proof_url) {
                  try {
                     setPaymentProof(await fileUrlToFile(targetBooking.payment_proof_url));
                  } catch (fileErr) {
                     console.error('Failed to restore payment proof', fileErr);
                     setPaymentProof(null);
                  }
               } else {
                  setPaymentProof(null);
               }

               setStep(1);
               // Clear state so it doesn't trigger on reload, but preserve bookingToModify if modifying
               navigate(location.pathname, { replace: true, state: modifyBooking ? { bookingToModify: modifyBooking } : {} });
            }
         }
      } catch (err) {
         console.error('Failed to load listing or credits', err);
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      loadEquipmentsAndCredits();
   }, []);

   const loadAvailability = async () => {
      if (!selectedEquipment) return;
      const pad = (n: number) => n.toString().padStart(2, '0');
      const startStr = `${weekDays[0].getFullYear()}-${pad(weekDays[0].getMonth() + 1)}-${pad(weekDays[0].getDate())}`;
      const endStr = `${weekDays[4].getFullYear()}-${pad(weekDays[4].getMonth() + 1)}-${pad(weekDays[4].getDate())}`;
      try {
         const res = await getEquipmentAvailability(selectedEquipment.equipment_id, startStr, endStr);
         setAvailability(res.data);
      } catch (err) {
         console.error('Failed to load availability', err);
      }
   };

   useEffect(() => {
      if (step === 1 && selectedEquipment) {
         loadAvailability();
      }
   }, [step, selectedEquipment, currentWeekStart]);

   // Step 0 Filter
   const filteredEquipments = equipments.filter((eq) => {
      const matchesSearch = eq.equipment_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
         eq.category.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesLab = selectedLabId ? eq.lab_id === selectedLabId : true;
      return matchesSearch && matchesLab;
   });

   // Week navigation
   const handlePrevWeek = () => {
      const next = new Date(currentWeekStart);
      next.setDate(next.getDate() - 7);
      setCurrentWeekStart(next);
      setSelectedSlot(null);
   };

   const handleNextWeek = () => {
      const next = new Date(currentWeekStart);
      next.setDate(next.getDate() + 7);
      setCurrentWeekStart(next);
      setSelectedSlot(null);
   };

   const getSlotForTime = (day: Date, slotIdx: number) => {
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

   const isOriginalBookingSlot = (day: Date, slotIdx: number) => {
      if (!bookingToModify) return false;
      const slotStart = new Date(day);
      const [sh, sm] = TIME_SLOTS[slotIdx].split(':');
      slotStart.setHours(Number(sh), Number(sm), 0, 0);

      const slotEnd = new Date(day);
      const [eh, em] = TIME_SLOTS[slotIdx + 1].split(':');
      slotEnd.setHours(Number(eh), Number(em), 0, 0);

      const origStart = new Date(bookingToModify.start_time);
      const origEnd = new Date(bookingToModify.end_time);

      return slotStart < origEnd && slotEnd > origStart;
   };

   const getSlotStatus = (day: Date, slotIdx: number) => {
      if (!availability) return 'LOADING';
      const { bookings, blockedSchedules } = availability;

      const slotStart = new Date(day);
      const [sh, sm] = TIME_SLOTS[slotIdx].split(':');
      slotStart.setHours(Number(sh), Number(sm), 0, 0);

      const slotEnd = new Date(day);
      const [eh, em] = TIME_SLOTS[slotIdx + 1].split(':');
      slotEnd.setHours(Number(eh), Number(em), 0, 0);

      const sStart = blockedSchedules.find((b) => {
         const bStart = new Date(b.start_time);
         return slotStart < new Date(b.end_time) && slotEnd > bStart;
      });
      if (sStart) return 'BLOCKED';

      if (isSampleType) {
         const slot = getSlotForTime(day, slotIdx);
         if (!slot) return 'UNAVAILABLE';

         const hasOverlappingTime = bookings.some((b) => {
            const pad = (n: number) => n.toString().padStart(2, '0');
            const dayStr = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
            if (b.date !== dayStr) return false;

            const bStart = new Date(b.start_time);
            const bEnd = new Date(b.end_time);
            return slotStart < bEnd && slotEnd > bStart;
         });

         if (hasOverlappingTime) {
            return 'UNAVAILABLE';
         }

         const slotBookings = bookings.filter((b) => {
            const pad = (n: number) => n.toString().padStart(2, '0');
            const dayStr = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
            return b.date === dayStr && b.processing_slot_id === slot.slot_id;
         });
         const totalBooked = slotBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
         const remaining = slot.max_sample_capacity - totalBooked;

         if (remaining <= 0) return 'BOOKED';
      } else {
         const bStart = bookings.find((b) => {
            const btStart = new Date(b.start_time);
            return slotStart < new Date(b.end_time) && slotEnd > btStart;
         });
         if (bStart) return bStart.status === 'APPROVED' ? 'BOOKED' : 'PENDING';
      }

      if (slotStart < new Date()) return 'PAST';

      return 'AVAILABLE';
   };

   useEffect(() => {
      setNumSamples(1);
   }, [selectedEquipment]);

   const prevNumSamplesRef = useRef(1);

   useEffect(() => {
      if (selectedEquipment && isSampleType && selectedSlot && selectedSlot.slot_id) {
         const slotsNeeded = Math.ceil(effectiveNumSamples * Number(selectedEquipment.avg_duration_per_sample ?? 0) * 2);
         const day = selectedSlot.date;
         const startIdx = selectedSlot.startIndex;
         const endIdx = startIdx + slotsNeeded;

         const slot = availability?.slots?.find((s: any) => s.slot_id === selectedSlot.slot_id);
         let canAccommodate = false;

         if (slot && endIdx <= TIME_SLOTS.length - 1) {
            const sEndIdx = TIME_SLOTS.indexOf(slot.end_time);
            if (endIdx <= sEndIdx) {
               let rangeValid = true;
               const prevSlotsNeeded = Math.ceil(prevNumSamplesRef.current * Number(selectedEquipment.avg_duration_per_sample ?? 0) * 2);
               for (let i = startIdx + prevSlotsNeeded; i < endIdx; i++) {
                  if (getSlotStatus(day, i) !== 'AVAILABLE') {
                     rangeValid = false;
                     break;
                  }
               }

               if (rangeValid) {
                  const slotBookings = availability?.bookings?.filter((b) => {
                     const pad = (n: number) => n.toString().padStart(2, '0');
                     const dayStr = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
                     return b.date === dayStr && b.processing_slot_id === slot.slot_id;
                  }) || [];
                  const totalBooked = slotBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
                  const remaining = slot.max_sample_capacity - totalBooked;

                  if (effectiveNumSamples <= remaining) {
                     canAccommodate = true;
                  }
               }
            }
         }

         if (canAccommodate) {
            setSelectedSlot({
               date: day,
               startIndex: startIdx,
               endIndex: endIdx,
               slot_id: slot.slot_id,
            });
            prevNumSamplesRef.current = numSamples;
         } else {
            setNumSamples(prevNumSamplesRef.current);
            setStatusModal({
               open: true,
               type: 'error',
               title: t('booking_failed_title'),
               message: t('booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or different time slot or reduce the number of samples.',
            });
         }
      } else {
         prevNumSamplesRef.current = numSamples;
      }
   }, [numSamples]);

   const handleSlotClick = (day: Date, slotIdx: number) => {
      if (isOriginalBookingSlot(day, slotIdx) && getSlotStatus(day, slotIdx) !== 'AVAILABLE') {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('booking_failed_title'),
            message: 'This slot is no longer available. Please select another slot.',
         });
         return;
      }

      if (getSlotStatus(day, slotIdx) !== 'AVAILABLE') return;

      if (isSampleType) {
         const slot = getSlotForTime(day, slotIdx);
         if (!slot) return;

         const slotsNeeded = Math.ceil(effectiveNumSamples * Number(selectedEquipment.avg_duration_per_sample ?? 0) * 2);
         const startIdx = slotIdx;
         const endIdx = slotIdx + slotsNeeded;

         if (endIdx > TIME_SLOTS.length - 1) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('booking_failed_title'),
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
               title: t('booking_failed_title'),
               message: t('booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or different time slot or reduce the number of samples.',
            });
            return;
         }

         // Check if the requested samples exceed the remaining capacity of the processing slot
         const bookings = availability.bookings;
         const slotBookings = bookings.filter((b) => {
            const pad = (n: number) => n.toString().padStart(2, '0');
            const dayStr = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
            return b.date === dayStr && b.processing_slot_id === slot.slot_id;
         });
         const totalBooked = slotBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
         const remaining = slot.max_sample_capacity - totalBooked;

         if (effectiveNumSamples > remaining) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('booking_failed_title'),
               message: t('booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or different time slot or reduce the number of samples.',
            });
            return;
         }

         // Check if all cells in the range are available
         for (let i = startIdx; i < endIdx; i++) {
            if (getSlotStatus(day, i) !== 'AVAILABLE') {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('booking_failed_title'),
                  message: t('range_contains_unavailable_err') || 'The selected range contains unavailable time slots.',
               });
               return;
            }
         }

         if (selectedSlot && selectedSlot.date.toDateString() === day.toDateString() && selectedSlot.startIndex === startIdx && selectedSlot.endIndex === endIdx) {
            setSelectedSlot(null);
            return;
         }

         setSelectedSlot({
            date: day,
            startIndex: startIdx,
            endIndex: endIdx,
            slot_id: slot.slot_id,
         });
         return;
      }

      if (!selectedSlot || selectedSlot.date.toDateString() !== day.toDateString()) {
         setSelectedSlot({ date: day, startIndex: slotIdx, endIndex: slotIdx + 1 });
         return;
      }

      if (slotIdx === selectedSlot.startIndex) {
         setSelectedSlot(null);
      } else if (slotIdx < selectedSlot.startIndex) {
         // Clicked a slot before start -> make it the new start, checking block limit and overlaps
         const maxHours = selectedEquipment.max_hours_slot ? Number(selectedEquipment.max_hours_slot) : 24;
         const durationHours = (selectedSlot.endIndex - slotIdx) * 0.5;

         if (durationHours > maxHours) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('booking_failed_title'),
               message: t('max_hours_limit_err', { max: maxHours }),
            });
            return;
         }

         // Check if there are any unavailable slots in between
         for (let i = slotIdx; i < selectedSlot.startIndex; i++) {
            if (getSlotStatus(day, i) !== 'AVAILABLE') {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('booking_failed_title'),
                  message: t('range_contains_unavailable_err'),
               });
               return;
            }
         }

         setSelectedSlot({
            date: day,
            startIndex: slotIdx,
            endIndex: selectedSlot.endIndex,
         });
      } else {
         // Clicked slot after start -> make it the new end, checking block limit and overlaps
         const maxHours = selectedEquipment.max_hours_slot ? Number(selectedEquipment.max_hours_slot) : 24;
         const durationHours = (slotIdx + 1 - selectedSlot.startIndex) * 0.5;

         if (durationHours > maxHours) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('booking_failed_title'),
               message: t('max_hours_limit_err', { max: maxHours }),
            });
            return;
         }

         // Check if there are any unavailable slots in between
         for (let i = selectedSlot.startIndex; i <= slotIdx; i++) {
            if (getSlotStatus(day, i) !== 'AVAILABLE') {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('booking_failed_title'),
                  message: t('range_contains_unavailable_err'),
               });
               return;
            }
         }

         setSelectedSlot({
            date: day,
            startIndex: selectedSlot.startIndex,
            endIndex: slotIdx + 1,
         });
      }
   };

   // Time formatting for selected slots
   const getSelectedTimeRangeStr = () => {
      if (!selectedSlot) return '';
      const startStr = TIME_SLOTS[selectedSlot.startIndex];
      const endStr = TIME_SLOTS[selectedSlot.endIndex];
      return `${formatTimeWithAmPm(startStr)} - ${formatTimeWithAmPm(endStr)}`;
   };

   const getSelectedHours = () => {
      if (!selectedSlot) return 0;
      return (selectedSlot.endIndex - selectedSlot.startIndex) * 0.5;
   };

   const getRate = () => {
      if (!selectedEquipment) return 0;
      if (isSampleType) {
         return isInternal
            ? Number(selectedEquipment.rate_sample_internal ?? 0)
            : Number(selectedEquipment.rate_sample_external ?? 0);
      }
      return isInternal
         ? Number(selectedEquipment.rate_hour_internal ?? 0)
         : Number(selectedEquipment.rate_hour_external ?? 0);
   };

   const getBookingCost = () => {
      if (isSampleType) {
         return effectiveNumSamples * getRate();
      }
      return getSelectedHours() * getRate();
   };

   // Step transitions
   const handleNextToStep2 = () => {
      if (!selectedSlot) return;
      setFormError('');
      // Check credit sufficiency
      if (isInternal && credits && !repeatBookingPrefersPaymentProof) {
         const cost = getBookingCost();
         const avail = credits.available_credit !== undefined ? Number(credits.available_credit) : Number(credits.remaining_credit);
         if (avail < cost) {
            setBookingMethod('PAYMENT_PROOF'); // force payment proof
         } else {
            setBookingMethod('CREDIT');
         }
      }
      setStep(2);
   };

   // Final Booking Submission
   const handleBookNowSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!agreedTerms) {
         setFormError(t('agree_terms_err'));
         return;
      }
      if (!projectTitle.trim() || (isInternal && !supervisor.trim())) {
         setFormError(t('project_title_supervisor_req_err'));
         return;
      }
      if (bookingMethod === 'PAYMENT_PROOF' && !paymentProof) {
         setFormError(t('payment_receipt_req_err'));
         return;
      }

      setSubmitting(true);
      setFormError('');

      // Build date / times
      const day = selectedSlot!.date;
      const startSlotStr = TIME_SLOTS[selectedSlot!.startIndex];
      const endSlotStr = TIME_SLOTS[selectedSlot!.endIndex];

      const start = new Date(day);
      const [sh, sm] = startSlotStr.split(':');
      start.setHours(Number(sh), Number(sm), 0, 0);

      const end = new Date(day);
      const [eh, em] = endSlotStr.split(':');
      end.setHours(Number(eh), Number(em), 0, 0);

      const pad = (n: number) => n.toString().padStart(2, '0');
      const dateStr = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

      const formData = new FormData();
      formData.append('equipment_id', selectedEquipment.equipment_id);
      formData.append('date', dateStr);
      formData.append('start_time', start.toISOString());
      formData.append('end_time', end.toISOString());
      formData.append('booking_method', bookingMethod);
      formData.append('project_title', projectTitle);
      formData.append('supervisor', isInternal ? supervisor : 'External');
      if (isSampleType) {
         formData.append('num_samples', String(effectiveNumSamples));
         if (selectedSlot?.slot_id) {
            formData.append('processing_slot_id', selectedSlot.slot_id);
         }
      }

      if (paymentProof) {
         formData.append('payment_proof', paymentProof);
      }
      if (supportingDoc) {
         formData.append('supporting_document', supportingDoc);
      }

      try {
         if (bookingToModify) {
            await modifyBooking(bookingToModify.booking_id, formData);
            setStatusModal({
               open: true,
               type: 'success',
               title: t('modify_success_title'),
               message: t('modify_success'),
            });
         } else {
            await createBooking(formData);
            setStatusModal({
               open: true,
               type: 'success',
               title: t('booking_success_title'),
               message: t('booking_success_message'),
            });
         }
      } catch (err: any) {
         const code = err.response?.data?.code || err.response?.data?.message || 'error';
         setFormError(`${t('booking_failed_message')}: ${code}`);
         setStatusModal({
            open: true,
            type: 'error',
            title: t('booking_failed_title'),
            message: `${t('booking_failed_message')}: ${code}`,
         });
      } finally {
         setSubmitting(false);
      }
   };

   if (loading) {
      return (
         <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
         </div>
      );
   }

   // Equipment Selection Listing
   if (step === 0) {
      return (
         <div className="flex flex-col gap-6 h-[calc(100vh-105px)] min-h-0">
            {/* Header */}
            <div>
               <h1 className="text-3xl font-bold text-primary">{t('menu_book_equipment')}</h1>
               <p className="mt-1 text-secondary">
                  {t('book_equipment_description')}
               </p>
            </div>

            {/* Filter Panel */}
            <div className="flex flex-col md:flex-row md:items-center gap-4 shrink-0">
               {/* Search */}
               <div className="flex-1 relative">
                  <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-secondary">
                     <Search size={18} />
                  </span>
                  <input
                     type="text"
                     placeholder={t('search_equipment')}
                     value={searchQuery}
                     onChange={(e) => setSearchQuery(e.target.value)}
                     className="w-full rounded-xl border border-light-gray bg-white pl-11 pr-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                  />
               </div>

               {/* Lab Dropdown */}
               <div className="w-full md:w-64">
                  <select
                     value={selectedLabId}
                     onChange={(e) => setSelectedLabId(e.target.value)}
                     className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-sm text-primary shadow-xs focus:border-primary focus:outline-none transition cursor-pointer"
                  >
                     <option value="">{t('all_labs')}</option>
                     {labs.map((lab) => (
                        <option key={lab.lab_id} value={lab.lab_id}>
                           {lab.lab_name}
                        </option>
                     ))}
                  </select>
               </div>
            </div>

            {/* Equipment Grid */}
            {filteredEquipments.length === 0 ? (
               <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-secondary">
                  <p className="text-lg">{t('no_equipment_found')}</p>
               </div>
            ) : (
               <div className="calendar-scrollbar flex-1 overflow-y-auto min-h-0 pr-1 py-1">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 content-start">
                     {filteredEquipments.map((equipment) => {
                        const disabled = equipment.status !== 'ACTIVE';
                        const isEquipSample = equipment.charging_type === 'SAMPLE';
                        const rate = isInternal
                           ? (isEquipSample ? equipment.rate_sample_internal : equipment.rate_hour_internal)
                           : (isEquipSample ? equipment.rate_sample_external : equipment.rate_hour_external);

                        const getStatusBadgeClass = (status: string) => {
                           switch (status) {
                              case 'ACTIVE': return 'bg-light-green text-green border-green';
                              case 'MAINTENANCE': return 'bg-light-yellow text-yellow border-yellow';
                              case 'CALIBRATION': return 'bg-light-orange text-orange border-orange';
                              case 'IN_BREAKDOWN': return 'bg-light-red text-red border-red';
                              default: return 'bg-field text-secondary border-light-gray';
                           }
                        };

                        return (
                           <div key={equipment.equipment_id} className="bg-white rounded-2xl shadow-sm border border-light-gray overflow-hidden flex flex-col hover:shadow-lg transition">
                              <div className="h-48 bg-field relative shrink-0">
                                 {equipment.image_url ? (
                                    <img
                                       src={`http://localhost:3000${equipment.image_url}`}
                                       alt={equipment.equipment_name}
                                       className="w-full h-full object-cover"
                                    />
                                 ) : (
                                    <div className="w-full h-full flex items-center justify-center text-secondary">
                                       <FileText size={48} />
                                    </div>
                                 )}
                                 <span className={`absolute top-3 right-3 text-xs font-bold tracking-wider uppercase px-2 py-1 rounded border ${getStatusBadgeClass(equipment.status)}`}>
                                    {equipment.status.replace('_', ' ')}
                                 </span>
                              </div>
                              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                 <div>
                                    <h3 className="font-bold text-lg text-primary line-clamp-1">{equipment.equipment_name}</h3>
                                    <div className="flex items-center gap-1.5 text-sm text-secondary font-semibold mt-1">
                                       <MapPin size={14} className="shrink-0" />
                                       <span className="line-clamp-1">{equipment.lab_name} @ {equipment.lab_location}</span>
                                    </div>
                                 </div>
                                 <div className="flex items-center justify-between pt-4">
                                    <div>
                                       <div className="text-xs text-secondary font-semibold uppercase">{t('rate')}</div>
                                       <div className="font-bold text-primary">RM {Number(rate || 0).toFixed(2)} <span className="text-xs text-secondary font-medium">/ {isEquipSample ? (t('sample') || 'Sample').toUpperCase() : t('hour').toUpperCase()}</span></div>
                                    </div>
                                    <button
                                       onClick={() => {
                                          if (!disabled) {
                                             setSelectedEquipment(equipment);
                                             setSelectedSlot(null);
                                             setStep(1);
                                          }
                                       }}
                                       disabled={disabled}
                                       className={`px-6 py-2 rounded-lg font-bold text-sm transition-all ${disabled ? 'bg-light-gray text-secondary cursor-not-allowed' : 'bg-primary text-white hover:bg-selected active:scale-95 cursor-pointer'}`}
                                    >
                                       {t('book')}
                                    </button>
                                 </div>
                              </div>
                           </div>
                        );
                     })}
                  </div>
               </div>
            )}
            <StatusModal
               open={!!statusModal?.open}
               type={statusModal?.type || 'success'}
               title={statusModal?.title || ''}
               message={statusModal?.message || ''}
               onClose={() => {
                  const wasSuccess = statusModal?.type === 'success';
                  setStatusModal(null);
                  if (wasSuccess) {
                     navigate('/my-bookings');
                  }
               }}
            />
         </div>
      );
   }

   if (step === 1) {
      const rate = isSampleType
         ? (isInternal ? selectedEquipment.rate_sample_internal : selectedEquipment.rate_sample_external)
         : (isInternal ? selectedEquipment.rate_hour_internal : selectedEquipment.rate_hour_external);
      const weekLabel = `${weekDays[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()} - ${weekDays[4].toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()}`;

      return (
         <div className="flex flex-col gap-6 h-[calc(100vh-105px)] min-h-0">
            {/* Header */}
            <div className="flex items-center gap-4 shrink-0">
               <button
                  onClick={() => {
                     setStep(0);
                     navigate(location.pathname, { replace: true, state: {} });
                  }}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-3xl font-bold text-primary mb-1">{t('step_1_title')}</h1>
                  <p className="text-sm text-secondary">{t('step_1_desc')}</p>
               </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
               {/* Left Panel: Equipment Info */}
               <div className="bg-white rounded-2xl p-5 shadow-sm border border-light-gray flex flex-col h-full overflow-y-auto calendar-scrollbar">
                  <div className="flex flex-1 flex-col space-y-4">
                     {selectedEquipment.image_url ? (
                        <button
                           type="button"
                           onClick={() => setShowImagePreview(!!selectedEquipment.image_url)}
                           disabled={!selectedEquipment.image_url}
                           className="w-full h-44 overflow-hidden rounded-xl border border-light-gray bg-field flex items-center justify-center transition hover:border-primary hover:shadow-md active:scale-95 disabled:cursor-default disabled:hover:border-light-gray disabled:hover:shadow-none cursor-zoom-in"
                           aria-label={selectedEquipment.image_url ? `${selectedEquipment.equipment_name} image preview` : 'No image available'}
                        >
                           <img
                              src={resolveAssetUrl(selectedEquipment.image_url)}
                              alt={selectedEquipment.equipment_name}
                              className="w-full h-full object-cover"
                           />
                        </button>
                     ) : (
                        <div className="w-full h-44 bg-field rounded-xl flex items-center justify-center text-secondary">
                           <FileText size={48} />
                        </div>
                     )}

                     <div>
                        <h2 className="text-xl font-bold text-primary">{selectedEquipment.equipment_name}</h2>
                        <div className="flex items-center gap-1 text-sm text-secondary font-semibold mt-1">
                           <MapPin size={13} />
                           <span>{selectedEquipment.lab_name} @ {selectedEquipment.lab_location}</span>
                        </div>
                     </div>

                     {isSampleType ? (
                        <>
                           <div className="grid grid-cols-2 gap-3 py-2">
                              <div className="bg-field p-2.5 rounded-lg text-center">
                                 <div className="text-xs text-secondary font-bold uppercase">{t('rate')}</div>
                                 <div className="font-bold text-primary text-sm mt-0.5">
                                    RM {Number(rate || 0).toFixed(2)} / {t('sample').toUpperCase()}
                                 </div>
                              </div>
                              <div className="bg-field p-2.5 rounded-lg text-center">
                                 <div className="text-xs text-secondary font-bold uppercase">{t('max_samples_per_day')}</div>
                                 <div className="font-bold text-primary text-sm mt-0.5">
                                    {selectedEquipment.max_samples_per_day ? `${selectedEquipment.max_samples_per_day}` : t('no_limit')}
                                 </div>
                              </div>
                           </div>

                           <div className="space-y-3">
                              <div className="grid grid-cols-2 gap-3">
                                 <div className="bg-field p-3 rounded-lg border border-light-gray flex flex-col justify-between items-center text-center">
                                    <label className="block text-xs font-bold text-secondary uppercase mb-2">
                                       {t('num_samples')}
                                    </label>
                                    <div className="flex items-center gap-2 justify-center w-full">
                                       <button
                                          type="button"
                                          disabled={effectiveNumSamples <= 1}
                                          onClick={() => setNumSamples(prev => Math.max(1, (Number(prev) || 1) - 1))}
                                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-light-gray bg-white font-bold text-md text-primary hover:bg-field active:scale-95 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed select-none transition-all"
                                       >
                                          -
                                       </button>
                                       <div className="flex-1 text-center bg-white rounded-xl border border-light-gray font-bold text-xs text-primary select-none h-9 flex items-center justify-center">
                                          {effectiveNumSamples}
                                       </div>
                                       <button
                                          type="button"
                                          disabled={effectiveNumSamples >= maxAllowedSamples}
                                          onClick={() => setNumSamples(prev => Math.min(maxAllowedSamples, (Number(prev) || 1) + 1))}
                                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-light-gray bg-white font-bold text-md text-primary hover:bg-field active:scale-95 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed select-none transition-all"
                                       >
                                          +
                                       </button>
                                    </div>
                                 </div>
                                 <div className="bg-field p-3 rounded-lg border border-light-gray text-center flex flex-col justify-between">
                                    <div className="text-xs text-secondary font-bold uppercase mb-2">{t('avg_duration')}</div>
                                    <div className="font-bold text-primary text-sm flex-1 flex items-center justify-center h-9">
                                       {selectedEquipment.avg_duration_per_sample ? `${selectedEquipment.avg_duration_per_sample}h` : '-'}
                                    </div>
                                 </div>
                              </div>

                              {(() => {
                                 const targetDate = selectedSlot?.date || new Date();
                                 return (
                                    <div className="space-y-2">
                                       <div className="text-xs text-secondary font-bold uppercase mb-2">
                                          {t('available_processing_slots')}
                                       </div>
                                       <div className="overflow-x-auto rounded-xl border border-light-gray bg-white max-h-28 overflow-y-auto calendar-scrollbar">
                                          <table className="w-full text-left text-xs">
                                             <thead>
                                                <tr className="border-b border-light-gray bg-field text-[10px] font-bold text-secondary">
                                                   <th className="px-3 py-2">{t('time_range')}</th>
                                                   <th className="px-3 py-2 text-center">{t('max_sample_capacity')}</th>
                                                   <th className="px-3 py-2 text-center">{t('remaining')}</th>
                                                </tr>
                                             </thead>
                                             <tbody className="divide-y divide-light-gray">
                                                {availability?.slots?.map((slot: any) => {
                                                   const pad = (n: number) => n.toString().padStart(2, '0');
                                                   const targetDateStr = `${targetDate.getFullYear()}-${pad(targetDate.getMonth() + 1)}-${pad(targetDate.getDate())}`;
                                                   const slotBookings = availability?.bookings?.filter((b) => {
                                                      return b.date === targetDateStr && b.processing_slot_id === slot.slot_id;
                                                   }) || [];
                                                   const totalBooked = slotBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
                                                   const remaining = slot.max_sample_capacity - totalBooked;
                                                   const isSelected = selectedSlot?.slot_id === slot.slot_id && selectedSlot?.date?.toDateString() === targetDate.toDateString();

                                                   return (
                                                      <tr
                                                         key={slot.slot_id}
                                                         className={`transition-colors ${isSelected ? 'bg-light-green text-green font-bold' : 'hover:bg-field/50'}`}
                                                      >
                                                         <td className="px-3 py-2">
                                                            {slot.start_time} - {slot.end_time}
                                                         </td>
                                                         <td className="px-3 py-2 text-center">
                                                            {slot.max_sample_capacity}
                                                         </td>
                                                         <td className="px-3 py-2 text-center font-bold">
                                                            <span className={remaining <= 0 ? 'text-red' : 'text-green'}>
                                                               {remaining}
                                                            </span>
                                                         </td>
                                                      </tr>
                                                   );
                                                })}
                                             </tbody>
                                          </table>
                                       </div>
                                    </div>
                                 );
                              })()}
                           </div>
                        </>
                     ) : (
                        <div className="grid grid-cols-2 gap-3 py-2">
                           <div className="bg-field p-2.5 rounded-lg text-center">
                              <div className="text-xs text-secondary font-bold uppercase">{t('rate')}</div>
                              <div className="font-bold text-primary text-sm mt-0.5">
                                 RM {Number(rate || 0).toFixed(2)} / {t('hour').toUpperCase()}
                              </div>
                           </div>
                           <div className="bg-field p-2.5 rounded-lg text-center">
                              <div className="text-xs text-secondary font-bold uppercase">
                                 {t('max_hours_slot')}
                              </div>
                              <div className="font-bold text-primary text-sm mt-1">
                                 {selectedEquipment.max_hours_slot ? `${selectedEquipment.max_hours_slot}h` : t('no_limit')}
                              </div>
                           </div>
                        </div>
                     )}

                     <div className="flex-1 flex flex-col">
                        <h3 className="text-xs text-secondary font-bold uppercase mb-2">{t('item_description')}</h3>

                        <div className="calendar-scrollbar flex-1 min-h-48 text-xs text-secondary font-mono overflow-y-auto bg-field p-3 rounded-lg border border-light-gray leading-relaxed">
                           {selectedEquipment.item_description || t('no_description_available')}
                        </div>
                     </div>
                  </div>

                  {selectedEquipment.pic_name && (
                     <div className="pt-3 mt-2 flex items-center gap-3">
                        <div className="h-10 w-10 bg-field rounded-full flex items-center justify-center text-primary font-bold">
                           {selectedEquipment.pic_name.charAt(0)}
                        </div>
                        <div className="text-xs">
                           <div className="font-bold text-primary">{selectedEquipment.pic_name}</div>
                           <div className="text-secondary mt-0.5">{selectedEquipment.pic_email}</div>
                        </div>
                     </div>
                  )}
               </div>

               {/* Right Panel: Calendar Grid */}
               <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-light-gray flex flex-col justify-between min-h-0 h-full">
                  <div className="flex-1 flex flex-col min-h-0 mb-4">
                     {/* Calendar Week Nav */}
                     <div className="flex items-center justify-between mb-4 shrink-0 gap-3">
                        <button
                           onClick={handlePrevWeek}
                           className="inline-flex w-fit flex-nowrap items-center gap-1.5 whitespace-nowrap px-3 py-1.5 border border-light-gray rounded-lg bg-primary text-sm text-white hover:bg-selected cursor-pointer font-semibold active:scale-95"
                        >
                           <ChevronLeft size={14} className="shrink-0" />
                           <span>{t('prev_week')}</span>
                        </button>

                        <span className="text-sm font-bold text-primary bg-field px-4 py-1.5 rounded-lg border border-light-gray text-center">
                           {weekLabel}
                        </span>

                        <button
                           onClick={handleNextWeek}
                           className="inline-flex w-fit flex-nowrap items-center gap-1.5 whitespace-nowrap px-3 py-1.5 border border-light-gray rounded-lg bg-primary text-sm text-white hover:bg-selected cursor-pointer font-semibold active:scale-95"
                        >
                           <span>{t('next_week')}</span>
                           <NavArrowRight size={14} className="shrink-0" />
                        </button>
                     </div>

                     {/* Calendar Grid */}
                     <div className="border border-light-gray rounded-xl overflow-hidden flex-1 min-h-0 overflow-y-auto calendar-scrollbar flex flex-col">
                        {/* Day Headers */}
                        <div className="sticky top-0 z-10 grid grid-cols-6 border-b border-light-gray bg-field text-center font-bold text-sm text-secondary shrink-0">
                           <div className="py-2 border-r border-light-gray bg-field flex items-center justify-center">
                              <Clock size={16} />
                           </div>
                           {weekDays.map((day, dIdx) => {
                              const isSelected = selectedSlot && selectedSlot.date.toDateString() === day.toDateString();
                              const dayNum = day.getDate();
                              const dayName = day.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
                              return (
                                 <div
                                    key={dIdx}
                                    className={`py-2 border-r border-light-gray last:border-0 bg-field ${isSelected ? 'bg-primary/5' : ''}`}
                                 >
                                    <div className="text-xs text-primary font-bold">{dayNum}</div>
                                    <div className="text-xs uppercase mt-0.5">{dayName}</div>
                                 </div>
                              );
                           })}
                        </div>

                        {/* Time Rows */}
                        <div className="divide-y divide-light-gray flex flex-col flex-1">
                           {Array.from({ length: TIME_SLOTS.length - 1 }).map((_, slotIdx) => {
                              const slotLabel = TIME_SLOTS[slotIdx];
                              return (
                                 <div key={slotIdx} className="grid grid-cols-6 text-center text-xs flex-1 min-h-[30px]">
                                    <div className="py-1 bg-field border-r border-light-gray text-secondary font-bold flex items-center justify-center">
                                       {formatTimeWithAmPm(slotLabel)}
                                    </div>
                                    {weekDays.map((day, dIdx) => {
                                       const status = getSlotStatus(day, slotIdx);
                                       const isSelected = selectedSlot &&
                                          selectedSlot.date.toDateString() === day.toDateString() &&
                                          slotIdx >= selectedSlot.startIndex &&
                                          slotIdx < selectedSlot.endIndex;
                                       const isPrevSelected = isOriginalBookingSlot(day, slotIdx);

                                       let cellBg = 'bg-white hover:bg-field cursor-pointer';
                                       let label = '';
                                       let showWarning = false;

                                       if (isSelected) {
                                          cellBg = 'bg-light-green text-green font-bold cursor-pointer';
                                          label = t('selected');
                                       } else if (isPrevSelected) {
                                          if (status !== 'AVAILABLE') {
                                             cellBg = 'bg-amber-50 border border-amber-300 text-amber-700 font-bold cursor-pointer hover:bg-amber-100/80';
                                             label = `${t('previous_selected')} ⚠️`;
                                             showWarning = true;
                                          } else {
                                             cellBg = 'bg-light-indigo text-indigo font-bold cursor-pointer hover:bg-light-indigo/80';
                                             label = t('previous_selected');
                                          }
                                       } else if (status === 'UNAVAILABLE' || status === 'BOOKED' || status === 'PENDING' || status === 'BLOCKED') {
                                          cellBg = 'bg-light-gray text-secondary font-bold cursor-not-allowed';
                                          label = t('unavailable');
                                       } else if (status === 'PAST') {
                                          cellBg = 'bg-slate-50 cursor-not-allowed';
                                          label = '';
                                       }

                                       const disabled = status !== 'AVAILABLE' && !isSelected && !isPrevSelected;

                                       return (
                                          <button
                                             key={dIdx}
                                             type="button"
                                             disabled={disabled}
                                             onClick={() => handleSlotClick(day, slotIdx)}
                                             title={showWarning ? "This slot is no longer available. Please select another slot." : undefined}
                                             className={`py-1 border-r border-light-gray last:border-0 h-full w-full block transition-all ${cellBg}`}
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
                  </div>

                  {/* Legend */}
                  <div className="flex flex-wrap gap-4 mt-1 text-xs font-bold justify-center shrink-0">
                     {bookingToModify && (
                        <>
                           <div className="flex items-center gap-1.5">
                              <span className="w-6 h-4 rounded bg-light-indigo border border-light-gray inline-block shrink-0" />
                              <span className="text-secondary">{t('previous_selected')}</span>
                           </div>
                           <div className="flex items-center gap-1.5">
                              <span className="w-6 h-4 rounded bg-amber-50 border border-amber-300 inline-flex items-center justify-center shrink-0 text-[10px] text-amber-700 font-bold">⚠️</span>
                              <span className="text-secondary">{t('previous_selected_unavailable')}</span>
                           </div>
                        </>
                     )}
                     <div className="flex items-center gap-1.5">
                        <span className="w-6 h-4 rounded border border-light-gray bg-white inline-block shrink-0" />
                        <span className="text-secondary">{t('available')}</span>
                     </div>
                     <div className="flex items-center gap-1.5">
                        <span className="w-6 h-4 rounded bg-light-gray border border-light-gray inline-block shrink-0" />
                        <span className="text-secondary">{t('unavailable')}</span>
                     </div>
                     <div className="flex items-center gap-1.5">
                        <span className="w-6 h-4 rounded bg-light-green inline-block shrink-0" />
                        <span className="text-secondary">{t('selected')}</span>
                     </div>
                  </div>

                  {/* Selected Slot Action Bar */}
                  <div className="mt-4 bg-primary rounded-xl px-5 py-3 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
                     <div className="flex items-center gap-4">
                        <div className="p-3 bg-selected rounded-lg">
                           <Calendar size={24} />
                        </div>
                        <div>
                           <div className="text-sm text-light-gray font-semibold">{t('selected_schedule')}</div>
                           {selectedSlot ? (
                              <div className="font-bold text-yellow mt-1">
                                 {formatDate(selectedSlot.date.toISOString())} @ {getSelectedTimeRangeStr()}
                              </div>
                           ) : (
                              <div className="text-sm font-semibold text-yellow mt-1">{t('select_slot_prompt')}</div>
                           )}
                        </div>
                     </div>
                     <button
                        onClick={handleNextToStep2}
                        disabled={!selectedSlot}
                        className={`px-8 py-3 rounded-lg font-bold text-sm tracking-wide transition bg-yellow text-primary ${selectedSlot ? 'hover:bg-light-yellow active:scale-95 cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}
                     >
                        {t('next_step')} &gt;
                     </button>
                  </div>
               </div>
            </div>

            <StatusModal
               open={!!statusModal?.open}
               type={statusModal?.type || 'success'}
               title={statusModal?.title || ''}
               message={statusModal?.message || ''}
               onClose={() => {
                  const wasSuccess = statusModal?.type === 'success';
                  setStatusModal(null);
                  if (wasSuccess) {
                     navigate('/my-bookings');
                  }
               }}
            />

            <ImagePreviewModal
               open={showImagePreview}
               src={resolveAssetUrl(selectedEquipment?.image_url)}
               alt={selectedEquipment?.equipment_name || ''}
               title={t('image') || 'Image preview'}
               onClose={() => setShowImagePreview(false)}
            />
         </div>
      );
   }

   // ==========================================
   // RENDER STEP 2: Confirm Booking
   // ==========================================
   const totalCost = getBookingCost();
   const availableCredit = credits ? (credits.available_credit !== undefined ? Number(credits.available_credit) : Number(credits.remaining_credit)) : 0;
   const pendingHold = credits ? Number(credits.pending_hold || 0) : 0;
   const isCreditSufficient = credits ? availableCredit >= totalCost : false;

   return (
      <div className="flex flex-col gap-6 h-[calc(100vh-105px)] min-h-0">
         {/* Header */}
         <div className="flex items-center gap-4 shrink-0">
            <button
               onClick={() => setStep(1)}
               className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
            >
               <ChevronLeft size={20} />
            </button>
            <div>
               <h1 className="text-3xl font-bold text-primary mb-1">{t('step_2_title')}</h1>
               <p className="text-sm text-secondary">{t('step_2_desc')}</p>
            </div>
         </div>

         <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
            {/* Left Panel: Summary Info */}
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-light-gray flex flex-col justify-between h-full">
               <div>
                  <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3">{t('booking_summary')}</h3>

                  <div className="space-y-3 mt-4">
                     <div>
                        <span className="block text-sm text-secondary font-semibold">{t('equipment')}</span>
                        <span className="font-bold text-lg text-primary">{selectedEquipment.equipment_name}</span>
                     </div>
                     <div>
                        <span className="block text-sm text-secondary font-semibold">{t('location')}</span>
                        <span className="font-bold text-primary">{selectedEquipment.lab_name}</span>
                     </div>
                     <div>
                        <span className="block text-sm text-secondary font-semibold">{t('date')}</span>
                        <span className="font-bold text-primary">{formatDate(selectedSlot!.date.toISOString())}</span>
                     </div>
                     <div>
                        <span className="block text-sm text-secondary font-semibold">{t('time_slot')}</span>
                        <span className="font-bold text-primary">{getSelectedTimeRangeStr()}</span>
                     </div>
                     <div>
                        <span className="block text-sm text-secondary font-semibold">
                           {isSampleType ? `${t('samples') || 'Samples'} / ${t('duration')}` : t('duration')}
                        </span>
                        <span className="font-bold text-primary">
                           {isSampleType
                              ? `${effectiveNumSamples} Samples (${getSelectedHours()} Hours)`
                              : `${getSelectedHours()} ${t('hours')}`}
                        </span>
                     </div>
                  </div>
               </div>

               <div className="border-t border-light-gray pt-4 mt-6">
                  <div>
                     <div className="text-sm text-secondary font-semibold">{t('total_amount')}</div>
                     <div className="text-2xl font-bold text-primary">RM {totalCost.toFixed(2)}</div>
                  </div>
               </div>
            </div>

            {/* Right Panel: Form */}
            <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-light-gray h-full min-h-0">
               <form onSubmit={handleBookNowSubmit} className="space-y-6 h-full flex flex-col justify-between min-h-0">
                  <div className="space-y-6 flex-1 overflow-y-auto pr-1">
                     {formError && (
                        <div className="bg-red/10 text-red text-sm font-semibold p-4 rounded-xl">
                           {formError}
                        </div>
                     )}

                     {/* Research Metadata */}
                     <div className={isInternal ? "grid grid-cols-1 md:grid-cols-2 gap-6" : "grid grid-cols-1 gap-6"}>
                        <div>
                           <label className="block text-sm font-semibold text-secondary mb-2">
                              {t('research_title_req')}
                           </label>
                           <input
                              required
                              type="text"
                              value={projectTitle}
                              onChange={(e) => setProjectTitle(e.target.value)}
                              placeholder="e.g. Project ABC"
                              className="w-full rounded-lg border border-light-gray bg-field px-4 py-2.5 text-sm text-primary focus:border-primary focus:outline-none"
                           />
                        </div>
                        {isInternal && (
                           <div>
                              <label className="block text-sm font-semibold text-secondary mb-2">
                                 {t('supervisor_req')}
                              </label>
                              <input
                                 required
                                 type="text"
                                 value={supervisor}
                                 onChange={(e) => setSupervisor(e.target.value)}
                                 placeholder="e.g. Prof. Dr. Ahmad"
                                 className="w-full rounded-lg border border-light-gray bg-field px-4 py-2.5 text-sm text-primary focus:border-primary focus:outline-none"
                              />
                           </div>
                        )}
                     </div>

                     {/* Supporting Document */}
                     <div>
                        <label className="block text-sm font-semibold text-secondary mb-2">
                           {t('supporting_document_opt')}
                        </label>
                        <div className="border border-dashed border-light-gray rounded-xl p-4 bg-field flex items-center justify-between hover:border-primary transition">
                           <span className="text-sm text-secondary truncate max-w-md">
                              {supportingDoc ? supportingDoc.name : t('select_supporting_document')}
                           </span>
                           <label className="bg-primary text-white text-sm font-bold px-4 py-2 rounded-lg cursor-pointer hover:bg-selected transition active:scale-95">
                              {t('browse')}
                              <input
                                 type="file"
                                 className="hidden"
                                 onChange={(e) => {
                                    if (e.target.files && e.target.files.length > 0) {
                                       setSupportingDoc(e.target.files[0]);
                                    }
                                 }}
                              />
                           </label>
                        </div>
                     </div>
                     {/* Payment Method */}
                     <div className="space-y-4">
                        <h4 className="text-sm font-semibold text-secondary">{t('payment_method')}</h4>
                        {isInternal && credits && (
                           <div className="bg-field p-4 rounded-xl border border-light-gray">
                              <div className="flex justify-between items-center mb-1.5">
                                 <span className="text-xs text-secondary font-bold">{t('credit_balance_label', 'Credit Balance')}</span>
                                 <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${isCreditSufficient ? 'bg-light-green text-green border border-green' : 'bg-light-red text-red border border-red'}`}>
                                    {t(isCreditSufficient ? 'sufficient' : 'insufficient')}
                                 </span>
                              </div>
                              <div className="w-full bg-light-gray rounded-full h-2 overflow-hidden mb-1.5 flex">
                                 {availableCredit > 0 && (
                                    <div
                                       className="h-full bg-green transition-all duration-300"
                                       style={{ width: `${Math.min((availableCredit / (credits.credit_balance || 1)) * 100, 100)}%` }}
                                    />
                                 )}
                                 {pendingHold > 0 && (
                                    <div
                                       className="h-full bg-amber-400 transition-all duration-300"
                                       style={{ width: `${Math.min((pendingHold / (credits.credit_balance || 1)) * 100, 100 - (availableCredit / (credits.credit_balance || 1)) * 100)}%` }}
                                    />
                                 )}
                              </div>
                              <div className="flex justify-between text-xs text-secondary font-semibold">
                                 <span>RM {availableCredit.toFixed(2)} {t('available_lower', 'available')}</span>
                                 {pendingHold > 0 && (
                                    <span>RM {pendingHold.toFixed(2)} {t('on_hold', 'on hold')}</span>
                                 )}
                              </div>
                              {pendingHold > 0 && (
                                 <div className="mt-2.5 pt-2 border-t border-light-gray/60 flex items-center gap-1.5 text-xs text-amber-900">
                                    <CircleAlert size={14} className="text-yellow shrink-0" />
                                    <span>{t('credit_on_hold_notice', 'RM {{amount}} is currently on hold for your pending booking(s).', { amount: pendingHold.toFixed(2) })}</span>
                                 </div>
                              )}
                           </div>
                        )}

                        <div className="flex gap-4">
                           {isInternal && (
                              <button
                                 type="button"
                                 onClick={() => setBookingMethod('CREDIT')}
                                 disabled={!isCreditSufficient}
                                 className={`flex-1 py-2.5 rounded-lg border font-bold text-sm transition select-none ${!isCreditSufficient
                                    ? 'opacity-50 cursor-not-allowed bg-white text-primary border-light-gray'
                                    : bookingMethod === 'CREDIT'
                                       ? 'bg-primary text-white border-light-gray cursor-pointer active:scale-95'
                                       : 'bg-white text-primary border-light-gray hover:bg-light-gray cursor-pointer active:scale-95'
                                    }`}
                              >
                                 {t('credit')}
                              </button>
                           )}
                           <button
                              type="button"
                              onClick={() => setBookingMethod('PAYMENT_PROOF')}
                              className={`flex-1 py-2.5 rounded-lg border font-bold text-sm cursor-pointer active:scale-95 ${bookingMethod === 'PAYMENT_PROOF' ? 'bg-primary text-white border-light-gray' : 'bg-white text-primary border-light-gray hover:bg-light-gray'}`}
                           >
                              {t('upload_payment_receipt')}
                           </button>
                        </div>

                        {bookingMethod === 'PAYMENT_PROOF' && (
                           <div className="space-y-2">
                              <label className="block text-sm font-semibold text-secondary mb-2">
                                 {t('payment_receipt_req')}
                              </label>
                              <div className="border border-dashed border-light-gray rounded-xl p-4 bg-field flex items-center justify-between hover:border-primary transition">
                                 <span className="text-sm text-secondary truncate max-w-md">
                                    {paymentProof ? paymentProof.name : t('select_receipt_file')}
                                 </span>
                                 <label className="bg-primary text-white text-sm font-bold px-4 py-2 rounded-lg cursor-pointer hover:bg-selected transition active:scale-95">
                                    {t('browse')}
                                    <input
                                       type="file"
                                       className="hidden"
                                       onChange={(e) => {
                                          if (e.target.files && e.target.files.length > 0) {
                                             setPaymentProof(e.target.files[0]);
                                          }
                                       }}
                                    />
                                 </label>
                              </div>
                           </div>
                        )}
                     </div>

                     {/* Terms Checkbox */}
                     <div className="flex items-center gap-2 border-t border-light-gray pt-6">
                        <input
                           required
                           type="checkbox"
                           id="agree-terms"
                           checked={agreedTerms}
                           onChange={(e) => setAgreedTerms(e.target.checked)}
                           className="mt-0.5 h-4 w-4 rounded border-light-gray text-primary focus:ring-primary cursor-pointer"
                        />
                        <label
                           htmlFor="agree-terms"
                           className="text-xs text-secondary font-semibold select-none cursor-pointer"
                        >
                           {t('certify_terms')}
                        </label>
                     </div>
                  </div>

                  {/* Form Actions */}
                  <div className="flex justify-end gap-3 border-t border-light-gray pt-6">
                     <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="px-6 py-2 border border-light-gray text-secondary hover:text-primary hover:bg-light-gray font-bold rounded-lg cursor-pointer transition active:scale-95"
                     >
                        {t('back')}
                     </button>
                     <button
                        type="submit"
                        disabled={submitting}
                        className="px-8 py-2 border border-yellow bg-yellow text-primary hover:bg-light-yellow font-bold rounded-lg cursor-pointer transition disabled:opacity-50 active:scale-95"
                     >
                        {submitting ? t('submitting') : t('book_now')}
                     </button>
                  </div>
               </form>
            </div>
         </div>

         <StatusModal
            open={!!statusModal?.open}
            type={statusModal?.type || 'success'}
            title={statusModal?.title || ''}
            message={statusModal?.message || ''}
            onClose={() => {
               const wasSuccess = statusModal?.type === 'success';
               setStatusModal(null);
               if (wasSuccess) {
                  navigate('/my-bookings');
               }
            }}
         />
      </div>
   );
}