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
   parseSupportingDocItems,
   parsePaymentProof,
} from '../services/booking';
import { getAvailableLabs } from '../services/manage.labs';
import { formatDate, formatWeekday } from '../utils/dateUtils';
import { Search, MapPin, Calendar, Clock, ChevronLeft, ChevronRight, FileText, CircleAlert, ChevronDown, User, Microscope, DollarSign, TestTubeDiagonal, Timer, FileUp, CreditCard, Receipt, CheckCircle2, Paperclip, ExternalLink, X, Plus } from 'lucide-react';
import ImagePreviewModal from '../components/ImagePreviewModal';
import { resolveAssetUrl } from '../services/auth.api';
import StatusModal from '../components/StatusModal';
import { getMockUmStaffList, type MockUmStaff } from '../services/mockUm';
import { getProfile, type ProfileResponse } from '../services/profile.api';
import { getApiErrorMessage, getApiErrorText, type ErrorText, getApiErrorTitle } from '../utils/apiMessage';
import LoadError from '../components/LoadError';
import InlineError from '../components/InlineError';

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

const fileUrlToFile = async (url: string, preferredName?: string) => {
   const response = await fetch(resolveAssetUrl(url));
   if (!response.ok) {
      throw new Error(`Failed to load file from ${url}`);
   }
   const blob = await response.blob();
   return new File([blob], preferredName || getFileNameFromUrl(url) || 'attachment', {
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
   const { t, i18n } = useTranslation();
   const isBm = i18n.language === 'bm' || i18n.language?.startsWith('ms');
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
   const [loadError, setLoadError] = useState<ErrorText | null>(null);
   const [availabilityError, setAvailabilityError] = useState<ErrorText | null>(null);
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
   const [allStaffList, setAllStaffList] = useState<MockUmStaff[]>([]);
   const [staffError, setStaffError] = useState<ErrorText | null>(null);
   const [staffReloadKey, setStaffReloadKey] = useState(0);
   const [selectedSupervisor, setSelectedSupervisor] = useState<MockUmStaff | null>(null);
   const [supervisorSearchQuery, setSupervisorSearchQuery] = useState('');
   const [isSupervisorDropdownOpen, setIsSupervisorDropdownOpen] = useState(false);
   const supervisorDropdownRef = useRef<HTMLDivElement>(null);
   const [profile, setProfile] = useState<ProfileResponse | null>(null);
   const [bookingMethod, setBookingMethod] = useState<'CREDIT' | 'PAYMENT_PROOF'>('CREDIT');
   const [repeatBookingPrefersPaymentProof, setRepeatBookingPrefersPaymentProof] = useState(false);
   const [agreedTerms, setAgreedTerms] = useState(false);
   const [paymentProof, setPaymentProof] = useState<File | null>(null);
   const [supportingDocs, setSupportingDocs] = useState<File[]>([]);

   const handleOpenInNewTab = (file: File) => {
      const url = URL.createObjectURL(file);
      window.open(url, '_blank');
   };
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
      setLoadError(null);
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
                     const docItems = parseSupportingDocItems(targetBooking.supporting_document_url);
                     const loadedFiles: File[] = [];
                     for (const item of docItems) {
                        try {
                           loadedFiles.push(await fileUrlToFile(item.file_url, item.original_name));
                        } catch (err) {
                           console.error('Failed to restore supporting document file', item, err);
                        }
                     }
                     setSupportingDocs(loadedFiles.slice(0, 5));
                  } catch (fileErr) {
                     console.error('Failed to restore supporting document', fileErr);
                     setSupportingDocs([]);
                  }
               }

               if (targetBooking?.booking_method === 'PAYMENT_PROOF' && targetBooking?.payment_proof_url) {
                  try {
                     const proof = parsePaymentProof(targetBooking.payment_proof_url);
                     if (proof) {
                        setPaymentProof(await fileUrlToFile(proof.file_url, proof.original_name));
                     } else {
                        setPaymentProof(null);
                     }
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
         setLoadError(getApiErrorText(err, 'equipment.common.unable_to_load_equipment'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      loadEquipmentsAndCredits();
   }, []);

   // Preload UM staff directory for supervisor search
   useEffect(() => {
      if (!isInternal) return;
      let isMounted = true;
      getMockUmStaffList()
         .then((res) => {
            if (isMounted) {
               setAllStaffList(res.data || []);
            }
         })
         .catch((err) => {
            console.error('Failed to load UM staff directory:', err);
            if (isMounted) setStaffError(getApiErrorText(err, 'common.load_staff_directory_failed'));
         });
      return () => {
         isMounted = false;
      };
   }, [isInternal, staffReloadKey]);

   // Fetch user profile for faculty filtering
   useEffect(() => {
      if (!isInternal) return;
      getProfile()
         .then((res) => {
            if (res.data) {
               setProfile(res.data);
            }
         })
         .catch((err) => {
            console.error('Failed to load user profile in BookEquipment:', err);
         });
   }, [isInternal]);

   const getStaffPriority = (staff: MockUmStaff, userFaculty?: string, userDepartment?: string) => {
      const uFac = (userFaculty || '').trim().toLowerCase();
      const uDept = (userDepartment || '').trim().toLowerCase();
      const sFac = (staff.faculty_name || '').trim().toLowerCase();
      const sDept = (staff.department_name || '').trim().toLowerCase();

      if (uDept && sDept && uDept === sDept) {
         return { tier: 1, label: 'my_department' };
      }
      if (uFac && sFac && uFac === sFac) {
         return { tier: 2, label: 'my_faculty' };
      }
      return { tier: 3, label: 'other_faculty' };
   };

   const sortAndFilterStaff = (
      rawList: MockUmStaff[],
      query: string,
      userFaculty?: string,
      userDepartment?: string
   ) => {
      const q = query.trim().toLowerCase();

      let list = rawList;

      if (q) {
         list = list.filter(
            (s) =>
               s.full_name.toLowerCase().includes(q) ||
               s.email.toLowerCase().includes(q) ||
               s.faculty_name.toLowerCase().includes(q) ||
               (s.department_name && s.department_name.toLowerCase().includes(q))
         );
      }

      return [...list].sort((a, b) => {
         const pA = getStaffPriority(a, userFaculty, userDepartment);
         const pB = getStaffPriority(b, userFaculty, userDepartment);
         if (pA.tier !== pB.tier) {
            return pA.tier - pB.tier;
         }
         return a.full_name.localeCompare(b.full_name);
      });
   };

   // Close supervisor dropdown when clicking outside
   useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
         if (
            supervisorDropdownRef.current &&
            !supervisorDropdownRef.current.contains(event.target as Node)
         ) {
            setIsSupervisorDropdownOpen(false);
         }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
   }, []);

   // Sync supervisor state when editing an existing booking
   useEffect(() => {
      if (supervisor && allStaffList.length > 0 && !selectedSupervisor) {
         const cleanName = supervisor.replace(/\s*\([^)]+\)$/, '').trim();
         const cleanEmailMatch = supervisor.match(/\(([^)]+)\)/);
         const cleanEmail = cleanEmailMatch ? cleanEmailMatch[1].trim() : '';

         const match = allStaffList.find(
            (s) =>
               (cleanEmail && s.email.toLowerCase() === cleanEmail.toLowerCase()) ||
               s.full_name.toLowerCase() === cleanName.toLowerCase() ||
               s.full_name.toLowerCase() === supervisor.toLowerCase()
         );
         if (match) {
            setSelectedSupervisor(match);
         } else {
            setSelectedSupervisor({
               full_name: cleanName || supervisor,
               email: cleanEmail || '',
               faculty_name: 'University of Malaya',
            });
         }
      }
   }, [supervisor, allStaffList, selectedSupervisor]);

   const handleSelectSupervisor = (staff: MockUmStaff) => {
      setSelectedSupervisor(staff);
      const formattedSupervisor = staff.email ? `${staff.full_name} (${staff.email})` : staff.full_name;
      setSupervisor(formattedSupervisor);
      setSupervisorSearchQuery('');
      setIsSupervisorDropdownOpen(false);
      setFormError('');
   };

   const handleClearSupervisor = () => {
      setSelectedSupervisor(null);
      setSupervisor('');
      setSupervisorSearchQuery('');
      setIsSupervisorDropdownOpen(false);
   };

   const loadAvailability = async () => {
      if (!selectedEquipment) return;
      const pad = (n: number) => n.toString().padStart(2, '0');
      const startStr = `${weekDays[0].getFullYear()}-${pad(weekDays[0].getMonth() + 1)}-${pad(weekDays[0].getDate())}`;
      const endStr = `${weekDays[4].getFullYear()}-${pad(weekDays[4].getMonth() + 1)}-${pad(weekDays[4].getDate())}`;
      try {
         setAvailabilityError(null);
         const res = await getEquipmentAvailability(selectedEquipment.equipment_id, startStr, endStr);
         setAvailability(res.data);
      } catch (err) {
         // drop the previous week's data so it is not shown as this week's
         setAvailability(null);
         setAvailabilityError(getApiErrorText(err, 'booking.book.availability_load_failed'));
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

   const handleToday = () => {
      const today = new Date();
      const day = today.getDay();
      const diff = today.getDate() - day + (day === 0 ? -6 : 1);
      const mon = new Date(today.setDate(diff));
      mon.setHours(0, 0, 0, 0);
      setCurrentWeekStart(mon);
      setSelectedSlot(null);
   };

   const isCurrentWeek = (() => {
      const today = new Date();
      const day = today.getDay();
      const diff = today.getDate() - day + (day === 0 ? -6 : 1);
      const thisMon = new Date(today.setDate(diff));
      thisMon.setHours(0, 0, 0, 0);
      const curMon = new Date(currentWeekStart);
      curMon.setHours(0, 0, 0, 0);
      return thisMon.toDateString() === curMon.toDateString();
   })();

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
      const slotStart = new Date(day);
      const [sh, sm] = TIME_SLOTS[slotIdx].split(':');
      slotStart.setHours(Number(sh), Number(sm), 0, 0);

      // past slots need no availability data, so they stay greyed out even when it has not loaded
      if (!availability) return slotStart < new Date() ? 'PAST' : 'LOADING';
      const { bookings, blockedSchedules } = availability;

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

   const prevNumSamplesRef = useRef<number | ''>(1);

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
               const prevSlotsNeeded = Math.ceil(Number(prevNumSamplesRef.current || 1) * Number(selectedEquipment.avg_duration_per_sample ?? 0) * 2);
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

         if (canAccommodate && slot) {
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
               title: t('booking.book.booking_failed_title'),
               message: t('booking.book.booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or different time slot or reduce the number of samples.',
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
            title: t('booking.book.booking_failed_title'),
            message: t('booking.book.slot_no_longer_available'),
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
               title: t('booking.book.booking_failed_title'),
               message: t('booking.book.booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or different time slot or reduce the number of samples.',
            });
            return;
         }

         // Check if the selected range exceeds the boundaries of this processing slot
         const slotEndIdx = TIME_SLOTS.indexOf(slot.end_time);
         if (endIdx > slotEndIdx) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('booking.book.booking_failed_title'),
               message: t('booking.book.booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or different time slot or reduce the number of samples.',
            });
            return;
         }

         // Check if the requested samples exceed the remaining capacity of the processing slot
         const bookings = availability?.bookings || [];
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
               title: t('booking.book.booking_failed_title'),
               message: t('booking.book.booking_cannot_be_accommodated') || 'The selected booking cannot be accommodated. Please choose an earlier start time or different time slot or reduce the number of samples.',
            });
            return;
         }

         // Check if all cells in the range are available
         for (let i = startIdx; i < endIdx; i++) {
            if (getSlotStatus(day, i) !== 'AVAILABLE') {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('booking.book.booking_failed_title'),
                  message: t('booking.book.range_contains_unavailable_err') || 'The selected range contains unavailable time slots.',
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
               title: t('booking.book.booking_failed_title'),
               message: t('booking.book.max_hours_limit_err', { max: maxHours }),
            });
            return;
         }

         // Check if there are any unavailable slots in between
         for (let i = slotIdx; i < selectedSlot.startIndex; i++) {
            if (getSlotStatus(day, i) !== 'AVAILABLE') {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('booking.book.booking_failed_title'),
                  message: t('booking.book.range_contains_unavailable_err'),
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
               title: t('booking.book.booking_failed_title'),
               message: t('booking.book.max_hours_limit_err', { max: maxHours }),
            });
            return;
         }

         // Check if there are any unavailable slots in between
         for (let i = selectedSlot.startIndex; i <= slotIdx; i++) {
            if (getSlotStatus(day, i) !== 'AVAILABLE') {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('booking.book.booking_failed_title'),
                  message: t('booking.book.range_contains_unavailable_err'),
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
         setFormError(t('booking.book.agree_terms_err'));
         return;
      }
      if (!projectTitle.trim() || (isInternal && !supervisor.trim())) {
         setFormError(t('booking.book.project_title_supervisor_req_err'));
         return;
      }
      if (bookingMethod === 'PAYMENT_PROOF' && !paymentProof) {
         setFormError(t('booking.book.payment_receipt_req_err'));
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
      if (supportingDocs && supportingDocs.length > 0) {
         supportingDocs.forEach((doc) => formData.append('supporting_document', doc));
      } else if (bookingToModify && bookingToModify.supporting_document_url) {
         formData.append('clear_supporting_documents', 'true');
      }

      try {
         if (bookingToModify) {
            await modifyBooking(bookingToModify.booking_id, formData);
            setStatusModal({
               open: true,
               type: 'success',
               title: t('booking.book.modify_success_title'),
               message: t('booking.book.modify_success'),
            });
         } else {
            await createBooking(formData);
            setStatusModal({
               open: true,
               type: 'success',
               title: t('booking.book.booking_success_title'),
               message: t('booking.book.booking_success_message'),
            });
         }
      } catch (err: any) {
         // shown once, in the popup; the form's red box is for validation messages
         const errMsg = getApiErrorMessage(t, err, 'booking.book.booking_failed_message');
         setStatusModal({
            open: true,
            type: 'error',
            title: getApiErrorTitle(t, err, t('booking.book.booking_failed_title')),
            message: errMsg,
         });
      } finally {
         setSubmitting(false);
      }
   };

   if (loading) {
      return (
         <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
         </div>
      );
   }

   // Equipment Selection Listing
   if (step === 0) {
      return (
         <div className="space-y-4 flex-1 flex flex-col h-[calc(100vh-105px)] min-h-0">
            {/* Header */}
            <div>
               <h1 className="text-3xl font-bold text-primary">{t('nav.book_equipment')}</h1>
               <p className="mt-1 text-secondary">
                  {t('booking.book.book_equipment_description')}
               </p>
            </div>

            {/* Filter Panel */}
            <div className="flex flex-wrap items-center gap-3 shrink-0">
               {/* Search */}
               <div className="relative flex-1 min-w-[240px]">
                  <input
                     type="text"
                     placeholder={t('booking.book.search_equipment')}
                     value={searchQuery}
                     onChange={(e) => setSearchQuery(e.target.value)}
                     className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                  <Search
                     size={16}
                     className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                  />
               </div>

               {/* Lab Dropdown */}
               <div className="relative">
                  <select
                     value={selectedLabId}
                     onChange={(e) => setSelectedLabId(e.target.value)}
                     aria-label={t('lab.filter_by_lab')}
                     className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                  >
                     <option value="">{t('lab.all_labs', 'All Labs')}</option>
                     {labs.map((lab) => (
                        <option key={lab.lab_id} value={lab.lab_id}>
                           {lab.lab_name}
                        </option>
                     ))}
                  </select>
                  <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                     <ChevronDown size={14} />
                  </span>
               </div>
            </div>

            {/* Equipment Grid */}
            {loadError ? (
               <LoadError message={loadError} onRetry={loadEquipmentsAndCredits} />
            ) : filteredEquipments.length === 0 ? (
               <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-secondary border border-light-gray">
                  <p className="text-lg">{t('equipment.common.no_equipment_found')}</p>
               </div>
            ) : (
               <div className="thin-scrollbar flex-1 overflow-y-auto min-h-0 pr-1 py-1">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 content-start">
                     {filteredEquipments.map((equipment) => {
                        const disabled = equipment.status !== 'ACTIVE';
                        const isEquipSample = equipment.charging_type === 'SAMPLE';
                        const rate = isInternal
                           ? (isEquipSample ? equipment.rate_sample_internal : equipment.rate_hour_internal)
                           : (isEquipSample ? equipment.rate_sample_external : equipment.rate_hour_external);

                        const getStatusBadgeClass = (status: string) => {
                           switch (status) {
                              case 'ACTIVE': return 'bg-light-green text-green border-green/20';
                              case 'MAINTENANCE': return 'bg-light-yellow text-yellow border-yellow/20';
                              case 'CALIBRATION': return 'bg-light-orange text-orange border-orange/20';
                              case 'IN_BREAKDOWN': return 'bg-light-red text-red border-red/20';
                              default: return 'bg-field text-secondary border-light-gray';
                           }
                        };

                        const getStatusLabel = (status: string) => {
                           switch (status) {
                              case 'ACTIVE': return t('common.active', 'Active');
                              case 'MAINTENANCE': return t('equipment.common.maintenance', 'Maintenance');
                              case 'CALIBRATION': return t('equipment.common.calibration', 'Calibration');
                              case 'IN_BREAKDOWN': return t('equipment.common.in_breakdown');
                              default:
                                 return status
                                    .toLowerCase()
                                    .split('_')
                                    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                                    .join(' ');
                           }
                        };

                        return (
                           <div key={equipment.equipment_id} className="bg-white rounded-2xl shadow-sm border border-light-gray overflow-hidden flex flex-col hover:shadow-lg transition">
                              <div className="h-48 bg-field relative shrink-0">
                                 {equipment.image_url ? (
                                    <img
                                       src={resolveAssetUrl(equipment.image_url)}
                                       alt={equipment.equipment_name}
                                       className="w-full h-full object-cover"
                                    />
                                 ) : (
                                    <div className="w-full h-full flex items-center justify-center text-secondary">
                                       <FileText size={48} />
                                    </div>
                                 )}
                                 <span className={`absolute top-3 right-3 inline-flex items-center justify-center font-bold px-3 py-1 leading-none rounded-full text-xs border whitespace-nowrap shadow-2xs ${getStatusBadgeClass(equipment.status)}`}>
                                    {getStatusLabel(equipment.status)}
                                 </span>
                              </div>
                              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                                 <div>
                                    <h3 className="font-bold text-base text-primary line-clamp-1">{equipment.equipment_name}</h3>
                                    <div className="flex items-center gap-1.5 text-xs text-secondary font-medium mt-1">
                                       <MapPin size={13} className="shrink-0" />
                                       <span className="line-clamp-1">{equipment.lab_name} @ {equipment.lab_location}</span>
                                    </div>
                                 </div>
                                 <div className="flex items-center justify-between pt-2.5">
                                    <div>
                                       <div className="text-xs text-secondary font-semibold">{t('booking.book.rate')}</div>
                                       <div className="font-bold text-primary">RM {Number(rate || 0).toFixed(2)} <span className="text-xs text-secondary font-medium">/ {isEquipSample ? (t('booking.common.sample') || 'Sample') : (t('booking.book.hour') || 'Hour')}</span></div>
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
                                       className={`px-5 py-2.5 rounded-xl font-bold text-sm shadow-xs transition-all ${disabled ? 'bg-light-gray text-secondary cursor-not-allowed shadow-none' : 'bg-primary text-white hover:bg-selected active:scale-95 cursor-pointer'}`}
                                    >
                                       {t('booking.book.book')}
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
      const weekLabel = `${weekDays[0].toLocaleDateString(isBm ? 'ms-MY' : 'en-US', { month: 'short', day: 'numeric' }).toUpperCase()} - ${weekDays[4].toLocaleDateString(isBm ? 'ms-MY' : 'en-US', { month: 'short', day: 'numeric' }).toUpperCase()}`;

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
                  <h1 className="text-3xl font-bold text-primary mb-1">{t('booking.book.step_1_title')}</h1>
                  <p className="text-sm text-secondary">{t('booking.book.step_1_desc')}</p>
               </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
               {/* Left Panel: Equipment Info */}
               <div className="bg-white rounded-2xl p-5 shadow-sm border border-light-gray flex flex-col h-full overflow-y-auto thin-scrollbar">
                  {isSampleType ? (
                     <div className="flex flex-1 flex-col">
                        {/* Group 1: Horizontal Thumbnail Header for Sample */}
                        <div className="flex items-center gap-3.5 mb-6">
                           {selectedEquipment.image_url ? (
                              <button
                                 type="button"
                                 onClick={() => setShowImagePreview(!!selectedEquipment.image_url)}
                                 disabled={!selectedEquipment.image_url}
                                 className="h-[74px] w-[74px] shrink-0 overflow-hidden rounded-2xl border border-light-gray bg-field flex items-center justify-center transition hover:border-primary hover:shadow-md active:scale-95 disabled:cursor-default disabled:hover:border-light-gray disabled:hover:shadow-none cursor-zoom-in shadow-2xs group"
                                 aria-label={selectedEquipment.image_url ? `${selectedEquipment.equipment_name} image preview` : 'No image available'}
                                 title={t('equipment.common.click_to_preview_image')}
                              >
                                 <img
                                    src={resolveAssetUrl(selectedEquipment.image_url)}
                                    alt={selectedEquipment.equipment_name}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                 />
                              </button>
                           ) : (
                              <div className="h-[74px] w-[74px] shrink-0 rounded-2xl border border-light-gray bg-field flex items-center justify-center text-secondary shadow-2xs">
                                 <FileText size={26} />
                              </div>
                           )}

                           <div className="min-w-0 flex-1">
                              <h2 className="text-base font-bold text-primary leading-snug line-clamp-2" title={selectedEquipment.equipment_name}>
                                 {selectedEquipment.equipment_name}
                              </h2>
                              <div className="flex items-center gap-1.5 text-xs text-secondary font-medium mt-1">
                                 <MapPin size={13} className="shrink-0 text-secondary" />
                                 <span className="truncate">{selectedEquipment.lab_name} @ {selectedEquipment.lab_location}</span>
                              </div>
                           </div>
                        </div>

                        {/* Group 2: Rate, Capacity, Stepper & Duration (4 cards cluster) */}
                        <div className="space-y-3 mb-4">
                           {/* Rate & Max Samples Card */}
                           <div className="grid grid-cols-2 gap-3">
                              <div className="bg-field p-2.5 rounded-lg text-center">
                                 <div className="text-xs text-secondary font-semibold">{t('booking.book.rate')}</div>
                                 <div className="font-bold text-primary text-sm mt-0.5">
                                    RM {Number(rate || 0).toFixed(2)} / {t('booking.common.sample') || 'Sample'}
                                 </div>
                              </div>
                              <div className="bg-field p-2.5 rounded-lg text-center">
                                 <div className="text-xs text-secondary font-semibold">{t('equipment.common.max_samples_per_day')}</div>
                                 <div className="font-bold text-primary text-sm mt-0.5">
                                    {selectedEquipment.max_samples_per_day ? `${selectedEquipment.max_samples_per_day}` : t('booking.book.no_limit')}
                                 </div>
                              </div>
                           </div>

                           {/* Stepper & Avg Duration Card */}
                           <div className="grid grid-cols-2 gap-3">
                              <div className="bg-field p-2.5 rounded-lg text-center flex flex-col justify-between">
                                 <label className="block text-xs font-semibold text-secondary">
                                    {t('booking.common.num_samples')}
                                 </label>
                                 <div className="flex items-center gap-1.5 justify-center w-full mt-1.5">
                                    <button
                                       type="button"
                                       disabled={effectiveNumSamples <= 1}
                                       onClick={() => setNumSamples(prev => Math.max(1, (Number(prev) || 1) - 1))}
                                       className="flex h-7 w-7 items-center justify-center rounded-lg border border-light-gray bg-white font-bold text-sm text-primary hover:bg-field active:scale-95 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed select-none transition-all leading-none"
                                    >
                                       -
                                    </button>
                                    <div className="flex-1 text-center bg-white rounded-lg border border-light-gray font-bold text-xs text-primary select-none h-7 flex items-center justify-center leading-none">
                                       {effectiveNumSamples}
                                    </div>
                                    <button
                                       type="button"
                                       disabled={effectiveNumSamples >= maxAllowedSamples}
                                       onClick={() => setNumSamples(prev => Math.min(maxAllowedSamples, (Number(prev) || 1) + 1))}
                                       className="flex h-7 w-7 items-center justify-center rounded-lg border border-light-gray bg-white font-bold text-sm text-primary hover:bg-field active:scale-95 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed select-none transition-all leading-none"
                                    >
                                       +
                                    </button>
                                 </div>
                              </div>
                              <div className="bg-field p-2.5 rounded-lg text-center flex flex-col justify-between">
                                 <div className="text-xs text-secondary font-semibold">{t('equipment.common.avg_duration_per_sample')}</div>
                                 <div className="font-bold text-primary text-sm mt-1.5 h-7 flex items-center justify-center">
                                    {selectedEquipment.avg_duration_per_sample ? `${selectedEquipment.avg_duration_per_sample}h` : '-'}
                                 </div>
                              </div>
                           </div>
                        </div>

                        {/* Group 3: Available Processing Slots */}
                        {(() => {
                           const targetDate = selectedSlot?.date || new Date();
                           return (
                              <div className="mb-4">
                                 <div className="text-xs text-secondary font-semibold mb-1.5">
                                    {t('booking.book.available_processing_slots')}
                                 </div>
                                 <div className="overflow-x-auto rounded-xl border border-light-gray bg-white max-h-28 overflow-y-auto thin-scrollbar">
                                    <table className="w-full text-left text-xs">
                                       <thead>
                                          <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                             <th className="px-3 py-2">{t('booking.book.time_range')}</th>
                                             <th className="px-3 py-2 text-center">{t('equipment.common.max_sample_capacity')}</th>
                                             <th className="px-3 py-2 text-center">{t('booking.book.remaining')}</th>
                                          </tr>
                                       </thead>
                                       <tbody className="divide-y divide-light-gray/60 text-xs text-primary font-semibold">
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
                                                   className={`transition-colors ${isSelected ? 'bg-emerald-100 text-emerald-800 font-bold' : 'hover:bg-slate-50/50'}`}
                                                >
                                                   <td className="px-3 py-2 align-middle">
                                                      {slot.start_time} - {slot.end_time}
                                                   </td>
                                                   <td className="px-3 py-2 text-center align-middle">
                                                      {slot.max_sample_capacity}
                                                   </td>
                                                   <td className="px-3 py-2 text-center font-bold align-middle">
                                                      <span className={remaining <= 0 ? 'text-red' : isSelected ? 'text-emerald-900 font-extrabold' : 'text-emerald-700'}>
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

                        {/* Fixed 6-row Description for Sample */}
                        <div className="flex flex-col">
                           <h3 className="text-xs text-secondary font-semibold mb-1.5">{t('equipment.common.item_description')}</h3>
                           <div className="thin-scrollbar h-[125px] max-h-[125px] text-xs text-primary font-mono overflow-y-auto bg-field/60 p-3 rounded-xl border border-light-gray leading-relaxed">
                              {selectedEquipment.item_description || t('equipment.common.no_description_available')}
                           </div>
                        </div>
                     </div>
                  ) : (
                     <div className="flex flex-1 flex-col space-y-4">
                        {/* Full Banner Image for Hourly */}
                        {selectedEquipment.image_url ? (
                           <button
                              type="button"
                              onClick={() => setShowImagePreview(!!selectedEquipment.image_url)}
                              disabled={!selectedEquipment.image_url}
                              className="w-full h-44 shrink-0 overflow-hidden rounded-2xl border border-light-gray bg-field flex items-center justify-center transition hover:border-primary hover:shadow-md active:scale-98 disabled:cursor-default disabled:hover:border-light-gray disabled:hover:shadow-none cursor-zoom-in shadow-2xs group"
                              aria-label={selectedEquipment.image_url ? `${selectedEquipment.equipment_name} image preview` : 'No image available'}
                              title={t('equipment.common.click_to_preview_image')}
                           >
                              <img
                                 src={resolveAssetUrl(selectedEquipment.image_url)}
                                 alt={selectedEquipment.equipment_name}
                                 className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                           </button>
                        ) : (
                           <div className="w-full h-44 shrink-0 rounded-2xl border border-light-gray bg-field flex items-center justify-center text-secondary shadow-2xs">
                              <FileText size={36} />
                           </div>
                        )}

                        <div>
                           <h2 className="text-lg font-bold text-primary leading-snug" title={selectedEquipment.equipment_name}>
                              {selectedEquipment.equipment_name}
                           </h2>
                           <div className="flex items-center gap-1.5 text-xs text-secondary font-medium mt-1">
                              <MapPin size={13} className="shrink-0 text-secondary" />
                              <span>{selectedEquipment.lab_name} @ {selectedEquipment.lab_location}</span>
                           </div>
                        </div>

                        {/* Rate & Max Hours Card */}
                        <div className="grid grid-cols-2 gap-3 py-2">
                           <div className="bg-field p-2.5 rounded-lg text-center">
                              <div className="text-xs text-secondary font-semibold">{t('booking.book.rate')}</div>
                              <div className="font-bold text-primary text-sm mt-0.5">
                                 RM {Number(rate || 0).toFixed(2)} / {t('booking.book.hour') || 'Hour'}
                              </div>
                           </div>
                           <div className="bg-field p-2.5 rounded-lg text-center">
                              <div className="text-xs text-secondary font-semibold">{t('equipment.common.max_hours_slot')}</div>
                              <div className="font-bold text-primary text-sm mt-0.5">
                                 {selectedEquipment.max_hours_slot ? `${selectedEquipment.max_hours_slot}h` : t('booking.book.no_limit')}
                              </div>
                           </div>
                        </div>

                        {/* Fixed 10-row Description for Hourly */}
                        <div className="flex flex-col">
                           <h3 className="text-xs text-secondary font-semibold mb-1.5">{t('equipment.common.item_description')}</h3>
                           <div className="thin-scrollbar h-[175px] max-h-[175px] text-xs text-primary font-mono overflow-y-auto bg-field/60 p-3 rounded-xl border border-light-gray leading-relaxed">
                              {selectedEquipment.item_description || t('equipment.common.no_description_available')}
                           </div>
                        </div>
                     </div>
                  )}

                  {selectedEquipment.pic_name && (
                     <div className="mt-4 bg-field p-2.5 rounded-lg text-center">
                        <div className="text-xs text-secondary font-semibold">
                           {t('booking.book.responsible_pic', 'Responsible PIC')}
                        </div>
                        <div className="font-bold text-primary text-xs mt-1 flex items-center justify-center gap-1.5 flex-wrap">
                           <User size={13} className="shrink-0 text-secondary" />
                           <span>{selectedEquipment.pic_name}</span>
                           {selectedEquipment.pic_email && (
                              <span className="font-normal">
                                 ({selectedEquipment.pic_email})
                              </span>
                           )}
                        </div>
                     </div>
                  )}
               </div>

               {/* Right Panel: Calendar Grid */}
               <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-light-gray flex flex-col justify-between min-h-0 h-full">
                  <div className="flex-1 flex flex-col min-h-0 mb-4">
                     {/* Calendar Week Nav */}
                     <div className="relative flex items-center justify-between mb-4 shrink-0 gap-3">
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
                              {weekLabel}
                           </span>
                        </div>

                        <div className="inline-flex items-center h-[34px] rounded-xl bg-primary p-0.5 shadow-2xs text-white">
                           <button
                              type="button"
                              onClick={handlePrevWeek}
                              title={t('common.calendar.prev_week')}
                              aria-label={t('common.calendar.prev_week')}
                              className="flex h-full w-7.5 items-center justify-center rounded-lg text-white hover:bg-selected active:scale-95 cursor-pointer transition font-bold"
                           >
                              <ChevronLeft size={18} className="shrink-0" />
                           </button>
                           <div className="h-4 w-px bg-white/70 my-auto" />
                           <button
                              type="button"
                              onClick={handleNextWeek}
                              title={t('common.calendar.next_week')}
                              aria-label={t('common.calendar.next_week')}
                              className="flex h-full w-7.5 items-center justify-center rounded-lg text-white hover:bg-selected active:scale-95 cursor-pointer transition font-bold"
                           >
                              <ChevronRight size={18} className="shrink-0" />
                           </button>
                        </div>
                     </div>

                     {availabilityError && (
                        <InlineError message={availabilityError} onRetry={loadAvailability} className="mb-3 shrink-0" />
                     )}

                     {/* Calendar Grid */}
                     <div className="border border-light-gray rounded-xl overflow-hidden flex-1 min-h-0 overflow-y-auto thin-scrollbar flex flex-col">
                        {/* Day Headers */}
                        <div className="sticky top-0 z-10 grid grid-cols-6 border-b border-light-gray bg-field text-center font-semibold text-xs text-secondary shrink-0">
                           <div className="py-2 border-r border-light-gray bg-field flex items-center justify-center">
                              <Clock size={16} />
                           </div>
                           {weekDays.map((day, dIdx) => {
                              const isSelected = selectedSlot && selectedSlot.date.toDateString() === day.toDateString();
                              const isToday = new Date().toDateString() === day.toDateString();
                              const dayNum = day.getDate();
                              const dayName = formatWeekday(day);
                              return (
                                 <div
                                    key={dIdx}
                                    className={`py-2 border-r border-light-gray last:border-0 ${isToday ? 'bg-primary/10' : isSelected ? 'bg-primary/5' : 'bg-field'
                                       }`}
                                 >
                                    {isToday ? (
                                       <div className="mx-auto flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold bg-primary text-white shadow-xs">
                                          {dayNum}
                                       </div>
                                    ) : (
                                       <div className="text-xs text-primary font-semibold h-6 flex items-center justify-center">{dayNum}</div>
                                    )}
                                    <div className={`text-xs mt-0.5 ${isToday ? 'text-primary font-bold' : 'text-secondary font-semibold'}`}>
                                       {dayName}
                                    </div>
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
                                    <div className="py-1 bg-field border-r border-light-gray text-secondary font-semibold flex items-center justify-center">
                                       {formatTimeWithAmPm(slotLabel)}
                                    </div>
                                    {weekDays.map((day, dIdx) => {
                                       const isToday = new Date().toDateString() === day.toDateString();
                                       const status = getSlotStatus(day, slotIdx);
                                       const isSelected = selectedSlot &&
                                          selectedSlot.date.toDateString() === day.toDateString() &&
                                          slotIdx >= selectedSlot.startIndex &&
                                          slotIdx < selectedSlot.endIndex;
                                       const isPrevSelected = isOriginalBookingSlot(day, slotIdx);

                                       let cellBg = isToday ? 'bg-primary/[0.03] hover:bg-field cursor-pointer' : 'bg-white hover:bg-field cursor-pointer';
                                       let label = '';
                                       let showWarning = false;

                                       if (isSelected) {
                                          cellBg = 'bg-emerald-100 border border-emerald-400 text-emerald-800 text-xs font-bold cursor-pointer';
                                          label = t('common.calendar.selected');
                                       } else if (isPrevSelected) {
                                          if (status !== 'AVAILABLE') {
                                             cellBg = 'bg-amber-50 border border-amber-300 text-amber-700 font-bold cursor-pointer hover:bg-amber-100/80';
                                             label = `${t('common.calendar.previous_selected')} ⚠️`;
                                             showWarning = true;
                                          } else {
                                             cellBg = 'bg-light-indigo text-indigo font-bold cursor-pointer hover:bg-light-indigo/80';
                                             label = t('common.calendar.previous_selected');
                                          }
                                       } else if (status === 'UNAVAILABLE' || status === 'BOOKED' || status === 'PENDING' || status === 'BLOCKED') {
                                          cellBg = 'bg-slate-50 bg-[repeating-linear-gradient(45deg,_transparent,_transparent_5px,_rgba(148,163,184,0.14)_5px,_rgba(148,163,184,0.14)_10px)] text-slate-400 text-[11px] font-medium cursor-not-allowed';
                                          label = t('common.calendar.unavailable');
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
                              <span className="text-secondary">{t('common.calendar.previous_selected')}</span>
                           </div>
                           <div className="flex items-center gap-1.5">
                              <span className="w-6 h-4 rounded bg-amber-50 border border-amber-300 inline-flex items-center justify-center shrink-0 text-[10px] text-amber-700 font-bold">⚠️</span>
                              <span className="text-secondary">{t('booking.book.previous_selected_unavailable')}</span>
                           </div>
                        </>
                     )}
                     <div className="flex items-center gap-1.5">
                        <span className="w-6 h-4 rounded border border-light-gray bg-white inline-block shrink-0" />
                        <span className="text-secondary">{t('common.calendar.available')}</span>
                     </div>
                     <div className="flex items-center gap-1.5">
                        <span className="w-6 h-4 rounded border border-slate-200 bg-slate-50 bg-[repeating-linear-gradient(45deg,_transparent,_transparent_3px,_rgba(148,163,184,0.18)_3px,_rgba(148,163,184,0.18)_6px)] inline-block shrink-0" />
                        <span className="text-secondary">{t('common.calendar.unavailable')}</span>
                     </div>
                     <div className="flex items-center gap-1.5">
                        <span className="w-6 h-4 rounded border border-emerald-400 bg-emerald-100 inline-block shrink-0" />
                        <span className="text-secondary">{t('common.calendar.selected')}</span>
                     </div>
                  </div>

                  {/* Selected Slot Action Bar */}
                  <div className="mt-4 bg-primary rounded-xl px-5 py-3 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 shadow-xs">
                     <div className="flex items-center gap-4">
                        <div className="p-2.5 bg-selected rounded-xl flex items-center justify-center">
                           <Calendar size={22} />
                        </div>
                        <div>
                           <div className="text-xs text-light-gray font-medium">{t('booking.book.selected_schedule')}</div>
                           {selectedSlot ? (
                              <div className="font-bold text-yellow text-sm mt-0.5">
                                 {formatDate(selectedSlot.date.toISOString())} @ {getSelectedTimeRangeStr()}
                              </div>
                           ) : (
                              <div className="text-xs font-semibold text-yellow mt-0.5">{t('common.calendar.select_slot_prompt')}</div>
                           )}
                        </div>
                     </div>
                     <button
                        onClick={handleNextToStep2}
                        disabled={!selectedSlot}
                        className={`px-6 py-2.5 rounded-xl font-bold text-sm shadow-xs transition bg-yellow text-primary ${selectedSlot ? 'hover:bg-light-yellow active:scale-95 cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}
                     >
                        {t('common.next')}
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
               title={t('equipment.common.image') || 'Image preview'}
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
               <h1 className="text-3xl font-bold text-primary mb-1">{t('booking.book.step_2_title')}</h1>
               <p className="text-sm text-secondary">{t('booking.book.step_2_desc')}</p>
            </div>
         </div>

         <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
            {/* Left Panel: Summary Info */}
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-light-gray flex flex-col justify-between h-full min-h-0">
               <div className="overflow-y-auto thin-scrollbar pr-1">
                  <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3">
                     {t('booking.book.booking_summary')}
                  </h3>

                  <div className="space-y-4 mt-4">
                     {/* Equipment */}
                     <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                           <Microscope className="h-5 w-5 text-secondary" />
                        </div>
                        <div className="space-y-0.5">
                           <span className="block text-xs text-secondary font-semibold">{t('equipment.common.equipment')}</span>
                           <span className="text-sm font-bold text-primary block">{selectedEquipment.equipment_name}</span>
                        </div>
                     </div>

                     {/* Lab & Location */}
                     <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                           <MapPin className="h-5 w-5 text-secondary" />
                        </div>
                        <div className="space-y-0.5">
                           <span className="block text-xs text-secondary font-semibold">{t('booking.common.lab_and_location', 'Lab & Location')}</span>
                           <span className="text-sm font-bold text-primary block">
                              {selectedEquipment.lab_name || 'N/A'}
                              {selectedEquipment.lab_location ? ` @ ${selectedEquipment.lab_location}` : ''}
                           </span>
                        </div>
                     </div>

                     {/* Session Date */}
                     <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                           <Calendar className="h-5 w-5 text-secondary" />
                        </div>
                        <div className="space-y-0.5">
                           <span className="block text-xs text-secondary font-semibold">{t('booking.common.session_date', 'Session Date')}</span>
                           <span className="text-sm font-bold text-primary block">{formatDate(selectedSlot!.date.toISOString())}</span>
                        </div>
                     </div>

                     {/* Session Time */}
                     <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                           <Clock className="h-5 w-5 text-secondary" />
                        </div>
                        <div className="space-y-0.5">
                           <span className="block text-xs text-secondary font-semibold">{t('booking.common.session_time', 'Session Time')}</span>
                           <span className="text-sm font-bold text-primary block">{getSelectedTimeRangeStr()}</span>
                        </div>
                     </div>

                     {/* Rate */}
                     <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                           <DollarSign className="h-5 w-5 text-secondary" />
                        </div>
                        <div className="space-y-0.5">
                           <span className="block text-xs text-secondary font-semibold">{t('booking.book.rate')}</span>
                           <span className="text-sm font-bold text-primary block">
                              RM {getRate().toFixed(2)} / {isSampleType ? (t('booking.common.sample') || 'Sample') : (t('booking.book.hour') || 'Hour')}
                           </span>
                        </div>
                     </div>

                     {/* Number of Samples || Duration */}
                     {isSampleType ? (
                        <div className="flex items-start gap-3">
                           <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                              <TestTubeDiagonal className="h-5 w-5 text-secondary" />
                           </div>
                           <div className="space-y-0.5">
                              <span className="block text-xs text-secondary font-semibold">{t('booking.common.num_samples', 'Number of Samples')}</span>
                              <span className="text-sm font-bold text-primary block">{effectiveNumSamples}</span>
                           </div>
                        </div>
                     ) : (
                        <div className="flex items-start gap-3">
                           <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                              <Timer className="h-5 w-5 text-secondary" />
                           </div>
                           <div className="space-y-0.5">
                              <span className="block text-xs text-secondary font-semibold">{t('booking.common.duration', 'Duration')}</span>
                              <span className="text-sm font-bold text-primary block">
                                 {getSelectedHours()} {getSelectedHours() === 1 ? (t('booking.book.hour') || 'Hour') : (t('common.hours') || 'Hours')}
                              </span>
                           </div>
                        </div>
                     )}
                  </div>
               </div>

               <div className="border-t border-light-gray pt-4 mt-6 shrink-0">
                  <div>
                     <div className="text-xs text-secondary font-semibold">{t('booking.book.total_amount')}</div>
                     <div className="text-2xl font-bold text-primary mt-0.5">RM {totalCost.toFixed(2)}</div>
                  </div>
               </div>
            </div>

            {/* Right Panel: Form */}
            <div className="lg:col-span-2 bg-white rounded-2xl p-5 shadow-sm border border-light-gray h-full min-h-0">
               <form onSubmit={handleBookNowSubmit} className="space-y-4 h-full flex flex-col justify-between min-h-0">
                  <div className="space-y-4 flex-1 overflow-y-auto pr-1 thin-scrollbar">
                     {formError && (
                        <div className="bg-red/10 text-red text-xs font-semibold p-3 rounded-xl">
                           {formError}
                        </div>
                     )}

                     {/* Research Title */}
                     <div className="space-y-2">
                        <label className="block text-xs text-secondary font-semibold">
                           {t('common.research_project_title')} <span className="text-red">*</span>
                        </label>
                        <input
                           required
                           type="text"
                           value={projectTitle}
                           onChange={(e) => setProjectTitle(e.target.value)}
                           placeholder={t('credit.overview.research_title_placeholder')}
                           className="w-full rounded-lg border border-light-gray bg-white px-4 py-2.5 text-sm text-primary focus:border-primary focus:outline-none transition font-medium"
                        />
                     </div>

                     {/* Supervisor (if internal) */}
                     {isInternal && (
                        <div className="space-y-2">
                           <label className="block text-xs text-secondary font-semibold">
                              {t('common.supervisor_pi', 'Supervisor / Principal Investigator (PI)')} <span className="text-red">*</span>
                           </label>

                           {selectedSupervisor ? (
                              /* Confirmed Supervisor Card */
                              <div className="p-4 rounded-xl border border-light-green bg-light-green/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in duration-150">
                                 <div className="flex items-center gap-3 min-w-0">
                                    <div className="h-10 w-10 rounded-full bg-light-green text-green flex items-center justify-center shrink-0 border border-green/20">
                                       <CheckCircle2 size={20} className="text-green" />
                                    </div>
                                    <div className="min-w-0">
                                       <div className="text-sm font-bold text-primary truncate">
                                          {selectedSupervisor.full_name}
                                       </div>
                                       <div className="text-xs text-secondary truncate mt-0.5 font-medium">
                                          {selectedSupervisor.faculty_name}
                                          {selectedSupervisor.department_name ? ` (${selectedSupervisor.department_name})` : ''}
                                       </div>
                                       <div className="text-xs font-mono text-primary/80 mt-0.5">
                                          {selectedSupervisor.email}
                                       </div>
                                    </div>
                                 </div>
                                 <button
                                    type="button"
                                    onClick={handleClearSupervisor}
                                    className="text-xs font-bold text-secondary hover:text-red hover:bg-light-red/30 px-3 py-1.5 rounded-lg border border-light-gray transition cursor-pointer shrink-0"
                                 >
                                    {t('common.change', 'Change')}
                                 </button>
                              </div>
                           ) : (
                              /* Search Input & Dropdown */
                              <div ref={supervisorDropdownRef} className="relative">
                                 <div className="relative">
                                    <Search
                                       size={16}
                                       className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                                    />
                                    <input
                                       type="text"
                                       value={supervisorSearchQuery}
                                       onChange={(e) => {
                                          setSupervisorSearchQuery(e.target.value);
                                       }}
                                       onFocus={() => {
                                          setIsSupervisorDropdownOpen(true);
                                       }}
                                       placeholder={t(
                                          'common.search_supervisor_placeholder',
                                          'Search supervisor by name or email (e.g. Ahmad or ahmad@um.edu.my)...'
                                       )}
                                       className="w-full rounded-lg border border-light-gray bg-white pl-9 pr-4 py-2.5 text-primary text-sm focus:border-primary focus:outline-none transition font-medium placeholder:text-secondary/60"
                                    />
                                 </div>

                                 {staffError && (
                                    <InlineError
                                       message={staffError}
                                       onRetry={() => {
                                          setStaffError(null);
                                          setStaffReloadKey((k) => k + 1);
                                       }}
                                       className="mt-2"
                                    />
                                 )}

                                 {/* Dropdown Results */}
                                 {isSupervisorDropdownOpen && !staffError && (
                                    <div className="absolute z-20 mt-1.5 w-full bg-white rounded-xl border border-light-gray shadow-xl max-h-56 overflow-y-auto divide-y divide-light-gray">
                                       {sortAndFilterStaff(
                                          allStaffList,
                                          supervisorSearchQuery,
                                          profile?.faculty ?? undefined,
                                          profile?.department ?? undefined
                                       )
                                          .slice(0, 50)
                                          .map((staff, idx) => (
                                             <button
                                                key={`${staff.email}-${idx}`}
                                                type="button"
                                                onClick={() => handleSelectSupervisor(staff)}
                                                className="w-full text-left p-2.5 hover:bg-slate-50 transition flex items-center justify-between gap-3 group cursor-pointer"
                                             >
                                                <div className="min-w-0 flex-1">
                                                   <div className="text-sm font-bold text-primary group-hover:text-selected transition-colors">
                                                      {staff.full_name}
                                                   </div>
                                                   <div className="text-xs text-secondary">
                                                      {staff.faculty_name}
                                                      {staff.department_name ? ` • ${staff.department_name}` : ''}
                                                   </div>
                                                   <div className="text-xs font-mono text-primary/70">
                                                      {staff.email}
                                                   </div>
                                                </div>
                                                <span className="text-xs font-semibold text-primary group-hover:text-selected opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                                   {t('common.select', 'Select')} &rarr;
                                                </span>
                                             </button>
                                          ))}
                                       {sortAndFilterStaff(
                                          allStaffList,
                                          supervisorSearchQuery,
                                          profile?.faculty ?? undefined,
                                          profile?.department ?? undefined
                                       ).length === 0 && (
                                             <div className="p-4 text-center text-xs text-secondary font-medium">
                                                {t('common.no_matching_people_found', 'No matching people found')}
                                             </div>
                                          )}
                                    </div>
                                 )}
                              </div>
                           )}
                        </div>
                     )}

                     {/* Supporting Document */}
                     <div className="space-y-2">
                        <label className="block text-xs text-secondary font-semibold">
                           {t('booking.book.supporting_document_opt')}
                        </label>
                        {supportingDocs.length > 0 ? (
                           <div className="space-y-2">
                              <div className="space-y-1.5">
                                 {supportingDocs.map((doc, idx) => (
                                    <div
                                       key={`${doc.name}-${idx}`}
                                       className="flex items-center justify-between gap-2 rounded-xl border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-3 py-2 text-xs text-primary transition shadow-2xs"
                                    >
                                       <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                                          <Paperclip size={13} className="shrink-0 text-primary" />
                                          <button
                                             type="button"
                                             onClick={() => handleOpenInNewTab(doc)}
                                             className="font-medium truncate hover:underline hover:text-selected text-xs text-left block min-w-0 flex-1 cursor-pointer text-primary"
                                             title={doc.name}
                                          >
                                             {doc.name}
                                          </button>
                                       </div>
                                       <div className="flex items-center gap-1 shrink-0">
                                          <button
                                             type="button"
                                             onClick={() => handleOpenInNewTab(doc)}
                                             className="text-secondary/70 hover:text-primary transition p-1 rounded hover:bg-light-gray/60 cursor-pointer"
                                             title={t('common.open_file_new_tab', 'Open file in new tab')}
                                          >
                                             <ExternalLink size={13} />
                                          </button>
                                          <button
                                             type="button"
                                             onClick={() => setSupportingDocs((prev) => prev.filter((_, i) => i !== idx))}
                                             className="text-secondary/70 hover:text-red transition p-1 rounded hover:bg-light-red/30 cursor-pointer ml-1"
                                             title={t('common.remove_file', 'Remove file')}
                                          >
                                             <X size={13} />
                                          </button>
                                       </div>
                                    </div>
                                 ))}
                              </div>

                              {supportingDocs.length < 5 && (
                                 <div className="relative border border-dashed border-light-gray hover:border-primary rounded-xl px-3 py-2 flex items-center justify-center gap-2 transition bg-slate-50/50 hover:bg-slate-50 cursor-pointer group">
                                    <Plus size={14} className="text-secondary group-hover:text-primary transition-colors shrink-0" />
                                    <span className="text-xs font-semibold text-secondary group-hover:text-primary transition-colors">
                                       {t('booking.book.add_more_files', 'Add more documents')}
                                    </span>
                                    <input
                                       type="file"
                                       multiple
                                       className="absolute inset-0 opacity-0 cursor-pointer"
                                       onChange={(e) => {
                                          if (e.target.files && e.target.files.length > 0) {
                                             const newFiles = Array.from(e.target.files);
                                             setSupportingDocs((prev) => [...prev, ...newFiles].slice(0, 5));
                                             e.target.value = '';
                                          }
                                       }}
                                    />
                                 </div>
                              )}
                           </div>
                        ) : (
                           <div className="border-2 border-dashed border-light-gray rounded-xl px-4 py-5 flex items-center justify-center gap-2.5 hover:border-primary transition relative bg-slate-50/50 cursor-pointer group">
                              <FileUp size={20} className="text-secondary group-hover:text-primary transition-colors shrink-0" />
                              <span className="text-sm font-semibold text-secondary group-hover:text-primary transition-colors truncate">
                                 {t('common.select_or_drop_file', 'Select or drop file here')}
                              </span>
                              <input
                                 type="file"
                                 multiple
                                 className="absolute inset-0 opacity-0 cursor-pointer"
                                 onChange={(e) => {
                                    if (e.target.files && e.target.files.length > 0) {
                                       const newFiles = Array.from(e.target.files);
                                       setSupportingDocs((prev) => [...prev, ...newFiles].slice(0, 5));
                                       e.target.value = '';
                                    }
                                 }}
                              />
                           </div>
                        )}
                     </div>

                     {/* Payment Method */}
                     <div className="space-y-2">
                        <label className="block text-xs text-secondary font-semibold">
                           {t('booking.common.payment_method')} <span className="text-red">*</span>
                        </label>

                        {/* Interactive Method Selection Cards */}
                        <div className={`grid gap-3 ${isInternal ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                           {isInternal && (
                              <label
                                 className={`flex items-center justify-between p-3 rounded-xl border text-left transition select-none ${!isCreditSufficient
                                    ? 'opacity-60 cursor-not-allowed bg-slate-50 border-light-gray text-secondary'
                                    : bookingMethod === 'CREDIT'
                                       ? 'cursor-pointer bg-primary/5 border-primary text-primary active:scale-[0.99]'
                                       : 'cursor-pointer bg-white border-light-gray text-secondary hover:border-primary/40 hover:text-primary active:scale-[0.99]'
                                    }`}
                              >
                                 <div className="flex items-center gap-2.5 min-w-0">
                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${bookingMethod === 'CREDIT' ? 'bg-primary text-white' : 'bg-field text-secondary'
                                       }`}>
                                       <CreditCard size={16} />
                                    </div>
                                    <div className="flex items-center gap-2 min-w-0">
                                       <span className="text-xs font-bold text-primary truncate">
                                          {t('common.credit')}
                                       </span>
                                       {!isCreditSufficient && (
                                          <span className="inline-flex items-center justify-center font-bold px-2 py-0.5 leading-none rounded-full text-xs border whitespace-nowrap bg-light-red text-red border-red/20 shrink-0">
                                             {t('booking.book.insufficient')}
                                          </span>
                                       )}
                                    </div>
                                 </div>
                                 <input
                                    type="radio"
                                    name="bookingMethod"
                                    value="CREDIT"
                                    checked={bookingMethod === 'CREDIT'}
                                    disabled={!isCreditSufficient}
                                    onChange={() => setBookingMethod('CREDIT')}
                                    className="h-4 w-4 accent-primary cursor-pointer disabled:cursor-not-allowed shrink-0 ml-2"
                                 />
                              </label>
                           )}

                           <label
                              className={`flex items-center justify-between p-3 rounded-xl border text-left transition select-none cursor-pointer ${bookingMethod === 'PAYMENT_PROOF'
                                 ? 'bg-primary/5 border-primary text-primary active:scale-[0.99]'
                                 : 'bg-white border-light-gray text-secondary hover:border-primary/40 hover:text-primary active:scale-[0.99]'
                                 }`}
                           >
                              <div className="flex items-center gap-2.5 min-w-0">
                                 <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${bookingMethod === 'PAYMENT_PROOF' ? 'bg-primary text-white' : 'bg-field text-secondary'
                                    }`}>
                                    <Receipt size={16} />
                                 </div>
                                 <span className="text-xs font-bold text-primary truncate">
                                    {t('booking.book.upload_payment_receipt')}
                                 </span>
                              </div>
                              <input
                                 type="radio"
                                 name="bookingMethod"
                                 value="PAYMENT_PROOF"
                                 checked={bookingMethod === 'PAYMENT_PROOF'}
                                 onChange={() => setBookingMethod('PAYMENT_PROOF')}
                                 className="h-4 w-4 accent-primary cursor-pointer shrink-0 ml-2"
                              />
                           </label>
                        </div>

                        {/* Contextual Credit Balance Card */}
                        {bookingMethod === 'CREDIT' && isInternal && credits && (
                           <div
                              className={`p-3 rounded-xl border mt-3.5 space-y-2 animate-in fade-in duration-150 ${isCreditSufficient
                                 ? 'bg-light-green/15 border-light-green/50'
                                 : 'bg-light-red/15 border-light-red/40'
                                 }`}
                           >
                              <div className="flex justify-between items-center">
                                 <span className="text-xs text-secondary font-semibold">
                                    {t('booking.book.credit_balance_label', 'Credit Balance')}
                                 </span>
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-3 py-1 leading-none rounded-full text-xs border whitespace-nowrap ${isCreditSufficient
                                       ? 'bg-light-green text-green border border-green/20'
                                       : 'bg-light-red text-red border border-red/20'
                                       }`}
                                 >
                                    {t(isCreditSufficient ? 'booking.book.sufficient' : 'booking.book.insufficient')}
                                 </span>
                              </div>

                              <div className="flex justify-between items-baseline">
                                 <div>
                                    <span className="text-base font-bold text-primary">
                                       RM {availableCredit.toFixed(2)}
                                    </span>
                                    <span className="text-xs text-secondary font-medium ml-1.5">
                                       {t('booking.book.available_lower', 'available')}
                                    </span>
                                 </div>
                                 {pendingHold > 0 && (
                                    <span className="text-xs text-secondary font-medium">
                                       RM {pendingHold.toFixed(2)} {t('booking.book.on_hold', 'on hold')}
                                    </span>
                                 )}
                              </div>

                              <div className="w-full bg-slate-200/70 rounded-full h-1.5 overflow-hidden flex">
                                 {availableCredit > 0 && (
                                    <div
                                       className="h-full bg-green rounded-full transition-all duration-300"
                                       style={{ width: `${Math.min((availableCredit / (credits.credit_balance || 1)) * 100, 100)}%` }}
                                    />
                                 )}
                                 {pendingHold > 0 && (
                                    <div
                                       className="h-full bg-amber-400 rounded-full transition-all duration-300"
                                       style={{ width: `${Math.min((pendingHold / (credits.credit_balance || 1)) * 100, 100 - (availableCredit / (credits.credit_balance || 1)) * 100)}%` }}
                                    />
                                 )}
                              </div>

                              {pendingHold > 0 && (
                                 <div className="pt-2 border-t border-light-gray/60 flex items-center gap-1.5 text-xs text-amber-900">
                                    <CircleAlert size={13} className="text-amber-600 shrink-0" />
                                    <span>{t('booking.book.credit_on_hold_notice', 'RM {{amount}} is currently on hold for your pending booking(s).', { amount: pendingHold.toFixed(2) })}</span>
                                 </div>
                              )}
                           </div>
                        )}
                     </div>

                     {bookingMethod === 'PAYMENT_PROOF' && (
                        <div className="space-y-2">
                           <label className="block text-xs text-secondary font-semibold">
                              {t('booking.common.payment_proof')} <span className="text-red">*</span>
                           </label>
                           {paymentProof ? (
                              <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-3 py-2.5 text-xs text-primary transition shadow-2xs">
                                 <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                                    <Paperclip size={13} className="shrink-0 text-primary" />
                                    <button
                                       type="button"
                                       onClick={() => handleOpenInNewTab(paymentProof)}
                                       className="font-medium truncate hover:underline hover:text-selected text-xs text-left block min-w-0 flex-1 cursor-pointer text-primary"
                                       title={paymentProof.name}
                                    >
                                       {paymentProof.name}
                                    </button>
                                 </div>
                                 <div className="flex items-center gap-1 shrink-0">
                                    <button
                                       type="button"
                                       onClick={() => handleOpenInNewTab(paymentProof)}
                                       className="text-secondary/70 hover:text-primary transition p-1 rounded hover:bg-light-gray/60 cursor-pointer"
                                       title={t('common.open_file_new_tab', 'Open file in new tab')}
                                    >
                                       <ExternalLink size={13} />
                                    </button>
                                    <button
                                       type="button"
                                       onClick={() => setPaymentProof(null)}
                                       className="text-secondary/70 hover:text-red transition p-1 rounded hover:bg-light-red/30 cursor-pointer ml-1"
                                       title={t('common.remove_file', 'Remove file')}
                                    >
                                       <X size={13} />
                                    </button>
                                 </div>
                              </div>
                           ) : (
                              <div className="border-2 border-dashed border-light-gray rounded-xl px-4 py-5 flex items-center justify-center gap-2.5 hover:border-primary transition relative bg-slate-50/50 cursor-pointer group">
                                 <FileUp size={20} className="text-secondary group-hover:text-primary transition-colors shrink-0" />
                                 <span className="text-sm font-semibold text-secondary group-hover:text-primary transition-colors truncate">
                                    {t('common.select_or_drop_file', 'Select or drop file here')}
                                 </span>
                                 <input
                                    type="file"
                                    required
                                    className="absolute inset-0 opacity-0 cursor-pointer"
                                    onChange={(e) => {
                                       if (e.target.files && e.target.files.length > 0) {
                                          setPaymentProof(e.target.files[0]);
                                       }
                                    }}
                                 />
                              </div>
                           )}
                        </div>
                     )}

                     {/* Terms Checkbox */}
                     <div className="pt-2">
                        <label className="flex items-start gap-2.5 cursor-pointer select-none">
                           <input
                              required
                              type="checkbox"
                              id="agree-terms"
                              checked={agreedTerms}
                              onChange={(e) => setAgreedTerms(e.target.checked)}
                              className="mt-0.5 h-4 w-4 rounded border-light-gray text-primary focus:ring-primary cursor-pointer"
                           />
                           <span className="text-xs text-secondary font-medium leading-relaxed">
                              {t('common.declaration_confirm_text', 'I hereby confirm that all information provided is true and correct.')} <span className="text-red font-bold">*</span>
                           </span>
                        </label>
                     </div>
                  </div>

                  {/* Form Actions */}
                  <div className="flex gap-3 border-t border-light-gray pt-4 shrink-0">
                     <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="flex-1 py-3 border border-light-gray text-secondary hover:text-primary hover:bg-slate-50 font-bold rounded-xl text-sm transition cursor-pointer active:scale-95"
                     >
                        {t('booking.book.back')}
                     </button>
                     <button
                        type="submit"
                        disabled={submitting}
                        className="flex-1 py-3 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition cursor-pointer text-sm disabled:opacity-50 active:scale-95"
                     >
                        {submitting ? t('common.submitting') : t('booking.common.book_now')}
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