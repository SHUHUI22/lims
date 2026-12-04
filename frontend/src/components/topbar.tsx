import { User, Bell, Check, Inbox, Trash2, Menu } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import logo from '../assets/logo.png';
import LanguageSwitcher from './LanguageSwitcher';
import { getToken } from '../services/auth.storage';
import {
   getNotifications,
   markNotificationAsRead,
   markAllNotificationsAsRead,
   deleteNotification,
   clearAllNotifications,
} from '../services/notification';
import type { NotificationRow } from '../services/notification';

function translateNotificationMessage(message: string, currentLang: string): string {
   const isBm = currentLang === 'bm' || currentLang === 'ms' || currentLang?.startsWith('ms');
   if (!isBm) return message;

   // 1. Booking application for [Equipment] in [Lab] is awaiting your review.
   const pattern1 = /^Booking application for (.*?) in (.*?) is awaiting your review\.$/;
   if (pattern1.test(message)) {
      return message.replace(pattern1, 'Permohonan tempahan untuk $1 di $2 sedang menunggu semakan anda.');
   }
   const pattern1Old = /^Incoming booking application for (.*?) in (.*?) by (.*)$/;
   if (pattern1Old.test(message)) {
      return message.replace(pattern1Old, 'Permohonan tempahan masuk untuk $1 di $2 oleh $3');
   }

   // 2. Your booking application for [Equipment] has been approved / APPROVED
   const pattern2 = /^Your booking application for (.*?) has been (?:approved|APPROVED)\.?$/;
   if (pattern2.test(message)) {
      return message.replace(pattern2, 'Permohonan tempahan anda untuk $1 telah diluluskan.');
   }

   // 3. Your booking application for [Equipment] has been rejected / REJECTED
   const pattern3 = /^Your booking application for (.*?) has been (?:rejected|REJECTED)\.?$/;
   if (pattern3.test(message)) {
      return message.replace(pattern3, 'Permohonan tempahan anda untuk $1 telah ditolak.');
   }

   // 4. [User] has cancelled their booking for [Equipment] in [Lab]
   const pattern4 = /^(.*?) has cancelled their booking for (.*?) in (.*)$/;
   if (pattern4.test(message)) {
      return message.replace(pattern4, '$1 telah membatalkan tempahan mereka untuk $2 di $3');
   }

   // 5. Result ready notification
   const pattern5 = /^Your laboratory result for Booking (?:Ref|ID): (.*?)… is now available\. Complete the survey to access your result\.$/;
   if (pattern5.test(message)) {
      return message.replace(pattern5, 'Keputusan makmal anda untuk ID Tempahan: $1… kini sedia. Lengkapkan tinjauan untuk mengakses keputusan anda.');
   }

   // 6. Result updated notification
   const pattern6 = /^An updated laboratory result for Booking (?:Ref|ID): (.*?)… is now available\.$/;
   if (pattern6.test(message)) {
      return message.replace(pattern6, 'Keputusan makmal yang dikemas kini untuk ID Tempahan: $1… kini sedia.');
   }

   // 7. Result pending upload notification for PIC / Lab Admin
   const pattern7 = /^The booking session for (.*?) \(Booking ID: (.*?)…\) has been completed and is pending laboratory results upload\.$/;
   if (pattern7.test(message)) {
      return message.replace(pattern7, 'Sesi tempahan untuk $1 (ID Tempahan: $2…) telah selesai dan sedang menunggu muat naik keputusan makmal.');
   }

   return message;
}

export default function Topbar({ onToggleSidebar }: { onToggleSidebar?: () => void }) {
   const navigate = useNavigate();
   const location = useLocation();
   const { t, i18n } = useTranslation();
   const currentLang = i18n.language;

   const [isOpen, setIsOpen] = useState(false);
   const [notifications, setNotifications] = useState<NotificationRow[]>([]);
   const [unreadCount, setUnreadCount] = useState(0);

   const dropdownRef = useRef<HTMLDivElement>(null);
   const buttonRef = useRef<HTMLButtonElement>(null);

   const fetchNotifications = async () => {
      if (!getToken()) return;
      try {
         const response = await getNotifications();
         const list = response.data || [];
         setNotifications(list);
         setUnreadCount(list.filter((n) => !n.is_read).length);
      } catch (error) {
         console.error('Failed to fetch notifications:', error);
      }
   };

   useEffect(() => {
      fetchNotifications();

      const handleRefresh = () => {
         fetchNotifications();
      };
      window.addEventListener('refresh-notifications', handleRefresh);

      const interval = setInterval(() => {
         fetchNotifications();
      }, 15000); // 15 seconds polling

      return () => {
         clearInterval(interval);
         window.removeEventListener('refresh-notifications', handleRefresh);
      };
   }, []);

   useEffect(() => {
      function handleClickOutside(event: MouseEvent) {
         if (
            dropdownRef.current &&
            !dropdownRef.current.contains(event.target as Node) &&
            buttonRef.current &&
            !buttonRef.current.contains(event.target as Node)
         ) {
            setIsOpen(false);
         }
      }
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
         document.removeEventListener('mousedown', handleClickOutside);
      };
   }, []);

   const handleMarkAllAsRead = async () => {
      try {
         await markAllNotificationsAsRead();
         setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
         setUnreadCount(0);
      } catch (error) {
         console.error('Failed to mark all as read:', error);
      }
   };

   const handleMarkAsRead = async (id: string, isAlreadyRead: boolean) => {
      if (isAlreadyRead) return;
      try {
         await markNotificationAsRead(id);
         setNotifications((prev) =>
            prev.map((n) => (n.notification_id === id ? { ...n, is_read: true } : n))
         );
         setUnreadCount((prev) => Math.max(prev - 1, 0));
      } catch (error) {
         console.error('Failed to mark notification as read:', error);
      }
   };

   const handleDeleteNotification = async (id: string) => {
      try {
         await deleteNotification(id);
         const removed = notifications.find((n) => n.notification_id === id);
         setNotifications((prev) => prev.filter((n) => n.notification_id !== id));
         if (removed && !removed.is_read) {
            setUnreadCount((prev) => Math.max(prev - 1, 0));
         }
      } catch (error) {
         console.error('Failed to delete notification:', error);
      }
   };

   const handleClearAll = async () => {
      try {
         await clearAllNotifications();
         setNotifications([]);
         setUnreadCount(0);
      } catch (error) {
         console.error('Failed to clear notifications:', error);
      }
   };

   function formatNotificationTime(dateStr: string): string {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (isNaN(date.getTime())) {
         return '';
      }

      const isBm = currentLang === 'bm' || currentLang === 'ms' || currentLang?.startsWith('ms');

      if (diffMins < 1) {
         return isBm ? 'Baru sahaja' : 'Just now';
      } else if (diffMins < 60) {
         return isBm ? `${diffMins}m yang lalu` : `${diffMins}m ago`;
      } else if (diffHours < 24) {
         return isBm ? `${diffHours}j yang lalu` : `${diffHours}h ago`;
      } else if (diffDays === 1) {
         return isBm ? 'Semalam' : 'Yesterday';
      } else if (diffDays < 7) {
         return isBm ? `${diffDays}h yang lalu` : `${diffDays}d ago`;
      } else {
         return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      }
   }

   return (
      <div className="flex h-17 items-center justify-between border-b border-light-gray bg-white px-4 md:px-8 shadow-sm">
         {/* Logo */}
         <div className="flex items-center gap-3">
            <button
               onClick={onToggleSidebar}
               className="md:hidden p-2 rounded-lg text-primary hover:bg-light-gray/50 transition-colors cursor-pointer flex items-center justify-center shrink-0"
               aria-label={t('common.toggle_menu')}
            >
               <Menu size={22} />
            </button>
            <img src={logo} alt="UM Logo" className="h-25 w-25 object-contain md:h-24 md:w-30" />
         </div>

         {/* Right controls: notification + language switcher + profile icon */}
         <div className="flex items-center gap-3 md:gap-7">
            <LanguageSwitcher />

            {/* Notification Wrapper */}
            <div className="relative">
               {/* Notification icon */}
               <button
                  ref={buttonRef}
                  onClick={() => setIsOpen(!isOpen)}
                  className={`relative flex h-10 w-10 items-center justify-center rounded-full 
                  text-primary transition-all duration-200 active:scale-95 cursor-pointer ${
                     isOpen ? 'bg-light-gray' : 'hover:bg-light-gray'
                  }`}
                  aria-label={t('common.notifications')}
               >
                  <Bell size={20} />
                  {unreadCount > 0 && (
                     <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-red text-[10px] font-bold text-white ring-2 ring-white animate-pulse">
                        {unreadCount}
                     </span>
                  )}
               </button>

               {/* Notifications Dropdown Panel */}
               {isOpen && (
                  <div
                     ref={dropdownRef}
                     className="absolute right-[-60px] sm:right-0 mt-3 w-80 sm:w-96 rounded-xl border border-light-gray bg-white shadow-xl z-50 overflow-hidden animate-dropdown-fade-in origin-top-right"
                  >
                     <div className="flex items-center justify-between border-b border-light-gray px-4 py-3 bg-light-indigo">
                        <span className="font-bold text-primary text-base">{t('common.notifications')}</span>
                        <div className="flex items-center gap-3">
                           {unreadCount > 0 && (
                              <button
                                 onClick={handleMarkAllAsRead}
                                 className="text-xs font-semibold text-selected hover:text-primary transition-colors flex items-center gap-1 cursor-pointer"
                              >
                                 <Check size={14} />
                                 {t('common.mark_all_read')}
                              </button>
                           )}
                           {notifications.length > 0 && (
                              <button
                                 onClick={handleClearAll}
                                 className="text-xs font-semibold text-red hover:text-red-max transition-colors flex items-center gap-1 cursor-pointer"
                              >
                                 <Trash2 size={14} />
                                 {t('common.clear_all')}
                              </button>
                           )}
                        </div>
                     </div>

                     <div className="calendar-scrollbar max-h-[360px] overflow-y-auto bg-white divide-y divide-light-gray">
                        {notifications.length === 0 ? (
                           <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
                              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-light-gray/30 text-secondary mb-3">
                                 <Inbox size={22} />
                              </div>
                              <p className="text-sm font-semibold text-primary">{t('common.no_notifications')}</p>
                              <p className="text-xs text-secondary mt-1">{t('common.caught_up')}</p>
                           </div>
                        ) : (
                           notifications.map((item) => (
                              <div
                                 key={item.notification_id}
                                 onClick={() => handleMarkAsRead(item.notification_id, item.is_read)}
                                 className={`flex items-start gap-3 p-4 transition-all duration-150 cursor-pointer ${
                                    item.is_read
                                       ? 'bg-white hover:bg-light-gray/25'
                                       : 'bg-selected/5 hover:bg-selected/10 border-l-4 border-selected pl-3'
                                 }`}
                              >
                                 {/* Notification status dot */}
                                 <div className="mt-1 flex-shrink-0">
                                    {!item.is_read ? (
                                       <span className="flex h-2 w-2 rounded-full bg-selected shadow-[0_0_8px_rgba(13,71,161,0.6)] animate-pulse" />
                                    ) : (
                                       <span className="flex h-2 w-2 rounded-full bg-secondary/30" />
                                    )}
                                 </div>

                                 <div className="flex-1 min-w-0">
                                    <p className={`text-sm text-left leading-relaxed ${item.is_read ? 'text-secondary font-normal' : 'text-primary font-medium'}`}>
                                       {translateNotificationMessage(item.message, currentLang)}
                                    </p>
                                    <span className="text-[11px] text-secondary mt-1.5 block text-left">
                                       {formatNotificationTime(item.created_at)}
                                    </span>
                                 </div>

                                 <button
                                    onClick={(e) => {
                                       e.stopPropagation();
                                       handleDeleteNotification(item.notification_id);
                                    }}
                                    className="text-secondary hover:text-red p-1 rounded-lg hover:bg-light-gray/50 transition-colors flex-shrink-0 cursor-pointer self-center"
                                    title={t('common.delete')}
                                 >
                                    <Trash2 size={14} />
                                 </button>
                              </div>
                           ))
                        )}
                     </div>
                  </div>
               )}
            </div>

            <div className="w-px h-10 bg-yellow md:h-12" />

            <button
               onClick={() => navigate('/profile')}
               className={`flex h-10 w-10 items-center justify-center rounded-full transition-all duration-200 active:scale-95 cursor-pointer ${
                  location.pathname === '/profile' ? 'bg-selected text-white' : 'bg-primary text-white hover:bg-selected'
               }`}
            >
               <User size={20} />
            </button>
         </div>
      </div>
   );
}
