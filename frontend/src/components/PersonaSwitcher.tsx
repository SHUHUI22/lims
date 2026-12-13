import { useState, useEffect } from 'react';
import {
   GraduationCap,
   Building2,
   Shield,
   Search,
   X,
   RefreshCw,
   Check,
   ChevronRight,
   Sparkles,
} from 'lucide-react';
import { getPersonas, personaLogin, type Persona } from '../services/auth.api';
import { getUser, setAuthSession } from '../services/auth.storage';
import { takePostLoginPath } from '../utils/postLoginRedirect';

type CategoryTab = 'ALL' | 'APPLICANT' | 'APPROVER' | 'ADMIN';

type PersonaSwitcherProps = {
   /** The server runs in UAT mode: the switcher is how stakeholders log in, so it is labelled as UAT. */
   uatMode?: boolean;
};

export default function PersonaSwitcher({ uatMode = false }: PersonaSwitcherProps) {
   const [isOpen, setIsOpen] = useState(false);
   const [personas, setPersonas] = useState<Persona[]>([]);
   const [activeTab, setActiveTab] = useState<CategoryTab>('ALL');
   const [searchQuery, setSearchQuery] = useState('');
   const [isSwitching, setIsSwitching] = useState<string | null>(null);

   const currentUser = getUser();

   useEffect(() => {
      getPersonas()
         .then((res) => setPersonas(res.data))
         .catch((err) => console.error('Failed to load test users', err));
   }, []);

   const handleSwitch = async (persona: Persona) => {
      try {
         setIsSwitching(persona.persona_id);
         const res = await personaLogin(persona.persona_id);
         setAuthSession(res.data.access_token, res.data.user);
         setIsOpen(false);
         window.location.href = takePostLoginPath();
      } catch (err) {
         console.error('Failed to switch persona', err);
         alert(uatMode ? 'Failed to switch user. Please try again.' : 'Failed to switch persona. Check backend dev server logs.');
      } finally {
         setIsSwitching(null);
      }
   };

   const filteredPersonas = personas.filter((p) => {
      const matchesTab = activeTab === 'ALL' || p.category === activeTab;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
         !q ||
         p.full_name.toLowerCase().includes(q) ||
         p.email.toLowerCase().includes(q) ||
         p.test_group.toLowerCase().includes(q) ||
         p.test_role.toLowerCase().includes(q) ||
         (p.faculty_name && p.faculty_name.toLowerCase().includes(q)) ||
         (p.department_name && p.department_name.toLowerCase().includes(q)) ||
         (p.position && p.position.toLowerCase().includes(q));
      return matchesTab && matchesSearch;
   });

   // Group the personas by test group, keeping the order they come in from the server
   const groupedPersonas = filteredPersonas.reduce<{ group: string; personas: Persona[] }[]>((groups, persona) => {
      const existing = groups.find((g) => g.group === persona.test_group);
      if (existing) existing.personas.push(persona);
      else groups.push({ group: persona.test_group, personas: [persona] });
      return groups;
   }, []);

   const getCategoryIcon = (category: string) => {
      switch (category) {
         case 'APPLICANT':
            return <GraduationCap size={15} className="text-blue-600" />;
         case 'APPROVER':
            return <Building2 size={15} className="text-purple-600" />;
         case 'ADMIN':
            return <Shield size={15} className="text-emerald-600" />;
         default:
            return <Sparkles size={15} className="text-slate-500" />;
      }
   };

   return (
      <>
         {/* Floating Pill Button in Top Center */}
         <div className="fixed top-3.5 left-1/2 -translate-x-1/2 z-[9999]">
            <button
               type="button"
               onClick={() => setIsOpen(true)}
               className="flex items-center gap-2.5 pl-3 pr-3.5 py-2 rounded-full bg-slate-900/90 hover:bg-slate-900 text-white shadow-lg hover:shadow-xl backdrop-blur-md border border-slate-700/60 text-xs font-medium transition active:scale-95 cursor-pointer"
            >
               <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
               {uatMode && (
                  <span className="text-[10px] font-bold tracking-wide px-1.5 py-0.5 rounded bg-amber-400 text-slate-900">
                     UAT
                  </span>
               )}
               <span className="font-semibold text-slate-100 truncate max-w-[130px]">
                  {currentUser?.full_name || 'Switch User'}
               </span>
               {currentUser?.role && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                     {currentUser.role}
                  </span>
               )}
               <RefreshCw size={12} className="text-slate-400 ml-0.5" />
            </button>
         </div>

         {/* Expanded Clean Switcher Modal */}
         {isOpen && (
            <div
               className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
               onClick={() => setIsOpen(false)}
            >
               <div
                  className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[82vh] overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
               >
                  {/* Clean Header with Search */}
                  <div className="p-4 border-b border-slate-100 flex items-center gap-3 bg-white shrink-0">
                     <div className="relative flex-1">
                        <Search
                           size={15}
                           className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        <input
                           type="text"
                           value={searchQuery}
                           onChange={(e) => setSearchQuery(e.target.value)}
                           placeholder="Search account, faculty, department..."
                           className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition font-medium"
                           autoFocus
                        />
                        {searchQuery && (
                           <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                           >
                              <X size={13} />
                           </button>
                        )}
                     </div>

                     <button
                        type="button"
                        onClick={() => setIsOpen(false)}
                        className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
                     >
                        <X size={18} />
                     </button>
                  </div>

                  {/* Clean Tabs Toolbar */}
                  <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/60 flex items-center gap-1.5 shrink-0 flex-wrap overflow-hidden">
                     {[
                        { id: 'ALL', label: 'All' },
                        { id: 'APPLICANT', label: 'Applicants' },
                        { id: 'APPROVER', label: 'Approvers (SV / HOD / Dean)' },
                        { id: 'ADMIN', label: 'Admins (RFAC / Lab)' },
                     ].map((tab) => (
                        <button
                           key={tab.id}
                           type="button"
                           onClick={() => setActiveTab(tab.id as CategoryTab)}
                           className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                              activeTab === tab.id
                                 ? 'bg-slate-900 text-white shadow-xs'
                                 : 'bg-transparent text-slate-600 hover:bg-slate-200/60'
                           }`}
                        >
                           {tab.label}
                        </button>
                     ))}
                  </div>

                  {/* Clean Persona List */}
                  <div className="flex-1 overflow-y-auto p-3 space-y-1.5 divide-y divide-slate-100/80">
                     {filteredPersonas.length === 0 ? (
                        <div className="py-12 text-center text-slate-400 text-xs">
                           No accounts found matching your filter.
                        </div>
                     ) : (
                        groupedPersonas.map(({ group, personas: groupPersonas }) => (
                           <div key={group} className="pt-2 first:pt-0">
                              <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                                 {group}
                              </div>
                              {groupPersonas.map((persona) => {
                                 const isActive = currentUser?.email === persona.email;
                                 const isCurrentlySwitching = isSwitching === persona.persona_id;

                                 return (
                                    <div
                                       key={persona.persona_id}
                                       onClick={() => !isCurrentlySwitching && !isActive && handleSwitch(persona)}
                                       className={`pt-2 first:pt-0 pb-1 px-3 rounded-xl transition flex items-center justify-between gap-3 ${
                                          isActive
                                             ? 'bg-emerald-50/60 border border-emerald-200/80 cursor-default'
                                             : 'hover:bg-slate-50 cursor-pointer border border-transparent hover:border-slate-200/70'
                                       } ${isCurrentlySwitching ? 'opacity-60 pointer-events-none' : ''}`}
                                    >
                                       {/* Account Info */}
                                       <div className="min-w-0 flex-1 flex items-start gap-3 py-1">
                                          <div className="p-2 rounded-lg bg-slate-100 shrink-0 mt-0.5">
                                             {getCategoryIcon(persona.category)}
                                          </div>

                                          <div className="min-w-0 flex-1 space-y-0.5">
                                             <div className="flex items-center gap-2 flex-wrap">
                                                <span
                                                   className={`font-bold text-xs ${
                                                      isActive ? 'text-emerald-900' : 'text-slate-900'
                                                   }`}
                                                >
                                                   {persona.full_name}
                                                </span>

                                                <span className="text-[10px] font-medium text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
                                                   {persona.test_role}
                                                </span>
                                             </div>

                                             {/* Faculty / Dept and Email */}
                                             <div className="flex items-center gap-2 text-[11px] text-slate-500 truncate">
                                                <span className="truncate">
                                                   {persona.faculty_name || 'System'}{' '}
                                                   {persona.department_name && `• ${persona.department_name}`}
                                                </span>
                                                <span className="text-slate-400 font-mono text-[10px] shrink-0">
                                                   ({persona.email.split('@')[0]})
                                                </span>
                                             </div>
                                          </div>
                                       </div>

                                       {/* Switch / Active Button */}
                                       <div className="shrink-0 pl-2">
                                          {isActive ? (
                                             <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100/70 px-2 py-1 rounded-md">
                                                <Check size={13} /> Active
                                             </span>
                                          ) : (
                                             <button
                                                type="button"
                                                disabled={!!isSwitching}
                                                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-900 text-slate-700 hover:text-white text-[11px] font-semibold transition cursor-pointer"
                                             >
                                                {isCurrentlySwitching ? (
                                                   <RefreshCw size={11} className="animate-spin" />
                                                ) : (
                                                   <>
                                                      <span>Switch</span>
                                                      <ChevronRight size={12} />
                                                   </>
                                                )}
                                             </button>
                                          )}
                                       </div>
                                    </div>
                                 );
                              })}
                           </div>
                        ))
                     )}
                  </div>

                  {/* Simple Clean Footer */}
                  <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-400 flex items-center justify-between">
                     <span>{uatMode ? 'Log in as a test user for UAT' : '1-click dev persona switcher'}</span>
                     <span className="font-mono text-[10px]">{uatMode ? 'UAT Mode' : 'Development Mode'}</span>
                  </div>
               </div>
            </div>
         )}
      </>
   );
}
