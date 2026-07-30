import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
   Plus,
   Pencil,
   Trash2,
   CheckCircle,
   Layers3,
   CalendarDays,
   ShieldAlert,
} from 'lucide-react';
import {
   getCreditRules,
   createCreditRule,
   updateCreditRule,
   deleteCreditRule,
   getAcademicPeriods,
   createAcademicPeriod,
   updateAcademicPeriod,
   deleteAcademicPeriod,
   activateAcademicPeriod,
   type CreditRule,
   type AcademicPeriod,
} from '../services/creditConfig';
import ConfirmModal from '../components/ConfirmModal';
import StatusModal from '../components/StatusModal';
import { formatDate } from '../utils/dateUtils';

type ActiveTab = 'rules' | 'periods';

export default function CreditConfiguration() {
   const { t } = useTranslation();
   const [activeTab, setActiveTab] = useState<ActiveTab>('rules');

   // Loading & Errors
   const [loadingRules, setLoadingRules] = useState(false);
   const [loadingPeriods, setLoadingPeriods] = useState(false);
   const [errorRules, setErrorRules] = useState('');
   const [errorPeriods, setErrorPeriods] = useState('');

   // Data
   const [rules, setRules] = useState<CreditRule[]>([]);
   const [periods, setPeriods] = useState<AcademicPeriod[]>([]);

   // Modal Forms State
   const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
   const [isPeriodModalOpen, setIsPeriodModalOpen] = useState(false);

   // Editing state
   const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
   const [editingPeriodId, setEditingPeriodId] = useState<string | null>(null);

   // Rule Form fields
   const [ruleForm, setRuleForm] = useState({
      user_category: 'UG_STUDENT',
      max_credit_limit: '',
      validity_type: 'semester' as 'semester' | 'academic_year' | 'study_period',
      max_application: '',
      max_lifetime_grants: '',
      isLifetimeGrantsUnlimited: true,
   });

   // Period Form fields
   const [periodForm, setPeriodForm] = useState({
      period_name: '',
      period_type: 'SEMESTER' as 'SEMESTER' | 'ACADEMIC_YEAR',
      start_date: '',
      end_date: '',
      status: 'UPCOMING' as 'UPCOMING' | 'ACTIVE' | 'PASSED',
   });

   // Global Alerts / Modals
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

   const applicationCountPillClassName = 'bg-light-indigo/20 text-indigo px-2.5 py-1 rounded-md text-xs font-semibold';

   // Fetch data
   const fetchRules = async () => {
      setLoadingRules(true);
      setErrorRules('');
      try {
         const res = await getCreditRules();
         setRules(res.data);
      } catch (err: any) {
         setErrorRules(t('unable_to_load_rules') || 'Unable to load credit rules');
      } finally {
         setLoadingRules(false);
      }
   };

   const fetchPeriods = async () => {
      setLoadingPeriods(true);
      setErrorPeriods('');
      try {
         const res = await getAcademicPeriods();
         setPeriods(res.data);
      } catch (err: any) {
         setErrorPeriods(t('unable_to_load_periods') || 'Unable to load academic periods');
      } finally {
         setLoadingPeriods(false);
      }
   };

   useEffect(() => {
      if (activeTab === 'rules') {
         fetchRules();
      } else {
         fetchPeriods();
      }
   }, [activeTab]);

   // Rule Form Handlers
   const handleOpenAddRule = () => {
      setEditingRuleId(null);
      setRuleForm({
         user_category: 'UG_STUDENT',
         max_credit_limit: '',
         validity_type: 'semester',
         max_application: '',
         max_lifetime_grants: '',
         isLifetimeGrantsUnlimited: true,
      });
      setIsRuleModalOpen(true);
   };

   const handleOpenEditRule = (rule: CreditRule) => {
      setEditingRuleId(rule.config_id);
      setRuleForm({
         user_category: rule.user_category,
         max_credit_limit: String(rule.max_credit_limit),
         validity_type: rule.validity_type,
         max_application: String(rule.max_application),
         max_lifetime_grants: rule.max_lifetime_grants !== null ? String(rule.max_lifetime_grants) : '',
         isLifetimeGrantsUnlimited: rule.max_lifetime_grants === null,
      });
      setIsRuleModalOpen(true);
   };

   const handleRuleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      const limit = parseFloat(ruleForm.max_credit_limit);
      const appCap = parseInt(ruleForm.max_application, 10);
      const lifetimeCap = ruleForm.isLifetimeGrantsUnlimited
         ? null
         : parseInt(ruleForm.max_lifetime_grants, 10);

      if (isNaN(limit) || limit < 0) {
         alert('Please enter a valid credit limit');
         return;
      }
      if (isNaN(appCap) || appCap < 0) {
         alert('Please enter a valid max application count');
         return;
      }
      if (!ruleForm.isLifetimeGrantsUnlimited && (lifetimeCap === null || isNaN(lifetimeCap) || lifetimeCap < 0)) {
         alert('Please enter a valid max lifetime grants count');
         return;
      }

      try {
         const payload = {
            user_category: ruleForm.user_category,
            max_credit_limit: limit,
            validity_type: ruleForm.validity_type,
            max_application: appCap,
            max_lifetime_grants: lifetimeCap,
         };

         if (editingRuleId) {
            await updateCreditRule(editingRuleId, payload);
         } else {
            await createCreditRule(payload);
         }

         setIsRuleModalOpen(false);
         setStatusModal({
            open: true,
            type: 'success',
            title: t('success'),
            message: t('rule_saved'),
            onClose: () => fetchRules(),
         });
      } catch (err: any) {
         const code = err.response?.data?.code || err.response?.data?.message || 'error';
         setStatusModal({
            open: true,
            type: 'error',
            title: t('failed'),
            message: `${t('action_failed') || 'Action failed'}: ${code}`,
         });
      }
   };

   const handleDeleteRule = (rule: CreditRule) => {
      setConfirmModal({
         open: true,
         title: t('delete'),
         message: `${t('confirm_delete_rule')} (${rule.user_category})`,
         onConfirm: async () => {
            setConfirmModal(null);
            try {
               await deleteCreditRule(rule.config_id);
               setStatusModal({
                  open: true,
                  type: 'success',
                  title: t('success'),
                  message: t('rule_deleted'),
                  onClose: () => fetchRules(),
               });
            } catch (err: any) {
               const code = err.response?.data?.code || err.response?.data?.message || 'error';
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('failed'),
                  message: `${t('action_failed') || 'Action failed'}: ${code}`,
               });
            }
         },
      });
   };

   // Period Form Handlers
   const handleOpenAddPeriod = () => {
      setEditingPeriodId(null);
      setPeriodForm({
         period_name: '',
         period_type: 'SEMESTER',
         start_date: '',
         end_date: '',
         status: 'UPCOMING',
      });
      setIsPeriodModalOpen(true);
   };

   const handleOpenEditPeriod = (period: AcademicPeriod) => {
      setEditingPeriodId(period.period_id);
      setPeriodForm({
         period_name: period.period_name,
         period_type: period.period_type,
         start_date: period.start_date.split('T')[0],
         end_date: period.end_date.split('T')[0],
         status: period.status,
      });
      setIsPeriodModalOpen(true);
   };

   const handlePeriodSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!periodForm.period_name.trim()) {
         alert('Please enter a period name');
         return;
      }
      if (!periodForm.start_date || !periodForm.end_date) {
         alert('Please specify start and end dates');
         return;
      }

      try {
         const payload = {
            period_name: periodForm.period_name,
            period_type: periodForm.period_type,
            start_date: new Date(periodForm.start_date).toISOString(),
            end_date: new Date(periodForm.end_date).toISOString(),
            status: periodForm.status,
         };

         if (editingPeriodId) {
            await updateAcademicPeriod(editingPeriodId, payload);
         } else {
            await createAcademicPeriod(payload);
         }

         setIsPeriodModalOpen(false);
         setStatusModal({
            open: true,
            type: 'success',
            title: t('success'),
            message: t('period_saved'),
            onClose: () => fetchPeriods(),
         });
      } catch (err: any) {
         const code = err.response?.data?.code || err.response?.data?.message || 'error';
         setStatusModal({
            open: true,
            type: 'error',
            title: t('failed'),
            message: `${t('action_failed') || 'Action failed'}: ${code}`,
         });
      }
   };

   const handleDeletePeriod = (period: AcademicPeriod) => {
      setConfirmModal({
         open: true,
         title: t('delete'),
         message: `${t('confirm_delete_period')} (${period.period_name})`,
         onConfirm: async () => {
            setConfirmModal(null);
            try {
               await deleteAcademicPeriod(period.period_id);
               setStatusModal({
                  open: true,
                  type: 'success',
                  title: t('success'),
                  message: t('period_deleted'),
                  onClose: () => fetchPeriods(),
               });
            } catch (err: any) {
               const code = err.response?.data?.code || err.response?.data?.message || 'error';
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('failed'),
                  message: `${t('action_failed') || 'Action failed'}: ${code}`,
               });
            }
         },
      });
   };

   const handleActivatePeriod = (period: AcademicPeriod) => {
      setConfirmModal({
         open: true,
         title: t('activate'),
         message: `Are you sure you want to set "${period.period_name}" as the ACTIVE academic period? All other ${period.period_type} periods will be marked as PASSED.`,
         onConfirm: async () => {
            setConfirmModal(null);
            try {
               await activateAcademicPeriod(period.period_id);
               setStatusModal({
                  open: true,
                  type: 'success',
                  title: t('success'),
                  message: t('period_activated'),
                  onClose: () => fetchPeriods(),
               });
            } catch (err: any) {
               const code = err.response?.data?.code || err.response?.data?.message || 'error';
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('failed'),
                  message: `${t('action_failed') || 'Action failed'}: ${code}`,
               });
            }
         },
      });
   };

   return (
      <div className="space-y-6">
         {/* Page Header */}
         <div className="flex flex-col gap-4">
            <div className="max-w-2xl">
               <h1 className="text-3xl font-bold text-primary">{t('menu_credit_configuration')}</h1>
               <p className="mt-2 text-secondary">
                  {t('credit_configuration_desc')}
               </p>
            </div>
         </div>

         {/* Navigation Tabs */}
         <div className="flex border-b border-light-gray">
            <button
               onClick={() => setActiveTab('rules')}
               className={`flex items-center gap-2 pb-3 px-4 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                  activeTab === 'rules'
                     ? 'border-primary text-primary'
                     : 'border-transparent text-secondary hover:text-primary'
               }`}
            >
               <Layers3 size={18} />
               {t('credit_rules')}
            </button>
            <button
               onClick={() => setActiveTab('periods')}
               className={`flex items-center gap-2 pb-3 px-4 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                  activeTab === 'periods'
                     ? 'border-primary text-primary'
                     : 'border-transparent text-secondary hover:text-primary'
               }`}
            >
               <CalendarDays size={18} />
               {t('academic_periods')}
            </button>
         </div>

         {/* Rules Tab Content */}
         {activeTab === 'rules' && (
            <div className="space-y-4">
               {/* Controls Bar */}
               <div className="flex justify-end">
                  <button
                     onClick={handleOpenAddRule}
                     className="flex items-center gap-2 bg-primary text-white font-semibold px-4 py-2.5 rounded-lg hover:bg-selected cursor-pointer transition shadow-sm"
                  >
                     <Plus size={18} />
                     {t('add_credit_rule')}
                  </button>
               </div>

               {/* Table / Loading / Error */}
               {loadingRules ? (
                  <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
                     <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
                  </div>
               ) : errorRules ? (
                  <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray text-red-max p-6">
                     <ShieldAlert size={48} className="mb-4 text-red" />
                     <p className="font-semibold text-lg">{errorRules}</p>
                     <button
                        onClick={fetchRules}
                        className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer transition"
                     >
                        {t('try_again')}
                     </button>
                  </div>
               ) : rules.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray text-secondary">
                     <Layers3 size={48} className="mb-4 text-light-gray" />
                     <p className="font-semibold text-lg">No credit rules configured yet.</p>
                     <p className="text-sm mt-1">Click the button above to add the first credit rule.</p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-field text-secondary text-sm font-semibold border-b border-light-gray">
                                 <th className="px-6 py-4">{t('user_category')}</th>
                                 <th className="px-6 py-4">{t('max_credit_limit')}</th>
                                 <th className="px-6 py-4">{t('renewal_period')}</th>
                                 <th className="px-6 py-4">{t('applications_per_period')}</th>
                                 <th className="px-6 py-4">{t('total_application_limit')}</th>
                                 <th className="px-6 py-4 text-right">{t('actions')}</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray text-primary">
                              {rules.map((rule) => (
                                 <tr key={rule.config_id} className="hover:bg-field/50 transition">
                                    <td className="px-6 py-4 font-semibold">{t(`role_${rule.user_category.toLowerCase()}`) || rule.user_category}</td>
                                    <td className="px-6 py-4 font-medium">RM {parseFloat(String(rule.max_credit_limit)).toFixed(2)}</td>
                                    <td className="px-6 py-4 capitalize">{rule.validity_type.replace('_', ' ')}</td>
                                       <td className="px-6 py-4">
                                          <span className={applicationCountPillClassName}>
                                             {rule.max_application} {t('applications')}
                                          </span>
                                       </td>
                                    <td className="px-6 py-4">
                                       {rule.max_lifetime_grants !== null ? (
                                             <span className={applicationCountPillClassName}>
                                                   {rule.max_lifetime_grants} {t('applications')}
                                          </span>
                                       ) : (
                                          <span className={applicationCountPillClassName}>
                                             {rule.validity_type === 'study_period' ? t('not_applicable') : t('no_overall_limit')}
                                          </span>
                                       )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                       <div className="flex justify-end gap-3">
                                          <button
                                             className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary hover:text-white active:scale-95 cursor-pointer"
                                             type="button"
                                             title={t('edit')}
                                             onClick={() => handleOpenEditRule(rule)}
                                          >
                                             <Pencil size={18} />
                                          </button>
                                          <button
                                             className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-red-max hover:text-white active:scale-95 cursor-pointer"
                                             type="button"
                                             title={t('delete')}
                                             onClick={() => handleDeleteRule(rule)}
                                          >
                                             <Trash2 size={18} />
                                          </button>
                                       </div>
                                    </td>
                                 </tr>
                              ))}
                           </tbody>
                        </table>
                     </div>
                  </div>
               )}
            </div>
         )}

         {/* Periods Tab Content */}
         {activeTab === 'periods' && (
            <div className="space-y-4">
               {/* Controls Bar */}
               <div className="flex justify-end">
                  <button
                     onClick={handleOpenAddPeriod}
                     className="flex items-center gap-2 bg-primary text-white font-semibold px-4 py-2.5 rounded-lg hover:bg-selected cursor-pointer transition shadow-sm"
                  >
                     <Plus size={18} />
                     {t('add_academic_period')}
                  </button>
               </div>

               {/* Table / Loading / Error */}
               {loadingPeriods ? (
                  <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
                     <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
                  </div>
               ) : errorPeriods ? (
                  <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray text-red-max p-6">
                     <ShieldAlert size={48} className="mb-4 text-red" />
                     <p className="font-semibold text-lg">{errorPeriods}</p>
                     <button
                        onClick={fetchPeriods}
                        className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer transition"
                     >
                        {t('try_again')}
                     </button>
                  </div>
               ) : periods.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray text-secondary">
                     <CalendarDays size={48} className="mb-4 text-light-gray" />
                     <p className="font-semibold text-lg">No academic periods configured yet.</p>
                     <p className="text-sm mt-1">Click the button above to add the first academic period.</p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-field text-secondary text-sm font-semibold border-b border-light-gray">
                                 <th className="px-6 py-4">{t('period_name')}</th>
                                 <th className="px-6 py-4">{t('period_type')}</th>
                                 <th className="px-6 py-4">{t('start_date')}</th>
                                 <th className="px-6 py-4">{t('end_date')}</th>
                                 <th className="px-6 py-4">{t('status')}</th>
                                 <th className="px-6 py-4 text-right">{t('actions')}</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray text-primary">
                              {periods.map((period) => (
                                 <tr key={period.period_id} className="hover:bg-field/50 transition">
                                    <td className="px-6 py-4 font-semibold">{period.period_name}</td>
                                    <td className="px-6 py-4 font-semibold text-secondary">
                                       {period.period_type === 'ACADEMIC_YEAR'
                                          ? 'Academic Year'
                                          : period.period_type === 'SEMESTER'
                                          ? 'Semester'
                                          : period.period_type}
                                    </td>
                                    <td className="px-6 py-4">{formatDate(period.start_date)}</td>
                                    <td className="px-6 py-4">{formatDate(period.end_date)}</td>
                                    <td className="px-6 py-4">
                                       <span
                                          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold w-max uppercase ${
                                             period.status === 'ACTIVE'
                                                ? 'bg-light-green text-green border-green'
                                                : period.status === 'PASSED'
                                                ? 'bg-light-red text-red border-red'
                                                : 'bg-light-yellow text-yellow border-yellow'
                                          }`}
                                       >
                                          {period.status}
                                       </span>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                       <div className="flex justify-end items-center gap-3">
                                          {period.status === 'UPCOMING' && (
                                             <button
                                                type="button"
                                                onClick={() => handleActivatePeriod(period)}
                                                title={t('activate')}
                                                className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 bg-green/10 text-green hover:bg-green/20 rounded-md transition cursor-pointer border border-green/30"
                                             >
                                                <CheckCircle size={14} />
                                                {t('activate')}
                                             </button>
                                          )}
                                          <button
                                             className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary hover:text-white active:scale-95 cursor-pointer"
                                             type="button"
                                             title={t('edit')}
                                             onClick={() => handleOpenEditPeriod(period)}
                                          >
                                             <Pencil size={18} />
                                          </button>
                                          <button
                                             className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-red-max hover:text-white active:scale-95 cursor-pointer"
                                             type="button"
                                             title={t('delete')}
                                             onClick={() => handleDeletePeriod(period)}
                                          >
                                             <Trash2 size={18} />
                                          </button>
                                       </div>
                                    </td>
                                 </tr>
                              ))}
                           </tbody>
                        </table>
                     </div>
                  </div>
               )}
            </div>
         )}

         {/* Rule Form Modal */}
         {isRuleModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4">
               <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden border border-light-gray flex flex-col">
                  {/* Modal Header */}
                  <div className="flex items-start justify-between gap-4 p-6 border-b border-light-gray bg-field">
                     <div>
                        <h3 className="text-2xl font-semibold text-primary">
                           {editingRuleId ? t('edit_credit_rule') : t('add_credit_rule')}
                        </h3>
                     </div>
                  </div>

                  {/* Modal Body */}
                  <form onSubmit={handleRuleSubmit} className="p-6 space-y-4 overflow-y-auto">
                     {/* Category */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-primary">{t('user_category')}</label>
                        <select
                           value={ruleForm.user_category}
                           disabled={editingRuleId !== null}
                           onChange={(e) => setRuleForm({ ...ruleForm, user_category: e.target.value })}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition disabled:bg-field disabled:cursor-not-allowed"
                        >
                           <option value="UG_STUDENT">{t('role_ug_student') || 'Undergraduate Student'}</option>
                           <option value="PG_COURSEWORK_STUDENT">{t('role_pg_coursework_student') || 'PG Coursework Student'}</option>
                           <option value="PG_RESEARCH_STUDENT">{t('role_pg_research_student') || 'PG Research Student'}</option>
                           <option value="STAFF">{t('role_staff') || 'Staff'}</option>
                        </select>
                     </div>

                     {/* Credit Limit */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-primary">{t('max_credit_limit')} (RM)</label>
                        <input
                           type="number"
                           step="0.01"
                           placeholder="500.00"
                           required
                           value={ruleForm.max_credit_limit}
                           onChange={(e) => setRuleForm({ ...ruleForm, max_credit_limit: e.target.value })}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                        />
                     </div>

                     {/* Renewal Period */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-primary">{t('renewal_period')}</label>
                        <select
                           value={ruleForm.validity_type}
                           onChange={(e) => {
                               const val = e.target.value as 'semester' | 'academic_year' | 'study_period';
                               setRuleForm({
                                  ...ruleForm,
                                  validity_type: val,
                                  isLifetimeGrantsUnlimited: val === 'study_period' ? true : ruleForm.isLifetimeGrantsUnlimited,
                                  max_lifetime_grants: val === 'study_period' ? '' : ruleForm.max_lifetime_grants,
                               });
                            }}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                        >
                           <option value="semester">Semester</option>
                           <option value="academic_year">Academic Year</option>
                           <option value="study_period">Study Period (Lifetime)</option>
                        </select>
                     </div>

                     {/* Applications per Period */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-primary">{t('applications_per_period')}</label>
                        <input
                           type="number"
                           step="1"
                           placeholder="10"
                           required
                           value={ruleForm.max_application}
                           onChange={(e) => setRuleForm({ ...ruleForm, max_application: e.target.value })}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                        />
                     </div>

                     {/* Total Application Limit */}
                     <div className="flex flex-col gap-2">
                        <div className="flex justify-between items-center">
                           <label className="text-sm font-semibold text-primary">{t('total_application_limit')}</label>
                           {ruleForm.validity_type !== 'study_period' && (
                              <label className="flex items-center gap-2 text-xs font-semibold text-secondary cursor-pointer select-none">
                                 <input
                                    type="checkbox"
                                    checked={ruleForm.isLifetimeGrantsUnlimited}
                                    onChange={(e) =>
                                       setRuleForm({
                                          ...ruleForm,
                                          isLifetimeGrantsUnlimited: e.target.checked,
                                          max_lifetime_grants: e.target.checked ? '' : ruleForm.max_lifetime_grants,
                                       })
                                    }
                                    className="rounded border-light-gray text-primary focus:ring-primary"
                                 />
                                 {t('no_overall_limit')}
                              </label>
                           )}
                        </div>
                        <input
                           type="number"
                           step="1"
                           placeholder={ruleForm.validity_type === 'study_period' ? t('not_applicable') : '50'}
                           disabled={ruleForm.isLifetimeGrantsUnlimited || ruleForm.validity_type === 'study_period'}
                           required={!ruleForm.isLifetimeGrantsUnlimited && ruleForm.validity_type !== 'study_period'}
                           value={ruleForm.validity_type === 'study_period' ? '' : ruleForm.max_lifetime_grants}
                           onChange={(e) => setRuleForm({ ...ruleForm, max_lifetime_grants: e.target.value })}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition disabled:bg-field disabled:cursor-not-allowed"
                        />
                     </div>

                     {/* Modal Actions */}
                     <div className="flex justify-end gap-2.5 pt-4 border-t border-light-gray">
                        <button
                           type="button"
                           onClick={() => setIsRuleModalOpen(false)}
                           className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
                        >
                           {t('close')}
                        </button>
                        <button
                           type="submit"
                           className="rounded-xl bg-primary px-4 py-3 text-sm font-medium text-white transition hover:bg-selected active:scale-95 cursor-pointer"
                        >
                           {editingRuleId ? t('save_changes') : t('add_credit_rule')}
                        </button>
                     </div>
                  </form>
               </div>
            </div>
         )}

         {/* Period Form Modal */}
         {isPeriodModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4">
               <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden border border-light-gray flex flex-col">
                  {/* Modal Header */}
                  <div className="flex items-start justify-between gap-4 p-6 border-b border-light-gray bg-field">
                     <div>
                        <h3 className="text-2xl font-semibold text-primary">
                           {editingPeriodId ? t('edit_academic_period') : t('add_academic_period')}
                        </h3>
                     </div>
                  </div>

                  {/* Modal Body */}
                  <form onSubmit={handlePeriodSubmit} className="p-6 space-y-4 overflow-y-auto">
                     {/* Period Name */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-primary">{t('period_name')}</label>
                        <input
                           type="text"
                           placeholder="e.g., Semester 1 2026/2027"
                           required
                           value={periodForm.period_name}
                           onChange={(e) => setPeriodForm({ ...periodForm, period_name: e.target.value })}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                        />
                     </div>

                     {/* Period Type */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-primary">{t('period_type')}</label>
                        <select
                           value={periodForm.period_type}
                           onChange={(e) =>
                              setPeriodForm({
                                 ...periodForm,
                                 period_type: e.target.value as 'SEMESTER' | 'ACADEMIC_YEAR',
                              })
                           }
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                        >
                           <option value="SEMESTER">SEMESTER</option>
                           <option value="ACADEMIC_YEAR">ACADEMIC_YEAR</option>
                        </select>
                     </div>

                     {/* Start Date */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-primary">{t('start_date')}</label>
                        <input
                           type="date"
                           required
                           value={periodForm.start_date}
                           onChange={(e) => setPeriodForm({ ...periodForm, start_date: e.target.value })}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                        />
                     </div>

                     {/* End Date */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-primary">{t('end_date')}</label>
                        <input
                           type="date"
                           required
                           value={periodForm.end_date}
                           onChange={(e) => setPeriodForm({ ...periodForm, end_date: e.target.value })}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                        />
                     </div>

                     {/* Status */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-primary">{t('status')}</label>
                        <select
                           value={periodForm.status}
                           onChange={(e) =>
                              setPeriodForm({
                                 ...periodForm,
                                 status: e.target.value as 'UPCOMING' | 'ACTIVE' | 'PASSED',
                              })
                           }
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                        >
                           <option value="UPCOMING">UPCOMING</option>
                           <option value="ACTIVE">ACTIVE</option>
                           <option value="PASSED">PASSED</option>
                        </select>
                     </div>

                     {/* Modal Actions */}
                     <div className="flex justify-end gap-2.5 pt-4 border-t border-light-gray">
                        <button
                           type="button"
                           onClick={() => setIsPeriodModalOpen(false)}
                           className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
                        >
                           {t('close')}
                        </button>
                        <button
                           type="submit"
                           className="rounded-xl bg-primary px-4 py-3 text-sm font-medium text-white transition hover:bg-selected active:scale-95 cursor-pointer"
                        >
                           {editingPeriodId ? t('save_changes') : t('add_academic_period')}
                        </button>
                     </div>
                  </form>
               </div>
            </div>
         )}

         {/* Confirm Dialog */}
         {confirmModal && confirmModal.open && (
            <ConfirmModal
               open={confirmModal.open}
               title={confirmModal.title}
               message={confirmModal.message}
               onConfirm={confirmModal.onConfirm}
               onCancel={() => setConfirmModal(null)}
            />
         )}

         {/* Status dialog */}
         {statusModal && statusModal.open && (
            <StatusModal
               open={statusModal.open}
               type={statusModal.type}
               title={statusModal.title}
               message={statusModal.message}
               onClose={() => {
                  statusModal.onClose?.();
                  setStatusModal(null);
               }}
            />
         )}
      </div>
   );
}
