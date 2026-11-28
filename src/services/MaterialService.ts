import ApiService from './api';

export interface MaterialJobCard {
  w_jobs_hdr_id: number;
  job_no: string;
  job_date: string;
  job_completion_date?: string;
  job_adjusted_qty: number;
  job_qty?: number;
  batch_no: string;
  job_status: string;
  job_process?: string;
  bom_process?: string;
  product_id: number;
  concatenated_product: string;
  product_code: string;
  uom_code?: string;
  uom_code_id?: number;
  plan_no?: string;
  product_group?: string;
  remarks?: string;
  created_by_name?: string;
  assigned_to_name?: string;
  machine_name?: string;
  machine_capacity?: number;
  hour?: number;
  bom_product_name?: string;
  store_move_status?: number;
  process_entries?: ProcessEntry[];
  w_materialissue_hdr_id?: number;
}

export interface MaterialIssueLine {
  w_materialissue_line_id?: number;
  line_no?: number;
  product_id: number;
  product_code: string;
  concatenated_product: string;
  qty: number;             // component qty (per unit)
  issue_qty: number;       // needed qty = qty × adjusted_qty
  uom_code_id?: number;
  uom_code?: string;
  mtl_issue_qty?: number;  // qty being issued now (can be a sum; raw DB may be comma-sep)
  issued_qty?: number;     // already issued previously
  balance_qty?: number;    // issue_qty - issued_qty
  issueqty?: number;       // raw issueqty field from w_materialissue_line_t
  comments?: string;
  process_level?: string;
  // QOH sub-popup results (comma-separated for multi-batch)
  subinventory_id?: string;
  locator_id?: string;
  locator_codes?: string;   // resolved locator codes e.g. "RM2-C1-S5, RM2-C1-S6"
  batchnumber?: string;     // comma-separated batch numbers from DB
  batch_number?: string;
  bulk_issueqty?: string;
}

export interface MaterialReceiveLine {
  w_materialissue_line_id: number;
  line_no: number;
  product_id: number;
  product_code: string;
  concatenated_product: string;
  uom_code?: string;
  mtl_issue_qty: number;
  issueqty?: string | number;
  batchnumber?: string;
  locator_id?: string;
  comments?: string;
}

export interface MaterialIssueHistoryItem {
  w_jobs_hdr_id?: number;
  w_materialissue_line_id?: number;
  w_materialissue_hdr_id?: number;
  product_id: number;
  concatenated_product: string;
  product_code: string;
  job_no: string;
  plan_no?: string;
  job_batch_no?: string;
  job_status?: string;
  job_date?: string;
  job_adjusted_qty?: number;
  job_process?: string;
  remarks?: string;
  created_by_name?: string;
  uom_code?: string;
  batchnumber?: string;
  issueqty?: string | number;
  receive_qty?: number;
  mtl_issue_qty?: number;
  variance_qty?: number;
  mtl_issue_date?: string;
}

export interface ProductQohBatch {
  batch_number: string;
  subinventory_id: number;
  subinventory_name: string;
  locator_id: number;
  locator_code: string;
  qoh_qty: number;
}

export interface QaSubmitEmployee {
  employee_id: number;
  start_time: string;
  end_time: string;
  actual_hrs: number;
  working_hrs: number;
  emp_qty: number;
}

export interface QaSubmitLine {
  product_id: number;
  uom_code_id?: number;
  qty: number;
  issue_qty?: number;
  production_qty: number;
  scrap_qty: number;
  return_qty: number;
  exceed_qty: number;
  batchnum: string;
  subinventoryid: string;
  locatorid: string;
  comments: string;
  // display-only (from API)
  product_code?: string;
  concatenated_product?: string;
  uom_code?: string;
}

export interface QaSubmitPayload {
  qatrx_date: string;
  production_qty: number;
  quality_check: 'Yes' | 'No';
  qa_status: string;
  batch_no: string;
  manufacturer_date: string;
  product_expire_date: string;
  from_time: string;
  to_time: string;
  total_working_hrs: number;
  machine_id?: number;
  machine_running_hrs?: number;
  moveto_subinventory: 'Yes' | 'No';
  subinventory_id?: number;
  sublocator_id?: number;
  employees: QaSubmitEmployee[];
  lines: QaSubmitLine[];
}

export interface ProcessEntry {
  job_id: number;
  process_level: string;
  process_name: string;
  move_qty: number;
  process_date: string;
}

export interface BomProcess {
  process_level: string;
  process_name: string;
}

export interface Subinventory {
  subinventory_id: number;
  subinventory_name: string;
}

export interface Locator {
  sublocator_id: number;
  locator_code: string;
}

export interface Machine {
  machine_id: number;
  machine_name: string;
}

export interface Employee {
  employee_id: number;
  employee_number: string;
  first_name: string;
}

export interface StoreMoveEmployee {
  employee_id: number;
  type: 'MAJOR' | 'SUB';
  activity_name: string;
  start_time: string;
  end_time: string;
  actual_hrs: number;
  working_hrs: number;
  emp_qty: number;
}

export interface StoreMovePayload {
  process_level: string;
  process_name: string;
  subinventory_id: number;
  locator_id: number;
  machine_id: number;
  machine_time: number;
  qty: number;
  trx_date: string;
  process_start_date: string;
  process_end_date: string;
  prev_process_level: string;
  prev_process_name: string;
  calibration_checked_by?: number;
  employees: StoreMoveEmployee[];
}

const MaterialService = {
  // ── Material Issue ──────────────────────────────────────────────────────────
  getMaterialIssueList: (type: 'production' | 'packing', page = 1, search = '') =>
    ApiService.get(`/material/issue/list?type=${type}&page=${page}&search=${encodeURIComponent(search)}`),

  getMaterialIssueHistory: (type: 'production' | 'packing', page = 1, search = '') =>
    ApiService.get(`/material/issue/history?type=${type}&page=${page}&search=${encodeURIComponent(search)}`),

  getMaterialIssueLines: (jobId: number) =>
    ApiService.get(`/material/issue/${jobId}/lines`),

  saveMaterialIssue: (jobId: number, lines: Partial<MaterialIssueLine>[], remarks = '') =>
    ApiService.post(`/material/issue/${jobId}`, {lines, remarks}),

  getProductQoh: (productId: number, type: 'production' | 'packing') =>
    ApiService.get(`/material/product/${productId}/qoh?type=${type}`),

  // ── Material Receive ────────────────────────────────────────────────────────
  getMaterialReceiveList: (type: 'production' | 'packing', page = 1, search = '') =>
    ApiService.get(`/material/receive/list?type=${type}&page=${page}&search=${encodeURIComponent(search)}`),

  getMaterialReceiveLines: (jobId: number) =>
    ApiService.get(`/material/receive/${jobId}/lines`),

  saveMaterialReceive: (jobId: number) =>
    ApiService.post(`/material/receive/${jobId}`, {}),

  // ── Packing Job Card Status / Store Move ────────────────────────────────────
  getPackingJobCardStatus: (page = 1, search = '') =>
    ApiService.get(`/material/packing-status?page=${page}&search=${encodeURIComponent(search)}`),

  getStoreMoveDetails: (jobId: number) =>
    ApiService.get(`/material/storemove/${jobId}/details`),

  getLocators: (subinvId: number) =>
    ApiService.get(`/material/subinventories/${subinvId}/locators`),

  saveStoreMoveEntry: (jobId: number, payload: StoreMovePayload) =>
    ApiService.post(`/material/storemove/${jobId}`, payload),

  // ── Job Card Completion (QA Submit) ────────────────────────────────────────
  getCompletionList: (type: 'production' | 'packing', page = 1, search = '') =>
    ApiService.get(`/material/completion/list?type=${type}&page=${page}&search=${encodeURIComponent(search)}`),

  getCompletionFormData: (jobId: number) =>
    ApiService.get(`/material/completion/${jobId}/form`),

  getMachinesForProduct: (productId: number) =>
    ApiService.get(`/jobcards/machines?product_id=${productId}`),

  submitQaCompletion: (jobId: number, payload: QaSubmitPayload) =>
    ApiService.post(`/material/completion/${jobId}/submit`, payload),

  completeJobCard: (jobId: number, remarks = '') =>
    ApiService.post(`/material/completion/${jobId}`, {remarks}),
};

export default MaterialService;
