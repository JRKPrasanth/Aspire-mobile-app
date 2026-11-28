/**
 * WorkorderService.ts
 * API calls for Work Order module
 */
import ApiService from './api';

export interface WorkorderListItem {
  workorder_hdr_id: number;
  workorder_no: string;
  workorder_date: string;
  source: string;
  shift: string;
  so_reference_number: string;
  remarks: string;
  created_by: number;
  created_by_name: string;
}

export interface WorkorderLine {
  workorder_line_id: number;
  line_no: number;
  product_id: number;
  product_code: string;
  concatenated_product: string;
  uom_code: string;
  uom_code_id: number;
  qty: number;
  due_date: string;
  comments: string;
}

export interface WorkorderDetail {
  workorder: WorkorderListItem;
  lines: WorkorderLine[];
}

export interface MappedProduct {
  product_id: number;
  product_code: string;
  concatenated_product: string;
  uom_code_id: number;
  uom_code: string;
}

export interface WorkorderCreatePayload {
  shift: string;
  remarks?: string;
  lines: Array<{
    product_id: number;
    qty: number;
    uom_code_id: number;
    due_date: string;
    comments?: string;
  }>;
}

class WorkorderService {
  /** Get paginated list of workorders */
  async getWorkorders(page: number = 1, perPage: number = 20, search: string = '') {
    const q = new URLSearchParams({
      page: String(page),
      per_page: String(perPage),
      ...(search ? { search } : {}),
    });
    return ApiService.get(`/workorders?${q.toString()}`);
  }

  /** Get a single workorder with line items */
  async getWorkorderById(id: number) {
    return ApiService.get(`/workorders/${id}`);
  }

  /** Get products mapped to the authenticated employee */
  async getMyProducts() {
    return ApiService.get('/workorders/products/my');
  }

  /** Create a new workorder */
  async createWorkorder(payload: WorkorderCreatePayload) {
    return ApiService.post('/workorders', payload);
  }
}

export default new WorkorderService();
