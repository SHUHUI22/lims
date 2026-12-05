import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getToken } from '../services/auth.storage';
import { getCheckInStatus, checkInEquipment } from '../services/booking';
import { QrCode, CheckCircle, XCircle, Loader2, ArrowRight, AlertCircle, LogIn } from 'lucide-react';
import AuthLayout from '../components/layouts/AuthLayout';
import { getApiErrorMessage } from '../utils/apiMessage';

type CheckInState =
   | 'LOADING'
   | 'NOT_AUTHENTICATED'
   | 'VALID_BOOKING'
   | 'ALREADY_CHECKED_IN'
   | 'NO_ACTIVE_BOOKING'
   | 'SUCCESS'
   | 'ERROR'
   | 'INVALID_QR';

export default function ScanCheckIn() {
   const { t, i18n } = useTranslation();
   const { equipmentId } = useParams<{ equipmentId: string }>();
   const navigate = useNavigate();
   const [searchParams] = useSearchParams();
   
   const urlToken = searchParams.get('token');
   if (urlToken) {
      localStorage.setItem('pending_check_in_token', urlToken);
   }
   const tokenParam = urlToken || localStorage.getItem('pending_check_in_token') || undefined;

   const [checkInState, setCheckInState] = useState<CheckInState>('LOADING');
   const [equipment, setEquipment] = useState<any>(null);
   const [booking, setBooking] = useState<any>(null);
   const [log, setLog] = useState<any>(null);
   const [checkingIn, setCheckingIn] = useState(false);
   const [errorMessage, setErrorMessage] = useState('');
   const [currentTime, setCurrentTime] = useState(new Date());

   // Ticking clock for Current Time display
   useEffect(() => {
      const timer = setInterval(() => {
         setCurrentTime(new Date());
      }, 1000);
      return () => clearInterval(timer);
   }, []);

   useEffect(() => {
      const token = getToken();
      if (!token) {
         setCheckInState('NOT_AUTHENTICATED');
         if (equipmentId) {
            localStorage.setItem('pending_check_in_equipment_id', equipmentId);
            if (urlToken) {
               localStorage.setItem('pending_check_in_token', urlToken);
            }
         }
         return;
      }
      fetchCheckInEligibility();
   }, [equipmentId]);

   const fetchCheckInEligibility = async () => {
      if (!equipmentId) return;
      setCheckInState('LOADING');
      try {
         const res = await getCheckInStatus(equipmentId, tokenParam);
         const { status, equipment: eqData, booking: bkData, log: logData } = res.data;
         
         setEquipment(eqData);
         setBooking(bkData);
         setLog(logData);

         if (status === 'VALID_BOOKING') {
            setCheckInState('VALID_BOOKING');
         } else if (status === 'ALREADY_CHECKED_IN') {
            setCheckInState('ALREADY_CHECKED_IN');
         } else {
            setCheckInState('NO_ACTIVE_BOOKING');
         }
      } catch (err: any) {
         console.error('Failed to load check-in status:', err);
         const errCode = err.response?.data?.code;
         if (errCode === 'invalid_qr_code') {
            setCheckInState('INVALID_QR');
         } else {
            setErrorMessage(getApiErrorMessage(t, err, 'booking.checkin.checkin_load_failed'));
            setCheckInState('ERROR');
         }
      }
   };

   const handleCheckIn = async () => {
      if (!equipmentId) return;
      setCheckingIn(true);
      setErrorMessage('');
      try {
         const res = await checkInEquipment(equipmentId, tokenParam);
         if (res.data.code === 'check_in_success') {
            setLog(res.data.log);
            setBooking(res.data.booking);
            setCheckInState('SUCCESS');
            localStorage.removeItem('pending_check_in_token');
         } else {
            setCheckInState('ERROR');
            setErrorMessage(getApiErrorMessage(t, res, 'booking.checkin.checkin_failed_try_again'));
         }
      } catch (err: any) {
         const errCode = err.response?.data?.code;
         if (errCode === 'invalid_qr_code') {
            setCheckInState('INVALID_QR');
         } else {
            setCheckInState('ERROR');
            setErrorMessage(getApiErrorMessage(t, err, 'booking.checkin.checkin_failed_try_again'));
         }
      } finally {
         setCheckingIn(false);
      }
   };

   const handleGoToLogin = () => {
      navigate('/login');
   };

   const handleCancel = () => {
      localStorage.removeItem('pending_check_in_equipment_id');
      localStorage.removeItem('pending_check_in_token');
      navigate('/dashboard');
   };

   // Formatting helpers
   const formatDate = (dateStr: string | Date | undefined) => {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      const isBm = i18n.language === 'bm' || i18n.language?.startsWith('ms');
      return d.toLocaleDateString(isBm ? 'ms-MY' : 'en-GB', {
         day: 'numeric',
         month: 'long',
         year: 'numeric',
      });
   };

   const formatTime = (dateStr: string | Date | undefined) => {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      return d.toLocaleTimeString('en-US', {
         hour: '2-digit',
         minute: '2-digit',
         hour12: true,
      });
   };

   const formatDateTime = (dateStr: string | Date | undefined) => {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      return `${formatDate(d)}, ${formatTime(d)}`;
   };

   const formatDuration = (start: string | Date | undefined, end: string | Date | undefined) => {
      if (!start || !end) return '';
      const startMs = new Date(start).getTime();
      const endMs = new Date(end).getTime();
      const hours = (endMs - startMs) / (1000 * 60 * 60);
      if (hours === 1) return '1 hour';
      return `${hours % 1 === 0 ? hours.toFixed(0) : hours.toFixed(1)} hours`;
   };

   const showHeaderBanner = checkInState === 'VALID_BOOKING' || checkInState === 'NOT_AUTHENTICATED';

   return (
      <AuthLayout>
         {showHeaderBanner && (
            <div className="bg-primary p-8 text-center text-white relative">
               <div className="mx-auto w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center mb-4 backdrop-blur-md animate-[pulse_2s_infinite]">
                  <QrCode size={32} className="text-yellow" />
               </div>
               <h1 className="text-2xl font-black tracking-tight">{t('booking.checkin.confirm_attendance') || 'Confirm Attendance'}</h1>
               <p className="text-xs text-light-gray mt-1">{t('booking.checkin.qr_attendance_logging') || 'Log your session usage and verify attendance'}</p>
            </div>
         )}

         <div className="p-8">
            {checkInState === 'LOADING' && (
               <div className="flex flex-col items-center justify-center py-12">
                  <Loader2 className="animate-spin text-primary mb-4" size={40} />
                  <p className="text-sm font-semibold text-secondary">{t('common.loading_details') || 'Loading details...'}</p>
               </div>
            )}

            {checkInState === 'NOT_AUTHENTICATED' && (
               <div className="text-center py-6">
                  <div className="w-16 h-16 bg-yellow/10 rounded-full flex items-center justify-center mx-auto mb-4">
                     <LogIn size={28} className="text-yellow" />
                  </div>
                  <h2 className="text-xl font-bold text-primary mb-2">{t('booking.checkin.login_required') || 'Authentication Required'}</h2>
                  <p className="text-sm text-secondary mb-6 leading-relaxed">
                     {t('booking.checkin.login_required_checkin_msg') || 'Please log in to your account first so the system can verify your booking and record your attendance.'}
                  </p>
                  <button
                     onClick={handleGoToLogin}
                     className="w-full inline-flex items-center justify-center gap-2 bg-primary text-white font-bold py-3 px-6 rounded-xl hover:bg-selected active:scale-95 transition-all cursor-pointer shadow-md shadow-primary/20"
                  >
                     <span>{t('booking.checkin.go_to_login') || 'Proceed to Login'}</span>
                     <ArrowRight size={16} />
                  </button>
               </div>
            )}

            {checkInState === 'VALID_BOOKING' && (
               <div>
                  <div className="bg-field rounded-2xl p-5 border border-light-gray mb-6 space-y-4">
                     <div>
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('equipment.common.equipment') || 'Equipment'}</div>
                        <div className="font-extrabold text-lg text-primary">{equipment?.equipment_name}</div>
                        {equipment?.lab_name && (
                           <div className="text-xs text-secondary font-semibold mt-0.5">
                              {equipment.lab_name} &bull; {equipment.lab_location}
                           </div>
                        )}
                     </div>

                     <div className="pt-3 border-t border-light-gray">
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('booking.checkin.booking_date_time') || 'Booking Date & Time'}</div>
                        <div className="font-extrabold text-md text-primary">{formatDate(booking?.start_time)}</div>
                        <div className="text-sm font-semibold text-secondary mt-0.5">
                           {formatTime(booking?.start_time)} - {formatTime(booking?.end_time)}
                        </div>
                     </div>
                  </div>

                  <button
                     onClick={handleCheckIn}
                     disabled={checkingIn}
                     className="w-full inline-flex items-center justify-center gap-2 bg-primary text-white font-bold py-3.5 px-6 rounded-xl hover:bg-selected disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer shadow-md shadow-primary/20"
                  >
                     {checkingIn ? (
                        <>
                           <Loader2 size={18} className="animate-spin" />
                           <span>{t('booking.checkin.checking_in') || 'Verifying...'}</span>
                        </>
                     ) : (
                        <span>{t('booking.checkin.confirm_checkin') || 'Confirm Check-In'}</span>
                     )}
                  </button>
                  
                  <button
                     onClick={handleCancel}
                     className="w-full text-center text-xs text-secondary font-bold mt-4 hover:text-primary transition cursor-pointer"
                  >
                     {t('booking.checkin.cancel_go_dashboard') || 'Cancel & Go to Dashboard'}
                  </button>
               </div>
            )}

            {checkInState === 'SUCCESS' && (
               <div className="text-center py-4">
                  <div className="w-16 h-16 bg-green/10 rounded-full flex items-center justify-center mx-auto mb-4 animate-[bounce_1s_ease-out]">
                     <CheckCircle size={36} className="text-green" />
                  </div>
                  <h2 className="text-2xl font-black text-green mb-1">{t('booking.checkin.checkin_success_title') || 'Check-In Successful!'}</h2>
                  <p className="text-sm text-secondary font-medium leading-relaxed mb-6">
                     {t('booking.checkin.checkin_recorded') || 'Your attendance has been recorded.'}
                  </p>

                  <div className="bg-field rounded-2xl p-5 border border-light-gray mb-6 text-left space-y-4">
                     <div>
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('equipment.common.equipment') || 'Equipment'}</div>
                        <div className="font-extrabold text-md text-primary">{equipment?.equipment_name || booking?.equipment_name}</div>
                        {equipment?.lab_name && (
                           <div className="text-xs text-secondary font-semibold mt-0.5">
                              {equipment.lab_name} &bull; {equipment.lab_location}
                           </div>
                        )}
                     </div>

                     <div className="pt-3 border-t border-light-gray">
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('booking.common.checked_in_at') || 'Checked In At'}</div>
                        <div className="font-extrabold text-md text-primary">{formatDateTime(log?.actual_check_in_at || new Date())}</div>
                     </div>

                     <div className="pt-3 border-t border-light-gray">
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('booking.checkin.booking_date_time') || 'Booking Date & Time'}</div>
                        <div className="font-extrabold text-md text-primary">{formatDate(booking?.start_time)}</div>
                        <div className="text-sm font-semibold text-secondary mt-0.5">
                           {formatTime(booking?.start_time)} - {formatTime(booking?.end_time)}
                        </div>
                     </div>

                     <div className="pt-3 border-t border-light-gray">
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('booking.common.duration') || 'Duration'}</div>
                        <div className="font-extrabold text-md text-primary">{formatDuration(booking?.start_time, booking?.end_time)}</div>
                     </div>
                  </div>

                  <button
                     onClick={() => navigate('/dashboard')}
                     className="w-full bg-primary text-white font-bold py-3 px-6 rounded-xl hover:bg-selected transition-all cursor-pointer shadow-md shadow-primary/20 active:scale-95"
                  >
                     {t('booking.checkin.go_to_dashboard') || 'Go to Dashboard'}
                  </button>
               </div>
            )}

            {checkInState === 'NO_ACTIVE_BOOKING' && (
               <div className="text-center py-4">
                  <div className="w-16 h-16 bg-red-max/10 rounded-full flex items-center justify-center mx-auto mb-4">
                     <XCircle size={36} className="text-red-max" />
                  </div>
                  <h2 className="text-2xl font-black text-red-max mb-1">{t('booking.checkin.checkin_failed') || 'Check-In Failed'}</h2>
                  <p className="text-sm text-secondary font-medium leading-relaxed mb-6">
                     {t('booking.checkin.no_active_booking_msg') || 'You do not have an approved booking for this equipment during the current time slot.'}
                  </p>

                  <div className="bg-field rounded-2xl p-5 border border-light-gray mb-6 text-left space-y-4">
                     <div>
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('booking.checkin.equipments') || 'Equipments'}</div>
                        <div className="font-extrabold text-md text-primary">{equipment?.equipment_name || 'Unknown Equipment'}</div>
                        {equipment?.lab_name && (
                           <div className="text-xs text-secondary font-semibold mt-0.5">
                              {equipment.lab_name} &bull; {equipment.lab_location}
                           </div>
                        )}
                     </div>

                     <div className="pt-3 border-t border-light-gray">
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('booking.checkin.current_time') || 'Current Time'}</div>
                        <div className="font-extrabold text-md text-primary">{formatDateTime(currentTime)}</div>
                     </div>
                  </div>

                  <button
                     onClick={() => navigate('/dashboard')}
                     className="w-full bg-primary text-white font-bold py-3 px-6 rounded-xl hover:bg-selected transition-all cursor-pointer shadow-md shadow-primary/20 active:scale-95"
                  >
                     {t('booking.checkin.go_to_dashboard') || 'Go to Dashboard'}
                  </button>
               </div>
            )}

            {checkInState === 'ALREADY_CHECKED_IN' && (
               <div className="text-center py-4">
                  <div className="w-16 h-16 bg-blue-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                     <AlertCircle size={36} className="text-primary" />
                  </div>
                  <h2 className="text-2xl font-black text-primary mb-1">{t('booking.checkin.already_checked_in_title') || 'Already Checked In'}</h2>
                  <p className="text-sm text-secondary font-medium leading-relaxed mb-6">
                     {t('booking.checkin.already_checked_in_subtitle') || 'You have already checked in for this booking.'}
                  </p>

                  <div className="bg-field rounded-2xl p-5 border border-light-gray mb-6 text-left space-y-4">
                     <div>
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('equipment.common.equipment') || 'Equipment'}</div>
                        <div className="font-extrabold text-md text-primary">{equipment?.equipment_name}</div>
                        {equipment?.lab_name && (
                           <div className="text-xs text-secondary font-semibold mt-0.5">
                              {equipment.lab_name} &bull; {equipment.lab_location}
                           </div>
                        )}
                     </div>

                     <div className="pt-3 border-t border-light-gray">
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('booking.common.checked_in_at') || 'Checked In At'}</div>
                        <div className="font-extrabold text-md text-primary">{formatDateTime(log?.actual_check_in_at)}</div>
                     </div>

                     <div className="pt-3 border-t border-light-gray">
                        <div className="text-xs text-secondary font-bold uppercase tracking-wider mb-1">{t('booking.checkin.booking_date_time') || 'Booking Date & Time'}</div>
                        <div className="font-extrabold text-md text-primary">{formatDate(booking?.start_time)}</div>
                        <div className="text-sm font-semibold text-secondary mt-0.5">
                           {formatTime(booking?.start_time)} - {formatTime(booking?.end_time)}
                        </div>
                     </div>
                  </div>

                  <button
                     onClick={() => navigate('/dashboard')}
                     className="w-full bg-primary text-white font-bold py-3 px-6 rounded-xl hover:bg-selected transition-all cursor-pointer shadow-md shadow-primary/20 active:scale-95"
                  >
                     {t('booking.checkin.go_to_dashboard') || 'Go to Dashboard'}
                  </button>
               </div>
            )}

            {checkInState === 'INVALID_QR' && (
               <div className="text-center py-4">
                  <div className="w-16 h-16 bg-red-max/10 rounded-full flex items-center justify-center mx-auto mb-4">
                     <XCircle size={36} className="text-red-max" />
                  </div>
                  <h2 className="text-2xl font-black text-red-max mb-1">{t('booking.checkin.invalid_qr_code') || 'Invalid QR Code'}</h2>
                  <p className="text-sm text-secondary font-medium leading-relaxed mb-6">
                     {t('booking.checkin.invalid_qr_code_msg') || 'The scanned QR code is outdated or invalid. Please scan the updated QR code printed on the machine.'}
                  </p>

                  <button
                     onClick={handleCancel}
                     className="w-full bg-primary text-white font-bold py-3 px-6 rounded-xl hover:bg-selected transition-all cursor-pointer shadow-md shadow-primary/20 active:scale-95"
                  >
                     {t('booking.checkin.go_to_dashboard') || 'Go to Dashboard'}
                  </button>
               </div>
            )}

            {checkInState === 'ERROR' && (
               <div className="text-center py-6">
                  <div className="w-16 h-16 bg-red-max/10 rounded-full flex items-center justify-center mx-auto mb-4">
                     <XCircle size={36} className="text-red-max" />
                  </div>
                  <h2 className="text-xl font-bold text-red-max mb-2">{t('common.error') || 'Error'}</h2>
                  <p className="text-sm text-secondary mb-6 leading-relaxed">
                     {errorMessage}
                  </p>
                  <button
                     onClick={fetchCheckInEligibility}
                     className="w-full inline-flex items-center justify-center bg-primary text-white font-bold py-3 px-6 rounded-xl hover:bg-selected active:scale-95 transition-all cursor-pointer shadow-md shadow-primary/20"
                  >
                     {t('common.try_again') || 'Retry'}
                  </button>
                  <button
                     onClick={handleCancel}
                     className="w-full text-center text-xs text-secondary font-bold mt-4 hover:text-primary transition"
                  >
                     {t('booking.checkin.go_to_dashboard') || 'Go to Dashboard'}
                  </button>
               </div>
            )}
         </div>
      </AuthLayout>
   );
}
