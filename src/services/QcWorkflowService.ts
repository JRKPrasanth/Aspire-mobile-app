import ApiService from './api';

export type QcWorkflowKey =
  | 'purchaseQc'
  | 'productionQc'
  | 'qualityIndent'
  | 'purchaseMove'
  | 'productionMove';

export interface QcWorkflowRow {
  id: number | string;
  listKey?: string;
  title: string;
  subtitle?: string;
  status?: string | null;
  meta?: string[];
  sortDate?: string | null;
  raw: any;
}

const WORKFLOW_ENDPOINTS: Record<QcWorkflowKey, {list: string}> = {
  purchaseQc: {list: '/qc/purchase/list'},
  productionQc: {list: '/qc/production/records'},
  qualityIndent: {list: '/qc/indent/list'},
  purchaseMove: {list: '/qc/purchase-move/list'},
  productionMove: {list: '/qc/production-move/list'},
};

class QcWorkflowService {
  private formatReference(prefix: string, value: any) {
    if (value === null || value === undefined || value === '') {
      return prefix;
    }

    return `${prefix}-${String(value).replace(/^[A-Za-z]+[-\s]*/u, '')}`;
  }

  async list(workflow: QcWorkflowKey, params: Record<string, any> = {}) {
    const path = this.buildPath(WORKFLOW_ENDPOINTS[workflow].list, params);
    return ApiService.get(path);
  }

  async getDetail(workflow: QcWorkflowKey, id: number | string, params: Record<string, any> = {}) {
    switch (workflow) {
      case 'purchaseQc':
        return ApiService.get(`/qc/purchase/${id}`);
      case 'productionQc':
        return ApiService.get(this.buildPath(`/qc/production/${id}`, params));
      case 'qualityIndent':
        return ApiService.get(this.buildPath(`/qc/indent/${id}`, params));
      case 'purchaseMove':
        return ApiService.get(this.buildPath(`/qc/purchase-move/create-context/${id}`, params));
      case 'productionMove':
        return ApiService.get(this.buildPath(`/qc/production-move/create-context/${id}`, params));
      default:
        return {success: false, error: 'Unsupported workflow'};
    }
  }

  async listSources(workflow: QcWorkflowKey, params: Record<string, any> = {}) {
    switch (workflow) {
      case 'purchaseQc':
        return ApiService.get(this.buildPath('/qc/purchase/grn-list', params));
      case 'productionQc':
        return ApiService.get(this.buildPath('/qc/production/source-list', params));
      default:
        return {success: false, error: 'Source list is not supported for this workflow'};
    }
  }

  async getCreateContext(workflow: QcWorkflowKey, params: Record<string, any>) {
    switch (workflow) {
      case 'purchaseQc': {
        const {grnId, productId, poId} = params;
        return ApiService.get(
          this.buildPath(`/qc/purchase/create-context/${grnId}/${productId}`, poId ? {po_id: poId} : {})
        );
      }
      case 'productionQc': {
        const {qaSubmitId, type} = params;
        return ApiService.get(
          this.buildPath(`/qc/production/create-context/${qaSubmitId}`, type ? {type} : {})
        );
      }
      default:
        return {success: false, error: 'Create context is not supported for this workflow'};
    }
  }

  async saveProductionQc(payload: Record<string, any>) {
    return ApiService.post('/qc/production/save', payload);
  }

  async getPurchaseMoveLines(id: number | string, qualityCheck: 'Yes' | 'No') {
    return ApiService.get(this.buildPath(`/qc/purchase-move/move-lines/${id}`, {quality_check: qualityCheck}));
  }

  async getQualityIndentRemainingMaterials(qualitySpecTrxHdrId: number | string, source: string = 'qualityreduce') {
    return ApiService.get(
      this.buildPath(`/qc/indent/remaining-materials/${qualitySpecTrxHdrId}`, {source})
    );
  }

  normalizeRows(workflow: QcWorkflowKey, items: any[]): QcWorkflowRow[] {
    return items.map((item, index) => {
      switch (workflow) {
        case 'purchaseQc':
          return {
            id: item.qc_header_id ?? item.qc_line_id ?? index,
            listKey: `purchaseQc-${item.qc_header_id ?? 'hdr'}-${item.qc_line_id ?? index}-${index}`,
            title: item.qc_number || this.formatReference('QC', item.qc_header_id),
            subtitle: item.product_name || item.concatenated_product || item.product_code,
            status: item.qc_status || item.approval_status || '',
            meta: [
              item.approval_status_label ? `Approval: ${item.approval_status_label}` : '',
              [
                item.grn_number ? `GRN: ${item.grn_number}` : '',
                item.po_number ? `PO: ${item.po_number}` : '',
              ].filter(Boolean).join('   '),
              item.supplier_name ? `Supplier: ${item.supplier_name}` : '',
            ].filter(Boolean),
            sortDate: item.created_at || item.qc_date || item.grn_date || null,
            raw: item,
          };

        case 'productionQc':
          return {
            id: item.qa_submitstage_trx_hdr_id ?? item.quality_spec_trx_hdr_id ?? index,
            listKey: `productionQc-${item.qa_submitstage_trx_hdr_id ?? 'hdr'}-${item.quality_spec_trx_hdr_id ?? index}-${index}`,
            title: item.reference_no || `QA ${item.qa_submitstage_trx_hdr_id ?? ''}`,
            subtitle: item.product_name || item.concatenated_product || item.product_code,
            status: item.qa_status || item.header_status || '',
            meta: [
              item.job_no ? `Job: ${item.job_no}` : '',
              item.batch_no ? `Batch: ${item.batch_no}` : '',
              item.quality_type ? `Type: ${item.quality_type}` : '',
            ].filter(Boolean),
            sortDate: item.created_at || item.qa_submit_date || item.submit_date || null,
            raw: item,
          };

        case 'qualityIndent':
          return {
            id: item.quality_indent_hdr_id ?? index,
            listKey: `qualityIndent-${item.quality_indent_hdr_id ?? index}-${index}`,
            title: item.indent_name || `Indent ${item.quality_indent_hdr_id ?? ''}`,
            subtitle: item.remarks || 'Quality indent',
            status: item.issue_status === 1 ? 'Issued' : 'Open',
            meta: [item.indent_date ? `Date: ${item.indent_date}` : ''].filter(Boolean),
            sortDate: item.created_at || item.indent_date || null,
            raw: item,
          };

        case 'purchaseMove':
          return {
            id: item.qc_line_id || item.grn_line_id || index,
            listKey: `purchaseMove-${item.qc_line_id ?? item.grn_line_id ?? index}-${index}`,
            title: item.qc_number || item.grn_number || `Move ${index + 1}`,
            subtitle: item.concatenated_product || item.product_name || item.product_code,
            status: item.quality_check || '',
            meta: [
              item.po_number ? `PO: ${item.po_number}` : '',
              item.supplier_name ? `Supplier: ${item.supplier_name}` : '',
              item.due_days !== undefined ? `Due days: ${item.due_days}` : '',
            ].filter(Boolean),
            sortDate: item.created_at || item.grn_date || null,
            raw: item,
          };

        case 'productionMove':
          return {
            id: item.qa_submitstage_trx_hdr_id || index,
            listKey: `productionMove-${item.qa_submitstage_trx_hdr_id ?? index}-${index}`,
            title: item.reference_no || `Move ${item.qa_submitstage_trx_hdr_id ?? ''}`,
            subtitle: item.concatenated_product || item.product_name || item.product_code,
            status: item.qa_status || '',
            meta: [
              item.job_no ? `Job: ${item.job_no}` : '',
              item.batch_no ? `Batch: ${item.batch_no}` : '',
              item.production_qty ? `Qty: ${item.production_qty}` : '',
            ].filter(Boolean),
            sortDate: item.created_at || item.submit_date || null,
            raw: item,
          };

        default:
          return {
            id: index,
            listKey: `workflow-${index}`,
            title: 'Workflow Item',
            subtitle: '',
            status: '',
            meta: [],
            raw: item,
          };
      }
    });
  }

  private buildPath(basePath: string, params: Record<string, any> = {}) {
    const query = Object.keys(params)
      .filter((key) => params[key] !== '' && params[key] !== undefined && params[key] !== null)
      .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
      .join('&');

    return query ? `${basePath}?${query}` : basePath;
  }
}

export default new QcWorkflowService();
