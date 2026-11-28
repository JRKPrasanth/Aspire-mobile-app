/**
 * MrpService.ts
 * API calls for Material Requirement Plan (MRP) / Production Plan module
 */
import ApiService from './api';

// ─────────────────────────────────────────────────────────────────────────────
// Type definitions
// ─────────────────────────────────────────────────────────────────────────────

export interface MrpWorkorderItem {
  workorder_hdr_id: number;
  workorder_no: string;
  workorder_date: string;
  shift: string;
  created_by_name: string;
  products: string;          // comma-separated product names
  unplanned_lines: number;
  due_date: string;
  group_name?: string;       // kept for backward compat
  product_groups?: string;   // comma-separated group names e.g. "FINISHED GOODS,SEMI FINISHED GOODS"
}

export interface BomComponent {
  product_id: number;
  product_code: string;
  concatenated_product: string;
  uom_code_id: number;
  uom_code: string;
  component_qty: number;
  total_qty: number;
  process_level: number | null;
  process_name: string | null;
  group_name: string;
  sub_components: BomComponent[];
}

export interface WorkorderLineForMrp {
  workorder_line_id: number;
  line_no: number;
  product_id: number;
  product_code: string;
  concatenated_product: string;
  uom_code_id: number;
  uom_code: string;
  qty: number;
  due_date: string;
  plan_status: number;
  group_name: string;   // 'FINISHED GOODS' | 'SEMI FINISHED GOODS' | 'RAW MATERIAL' etc.
  bom_components: BomComponent[];
}

export interface WorkorderLinesResponse {
  workorder: {
    workorder_hdr_id: number;
    workorder_no: string;
    workorder_date: string;
    shift: string;
    remarks: string;
  };
  lines: WorkorderLineForMrp[];
}

export interface MrpListItem {
  productionplan_hdr_id: number;
  plan_no: string;
  plan_date: string;
  start_date: string;
  end_date: string;
  plan_status: string;
  production_qty: number;
  pending_qty: number;
  remarks: string;
  reference_no: string;
  product_code: string;
  concatenated_product: string;
  uom_code: string;
  group_name: string;   // 'FINISHED GOODS' | 'SEMI FINISHED GOODS'
  batch_no: string;
  job_card_status: number;
}

export interface MrpPlanLine {
  productionplan_line_id: number;
  product_id: number;
  product_code: string;
  concatenated_product: string;
  parent_product: number;
  parent_product_name: string;
  uom_code_id: number;
  uom_code: string;
  qty: number;
  component_qty: number;
  qoh: number;
  pending_qty: number;
  process_level: number | null;
  process_name: string | null;
}

export interface MrpDetail {
  plan: MrpListItem & { plan_status: string };
  lines: MrpPlanLine[];
}

export interface MrpCreatePayload {
  workorder_hdr_id: number;
  workorder_line_id: number;
  product_id: number;
  uom_code_id: number;
  production_qty: number;
  plan_date: string;        // Y-m-d
  start_date: string;       // Y-m-d
  end_date: string;         // Y-m-d
  remarks?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Service class
// ─────────────────────────────────────────────────────────────────────────────

class MrpService {
  /** Workorders that still have unplanned lines (plan_status = 0) */
  async getWorkordersForMrp(page = 1, perPage = 50, search = '') {
    const q = new URLSearchParams({
      page: String(page),
      per_page: String(perPage),
      ...(search ? { search } : {}),
    });
    return ApiService.get(`/mrp/workorders?${q.toString()}`);
  }

  /** Unplanned lines + BOM preview for a workorder */
  async getWorkorderLines(workorderHdrId: number) {
    return ApiService.get(`/mrp/workorders/${workorderHdrId}/lines`);
  }

  /** List production plans — optionally filter by status and/or type */
  async getMrpList(page = 1, perPage = 20, search = '', status = '', type = '') {
    const q = new URLSearchParams({
      page: String(page),
      per_page: String(perPage),
      ...(search ? { search } : {}),
      ...(status ? { status } : {}),
      ...(type   ? { type }   : {}),
    });
    return ApiService.get(`/mrp?${q.toString()}`);
  }

  /** Get one production plan with its BOM lines */
  async getMrpById(id: number) {
    return ApiService.get(`/mrp/${id}`);
  }

  /** Create a production plan (MRP) for one workorder line */
  async createMrp(payload: MrpCreatePayload) {
    return ApiService.post('/mrp', payload);
  }

  /** Approve or Reject a production plan */
  async approvePlan(id: number, action: 'APPROVED' | 'REJECTED') {
    return ApiService.put(`/mrp/${id}/approve`, {action});
  }

  /** WIP dashboard stats (pending plans, approved plans, active job cards) */
  async getWipStats() {
    return ApiService.get('/wip/stats');
  }
}

export default new MrpService();
