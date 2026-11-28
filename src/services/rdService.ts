import apiClient from './api';

export interface RdApiResult<T> {
  success: boolean;
  data: T | null;
  message?: string;
  error?: string;
  validationErrors?: Record<string, string[]>;
  pagination?: {
    current_page?: number;
    last_page?: number;
    per_page?: number;
    total?: number;
  };
}

// apiClient wraps Laravel's response inside its own `data` property. Keep that
// transport detail here so screens always consume one stable response shape.
const unwrap = <T>(response: any): RdApiResult<T> => {
  const body = response?.data;

  return {
    success: Boolean(response?.success && body?.success),
    data: body?.data ?? null,
    message: body?.message ?? response?.message,
    error: body?.error ?? response?.error,
    validationErrors: body?.errors,
    pagination: body?.pagination,
  };
};

export type RdStatus = 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED';
export type RdSourceType = 'mapped' | 'custom';

export interface RdProcess {
  source_type: RdSourceType;
  qc_element_id?: number;
  custom_process_name?: string;
  process_name_snapshot?: string;
  specification?: string;
  result_value?: string;
  observation?: string;
  remarks?: string;
}

export interface RdRun {
  run_no: number;
  processes: RdProcess[];
}
export interface RdEquipment {
  machine_hdr_id?: number;
  equipment_name_snapshot?: string;
  usage_started_at?: string;
  usage_completed_at?: string;
  duration_minutes?: number;
  usage_notes?: string;
}
export interface RdParameterGroup {
  source_type: RdSourceType;
  qc_parameter_id?: number;
  parameter_name_snapshot?: string;
  custom_parameter_name?: string;
  test_mode?: 'DIRECT' | 'EXPERIMENT';
  result_input_type?: 'TEXT' | 'NUMBER' | 'VISUAL';
  performed_by_emp_id?: number;
  final_result_value?: string;
  final_numeric_value?: string;
  final_observation?: string;
  runs: RdRun[];
  equipments: RdEquipment[];
}

export interface RdEntryPayload {
  project_name: string;
  batch_no: string;
  product_name: string;
  rd_started_at?: string;
  rd_completed_at?: string;
  total_rd_duration_minutes?: number;
  rd_status: RdStatus;
  output_status?: 'Success' | 'Requires Improvement' | 'Failed' | '';
  rd_summary_remarks?: string;
  output_summary?: string;
  parameter_groups: RdParameterGroup[];
}

class RdService {
  dashboard = async () => unwrap<any>(await apiClient.get('/rd/dashboard'));
  list = async (params: Record<string, any>) =>
    unwrap<any[]>(await apiClient.get('/rd/entries', {params}));
  editableList = async (params: Record<string, any>) =>
    unwrap<any[]>(await apiClient.get('/rd/entries/editable', {params}));
  pendingApprovalList = async (params: Record<string, any>) =>
    unwrap<any[]>(
      await apiClient.get('/rd/entries/pending-approval', {params}),
    );
  detail = async (id: number) =>
    unwrap<any>(await apiClient.get(`/rd/entries/${id}`));
  create = async (payload: RdEntryPayload) =>
    unwrap<any>(await apiClient.post('/rd/entries', payload));
  update = async (id: number, payload: RdEntryPayload) =>
    unwrap<any>(await apiClient.put(`/rd/entries/${id}`, payload));
  approve = async (id: number, review_comments?: string) =>
    unwrap<any>(
      await apiClient.post(`/rd/entries/${id}/approve`, {review_comments}),
    );
  reject = async (id: number, review_comments: string) =>
    unwrap<any>(
      await apiClient.post(`/rd/entries/${id}/reject`, {review_comments}),
    );
  parameters = async (q = '', page = 1, perPage = 20) =>
    unwrap<any[]>(
      await apiClient.get('/rd/masters/parameters', {
        params: {q, page, per_page: perPage},
      }),
    );
  parameterProcesses = async (id: number) =>
    unwrap<any>(await apiClient.get(`/rd/masters/parameters/${id}/processes`));
  equipments = async (q = '', page = 1, perPage = 20) =>
    unwrap<any[]>(
      await apiClient.get('/rd/masters/lab-equipments', {
        params: {q, page, per_page: perPage},
      }),
    );
  performers = async () =>
    unwrap<any[]>(await apiClient.get('/rd/masters/performers'));
}

export default new RdService();
