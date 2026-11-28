import ApiService from './api';

export interface ManualActivityOption {
  id: number | string;
  label: string;
  parent_class_id?: number | string | null;
  parent_id?: number | string | null;
  [key: string]: any;
}

export interface ManualActivityRecord {
  id: number;
  activity_date: string;
  department_id: number | string;
  department_name?: string;
  sub_location?: number | string | null;
  sub_location_id?: number | string | null;
  sub_location_name?: string | null;
  machine_id?: number | string | null;
  machine_name?: string | null;
  activity_type?: string | null;
  assigned_to?: string | null;
  employee_id?: number | string | number[] | string[] | null;
  employee_name?: string | null;
  supplier_id?: number | string | null;
  supplier_name?: string | null;
  assigned_name?: string | null;
  actual_problem?: string | null;
  issue_type?: string | null;
  work_description?: string | null;
  material_usage?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  duration?: string | null;
  remarks?: string | null;
  status?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ManualActivityPayload {
  id?: number;
  activity_date: string;
  department_id: number | string;
  sub_location?: number | string | null;
  machine_id?: number | string | null;
  activity_type?: string | null;
  employee_id?: Array<number | string> | number | string | null;
  supplier_id?: number | string | null;
  actual_problem?: string | null;
  issue_type?: string | null;
  work_description?: string | null;
  material_usage?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  duration?: string | null;
  remarks?: string | null;
}

class ManualActivityService {
  getLookups() {
    return ApiService.get('/maintenance/manual-activities/lookups');
  }

  getDepartments() {
    return ApiService.get('/maintenance/manual-activities/departments');
  }

  getSubLocations(departmentId: number | string) {
    return ApiService.get(`/maintenance/manual-activities/sub-locations/${departmentId}`);
  }

  getMachines(params: Record<string, any> = {}) {
    return ApiService.get(this.buildPath('/maintenance/manual-activities/machines', params));
  }

  getEmployees(params: Record<string, any> = {}) {
    return ApiService.get(this.buildPath('/maintenance/manual-activities/employees', params));
  }

  getSuppliers(params: Record<string, any> = {}) {
    return ApiService.get(this.buildPath('/maintenance/manual-activities/suppliers', params));
  }

  list(params: Record<string, any> = {}) {
    return ApiService.get(this.buildPath('/maintenance/manual-activities', params));
  }

  show(id: number | string) {
    return ApiService.get(`/maintenance/manual-activities/${id}`);
  }

  create(payload: ManualActivityPayload) {
    return ApiService.post('/maintenance/manual-activities', payload);
  }

  update(id: number | string, payload: ManualActivityPayload) {
    return ApiService.put(`/maintenance/manual-activities/${id}`, payload);
  }

  private buildPath(basePath: string, params: Record<string, any> = {}) {
    const query = Object.keys(params)
      .filter((key) => params[key] !== '' && params[key] !== undefined && params[key] !== null)
      .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
      .join('&');

    return query ? `${basePath}?${query}` : basePath;
  }
}

export default new ManualActivityService();
