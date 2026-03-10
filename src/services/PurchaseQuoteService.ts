/**
 * PurchaseQuoteService.ts
 * 
 * Service for all Purchase Quotation API calls
 * Uses consolidated API endpoints for optimal performance
 * 
 * Synced with: Laravel API (/api/purchase/*)
 * Web Form: resources/views/purchasequotation/form.blade.php
 */
import ApiService from './api';

export interface Supplier {
  supplier_id: number;
  supplier_number: string;
  supplier_name: string;
}

export interface SupplierSite {
  supplier_site_id: number;
  supplier_site_number: string;
  supplier_site_name: string;
  primary_address: string;
  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
}

export interface PaymentTerm {
  payment_terms_id: number;
  payment_terms_number: string;
  payment_terms_name: string;
}

export interface PaymentMethod {
  payment_methods_id: number;
  payment_methods_number: string;
  payment_methods_name: string;
}

export interface InsuranceTerm {
  insurance_term_id: number;
  insurance_term_number: string;
  insurance_term_name: string;
}

export interface DeliveryTerm {
  delivery_terms_id: number;
  delivery_terms_number: string;
  delivery_terms_name: string;
}

export interface FreightCarrier {
  frieghtcarriers_id: number;
  frieghtcarriers_number?: string;
  frieghtcarriers_name: string;
}

export interface Location {
  location_id: number;
  location_name: string;
  address: string;
  city_name: string;
  state_name: string;
  country_name: string;
  pincode: string;
}

export interface Pricelist {
  pricelist_hdr_id: number;
  pricelist_number: string;
  pricelist_name: string;
  currency_id: number;
}

export interface ComprehensiveSupplierDetails {
  supplier: Supplier;
  sites: SupplierSite[];
  primary_site: SupplierSite;
  freight_carriers: FreightCarrier[];
  payment_terms: PaymentTerm[];
  payment_methods: PaymentMethod[];
  insurance_terms: InsuranceTerm[];
  delivery_terms: DeliveryTerm[];
  bill_to_location: Location;
  ship_to_location: Location;
  pricelist: Pricelist;
}

export interface Product {
  product_id: number;
  product_code: string;
  concatenated_product: string;
  product_name: string;
  uom_code_id: number;
  hsn_code: string;
  unit_price: number;
  manufacturer_part_no: string;
  tax_group_id: number;
  tax_percentage: number;
  min_order_qty: number;
  max_order_qty: number;
}

export interface PaginationMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  has_more: boolean;
}

export interface PaginatedProductsResponse {
  data: Product[];
  pagination: PaginationMeta;
}

export interface QuotationLineItem {
  line_number?: number;
  product_id: number;
  product_code: string;
  concatenated_product: string;
  qty: number;
  unit_price: number;
  discount_percentage?: number;
  discount_amount?: number;
  tax_group_id: number;
  tax_percentage: number;
  hsn_code: string;
  manufacturer_part_no?: string;
  promised_delivery_date: string;
  comments?: string;
  line_total?: number;
}

export interface CreateQuotationPayload {
  quotation_type: 'STANDARD' | 'LABOUR';
  supplier_id: number;
  supplier_site_id: number;
  quote_pricelist_id: number;
  supplier_quotation_date: string;
  promised_delivery_date: string;
  payment_term_id: number;
  default_payment_method_id: number;
  delivery_terms_id: number;
  insurance_term_id: number;
  frieghtcarriers_id?: number;
  bill_to_location_id?: number;
  ship_to_location_id?: number;
  remarks?: string;
  lines: QuotationLineItem[];
}

class PurchaseQuoteService {
  private api: any = ApiService;
  private baseURL = ''; // Empty because api.ts baseURL already includes '/api'

  /**
   * Get comprehensive supplier details
   * 
   * Returns: supplier info, sites, payment terms, delivery terms, 
   *          insurance, freight carriers, addresses, and pricelist
   * 
   * Performance: Single API call instead of 8-10 individual calls
   * 
   * @param supplierId - Supplier ID
   * @returns Promise<ComprehensiveSupplierDetails>
   */
  async getComprehensiveSupplierDetails(
    supplierId: number
  ): Promise<ComprehensiveSupplierDetails> {
    try {
      const endpoint = `/purchase/supplier/${supplierId}/comprehensive`;
      console.log('[PurchaseQuoteService] Fetching supplier details:', endpoint);
      const response = await this.api.get(endpoint);
      
      if (response.success && response.data) {
        // Handle nested data structure: { data: {...}, status: "success" }
        const data = response.data;
        if (data.data && typeof data.data === 'object') {
          return data.data;
        }
        if (data.supplier && typeof data === 'object') {
          return data;
        }
        throw new Error('Invalid supplier details format');
      }
      throw new Error(response.error || 'Failed to fetch supplier details');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching supplier details:', error);
      throw error;
    }
  }

  /**
   * Get supplier-based products with pricing
   * 
   * Returns: Products with supplier-specific pricing, manufacturer part numbers,
   *          tax group based on supplier site, and order quantity limits
   * 
   * @param supplierId - Supplier ID
   * @param supplierSiteId - Optional: Supplier site ID for tax calculation
   * @param quotationType - Optional: STANDARD or LABOUR (default: STANDARD)
   * @param search - Optional: Search term for products
   * @returns Promise<Product[]>
   */
  async getSupplierProducts(
    supplierId: number,
    supplierSiteId?: number,
    quotationType: 'STANDARD' | 'LABOUR' = 'STANDARD',
    search?: string,
    pricelistId?: number
  ): Promise<Product[]> {
    try {
      const params: any = {
        quotation_type: quotationType,
      };
      
      if (supplierSiteId) {
        params.supplier_site_id = supplierSiteId;
      }
      
      if (search) {
        params.search = search;
      }

      if (pricelistId) {
        params.pricelist_id = pricelistId;
      }

      const endpoint = `/purchase/supplier/${supplierId}/products`;
      const response = await this.api.get(endpoint, { params: params });
      
      if (response.success && response.data) {
        // Handle nested data structure: { data: [...], status: "success" }
        const data = response.data;
        if (data.data && Array.isArray(data.data)) {
          return data.data;
        }
        if (Array.isArray(data)) {
          return data;
        }
        throw new Error('Invalid products data format');
      }
      throw new Error(response.error || 'Failed to fetch products');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching products:', error);
      throw error;
    }
  }

  /**
   * Get PAGINATED supplier products for Purchase Quotation (server-side search)
   *
   * Endpoint: GET /purchase/quotation/supplier/{supplierId}/products
   * Supports infinite-scroll: call page 1 on open/search, increment page on end-reached.
   *
   * @param supplierId       - Supplier ID
   * @param supplierSiteId   - Optional: for tax group resolution
   * @param page             - Page number (1-based)
   * @param perPage          - Items per page (default 50, max 100)
   * @param search           - Search term (product name or code)
   * @param pricelistId      - Optional: Supplier pricelist for unit_price lookup
   * @param quotationType    - STANDARD | LABOUR
   * @returns Promise<PaginatedProductsResponse>
   */
  async getQuotationSupplierProductsPaginated(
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

      const endpoint = `/purchase/quotation/supplier/${supplierId}/products`;
      console.log('[PurchaseQuoteService] getQuotationSupplierProductsPaginated', endpoint, params);
      const response = await this.api.get(endpoint, { params });

      if (response.success && response.data) {
        const raw = response.data;
        // Unwrap if nested: { data: { data: [...], pagination: {...} } }
        const body = raw.data !== undefined && !Array.isArray(raw.data) ? raw : raw;
        const items: Product[] = Array.isArray(body.data) ? body.data : [];
        const pagination: PaginationMeta = body.pagination ?? {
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
      console.error('[PurchaseQuoteService] Error fetching paginated products:', error);
      throw error;
    }
  }

  /**
   * Get all suppliers for dropdown
   * 
   * @returns Promise<Supplier[]>
   */
  async getSuppliers(): Promise<Supplier[]> {
    try {
      const endpoint = `/purchase/suppliers`;
      console.log('[PurchaseQuoteService] Fetching suppliers list:', endpoint);
      const response = await this.api.get(endpoint);
      
      if (response.success && response.data) {
        // Handle nested data structure: { data: [...], status: "success" }
        const data = response.data;
        if (data.data && Array.isArray(data.data)) {
          return data.data;
        }
        if (Array.isArray(data)) {
          return data;
        }
        throw new Error('Invalid suppliers data format');
      }
      throw new Error(response.error || 'Failed to fetch suppliers');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching suppliers:', error);
      throw error;
    }
  }

  /**
   * Get all payment terms
   * 
   * @returns Promise<PaymentTerm[]>
   */
  async getPaymentTerms(): Promise<PaymentTerm[]> {
    const endpoint = `/purchase/payment-terms`;
    try {
      const response = await this.api.get(endpoint);

      if (response?.success && response.data) {
        return response.data;
      }

      // Log detailed API response for debugging (helps when backend returns non-200 payload)
      console.error('[PurchaseQuoteService] getPaymentTerms - API returned error', {
        endpoint,
        response,
      });

      throw new Error(response?.error || response?.message || 'Failed to fetch payment terms');
    } catch (error: any) {
      // Include call stack and endpoint in logs to help trace caller
      console.error('[PurchaseQuoteService] Error fetching payment terms', {
        endpoint,
        message: error?.message,
        stack: error?.stack,
      });
      // Prints where this function was called from
      console.trace('[PurchaseQuoteService] getPaymentTerms call stack');
      throw error;
    }
  }

  /**
   * Get all payment methods
   *
   * @returns Promise<PaymentMethod[]>
   */
  async getPaymentMethods(): Promise<PaymentMethod[]> {
    try {
      const endpoint = `/purchase/payment-methods`;
      const response = await this.api.get(endpoint);

      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.error || 'Failed to fetch payment methods');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching payment methods:', error);
      throw error;
    }
  }

  /**
   * Get all delivery terms
   * 
   * @returns Promise<DeliveryTerm[]>
   */
  async getDeliveryTerms(): Promise<DeliveryTerm[]> {
    try {
      const endpoint = `/purchase/delivery-terms`;
      const response = await this.api.get(endpoint);
      
      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.error || 'Failed to fetch delivery terms');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching delivery terms:', error);
      throw error;
    }
  }

  /**
   * Get all freight terms (FOB points)
   * 
   * @returns Promise<any[]>
   */
  async getFreightTerms(): Promise<any[]> {
    try {
      const endpoint = `/purchase/freight-terms`;
      const response = await this.api.get(endpoint);
      
      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.error || 'Failed to fetch freight terms');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching freight terms:', error);
      throw error;
    }
  }

  /**
   * Create purchase quotation
   * 
   * @param payload - Quotation data with header and line items
   * @returns Promise with quotation response
   */
  async createQuotation(payload: CreateQuotationPayload): Promise<any> {
    try {
      const endpoint = `/purchase/quote`;
      console.log('[PurchaseQuoteService] Creating quotation:', endpoint);
      const response = await this.api.post(endpoint, payload);
      console.log('[PurchaseQuoteService] Create quotation raw response:', JSON.stringify(response));
      
      // api.ts wraps response in {success: true/false, data: <php_response>, error: ...}
      // Handle error responses first
      if (!response?.success) {
        // API returned error (e.g., 500 status)
        const errorMsg = response?.error || response?.data?.error || response?.data?.message || 'Failed to create quotation';
        console.error('[PurchaseQuoteService] API error:', errorMsg);
        throw new Error(errorMsg);
      }
      
      // PHP returns {status: "success", id: ..., quotation_no: ...}
      if (response.data) {
        const phpResponse = response.data;
        if (phpResponse?.status === 'success') {
          return { 
            success: true, 
            data: phpResponse, 
            message: phpResponse.message || 'Quotation created successfully',
            id: phpResponse.id,
            quotation_id: phpResponse.id, // backward compatible alias
            quotation_no: phpResponse.quotation_no
          };
        } else if (phpResponse?.status === 'error') {
          throw new Error(phpResponse.error || phpResponse.message || 'Failed to create quotation');
        }
        // If no status field, assume data is the actual response
        return { success: true, data: phpResponse, message: response.message };
      }
      throw new Error('Empty response from server');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error creating quotation:', error);
      throw error;
    }
  }

  /**
   * Get quotation details
   * 
   * @param quotationId - Quotation ID
   * @returns Promise with quotation details
   */
  async getQuotation(quotationId: number): Promise<any> {
    try {
      const endpoint = `/purchase/quote/${quotationId}`;
      const response = await this.api.get(endpoint);
      
      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.error || 'Failed to fetch quotation');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching quotation:', error);
      throw error;
    }
  }

  /**
   * Get all quotations
   * 
   * @param status - Optional: Filter by status (DRAFT, INITIATED, APPROVED, REJECTED)
   * @returns Promise<any[]>
   */
  async getQuotations(status?: string): Promise<any[]> {
    try {
      const params: any = {};
      if (status) {
        params.status = status;
      }

      const endpoint = `/purchase/quotes`;
      const response = await this.api.get(endpoint, { params });
      
      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.error || 'Failed to fetch quotations');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching quotations:', error);
      throw error;
    }
  }

  /**
   * Get pending quotations for approval
   * 
   * @returns Promise<any[]>
   */
  async getPendingQuotations(): Promise<any[]> {
    try {
      const endpoint = `/purchase/quotes/pending`;
      const response = await this.api.get(endpoint);
      
      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.error || 'Failed to fetch pending quotations');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching pending quotations:', error);
      throw error;
    }
  }

  /**
   * Approve quotation
   * 
   * @param quotationId - Quotation ID
   * @returns Promise with approval response
   */
  async approveQuotation(quotationId: number): Promise<any> {
    try {
      const endpoint = `/purchase/quote/${quotationId}/approve`;
      const response = await this.api.post(endpoint, { action: 'APPROVE' });
      
      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.error || 'Failed to approve quotation');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error approving quotation:', error);
      throw error;
    }
  }

  /**
   * Reject quotation
   * 
   * @param quotationId - Quotation ID
   * @param reason - Rejection reason
   * @returns Promise with rejection response
   */
  async rejectQuotation(quotationId: number, reason: string): Promise<any> {
    try {
      const endpoint = `/purchase/quote/${quotationId}/approve`;
      const response = await this.api.post(endpoint, { action: 'REJECT', reason });
      
      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.error || 'Failed to reject quotation');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error rejecting quotation:', error);
      throw error;
    }
  }

  /**
   * Get quotation details (full data for viewing/editing)
   * 
   * @param quotationId - Quotation ID
   * @returns Promise with quotation details including header, lines, addresses
   */
  async getQuotationDetails(quotationId: number): Promise<any> {
    try {
      // Use the "quotes/{id}" route (returns full header + lines + summary)
      const endpoint = `/purchase/quotes/${quotationId}`;
      console.log('[PurchaseQuoteService] Fetching quotation details (quotes/{id}):', endpoint);
      const response = await this.api.get(endpoint);

      if (response.success && response.data) {
        // ApiService wraps PHP response; backend returns {status, data: {...}}
        const data = response.data;
        if (data.data && typeof data.data === 'object') {
          return data.data;
        }
        return data;
      }
      throw new Error(response.error || 'Failed to fetch quotation details');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching quotation details:', error);
      throw error;
    }
  }

  /**
   * Update quotation (header + lines) - For editing before approval
   * 
   * @param quotationId - Quotation ID
   * @param payload - Updated quotation data
   * @returns Promise with update response
   */
  async updateQuotation(quotationId: number, payload: Partial<CreateQuotationPayload>): Promise<any> {
    try {
      const endpoint = `/purchase/quote/${quotationId}`;
      console.log('[PurchaseQuoteService] Updating quotation:', endpoint);
      const response = await this.api.put(endpoint, payload);
      
      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.error || 'Failed to update quotation');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error updating quotation:', error);
      throw error;
    }
  }

  /**
   * Get quotation attachments
   * 
   * @param quotationId - Quotation ID
   * @returns Promise with list of attachments
   */
  async getQuotationAttachments(quotationId: number): Promise<any[]> {
    try {
      const endpoint = `/purchase/quote/${quotationId}/attachments`;
      console.log('[PurchaseQuoteService] Fetching quotation attachments:', endpoint);
      const response = await this.api.get(endpoint);
      
      if (response.success && response.data) {
        // Handle nested data structure
        const data = response.data;
        if (data.data && Array.isArray(data.data)) {
          return data.data;
        }
        if (Array.isArray(data)) {
          return data;
        }
        return [];
      }
      throw new Error(response.error || 'Failed to fetch attachments');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching attachments:', error);
      throw error;
    }
  }

  /**
   * Delete quotation
   * 
   * @param quotationId - Quotation ID
   * @returns Promise with delete response
   */
  async deleteQuotation(quotationId: number): Promise<any> {
    try {
      const endpoint = `/purchase/quote/${quotationId}`;
      const response = await this.api.delete(endpoint);
      
      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.error || 'Failed to delete quotation');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error deleting quotation:', error);
      throw error;
    }
  }

  /**
   * Search products for supplier
   * 
   * @param supplierId - Supplier ID
   * @param searchTerm - Search term
   * @returns Promise<Product[]>
   */
  async searchSupplierProducts(
    supplierId: number,
    searchTerm: string
  ): Promise<Product[]> {
    return this.getSupplierProducts(supplierId, undefined, 'STANDARD', searchTerm);
  }

  /**
   * Calculate line total and tax
   * 
   * @param qty - Quantity
   * @param unitPrice - Unit price
   * @param discountPercentage - Discount percentage (optional)
   * @param taxPercentage - Tax percentage
   * @returns Object with calculated values
   */
  calculateLineTotal(
    qty: number,
    unitPrice: number,
    discountPercentage: number = 0,
    taxPercentage: number = 0
  ): {
    subtotal: number;
    discountAmount: number;
    taxableAmount: number;
    taxAmount: number;
    lineTotal: number;
  } {
    const subtotal = qty * unitPrice;
    const discountAmount = (subtotal * discountPercentage) / 100;
    const taxableAmount = subtotal - discountAmount;
    const taxAmount = (taxableAmount * taxPercentage) / 100;
    const lineTotal = taxableAmount + taxAmount;

    return {
      subtotal,
      discountAmount,
      taxableAmount,
      taxAmount,
      lineTotal,
    };
  }

  /**
   * Calculate total for multiple lines
   * 
   * @param lines - Array of line items
   * @returns Object with summary totals
   */
  calculateQuotationTotal(lines: QuotationLineItem[]): {
    totalQuantity: number;
    totalSubtotal: number;
    totalDiscount: number;
    totalTaxable: number;
    totalTax: number;
    grandTotal: number;
  } {
    let totalQuantity = 0;
    let totalSubtotal = 0;
    let totalDiscount = 0;
    let totalTaxable = 0;
    let totalTax = 0;

    lines.forEach((line) => {
      totalQuantity += line.qty || 0;
      
      const subtotal = (line.qty || 0) * (line.unit_price || 0);
      const discountAmount = (subtotal * (line.discount_percentage || 0)) / 100;
      const taxableAmount = subtotal - discountAmount;
      const taxAmount = (taxableAmount * (line.tax_percentage || 0)) / 100;

      totalSubtotal += subtotal;
      totalDiscount += discountAmount;
      totalTaxable += taxableAmount;
      totalTax += taxAmount;
    });

    const grandTotal = totalTaxable + totalTax;

    return {
      totalQuantity,
      totalSubtotal,
      totalDiscount,
      totalTaxable,
      totalTax,
      grandTotal,
    };
  }

  /**
   * Get tax groups for charges
   * 
   * @returns Promise<Array<{ tax_group_id: number; tax_group_name: string; tax_percentage: number }>>
   */
  async getTaxGroups(): Promise<Array<{ tax_group_id: number; tax_group_name: string; tax_percentage: number }>> {
    try {
      const endpoint = '/purchase/tax-groups';
      console.log('[PurchaseQuoteService] Fetching tax groups:', endpoint);
      const response = await this.api.get(endpoint);
      console.log('[PurchaseQuoteService] Tax groups raw response:', JSON.stringify(response));

      let taxGroups: any[] = [];
      
      // api.ts wraps response in {success: true, data: <php_response>}
      // PHP returns {status: "success", data: [...]}
      // So we need response.data.data for the actual array
      if (response?.success && response.data) {
        const phpResponse = response.data;
        if (phpResponse?.status === 'success' && Array.isArray(phpResponse.data)) {
          taxGroups = phpResponse.data;
        } else if (Array.isArray(phpResponse)) {
          taxGroups = phpResponse;
        }
      } else if (Array.isArray(response?.data)) {
        taxGroups = response.data;
      } else if (Array.isArray(response)) {
        taxGroups = response;
      }

      console.log('[PurchaseQuoteService] Parsed tax groups count:', taxGroups.length);

      // Map display_name to tax_percentage for consistency
      return taxGroups.map((tg: any) => ({
        tax_group_id: tg.tax_group_id,
        tax_group_name: tg.tax_group_name,
        tax_percentage: parseFloat(tg.display_name || tg.tax_percentage || '0'),
      }));
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching tax groups:', error);
      throw error;
    }
  }

  /**
   * Get projects list
   * 
   * @returns Promise<Array<{ project_id: number; project_name: string }>>
   */
  async getProjects(): Promise<Array<{ project_id: number; project_name: string }>> {
    try {
      const endpoint = '/purchase/projects';
      console.log('[PurchaseQuoteService] Fetching projects:', endpoint);
      const response = await this.api.get(endpoint);
      console.log('[PurchaseQuoteService] Projects raw response:', JSON.stringify(response));

      // api.ts wraps response in {success: true, data: <php_response>}
      // PHP returns {status: "success", data: [...]}
      // So we need response.data.data for the actual array
      if (response?.success && response.data) {
        const phpResponse = response.data;
        if (phpResponse?.status === 'success' && Array.isArray(phpResponse.data)) {
          console.log('[PurchaseQuoteService] Parsed projects count:', phpResponse.data.length);
          return phpResponse.data;
        } else if (Array.isArray(phpResponse)) {
          return phpResponse;
        }
      } else if (Array.isArray(response?.data)) {
        return response.data;
      } else if (Array.isArray(response)) {
        return response;
      }
      console.log('[PurchaseQuoteService] No projects found in response');
      return [];
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching projects:', error);
      throw error;
    }
  }

  /**
   * Get individual product details with pricing and tax info
   * 
   * @param productId - Product ID
   * @param supplierId - Supplier ID
   * @param supplierSiteId - Supplier Site ID
   * @param quotationType - STANDARD or LABOUR
   * @returns Promise with product details
   */
  async getProductDetails(
    productId: number,
    supplierId: number,
    supplierSiteId: number,
    quotationType: 'STANDARD' | 'LABOUR' = 'STANDARD'
  ): Promise<any> {
    try {
      const endpoint = `/purchase/product/${productId}/details?supplier_id=${supplierId}&supplier_site_id=${supplierSiteId}&quotation_type=${quotationType}`;
      console.log('[PurchaseQuoteService] Fetching product details:', endpoint);
      const response = await this.api.get(endpoint);
      console.log('[PurchaseQuoteService] Product details raw response:', JSON.stringify(response));

      // api.ts wraps response in {success: true, data: <php_response>}
      // PHP returns {status: "success", data: {product_id: ..., ...}}
      // So we need response.data.data for the actual product object
      if (response?.success && response.data) {
        const phpResponse = response.data;
        if (phpResponse?.status === 'success' && phpResponse.data) {
          console.log('[PurchaseQuoteService] Parsed product details:', JSON.stringify(phpResponse.data));
          return phpResponse.data;
        } else if (phpResponse?.product_id) {
          // PHP response IS the product data directly
          return phpResponse;
        }
      } else if (response?.status === 'success' && response.data) {
        return response.data;
      } else if (response?.product_id) {
        // Response IS the product data directly
        return response;
      }
      console.error('[PurchaseQuoteService] Could not parse product details from response');
      throw new Error(response?.error || response?.message || response?.data?.message || 'Failed to fetch product details');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching product details:', error);
      throw error;
    }
  }

  /**
   * Get previous costs (purchase history) for a product
   * @param productId - Product ID
   * @returns Promise with array of previous invoice records
   */
  async getProductPreviousCost(productId: number): Promise<any> {
    try {
      const endpoint = `/purchase/product/${productId}/previous-cost`;
      console.log('[PurchaseQuoteService] Fetching previous costs:', endpoint);
      const response = await this.api.get(endpoint);
      console.log('[PurchaseQuoteService] Previous costs raw response:', JSON.stringify(response));

      // api.ts wraps response in {success: true, data: <php_response>}
      // PHP returns {status: "success", data: [...]}
      // So we need response.data.data for the actual array
      if (response?.success && response.data) {
        const phpResponse = response.data;
        if (phpResponse?.status === 'success' && phpResponse.data) {
          console.log('[PurchaseQuoteService] Parsed previous costs:', JSON.stringify(phpResponse.data));
          return phpResponse.data;
        } else if (Array.isArray(phpResponse?.data)) {
          return phpResponse.data;
        }
      } else if (response?.status === 'success' && Array.isArray(response.data)) {
        return response.data;
      } else if (Array.isArray(response)) {
        // Response IS the data array directly
        return response;
      }
      console.error('[PurchaseQuoteService] Could not parse previous costs from response');
      throw new Error(response?.error || response?.message || response?.data?.message || 'Failed to fetch previous costs');
    } catch (error) {
      console.error('[PurchaseQuoteService] Error fetching previous costs:', error);
      throw error;
    }
  }
}

export default new PurchaseQuoteService();
