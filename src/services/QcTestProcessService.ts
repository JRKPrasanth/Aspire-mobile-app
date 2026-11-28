import ApiService from './api';

export type QcTestSource = 'purchase';
export type QcTestMode = 'DIRECT' | 'EXPERIMENT';
export type QcResultInputType = 'VISUAL' | 'NUMBER' | 'TEXT';
export type QcProcessAction = 'draft' | 'next' | 'final';

export type QcTestContext = {
  source: QcTestSource;
  sourceLineId: number | string;
  productId: number | string;
  specificationLineId: number | string;
  batchNumber: string;
  serialNumber: number | string;
};

export type QcTestLine = {
  id: number;
  line_no: number;
  subject_type: 'DIRECT_PARAMETER' | 'ELEMENT';
  name: string;
  standard_quantity?: number | string | null;
  actual_quantity?: number | string | null;
  result_status?: string | null;
  result_value?: string | null;
  uom_code?: string | null;
  observation?: string | null;
  required: boolean;
};

export type QcTestProcess = {
  id: number;
  process_no: number;
  status: 'DRAFT' | 'SAVED' | 'COMPLETED' | 'FINALIZED';
  editable: boolean;
  version_no: number;
  parameter_name: string;
  test_mode: QcTestMode;
  result_input_type: QcResultInputType;
  spec_criteria?: string | null;
  spec_value_from?: string | null;
  spec_value_to?: string | null;
  uom_code?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  test_started_at?: string | null;
  test_completed_at?: string | null;
  test_duration_minutes?: number | null;
  process_remarks?: string | null;
  final_measurement?: string | null;
  lines: QcTestLine[];
  equipment: Array<{machine_hdr_id: number; label?: string; name?: string}>;
};

export type QcTestWorkspace = {
  context_key: string;
  finalized: boolean;
  active_process_id: number | null;
  minimum_test_started_at?: string | null;
  processes: QcTestProcess[];
};

const unwrap = <T>(response: any): T => {
  if (!response?.success) {
    throw new Error(response?.error || response?.data?.message || 'QC Test Process request failed.');
  }

  const body = response.data;
  if (body?.success === false) {
    throw new Error(body.message || 'QC Test Process request failed.');
  }

  return (body?.data ?? body) as T;
};

class QcTestProcessService {
  async pendingReminders() {
    const response = await ApiService.get('/qc/purchase/process-reminders/pending');
    return unwrap<any[]>(response);
  }

  private base(source: QcTestSource) {
    if (source === 'purchase') return '/qc/purchase/test-process';
    throw new Error(`Unsupported QC Test Process source: ${source}`);
  }

  async open(context: QcTestContext) {
    const response = await ApiService.post(
      `${this.base(context.source)}/${context.specificationLineId}/workspace`,
      {
        grn_line_id: context.sourceLineId,
        product_id: context.productId,
        batch_number: context.batchNumber,
        serial_number: context.serialNumber,
      },
    );
    return unwrap<QcTestWorkspace>(response);
  }

  async view(source: QcTestSource, processId: number | string) {
    return unwrap<QcTestWorkspace>(
      await ApiService.get(`${this.base(source)}/${processId}/view`),
    );
  }

  async save(source: QcTestSource, processId: number | string, payload: Record<string, any>) {
    const response = await ApiService.post(`${this.base(source)}/${processId}/save`, payload);
    if (!response?.success || response.data?.success === false) {
      throw new Error(response?.error || response?.data?.message || 'Unable to save QC Test Process.');
    }
    return response.data as {
      status: string;
      message: string;
      final_measurement?: string | null;
      specification_line_id?: number;
      data: QcTestWorkspace;
    };
  }

  async searchEquipment(source: QcTestSource, search = '') {
    const suffix = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
    const response = await ApiService.get(`${this.base(source)}/equipment/search${suffix}`);
    if (!response?.success) {
      throw new Error(response?.error || 'Unable to search lab equipment.');
    }
    return (response.data?.results || response.data?.data?.results || []) as Array<{
      id: number;
      text: string;
    }>;
  }
}

export default new QcTestProcessService();
