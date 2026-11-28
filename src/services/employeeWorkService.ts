import ApiService from './api';

export type WorkType = 'PRODUCTION' | 'PACKING' | 'OTHER';
export type ActivityClass = 'MAJOR' | 'SUB';
export type WorkStatus =
  | 'READY'
  | 'RUNNING'
  | 'VALIDATION'
  | 'COMPLETED'
  | 'CANCELLED';

export interface WorkTask {
  work_task_id: number;
  job_card_id?: number | null;
  work_type: WorkType;
  process_level?: string | null;
  process_lookup_line_id?: number | null;
  process_lookup_code?: string | null;
  process_name_snapshot?: string | null;
  custom_work_name?: string | null;
  product_name?: string | null;
  machine_name?: string | null;
  job_no?: string | null;
  batch_no?: string | null;
  target_qty?: number | string | null;
  actual_output_qty?: number | string | null;
  priority: 'NORMAL' | 'HIGH' | 'URGENT';
  status: WorkStatus;
  validation_status?: string;
  process_sync_status?: string;
  active_assignment_count?: number;
  active_timer_count?: number;
  selected_employees?: Array<{employee_id: number; employee_number?: string; employee_name: string}>;
  approved_employee_qty?: number | string;
  created_at?: string;
}

export interface WorkAssignment {
  work_assignment_id: number;
  work_task_id: number;
  employee_id: number;
  role_code: string;
  status: string;
  approval_status: string;
  assignment_source?: string;
  claimed_qty?: number;
  approved_qty?: number;
  task_approved_qty?: number;
  task_remaining_qty?: number;
  work_seconds?: number;
  employee_number?: string;
  job_no?: string | null;
  batch_no?: string | null;
  product_name?: string | null;
  assigned_at?: string | null;
  first_name?: string;
  last_name?: string;
  task?: WorkTask;
}

export interface WorkSession {
  work_session_id: number;
  work_assignment_id?: number | null;
  work_task_id?: number | null;
  employee_id: number;
  activity_type:
    | 'WORK'
    | 'TEA_BREAK'
    | 'LUNCH_BREAK'
    | 'WAITING'
    | 'OTHER_BREAK'
    | 'OUTSIDE_FACTORY';
  activity_class?: ActivityClass;
  activity_lookup_line_id?: number | null;
  activity_lookup_type?: string | null;
  activity_lookup_code?: string | null;
  activity_name_snapshot?: string | null;
  parent_work_session_id?: number | null;
  work_date?: string | null;
  entry_mode?: 'TIMER' | 'MANUAL';
  started_at: string;
  ended_at?: string | null;
  duration_seconds: number;
  validation_status?: string;
  is_corrected?: boolean;
  original_started_at?: string | null;
  original_ended_at?: string | null;
  correction_reason?: string | null;
  validation_remarks?: string | null;
  activity_sync_status?: string;
  legacy_job_activity_line_id?: number | null;
  team_activity_uuid?: string | null;
  remarks?: string | null;
  task?: WorkTask;
  assignment?: WorkAssignment;
}

export interface ActivityLookup {
  id: number;
  lookup_type: 'PROCESS_NAME' | 'OPERATION_MANUAL_ACTIVITIES';
  code: string;
  name?: string;
  description?: string;
  sequence?: number;
}

export interface ManualActivityPayload {
  assignment_id: number;
  activity_class: ActivityClass;
  activity_lookup_line_id: number;
  parent_work_session_id?: number;
  started_at: string;
  ended_at: string;
  claimed_qty?: number;
  remarks?: string;
}

export interface TeamActivityWorker {
  employee_id: number;
  employee_number?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  group_type: number;
  group_name: string;
  eligible?: boolean;
  availability_status?: 'WAITING' | 'IDLE' | 'BUSY';
}

export interface AssignedSubActivity {
  activity_lookup_line_id: number;
  employee_ids: number[];
  started_at: string;
  ended_at: string;
  remarks?: string;
  action_uuid: string;
}

export interface MyWorkReportAssignment {
  work_assignment_id: number;
  work_task_id: number;
  assignment_status: string;
  approval_status: string;
  assigned_at: string;
  task_status: string;
  reference_type?: string | null;
  work_type?: WorkType | null;
  process_level?: string | null;
  process_name_snapshot?: string | null;
  custom_work_name?: string | null;
  planned_started_at?: string | null;
  planned_ended_at?: string | null;
  job_no?: string | null;
  batch_no?: string | null;
  target_qty?: number | string | null;
}

export interface MyWorkReportSession {
  work_session_id: number;
  work_task_id?: number | null;
  team_activity_uuid?: string | null;
  activity_type: string;
  activity_class?: string | null;
  activity_name_snapshot?: string | null;
  work_description?: string | null;
  remarks?: string | null;
  start_address?: string | null;
  end_address?: string | null;
  start_latitude?: number | string | null;
  start_longitude?: number | string | null;
  end_latitude?: number | string | null;
  end_longitude?: number | string | null;
  started_at: string;
  ended_at?: string | null;
  duration_seconds: number;
  validation_status: string;
  entry_mode?: string | null;
  reference_type?: string | null;
  work_type?: WorkType | null;
  process_level?: string | null;
  process_name_snapshot?: string | null;
  custom_work_name?: string | null;
  task_status?: string | null;
  job_no?: string | null;
  batch_no?: string | null;
  claimed_qty: number;
  approved_qty: number;
}

export interface MyWorkReportQuantity {
  quantity_entry_id: number;
  work_task_id: number;
  work_date?: string | null;
  submitted_at: string;
  claimed_qty: number | string;
  approved_qty?: number | string | null;
  status: string;
  reference_type?: string | null;
  process_name_snapshot?: string | null;
  custom_work_name?: string | null;
  job_no?: string | null;
}

export interface MyWorkReportDay {
  date: string;
  work_seconds: number;
  break_seconds: number;
  waiting_seconds: number;
  outside_seconds: number;
  sessions: MyWorkReportSession[];
  quantities: MyWorkReportQuantity[];
  assignments: MyWorkReportAssignment[];
}

export interface MyWorkReport {
  from_date: string;
  to_date: string;
  summary: {
    work_seconds: number;
    break_seconds: number;
    waiting_seconds: number;
    outside_seconds: number;
    approved_qty: number;
    active_day_count: number;
    open_assignment_count: number;
  };
  open_assignments: MyWorkReportAssignment[];
  open_assignments_has_more: boolean;
  open_assignments_page: number;
  days: MyWorkReportDay[];
  pagination: {page: number; per_page: number; total_days: number; has_more: boolean};
}

export interface QuantityEntry {
  quantity_entry_id: number;
  work_task_id: number;
  work_assignment_id: number;
  work_session_id?: number | null;
  employee_id: number;
  claimed_qty: number | string;
  approved_qty?: number | string | null;
  status: string;
  submitted_at?: string;
  validation_remarks?: string | null;
}

export interface MyWorkData {
  employee_id: number;
  employee_number?: string | null;
  employee_name?: string | null;
  is_manager: boolean;
  active_session: WorkSession | null;
  assignments: WorkAssignment[];
}

export interface TaskDetailData {
  task: WorkTask;
  assignments: WorkAssignment[];
  sessions: WorkSession[];
  quantity_entries: QuantityEntry[];
}

export interface EmployeeOption {
  employee_id: number;
  employee_number: string;
  first_name: string;
  last_name?: string;
  active_work?: {
    work_task_id: number;
    job_no?: string | null;
    process_name_snapshot?: string | null;
    custom_work_name?: string | null;
    activity_type: string;
    started_at: string;
  } | null;
  schedule_count?: number;
  has_conflict?: boolean;
  schedule?: Array<{
    work_task_id: number;
    job_no?: string | null;
    process_name_snapshot?: string | null;
    custom_work_name?: string | null;
    status: string;
    planned_started_at?: string | null;
    planned_ended_at?: string | null;
    pending_qty: number;
    approved_qty: number;
    overlaps: boolean;
  }>;
}

export interface PlanningTask {
  work_task_id: number;
  process_level: string;
  process_name_snapshot?: string | null;
  status: string;
  validation_status?: string | null;
  target_qty: number | string;
  actual_output_qty: number | string;
  planned_started_at?: string | null;
  planned_ended_at?: string | null;
  machine_name?: string | null;
  pending_qty: number;
  approved_qty: number;
  work_seconds: number;
  employees: Array<{employee_id: number; employee_number: string; name: string;
    status: string; pending_qty: number; approved_qty: number; work_seconds: number}>;
}

export interface JobPlanningOverview {
  tasks: PlanningTask[];
  has_more: boolean;
}

export interface JobCardOption {
  w_jobs_hdr_id: number;
  job_no: string;
  batch_no?: string;
  job_process?: string;
  bom_process?: string;
  work_type?: WorkType;
  job_status?: string;
  job_adjusted_qty?: number | string;
  product_name?: string;
  machine_name?: string;
  machine_hdr_id?: number;
}

export interface JobProcessOption {
  process_level: string;
  process_name?: string | null;
  process_lookup_line_id?: number | null;
  sort_order?: number;
  completed_qty: number;
  reported_qty: number;
  remaining_qty: number;
}

export interface JobProcessChoices {
  processes: JobProcessOption[];
  process_names: ActivityLookup[];
  machines: MachineOption[];
  calibration_checkers: EmployeeOption[];
}

export interface MachineOption {
  machine_hdr_id: number;
  machine_code: string;
  machine_name: string;
}

export interface JobApprovalQueueItem {
  job_card_id: number;
  job_no: string;
  batch_no?: string;
  product_name?: string;
  job_adjusted_qty: number | string;
  pending_task_count: number;
  review_task_count: number;
}

export interface TeamBoardJobCard {
  job_card_id: number;
  job_no: string;
  batch_no?: string | null;
  product_name?: string | null;
  job_adjusted_qty: number | string;
  created_at?: string | null;
  job_status?: string | null;
  process_count: number;
  task_count: number;
  pending_process_count: number;
  running_process_count: number;
  validation_process_count: number;
  completed_process_count: number;
}

export interface PaginatedResult<T> {
  items: T[];
  currentPage: number;
  lastPage: number;
}

export interface JobApprovalReview {
  workflow?: 'PRODUCTION' | 'PACKING';
  job: JobCardOption & {job_card_id: number};
  employee_times?: Array<{
    employee_id: number;
    employee_number: string;
    first_name: string;
    last_name?: string;
    work_seconds: number;
  }>;
  processes: Array<{
    process_level: string;
    process_name?: string;
    completed_qty: number;
    remaining_qty: number;
    pending_qty: number;
    pending_tasks: Array<{
      work_task_id: number;
      process_name?: string;
      status: WorkStatus;
      target_qty: number;
      approved_employee_qty: number;
      work_seconds?: number;
      blockers: string[];
    }>;
  }>;
  pending_task_count: number;
  can_approve: boolean;
  blockers: string[];
}

export interface StockLocationOptions {
  stores: Array<{subinventory_id: number; subinventory_name: string}>;
  locators: Array<{sublocator_id: number; subinventory_id: number; locator_code: string; locator_name?: string}>;
}

export interface PaginatedJobApprovalQueue {
  items: JobApprovalQueueItem[];
  currentPage: number;
  lastPage: number;
}

export interface ProcessTaskDraft {
  process_level: string;
  process_lookup_line_id: number;
  machine_id: number;
  calibration_checked_by?: number;
  target_qty: number;
  planned_started_at?: string;
  planned_ended_at?: string;
  employees: Array<{employee_id: number; role_code: string}>;
}

export interface WorkReportData {
  range: {from_date: string; to_date: string};
  totals: {
    tasks: number;
    completed_tasks: number;
    running_tasks: number;
    actual_output_qty: number;
    work_seconds: number;
    break_seconds: number;
    waiting_seconds: number;
  };
  status_summary: Array<{status: string; total: number}>;
  employee_summary: Array<{
    employee_id: number;
    employee_number?: string;
    employee_name: string;
    work_seconds: number;
    break_seconds: number;
    waiting_seconds: number;
    interruption_count: number;
    session_count: number;
    approved_qty: number;
  }>;
  recent_tasks: WorkTask[];
}

const unwrap = <T>(response: any): T => {
  if (!response?.success) {
    const errors = response?.data?.errors;
    const firstFieldError = errors && typeof errors === 'object'
      ? Object.values(errors).flat().find(message => typeof message === 'string' && message.trim())
      : undefined;
    throw new Error(
      (firstFieldError as string | undefined) || response?.data?.message || response?.error || 'Request failed.',
    );
  }
  const payload = response.data;
  if (payload?.success === false) {
    throw new Error(payload.message || 'Request failed.');
  }
  return payload?.data as T;
};

const request = async <T>(promise: Promise<any>): Promise<T> =>
  unwrap<T>(await promise);

export const createActionUuid = (): string =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });

const EmployeeWorkService = {
  getRole: () => request<{is_manager: boolean}>(ApiService.get('/employee-work/role')),
  getMyWork: () => request<MyWorkData>(ApiService.get('/employee-work/me')),
  getMyWorkReport: (params: {from_date: string; to_date: string; page?: number; assignment_page?: number}) =>
    request<MyWorkReport>(ApiService.get('/employee-work/me/report', {params})),
  getTasks: (params: Record<string, unknown>) =>
    request<WorkTask[]>(ApiService.get('/employee-work/tasks', {params})),
  getTeamBoardJobCards: async (params: {search?: string; work_type?: string; status?: string; day_scope?: string; page: number}) => {
    const response: any = await ApiService.get('/employee-work/team-board/job-cards', {
      params: {...params, per_page: 20},
    });
    const items = unwrap<TeamBoardJobCard[]>(response);
    if (!Array.isArray(items)) throw new Error('The job-card summary response is invalid.');
    return {
      items,
      currentPage: response.data?.pagination?.current_page ?? params.page,
      lastPage: response.data?.pagination?.last_page ?? params.page,
    } as PaginatedResult<TeamBoardJobCard>;
  },
  getJobCardTasks: async (jobCardId: number, page: number) => {
    const response: any = await ApiService.get('/employee-work/tasks', {
      params: {job_card_id: jobCardId, page, per_page: 20},
    });
    const items = unwrap<WorkTask[]>(response);
    if (!Array.isArray(items)) throw new Error('The process task response is invalid.');
    return {
      items,
      currentPage: response.data?.pagination?.current_page ?? page,
      lastPage: response.data?.pagination?.last_page ?? page,
    } as PaginatedResult<WorkTask>;
  },
  getValidationJobCards: async (params: {search?: string; work_type?: string; page: number}) => {
    const response: any = await ApiService.get('/employee-work/validation/job-cards', {
      params: {...params, per_page: 20},
    });
    const items = unwrap<JobApprovalQueueItem[]>(response);
    return {
      items,
      currentPage: response.data?.pagination?.current_page ?? params.page,
      lastPage: response.data?.pagination?.last_page ?? params.page,
    } as PaginatedJobApprovalQueue;
  },
  getValidationJobCard: (jobCardId: number) =>
    request<JobApprovalReview>(ApiService.get(`/employee-work/validation/job-cards/${jobCardId}`)),
  getStockLocations: () =>
    request<StockLocationOptions>(ApiService.get('/employee-work/validation/stock-locations')),
  approveJobCard: (jobCardId: number, actionUuid: string, subinventoryId?: number, locatorId?: number, remarks = '', productionQty?: number) =>
    request<{approved_task_count: number; approved_qty: number; already_approved: boolean; next_step?: string}>(
      ApiService.post(`/employee-work/validation/job-cards/${jobCardId}/approve`, {
        action_uuid: actionUuid,
        subinventory_id: subinventoryId,
        locator_id: locatorId,
        remarks,
        production_qty: productionQty,
      }),
    ),
  closeJobCardTaskForReview: (taskId: number) =>
    request<WorkTask>(ApiService.post(`/employee-work/tasks/${taskId}/close-for-review`, {})),
  getTask: (taskId: number) =>
    request<TaskDetailData>(ApiService.get(`/employee-work/tasks/${taskId}`)),
  getJobCards: (workType: WorkType, search = '') =>
    request<JobCardOption[]>(
      ApiService.get('/employee-work/job-cards', {
        params: {work_type: workType, search},
      }),
    ),
  getJobCardProcesses: (jobCardId: number) =>
    request<JobProcessChoices>(
      ApiService.get(`/employee-work/job-cards/${jobCardId}/processes`),
    ),
  getJobPlanningOverview: (jobCardId: number) =>
    request<JobPlanningOverview>(
      ApiService.get(`/employee-work/job-cards/${jobCardId}/planning-overview`),
    ),
  getEmployees: (workType: WorkType, search = '', processLevel?: string,
    plannedStart?: string, plannedEnd?: string) =>
    request<EmployeeOption[]>(
      ApiService.get('/employee-work/employees', {
        params: {work_type: workType, search, process_level: processLevel,
          include_availability: plannedStart ? 1 : 0, planned_start: plannedStart,
          planned_end: plannedEnd},
      }),
    ),
  getPlanningAvailability: (employeeIds: number[], plannedStart: string, plannedEnd?: string) =>
    request<EmployeeOption[]>(ApiService.post('/employee-work/employees/availability', {
      employee_ids: employeeIds,
      planned_start: plannedStart,
      planned_end: plannedEnd,
    })),
  getActivityLookups: (activityClass: ActivityClass, search = '') =>
    request<ActivityLookup[]>(
      ApiService.get('/employee-work/activity-lookups', {
        params: {activity_class: activityClass, search, limit: 20},
      }),
    ),
  getTeamActivityWorkers: (search = '', startedAt?: string, endedAt?: string) =>
    request<TeamActivityWorker[]>(
      ApiService.get('/employee-work/team-activities/workers', {
        params: {search, started_at: startedAt, ended_at: endedAt},
      }),
    ),
  recordAssignedSubActivities: (assignmentId: number, activities: AssignedSubActivity[]) =>
    request<Array<{team_activity_uuid: string; sessions: WorkSession[]}>>(
      ApiService.post('/employee-work/sessions/sub-activities', {
        assignment_id: assignmentId,
        activities,
      }),
    ),
  createTask: (payload: Record<string, unknown>) =>
    request<WorkTask>(ApiService.post('/employee-work/tasks', payload)),
  startOutsideVisit: (payload: {action_uuid: string; reason: string; latitude: number; longitude: number; address?: string}) =>
    request<WorkSession>(ApiService.post('/employee-work/sessions/outside/start', payload)),
  finishOutsideVisit: (payload: {action_uuid: string; latitude: number; longitude: number; address?: string}) =>
    request<WorkSession>(ApiService.post('/employee-work/sessions/outside/finish', payload)),
  createProcessTasks: (payload: {
    job_card_id: number;
    work_type: WorkType;
    processes: ProcessTaskDraft[];
  }) => request<WorkTask[]>(ApiService.post('/employee-work/tasks/batch', payload)),
  createCustomTask: (payload: Record<string, unknown>) =>
    request<WorkTask>(ApiService.post('/employee-work/tasks/custom', payload)),
  assignEmployee: (taskId: number, payload: Record<string, unknown>) =>
    request<WorkAssignment>(
      ApiService.post(`/employee-work/tasks/${taskId}/assignments`, payload),
    ),
  decideAssignment: (
    assignmentId: number,
    decision: 'APPROVED' | 'REJECTED',
    remarks = '',
  ) =>
    request<WorkAssignment>(
      ApiService.patch(`/employee-work/assignments/${assignmentId}/decision`, {
        decision,
        remarks,
      }),
    ),
  releaseAssignment: (assignmentId: number, reason: string) =>
    request<WorkAssignment>(
      ApiService.patch(`/employee-work/assignments/${assignmentId}/release`, {
        reason,
      }),
    ),
  start: (assignmentId: number) =>
    request<WorkSession>(
      ApiService.post('/employee-work/sessions/start', {
        assignment_id: assignmentId,
        action_uuid: createActionUuid(),
      }),
    ),
  resume: (assignmentId: number) =>
    request<WorkSession>(
      ApiService.post('/employee-work/sessions/resume', {
        assignment_id: assignmentId,
        action_uuid: createActionUuid(),
      }),
    ),
  startBreak: (breakType: WorkSession['activity_type'], remarks = '') =>
    request<WorkSession>(
      ApiService.post('/employee-work/sessions/break', {
        break_type: breakType,
        remarks,
        action_uuid: createActionUuid(),
      }),
    ),
  switchWork: (assignmentId: number, interruptionReason: string) =>
    request<WorkSession>(
      ApiService.post('/employee-work/sessions/switch', {
        target_assignment_id: assignmentId,
        interruption_reason: interruptionReason,
        action_uuid: createActionUuid(),
      }),
    ),
  stop: (payload: {
    completed_qty?: number;
    finish_assignment: boolean;
    remarks?: string;
  }) =>
    request<WorkSession>(
      ApiService.post('/employee-work/sessions/stop', {
        ...payload,
        action_uuid: createActionUuid(),
        quantity_action_uuid: payload.completed_qty
          ? createActionUuid()
          : undefined,
      }),
    ),
  recordManualActivity: (payload: ManualActivityPayload) =>
    request<WorkSession>(
      ApiService.post('/employee-work/sessions/manual', {
        ...payload,
        action_uuid: createActionUuid(),
      }),
    ),
  correctSession: (sessionId: number, startedAt: string, endedAt: string, reason: string) =>
    request<WorkSession>(ApiService.patch(`/employee-work/sessions/${sessionId}/correct`, {
      started_at: startedAt,
      ended_at: endedAt,
      reason,
    })),
  voidSession: (sessionId: number, reason: string) =>
    request<WorkSession>(ApiService.post(`/employee-work/sessions/${sessionId}/void`, {reason})),
  submitQuantity: (
    assignmentId: number,
    claimedQty: number,
    workSessionId?: number,
  ) =>
    request<QuantityEntry>(
      ApiService.post('/employee-work/quantities', {
        assignment_id: assignmentId,
        work_session_id: workSessionId,
        claimed_qty: claimedQty,
        action_uuid: createActionUuid(),
      }),
    ),
  decideQuantity: (
    entryId: number,
    decision: 'APPROVED' | 'REJECTED',
    approvedQty?: number,
    remarks = '',
  ) =>
    request<QuantityEntry>(
      ApiService.patch(`/employee-work/quantities/${entryId}/decision`, {
        decision,
        approved_qty: approvedQty,
        remarks,
      }),
    ),
  validateTask: (taskId: number, actualOutputQty: number, remarks = '') =>
    request<WorkTask>(
      ApiService.post(`/employee-work/tasks/${taskId}/validate`, {
        actual_output_qty: actualOutputQty,
        remarks,
      }),
    ),
  getReport: (fromDate: string, toDate: string, workType?: WorkType) =>
    request<WorkReportData>(
      ApiService.get('/employee-work/reports/summary', {
        params: {from_date: fromDate, to_date: toDate, work_type: workType},
      }),
    ),
};

export default EmployeeWorkService;
