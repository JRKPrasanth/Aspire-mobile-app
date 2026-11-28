import ApiService from './api';

export interface SchemeZone {
  zone_id: number;
  zone_name: string;
}

export interface SchemeLocation {
  location_id: number;
  location_name: string;
}

export interface SchemeProduct {
  product_id: number;
  product_code?: string;
  product_name: string;
  product_group_id?: number;
}

export interface SchemeMasterData {
  zones: SchemeZone[];
  locations: SchemeLocation[];
  scheme_types: Array<{id: string; name: string}>;
  scheme_base_options: Array<{id: string; name: string}>;
  line_scheme_type_options: Array<{id: string; name: string}>;
  active_options: Array<{id: string; name: string}>;
}

export interface SchemeProductResponse {
  data: SchemeProduct[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    last_page: number;
    has_more: boolean;
  };
}

export type SchemeViewType = 'schemes' | 'schemesapproval' | 'schemeslevel2approval';

export interface SchemeListItem {
  schemes_hdr_id: number;
  schemes_name: string;
  scheme_type: string;
  start_date: string;
  end_date: string;
  zone_id: number | null;
  zone_name: string | null;
  savestatus: string;
  approvestatus: string;
  active: string;
  created_by: number | null;
  created_by_name: string | null;
  level1_approver_name: string | null;
  level2_approver_name: string | null;
  created_at: string | null;
  updated_at: string | null;
  can_edit: boolean;
  can_approve_level1: boolean;
  can_approve_level2: boolean;
}

export interface SchemeFormLinePayload {
  product_id?: number | null;
  scheme_base?: string | null;
  schemes_type: string;
  gift_product_id?: number | null;
  gift_product_qty?: string | null;
  scheme_base_value_from: string;
  scheme_base_value_to: string;
  schemes_type_value: string;
  comments?: string | null;
}

export interface SchemeSavePayload {
  schemes_name: string;
  scheme_type: 'product_based' | 'order_based';
  start_date: string;
  end_date: string;
  location?: number | null;
  zone_id?: number | null;
  active: 'Yes' | 'No';
  lines: SchemeFormLinePayload[];
}

export interface SchemeLineDetail {
  schemes_lines_id: number;
  line_no: number;
  product_id: number | null;
  product_name: string | null;
  scheme_base: string | null;
  schemes_type: string | null;
  gift_product_id: number | null;
  gift_product_name: string | null;
  gift_product_qty: string | null;
  scheme_base_value_from: string | null;
  scheme_base_value_to: string | null;
  schemes_type_value: string | null;
  comments: string | null;
}

export interface SchemeHeaderDetail {
  schemes_hdr_id: number;
  schemes_name: string;
  start_date: string;
  end_date: string;
  scheme_type: string;
  location: number | null;
  location_name: string | null;
  zone_id: number | null;
  zone_name: string | null;
  active: string;
  savestatus: string;
  approvestatus: string;
  created_by: number | null;
  created_by_name: string | null;
  level1approver: number | null;
  level1_approver_name: string | null;
  level2approver: number | null;
  level2_approver_name: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface SchemeDetail {
  header: SchemeHeaderDetail;
  lines: SchemeLineDetail[];
  actions: {
    can_edit: boolean;
    can_approve_level1: boolean;
    can_approve_level2: boolean;
  };
}

export interface SchemeListFilters {
  view_type?: SchemeViewType;
  zone_id?: number | '';
  search?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
}

export interface SchemeDecisionResponse {
  schemes_hdr_id: number;
  action: 'approve' | 'reject';
  approval_level: number;
  savestatus: string;
  approvestatus: string;
}

class SchemesService {
  private api: any = ApiService;

  async getMasters(): Promise<SchemeMasterData> {
    const response = await this.api.get('/schemes/masters');
    const payload = response?.data?.data ?? response?.data;

    if (!response?.success || !payload) {
      throw new Error(response?.error || response?.message || 'Failed to load schemes masters');
    }

    return payload as SchemeMasterData;
  }

  async getSchemes(filters: SchemeListFilters = {}): Promise<SchemeListItem[]> {
    const response = await this.api.get('/schemes', {params: filters});
    const payload = response?.data?.data ?? response?.data;

    if (!response?.success || !Array.isArray(payload)) {
      throw new Error(response?.error || response?.message || 'Failed to load schemes');
    }

    return payload as SchemeListItem[];
  }

  async getProducts(params: {
    search?: string;
    type?: 'all' | 'gift' | 'regular';
    page?: number;
    per_page?: number;
  } = {}): Promise<SchemeProductResponse> {
    const response = await this.api.get('/schemes/products', {params});
    const payload = response?.data ?? {};
    const items = payload?.data ?? [];
    const pagination = payload?.pagination ?? null;

    if (!response?.success || !Array.isArray(items)) {
      throw new Error(response?.error || response?.message || 'Failed to load scheme products');
    }

    return {
      data: items as SchemeProduct[],
      pagination: pagination || {
        current_page: 1,
        per_page: items.length,
        total: items.length,
        last_page: 1,
        has_more: false,
      },
    };
  }

  async getSchemeById(id: number): Promise<SchemeDetail> {
    const response = await this.api.get(`/schemes/${id}`);
    const payload = response?.data?.data ?? response?.data;

    if (!response?.success || !payload) {
      throw new Error(response?.error || response?.message || 'Failed to load scheme detail');
    }

    return payload as SchemeDetail;
  }

  async createScheme(payload: SchemeSavePayload): Promise<{schemes_hdr_id: number}> {
    const response = await this.api.post('/schemes', payload);
    const data = response?.data?.data ?? response?.data;

    if (!response?.success || !data?.schemes_hdr_id) {
      throw new Error(response?.error || response?.message || 'Failed to create scheme');
    }

    return data as {schemes_hdr_id: number};
  }

  async updateScheme(id: number, payload: SchemeSavePayload): Promise<{schemes_hdr_id: number}> {
    const response = await this.api.put(`/schemes/${id}`, payload);
    const data = response?.data?.data ?? response?.data;

    if (!response?.success || !data?.schemes_hdr_id) {
      throw new Error(response?.error || response?.message || 'Failed to update scheme');
    }

    return data as {schemes_hdr_id: number};
  }

  async decideScheme(id: number, action: 'approve' | 'reject'): Promise<SchemeDecisionResponse> {
    const response = await this.api.post(`/schemes/${id}/decision`, {action});
    const data = response?.data?.data ?? response?.data;

    if (!response?.success || !data?.schemes_hdr_id) {
      throw new Error(response?.error || response?.message || 'Failed to update scheme approval');
    }

    return data as SchemeDecisionResponse;
  }
}

export default new SchemesService();
