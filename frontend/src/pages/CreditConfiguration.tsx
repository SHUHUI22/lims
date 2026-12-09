import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   Plus,
   Pencil,
   Trash2,
   CheckCircle,
   Layers3,
   UserCheck,
   CalendarDays,
   Inbox,
   ChevronDown,
   Search,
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
   type CreditValidityType,
   type AcademicPeriodType,
   type AcademicPeriodStatus,
} from '../services/creditConfig';
import {
   getApprovalWorkflows,
   setStageApprover,
   deleteStageApprover,
   type ApprovalWorkflow,
} from '../services/approvalWorkflow';
import {
   getMockUmStaffList,
   getMockUmPositions,
   type MockUmStaff,
   type PositionOption,
} from '../services/mockUm';
import {
   getFaculties,
   type FacultyWithDepartments,
} from '../services/faculty';
import ConfirmModal from '../components/ConfirmModal';
import StatusModal from '../components/StatusModal';
import { formatDate } from '../utils/dateUtils';
import { getApiErrorMessage, getApiErrorText, type ErrorText, getApiErrorTitle } from '../utils/apiMessage';
import LoadError from '../components/LoadError';
import InlineError from '../components/InlineError';

type ActiveTab = 'rules' | 'approvers' | 'periods';

export default function CreditConfiguration() {
   const { t } = useTranslation();
   const [activeTab, setActiveTab] = useState<ActiveTab>('rules');


   // Loading & Errors
   const [loadingRules, setLoadingRules] = useState(false);
   const [loadingPeriods, setLoadingPeriods] = useState(false);
   const [loadingWorkflows, setLoadingWorkflows] = useState(false);
   const [errorRules, setErrorRules] = useState<ErrorText | null>(null);
   const [errorPeriods, setErrorPeriods] = useState<ErrorText | null>(null);
   const [errorWorkflows, setErrorWorkflows] = useState<ErrorText | null>(null);

   // Data
   const [rules, setRules] = useState<CreditRule[]>([]);
   const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
   const [workflows, setWorkflows] = useState<ApprovalWorkflow[]>([]);

   // Modal Forms State
   const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
   const [isPeriodModalOpen, setIsPeriodModalOpen] = useState(false);
   // Validation message key shown in red inside the open form (translated at render).
   const [ruleFormError, setRuleFormError] = useState<string | null>(null);
   const [periodFormError, setPeriodFormError] = useState<string | null>(null);
   const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);

   // Dynamic DB Faculties (with nested departments)
   const [dbFaculties, setDbFaculties] = useState<FacultyWithDepartments[]>([]);
   const [positions, setPositions] = useState<PositionOption[]>([]);
   // faculty / position options for the approver form
   const [facultiesError, setFacultiesError] = useState<ErrorText | null>(null);
   const [positionsError, setPositionsError] = useState<ErrorText | null>(null);

   // Assign Approver Modal - Progressive Steps State
   const [selectedWorkflowCode, setSelectedWorkflowCode] = useState<string>('');
   const [selectedStageId, setSelectedStageId] = useState<string>('');
   const [selectedFacultyName, setSelectedFacultyName] = useState<string>('');
   const [selectedPositionCode, setSelectedPositionCode] = useState<string>('');
   const [selectedDepartmentName, setSelectedDepartmentName] = useState<string>('');
   const [isSearchingStaff, setIsSearchingStaff] = useState(false);
   const [hasSearched, setHasSearched] = useState(false);
   const [searchResults, setSearchResults] = useState<MockUmStaff[]>([]);
   const [selectedStaff, setSelectedStaff] = useState<MockUmStaff | null>(null);
   const [isSavingApprover, setIsSavingApprover] = useState(false);

   // Approver Filters State (RFAC STAR Dashboard style)
   const [approverSearchQuery, setApproverSearchQuery] = useState('');
   const [approverFilterFaculty, setApproverFilterFaculty] = useState('ALL');
   const [approverFilterWorkflow, setApproverFilterWorkflow] = useState('ALL');
   const [approverFilterStage, setApproverFilterStage] = useState('ALL');

   // Editing state
   const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
   const [editingPeriodId, setEditingPeriodId] = useState<string | null>(null);
   const [editingApproverId, setEditingApproverId] = useState<string | null>(null);

   // Rule Form fields
   const [ruleForm, setRuleForm] = useState({
      user_category: 'UG_STUDENT',
      max_credit_limit: '',
      validity_type: 'SEMESTER' as CreditValidityType,
      max_application: '',
      max_lifetime_grants: '',
      isLifetimeGrantsUnlimited: true,
   });

   // Period Form fields
   const [periodForm, setPeriodForm] = useState({
      period_name: '',
      period_type: 'SEMESTER' as AcademicPeriodType,
      start_date: '',
      end_date: '',
      status: 'UPCOMING' as AcademicPeriodStatus,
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

   // Fetch data
   const fetchRules = async () => {
      setLoadingRules(true);
      setErrorRules(null);
      try {
         const res = await getCreditRules();
         setRules(res.data);
      } catch (err: any) {
         setErrorRules(getApiErrorText(err, 'credit.config.unable_to_load_rules'));
      } finally {
         setLoadingRules(false);
      }
   };

   const fetchPeriods = async () => {
      setLoadingPeriods(true);
      setErrorPeriods(null);
      try {
         const res = await getAcademicPeriods();
         setPeriods(res.data);
      } catch (err: any) {
         setErrorPeriods(getApiErrorText(err, 'credit.config.unable_to_load_periods'));
      } finally {
         setLoadingPeriods(false);
      }
   };

   const fetchWorkflows = async () => {
      setLoadingWorkflows(true);
      setErrorWorkflows(null);
      try {
         const res = await getApprovalWorkflows();
         setWorkflows(res.data);
      } catch (err: any) {
         setErrorWorkflows(getApiErrorText(err, 'credit.config.unable_to_load_workflows'));
      } finally {
         setLoadingWorkflows(false);
      }
   };

   const fetchDbFaculties = async () => {
      try {
         setFacultiesError(null);
         const res = await getFaculties(true);
         setDbFaculties(res.data);
      } catch (err) {
         console.error('Failed to load faculties', err);
         setFacultiesError(getApiErrorText(err, 'common.load_faculties_failed'));
      }
   };

   const fetchPositions = async () => {
      try {
         setPositionsError(null);
         const res = await getMockUmPositions();
         setPositions(res.data);
      } catch (err) {
         console.error('Failed to load positions', err);
         setPositionsError(getApiErrorText(err, 'credit.config.load_positions_failed'));
      }
   };

   const getPositionTitle = (code: string): string => {
      if (!code) return '';
      const found = positions.find((p) => p.code.toUpperCase() === code.toUpperCase());
      if (found) return found.title;
      return code.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
   };

   const getWorkflowLabel = (code: string): string => {
      if (code === 'STUDENT_UG') return t('roles.ug_student', 'Undergraduate Student');
      if (code === 'STUDENT_PG') return t('credit.config.workflow_student_pg', 'Postgraduate Student');
      if (code === 'STUDENT') return t('credit.config.workflow_student', 'Student');
      return t('roles.staff', 'Staff');
   };

   const getRenewalPeriodLabel = (type: string): string => {
      switch (String(type).toUpperCase()) {
         case 'SEMESTER':
            return t('credit.common.semester', 'Semester');
         case 'ACADEMIC_YEAR':
            return t('common.academic_year', 'Academic Year');
         case 'STUDY_PERIOD':
            return t('credit.common.study_period', 'Study Period');
         default:
            return type
               .toLowerCase()
               .split('_')
               .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
               .join(' ');
      }
   };

   useEffect(() => {
      if (activeTab === 'rules') {
         fetchRules();
      } else if (activeTab === 'approvers') {
         fetchWorkflows();
         fetchDbFaculties();
         fetchPositions();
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
         validity_type: 'SEMESTER',
         max_application: '',
         max_lifetime_grants: '',
         isLifetimeGrantsUnlimited: true,
      });
      setRuleFormError(null);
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
      setRuleFormError(null);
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
         setRuleFormError('credit.config.invalid_credit_limit');
         return;
      }
      if (isNaN(appCap) || appCap < 0) {
         setRuleFormError('credit.config.invalid_max_applications');
         return;
      }
      if (!ruleForm.isLifetimeGrantsUnlimited && (lifetimeCap === null || isNaN(lifetimeCap) || lifetimeCap < 0)) {
         setRuleFormError('credit.config.invalid_max_lifetime_grants');
         return;
      }
      setRuleFormError(null);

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
         fetchRules();
      } catch (err: any) {
         setStatusModal({
            open: true,
            type: 'error',
            title: getApiErrorTitle(t, err, t('common.save_failed')),
            message: getApiErrorMessage(t, err, 'credit.config.save_rule_failed'),
         });
      }
   };

   const handleDeleteRule = (rule: CreditRule) => {
      setConfirmModal({
         open: true,
         title: t('common.confirm_delete'),
         message: t('credit.config.confirm_delete_rule'),
         onConfirm: async () => {
            setConfirmModal(null);
            try {
               await deleteCreditRule(rule.config_id);
               fetchRules();
            } catch (err: any) {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: getApiErrorTitle(t, err, t('common.delete_failed')),
                  message: getApiErrorMessage(t, err, 'credit.config.delete_rule_failed'),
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
      setPeriodFormError(null);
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
      setPeriodFormError(null);
      setIsPeriodModalOpen(true);
   };

   const handlePeriodSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!periodForm.period_name.trim()) {
         setPeriodFormError('credit.config.period_name_required');
         return;
      }
      if (!periodForm.start_date || !periodForm.end_date) {
         setPeriodFormError('credit.config.period_dates_required');
         return;
      }
      setPeriodFormError(null);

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
         fetchPeriods();
      } catch (err: any) {
         setStatusModal({
            open: true,
            type: 'error',
            title: getApiErrorTitle(t, err, t('common.save_failed')),
            message: getApiErrorMessage(t, err, 'credit.config.save_period_failed'),
         });
      }
   };

   const handleDeletePeriod = (period: AcademicPeriod) => {
      setConfirmModal({
         open: true,
         title: t('common.confirm_delete'),
         message: t('credit.config.confirm_delete_period'),
         onConfirm: async () => {
            setConfirmModal(null);
            try {
               await deleteAcademicPeriod(period.period_id);
               fetchPeriods();
            } catch (err: any) {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: getApiErrorTitle(t, err, t('common.delete_failed')),
                  message: getApiErrorMessage(t, err, 'credit.config.delete_period_failed'),
               });
            }
         },
      });
   };

   const handleActivatePeriod = (period: AcademicPeriod) => {
      setConfirmModal({
         open: true,
         title: t('credit.config.activate'),
         message: t('credit.config.confirm_activate_period', {
            name: period.period_name,
            type: period.period_type === 'ACADEMIC_YEAR' ? t('common.academic_year') : t('credit.common.semester'),
         }),
         onConfirm: async () => {
            setConfirmModal(null);
            try {
               await activateAcademicPeriod(period.period_id);
               fetchPeriods();
            } catch (err: any) {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: getApiErrorTitle(t, err, t('common.update_failed')),
                  message: getApiErrorMessage(t, err, 'credit.config.activate_period_failed'),
               });
            }
         },
      });
   };

   // Assign Approver Handlers & State Helpers
   const handleOpenAssignModal = () => {
      if (dbFaculties.length === 0) {
         fetchDbFaculties();
      }
      if (positions.length === 0) {
         fetchPositions();
      }
      setSelectedWorkflowCode('');
      setSelectedStageId('');
      setSelectedFacultyName('');
      setSelectedPositionCode('');
      setSelectedDepartmentName('');
      setIsSearchingStaff(false);
      setHasSearched(false);
      setSearchResults([]);
      setSelectedStaff(null);
      setEditingApproverId(null);
      setIsAssignModalOpen(true);
   };

   const currentWorkflow = workflows.find((w) => w.workflow_code === selectedWorkflowCode);
   const currentWorkflowStages = useMemo(() => {
      if (!currentWorkflow) return [];
      if (selectedWorkflowCode.startsWith('STUDENT')) {
         // Only Stage 2 is configured per faculty for Student workflow
         return currentWorkflow.stages.filter((s) => s.stage_order === 2);
      }
      if (selectedWorkflowCode === 'STAFF') {
         // Stage 1 (HOD) and Stage 2 (Dean) are configured for Staff workflow
         return currentWorkflow.stages.filter((s) => s.stage_order === 1 || s.stage_order === 2);
      }
      return currentWorkflow.stages.filter((s) => s.stage_order !== 3);
   }, [currentWorkflow, selectedWorkflowCode]);

   const selectedFaculty = dbFaculties.find((f) => f.faculty_name === selectedFacultyName);
   const availableDepartments = selectedFaculty?.departments || [];

   const isSearchDisabled =
      !selectedWorkflowCode ||
      !selectedStageId ||
      !selectedFacultyName ||
      !selectedPositionCode ||
      (selectedPositionCode === 'HOD' && !selectedDepartmentName) ||
      isSearchingStaff;

   const handleSearchStaff = async (e?: React.FormEvent) => {
      if (e) {
         e.preventDefault();
      }
      if (isSearchDisabled) {
         return;
      }
      setIsSearchingStaff(true);
      setHasSearched(false);
      setSelectedStaff(null);
      try {
         const res = await getMockUmStaffList({
            faculty_name: selectedFacultyName,
            position_code: selectedPositionCode,
            department_name: selectedPositionCode === 'HOD' ? selectedDepartmentName : undefined,
         });
         setSearchResults(res.data);
         setHasSearched(true);
      } catch (err: any) {
         setHasSearched(true);
         setSearchResults([]);
         setStatusModal({
            open: true,
            type: 'error',
            title: getApiErrorTitle(t, err, t('common.request_failed')),
            message: getApiErrorMessage(t, err, 'credit.config.search_staff_failed'),
         });
      } finally {
         setIsSearchingStaff(false);
      }
   };

   const handleSaveApprover = async () => {
      if (!selectedStaff || !selectedStageId) return;

      const targetDept =
         selectedPositionCode === 'HOD'
            ? selectedStaff.department_name || selectedDepartmentName
            : null;
      const targetDeptNorm = targetDept ? targetDept.trim().toLowerCase() : null;
      const selectedStaffEmail = selectedStaff.email.trim().toLowerCase();
      const selectedFacultyNorm = (selectedStaff.faculty_name || selectedFacultyName).trim().toLowerCase();

      // 1. Condition: UG vs. PG Deputy Dean Mismatch
      if (selectedWorkflowCode === 'STUDENT_UG' && selectedPositionCode === 'DEPUTY_DEAN_PG') {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('credit.config.approver_conflict_title', 'Approver Assignment Conflict'),
            message: t('credit.config.deputy_dean_pg_mismatch',
               'Deputy Dean (Postgraduate) cannot be assigned to the Undergraduate Student workflow.'
            ),
         });
         return;
      }

      if (selectedWorkflowCode === 'STUDENT_PG' && selectedPositionCode === 'DEPUTY_DEAN_UG') {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('credit.config.approver_conflict_title', 'Approver Assignment Conflict'),
            message: t('credit.config.deputy_dean_ug_mismatch',
               'Deputy Dean (Undergraduate) cannot be assigned to the Postgraduate Student workflow.'
            ),
         });
         return;
      }

      // 2. Condition: Same Person in Multiple Stages of the same workflow
      const samePersonOtherStage = approverRows.find((row) => {
         if (row.workflow_code !== selectedWorkflowCode) return false;
         if (row.stage_id === selectedStageId) return false;

         const isSamePerson = row.approver_user.email.trim().toLowerCase() === selectedStaffEmail;
         if (!isSamePerson) return false;

         const rowFacNorm = row.faculty_name.trim().toLowerCase();
         if (rowFacNorm !== selectedFacultyNorm) return false;

         // Check department overlap
         const rowDeptNorm = row.department_name ? row.department_name.trim().toLowerCase() : null;
         if (targetDeptNorm) {
            return !rowDeptNorm || rowDeptNorm === targetDeptNorm;
         } else {
            return true;
         }
      });

      if (samePersonOtherStage) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('credit.config.approver_conflict_title', 'Approver Assignment Conflict'),
            message: t('credit.config.same_person_multi_stage', {
               name: selectedStaff.full_name,
               defaultValue: `${selectedStaff.full_name} is already assigned to another stage for this faculty/department. The same person cannot be assigned to both stages.`,
            }),
         });
         return;
      }

      // 3 & 4. Condition: Slot Already Occupied / Identical Assignment
      const existingSlot = approverRows.find((row) => {
         if (row.stage_id !== selectedStageId) return false;
         const rowFacNorm = row.faculty_name.trim().toLowerCase();
         if (rowFacNorm !== selectedFacultyNorm) return false;

         const rowDeptNorm = row.department_name ? row.department_name.trim().toLowerCase() : null;
         return rowDeptNorm === targetDeptNorm;
      });

      if (existingSlot) {
         const isSamePerson = existingSlot.approver_user.email.trim().toLowerCase() === selectedStaffEmail;

         // Editing this entry without changing the person: nothing to save
         if (isSamePerson && editingApproverId && existingSlot.stage_approver_id === editingApproverId) {
            setIsAssignModalOpen(false);
            setEditingApproverId(null);
            return;
         }

         // Identical Assignment (Same Slot + Same Person)
         if (isSamePerson) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('credit.config.approver_conflict_title', 'Approver Assignment Conflict'),
               message: t('credit.config.identical_approver_assigned', {
                  name: selectedStaff.full_name,
                  defaultValue: `${selectedStaff.full_name} is already assigned as the approver for this stage for this faculty/department.`,
               }),
            });
            return;
         }

         // Slot already occupied / Duplicate Faculty-wide Approver
         if (!editingApproverId || existingSlot.stage_approver_id !== editingApproverId) {
            setStatusModal({
               open: true,
               type: 'error',
               title: t('credit.config.approver_conflict_title', 'Approver Assignment Conflict'),
               message: t('credit.config.slot_already_occupied', {
                  name: existingSlot.approver_user.full_name,
                  defaultValue: `An approver (${existingSlot.approver_user.full_name}) is already assigned to this stage for this faculty/department. Please edit the existing entry instead.`,
               }),
            });
            return;
         }
      }

      setIsSavingApprover(true);
      try {
         await setStageApprover(selectedStageId, {
            faculty_name: selectedStaff.faculty_name || selectedFacultyName,
            department_name: targetDept,
            approver_position_code: selectedStaff.position_code || selectedPositionCode,
            email: selectedStaff.email,
            full_name: selectedStaff.full_name,
            is_edit: Boolean(editingApproverId),
         });
         setIsAssignModalOpen(false);
         setEditingApproverId(null);
         fetchWorkflows();
         window.dispatchEvent(new Event('refresh-notifications'));
      } catch (err: any) {
         setStatusModal({
            open: true,
            type: 'error',
            title: getApiErrorTitle(t, err, t('common.save_failed')),
            message: getApiErrorMessage(t, err, 'credit.config.save_approver_failed'),
         });
      } finally {
         setIsSavingApprover(false);
      }
   };

   const handleDeleteApprover = (row: { stage_id: string; stage_approver_id: string; faculty_name: string }) => {
      setConfirmModal({
         open: true,
         title: t('common.confirm_delete'),
         message: t('credit.config.confirm_delete_approver'),
         onConfirm: async () => {
            setConfirmModal(null);
            try {
               await deleteStageApprover(row.stage_id, undefined, row.stage_approver_id);
               fetchWorkflows();
               window.dispatchEvent(new Event('refresh-notifications'));
            } catch (err: any) {
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: getApiErrorTitle(t, err, t('common.delete_failed')),
                  message: getApiErrorMessage(t, err, 'credit.config.delete_approver_failed'),
               });
            }
         },
      });
   };

   const handleOpenEditApprover = (row: typeof approverRows[number]) => {
      if (dbFaculties.length === 0) {
         fetchDbFaculties();
      }
      if (positions.length === 0) {
         fetchPositions();
      }
      setSelectedWorkflowCode(row.workflow_code);
      setEditingApproverId(row.stage_approver_id);
      setSelectedStageId(row.stage_id);
      setSelectedFacultyName(row.faculty_name);
      setSelectedPositionCode(row.approver_position_code);
      setSelectedDepartmentName(row.department_name || '');

      const initialStaff: MockUmStaff = {
         full_name: row.approver_user.full_name,
         email: row.approver_user.email,
         faculty_name: row.faculty_name,
         department_name: row.department_name || undefined,
         position_code: row.approver_position_code as any,
         position: getPositionTitle(row.approver_position_code),
      };
      setSelectedStaff(initialStaff);
      setSearchResults([initialStaff]);
      setHasSearched(true);
      setIsSearchingStaff(false);
      setIsAssignModalOpen(true);
   };

   const approverRows = workflows.flatMap((wf) =>
      wf.stages.flatMap((st) =>
         (st.approvers || []).map((ap) => ({
            workflow_id: wf.workflow_id,
            workflow_code: wf.workflow_code,
            stage_id: st.stage_id,
            stage_order: st.stage_order,
            stage_approver_id: ap.stage_approver_id,
            faculty_name: ap.faculty_name,
            department_name: ap.department_name,
            approver_position_code: ap.approver_position_code,
            approver_user: ap.approver_user,
         }))
      )
   );

   // Unique faculties for filter dropdown
   const facultyFilterOptions = useMemo(() => {
      const set = new Set<string>();
      approverRows.forEach((r) => {
         if (r.faculty_name) set.add(r.faculty_name);
      });
      dbFaculties.forEach((f) => {
         if (f.faculty_name) set.add(f.faculty_name);
      });
      return Array.from(set).sort();
   }, [approverRows, dbFaculties]);

   // Filtered Approver Rows
   const filteredApproverRows = useMemo(() => {
      return approverRows.filter((row) => {
         if (approverSearchQuery.trim()) {
            const q = approverSearchQuery.toLowerCase().trim();
            const nameMatch = row.approver_user?.full_name?.toLowerCase().includes(q);
            const emailMatch = row.approver_user?.email?.toLowerCase().includes(q);
            const posMatch = getPositionTitle(row.approver_position_code)?.toLowerCase().includes(q);
            const facMatch = row.faculty_name?.toLowerCase().includes(q);
            const deptMatch = (row.department_name || t('credit.config.all_departments', 'All Departments'))?.toLowerCase().includes(q);
            const wfMatch = getWorkflowLabel(row.workflow_code)?.toLowerCase().includes(q);
            if (!nameMatch && !emailMatch && !posMatch && !facMatch && !wfMatch && !deptMatch) {
               return false;
            }
         }

         if (approverFilterFaculty !== 'ALL' && row.faculty_name !== approverFilterFaculty) {
            return false;
         }

         if (approverFilterWorkflow !== 'ALL' && row.workflow_code !== approverFilterWorkflow) {
            return false;
         }

         if (approverFilterStage !== 'ALL' && String(row.stage_order) !== approverFilterStage) {
            return false;
         }

         return true;
      });
   }, [approverRows, approverSearchQuery, approverFilterFaculty, approverFilterWorkflow, approverFilterStage, positions, t]);

   const hasActiveApproverFilters =
      Boolean(approverSearchQuery.trim()) ||
      approverFilterFaculty !== 'ALL' ||
      approverFilterWorkflow !== 'ALL' ||
      approverFilterStage !== 'ALL';

   const resetApproverFilters = () => {
      setApproverSearchQuery('');
      setApproverFilterFaculty('ALL');
      setApproverFilterWorkflow('ALL');
      setApproverFilterStage('ALL');
   };

   return (
      <div className="space-y-4">
         {/* Page Header */}
         <div className="flex flex-col gap-4">
            <div className="max-w-2xl">
               <h1 className="text-3xl font-bold text-primary">{t('nav.credit_configuration')}</h1>
               <p className="mt-2 text-secondary">
                  {t('credit.config.credit_configuration_desc')}
               </p>
            </div>
         </div>

         {/* Navigation Tabs Bar */}
         <div className="flex items-center justify-between gap-3 border-b border-light-gray pb-1 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-2 overflow-x-auto min-w-0">
               {/* Tab 1: Credit Rules */}
               <button
                  type="button"
                  onClick={() => setActiveTab('rules')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'rules'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Layers3 size={15} className={activeTab === 'rules' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('credit.config.credit_rules')}</span>
               </button>

               {/* Tab 2: Assign Approver */}
               <button
                  type="button"
                  onClick={() => setActiveTab('approvers')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'approvers'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <UserCheck size={15} className={activeTab === 'approvers' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('credit.config.assign_approver')}</span>
               </button>

               {/* Tab 3: Academic Periods */}
               <button
                  type="button"
                  onClick={() => setActiveTab('periods')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'periods'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <CalendarDays size={15} className={activeTab === 'periods' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('credit.config.academic_periods')}</span>
               </button>
            </div>
         </div>

         {/* Rules Tab Content */}
         {activeTab === 'rules' && (
            <div className="space-y-4">
               {/* Controls Bar */}
               <div className="flex justify-end">
                  <button
                     onClick={handleOpenAddRule}
                     className="flex items-center gap-2 bg-primary text-white hover:bg-selected px-5 py-3 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition cursor-pointer"
                  >
                     <Plus size={18} />
                     {t('credit.config.add_credit_rule')}
                  </button>
               </div>

               {/* Table / Loading / Error */}
               {loadingRules ? (
                  <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
                     <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
                  </div>
               ) : errorRules ? (
                  <LoadError message={errorRules} onRetry={fetchRules} />
               ) : rules.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">{t('credit.config.no_rules_title')}</p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        {t('credit.config.no_rules_desc')}
                     </p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead className="bg-field">
                              <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                 <th className="px-6 py-3.5">{t('common.user_category')}</th>
                                 <th className="px-6 py-3.5">{t('credit.common.max_credit_limit')}</th>
                                 <th className="px-6 py-3.5">{t('credit.common.renewal_period')}</th>
                                 <th className="px-6 py-3.5">{t('credit.config.applications_per_period')}</th>
                                 <th className="px-6 py-3.5">{t('credit.config.total_application_limit')}</th>
                                 <th className="px-6 py-3.5 text-right">{t('common.actions')}</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                              {rules.map((rule) => (
                                 <tr key={rule.config_id} className="hover:bg-slate-50/50 transition">
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">{t(`roles.${rule.user_category.toLowerCase()}`) || rule.user_category}</td>
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">RM {parseFloat(String(rule.max_credit_limit)).toFixed(2)}</td>
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">{getRenewalPeriodLabel(rule.validity_type)}</td>
                                    <td className="px-6 py-3.5 align-middle">
                                       <span className="bg-light-indigo/20 text-indigo px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap">
                                          {rule.max_application} {t('credit.config.applications')}
                                       </span>
                                    </td>
                                    <td className="px-6 py-3.5 align-middle">
                                       {rule.max_lifetime_grants !== null ? (
                                          <span className="bg-light-indigo/20 text-indigo px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap">
                                             {rule.max_lifetime_grants} {t('credit.config.applications')}
                                          </span>
                                       ) : (
                                          <span className="bg-light-indigo/20 text-indigo px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap">
                                             {rule.validity_type === 'STUDY_PERIOD' ? t('common.not_applicable') : t('credit.common.no_overall_limit')}
                                          </span>
                                       )}
                                    </td>
                                    <td className="px-6 py-3.5 align-middle text-right whitespace-nowrap">
                                       <div className="flex justify-end items-center gap-2">
                                          <button
                                             className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                             type="button"
                                             title={t('common.edit')}
                                             onClick={() => handleOpenEditRule(rule)}
                                          >
                                             <Pencil size={18} />
                                          </button>
                                          <button
                                             className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-light-red active:scale-95 cursor-pointer flex items-center justify-center"
                                             type="button"
                                             title={t('common.delete')}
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

         {/* Assign Approver Tab Content */}
         {activeTab === 'approvers' && (
            <div className="space-y-4">
               {/* Controls Bar (Row 1) */}
               <div className="flex justify-end">
                  <button
                     onClick={handleOpenAssignModal}
                     className="flex items-center gap-2 bg-primary text-white hover:bg-selected px-5 py-3 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition cursor-pointer active:scale-95"
                  >
                     <Plus size={18} />
                     {t('credit.config.assign_approver')}
                  </button>
               </div>

               {/* Filter Section (Row 2 - Full Width, matching RFaC STAR Dashboard) */}
               <div className="bg-white rounded-2xl border border-light-gray p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                  {/* Search Input */}
                  <div className="relative flex-1 min-w-[240px]">
                     <input
                        type="text"
                        value={approverSearchQuery}
                        onChange={(e) => setApproverSearchQuery(e.target.value)}
                        placeholder={t('credit.config.search_approver_placeholder',
                           'Search by approver name, email, position, or faculty...'
                        )}
                        className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                     />
                     <Search
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                     />
                  </div>

                  {/* Faculty Dropdown Filter */}
                  <div className="relative">
                     <select
                        value={approverFilterFaculty}
                        onChange={(e) => setApproverFilterFaculty(e.target.value)}
                        aria-label={t('lab.filter_by_faculty')}
                        className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                     >
                        <option value="ALL">{t('common.all_faculties', 'All Faculties')}</option>
                        {facultyFilterOptions.map((f) => (
                           <option key={f} value={f}>
                              {f}
                           </option>
                        ))}
                     </select>
                     <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Workflow Dropdown Filter */}
                  <div className="relative">
                     <select
                        value={approverFilterWorkflow}
                        onChange={(e) => setApproverFilterWorkflow(e.target.value)}
                        aria-label={t('credit.config.filter_by_workflow')}
                        className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                     >
                        <option value="ALL">{t('credit.config.all_workflows', 'All Workflows')}</option>
                        {workflows.length > 0 ? (
                           workflows.map((wf) => (
                              <option key={wf.workflow_code} value={wf.workflow_code}>
                                 {getWorkflowLabel(wf.workflow_code)}
                              </option>
                           ))
                        ) : (
                           <>
                              <option value="STUDENT_UG">{t('roles.ug_student', 'Undergraduate Student')}</option>
                              <option value="STUDENT_PG">{t('credit.config.workflow_student_pg', 'Postgraduate Student')}</option>
                              <option value="STAFF">{t('roles.staff', 'Staff')}</option>
                           </>
                        )}
                     </select>
                     <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Stage Dropdown Filter */}
                  <div className="relative">
                     <select
                        value={approverFilterStage}
                        onChange={(e) => setApproverFilterStage(e.target.value)}
                        aria-label={t('common.filter_by_stage')}
                        className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                     >
                        <option value="ALL">{t('common.all_stages', 'All Stages')}</option>
                        <option value="1">{t('credit.config.stage_label', { stage: 1 })}</option>
                        <option value="2">{t('credit.config.stage_label', { stage: 2 })}</option>
                        <option value="3">{t('credit.config.stage_label', { stage: 3 })}</option>
                     </select>
                     <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Reset Filters Button */}
                  {hasActiveApproverFilters && (
                     <button
                        type="button"
                        onClick={resetApproverFilters}
                        className="bg-primary text-white hover:bg-selected px-5 py-2.5 rounded-xl font-bold text-xs shadow-xs hover:shadow-md transition cursor-pointer shrink-0 active:scale-95"
                        title={t('common.reset_all_filters')}
                     >
                        <span>{t('common.reset', 'Reset')}</span>
                     </button>
                  )}
               </div>

               {/* Table / Loading / Error */}
               {loadingWorkflows ? (
                  <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
                     <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
                  </div>
               ) : errorWorkflows ? (
                  <LoadError message={errorWorkflows} onRetry={fetchWorkflows} />
               ) : approverRows.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">{t('credit.config.no_approvers_configured')}</p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        {t('credit.config.no_approvers_configured_desc')}
                     </p>
                  </div>
               ) : filteredApproverRows.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">{t('credit.config.no_approvers_match_filter', 'No approvers match the filter criteria.')}</p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        {t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')}
                     </p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead className="bg-field">
                              <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                 <th className="px-6 py-3.5">{t('common.faculty')}</th>
                                 <th className="px-6 py-3.5">{t('common.department')}</th>
                                 <th className="px-6 py-3.5">{t('credit.config.workflow')}</th>
                                 <th className="px-6 py-3.5 whitespace-nowrap min-w-[110px]">{t('common.stage')}</th>
                                 <th className="px-6 py-3.5">{t('credit.common.position')}</th>
                                 <th className="px-6 py-3.5">{t('credit.common.approver')}</th>
                                 <th className="px-6 py-3.5 text-right">{t('common.actions')}</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                              {filteredApproverRows.map((row) => (
                                 <tr key={row.stage_approver_id} className="hover:bg-slate-50/50 transition">
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary">
                                       {row.faculty_name}
                                    </td>
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary">
                                       {row.department_name ? (
                                          row.department_name
                                       ) : (
                                          <span className="text-secondary italic text-xs">
                                             {t('credit.config.all_departments', 'All Departments')}
                                          </span>
                                       )}
                                    </td>
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary">
                                       {getWorkflowLabel(row.workflow_code)}
                                    </td>
                                    <td className="px-6 py-3.5 align-middle">
                                       <span className="bg-light-indigo/20 text-indigo px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap">
                                          {t('credit.config.stage_label', { stage: row.stage_order })}
                                       </span>
                                    </td>
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary">
                                       {getPositionTitle(row.approver_position_code)}
                                    </td>
                                    <td className="px-6 py-3.5 align-middle">
                                       <div>
                                          <div className="font-semibold text-xs text-primary">{row.approver_user.full_name}</div>
                                          <div className="text-[11px] text-secondary mt-0.5">{row.approver_user.email}</div>
                                       </div>
                                    </td>
                                    <td className="px-6 py-3.5 align-middle text-right whitespace-nowrap">
                                       <div className="flex justify-end items-center gap-2">
                                          <button
                                             className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                             type="button"
                                             title={t('common.edit')}
                                             onClick={() => handleOpenEditApprover(row)}
                                          >
                                             <Pencil size={18} />
                                          </button>
                                          <button
                                             className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-light-red active:scale-95 cursor-pointer flex items-center justify-center"
                                             type="button"
                                             title={t('common.delete')}
                                             onClick={() => handleDeleteApprover(row)}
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
                     className="flex items-center gap-2 bg-primary text-white hover:bg-selected px-5 py-3 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition cursor-pointer"
                  >
                     <Plus size={18} />
                     {t('credit.config.add_academic_period')}
                  </button>
               </div>

               {/* Table / Loading / Error */}
               {loadingPeriods ? (
                  <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
                     <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
                  </div>
               ) : errorPeriods ? (
                  <LoadError message={errorPeriods} onRetry={fetchPeriods} />
               ) : periods.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">{t('credit.config.no_periods_title')}</p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        {t('credit.config.no_periods_desc')}
                     </p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead className="bg-field">
                              <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                 <th className="px-6 py-3.5">{t('credit.config.period_name')}</th>
                                 <th className="px-6 py-3.5">{t('credit.config.period_type')}</th>
                                 <th className="px-6 py-3.5">{t('credit.config.start_date')}</th>
                                 <th className="px-6 py-3.5">{t('credit.config.end_date')}</th>
                                 <th className="px-6 py-3.5">{t('common.status')}</th>
                                 <th className="px-6 py-3.5 text-right">{t('common.actions')}</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                              {periods.map((period) => (
                                 <tr key={period.period_id} className="hover:bg-slate-50/50 transition">
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary">{period.period_name}</td>
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary">
                                       {period.period_type === 'ACADEMIC_YEAR'
                                          ? t('common.academic_year')
                                          : period.period_type === 'SEMESTER'
                                             ? t('credit.common.semester')
                                             : period.period_type}
                                    </td>
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary">{formatDate(period.start_date)}</td>
                                    <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary">{formatDate(period.end_date)}</td>
                                    <td className="px-6 py-3.5 align-middle">
                                       {period.status === 'ACTIVE' ? (
                                          <span className="inline-flex items-center justify-center font-bold text-green bg-light-green w-24 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap border-green/20">
                                             <span>{t('common.active')}</span>
                                          </span>
                                       ) : period.status === 'PASSED' ? (
                                          <span className="inline-flex items-center justify-center font-bold text-red bg-light-red w-24 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap border-red/20">
                                             <span>{t('credit.config.period_passed')}</span>
                                          </span>
                                       ) : (
                                          <span className="inline-flex items-center justify-center font-bold text-yellow bg-light-yellow w-24 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap border-yellow/20">
                                             <span>{t('credit.config.period_upcoming')}</span>
                                          </span>
                                       )}
                                    </td>
                                    <td className="px-6 py-3.5 align-middle text-right whitespace-nowrap">
                                       <div className="flex justify-end items-center gap-2">
                                          {period.status === 'UPCOMING' && (
                                             <button
                                                type="button"
                                                onClick={() => handleActivatePeriod(period)}
                                                title={t('credit.config.activate')}
                                                className="flex items-center gap-1.5 bg-light-green text-green hover:bg-green hover:text-white font-bold px-3 py-1.5 rounded-lg text-xs transition cursor-pointer border border-green shadow-xs"
                                             >
                                                <CheckCircle size={14} />
                                                {t('credit.config.activate')}
                                             </button>
                                          )}
                                          <button
                                             className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                             type="button"
                                             title={t('common.edit')}
                                             onClick={() => handleOpenEditPeriod(period)}
                                          >
                                             <Pencil size={18} />
                                          </button>
                                          <button
                                             className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-light-red active:scale-95 cursor-pointer flex items-center justify-center"
                                             type="button"
                                             title={t('common.delete')}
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
            <div
               className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
               onClick={() => setIsRuleModalOpen(false)}
            >
               <div
                  className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
               >
                  {/* Modal Header */}
                  <div className="p-5 border-b border-light-gray bg-field shrink-0">
                     <h3 className="text-2xl font-semibold text-primary">
                        {editingRuleId ? t('credit.config.edit_credit_rule') : t('credit.config.add_credit_rule')}
                     </h3>
                  </div>

                  {/* Modal Body & Footer */}
                  <form onSubmit={handleRuleSubmit} className="flex flex-col flex-1 min-h-0">
                     <div className="p-6 space-y-4 overflow-y-auto flex-1">
                        {ruleFormError && <InlineError message={t(ruleFormError)} />}
                        {/* Category */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('common.user_category')} <span className="text-red">*</span></label>
                           <div className="relative">
                              <select
                                 value={ruleForm.user_category}
                                 disabled={editingRuleId !== null}
                                 onChange={(e) => setRuleForm({ ...ruleForm, user_category: e.target.value })}
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer disabled:bg-field disabled:cursor-not-allowed"
                              >
                                 <option value="UG_STUDENT">{t('roles.ug_student') || 'Undergraduate Student'}</option>
                                 <option value="PG_COURSEWORK_STUDENT">{t('roles.pg_coursework_student') || 'PG Coursework Student'}</option>
                                 <option value="PG_RESEARCH_STUDENT">{t('roles.pg_research_student') || 'PG Research Student'}</option>
                                 <option value="STAFF">{t('roles.staff') || 'Staff'}</option>
                              </select>
                              <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                 <ChevronDown size={16} />
                              </span>
                           </div>
                        </div>

                        {/* Credit Limit */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('credit.common.max_credit_limit')} (RM) <span className="text-red">*</span></label>
                           <input
                              type="number"
                              step="0.01"
                              placeholder="500.00"
                              required
                              value={ruleForm.max_credit_limit}
                              onChange={(e) => setRuleForm({ ...ruleForm, max_credit_limit: e.target.value })}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>

                        {/* Renewal Period */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('credit.common.renewal_period')} <span className="text-red">*</span></label>
                           <div className="relative">
                              <select
                                 value={ruleForm.validity_type}
                                 onChange={(e) => {
                                    const val = e.target.value as CreditValidityType;
                                    setRuleForm({
                                       ...ruleForm,
                                       validity_type: val,
                                       isLifetimeGrantsUnlimited: val === 'STUDY_PERIOD' ? true : ruleForm.isLifetimeGrantsUnlimited,
                                       max_lifetime_grants: val === 'STUDY_PERIOD' ? '' : ruleForm.max_lifetime_grants,
                                    });
                                 }}
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                              >
                                 <option value="SEMESTER">{t('credit.common.semester', 'Semester')}</option>
                                 <option value="ACADEMIC_YEAR">{t('common.academic_year', 'Academic Year')}</option>
                                 <option value="STUDY_PERIOD">{t('credit.common.study_period', 'Study Period')}</option>
                              </select>
                              <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                 <ChevronDown size={16} />
                              </span>
                           </div>
                        </div>

                        {/* Applications per Period */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('credit.config.applications_per_period')} <span className="text-red">*</span></label>
                           <input
                              type="number"
                              step="1"
                              placeholder="10"
                              required
                              value={ruleForm.max_application}
                              onChange={(e) => setRuleForm({ ...ruleForm, max_application: e.target.value })}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>

                        {/* Total Application Limit */}
                        <div className="flex flex-col gap-2">
                           <div className="flex justify-between items-center">
                              <label className="text-sm font-semibold text-secondary">
                                 {t('credit.config.total_application_limit')} {!ruleForm.isLifetimeGrantsUnlimited && ruleForm.validity_type !== 'STUDY_PERIOD' && <span className="text-red">*</span>}
                              </label>
                              {ruleForm.validity_type !== 'STUDY_PERIOD' && (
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
                                    {t('credit.common.no_overall_limit')}
                                 </label>
                              )}
                           </div>
                           <input
                              type="number"
                              step="1"
                              placeholder={ruleForm.validity_type === 'STUDY_PERIOD' ? t('common.not_applicable') : '50'}
                              disabled={ruleForm.isLifetimeGrantsUnlimited || ruleForm.validity_type === 'STUDY_PERIOD'}
                              required={!ruleForm.isLifetimeGrantsUnlimited && ruleForm.validity_type !== 'STUDY_PERIOD'}
                              value={ruleForm.validity_type === 'STUDY_PERIOD' ? '' : ruleForm.max_lifetime_grants}
                              onChange={(e) => setRuleForm({ ...ruleForm, max_lifetime_grants: e.target.value })}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium disabled:bg-field disabled:cursor-not-allowed"
                           />
                        </div>
                     </div>

                     {/* Modal Actions Footer */}
                     <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-field">
                        <button
                           type="button"
                           onClick={() => setIsRuleModalOpen(false)}
                           className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
                        >
                           {t('common.cancel', 'Cancel')}
                        </button>
                        <button
                           type="submit"
                           className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 shadow-xs"
                        >
                           {editingRuleId ? t('common.save_changes') : t('credit.config.add_credit_rule')}
                        </button>
                     </div>
                  </form>
               </div>
            </div>
         )}

         {/* Period Form Modal */}
         {isPeriodModalOpen && (
            <div
               className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
               onClick={() => setIsPeriodModalOpen(false)}
            >
               <div
                  className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
               >
                  {/* Modal Header */}
                  <div className="p-5 border-b border-light-gray bg-field shrink-0">
                     <h3 className="text-2xl font-semibold text-primary">
                        {editingPeriodId ? t('credit.config.edit_academic_period') : t('credit.config.add_academic_period')}
                     </h3>
                  </div>

                  {/* Modal Body & Footer */}
                  <form onSubmit={handlePeriodSubmit} className="flex flex-col flex-1 min-h-0">
                     <div className="p-6 space-y-4 overflow-y-auto flex-1">
                        {periodFormError && <InlineError message={t(periodFormError)} />}
                        {/* Period Name */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('credit.config.period_name')} <span className="text-red">*</span></label>
                           <input
                              type="text"
                              placeholder="e.g. Semester 1 2026/2027"
                              required
                              value={periodForm.period_name}
                              onChange={(e) => setPeriodForm({ ...periodForm, period_name: e.target.value })}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>

                        {/* Period Type */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('credit.config.period_type')} <span className="text-red">*</span></label>
                           <div className="relative">
                              <select
                                 value={periodForm.period_type}
                                 onChange={(e) =>
                                    setPeriodForm({
                                       ...periodForm,
                                       period_type: e.target.value as 'SEMESTER' | 'ACADEMIC_YEAR',
                                    })
                                 }
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                              >
                                 <option value="SEMESTER">{t('credit.common.semester')}</option>
                                 <option value="ACADEMIC_YEAR">{t('common.academic_year')}</option>
                              </select>
                              <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                 <ChevronDown size={16} />
                              </span>
                           </div>
                        </div>

                        {/* Start Date */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('credit.config.start_date')} <span className="text-red">*</span></label>
                           <input
                              type="date"
                              required
                              value={periodForm.start_date}
                              onChange={(e) => setPeriodForm({ ...periodForm, start_date: e.target.value })}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>

                        {/* End Date */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('credit.config.end_date')} <span className="text-red">*</span></label>
                           <input
                              type="date"
                              required
                              value={periodForm.end_date}
                              onChange={(e) => setPeriodForm({ ...periodForm, end_date: e.target.value })}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>

                        {/* Status */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('common.status')} <span className="text-red">*</span></label>
                           <div className="relative">
                              <select
                                 value={periodForm.status}
                                 onChange={(e) =>
                                    setPeriodForm({
                                       ...periodForm,
                                       status: e.target.value as 'UPCOMING' | 'ACTIVE' | 'PASSED',
                                    })
                                 }
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                              >
                                 <option value="UPCOMING">{t('credit.config.period_upcoming')}</option>
                                 <option value="ACTIVE">{t('common.active')}</option>
                                 <option value="PASSED">{t('credit.config.period_passed')}</option>
                              </select>
                              <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                 <ChevronDown size={16} />
                              </span>
                           </div>
                        </div>
                     </div>

                     {/* Modal Actions Footer */}
                     <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-field">
                        <button
                           type="button"
                           onClick={() => setIsPeriodModalOpen(false)}
                           className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
                        >
                           {t('common.cancel', 'Cancel')}
                        </button>
                        <button
                           type="submit"
                           className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 shadow-xs"
                        >
                           {editingPeriodId ? t('common.save_changes') : t('credit.config.add_academic_period')}
                        </button>
                     </div>
                  </form>
               </div>
            </div>
         )}

         {/* Assign Approver Modal */}
         {isAssignModalOpen && (
            <div
               className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
               onClick={() => setIsAssignModalOpen(false)}
            >
               <div
                  className="bg-white rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
               >
                  {/* Modal Header */}
                  <div className="p-5 border-b border-light-gray bg-field shrink-0">
                     <h3 className="text-2xl font-semibold text-primary">
                        {editingApproverId ? t('credit.config.edit_approver', 'Edit Approver') : t('credit.config.assign_approver')}
                     </h3>
                  </div>

                  {/* Modal Body */}
                  <div className="p-6 space-y-4 overflow-y-auto flex-1">
                     {/* Workflow Info Notice */}
                     {selectedWorkflowCode.startsWith('STUDENT') && (
                        <div className="p-3 bg-primary/10 border border-primary/20 rounded-xl text-xs text-primary leading-relaxed font-medium">
                           <span className="font-bold block mb-0.5">
                              {selectedWorkflowCode === 'STUDENT_UG'
                                 ? t('credit.config.workflow_student_ug_title')
                                 : selectedWorkflowCode === 'STUDENT_PG'
                                 ? t('credit.config.workflow_student_pg_title')
                                 : t('credit.config.workflow_student_title')}
                           </span>
                           <span>{t('credit.config.workflow_student_desc')}</span>
                        </div>
                     )}
                     {selectedWorkflowCode === 'STAFF' && (
                        <div className="p-3 bg-primary/10 border border-primary/20 rounded-xl text-xs text-primary leading-relaxed font-medium">
                           <span className="font-bold block mb-0.5">{t('credit.config.workflow_staff_title')}</span>
                           <span>{t('credit.config.workflow_staff_desc')}</span>
                        </div>
                     )}

                     <form onSubmit={handleSearchStaff} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                           {/* Select Workflow */}
                           <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-secondary">{t('credit.config.workflow')} <span className="text-red">*</span></label>
                              <div className="relative">
                                 <select
                                    required
                                    value={selectedWorkflowCode}
                                    onChange={(e) => {
                                       const code = e.target.value;
                                       setSelectedWorkflowCode(code);
                                       const wf = workflows.find((w) => w.workflow_code === code);
                                       if (code.startsWith('STUDENT')) {
                                          const stage2 = wf?.stages.find((s) => s.stage_order === 2);
                                          setSelectedStageId(stage2?.stage_id || '');
                                       } else if (code === 'STAFF') {
                                          const stage1 = wf?.stages.find((s) => s.stage_order === 1);
                                          setSelectedStageId(stage1?.stage_id || '');
                                       } else {
                                          setSelectedStageId('');
                                       }
                                       setSelectedPositionCode('');
                                       setSelectedDepartmentName('');
                                       setHasSearched(false);
                                       setSearchResults([]);
                                       setSelectedStaff(null);
                                    }}
                                    className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                                 >
                                    <option value="">{t('credit.config.select_workflow')}</option>
                                    {workflows.map((wf) => (
                                       <option key={wf.workflow_id} value={wf.workflow_code}>
                                          {getWorkflowLabel(wf.workflow_code)}
                                       </option>
                                    ))}
                                 </select>
                                 <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                    <ChevronDown size={16} />
                                 </span>
                              </div>
                           </div>

                           {/* Select Stage */}
                           <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-secondary">{t('common.stage')} <span className="text-red">*</span></label>
                              <div className="relative">
                                 <select
                                    required
                                    value={selectedStageId}
                                    onChange={(e) => {
                                       setSelectedStageId(e.target.value);
                                       setSelectedPositionCode('');
                                       setSelectedDepartmentName('');
                                       setHasSearched(false);
                                       setSearchResults([]);
                                       setSelectedStaff(null);
                                    }}
                                    className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                                 >
                                    <option value="">{t('credit.config.select_stage')}</option>
                                    {currentWorkflowStages.map((stage) => (
                                       <option key={stage.stage_id} value={stage.stage_id}>
                                          {t('credit.config.stage_label', { stage: stage.stage_order })}
                                       </option>
                                    ))}
                                 </select>
                                 <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                    <ChevronDown size={16} />
                                 </span>
                              </div>
                           </div>
                        </div>

                        {(facultiesError || positionsError) && (
                           <InlineError
                              message={(facultiesError || positionsError)!}
                              onRetry={() => {
                                 if (facultiesError) void fetchDbFaculties();
                                 if (positionsError) void fetchPositions();
                              }}
                           />
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                           {/* Select Faculty */}
                           <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-secondary">{t('common.faculty')} <span className="text-red">*</span></label>
                              <div className="relative">
                                 <select
                                    required
                                    value={selectedFacultyName}
                                    onChange={(e) => {
                                       setSelectedFacultyName(e.target.value);
                                       setSelectedDepartmentName('');
                                       setHasSearched(false);
                                       setSearchResults([]);
                                       setSelectedStaff(null);
                                    }}
                                    className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                                 >
                                    <option value="">{t('common.select_faculty')}</option>
                                    {dbFaculties.map((faculty) => (
                                       <option key={faculty.faculty_id} value={faculty.faculty_name}>
                                          {faculty.faculty_name}
                                       </option>
                                    ))}
                                 </select>
                                 <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                    <ChevronDown size={16} />
                                 </span>
                              </div>
                           </div>

                           {/* Select Position */}
                           <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-secondary">{t('credit.common.position')} <span className="text-red">*</span></label>
                              <div className="relative">
                                 <select
                                    required
                                    value={selectedPositionCode}
                                    onChange={(e) => {
                                       setSelectedPositionCode(e.target.value);
                                       setSelectedDepartmentName('');
                                       setHasSearched(false);
                                       setSearchResults([]);
                                       setSelectedStaff(null);
                                    }}
                                    className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                                 >
                                    <option value="">{t('credit.config.select_position')}</option>
                                    {positions.map((pos) => (
                                       <option key={pos.code} value={pos.code}>
                                          {pos.title}
                                       </option>
                                    ))}
                                 </select>
                                 <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                    <ChevronDown size={16} />
                                 </span>
                              </div>
                           </div>
                        </div>

                        {/* If HOD is selected, show Department dropdown + Search button on the right */}
                        <div className={`flex flex-col sm:flex-row gap-4 items-end ${selectedPositionCode === 'HOD' ? 'justify-between' : 'justify-end'}`}>
                           {selectedPositionCode === 'HOD' && (
                              <div className="flex flex-col gap-2 flex-1 w-full">
                                 <label className="text-sm font-semibold text-secondary">{t('common.department')} <span className="text-red">*</span></label>
                                 <div className="relative">
                                    <select
                                       required
                                       value={selectedDepartmentName}
                                       onChange={(e) => {
                                          setSelectedDepartmentName(e.target.value);
                                          setHasSearched(false);
                                          setSearchResults([]);
                                          setSelectedStaff(null);
                                       }}
                                       className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                                    >
                                       <option value="">{t('common.select_department')}</option>
                                       {availableDepartments.map((dept) => (
                                          <option key={dept.department_id} value={dept.department_name}>
                                             {dept.department_name}
                                          </option>
                                       ))}
                                    </select>
                                    <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                       <ChevronDown size={16} />
                                    </span>
                                 </div>
                              </div>
                           )}

                           {/* Search button aligned to right */}
                           <div className="w-full sm:w-auto flex justify-end">
                              <button
                                 type="submit"
                                 disabled={isSearchDisabled}
                                 className="flex items-center justify-center gap-2 bg-primary text-white hover:bg-selected px-6 py-3 rounded-xl font-bold text-sm shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto"
                              >
                                 {isSearchingStaff ? (
                                    <>
                                       <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                       <span>{t('credit.config.searching_staff')}</span>
                                    </>
                                 ) : (
                                    <>
                                       <Search size={16} />
                                       <span>{t('credit.config.search_staff')}</span>
                                    </>
                                 )}
                              </button>
                           </div>
                        </div>
                     </form>

                     {/* Matching People (Search Results) */}
                     {hasSearched && (
                        <div className="space-y-3 pt-3 border-t border-light-gray animate-in fade-in duration-200">
                           <h4 className="text-sm font-bold text-primary">{t('credit.config.matching_people')}</h4>

                           {searchResults.length === 0 ? (
                              <div className="p-4 rounded-xl bg-field border border-light-gray text-center text-secondary text-sm">
                                 <p className="font-semibold text-secondary">{t('credit.config.no_matching_staff_found')}</p>
                              </div>
                           ) : (
                              <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                                 {searchResults.map((staff) => {
                                    const isSelected = selectedStaff?.email === staff.email;
                                    return (
                                       <div
                                          key={staff.email}
                                          onClick={() => setSelectedStaff(isSelected ? null : staff)}
                                          className={`p-3.5 rounded-xl border transition flex items-center justify-between gap-4 cursor-pointer ${isSelected
                                             ? 'border-teal bg-light-teal/60 shadow-xs'
                                             : 'border-light-gray bg-white hover:border-secondary/40'
                                             }`}
                                       >
                                          <div className="min-w-0 flex-1">
                                             <div className="flex items-center gap-2 flex-wrap">
                                                <span className={`font-bold text-sm ${isSelected ? 'text-teal' : 'text-primary'}`}>{staff.full_name}</span>
                                             </div>
                                             <div className="text-xs text-secondary mt-0.5 flex items-center gap-3">
                                                <span>{staff.email}</span>
                                                {staff.department_name && (
                                                   <span className="truncate">&bull; {staff.department_name}</span>
                                                )}
                                             </div>
                                          </div>

                                          <button
                                             type="button"
                                             onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedStaff(isSelected ? null : staff);
                                             }}
                                             className={`px-3 py-1.5 rounded-lg text-xs font-bold transition active:scale-95 cursor-pointer shrink-0 ${isSelected
                                                ? 'bg-teal text-white shadow-xs'
                                                : 'bg-primary text-white hover:bg-selected shadow-xs'
                                                }`}
                                          >
                                             {isSelected ? t('credit.config.selected_staff') : t('common.select')}
                                          </button>
                                       </div>
                                    );
                                 })}
                              </div>
                           )}
                        </div>
                     )}
                  </div>

                  {/* Modal Actions Footer */}
                  <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-field">
                     <button
                        type="button"
                        onClick={() => {
                           setIsAssignModalOpen(false);
                           setEditingApproverId(null);
                        }}
                        className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
                     >
                        {t('common.cancel', 'Cancel')}
                     </button>
                     <button
                        type="button"
                        disabled={!selectedStaff || !selectedStageId || isSavingApprover}
                        onClick={handleSaveApprover}
                        className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                     >
                        {isSavingApprover ? (
                           <div className="flex items-center gap-2">
                              <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                              <span>{t('credit.config.saving_approver')}</span>
                           </div>
                        ) : (
                           <span>{editingApproverId ? t('common.save_changes', 'Save Changes') : t('credit.config.save_approver')}</span>
                        )}
                     </button>
                  </div>
               </div>
            </div>
         )}

         {/* Status dialog */}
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

         {/* Confirm Dialog */}
         <ConfirmModal
            open={!!confirmModal?.open}
            title={confirmModal?.title || ''}
            message={confirmModal?.message || ''}
            onConfirm={confirmModal?.onConfirm || (() => { })}
            onCancel={() => setConfirmModal(null)}
         />
      </div>
   );
}
