/**
 * JobCardService.ts
 * API calls for Job Card module (Production & Packing)
 */
import ApiService from './api';

// ─────────────────────────────────────────────────────────────────────────────
// Type definitions
// ─────────────────────────────────────────────────────────────────────────────

export interface ApprovedPlanItem {
  productionplan_hdr_id: number;
  product_id: number;
  plan_no: string;
  plan_date: string;
  start_date: string;
  end_date: string;
  plan_status: string;
  production_qty: number;
  pending_qty: number;
  remarks: string;
  reference_no: string;    // WO reference number
  batch_no: string;
  job_card_status: number; // 0 = no job card yet, 1 = created
  product_code: string;
  concatenated_product: string;
  uom_code: string;
  group_name: string;      // 'FINISHED GOODS' | 'SEMI FINISHED GOODS'
}

export interface JobCardItem {
  w_jobs_hdr_id: number;
  job_no: string;
  job_date: string;
  job_completion_date: string;
  job_status: string;      // 'OPEN' | 'COMPLETED' | 'CLOSED' | 'QA SUBMITTED'
  job_qty: number;
  job_adjusted_qty: number;
  job_process: string;     // 'PRODUCTION' | 'PACKING'
  remarks: string;
  batch_no: string;
  reference_source_id: number;
  plan_no: string;
  wo_reference_no: string;
  product_code: string;
  concatenated_product: string;
  uom_code: string;
  group_name: string;
}

export interface JobCardMaterialLine {
  productionplan_line_id: number;
  product_id: number;
  product_code: string;
  concatenated_product: string;
  uom_code: string;
  qty: number;
  component_qty: number;
  qoh: number;
  pending_qty: number;
  process_level: number | null;
  process_name: string | null;
}

export interface JobCardDetail {
  job: JobCardItem & { [key: string]: any };
  lines: JobCardMaterialLine[];
}

export interface JobCardCreatePayload {
  productionplan_hdr_id: number;
  job_date: string;             // Y-m-d
  job_completion_date: string;  // Y-m-d
  job_adjusted_qty: number;
  machine_hdr_id: number;
  machine_capacity: number;
  hour: number;
  job_assigned_to: string;      // comma-separated employee IDs
  batch_no?: string;
  remarks?: string;
  bom_product_id?: string;
  bom_process?: string;
  kitpack_no?: string;
}

export interface MachineItem {
  machine_hdr_id: number;
  machine_name: string;
  capacity: number;
  assigned_to: string;
}

export interface EmployeeItem {
  employee_id: number;
  employee_number: string;
  first_name: string;
}

export interface BomProductItem {
  product_id: number;
  label: string;
  product_code: string;
  concatenated_product: string;
  batch_number: string;
  qoh: number;
}

export interface PlanLineItem {
  productionplan_line_id: number;
  product_id: number;
  product_code: string;
  concatenated_product: string;
  uom_code: string;
  qty: number;
  component_qty: number;
  qoh: number;
  pending_qty: number;
  live_qoh: number;
  process_level: number | null;
  process_name: string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Service class
// ─────────────────────────────────────────────────────────────────────────────

class JobCardService {
  /** Approved production plans ready for job card creation */
  async getApprovedPlans(type: 'production' | 'packing' | '' = '', search = '', sortBy = 'date_desc') {
    const q = new URLSearchParams({ type, sort_by: sortBy, ...(search ? { search } : {}) });
    return ApiService.get(`/jobcards/approved-plans?${q.toString()}`);
  }

  /** List job cards */
  async getJobCards(
    page = 1,
    perPage = 20,
    type: 'production' | 'packing' | '' = '',
    search = '',
  ) {
    const q = new URLSearchParams({
      page: String(page),
      per_page: String(perPage),
      type,
      ...(search ? { search } : {}),
    });
    return ApiService.get(`/jobcards?${q.toString()}`);
  }

  /** Get one job card with its material lines */
  async getJobCardById(id: number) {
    return ApiService.get(`/jobcards/${id}`);
  }

  /** Create a job card from an approved production plan */
  async createJobCard(payload: JobCardCreatePayload) {
    return ApiService.post('/jobcards', payload);
  }

  /** Get machines available for a product (filtered by product type) */
  async getMachines(productId: number) {
    return ApiService.get(`/jobcards/machines?product_id=${productId}`);
  }

  /** Get machine details (capacity + assigned employees) on machine change */
  async getMachineDetails(machineId: number, productId: number) {
    return ApiService.get(`/jobcards/machine-details?machine_id=${machineId}&product_id=${productId}`);
  }

  /** Get auto-calculated hours based on machine, product & qty */
  async getMachineHours(machineId: number, productId: number, qty: number) {
    return ApiService.get(`/jobcards/machine-hours?machine_id=${machineId}&product_id=${productId}&qty=${qty}`);
  }

  /** Check machine PM / breakdown availability */
  async getMachinePmStatus(machineId: number, jobCompletionDate: string) {
    return ApiService.get(`/jobcards/machine-pm?machine_id=${machineId}&job_completion_date=${jobCompletionDate}`);
  }

  /** Get employees for job assignment (group_type-based) */
  async getEmployees(type: 'production' | 'packing') {
    return ApiService.get(`/jobcards/employees?type=${type}`);
  }

  /** Get BOM sub-products for the plan */
  async getBomProducts(planId: number, productId: number) {
    return ApiService.get(`/jobcards/bom-products?plan_id=${planId}&product_id=${productId}`);
  }

  /** Get subordinate material/BOM lines for a production plan */
  async getPlanLines(planId: number) {
    return ApiService.get(`/jobcards/plan-lines?plan_id=${planId}`);
  }
}

export default new JobCardService();
