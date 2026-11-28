import ApiService from './api';

const unwrap = <T>(response: any): T => {
  if (!response?.success) {
    throw new Error(response?.error || response?.data?.message || 'Purchase QC request failed.');
  }

  const body = response.data;
  if (body?.success === false) {
    throw new Error(body.message || 'Purchase QC request failed.');
  }

  return (body?.data ?? body) as T;
};

const query = (path: string, params: Record<string, any>) => {
  const values = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);

  return values.length ? `${path}?${values.join('&')}` : path;
};

class PurchaseQcService {
  async createContext(grnId: number | string, productId: number | string, poId?: number | string) {
    const response = await ApiService.get(query(`/qc/purchase/create-context/${grnId}/${productId}`, {
      po_id: poId,
    }));
    return unwrap<any>(response);
  }

  async detail(id: number | string) {
    return unwrap<any>(await ApiService.get(`/qc/purchase/${id}`));
  }

  async specification(params: {
    product_id: number | string;
    line_id: number | string;
    serial?: number | string;
    batch?: string;
    source?: string;
  }) {
    return unwrap<any>(await ApiService.get(query('/qc/purchase/popup-spec', params)));
  }

  async save(payload: Record<string, any>) {
    const response = await ApiService.post('/qc/purchase/save', payload);
    if (!response?.success || response.data?.success === false) {
      const error: any = new Error(response?.error || response?.data?.message || 'Purchase QC request failed.');
      error.code = response?.data?.code;
      error.pending = response?.data?.pending || [];
      throw error;
    }
    return (response.data?.data ?? response.data) as any;
  }

  async saveApprovalLine(payload: Record<string, any>) {
    return unwrap<any>(await ApiService.post('/qc/purchase/approval/save', payload));
  }

  async finalizeApproval(payload: Record<string, any>) {
    return unwrap<any>(await ApiService.post('/qc/purchase/approval/status', payload));
  }
}

export default new PurchaseQcService();
