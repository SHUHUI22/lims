import { User, Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import logo from '../assets/logo.png';
import LanguageSwitcher from './LanguageSwitcher';

export default function Topbar() {
   const navigate = useNavigate();

   return (
      <div className="flex h-17 items-center justify-between border-b border-light-gray bg-white px-8 shadow-sm">
         {/* Logo */}
         <div className="flex items-center gap-3">
            <img src={logo} alt="UM Logo" className="h-25 w-25 object-contain md:h-24 md:w-30" />
         </div>

         {/* Right controls: notification + language switcher + profile icon */}
         <div className="flex items-center gap-7">

            <LanguageSwitcher />

            {/* Notification icon */}
            <button
               className="relative flex h-10 w-10 items-center justify-center rounded-full 
               text-primary hover:bg-light-gray
               transition-all duration-200 active:scale-95"
            >
               <Bell size={20} />
            </button>

            <div className="w-px h-10 bg-yellow md:h-12" />

            <button
               onClick={() => navigate('/profile')}
               className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white hover:bg-selected transition-all duration-200 active:scale-95 cursor-pointer"
            >
               <User size={20} />
            </button>
         </div>
      </div>
   );
}
