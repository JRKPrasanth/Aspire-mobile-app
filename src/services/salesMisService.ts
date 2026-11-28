import apiClient from './api';

export interface MisFilterOptions {
  zones: Array<{ label: string; value: string }>;
  regions: Array<{ label: string; value: string }>;
  divisions: Array<{ label: string; value: string }>;
}

export interface GlobalMisFilterPayload {
  meta: {
    last_updated_at: string;
    data_upto: string;
    default_date_select: string;
  };
  filters: {
    zones: string[];
    regions: string[];
    regions_by_zone: Record<string, string[]>;
    states: string[];
    divisions: string[];
    default_date_select: string;
    min_date_select: string;
    max_date_select: string;
  };
}

export interface MonthwiseRow {
  month_key: string;
  month_label: string;
  previous_sale: number;
  current_sale: number;
  growth_percent: number;
}

export interface ChartData {
  label: string;
  growth_percent: number;
}

export interface ComparisonRow {
  group_key: string;
  group_label: string;
  item_key?: string;
  item_label?: string;
  previous_sale: number;
  current_sale: number;
  growth_percent: number;
}

export interface TrendRow {
  row_key: string;
  primary_label: string;
  secondary_label: string;
  months: Record<string, number>;
  total: number;
}

export interface MisMetadata {
  last_updated_at: string;
  data_upto: string;
  current_fy: string;
  previous_fy: string;
  month_caption: string;
  default_date_select: string;
}

export interface MisSummary {
  previous_total: number;
  current_total: number;
  growth_percent: number;
}

export interface PaginationInfo {
  page: number;
  per_page: number;
  total: number;
  last_page: number;
  has_more: boolean;
}

export interface MonthwiseResponse {
  success: boolean;
  data: {
    meta: MisMetadata;
    filters: {
      date_select: string;
      zone: string | null;
      region: string | null;
    };
    summary: MisSummary;
    rows: MonthwiseRow[];
    chart: ChartData[];
    pagination: PaginationInfo;
  };
}


export interface RegionwiseResponse {
  success: boolean;
  data: {
    meta: MisMetadata;
    filters: {
      date_select: string;
      zone: string | null;
      region: string | null;
    };
    summary: MisSummary;
    rows: ComparisonRow[];
    chart: ChartData[];
    pagination: PaginationInfo;
    labels?: {
      group?: string | null;
      item?: string | null;
    };
  };
}
export interface ZonewiseResponse {
  success: boolean;
  data: {
    meta: MisMetadata;
    filters: {
      date_select: string;
      zone: string | null;
      region: string | null;
    };
    summary: MisSummary;
    rows: ComparisonRow[];
    chart: ChartData[];
    pagination: PaginationInfo;
    labels?: {
      group?: string | null;
      item?: string | null;
    };
  };
}
export interface DistributorwiseResponse {
  success: boolean;
  data: {
    meta: MisMetadata;
    filters: {
      date_select: string;
      zone: string | null;
      region: string | null;
      state: string | null;
    };
    summary: MisSummary;
    distributor_rows: ComparisonRow[];
    distributor_pagination: PaginationInfo;
    product_rows: ComparisonRow[];
    product_pagination: PaginationInfo;
  };
}
export interface ProductwiseResponse {
  success: boolean;
  data: {
    meta: MisMetadata;
    filters: {
      date_select: string;
      zone: string | null;
      region: string | null;
      division: string | null;
    };
    summary: MisSummary;
    rows: ComparisonRow[];
    chart: ChartData[];
    pagination: PaginationInfo;
    labels?: {
      group?: string | null;
      item?: string | null;
    };
  };
}
export interface SalesTrendResponse {
  success: boolean;
  data: {
    meta: MisMetadata;
    filters: {
      date_select: string;
      zone: string | null;
      region: string | null;
    };
    summary: {
      grand_total: number;
      row_count: number;
    };
    months: string[];
    month_totals: Record<string, number>;
    rows: TrendRow[];
    pagination: PaginationInfo;
    labels?: {
      primary?: string | null;
      secondary?: string | null;
    };
  };
}
export interface DistributorTrendResponse {
  success: boolean;
  data: {
    meta: MisMetadata;
    filters: {
      date_select: string;
      zone: string | null;
      region: string | null;
    };
    summary: {
      grand_total: number;
      row_count: number;
    };
    months: string[];
    month_totals: Record<string, number>;
    rows: TrendRow[];
    pagination: PaginationInfo;
    labels?: {
      primary?: string | null;
      secondary?: string | null;
    };
  };
}

export interface BusinessMisFilterPayload {
  meta: {
    last_updated_at: string;
    data_upto: string;
    default_date_select: string;
  };
  filters: {
    zones: string[];
    regions: string[];
    regions_by_zone: Record<string, string[]>;
    states: string[];
    divisions: string[];
    default_date_select: string;
    min_date_select: string;
    max_date_select: string;
  };
  access_scope?: {
    employee_id?: string;
    group_id?: string;
    regions?: string[];
    zones?: string[];
    states?: string[];
  };
}

export interface BusinessMisSummary {
  row_count: number;
  sales_total?: number;
  target_total?: number;
  growth_percent?: number;
  target_achievement_percent?: number;
  secondary_sales_total?: number;
  secondary_target_total?: number;
  secondary_growth_percent?: number;
  secondary_target_achievement_percent?: number;
  person_productivity?: number;
  employee_cost_ratio_percent?: number;
  sample_cost_ratio_percent?: number;
  sales_return_ratio_percent?: number;
  pm_cost_ratio_percent?: number;
  transport_cost_ratio_percent?: number;
  free_cost_ratio_percent?: number;
  total_cost_ratio_percent?: number;
  total_sales_units?: number;
  total_manpower?: number;
  avg_productivity_units_per_person?: number;
}

export interface BusinessMisZonewiseRow {
  zone: string;
  region: string;
  target: number;
  sales: number;
  growth_percent: number;
  target_achievement_percent: number;
  person_productivity: number;
  employee_cost_ratio_percent: number;
  sample_cost_ratio_percent: number;
  sales_return_ratio_percent: number;
  pm_cost_ratio_percent: number;
  transport_cost_ratio_percent: number;
  free_cost_ratio_percent: number;
  total_cost_ratio_percent: number;
  secondary_sales: number;
  secondary_target: number;
  secondary_growth_percent: number;
  secondary_target_achievement_percent: number;
  doctor_coverage_avg: number;
  doctor_call_avg: number;
}

export interface BusinessMisStatewiseRow {
  state: string;
  region: string;
  target: number;
  sales: number;
  growth_percent: number;
  target_achievement_percent: number;
  person_productivity: number;
  employee_cost_ratio_percent: number;
  sample_cost_ratio_percent: number;
  sales_return_ratio_percent: number;
  pm_cost_ratio_percent: number;
  transport_cost_ratio_percent: number;
  free_cost_ratio_percent: number;
  total_cost_ratio_percent: number;
  secondary_sales: number;
  secondary_target: number;
  secondary_growth_percent: number;
  secondary_target_achievement_percent: number;
  doctor_coverage_avg: number;
  doctor_call_avg: number;
}

export interface BusinessMisPersonwiseRow {
  zone: string;
  division: string;
  state: string;
  product_name: string;
  sales_units: number;
  manpower: number;
  productivity_units_per_person: number;
}

export interface BusinessMisComparisonValueRow {
  zone?: string;
  state?: string;
  region: string;
  previous_sales: number;
  sales: number;
  target: number;
  manpower: number;
  employee_cost: number;
  sample_cost: number;
  sales_return: number;
  pm_cost: number;
  transport_cost: number;
  free_cost: number;
  total_cost: number;
  previous_secondary_sales: number;
  secondary_sales: number;
  secondary_target: number;
  doctor_coverage_avg: number;
  doctor_call_avg: number;
}

export interface BusinessMisValueSummary {
  row_count: number;
  previous_sales_total: number;
  sales_total: number;
  target_total: number;
  manpower_total: number;
  employee_cost_total: number;
  sample_cost_total: number;
  sales_return_total: number;
  pm_cost_total: number;
  transport_cost_total: number;
  free_cost_total: number;
  total_cost_total: number;
  previous_secondary_sales_total: number;
  secondary_sales_total: number;
  secondary_target_total: number;
  doctor_coverage_avg: number;
  doctor_call_avg: number;
}

export interface BusinessMisPersonwisePivotRow {
  division: string;
  product_name: string;
  values: Record<string, number>;
  row_total: number;
}

export interface BusinessMisZonewiseResponse {
  success: boolean;
  data: {
    meta: MisMetadata;
    filters: {
      date_select: string;
      zone: string | null;
      zones?: string[];
      region: string | null;
      regions?: string[];
    };
    summary: BusinessMisSummary;
    rows: BusinessMisZonewiseRow[];
    value_rows: BusinessMisComparisonValueRow[];
    pagination: PaginationInfo;
    value_pagination?: PaginationInfo;
    value_summary?: BusinessMisValueSummary;
    labels?: {
      primary?: string | null;
      secondary?: string | null;
    };
  };
}

export interface BusinessMisStatewiseResponse {
  success: boolean;
  data: {
    meta: MisMetadata;
    filters: {
      date_select: string;
      zone: string | null;
      zones?: string[];
      region: string | null;
      regions?: string[];
    };
    summary: BusinessMisSummary;
    rows: BusinessMisStatewiseRow[];
    value_rows: BusinessMisComparisonValueRow[];
    pagination: PaginationInfo;
    value_pagination?: PaginationInfo;
    value_summary?: BusinessMisValueSummary;
    labels?: {
      primary?: string | null;
      secondary?: string | null;
    };
  };
}

export interface BusinessMisPersonwiseResponse {
  success: boolean;
  data: {
    meta: MisMetadata;
    filters: {
      date_select: string;
      zone: string | null;
      zones?: string[];
      region: string | null;
      regions?: string[];
      state?: string | null;
      states?: string[];
      division?: string | null;
      divisions?: string[];
    };
    summary: BusinessMisSummary;
    rows: BusinessMisPersonwiseRow[];
    pagination: PaginationInfo;
    pivot_columns?: string[];
    pivot_rows?: BusinessMisPersonwisePivotRow[];
    pivot_totals?: Record<string, number>;
    pivot_pagination?: PaginationInfo;
  };
}
class SalesMisService {
  private baseUrl = '/mis/global';
  private businessMisBaseUrl = '/mis/business';

  /**
   * Get filter options (zones, regions, divisions)
   */
  async getFilterOptions(): Promise<MisFilterOptions> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/filter-options`);
      if (response.data.success) {
        return response.data.data;
      }
      throw new Error(response.data.message || 'Failed to fetch filter options');
    } catch (error) {
      console.error('Error fetching filter options:', error);
      throw error;
    }
  }

  async getGlobalMisFilters(): Promise<GlobalMisFilterPayload> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/filters`);
      if (response.data.success) {
        return response.data.data;
      }
      throw new Error(response.data.message || 'Failed to fetch Global MIS filters');
    } catch (error) {
      console.error('Error fetching Global MIS filters:', error);
      throw error;
    }
  }

  /**
   * Get Month Wise report
   */
  async getMonthwise(params: {
    zone?: string;
    zones?: string[];
    region?: string;
    regions?: string[];
    date_select?: string;
    page?: number;
    per_page?: number;
    search?: string;
    sort_by?: 'month' | 'previous_sale' | 'current_sale' | 'growth_percent';
    sort_order?: 'asc' | 'desc';
  }): Promise<MonthwiseResponse> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/monthwise`, { params });
      if (response.data.success) {
        return response.data;
      }
      throw new Error(response.data.message || 'Failed to fetch monthwise data');
    } catch (error) {
      console.error('Error fetching monthwise data:', error);
      throw error;
    }
  }

  /**
   * Get Zone Wise report
   */
  async getZonewise(params: {
    zone?: string;
    zones?: string[];
    region?: string;
    regions?: string[];
    date_select?: string;
    page?: number;
    per_page?: number;
    search?: string;
    sort_by?: 'zone' | 'previous_sale' | 'current_sale' | 'growth_percent';
    sort_order?: 'asc' | 'desc';
  }): Promise<ZonewiseResponse> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/zonewise`, { params });
      if (response.data.success) {
        return response.data;
      }
      throw new Error(response.data.message || 'Failed to fetch zonewise data');
    } catch (error) {
      console.error('Error fetching zonewise data:', error);
      throw error;
    }
  }

  /**
   * Get Region Wise report
   */
  async getRegionwise(params: {
    zone?: string;
    zones?: string[];
    region?: string;
    regions?: string[];
    date_select?: string;
    page?: number;
    per_page?: number;
    search?: string;
    sort_by?: 'region' | 'previous_sale' | 'current_sale' | 'growth_percent';
    sort_order?: 'asc' | 'desc';
  }): Promise<RegionwiseResponse> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/regionwise`, { params });
      if (response.data.success) {
        return response.data;
      }
      throw new Error(response.data.message || 'Failed to fetch regionwise data');
    } catch (error) {
      console.error('Error fetching regionwise data:', error);
      throw error;
    }
  }

  /**
   * Get Distributor Wise report
   */
  async getDistributorwise(params: {
    zone?: string;
    zones?: string[];
    region?: string;
    regions?: string[];
    state?: string;
    date_select?: string;
    page?: number;
    per_page?: number;
    distributor_page?: number;
    distributor_per_page?: number;
    distributor_search?: string;
    distributor_sort_by?: 'state' | 'distributor' | 'previous_sale' | 'current_sale' | 'growth_percent';
    distributor_sort_order?: 'asc' | 'desc';
    product_page?: number;
    product_per_page?: number;
    product_search?: string;
    product_sort_by?: 'distributor' | 'product' | 'previous_sale' | 'current_sale' | 'growth_percent';
    product_sort_order?: 'asc' | 'desc';
  }): Promise<DistributorwiseResponse> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/distributorwise`, { params });
      if (response.data.success) {
        return response.data;
      }
      throw new Error(response.data.message || 'Failed to fetch distributorwise data');
    } catch (error) {
      console.error('Error fetching distributorwise data:', error);
      throw error;
    }
  }

  /**
   * Get Product Wise report
   */
  async getProductwise(params: {
    zone?: string;
    zones?: string[];
    region?: string;
    regions?: string[];
    division?: string;
    date_select?: string;
    page?: number;
    per_page?: number;
    search?: string;
    sort_by?: 'division' | 'product' | 'previous_sale' | 'current_sale' | 'growth_percent';
    sort_order?: 'asc' | 'desc';
  }): Promise<ProductwiseResponse> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/productwise`, { params });
      if (response.data.success) {
        return response.data;
      }
      throw new Error(response.data.message || 'Failed to fetch productwise data');
    } catch (error) {
      console.error('Error fetching productwise data:', error);
      throw error;
    }
  }

  /**
   * Get Sales Trend report
   */
  async getSalesTrend(params: {
    zone?: string;
    zones?: string[];
    region?: string;
    regions?: string[];
    date_select?: string;
    page?: number;
    per_page?: number;
    search?: string;
    sort_by?: 'zone' | 'region' | 'total';
    sort_order?: 'asc' | 'desc';
  }): Promise<SalesTrendResponse> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/sales-trend`, { params });
      if (response.data.success) {
        return response.data;
      }
      throw new Error(response.data.message || 'Failed to fetch sales trend data');
    } catch (error) {
      console.error('Error fetching sales trend data:', error);
      throw error;
    }
  }

  /**
   * Get Distributor Trend report
   */
  async getDistributorTrend(params: {
    zone?: string;
    zones?: string[];
    region?: string;
    regions?: string[];
    date_select?: string;
    page?: number;
    per_page?: number;
    search?: string;
    sort_by?: 'zone' | 'distributor' | 'total';
    sort_order?: 'asc' | 'desc';
  }): Promise<DistributorTrendResponse> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/distributor-trend`, { params });
      if (response.data.success) {
        return response.data;
      }
      throw new Error(response.data.message || 'Failed to fetch distributor trend data');
    } catch (error) {
      console.error('Error fetching distributor trend data:', error);
      throw error;
    }
  }
  async getBusinessMisFilters(): Promise<BusinessMisFilterPayload> {
    try {
      const response = await apiClient.get(`${this.businessMisBaseUrl}/filters`);
      if (response.data.success) {
        return response.data.data;
      }
      throw new Error(response.data.message || 'Failed to fetch Business MIS filters');
    } catch (error) {
      console.error('Error fetching Business MIS filters:', error);
      throw error;
    }
  }

  async getBusinessZonewise(params: {
    zone?: string;
    zones?: string[];
    region?: string;
    regions?: string[];
    date_select?: string;
    page?: number;
    per_page?: number;
    search?: string;
    sort_by?: 'zone' | 'region' | 'sales' | 'target' | 'growth_percent' | 'target_achievement_percent' | 'secondary_sales' | 'doctor_coverage_avg';
    sort_order?: 'asc' | 'desc';
  }): Promise<BusinessMisZonewiseResponse> {
    try {
      const response = await apiClient.get(`${this.businessMisBaseUrl}/zonewise`, {params});
      if (response.data.success) {
        return response.data;
      }
      throw new Error(response.data.message || 'Failed to fetch Business MIS zonewise data');
    } catch (error) {
      console.error('Error fetching Business MIS zonewise data:', error);
      throw error;
    }
  }

  async getBusinessStatewise(params: {
    zone?: string;
    zones?: string[];
    region?: string;
    regions?: string[];
    date_select?: string;
    page?: number;
    per_page?: number;
    search?: string;
    sort_by?: 'state' | 'region' | 'sales' | 'target' | 'growth_percent' | 'target_achievement_percent' | 'secondary_sales' | 'doctor_coverage_avg';
    sort_order?: 'asc' | 'desc';
  }): Promise<BusinessMisStatewiseResponse> {
    try {
      const response = await apiClient.get(`${this.businessMisBaseUrl}/statewise`, {params});
      if (response.data.success) {
        return response.data;
      }
      throw new Error(response.data.message || 'Failed to fetch Business MIS statewise data');
    } catch (error) {
      console.error('Error fetching Business MIS statewise data:', error);
      throw error;
    }
  }

  async getBusinessPersonwise(params: {
    zone?: string;
    zones?: string[];
    region?: string;
    regions?: string[];
    state?: string;
    states?: string[];
    division?: string;
    divisions?: string[];
    date_select?: string;
    page?: number;
    per_page?: number;
    search?: string;
    sort_by?: 'zone' | 'division' | 'state' | 'product_name' | 'sales_units' | 'manpower' | 'productivity_units_per_person';
    sort_order?: 'asc' | 'desc';
  }): Promise<BusinessMisPersonwiseResponse> {
    try {
      const response = await apiClient.get(`${this.businessMisBaseUrl}/personwise`, {params});
      if (response.data.success) {
        return response.data;
      }
      throw new Error(response.data.message || 'Failed to fetch Business MIS personwise data');
    } catch (error) {
      console.error('Error fetching Business MIS personwise data:', error);
      throw error;
    }
  }
}

export default new SalesMisService();

