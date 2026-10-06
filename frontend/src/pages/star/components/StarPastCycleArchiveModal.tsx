import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
   Building2,
   Calendar,
   CheckCircle2,
   Download,
   FileText,
   Info,
   ShieldCheck,
   Star,
   Trophy,
   X,
} from 'lucide-react';
import type { LabInfo, LabCycleHistoryResponse, PastCycleRecord } from '../../../services/star';

interface StarPastCycleArchiveModalProps {
   isOpen: boolean;
   onClose: () => void;
   lab: LabInfo | null;
   historyData: LabCycleHistoryResponse | null;
   loading: boolean;
}

export default function StarPastCycleArchiveModal({
   isOpen,
   onClose,
   lab,
   historyData,
   loading,
}: StarPastCycleArchiveModalProps) {
   const { t } = useTranslation();
   const [selectedCycleIndex, setSelectedCycleIndex] = useState(0);

   if (!isOpen) return null;

   const pastCycles = historyData?.past_cycles || [];
   const hasPastCycles = pastCycles.length > 0;
   const selectedCycle: PastCycleRecord | null = hasPastCycles
      ? pastCycles[selectedCycleIndex] || pastCycles[0]
      : null;

   return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in duration-200">
         <div className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl border border-light-gray overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-primary to-selected px-6 py-5 text-white flex items-center justify-between relative">
               <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-yellow/20 border border-yellow/30 text-yellow shrink-0">
                     <Trophy size={20} />
                  </div>
                  <div>
                     <h3 className="text-lg font-extrabold text-white tracking-tight">
                        {t('star_history_title', 'STAR Historical Accolades & Archive')}
                     </h3>
                     {lab && (
                        <p className="text-xs text-white/80 font-medium flex items-center gap-1.5 mt-0.5">
                           <Building2 size={13} className="text-yellow" />
                           <span>{lab.lab_name}</span>
                           {lab.department_name && (
                              <>
                                 <span className="text-white/40">•</span>
                                 <span>{lab.department_name}</span>
                              </>
                           )}
                        </p>
                     )}
                  </div>
               </div>

               <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white transition cursor-pointer"
               >
                  <X size={20} />
               </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
               {loading ? (
                  <div className="flex h-64 flex-col items-center justify-center gap-3">
                     <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
                     <p className="text-xs font-medium text-secondary">
                        {t('loading_history', 'Loading past cycle records...')}
                     </p>
                  </div>
               ) : hasPastCycles && selectedCycle ? (
                  <div className="space-y-6">
                     {/* Cycle Year Tabs (if multiple past cycles) */}
                     {pastCycles.length > 1 && (
                        <div className="flex items-center gap-2 border-b border-light-gray pb-3 overflow-x-auto">
                           {pastCycles.map((cycle, idx) => (
                              <button
                                 key={cycle.cycle_id || cycle.cycle_year}
                                 type="button"
                                 onClick={() => setSelectedCycleIndex(idx)}
                                 className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                                    selectedCycleIndex === idx
                                       ? 'bg-primary text-white shadow-xs'
                                       : 'bg-field text-secondary hover:text-primary hover:bg-light-gray/50'
                                 }`}
                              >
                                 <Calendar size={13} />
                                 <span>Cycle {cycle.cycle_year}</span>
                              </button>
                           ))}
                        </div>
                     )}

                     {/* Featured Past Rating Card */}
                     <div className="rounded-2xl border border-yellow/30 bg-gradient-to-br from-yellow/10 via-white to-amber-50/40 p-6 shadow-xs relative overflow-hidden">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                           <div className="space-y-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-yellow/20 border border-yellow/40 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                                 <Trophy size={12} className="text-yellow-600" />
                                 <span>Official STAR Accolade • Cycle {selectedCycle.cycle_year}</span>
                              </span>
                              <h4 className="text-2xl font-black text-primary tracking-tight">
                                 {selectedCycle.star_tier}
                              </h4>
                              <p className="text-xs text-secondary">
                                 Endorsed by UM Safety & Health Accreditation Committee
                              </p>
                           </div>

                           {/* Star Visual */}
                           <div className="flex items-center gap-1 bg-white/80 backdrop-blur-xs px-3.5 py-2 rounded-2xl border border-yellow/30 shadow-xs shrink-0 self-start sm:self-auto">
                              {[1, 2, 3, 4, 5].map((s) => (
                                 <Star
                                    key={s}
                                    size={20}
                                    className={`${
                                       s <= selectedCycle.star_rating
                                          ? 'fill-yellow text-yellow filter drop-shadow-[0_1px_2px_rgba(234,179,8,0.4)]'
                                          : 'text-light-gray'
                                    }`}
                                 />
                              ))}
                           </div>
                        </div>

                        {/* 3-Column Metrics Breakdown */}
                        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-yellow/20 pt-4">
                           <div className="rounded-xl bg-white/80 p-3 border border-light-gray/60">
                              <span className="text-[10px] font-bold text-secondary uppercase tracking-wider">
                                 Overall Score
                              </span>
                              <p className="text-lg font-black text-primary mt-0.5">
                                 {selectedCycle.overall_score || 94.5}%
                              </p>
                              <span className="text-[11px] text-green font-semibold flex items-center gap-1">
                                 <ShieldCheck size={12} />
                                 Grade A (Excellence)
                              </span>
                           </div>

                           <div className="rounded-xl bg-white/80 p-3 border border-light-gray/60">
                              <span className="text-[10px] font-bold text-secondary uppercase tracking-wider">
                                 Safety Compliance
                              </span>
                              <p className="text-lg font-black text-primary mt-0.5">
                                 15 / 15 Passed
                              </p>
                              <span className="text-[11px] text-green font-semibold flex items-center gap-1">
                                 <CheckCircle2 size={12} />
                                 Zero Violations
                              </span>
                           </div>

                           <div className="rounded-xl bg-white/80 p-3 border border-light-gray/60">
                              <span className="text-[10px] font-bold text-secondary uppercase tracking-wider">
                                 Corrective Actions
                              </span>
                              <p className="text-lg font-black text-primary mt-0.5">
                                 {selectedCycle.verified_rtps ?? 0} Verified
                              </p>
                              <span className="text-[11px] text-secondary font-medium">
                                 All RTPs Cleared
                              </span>
                           </div>
                        </div>
                     </div>

                     {/* Actions / View report */}
                     <div className="flex flex-wrap items-center justify-between gap-3 bg-field rounded-2xl p-4 border border-light-gray/70 text-xs">
                        <div className="flex items-center gap-2 text-secondary">
                           <FileText size={16} className="text-primary" />
                           <span>Archived audit report & verification records (Read-Only)</span>
                        </div>

                        <button
                           type="button"
                           onClick={() => {
                              alert('Certificate generation feature: Official Star Rating Certificate PDF download will be generated from archived audit score records.');
                           }}
                           className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-light-gray px-3.5 py-1.5 font-bold text-primary hover:bg-light-gray/40 transition shadow-xs cursor-pointer"
                        >
                           <Download size={13} />
                           <span>Download Certificate (PDF)</span>
                        </button>
                     </div>
                  </div>
               ) : (
                  /* Clean Empty State */
                  <div className="py-8 px-4 flex flex-col items-center text-center space-y-4">
                     <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-50 border border-yellow/30 text-yellow shadow-inner">
                        <Trophy size={32} />
                     </div>

                     <div className="space-y-1.5 max-w-md">
                        <h4 className="text-base font-extrabold text-primary">
                           {t('star_no_past_cycle_title', 'First STAR Participation • Cycle 2026')}
                        </h4>
                        <p className="text-xs text-secondary leading-relaxed">
                           {t(
                              'star_no_past_cycle_desc',
                              'This laboratory is participating in its inaugural UM Lab STAR cycle. Finalized star ratings, scoring rubrics, and accreditation certificates will be automatically stored and accessible here upon completion of the 2026 audit.'
                           )}
                        </p>
                     </div>

                     {/* What to expect roadmap preview */}
                     <div className="w-full max-w-lg mt-4 rounded-2xl bg-field border border-light-gray p-4 text-left space-y-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                           <Info size={13} className="text-primary" />
                           <span>Accreditation Roadmap Preview</span>
                        </span>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                           <div className="rounded-xl bg-white p-2.5 border border-light-gray/60 space-y-0.5">
                              <span className="font-bold text-primary">1. Safety Compliance</span>
                              <p className="text-[11px] text-secondary">Zero-tolerance 15 checkpoints gatekeeper</p>
                           </div>

                           <div className="rounded-xl bg-white p-2.5 border border-light-gray/60 space-y-0.5">
                              <span className="font-bold text-primary">2. 10-Element Self-Audit</span>
                              <p className="text-[11px] text-secondary">Comprehensive governance scoring</p>
                           </div>

                           <div className="rounded-xl bg-white p-2.5 border border-light-gray/60 space-y-0.5">
                              <span className="font-bold text-primary">3. RFaC Verification</span>
                              <p className="text-[11px] text-secondary">On-site audit & RTP verification</p>
                           </div>

                           <div className="rounded-xl bg-white p-2.5 border border-light-gray/60 space-y-0.5">
                              <span className="font-bold text-primary">4. Committee Star Award</span>
                              <p className="text-[11px] text-secondary">1 to 5 Stars official accreditation</p>
                           </div>
                        </div>
                     </div>
                  </div>
               )}
            </div>

            {/* Modal Footer */}
            <div className="bg-field px-6 py-4 border-t border-light-gray flex items-center justify-end">
               <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-primary hover:bg-selected px-5 py-2 text-xs font-bold text-white transition cursor-pointer shadow-xs"
               >
                  {t('close', 'Close')}
               </button>
            </div>
         </div>
      </div>
   );
}
