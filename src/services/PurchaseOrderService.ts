/**
 * PurchaseOrderService.ts
 * 
 * Service for all Purchase Order API calls
 * Reuses master data endpoints from Purchase Quotation API
 * 
 * Synced with: Laravel API (/api/purchase/orders/*)
 */
import ApiService from './api';
import purchaseQuoteService, { PaginatedProductsResponse } from './PurchaseQuoteService';

class PurchaseOrderService {
  /**
   * Get all purchase orders
   */
  async getAllOrders(page: number = 1, perPage: number = 20) {
    return ApiService.get(`/purchase/orders/all?page=${page}&per_page=${perPage}`);
  }

  /**
   * Get pending orders for approval
   */
  async getPendingOrders(page: number = 1, perPage: number = 20) {
    return ApiService.get(`/purchase/orders/pending?page=${page}&per_page=${perPage}`);
  }

  /**
   * Get order by ID
   */
  async getOrderById(id: number) {
    return ApiService.get(`/purchase/orders/${id}`);
  }

  /**
   * Create new order
   */
  async createOrder(payload: any) {
    return ApiService.post('/purchase/orders', payload);
  }

  /**
   * Update existing order
   */
  async updateOrder(id: number, payload: any) {
    return ApiService.put(`/purchase/orders/${id}`, payload);
  }

  /**
   * Delete order
   */
  async deleteOrder(id: number) {
    return ApiService.delete(`/purchase/orders/${id}`);
  }

  /**
   * Approve or reject order
   */
  async approveRejectOrder(id: number, decision: 'APPROVED' | 'REJECTED', comments?: string) {
    return ApiService.post(`/purchase/orders/${id}/approve`, {
      decision,
      comments: comments || '',
    });
  }

  // ============================================================
  // REUSE MASTER DATA FROM PURCHASE QUOTATION SERVICE
  // ============================================================

  /**
   * Get all suppliers
   */
  async getSuppliers() {
    return purchaseQuoteService.getSuppliers();
  }

  /**
   * Get supplier  details with sites, payment terms, etc.
   */
  async getSupplierDetails(supplierId: number) {
    return purchaseQuoteService.getComprehensiveSupplierDetails(supplierId);
  }

  /**
   * Get supplier sites
   */
  async getSupplierSites(supplierId: number) {
    // PurchaseQuoteService uses comprehensive endpoint which includes sites
    // For individual site fetch, we'll extract from comprehensive or call supplier endpoint
    try {
      const details = await purchaseQuoteService.getComprehensiveSupplierDetails(supplierId);
      return { success: true, data: { data: details.sites || [] } };
    } catch (error) {
      console.error('[PurchaseOrderService] Error getting supplier sites:', error);
      throw error;
    }
  }

  /**
   * Get products (with optional supplier and pricelist filters)
   */
  async getProducts(supplierId?: number, pricelistId?: number, search?: string) {
    // Use supplier products endpoint if supplierId provided
    if (supplierId) {
      return this.getSupplierProducts(supplierId, undefined, undefined, search);
    }
    // Otherwise would need a generic products endpoint (not available in current API)
    return [];
  }

  /**
   * Get supplier products
   */
  async getSupplierProducts(supplierId: number, supplierSiteId?: number, quotationType?: 'STANDARD' | 'LABOUR', search?: string) {
    return purchaseQuoteService.getSupplierProducts(supplierId, supplierSiteId, quotationType, search);
  }

  /**
   * Get PAGINATED supplier products for Purchase Order (server-side search)
   *
   * Endpoint: GET /purchase/order/supplier/{supplierId}/products
   * Supports infinite-scroll: call page 1 on open/search, increment page on end-reached.
   *
   * @param supplierId       - Supplier ID
   * @param supplierSiteId   - Optional: for tax group resolution
   * @param page             - Page number (1-based)
   * @param perPage          - Items per page (default 50, max 100)
   * @param search           - Search term
   * @param pricelistId      - Optional: Supplier pricelist for unit_price
   * @param quotationType    - STANDARD | LABOUR
   */
  async getOrderSupplierProductsPaginated(
    supplierId: number,
    supplierSiteId?: number,
    page: number = 1,
    perPage: number = 50,
    search?: string,
    pricelistId?: number,
    quotationType: 'STANDARD' | 'LABOUR' = 'STANDARD'
  ): Promise<PaginatedProductsResponse> {
    try {
      const params: Record<string, any> = {
        page,
        per_page: perPage,
        quotation_type: quotationType,
      };
      if (supplierSiteId) params.supplier_site_id = supplierSiteId;
      if (search && search.trim()) params.search = search.trim();
      if (pricelistId) params.pricelist_id = pricelistId;

      const endpoint = `/purchase/order/supplier/${supplierId}/products`;
      console.log('[PurchaseOrderService] getOrderSupplierProductsPaginated', endpoint, params);
      const response = await ApiService.get(endpoint, { params });

      if (response.success && response.data) {
        const raw = response.data;
        const body = raw.data !== undefined && !Array.isArray(raw.data) ? raw : raw;
        const items = Array.isArray(body.data) ? body.data : [];
        const pagination = body.pagination ?? {
          current_page: page,
          per_page: perPage,
          total: items.length,
          last_page: 1,
          has_more: false,
        };
        return { data: items, pagination };
      }
      throw new Error(response.error || 'Failed to fetch paginated products');
    } catch (error) {
      console.error('[PurchaseOrderService] Error fetching paginated products:', error);
      throw error;
    }
  }

  /**
   * Get product details
   */
  async getProductDetails(productId: number, supplierId?: number, supplierSiteId?: number, quotationType?: 'STANDARD' | 'LABOUR') {
    // PurchaseQuoteService requires supplierId and supplierSiteId
    if (!supplierId) {
      throw new Error('Supplier ID required for product details');
    }
    if (!supplierSiteId) {
      throw new Error('Supplier site ID required for product details');
    }
    return purchaseQuoteService.getProductDetails(productId, supplierId, supplierSiteId, quotationType);
  }

  /**
   * Get freight carriers
   */
  async getFreightCarriers() {
    // Use API directly for freight carriers
    try {
      const response = await ApiService.get('/purchase/freight-carriers');
      if (response?.success && response.data) {
        const data = response.data;
        if (data.data && Array.isArray(data.data)) return data.data;
        if (Array.isArray(data)) return data;
      }
      return [];
    } catch (error) {
      console.error('[PurchaseOrderService] Error fetching freight carriers:', error);
      return [];
    }
  }

  /**
   * Get payment terms
   */
  async getPaymentTerms() {
    return purchaseQuoteService.getPaymentTerms();
  }

  /**
   * Get payment methods
   */
  async getPaymentMethods() {
    return purchaseQuoteService.getPaymentMethods();
  }

  /**
   * Get insurance terms
   */
  async getInsuranceTerms() {
    try {
      const response = await ApiService.get('/purchase/insurance-terms');
      if (response?.success && response.data) {
        const data = response.data;
        if (data.data && Array.isArray(data.data)) return data.data;
        if (Array.isArray(data)) return data;
      }
      return [];
    } catch (error) {
      console.error('[PurchaseOrderService] Error fetching insurance terms:', error);
      return [];
    }
  }

  /**
   * Get delivery terms
   */
  async getDeliveryTerms() {
    return purchaseQuoteService.getDeliveryTerms();
  }

  /**
   * Get freight terms (FOB points)
   */
  async getFreightTerms() {
    return purchaseQuoteService.getFreightTerms();
  }

  /**
   * Get tax groups
   */
  async getTaxGroups() {
    return purchaseQuoteService.getTaxGroups();
  }

  /**
   * Get tax details for product/HSN
   */
  async getTaxDetails(hsnCodeId?: number, taxGroupId?: number) {
    try {
      const queryParts: string[] = [];
      if (hsnCodeId) queryParts.push(`hsn_code_id=${hsnCodeId}`);
      if (taxGroupId) queryParts.push(`tax_group_id=${taxGroupId}`);
      const query = queryParts.length > 0 ? '?' + queryParts.join('&') : '';
      const response = await ApiService.get(`/purchase/tax-details${query}`);
      if (response?.success && response.data) {
        return response.data;
      }
      return null;
    } catch (error) {
      console.error('[PurchaseOrderService] Error fetching tax details:', error);
      return null;
    }
  }

  /**
   * Get HSN codes
   */
  async getHsnCodes(search?: string) {
    try {
      const query = search ? `?search=${encodeURIComponent(search)}` : '';
      const response = await ApiService.get(`/purchase/hsn-codes${query}`);
      if (response?.success && response.data) {
        const data = response.data;
        if (data.data && Array.isArray(data.data)) return data.data;
        if (Array.isArray(data)) return data;
      }
      return [];
    } catch (error) {
      console.error('[PurchaseOrderService] Error fetching HSN codes:', error);
      return [];
    }
  }

  /**
   * Get projects
   */
  async getProjects() {
    return purchaseQuoteService.getProjects();
  }

  /**
   * Get UOM codes
   */
  async getUomCodes() {
    try {
      const response = await ApiService.get('/purchase/uom-codes');
      if (response?.success && response.data) {
        const data = response.data;
        if (data.data && Array.isArray(data.data)) return data.data;
        if (Array.isArray(data)) return data;
      }
      return [];
    } catch (error) {
      console.error('[PurchaseOrderService] Error fetching UOM codes:', error);
      return [];
    }
  }

  /**
   * Get locations (bill to / ship to)
   */
  async getLocations() {
    try {
      const response = await ApiService.get('/purchase/locations');
      if (response?.success && response.data) {
        const data = response.data;
        if (data.data && Array.isArray(data.data)) return data.data;
        if (Array.isArray(data)) return data;
      }
      return [];
    } catch (error) {
      console.error('[PurchaseOrderService] Error fetching locations:', error);
      return [];
    }
  }

  /**
   * Get location address by ID
   */
  async getLocationAddressById(locationId: number) {
    try {
      const response = await ApiService.get(`/purchase/location/${locationId}/address`);
      if (response?.success && response.data) {
        return response.data;
      }
      return null;
    } catch (error) {
      console.error('[PurchaseOrderService] Error fetching location address:', error);
      return null;
    }
  }

  /**
   * Get product previous cost/pricing
   */
  async getProductPreviousCost(productId: number) {
    return purchaseQuoteService.getProductPreviousCost(productId);
  }

  /**
   * Validate an APPROVED quotation and fetch all its data for PO pre-population.
   *
   * Endpoint: GET /api/purchase/quotes/{id}/prepare-po
   *
   * Returns:
   *   { success, data: { quotation, lines, bill_to_address, ship_to_address } }
   *
   * Errors (422): not approved, or PO already exists for this quotation.
   */
  async prepareOrderFromQuotation(quotationId: number) {
    return ApiService.get(`/purchase/quotes/${quotationId}/prepare-po`);
  }
}

export default new PurchaseOrderService();
