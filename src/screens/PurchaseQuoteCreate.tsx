import React, { useState, useEffect, useRef } from 'react';
import {
  Alert,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Pressable,
  TextInput,
  Modal,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  LogBox,
} from 'react-native';

// Suppress VirtualizedLists warning - we handle nested scrolling with nestedScrollEnabled
LogBox.ignoreLogs(['VirtualizedLists should never be nested']);

// Dynamic import for expo-document-picker (not available in Expo Go)
let DocumentPicker: typeof import('expo-document-picker') | null = null;
try {
  DocumentPicker = require('expo-document-picker');
} catch (e) {
  console.warn('expo-document-picker not available - file uploads will be disabled');
}

import fileUploadService, { PickedFile } from '../services/FileUploadService';
import { useNavigation, useRoute } from '@react-navigation/core';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '../hooks';
import { formatDateDisplay, formatDateAPI, getTodayDate, getDateFromToday } from '../config/dateUtils';
import { Block, Button, Text } from '../components';
import purchaseQuoteService from '../services/PurchaseQuoteService';

interface Supplier {
  supplier_id: number;
  supplier_name: string;
  supplier_number: string;
}

interface SupplierDetails {
  supplier?: {
    supplier_id: number;
    supplier_name: string;
    supplier_number: string;
    default_pricelist_id?: number;
    default_payment_method_id?: number;
    default_payment_terms_id?: number;
    delivery_terms_id?: number;
    insurance_term_id?: number;
    frieghtcarriers_id?: number;
  };
  sites: Array<{
    supplier_site_id: number;
    supplier_site_name: string;
    supplier_site_number: string;
    address: string;
    city: string;
    state: string;
    country: string;
    pincode: string;
    primary_address: string;
  }>;
  primary_site?: {
    supplier_site_id: number;
    supplier_site_name: string;
    supplier_site_number?: string;
    city: string;
  };
  freight_carriers: Array<{ freight_carrier_id: number; carrier_name: string }>;
  payment_terms: Array<{ payment_term_id: number; payment_term_name: string }>;
  payment_methods: Array<{ payment_method_id: number; payment_method_name: string }>;
  insurance_terms: Array<{ insurance_term_id: number; insurance_term_name: string }>;
  delivery_terms: Array<{ delivery_terms_id: number; delivery_term_name: string }>;
  bill_to_location?: {
    location_id: number;
    location_name: string;
    address: string;
    city_name: string;
    state_name: string;
    country_name: string;
    pincode: string;
    formatted_address?: string;
  };
  ship_to_location?: {
    location_id: number;
    location_name: string;
    address: string;
    city_name: string;
    state_name: string;
    country_name: string;
    pincode: string;
    formatted_address?: string;
  };
  pricelist?: {
    pricelist_hdr_id: number;
    pricelist_name: string;
  };
}

interface Product {
  product_id: number;
  product_code: string;
  concatenated_product: string;
  product_name?: string;
  uom_code_id?: number;
  hsn_code: string;
  unit_price: number;
  manufacturer_part_no?: string;
  tax_group_id: number;
  tax_percentage: number;
  min_order_qty?: number;
  max_order_qty?: number;
  subcategory_name?: string;
  group_name?: string;
}

interface ProductLine {
  line_id: string;
  product_id: number | null;
  product_name: string;
  hsn_code: string; // gst_code_hdr_id for API
  hsn_display_code?: string; // classification_code for display (e.g., "8413")
  qty: string;
  uom: string;
  uom_code_id?: number | null; // added: send numeric UOM id to backend
  unit_price: string;
  discount_percentage: string;
  discount_amount: string;
  tax_group_id: number | null;
  tax_percentage: number;
  tax_amount: number;
  line_total: number;
  promised_date: string;
  comments: string;
}

const PurchaseQuoteCreate = () => {
  const { colors, sizes } = useTheme();
  const navigation = useNavigation();
  const route = useRoute();

  // Master Data
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(false);

  // Selected Supplier & Details
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | null>(null);
  const [supplierDetails, setSupplierDetails] = useState<SupplierDetails | null>(null);
  const [loadingSupplierDetails, setLoadingSupplierDetails] = useState(false);

  // Form Fields
  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(null);
  const [selectedFreightCarrierId, setSelectedFreightCarrierId] = useState<number | null>(null);
  const [selectedPaymentTermId, setSelectedPaymentTermId] = useState<number | null>(null);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<number | null>(null);
  const [selectedInsuranceTermId, setSelectedInsuranceTermId] = useState<number | null>(null);
  const [selectedDeliveryTermId, setSelectedDeliveryTermId] = useState<number | null>(null);
  const [selectedFreightTermId, setSelectedFreightTermId] = useState<number | null>(null);
  const [quotationDate, setQuotationDate] = useState<Date>(getTodayDate());
  const [quotationType, setQuotationType] = useState<'STANDARD' | 'LABOUR'>('STANDARD');
  const [deliveryDate, setDeliveryDate] = useState<Date>(getDateFromToday(7));
  const [billToAddress, setBillToAddress] = useState('');
  const [shipToAddress, setShipToAddress] = useState('');
  const [billToLocationId, setBillToLocationId] = useState<number | null>(null);
  const [shipToLocationId, setShipToLocationId] = useState<number | null>(null);

  // Product Lines
  const [productLines, setProductLines] = useState<ProductLine[]>([]);
  const lineIdCounter = React.useRef(0);

  // Form State
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(false);

  // Edit mode
  const [isEditMode, setIsEditMode] = useState(false);
  const [editQuotationId, setEditQuotationId] = useState<number | null>(null);

  // Supplier Search State
  const [showSupplierPicker, setShowSupplierPicker] = useState(false);
  const [supplierSearch, setSupplierSearch] = useState('');

  // Date Picker States
  const [showQuotationDatePicker, setShowQuotationDatePicker] = useState(false);
  const [showDeliveryDatePicker, setShowDeliveryDatePicker] = useState(false);

  // Modal Picker States
  const [showSitePicker, setShowSitePicker] = useState(false);
  const [showFreightCarrierPicker, setShowFreightCarrierPicker] = useState(false);
  const [showPaymentTermPicker, setShowPaymentTermPicker] = useState(false);
  const [showPaymentMethodPicker, setShowPaymentMethodPicker] = useState(false);
  const [showInsuranceTermPicker, setShowInsuranceTermPicker] = useState(false);
  const [showDeliveryTermPicker, setShowDeliveryTermPicker] = useState(false);
  const [showFreightTermPicker, setShowFreightTermPicker] = useState(false);
  
  // Search states for pickers
  const [siteSearch, setSiteSearch] = useState('');
  const [freightCarrierSearch, setFreightCarrierSearch] = useState('');
  const [paymentTermSearch, setPaymentTermSearch] = useState('');
  const [paymentMethodSearch, setPaymentMethodSearch] = useState('');
  const [insuranceTermSearch, setInsuranceTermSearch] = useState('');
  const [deliveryTermSearch, setDeliveryTermSearch] = useState('');
  const [freightTermSearch, setFreightTermSearch] = useState('');

  // Ship To Address Popup State
  const [showShipToAddressPopup, setShowShipToAddressPopup] = useState(false);

  // Expanded Product Line State (for editing)
  const [expandedLineId, setExpandedLineId] = useState<string | null>(null);

  // Product Picker States
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<Set<number>>(new Set());
  const noProductAccessMessage = 'No products are assigned for your login in this process.';

  // Paginated Product Picker States
  const [productPage, setProductPage] = useState(1);
  const [productHasMore, setProductHasMore] = useState(false);
  const [productLoadingMore, setProductLoadingMore] = useState(false);
  const productSearchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Supplier pricelist (stored so the modal can use it without prop drilling)
  const [quotePricelistId, setQuotePricelistId] = useState<number | undefined>(undefined);

  // Previous-costs cache & modal state
  const [prevCostsByProduct, setPrevCostsByProduct] = useState<Record<number, any[]>>({});
  const [prevCostsLoadingIds, setPrevCostsLoadingIds] = useState<Set<number>>(new Set());
  const [showPrevCostsModal, setShowPrevCostsModal] = useState(false);
  const [activePrevProductId, setActivePrevProductId] = useState<number | null>(null);

  // NEW: Supplier Ref No
  const [supplierRefNo, setSupplierRefNo] = useState('');

  // NEW: Project Selection
  const [projects, setProjects] = useState<Array<{ project_id: number; project_name: string }>>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [showProjectPicker, setShowProjectPicker] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');

  // NEW: Tax Groups for charges
  const [taxGroups, setTaxGroups] = useState<Array<{ tax_group_id: number; tax_group_name: string; tax_percentage: number }>>([]);

  // NEW: Charges with Tax
  interface ChargeWithTax {
    amount: string;
    tax_group_id: number | null;
    tax_amount: number;
  }
  const [packingCharges, setPackingCharges] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });
  const [transportCharges, setTransportCharges] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });
  const [insuranceCharges, setInsuranceCharges] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });
  const [unloadingCharges, setUnloadingCharges] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });
  const [otherFreightAmount, setOtherFreightAmount] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });
  const [otherTaxAmount, setOtherTaxAmount] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });

  // NEW: Charges Popup State
  const [showChargesPopup, setShowChargesPopup] = useState(false);
  const [activeChargeType, setActiveChargeType] = useState<string | null>(null);
  const [tempChargeAmount, setTempChargeAmount] = useState('');
  const [tempChargeTaxGroupId, setTempChargeTaxGroupId] = useState<number | null>(null);

  // NEW: Promised Date Picker for Lines
  const [showPromisedDatePicker, setShowPromisedDatePicker] = useState(false);
  const [promisedDateLineId, setPromisedDateLineId] = useState<string | null>(null);

  // File Attachments
  const [selectedFiles, setSelectedFiles] = useState<PickedFile[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  // Attachments already present on server (loaded in edit mode)
  const [serverAttachments, setServerAttachments] = useState<any[]>([]);

  /**
   * Load suppliers on mount
   */
  useEffect(() => {
    loadSuppliers();
    loadTaxGroups();
    loadProjects();
    loadFreightTerms();

    // If navigated with a quotation id -> edit mode
    const params: any = (route.params as any) || {};
    if (params?.quotation_hdr_id) {
      const id = Number(params.quotation_hdr_id);
      if (id > 0) {
        setIsEditMode(true);
        setEditQuotationId(id);
        loadQuotationForEdit(id);
      }
    }
  }, []);

  /**
   * Fetch suppliers list
   */
  const loadSuppliers = async () => {
    setLoadingSuppliers(true);
    try {
      const response = await purchaseQuoteService.getSuppliers();
      console.log('[PurchaseQuoteCreate] Suppliers response:', response);
      
      if (Array.isArray(response) && response.length > 0) {
        setSuppliers(response);
      } else if (!response) {
        console.warn('[PurchaseQuoteCreate] Empty suppliers response');
        setSuppliers([]);
      } else {
        console.warn('[PurchaseQuoteCreate] Unexpected response format:', response);
        setSuppliers([]);
      }
    } catch (error: any) {
      console.error('[PurchaseQuoteCreate] Error loading suppliers:', error);
      Alert.alert('Error', error.message || 'Failed to load suppliers');
      setSuppliers([]);
    } finally {
      setLoadingSuppliers(false);
    }
  };

  /**
   * Load tax groups for charges
   */
  const loadTaxGroups = async () => {
    try {
      const response = await purchaseQuoteService.getTaxGroups();
      console.log('[PurchaseQuoteCreate] Tax Groups response:', response);
      if (Array.isArray(response) && response.length > 0) {
        setTaxGroups(response);
      } else {
        setTaxGroups([]);
      }
    } catch (error: any) {
      console.error('[PurchaseQuoteCreate] Error loading tax groups:', error);
      setTaxGroups([]);
    }
  };

  /**
   * Load projects list (when supplier changes)
   */
  const loadProjects = async () => {
    try {
      const response = await purchaseQuoteService.getProjects();
      console.log('[PurchaseQuoteCreate] Projects response:', response);
      if (Array.isArray(response) && response.length > 0) {
        setProjects(response);
      } else {
        setProjects([]);
      }
    } catch (error: any) {
      console.error('[PurchaseQuoteCreate] Error loading projects:', error);
      setProjects([]);
    }
  };

  /**
   * Load freight terms (FOB Points)
   */
  const loadFreightTerms = async () => {
    try {
      const response = await purchaseQuoteService.getFreightTerms();
      console.log('[PurchaseQuoteCreate] Freight Terms response:', response);
      if (Array.isArray(response)) {
        // Store freight terms in supplier details for picker
        if (supplierDetails) {
          setSupplierDetails({
            ...supplierDetails,
            freight_terms: response
          } as any);
        }
      }
    } catch (error: any) {
      console.error('[PurchaseQuoteCreate] Error loading freight terms:', error);
    }
  };

  /**
   * Load a page of products from the server (paginated + server-side search)
   * append=true → infinite-scroll next page; append=false → fresh load / new search
   */
  const loadProductsPage = async (
    page: number,
    search: string,
    append: boolean = false,
    supplierId?: number,
    siteId?: number,
    pricelistId?: number
  ) => {
    const sid  = supplierId ?? selectedSupplierId;
    const stid = siteId ?? selectedSiteId;
    const plid = pricelistId ?? quotePricelistId;

    if (!sid) return;

    if (append) {
      setProductLoadingMore(true);
    } else {
      setLoadingProducts(true);
    }

    try {
      const result = await purchaseQuoteService.getQuotationSupplierProductsPaginated(
        sid,
        stid ?? undefined,
        page,
        50,
        search || undefined,
        plid
      );

      if (append) {
        setProducts(prev => [...prev, ...result.data]);
      } else {
        setProducts(result.data);
      }
      setProductPage(result.pagination.current_page);
      setProductHasMore(result.pagination.has_more);
    } catch (error: any) {
      console.error('[PurchaseQuoteCreate] Error loading products page:', error);
      if (!append) {
        Alert.alert('Error', error.message || 'Failed to load products');
        setProducts([]);
      }
    } finally {
      if (append) {
        setProductLoadingMore(false);
      } else {
        setLoadingProducts(false);
      }
    }
  };

  /**
   * (Legacy kept for any remaining direct call sites)
   * Load products for selected supplier – now delegates to loadProductsPage.
   */
  const loadSupplierProducts = async (supplierId: number, supplierSiteId: number, pricelistId?: number) => {
    // Just store for later use when the picker modal opens
    if (pricelistId) setQuotePricelistId(pricelistId);
    // Reset product picker state
    setSelectedProductIds(new Set());
    setProductSearch('');
    setProducts([]);
    setProductPage(1);
    setProductHasMore(false);
  };

  /**
   * Handle supplier selection
   */
  const handleSupplierChange = async (supplierId: number) => {
    setSelectedSupplierId(supplierId);
    setLoadingSupplierDetails(true);

    try {
      const response = await purchaseQuoteService.getComprehensiveSupplierDetails(supplierId);
      console.log('[PurchaseQuoteCreate] Supplier details raw response:', JSON.stringify(response));
      
      const details = response as unknown as SupplierDetails;
      console.log('[PurchaseQuoteCreate] Parsed details keys:', Object.keys(details || {}));
      console.log('[PurchaseQuoteCreate] bill_to_location:', JSON.stringify(details?.bill_to_location));
      console.log('[PurchaseQuoteCreate] ship_to_location:', JSON.stringify(details?.ship_to_location));
      setSupplierDetails(details);

      // Auto-select primary site or first site
      if (details.primary_site) {
        setSelectedSiteId(details.primary_site.supplier_site_id);
      } else if (details.sites && details.sites.length > 0) {
        const primarySite = details.sites.find(s => s.primary_address === 'Yes') || details.sites[0];
        setSelectedSiteId(primarySite.supplier_site_id);
      }

      // Auto-select freight carrier from supplier default
      if (details.freight_carriers && details.freight_carriers.length > 0) {
        const defaultCarrierId = details.supplier?.frieghtcarriers_id;
        if (defaultCarrierId) {
          setSelectedFreightCarrierId(defaultCarrierId);
        } else {
          setSelectedFreightCarrierId(details.freight_carriers[0].freight_carrier_id);
        }
      }

      // Auto-select payment terms from supplier default
      if (details.payment_terms && details.payment_terms.length > 0) {
        const defaultTermId = details.supplier?.default_payment_terms_id;
        if (defaultTermId) {
          setSelectedPaymentTermId(defaultTermId);
        } else {
          setSelectedPaymentTermId(details.payment_terms[0].payment_term_id);
        }
      }

      // Auto-select payment method from supplier default
      if (details.payment_methods && details.payment_methods.length > 0) {
        const defaultMethodId = details.supplier?.default_payment_method_id;
        if (defaultMethodId) {
          setSelectedPaymentMethodId(defaultMethodId);
        } else {
          setSelectedPaymentMethodId(details.payment_methods[0].payment_method_id);
        }
      }

      // Auto-select insurance term from supplier default
      if (details.insurance_terms && details.insurance_terms.length > 0) {
        const defaultInsuranceId = details.supplier?.insurance_term_id;
        if (defaultInsuranceId) {
          setSelectedInsuranceTermId(defaultInsuranceId);
        } else {
          setSelectedInsuranceTermId(details.insurance_terms[0].insurance_term_id);
        }
      }

      // Auto-select delivery term from supplier default
      if (details.delivery_terms && details.delivery_terms.length > 0) {
        const defaultDeliveryId = details.supplier?.delivery_terms_id;
        if (defaultDeliveryId) {
          setSelectedDeliveryTermId(defaultDeliveryId);
        } else {
          setSelectedDeliveryTermId(details.delivery_terms[0].delivery_terms_id);
        }
      }

      // Auto-select freight term from supplier default
      if (details.freight_terms && details.freight_terms.length > 0) {
        const defaultFreightTermId = details.supplier?.frieghtterm_id;
        if (defaultFreightTermId) {
          setSelectedFreightTermId(defaultFreightTermId);
        } else {
          setSelectedFreightTermId(details.freight_terms[0].frieghtterm_id);
        }
      }

      // Set bill to and ship to addresses and IDs
      if (details.bill_to_location) {
        const addr = details.bill_to_location;
        const formattedAddr = addr.formatted_address || [addr.address, addr.city_name, addr.state_name, addr.country_name, addr.pincode]
          .filter(Boolean)
          .join(', ');
        setBillToAddress(formattedAddr);
        setBillToLocationId(addr.location_id);
      } else {
        setBillToAddress('');
        setBillToLocationId(null);
      }

      // Ship to address - same as bill to address for purchase quotations
      if (details.bill_to_location) {
        const addr = details.bill_to_location;
        const formattedAddr = addr.formatted_address || [addr.address, addr.city_name, addr.state_name, addr.country_name, addr.pincode]
          .filter(Boolean)
          .join(', ');
        setShipToAddress(formattedAddr);
        setShipToLocationId(addr.location_id); // Same as bill to for purchase
        console.log('[PurchaseQuoteCreate] Ship to address set (same as bill to):', formattedAddr, 'location_id:', addr.location_id);
      } else if (details.ship_to_location) {
        const addr = details.ship_to_location;
        const formattedAddr = addr.formatted_address || [addr.address, addr.city_name, addr.state_name, addr.country_name, addr.pincode]
          .filter(Boolean)
          .join(', ');
        setShipToAddress(formattedAddr);
        setShipToLocationId(addr.location_id);
        console.log('[PurchaseQuoteCreate] Ship to address set:', formattedAddr, 'location_id:', addr.location_id);
      } else {
        console.log('[PurchaseQuoteCreate] No address locations in response');
        setShipToAddress('');
        setShipToLocationId(null);
      }

      // Set default delivery date (7 days from now)
      setDeliveryDate(getDateFromToday(7));
      
      // Load products for this supplier (pass pricelist_id from comprehensive details)
      loadSupplierProducts(
        supplierId,
        details.primary_site?.supplier_site_id || (details.sites && details.sites[0]?.supplier_site_id) || 0,
        details.pricelist?.pricelist_hdr_id
      );
    
    } catch (error: any) {
      console.error('[PurchaseQuoteCreate] Error loading supplier details:', error);
      Alert.alert('Error', error.message || 'Failed to load supplier details');
    } finally {
      setLoadingSupplierDetails(false);
    }
  };

  /**
   * Add new product line
   */
  const addProductLine = () => {
    const newLine: ProductLine = {
      line_id: `line_${++lineIdCounter.current}`,
      product_id: null,
      product_name: '',
      hsn_code: '',
      hsn_display_code: '',
      qty: '',
      uom: '',
      unit_price: '',
      discount_percentage: '',
      discount_amount: '',
      tax_group_id: null,
      tax_percentage: 0,
      tax_amount: 0,
      line_total: 0,
      promised_date: formatDateAPI(deliveryDate),
      comments: '',
    };
    setProductLines([...productLines, newLine]);
  };

  /**
   * Toggle product selection in picker
   */
  const toggleProductSelection = (productId: number) => {
    const newSelected = new Set(selectedProductIds);
    if (newSelected.has(productId)) {
      newSelected.delete(productId);
    } else {
      newSelected.add(productId);
    }
    setSelectedProductIds(newSelected);
  };

  /**
   * Add selected products to order lines
   * Fetches individual product details for each selected product
   */
  const addSelectedProductsToOrder = async () => {
    if (selectedProductIds.size === 0) {
      Alert.alert('Warning', 'Please select at least one product');
      return;
    }

    if (!selectedSupplierId || !selectedSiteId) {
      Alert.alert('Warning', 'Please select a supplier and site first');
      return;
    }

    setLoadingProducts(true);

    try {
      const newLines: ProductLine[] = [];
      
      // Fetch product details for each selected product
      for (const productId of Array.from(selectedProductIds)) {
        try {
          const rawProductDetails = await purchaseQuoteService.getProductDetails(
            productId,
            selectedSupplierId,
            selectedSiteId,
            'STANDARD'
          );

          console.log('[PurchaseQuoteCreate] Raw product details:', JSON.stringify(rawProductDetails));

          // Handle nested data structure
          const productDetails = rawProductDetails?.data || rawProductDetails;
          console.log('[PurchaseQuoteCreate] Extracted product details:', productDetails?.product_id, productDetails?.unit_price);

          const qty = productDetails.min_order_qty || 1;
          const unitPrice = productDetails.unit_price || 0;
          const taxPercentage = parseFloat(productDetails.tax_percentage) || 0;
          const subtotal = qty * unitPrice;
          const taxAmount = (subtotal * taxPercentage) / 100;
          const lineTotal = subtotal + taxAmount;

          // Get hsn_code_id (gst_code_hdr_id) for API submission
          // PHP expects gst_code_hdr_id (the ID like 147), not classification_code (like "8413")
          const hsnCodeId = productDetails.hsn_codes && productDetails.hsn_codes.length > 0
            ? productDetails.hsn_codes[0].gst_code_hdr_id.toString()
            : productDetails.defalut_hsn_code?.toString() || productDetails.hsn_code || '';
          
          // Get classification_code for display (e.g., "8413")
          const hsnDisplayCode = productDetails.hsn_codes && productDetails.hsn_codes.length > 0
            ? productDetails.hsn_codes[0].classification_code
            : '';

          // Get UOM code from product details
          const uomCode = productDetails.uom_code || productDetails.uom || '';
          console.log('[PurchaseQuoteCreate] UOM Code extracted:', uomCode, 'UOM ID:', productDetails.uom_code_id);

          const newLine: ProductLine = {
            line_id: `line_${++lineIdCounter.current}`,
            product_id: productDetails.product_id,
            product_name: productDetails.concatenated_product || '',
            hsn_code: hsnCodeId,
            hsn_display_code: hsnDisplayCode,
            qty: qty.toString(),
            uom: uomCode,
            uom_code_id: productDetails.uom_code_id || productDetails.uom_code || null,
            unit_price: unitPrice.toFixed(2),
            discount_percentage: '0',
            discount_amount: '0',
            tax_group_id: productDetails.tax_group_id,
            tax_percentage: taxPercentage,
            tax_amount: taxAmount,
            line_total: lineTotal,
            promised_date: formatDateAPI(deliveryDate),
            comments: '',
          };

          newLines.push(newLine);

          // Preload previous costs for this product (so it's available when user edits price)
          await loadPrevCosts(productDetails.product_id);
        } catch (productError) {
          console.error(`[PurchaseQuoteCreate] Error fetching details for product ${productId}:`, productError);
          // Continue with next product
        }
      }

      if (newLines.length === 0) {
        Alert.alert('Error', 'Failed to fetch product details. Please try again.');
        return;
      }
      
      // Remove any empty lines and add new ones
      const existingLinesWithProducts = productLines.filter(line => line.product_id !== null);
      setProductLines([...existingLinesWithProducts, ...newLines]);
      
      // Close modal and reset
      setShowProductPicker(false);
      setSelectedProductIds(new Set());
      setProductSearch('');
    } catch (error: any) {
      console.error('[PurchaseQuoteCreate] Error adding products:', error);
      Alert.alert('Error', error.message || 'Failed to add products');
    } finally {
      setLoadingProducts(false);
    }
  };

  /**
   * Load previous costs for a product (cached)
   */
  const loadPrevCosts = async (productId: number | null) => {
    if (!productId) return;
    // already cached
    if (prevCostsByProduct[productId]) return;

    setPrevCostsLoadingIds(prev => new Set(prev).add(productId));
    try {
      const response = await purchaseQuoteService.getProductPreviousCost(productId);
      const data = (response && response.data) ? response.data : response;
      setPrevCostsByProduct(prev => ({ ...prev, [productId]: Array.isArray(data) ? data : [] }));
    } catch (err) {
      console.error('[PurchaseQuoteCreate] Error loading prev costs for', productId, err);
      setPrevCostsByProduct(prev => ({ ...prev, [productId]: [] }));
    } finally {
      setPrevCostsLoadingIds(prev => {
        const s = new Set(prev);
        s.delete(productId);
        return s;
      });
    }
  };

  const openPrevCostsForProduct = async (productId: number | null) => {
    if (!productId) return;
    setActivePrevProductId(productId);
    setShowPrevCostsModal(true);
    await loadPrevCosts(productId);
  };

  // Load an existing quotation for editing
  const loadQuotationForEdit = async (quotationId: number) => {
    setLoadingSupplierDetails(true);
    try {
      const resp = await purchaseQuoteService.getQuotationDetails(quotationId);
      const data = resp?.quotation ? resp : (resp?.data || resp);
      const header = data?.quotation || data;
      const lines = data?.lines || [];

      // Prefill header fields
      if (header) {
        setQuotationDate(new Date(header.quotation_date));
        if (header.delivery_date) setDeliveryDate(new Date(header.delivery_date));
        setQuotationType((header.quotation_type === 'LABOUR' ? 'LABOUR' : 'STANDARD') as 'STANDARD' | 'LABOUR');
        setRemarks(header.remarks || '');
        setSupplierRefNo(header.supplier_ref_no || '');
        setSelectedProjectId(header.project_id || null);

        // set supplier and load supplier details
        if (header.supplier_id) {
          setSelectedSupplierId(header.supplier_id);
          await handleSupplierChange(header.supplier_id);
        }

        setSelectedSiteId(header.supplier_site_id || null);
        setSelectedFreightCarrierId(header.frieghtcarriers_id || null);
        setSelectedPaymentTermId(header.payment_term_id || null);
        setSelectedPaymentMethodId(header.default_payment_method_id || null);
        setSelectedInsuranceTermId(header.insurance_term_id || null);
        setSelectedDeliveryTermId(header.delivery_terms_id || null);
        setBillToLocationId(header.bill_to_location_id || null);
        setShipToLocationId(header.ship_to_location_id || null);

        // Charges
        setPackingCharges({ amount: header.packing_charges ? String(header.packing_charges) : '', tax_group_id: header.packing_tax_group_id || null, tax_amount: header.packing_tax_amount || 0 });
        setTransportCharges({ amount: header.transport_charges ? String(header.transport_charges) : '', tax_group_id: header.transport_tax_group_id || null, tax_amount: header.transport_tax_amount || 0 });
        setInsuranceCharges({ amount: header.insurance_charges ? String(header.insurance_charges) : '', tax_group_id: header.insurance_charge_tax_group_id || null, tax_amount: header.insurance_charge_tax_amount || 0 });
        setUnloadingCharges({ amount: header.unloading_charges ? String(header.unloading_charges) : '', tax_group_id: header.unloading_tax_group_id || null, tax_amount: header.unloading_tax_amount || 0 });
        setOtherFreightAmount({ amount: header.other_frieght_amount ? String(header.other_frieght_amount) : '', tax_group_id: header.other_freight_tax_group_id || null, tax_amount: header.other_freight_tax_amount || 0 });
        setOtherTaxAmount({ amount: header.other_tax_amount ? String(header.other_tax_amount) : '', tax_group_id: header.other_tax_group_id || null, tax_amount: header.other_tax_amount || 0 });
      }

      // Map lines to ProductLine format
      const mappedLines: ProductLine[] = (lines || []).map((ln: any, idx: number) => {
        const lineId = `line_${++lineIdCounter.current}`;
        return {
          line_id: lineId,
          product_id: ln.product_id || null,
          product_name: ln.product_name || ln.concatenated_product || '',
          hsn_code: ln.hsn_code || ln.hsn_display_code || '',
          hsn_display_code: ln.hsn_display_code || '',
          qty: (ln.qty || 0).toString(),
          uom: ln.uom || ln.uom_code || '',
          uom_code_id: ln.uom_code_id || ln.uom_code || null,
          unit_price: (ln.unit_price || 0).toString(),
          discount_percentage: (ln.discount_percentage || 0).toString(),
          discount_amount: (ln.discount_amount || 0).toString(),
          tax_group_id: ln.tax_group_id || null,
          tax_percentage: ln.tax_percentage || 0,
          tax_amount: ln.tax_amount || 0,
          line_total: ln.line_total || 0,
          promised_date: ln.promised_delivery_date || ln.promised_date || formatDateAPI(deliveryDate),
          comments: ln.comments || '',
        };
      });

      setProductLines(mappedLines);

      // Prefill server attachments (API + legacy web uploads)
      if (Array.isArray(data.attachments) && data.attachments.length > 0) {
        setServerAttachments(data.attachments);
      } else {
        setServerAttachments([]);
      }

    } catch (err) {
      console.error('[PurchaseQuoteCreate] Error loading quotation for edit:', err);
      Alert.alert('Error', 'Failed to load quotation for edit');
    } finally {
      setLoadingSupplierDetails(false);
    }
  }; 

  /**
   * Handle quantity change
   */
  const handleQuantityChange = (lineId: string, newQty: string) => {
    setProductLines(prevLines => 
      prevLines.map(line => {
        if (line.line_id !== lineId) return line;
        
        const qty = parseFloat(newQty) || 0;
        const price = parseFloat(line.unit_price) || 0;
        const discountPct = parseFloat(line.discount_percentage) || 0;
        
        const subtotal = qty * price;
        const discountAmount = (subtotal * discountPct) / 100;
        const taxableAmount = subtotal - discountAmount;
        const taxAmount = (taxableAmount * line.tax_percentage) / 100;
        const lineTotal = taxableAmount + taxAmount;
        
        return {
          ...line,
          qty: newQty,
          discount_amount: discountAmount.toFixed(2),
          tax_amount: taxAmount,
          line_total: lineTotal,
        };
      })
    );
  };

  /**
   * Remove product line
   */
  const removeProductLine = (lineId: string) => {
    setProductLines(productLines.filter((line) => line.line_id !== lineId));
    if (expandedLineId === lineId) {
      setExpandedLineId(null);
    }
  };

  /**
   * Handle unit price change
   */
  const handlePriceChange = (lineId: string, newPrice: string) => {
    setProductLines(prevLines =>
      prevLines.map(line => {
        if (line.line_id !== lineId) return line;

        const qty = parseFloat(line.qty) || 0;
        const price = parseFloat(newPrice) || 0;
        const discountPct = parseFloat(line.discount_percentage) || 0;

        const subtotal = qty * price;
        const discountAmount = (subtotal * discountPct) / 100;
        const taxableAmount = subtotal - discountAmount;
        const taxAmount = (taxableAmount * line.tax_percentage) / 100;
        const lineTotal = taxableAmount + taxAmount;

        return {
          ...line,
          unit_price: newPrice,
          discount_amount: discountAmount.toFixed(2),
          tax_amount: taxAmount,
          line_total: lineTotal,
        };
      })
    );
  };

  /**
   * Handle discount percentage change
   */
  const handleDiscountPercentageChange = (lineId: string, newDiscountPct: string) => {
    // Limit to 0-100
    let pct = parseFloat(newDiscountPct) || 0;
    if (pct > 100) pct = 100;
    if (pct < 0) pct = 0;

    setProductLines(prevLines =>
      prevLines.map(line => {
        if (line.line_id !== lineId) return line;

        const qty = parseFloat(line.qty) || 0;
        const price = parseFloat(line.unit_price) || 0;

        const subtotal = qty * price;
        const discountAmount = (subtotal * pct) / 100;
        const taxableAmount = subtotal - discountAmount;
        const taxAmount = (taxableAmount * line.tax_percentage) / 100;
        const lineTotal = taxableAmount + taxAmount;

        return {
          ...line,
          discount_percentage: pct > 0 ? pct.toString() : newDiscountPct,
          discount_amount: discountAmount.toFixed(2),
          tax_amount: taxAmount,
          line_total: lineTotal,
        };
      })
    );
  };

  /**
   * Handle discount amount change (back-calculate percentage)
   */
  const handleDiscountAmountChange = (lineId: string, newDiscountAmount: string) => {
    setProductLines(prevLines =>
      prevLines.map(line => {
        if (line.line_id !== lineId) return line;

        const qty = parseFloat(line.qty) || 0;
        const price = parseFloat(line.unit_price) || 0;
        const discountAmount = parseFloat(newDiscountAmount) || 0;

        const subtotal = qty * price;
        let discountPct = 0;
        if (subtotal > 0) {
          discountPct = (discountAmount / subtotal) * 100;
        }
        const taxableAmount = subtotal - discountAmount;
        const taxAmount = (taxableAmount * line.tax_percentage) / 100;
        const lineTotal = taxableAmount + taxAmount;

        return {
          ...line,
          discount_amount: newDiscountAmount,
          discount_percentage: discountPct > 0 ? discountPct.toFixed(2) : '0',
          tax_amount: taxAmount,
          line_total: lineTotal,
        };
      })
    );
  };

  /**
   * Handle line comments change
   */
  const handleCommentsChange = (lineId: string, newComments: string) => {
    setProductLines(prevLines =>
      prevLines.map(line =>
        line.line_id === lineId ? { ...line, comments: newComments } : line
      )
    );
  };

  /**
   * Update product line
   */
  const updateProductLine = (lineId: string, updatedLine: ProductLine) => {
    setProductLines(
      productLines.map((line) => (line.line_id === lineId ? updatedLine : line))
    );
  };

  /**
   * Calculate quotation totals
   */
  const calculateTotals = () => {
    // product lines totals
    const productSubTotal = productLines.reduce((sum, line) => {
      const qty = parseFloat(line.qty) || 0;
      const price = parseFloat(line.unit_price) || 0;
      const discount = parseFloat(line.discount_amount) || 0;
      return sum + (qty * price - discount);
    }, 0);

    const productTax = productLines.reduce((sum, line) => sum + (line.tax_amount || 0), 0);

    // Individual charges with their tax amounts (charge + tax)
    const packingAmount = parseFloat(packingCharges.amount) || 0;
    const packingTax = Number(packingCharges.tax_amount || 0);
    const packingWithTax = packingAmount + packingTax;

    const transportAmount = parseFloat(transportCharges.amount) || 0;
    const transportTax = Number(transportCharges.tax_amount || 0);
    const transportWithTax = transportAmount + transportTax;

    const insuranceAmount = parseFloat(insuranceCharges.amount) || 0;
    const insuranceTax = Number(insuranceCharges.tax_amount || 0);
    const insuranceWithTax = insuranceAmount + insuranceTax;

    const unloadingAmount = parseFloat(unloadingCharges.amount) || 0;
    const unloadingTax = Number(unloadingCharges.tax_amount || 0);
    const unloadingWithTax = unloadingAmount + unloadingTax;

    const otherFreightAmt = parseFloat(otherFreightAmount.amount) || 0;
    const otherFreightTax = Number(otherFreightAmount.tax_amount || 0);
    const otherFreightWithTax = otherFreightAmt + otherFreightTax;

    // Total of all charges with their taxes
    const chargesTotal = packingWithTax + transportWithTax + insuranceWithTax + unloadingWithTax + otherFreightWithTax;

    // Other tax adjustment (additional tax only, no base amount)
    const otherTaxValue = parseFloat(otherTaxAmount.amount) || 0;

    // Final totals as per user requirement:
    // Sub total = product subtotal ONLY (no tax, no charges)
    // Total Tax = product tax + other tax adjustments (NOT including charge taxes)
    // Grand Total = Sub total + Total Tax + Charges (with their tax included)
    const subTotal = productSubTotal;  
    const totalTax = productTax + otherTaxValue;  
    const grandTotal = subTotal + totalTax + chargesTotal;

    return {
      // product-only breakdown
      productSubTotal,
      productTax,
      // individual charges with tax included
      packingWithTax,
      transportWithTax,
      insuranceWithTax,
      unloadingWithTax,
      otherFreightWithTax,
      chargesTotal,
      otherTaxValue,
      // final totals for display & API
      subTotal,
      totalTax,
      grandTotal,
    };
  };

  /**
   * Validate form
   */
  const validateForm = (): boolean => {
    if (!selectedSupplierId) {
      Alert.alert('Validation Error', 'Please select a supplier');
      return false;
    }

    if (!selectedSiteId) {
      Alert.alert('Validation Error', 'Please select a supplier site');
      return false;
    }

    if (!selectedFreightCarrierId) {
      Alert.alert('Validation Error', 'Please select freight carrier');
      return false;
    }

    if (!selectedFreightTermId) {
      Alert.alert('Validation Error', 'Please select freight term (FOB Point)');
      return false;
    }

    if (!supplierRefNo || supplierRefNo.trim() === '') {
      Alert.alert('Validation Error', 'Please enter supplier reference number');
      return false;
    }

    if (!selectedPaymentMethodId) {
      Alert.alert('Validation Error', 'Please select payment method');
      return false;
    }

    if (!selectedInsuranceTermId) {
      Alert.alert('Validation Error', 'Please select insurance term');
      return false;
    }

    if (productLines.length === 0) {
      Alert.alert('Validation Error', 'Please add at least one product line');
      return false;
    }

    for (let i = 0; i < productLines.length; i++) {
      const line = productLines[i];
      if (!line.product_id) {
        Alert.alert('Validation Error', `Please select product for line ${i + 1}`);
        return false;
      }
      if (!line.qty || parseFloat(line.qty) <= 0) {
        Alert.alert('Validation Error', `Please enter valid quantity for line ${i + 1}`);
        return false;
      }
      if (!line.unit_price || parseFloat(line.unit_price) <= 0) {
        Alert.alert('Validation Error', `Please enter valid unit price for line ${i + 1}`);
        return false;
      }
    }

    return true;
  };


  /**
   * Handle file picking
   */
  const handlePickFiles = async () => {
    try {
      // Check if DocumentPicker native module is available
      if (!DocumentPicker || !DocumentPicker.getDocumentAsync) {
        Alert.alert(
          'Development Build Required',
          'File upload requires a development build. You are currently running in Expo Go which does not support this feature.\n\nTo enable file uploads:\n1. Run: npx expo run:android\n2. Or run: npx expo run:ios',
          [{ text: 'OK' }]
        );
        return;
      }

      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'image/jpeg',
          'image/jpg',
          'image/png',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
        multiple: true,
      });

      if (result.canceled) {
        return;
      }

      // Validate file size (1 MB max)
      const validFiles: PickedFile[] = [];
      for (const file of result.assets) {
        if (file.size && file.size > 1024 * 1024) {
          Alert.alert('File Too Large', `${file.name} exceeds 1 MB limit`);
          continue;
        }
        validFiles.push({
          uri: file.uri,
          name: file.name,
          mimeType: file.mimeType || 'application/octet-stream',
          size: file.size || 0,
        });
      }

      if (validFiles.length > 0) {
        setSelectedFiles([...selectedFiles, ...validFiles]);
      }
    } catch (error: any) {
      console.error('[PurchaseQuoteCreate] Error picking files:', error);
      
      // Check if it's a native module error
      if (error.message?.includes('native module') || error.message?.includes('expoDocumentPicker')) {
        Alert.alert(
          'Development Build Required',
          'File upload requires a development build. You are currently running in Expo Go which does not support this feature.\n\nTo enable file uploads:\n1. Run: npx expo run:android\n2. Or run: npx expo run:ios',
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert('Error', 'Failed to pick files');
      }
    }
  };

  /**
   * Remove selected file (local/new files)
   */
  const handleRemoveFile = (index: number) => {
    setSelectedFiles(selectedFiles.filter((_, i) => i !== index));
  };

  /**
   * Delete an attachment that already exists on server (API-uploaded)
   * - serverAttachments entries come from GET /purchase/quotes/{id} -> attachments
   * - only attachments with an `id` (files_t rows) can be deleted from mobile
   */
  const handleDeleteServerAttachment = async (attachment: any) => {
    if (!attachment) return;

    // If this is a legacy web-upload (no id) we cannot delete from mobile
    if (!attachment.id) {
      Alert.alert('Not supported', 'Cannot delete legacy web-uploaded file from mobile. Please remove it from the web UI.');
      return;
    }

    Alert.alert(
      'Delete File',
      `Delete "${attachment.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const success = await fileUploadService.deleteFile(String(attachment.id));
              if (success) {
                setServerAttachments(prev => prev.filter(a => a.id !== attachment.id));
                Alert.alert('Success', 'File deleted successfully');
              }
            } catch (err: any) {
              console.error('[PurchaseQuoteCreate] Error deleting server attachment:', err);
              Alert.alert('Error', err?.message || 'Failed to delete file');
            }
          }
        }
      ]
    );
  }; 

  /**
   * Upload files after quotation creation
   */
  const uploadAttachments = async (quotationId: number) => {
    if (selectedFiles.length === 0) {
      return { success: true, message: 'No files to upload' };
    }

    setUploadingFiles(true);
    let successCount = 0;
    let failCount = 0;

    try {
      for (const file of selectedFiles) {
        try {
          await fileUploadService.uploadFile(
            file,
            quotationId.toString(),
            'purchase_quotation'
          );
          successCount++;
        } catch (error) {
          console.error('[PurchaseQuoteCreate] Error uploading file:', file.name, error);
          failCount++;
        }
      }

      if (failCount > 0) {
        return {
          success: false,
          message: `${successCount} file(s) uploaded successfully, ${failCount} failed`,
        };
      }

      return {
        success: true,
        message: `${successCount} file(s) uploaded successfully`,
      };
    } finally {
      setUploadingFiles(false);
    }
  };

  /**
   * Submit quotation
   */
  const handleSubmit = async () => {
    if (!validateForm()) {
      return;
    }

    setLoading(true);
    try {
      const { grandTotal } = calculateTotals();

      const payload = {
        supplier_id: selectedSupplierId,
        supplier_site_id: selectedSiteId,
        quotation_date: formatDateAPI(quotationDate),
        quotation_type: quotationType,
        delivery_date: formatDateAPI(deliveryDate),
        freight_carrier_id: selectedFreightCarrierId,
        freight_terms_id: selectedFreightTermId,
        supplier_ref_no: supplierRefNo,
        payment_term_id: selectedPaymentTermId,
        default_payment_method_id: selectedPaymentMethodId,
        insurance_term_id: selectedInsuranceTermId,
        delivery_terms_id: selectedDeliveryTermId,
        bill_to_location_id: billToLocationId,
        ship_to_location_id: shipToLocationId,
        quote_grand_total: grandTotal,
        quote_status: 'INITIATED',
        source: 'STANDARD',
        remarks: remarks,
        // NEW: Additional fields
        supplier_ref_no: supplierRefNo || null,
        project_id: selectedProjectId || null,
        // Charges with tax
        packing_charges: parseFloat(packingCharges.amount) || null,
        packing_tax_group_id: packingCharges.tax_group_id,
        packing_tax_amount: packingCharges.tax_amount || null,
        transport_charges: parseFloat(transportCharges.amount) || null,
        transport_tax_group_id: transportCharges.tax_group_id,
        transport_tax_amount: transportCharges.tax_amount || null,
        insurance_charges: parseFloat(insuranceCharges.amount) || null,
        insurance_charge_tax_group_id: insuranceCharges.tax_group_id,
        insurance_charge_tax_amount: insuranceCharges.tax_amount || null,
        unloading_charges: parseFloat(unloadingCharges.amount) || null,
        unloading_tax_group_id: unloadingCharges.tax_group_id,
        unloading_tax_amount: unloadingCharges.tax_amount || null,
        other_frieght_amount: parseFloat(otherFreightAmount.amount) || null,
        other_freight_tax_group_id: otherFreightAmount.tax_group_id,
        other_freight_tax_amount: otherFreightAmount.tax_amount || null,
        other_tax_amount: parseFloat(otherTaxAmount.amount) || null,
        other_tax_group_id: otherTaxAmount.tax_group_id,
        lines: productLines.map((line, idx) => ({
          line_number: idx + 1,
          product_id: line.product_id,
          hsn_code: line.hsn_code,
          qty: parseFloat(line.qty),
          uom: line.uom,
          uom_code_id: line.uom_code_id ?? null,
          unit_price: parseFloat(line.unit_price),
          discount_percentage: parseFloat(line.discount_percentage) || 0,
          discount_amount: parseFloat(line.discount_amount) || 0,
          tax_group_id: line.tax_group_id,
          tax_percentage: line.tax_percentage,
          tax_amount: line.tax_amount,
          line_total: line.line_total,
          promised_date: line.promised_date,
          comments: line.comments || null,
        })),
      };

      console.log('[PurchaseQuoteCreate] Submitting quotation:', payload);

      // If edit mode -> call update endpoint
      if (isEditMode && editQuotationId) {
        const updateResp = await purchaseQuoteService.updateQuotation(editQuotationId, payload as any);
        console.log('[PurchaseQuoteCreate] Update quotation response:', updateResp);

        if (!updateResp || !(updateResp?.status === 'success' || updateResp?.success === true || updateResp?.data?.status === 'success')) {
          console.error('[PurchaseQuoteCreate] Update failed response:', updateResp);
          const serverMsg = updateResp?.message || updateResp?.error || updateResp?.data?.message || JSON.stringify(updateResp);
          throw new Error(`Update failed: ${serverMsg}`);
        }

        // Upload attachments if any
        if (selectedFiles.length > 0) {
          await uploadAttachments(editQuotationId);
        }

        Alert.alert('Success', 'Purchase quotation updated successfully', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
        setLoading(false);
        return;
      }

      // Create new quotation (existing behaviour)
      const response = await purchaseQuoteService.createQuotation(payload as any);
      console.log('[PurchaseQuoteCreate] Create quotation response:', response);

      if (!response || !response.success) {
        throw new Error(response?.message || 'Failed to create quotation');
      }

      // Upload attachments if any
      let fileUploadMessage = '';
      const quotationId = response?.quotation_id || response?.id || response?.data?.id;
      if (selectedFiles.length > 0 && quotationId) {
        const uploadResult = await uploadAttachments(quotationId);
        fileUploadMessage = uploadResult?.success 
          ? `\n\n${uploadResult.message || ''}` 
          : `\n\nWarning: ${uploadResult?.message || 'Upload failed'}`;
      }

      Alert.alert(
        'Success', 
        `Purchase quotation created successfully!${fileUploadMessage}`, 
        [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ]
      );
    } catch (error: any) {
      console.error('[PurchaseQuoteCreate] Error:', error);
      Alert.alert('Error', error.message || 'Failed to create/update quotation');
    } finally {
      setLoading(false);
    }
  };

  const { subTotal, totalTax, grandTotal, productSubTotal, productTax, packingWithTax, transportWithTax, insuranceWithTax, unloadingWithTax, otherFreightWithTax, chargesTotal, otherTaxValue } = calculateTotals();
  const selectedSupplier = suppliers.find((s) => s.supplier_id === selectedSupplierId);

  return (
    <Block safe>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: sizes.xxl }}>
        <Block paddingHorizontal={sizes.padding} paddingTop={sizes.sm}>
          {/* Header */}
          <Text h5 semibold marginBottom={sizes.sm}>
            {isEditMode ? 'Edit Purchase Quotation' : 'Create Purchase Quotation'}
          </Text>

          {/* PQ Type Selection */}
          <Block card padding={sizes.sm} marginBottom={sizes.sm} style={{ backgroundColor: colors.card }}>
            <Text size={13} semibold marginBottom={sizes.sm} color={colors.primary}>
              PQ Type
            </Text>
            <Block row>
              <Pressable
                onPress={() => setQuotationType('STANDARD')}
                style={{
                  flex: 1,
                  padding: sizes.s,
                  marginRight: sizes.xs,
                  borderRadius: 6,
                  backgroundColor: quotationType === 'STANDARD' ? colors.primary : colors.light,
                  alignItems: 'center',
                }}>
                <Text size={12} color={quotationType === 'STANDARD' ? '#fff' : colors.text} semibold>
                  Standard
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setQuotationType('LABOUR')}
                style={{
                  flex: 1,
                  padding: sizes.s,
                  marginLeft: sizes.xs,
                  borderRadius: 6,
                  backgroundColor: quotationType === 'LABOUR' ? colors.primary : colors.light,
                  alignItems: 'center',
                }}>
                <Text size={12} color={quotationType === 'LABOUR' ? '#fff' : colors.text} semibold>
                  Labour
                </Text>
              </Pressable>
            </Block>
          </Block>

          <Block
            card
            padding={sizes.sm}
            marginBottom={sizes.sm}
            style={{ backgroundColor: colors.card }}>
            <Text size={13} semibold marginBottom={sizes.sm} color={colors.primary}>
              Supplier Information
            </Text>

            {/* Supplier Dropdown with Search */}
            <Block marginBottom={sizes.sm}>
              <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                Select Supplier *
              </Text>
              {loadingSuppliers ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <TouchableOpacity
                  onPress={() => setShowSupplierPicker(!showSupplierPicker)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.sm,
                    paddingVertical: sizes.s,
                    backgroundColor: colors.background,
                  }}>
                  <Text size={12} color={selectedSupplier ? colors.text : colors.gray}>
                    {selectedSupplier ? `${selectedSupplier.supplier_number} - ${selectedSupplier.supplier_name}` : 'Tap to select supplier'}
                  </Text>
                </TouchableOpacity>
              )}

              {/* Supplier Search Dropdown */}
              {showSupplierPicker && (
                <Block
                  card
                  marginTop={sizes.xs}
                  padding={sizes.sm}
                  style={{
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    maxHeight: 320,
                  }}>
                  {/* Search Input */}
                  <TextInput
                    placeholder="Search supplier name or number..."
                    placeholderTextColor={String(colors.gray)}
                    value={supplierSearch}
                    onChangeText={setSupplierSearch}
                    style={{
                      borderWidth: 1,
                      borderColor: colors.gray,
                      borderRadius: 6,
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.xs,
                      marginBottom: sizes.sm,
                      fontSize: 12,
                      color: String(colors.text),
                      backgroundColor: String(colors.background),
                    }}
                    autoFocus
                  />

                  {/* Supplier List - Using FlatList for proper scrolling */}
                  <FlatList
                    data={suppliers
                      .filter((supplier) =>
                        supplier.supplier_name
                          .toLowerCase()
                          .includes(supplierSearch.toLowerCase()) ||
                        (supplier.supplier_number || '')
                          .toLowerCase()
                          .includes(supplierSearch.toLowerCase())
                      )
                      .slice(0, 50)}
                    keyExtractor={(item) => item.supplier_id.toString()}
                    style={{ maxHeight: 200 }}
                    nestedScrollEnabled={true}
                    keyboardShouldPersistTaps="handled"
                    renderItem={({ item: supplier }) => (
                      <Pressable
                        onPress={() => {
                          handleSupplierChange(supplier.supplier_id);
                          setShowSupplierPicker(false);
                          setSupplierSearch('');
                        }}
                        style={{
                          padding: 10,
                          borderBottomWidth: 1,
                          borderBottomColor: `${String(colors.gray)}20`,
                        }}>
                        <Text size={12} semibold>
                          {supplier.supplier_number} - {supplier.supplier_name}
                        </Text>
                      </Pressable>
                    )}
                    ListEmptyComponent={
                      <Text size={11} color={colors.gray} style={{ padding: 10 }}>
                        No suppliers found
                      </Text>
                    }
                  />

                  {/* Close Button */}
                  <TouchableOpacity
                    onPress={() => {
                      setShowSupplierPicker(false);
                      setSupplierSearch('');
                    }}
                    style={{
                      marginTop: sizes.sm,
                      padding: sizes.xs,
                      backgroundColor: colors.gray,
                      borderRadius: 4,
                      alignItems: 'center',
                    }}>
                    <Text size={11} white>
                      Close
                    </Text>
                  </TouchableOpacity>
                </Block>
              )}
            </Block>

            {loadingSupplierDetails && (
              <Block marginVertical={sizes.sm} align="center">
                <ActivityIndicator size="small" color={colors.primary} />
                <Text size={10} color={colors.gray} marginTop={sizes.xs}>
                  Loading supplier details...
                </Text>
              </Block>
            )}

            {/* Supplier Site */}
            <Block marginBottom={sizes.sm}>
              <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                Supplier Site *
              </Text>
              <TouchableOpacity
                disabled={!supplierDetails || !supplierDetails.sites || supplierDetails.sites.length === 0}
                onPress={() => setShowSitePicker(true)}
                style={{
                  borderWidth: 1,
                  borderColor: colors.gray,
                  borderRadius: 6,
                  paddingHorizontal: sizes.sm,
                  paddingVertical: sizes.s,
                  backgroundColor: !supplierDetails ? `${String(colors.gray)}30` : colors.background,
                  opacity: !supplierDetails ? 0.6 : 1,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}>
                <Text size={12} color={!supplierDetails ? colors.gray : colors.text}>
                  {(() => {
                    const site = supplierDetails?.sites?.find((s) => s.supplier_site_id === selectedSiteId);
                    if (site) {
                      return `${site.supplier_site_number || ''} / ${site.supplier_site_name}`;
                    }
                    return 'Select supplier first';
                  })()}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.gray} />
              </TouchableOpacity>
            </Block>

            {/* Supplier Ref No + Project Name - Same Row */}
            <Block row marginBottom={sizes.sm}>
              {/* Supplier Ref No */}
              <Block flex={1} marginRight={sizes.xs}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Supplier Ref No *
                </Text>
                <TextInput
                  placeholder="Enter reference..."
                  placeholderTextColor={String(colors.gray)}
                  value={supplierRefNo}
                  onChangeText={setSupplierRefNo}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.s,
                    paddingVertical: sizes.s,
                    fontSize: 10,
                    color: String(colors.text),
                    backgroundColor: String(colors.background),
                  }}
                />
              </Block>

              {/* Project Name */}
              <Block flex={1} marginLeft={sizes.xs}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Project Name
                </Text>
                <TouchableOpacity
                  onPress={() => setShowProjectPicker(true)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.s,
                    paddingVertical: sizes.s,
                    backgroundColor: colors.background,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <Text size={10} numberOfLines={1} color={selectedProjectId ? colors.text : colors.gray}>
                    {projects.find((p) => p.project_id === selectedProjectId)?.project_name || 'Select...'}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={colors.gray} />
                </TouchableOpacity>
              </Block>
            </Block>

            {/* Freight Carrier + Delivery Date - Same Row */}
            <Block row marginBottom={sizes.sm}>
              {/* Freight Carrier */}
              <Block flex={1} marginRight={sizes.xs}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Freight Carrier *
                </Text>
                <TouchableOpacity
                  disabled={!supplierDetails || !supplierDetails.freight_carriers || supplierDetails.freight_carriers.length === 0}
                  onPress={() => setShowFreightCarrierPicker(true)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.s,
                    paddingVertical: sizes.s,
                    backgroundColor: !supplierDetails ? `${String(colors.gray)}30` : colors.background,
                    opacity: !supplierDetails ? 0.6 : 1,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <Text size={10} numberOfLines={1} color={!supplierDetails ? colors.gray : colors.text}>
                    {supplierDetails?.freight_carriers?.find((c) => c.freight_carrier_id === selectedFreightCarrierId)?.carrier_name || 'Select...'}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={colors.gray} />
                </TouchableOpacity>
              </Block>

              {/* Delivery Date */}
              <Block flex={1} marginLeft={sizes.xs}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Delivery Date
                </Text>
                <Pressable
                  onPress={() => setShowDeliveryDatePicker(true)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.s,
                    paddingVertical: sizes.s,
                    backgroundColor: colors.background,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <Text size={10}>{formatDateDisplay(deliveryDate)}</Text>
                  <Ionicons name="calendar-outline" size={14} color={colors.primary} />
                </Pressable>
                {showDeliveryDatePicker && (
                  <DateTimePicker
                    value={deliveryDate}
                    mode="date"
                    display="default"
                    minimumDate={getTodayDate()}
                    onChange={(event, selectedDate) => {
                      setShowDeliveryDatePicker(false);
                      if (selectedDate) {
                        selectedDate.setHours(0, 0, 0, 0);
                        setDeliveryDate(selectedDate);
                      }
                    }}
                  />
                )}
              </Block>
            </Block>
          </Block>

          {/* ============================================================ */}
          {/* ADDITIONAL DETAILS */}
          {/* ============================================================ */}
          <Block
            card
            padding={sizes.sm}
            marginBottom={sizes.sm}
            style={{ backgroundColor: colors.card }}>
            <Text size={13} semibold marginBottom={sizes.sm} color={colors.primary}>
              Additional Details
            </Text>

            {/* Payment Term + Payment Method - Same Row */}
            <Block row marginBottom={sizes.sm}>
              {/* Payment Term */}
              <Block flex={1} marginRight={sizes.xs}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Payment Term
                </Text>
                <TouchableOpacity
                  disabled={!supplierDetails || !supplierDetails.payment_terms || supplierDetails.payment_terms.length === 0}
                  onPress={() => setShowPaymentTermPicker(true)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.s,
                    paddingVertical: sizes.s,
                    backgroundColor: !supplierDetails ? `${String(colors.gray)}30` : colors.background,
                    opacity: !supplierDetails ? 0.6 : 1,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <Text size={10} numberOfLines={1} color={!supplierDetails ? colors.gray : colors.text}>
                    {supplierDetails?.payment_terms?.find((t) => t.payment_term_id === selectedPaymentTermId)?.payment_term_name || 'Select...'}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={colors.gray} />
                </TouchableOpacity>
              </Block>

              {/* Payment Method */}
              <Block flex={1} marginLeft={sizes.xs}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Payment Method *
                </Text>
                <TouchableOpacity
                  disabled={!supplierDetails || !supplierDetails.payment_methods || supplierDetails.payment_methods.length === 0}
                  onPress={() => setShowPaymentMethodPicker(true)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.s,
                    paddingVertical: sizes.s,
                    backgroundColor: !supplierDetails ? `${String(colors.gray)}30` : colors.background,
                    opacity: !supplierDetails ? 0.6 : 1,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <Text size={10} numberOfLines={1} color={!supplierDetails ? colors.gray : colors.text}>
                    {supplierDetails?.payment_methods?.find((m) => m.payment_method_id === selectedPaymentMethodId)?.payment_method_name || 'Select...'}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={colors.gray} />
                </TouchableOpacity>
              </Block>
            </Block>

            {/* Insurance Term + Freight Term - Same Row */}
            <Block row marginBottom={sizes.sm}>
              {/* Insurance Term */}
              <Block flex={1} marginRight={sizes.xs}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Insurance Term *
                </Text>
                <TouchableOpacity
                  disabled={!supplierDetails || !supplierDetails.insurance_terms || supplierDetails.insurance_terms.length === 0}
                  onPress={() => setShowInsuranceTermPicker(true)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.s,
                    paddingVertical: sizes.s,
                    backgroundColor: !supplierDetails ? `${String(colors.gray)}30` : colors.background,
                    opacity: !supplierDetails ? 0.6 : 1,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <Text size={10} numberOfLines={1} color={!supplierDetails ? colors.gray : colors.text}>
                    {supplierDetails?.insurance_terms?.find((t) => t.insurance_term_id === selectedInsuranceTermId)?.insurance_term_name || 'Select...'}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={colors.gray} />
                </TouchableOpacity>
              </Block>

              {/* Freight Term (FOB Point) */}
              <Block flex={1} marginLeft={sizes.xs}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Freight Term (FOB)
                </Text>
                <TouchableOpacity
                  disabled={!supplierDetails || !supplierDetails.freight_terms || supplierDetails.freight_terms.length === 0}
                  onPress={() => setShowFreightTermPicker(true)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.s,
                    paddingVertical: sizes.s,
                    backgroundColor: !supplierDetails ? `${String(colors.gray)}30` : colors.background,
                    opacity: !supplierDetails ? 0.6 : 1,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <Text size={10} numberOfLines={1} color={!supplierDetails ? colors.gray : colors.text}>
                    {supplierDetails?.freight_terms?.find((t) => t.frieghtterm_id === selectedFreightTermId)?.fob_point_name || 'Select...'}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={colors.gray} />
                </TouchableOpacity>
              </Block>
            </Block>

            {/* Quotation Date - Full Width */}
            <Block marginBottom={sizes.sm}>
              <Block flex={1}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Quotation Date
                </Text>
                <Pressable
                  onPress={() => setShowQuotationDatePicker(true)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.s,
                    paddingVertical: sizes.s,
                    backgroundColor: colors.background,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <Text size={10}>{formatDateDisplay(quotationDate)}</Text>
                  <Ionicons name="calendar-outline" size={14} color={colors.primary} />
                </Pressable>
                {showQuotationDatePicker && (
                  <DateTimePicker
                    value={quotationDate}
                    mode="date"
                    display="default"
                    minimumDate={getTodayDate()}
                    maximumDate={getTodayDate()}
                    onChange={(event, selectedDate) => {
                      setShowQuotationDatePicker(false);
                      if (selectedDate) {
                        selectedDate.setHours(0, 0, 0, 0);
                        setQuotationDate(selectedDate);
                      }
                    }}
                  />
                )}
              </Block>
            </Block>

            {/* Delivery Term */}
            <Block marginBottom={sizes.sm}>
              <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                Delivery Term
              </Text>
              <TouchableOpacity
                disabled={!supplierDetails || !supplierDetails.delivery_terms || supplierDetails.delivery_terms.length === 0}
                onPress={() => setShowDeliveryTermPicker(true)}
                style={{
                  borderWidth: 1,
                  borderColor: colors.gray,
                  borderRadius: 6,
                  paddingHorizontal: sizes.sm,
                  paddingVertical: sizes.s,
                  backgroundColor: !supplierDetails ? `${String(colors.gray)}30` : colors.background,
                  opacity: !supplierDetails ? 0.6 : 1,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}>
                <Text size={12} color={!supplierDetails ? colors.gray : colors.text}>
                  {supplierDetails?.delivery_terms?.find((t) => t.delivery_terms_id === selectedDeliveryTermId)?.delivery_term_name || 'Select supplier first'}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.gray} />
              </TouchableOpacity>
            </Block>

            {/* Charges Section - Collapsible */}
            <Block marginBottom={sizes.sm}>
              <TouchableOpacity
                onPress={() => {
                  // Toggle charges visibility
                }}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: sizes.xs,
                }}>
                <Text size={11} semibold color={colors.primary}>
                  Additional Charges
                </Text>
                <Ionicons name="add-circle-outline" size={16} color={colors.primary} />
              </TouchableOpacity>

              {/* Charges Grid - 2 columns */}
              <Block row marginBottom={sizes.xs}>
                {/* Packing Charges */}
                <TouchableOpacity
                  onPress={() => {
                    setActiveChargeType('packing');
                    setTempChargeAmount(packingCharges.amount);
                    setTempChargeTaxGroupId(packingCharges.tax_group_id);
                    setShowChargesPopup(true);
                  }}
                  style={{
                    flex: 1,
                    marginRight: sizes.xs,
                    borderWidth: 1,
                    borderColor: packingCharges.amount ? colors.primary : colors.gray,
                    borderRadius: 6,
                    padding: sizes.xs,
                    backgroundColor: packingCharges.amount ? `${String(colors.primary)}10` : colors.background,
                  }}>
                  <Text size={9} color={colors.gray}>Packing</Text>
                  <Text size={11} semibold color={packingCharges.amount ? colors.primary : colors.text}>
                    {packingCharges.amount ? `₹${packingCharges.amount}` : 'Add...'}
                  </Text>
                </TouchableOpacity>

                {/* Transport Charges */}
                <TouchableOpacity
                  onPress={() => {
                    setActiveChargeType('transport');
                    setTempChargeAmount(transportCharges.amount);
                    setTempChargeTaxGroupId(transportCharges.tax_group_id);
                    setShowChargesPopup(true);
                  }}
                  style={{
                    flex: 1,
                    marginLeft: sizes.xs,
                    borderWidth: 1,
                    borderColor: transportCharges.amount ? colors.primary : colors.gray,
                    borderRadius: 6,
                    padding: sizes.xs,
                    backgroundColor: transportCharges.amount ? `${String(colors.primary)}10` : colors.background,
                  }}>
                  <Text size={9} color={colors.gray}>Transport</Text>
                  <Text size={11} semibold color={transportCharges.amount ? colors.primary : colors.text}>
                    {transportCharges.amount ? `₹${transportCharges.amount}` : 'Add...'}
                  </Text>
                </TouchableOpacity>
              </Block>

              <Block row marginBottom={sizes.xs}>
                {/* Insurance Charges */}
                <TouchableOpacity
                  onPress={() => {
                    setActiveChargeType('insurance');
                    setTempChargeAmount(insuranceCharges.amount);
                    setTempChargeTaxGroupId(insuranceCharges.tax_group_id);
                    setShowChargesPopup(true);
                  }}
                  style={{
                    flex: 1,
                    marginRight: sizes.xs,
                    borderWidth: 1,
                    borderColor: insuranceCharges.amount ? colors.primary : colors.gray,
                    borderRadius: 6,
                    padding: sizes.xs,
                    backgroundColor: insuranceCharges.amount ? `${String(colors.primary)}10` : colors.background,
                  }}>
                  <Text size={9} color={colors.gray}>Insurance</Text>
                  <Text size={11} semibold color={insuranceCharges.amount ? colors.primary : colors.text}>
                    {insuranceCharges.amount ? `₹${insuranceCharges.amount}` : 'Add...'}
                  </Text>
                </TouchableOpacity>

                {/* Unloading Charges */}
                <TouchableOpacity
                  onPress={() => {
                    setActiveChargeType('unloading');
                    setTempChargeAmount(unloadingCharges.amount);
                    setTempChargeTaxGroupId(unloadingCharges.tax_group_id);
                    setShowChargesPopup(true);
                  }}
                  style={{
                    flex: 1,
                    marginLeft: sizes.xs,
                    borderWidth: 1,
                    borderColor: unloadingCharges.amount ? colors.primary : colors.gray,
                    borderRadius: 6,
                    padding: sizes.xs,
                    backgroundColor: unloadingCharges.amount ? `${String(colors.primary)}10` : colors.background,
                  }}>
                  <Text size={9} color={colors.gray}>Unloading</Text>
                  <Text size={11} semibold color={unloadingCharges.amount ? colors.primary : colors.text}>
                    {unloadingCharges.amount ? `₹${unloadingCharges.amount}` : 'Add...'}
                  </Text>
                </TouchableOpacity>
              </Block>

              <Block row>
                {/* Other Freight */}
                <TouchableOpacity
                  onPress={() => {
                    setActiveChargeType('otherFreight');
                    setTempChargeAmount(otherFreightAmount.amount);
                    setTempChargeTaxGroupId(otherFreightAmount.tax_group_id);
                    setShowChargesPopup(true);
                  }}
                  style={{
                    flex: 1,
                    marginRight: sizes.xs,
                    borderWidth: 1,
                    borderColor: otherFreightAmount.amount ? colors.primary : colors.gray,
                    borderRadius: 6,
                    padding: sizes.xs,
                    backgroundColor: otherFreightAmount.amount ? `${String(colors.primary)}10` : colors.background,
                  }}>
                  <Text size={9} color={colors.gray}>Other Freight</Text>
                  <Text size={11} semibold color={otherFreightAmount.amount ? colors.primary : colors.text}>
                    {otherFreightAmount.amount ? `₹${otherFreightAmount.amount}` : 'Add...'}
                  </Text>
                </TouchableOpacity>

                {/* Other Tax */}
                <TouchableOpacity
                  onPress={() => {
                    setActiveChargeType('otherTax');
                    setTempChargeAmount(otherTaxAmount.amount);
                    setTempChargeTaxGroupId(otherTaxAmount.tax_group_id);
                    setShowChargesPopup(true);
                  }}
                  style={{
                    flex: 1,
                    marginLeft: sizes.xs,
                    borderWidth: 1,
                    borderColor: otherTaxAmount.amount ? colors.primary : colors.gray,
                    borderRadius: 6,
                    padding: sizes.xs,
                    backgroundColor: otherTaxAmount.amount ? `${String(colors.primary)}10` : colors.background,
                  }}>
                  <Text size={9} color={colors.gray}>Other Tax</Text>
                  <Text size={11} semibold color={otherTaxAmount.amount ? colors.primary : colors.text}>
                    {otherTaxAmount.amount ? `₹${otherTaxAmount.amount}` : 'Add...'}
                  </Text>
                </TouchableOpacity>
              </Block>
            </Block>

            {/* Bill To Address + Ship To Link - Same Row */}
            <Block row marginBottom={sizes.sm}>
              {/* Bill To Address */}
              <Block flex={1}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Bill To Address
                </Text>
                <Block
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: 6,
                    paddingHorizontal: sizes.s,
                    paddingVertical: sizes.s,
                    backgroundColor: !supplierDetails ? `${String(colors.gray)}30` : colors.background,
                    minHeight: 50,
                    opacity: !supplierDetails ? 0.6 : 1,
                  }}>
                  <Text size={10} numberOfLines={3} color={billToAddress ? colors.text : colors.gray}>
                    {billToAddress || (supplierDetails ? 'Not available' : 'Select supplier first')}
                  </Text>
                </Block>
              </Block>
            </Block>

            {/* Ship To Address - Popup Button */}
            {supplierDetails && (
              <TouchableOpacity
                onPress={() => setShowShipToAddressPopup(true)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginBottom: sizes.sm,
                }}>
                <Ionicons name="location-outline" size={14} color={shipToAddress ? colors.primary : colors.gray} />
                <Text size={11} color={shipToAddress ? colors.primary : colors.gray} marginLeft={sizes.xs}>
                  {shipToAddress ? 'View Ship To Address' : 'Ship To Address (Not Available)'}
                </Text>
              </TouchableOpacity>
            )}
          </Block>

          {/* Product Lines */}
          {selectedSupplierId && selectedSiteId && (
            <Block marginBottom={sizes.sm}>
              <Block
                row
                justify="space-between"
                align="center"
                marginBottom={sizes.sm}>
                <Text size={13} semibold color={colors.primary}>
                  Product Lines {productLines.length > 0 && `(${productLines.length})`}
                </Text>
                <Button
                  onPress={() => {
                    setSelectedProductIds(new Set());
                    setProductSearch('');
                    setProducts([]);
                    setProductPage(1);
                    setProductHasMore(false);
                    setShowProductPicker(true);
                    loadProductsPage(1, '');
                  }}
                  disabled={!selectedSupplierId || !selectedSiteId || loadingProducts}>
                  <Text bold size={15}>
                    + Add Products
                  </Text>
                </Button>
              </Block>

              {loadingProducts && (
                <Block flex={0} marginVertical={sizes.sm} align="center">
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text size={10} color={colors.gray} marginTop={sizes.xs}>
                    Loading products...
                  </Text>
                </Block>
              )}

              {productLines.length === 0 ? (
                <Block
                  card
                  padding={sizes.l}
                  flex={0}
                  align="center"
                  justify="center"
                  style={{ backgroundColor: colors.card }}>
                  <Text color={colors.gray} size={12}>
                    No products added yet
                  </Text>
                  <Text color={colors.gray} size={10} marginTop={sizes.xs}>
                    Tap "+ Add Products" to select products
                  </Text>
                </Block>
              ) : (
                <>
                  {/* Product Line Cards with Expandable Editing */}
                  {productLines.map((line, index) => (
                    <Block
                      key={line.line_id}
                      card
                      flex={0}
                      marginBottom={sizes.xs}
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: expandedLineId === line.line_id ? colors.primary : colors.gray,
                      }}>
                      {/* Header Row - Always Visible */}
                      <TouchableOpacity
                        onPress={() => setExpandedLineId(expandedLineId === line.line_id ? null : line.line_id)}
                        style={{
                          padding: sizes.s,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}>
                        <Block flex={1}>
                          <Text size={11} semibold numberOfLines={1}>
                            {index + 1}. {line.product_name || 'Unknown Product'}
                          </Text>
                          <Block row marginTop={2}>
                            {(line.hsn_display_code || line.hsn_code) && (
                              <Text size={9} gray>HSN: {line.hsn_display_code || line.hsn_code}</Text>
                            )}

                            <Text size={9} gray marginLeft={sizes.xs}>
                              • Qty: {line.qty || '0'} × ₹{parseFloat(line.unit_price || '0').toFixed(2)}
                            </Text>

                            {/* Inline last previous cost (if available) */}
                            {line.product_id && prevCostsByProduct[line.product_id] && prevCostsByProduct[line.product_id].length > 0 && (
                              <Text size={9} gray marginLeft={sizes.xs}>
                                • Last PVS: ₹{Number(prevCostsByProduct[line.product_id][0].pvs_cost).toFixed(2)} on {formatDateDisplay(new Date(prevCostsByProduct[line.product_id][0].supplier_invoice_date))}
                              </Text>
                            )}

                            {/* View history button */}
                            <TouchableOpacity onPress={() => openPrevCostsForProduct(line.product_id)} style={{ marginLeft: sizes.xs }}>
                              <Text size={9} color={colors.primary}>History</Text>
                            </TouchableOpacity>
                          </Block>
                        </Block>
                        <Block flex={0} row align="center">
                          <Block flex={0} marginRight={sizes.s}>
                            <Text size={11} semibold color={colors.primary}>
                              ₹{line.line_total.toFixed(2)}
                            </Text>
                          </Block>
                          <Ionicons 
                            name={expandedLineId === line.line_id ? "chevron-up" : "chevron-down"} 
                            size={16} 
                            color={colors.gray} 
                          />
                        </Block>
                      </TouchableOpacity>

                      {/* Expanded Editing Section */}
                      {expandedLineId === line.line_id && (
                        <Block padding={sizes.s} style={{ borderTopWidth: 1, borderTopColor: colors.gray }}>
                          {/* Row 1: Price + Qty */}
                          <Block row marginBottom={sizes.s}>
                            <Block flex={1} marginRight={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>Unit Price</Text>
                              <TextInput
                                value={line.unit_price}
                                onChangeText={(text) => handlePriceChange(line.line_id, text)}
                                keyboardType="decimal-pad"
                                placeholder="0.00"
                                placeholderTextColor={String(colors.gray)}
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.gray,
                                  borderRadius: 4,
                                  padding: 6,
                                  color: String(colors.text),
                                  fontSize: 11,
                                }}
                              />
                            </Block>
                            <Block flex={1} marginLeft={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>Quantity</Text>
                              <TextInput
                                value={line.qty}
                                onChangeText={(text) => handleQuantityChange(line.line_id, text)}
                                keyboardType="numeric"
                                placeholder="0"
                                placeholderTextColor={String(colors.gray)}
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.gray,
                                  borderRadius: 4,
                                  padding: 6,
                                  color: String(colors.text),
                                  fontSize: 11,
                                }}
                              />
                            </Block>
                            <Block flex={1} marginLeft={sizes.xs} marginRight={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>Discount (%)</Text>
                              <TextInput
                                value={line.discount_percentage}
                                onChangeText={(text) => handleDiscountPercentageChange(line.line_id, text)}
                                keyboardType="decimal-pad"
                                placeholder="0"
                                placeholderTextColor={String(colors.gray)}
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.gray,
                                  borderRadius: 4,
                                  padding: 6,
                                  color: String(colors.text),
                                  fontSize: 11,
                                }}
                              />
                            </Block>
                            <Block flex={1} marginLeft={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>Discount Amt</Text>
                              <TextInput
                                value={line.discount_amount}
                                onChangeText={(text) => handleDiscountAmountChange(line.line_id, text)}
                                keyboardType="decimal-pad"
                                placeholder="0.00"
                                placeholderTextColor={String(colors.gray)}
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.gray,
                                  borderRadius: 4,
                                  padding: 6,
                                  color: String(colors.text),
                                  fontSize: 11,
                                }}
                              />
                            </Block>
                          </Block>

                          {/* Row 2: Discount % + Discount Amount */}
                          <Block row marginBottom={sizes.s}>

                          </Block>

                          {/* Row 3: Tax Info (Read Only) */}
                          <Block row marginBottom={sizes.s}>
                            <Block flex={1} marginRight={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>Tax %</Text>
                              <Block
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.gray,
                                  borderRadius: 4,
                                  padding: 6,
                                  backgroundColor: `${String(colors.gray)}20`,
                                }}>
                                <Text size={11} color={colors.text}>{line.tax_percentage}%</Text>
                              </Block>
                            </Block>
                            <Block flex={1} marginLeft={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>Tax Amount</Text>
                              <Block
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.gray,
                                  borderRadius: 4,
                                  padding: 6,
                                  backgroundColor: `${String(colors.gray)}20`,
                                }}>
                                <Text size={11} color={colors.text}>₹{line.tax_amount.toFixed(2)}</Text>
                              </Block>
                            </Block>
                          </Block>

                          {/* Row 4: Line Total (Read Only) */}
                          <Block row marginBottom={sizes.s}>
                            <Block flex={1} marginRight={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>Line Total</Text>
                              <Block
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.primary,
                                  borderRadius: 4,
                                  padding: 6,
                                  backgroundColor: `${String(colors.primary)}10`,
                                }}>
                                <Text size={12} semibold color={colors.primary}>₹{line.line_total.toFixed(2)}</Text>
                              </Block>
                            </Block>
                            <Block flex={1} marginLeft={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>Promised Date</Text>
                              <Pressable
                                onPress={() => {
                                  setPromisedDateLineId(line.line_id);
                                  setShowPromisedDatePicker(true);
                                }}
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.gray,
                                  borderRadius: 4,
                                  padding: 6,
                                  flexDirection: 'row',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  backgroundColor: colors.background,
                                }}>
                                <Text size={11} color={line.promised_date ? colors.text : colors.gray}>
                                  {line.promised_date || 'Select date...'}
                                </Text>
                                <Ionicons name="calendar-outline" size={14} color={colors.primary} />
                              </Pressable>
                            </Block>
                          </Block>

                          {/* Row 5: Comments */}
                          <Block marginBottom={sizes.s}>
                            <Text size={10} gray marginBottom={2}>Comments</Text>
                            <TextInput
                              value={line.comments}
                              onChangeText={(text) => handleCommentsChange(line.line_id, text)}
                              placeholder="Enter comments..."
                              placeholderTextColor={String(colors.gray)}
                              multiline
                              style={{
                                borderWidth: 1,
                                borderColor: colors.gray,
                                borderRadius: 4,
                                padding: 6,
                                color: String(colors.text),
                                fontSize: 11,
                                minHeight: 40,
                              }}
                            />
                          </Block>

                          {/* Row 6: Promised Date */}
                          <Block row marginBottom={sizes.s}>

                          </Block>

                          {showPromisedDatePicker && promisedDateLineId === line.line_id && (
                            <DateTimePicker
                              value={line.promised_date ? new Date(line.promised_date) : getTodayDate()}
                              mode="date"
                              display="default"
                              minimumDate={getTodayDate()}
                              onChange={(event, selectedDate) => {
                                setShowPromisedDatePicker(false);
                                setPromisedDateLineId(null);
                                if (selectedDate) {
                                  const formattedDate = formatDateAPI(selectedDate);
                                  setProductLines(prev => prev.map(l => 
                                    l.line_id === line.line_id 
                                      ? { ...l, promised_date: formattedDate }
                                      : l
                                  ));
                                }
                              }}
                            />
                          )}

                          {/* Delete Button */}
                          <TouchableOpacity
                            onPress={() => removeProductLine(line.line_id)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: sizes.xs,
                              backgroundColor: `${String(colors.danger)}20`,
                              borderRadius: 4,
                            }}>
                            <Ionicons name="trash-outline" size={14} color={colors.danger} />
                            <Text size={11} color={colors.danger} marginLeft={sizes.xs}>
                              Remove Line
                            </Text>
                          </TouchableOpacity>
                        </Block>
                      )}
                    </Block>
                  ))}
                </>
              )}
            </Block>
          )}

          {/* Remarks */}
          <Block marginBottom={sizes.sm}>
            <Text size={12} semibold marginBottom={sizes.xs} color={colors.gray}>
              Remarks (Optional)
            </Text>
            <TextInput
              value={remarks}
              onChangeText={setRemarks}
              placeholder="Enter remarks..."
              placeholderTextColor={String(colors.gray)}
              multiline
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: 6,
                paddingHorizontal: sizes.sm,
                paddingVertical: sizes.s,
                backgroundColor: String(colors.card),
                minHeight: 70,
                color: String(colors.text),
                fontSize: 11,
                textAlignVertical: 'top',
              }}
            />
          </Block>

          {/* File Attachments */}
          <Block
            card
            padding={sizes.sm}
            marginBottom={sizes.sm}
            style={{ backgroundColor: colors.card }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text size={13} semibold color={colors.primary}>
                Attachments
              </Text>
              <TouchableOpacity
                onPress={handlePickFiles}
                style={{
                  paddingHorizontal: sizes.sm,
                  paddingVertical: sizes.xs,
                  backgroundColor: colors.primary,
                  borderRadius: 6,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}>
                <Ionicons name="attach" size={16} color="white" style={{ marginRight: 4 }} />
                <Text white semibold size={11}>
                  Add Files
                </Text>
              </TouchableOpacity>
            </Block>

            {/* Existing attachments from server (shown in edit mode) */}
            {serverAttachments.length > 0 && (
              <Block flex={0} marginBottom={sizes.xs}>
                {serverAttachments.map((att: any, idx: number) => (
                  <Block
                    key={`srv-${idx}`}
                    flex={0}
                    row
                    align="center"
                    justify="space-between"
                    padding={sizes.s}
                    marginBottom={sizes.xs}
                    style={{
                      backgroundColor: `${String(colors.gray)}06`,
                      borderRadius: 6,
                      borderLeftWidth: 3,
                      borderLeftColor: colors.info,
                    }}>
                    <Block flex={0} row align="center" style={{ flex: 1 }}>
                      <Ionicons
                        name={att.mime_type?.includes('pdf') ? 'document-text' : att.mime_type?.includes('image') ? 'image' : 'attach'}
                        size={20}
                        color={colors.info}
                        style={{ marginRight: 8 }}
                      />
                      <Block flex={1}>
                        <Text size={11} semibold numberOfLines={1}>
                          {att.name}
                        </Text>
                        <Text size={10} color={colors.gray}>
                          {att.size ? `${(att.size / 1024).toFixed(1)} KB` : ''} {att.source === 'web' ? '(web)' : ''}
                        </Text>
                      </Block>
                    </Block>

                    <Block row>
                      {att.url && (
                        <TouchableOpacity
                          onPress={() => {
                            // open URL in external browser / share logic handled elsewhere
                            // reuse Linking.openURL where needed (kept minimal here)
                            try { window?.open ? window.open(att.url) : null; } catch (e) { /* noop */ }
                          }}
                          style={{ padding: sizes.xs, marginRight: sizes.xs }}>
                          <Ionicons name="download" size={18} color={colors.primary} />
                        </TouchableOpacity>
                      )}

                      <TouchableOpacity
                        onPress={() => handleDeleteServerAttachment(att)}
                        style={{ padding: sizes.xs }}>
                        <Ionicons name="trash" size={18} color={att.id ? colors.danger : colors.gray} />
                      </TouchableOpacity>
                    </Block>
                  </Block>
                ))}
              </Block>
            )}

            {selectedFiles.length === 0 ? (
              <Block
                flex={0}
                align="center"
                justify="center"
                padding={sizes.md}
                style={{
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: colors.gray,
                  borderRadius: 8,
                  backgroundColor: `${String(colors.gray)}08`,
                }}>
                <Ionicons name="cloud-upload-outline" size={32} color={colors.gray} />
                <Text size={11} color={colors.gray} marginTop={sizes.xs}>
                  No files selected
                </Text>
                <Text size={10} color={colors.gray}>
                  PDF, Images, Office docs (Max 1 MB)
                </Text>
              </Block>
            ) : (
              <Block flex={0}>
                {selectedFiles.map((file, index) => (
                  <Block
                    key={index}
                    flex={0}
                    row
                    align="center"
                    justify="space-between"
                    padding={sizes.s}
                    marginBottom={sizes.xs}
                    style={{
                      backgroundColor: `${String(colors.primary)}08`,
                      borderRadius: 6,
                      borderLeftWidth: 3,
                      borderLeftColor: colors.primary,
                    }}>
                    <Block flex={0} row align="center" style={{ flex: 1 }}>
                      <Ionicons
                        name={
                          file.mimeType?.includes('pdf')
                            ? 'document-text'
                            : file.mimeType?.includes('image')
                            ? 'image'
                            : 'document'
                        }
                        size={20}
                        color={colors.primary}
                        style={{ marginRight: 8 }}
                      />
                      <Block flex={1}>
                        <Text size={11} semibold numberOfLines={1}>
                          {file.name}
                        </Text>
                        <Text size={10} color={colors.gray}>
                          {(file.size / 1024).toFixed(1)} KB
                        </Text>
                      </Block>
                    </Block>
                    <TouchableOpacity
                      onPress={() => handleRemoveFile(index)}
                      style={{ padding: sizes.xs }}>
                      <Ionicons name="close-circle" size={20} color={colors.danger} />
                    </TouchableOpacity>
                  </Block>
                ))}
                <Text size={10} color={colors.gray} marginTop={sizes.xs}>
                  {selectedFiles.length} file(s) selected • Files will be uploaded after quotation creation
                </Text>
              </Block>
            )}
          </Block>

          {/* Summary Card */}
          {productLines.length > 0 && (
            <Block
              card
              flex={0}
              marginBottom={sizes.sm}
              padding={sizes.sm}
              style={{
                backgroundColor: colors.card,
                borderLeftWidth: 4,
                borderLeftColor: colors.primary,
              }}>
              <Text size={13} semibold marginBottom={sizes.sm} color={colors.primary}>
                Quotation Summary
              </Text>

              <Block row justify="space-between" marginBottom={sizes.xs}>
                <Text size={11} color={colors.gray}>
                  Total Lines:
                </Text>
                <Text size={11} semibold>
                  {productLines.length}
                </Text>
              </Block>

              <Block row justify="space-between" marginBottom={sizes.xs}>
                <Text size={11} color={colors.gray}>
                  Sub Total:
                </Text>
                <Text size={11} semibold>
                  ₹{subTotal.toFixed(2)}
                </Text>
              </Block>

              {/* Additional Charges Section */}
              {chargesTotal > 0 && (
                <Block marginBottom={sizes.xs}>
                  <Text size={11} color={colors.gray} marginBottom={sizes.xs}>
                    Additional Charges:
                  </Text>
                  {packingWithTax > 0 && (
                    <Block row justify="space-between" marginLeft={sizes.sm} marginBottom={sizes.xs}>
                      <Text size={10} color={colors.gray}>
                        Packing:
                      </Text>
                      <Text size={10} semibold>
                        ₹{packingWithTax.toFixed(2)}
                      </Text>
                    </Block>
                  )}
                  {transportWithTax > 0 && (
                    <Block row justify="space-between" marginLeft={sizes.sm} marginBottom={sizes.xs}>
                      <Text size={10} color={colors.gray}>
                        Transport:
                      </Text>
                      <Text size={10} semibold>
                        ₹{transportWithTax.toFixed(2)}
                      </Text>
                    </Block>
                  )}
                  {insuranceWithTax > 0 && (
                    <Block row justify="space-between" marginLeft={sizes.sm} marginBottom={sizes.xs}>
                      <Text size={10} color={colors.gray}>
                        Insurance:
                      </Text>
                      <Text size={10} semibold>
                        ₹{insuranceWithTax.toFixed(2)}
                      </Text>
                    </Block>
                  )}
                  {unloadingWithTax > 0 && (
                    <Block row justify="space-between" marginLeft={sizes.sm} marginBottom={sizes.xs}>
                      <Text size={10} color={colors.gray}>
                        Unloading:
                      </Text>
                      <Text size={10} semibold>
                        ₹{unloadingWithTax.toFixed(2)}
                      </Text>
                    </Block>
                  )}
                  {otherFreightWithTax > 0 && (
                    <Block row justify="space-between" marginLeft={sizes.sm} marginBottom={sizes.xs}>
                      <Text size={10} color={colors.gray}>
                        Other Freight:
                      </Text>
                      <Text size={10} semibold>
                        ₹{otherFreightWithTax.toFixed(2)}
                      </Text>
                    </Block>
                  )}
                </Block>
              )}

              <Block row justify="space-between" marginBottom={sizes.xs}>
                <Text size={11} color={colors.gray}>
                  Total Tax:
                </Text>
                <Text size={11} semibold>
                  ₹{totalTax.toFixed(2)}
                </Text>
              </Block>

              <Block
                row
                justify="space-between"
                paddingTop={sizes.xs}
                style={{
                  borderTopWidth: 1,
                  borderTopColor: colors.gray,
                }}>
                <Text size={13} semibold>
                  Grand Total:
                </Text>
                <Text size={13} semibold color={colors.primary}>
                  ₹{grandTotal.toFixed(2)}
                </Text>
              </Block>
            </Block>
          )}

          {/* Action Buttons */}
          <Button
            primary
            marginBottom={sizes.sm}
            onPress={handleSubmit}
            disabled={loading || uploadingFiles || productLines.length === 0 || !selectedSupplierId}>
            <Text white bold size={13} transform="uppercase">
              {loading ? (isEditMode ? 'Updating...' : 'Creating...') : (isEditMode ? 'Update Quotation' : 'Create Quotation')}
            </Text>
          </Button>

          <Button secondary onPress={() => navigation.goBack()}>
            <Text semibold size={13} transform="uppercase">
              Cancel
            </Text>
          </Button>

          {(loading || uploadingFiles) && (
            <Block flex={0} marginTop={sizes.sm} align="center">
              <ActivityIndicator size="large" color={colors.primary} />
              <Text size={11} color={colors.gray} marginTop={sizes.xs}>
                {uploadingFiles ? 'Uploading files...' : 'Creating quotation...'}
              </Text>
            </Block>
          )}

          {/* Footer Spacer */}
          <Block height={sizes.xxl} />
        </Block>
      </ScrollView>

      {/* Ship To Address Popup Modal */}
      <Modal visible={showShipToAddressPopup} animationType="fade" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="center" align="center">
          <Block
            flex={0}
            white
            padding={sizes.md}
            marginHorizontal={sizes.md}
            style={{
              borderRadius: sizes.cardRadius,
              maxWidth: 380,
              width: '92%',
              minHeight: 220,
              paddingBottom: sizes.l,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.md}>
              <Text h5 semibold>Ship To Address</Text>
              <Pressable onPress={() => setShowShipToAddressPopup(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </Block>
            
            <Block
              style={{
                borderWidth: 1,
                borderColor: colors.primary,
                borderRadius: 8,
                padding: sizes.s,
                backgroundColor: `${String(colors.primary)}08`,
                minHeight: 110,
                marginBottom: sizes.md,
              }}>
              <Block row align="flex-start" marginBottom={sizes.sm}>
                <Ionicons name="location" size={20} color={colors.primary} style={{ marginRight: sizes.s, marginTop: 2 }} />
                <Block flex={1}>
                  <Text size={12} semibold color={colors.text} style={{ marginBottom: sizes.xs }}>
                    Delivery Location
                  </Text>
                  <Text size={11} color={shipToAddress ? colors.text : colors.gray} style={{ lineHeight: 18 }}>
                    {shipToAddress || 'Ship to address not available'}
                  </Text>
                </Block>
              </Block>
            </Block>

            <TouchableOpacity
              onPress={() => setShowShipToAddressPopup(false)}
              style={{
                
                alignItems: 'center',
              }}>
              <Text size={12} white semibold></Text>
            </TouchableOpacity>
          </Block>
        </Block>
      </Modal>

      {/* Site Picker Modal */}
      <Modal visible={showSitePicker} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
          <Block
            flex={0.5}
            white
            padding={sizes.sm}
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>Select Supplier Site</Text>
              <Pressable onPress={() => { setShowSitePicker(false); setSiteSearch(''); }}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>
            
            {/* Search */}
            <Block
              flex={0}
              marginBottom={sizes.sm}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: 6,
                paddingHorizontal: sizes.s,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Ionicons name="search" size={16} color={colors.gray} />
              <TextInput
                placeholder="Search sites..."
                placeholderTextColor={String(colors.gray)}
                value={siteSearch}
                onChangeText={setSiteSearch}
                style={{ flex: 1, padding: 8, color: String(colors.text), fontSize: 12 }}
              />
            </Block>

            <FlatList
              data={supplierDetails?.sites?.filter(s => 
                s.supplier_site_name.toLowerCase().includes(siteSearch.toLowerCase()) ||
                (s.supplier_site_number || '').toLowerCase().includes(siteSearch.toLowerCase())
              ) || []}
              keyExtractor={(item) => item.supplier_site_id.toString()}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setSelectedSiteId(item.supplier_site_id);
                    setShowSitePicker(false);
                    setSiteSearch('');
                  }}
                  style={{
                    padding: sizes.s,
                    borderBottomWidth: 1,
                    borderBottomColor: `${String(colors.gray)}20`,
                    backgroundColor: selectedSiteId === item.supplier_site_id ? `${String(colors.primary)}10` : 'transparent',
                  }}>
                  <Text size={12} semibold>{item.supplier_site_number || ''} / {item.supplier_site_name}</Text>
                  <Text size={10} gray>{item.city || ''} {item.state || ''}</Text>
                </Pressable>
              )}
            />
          </Block>
        </Block>
      </Modal>

      {/* Freight Carrier Picker Modal */}
      <Modal visible={showFreightCarrierPicker} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
          <Block
            flex={0.5}
            white
            padding={sizes.sm}
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>Select Freight Carrier</Text>
              <Pressable onPress={() => { setShowFreightCarrierPicker(false); setFreightCarrierSearch(''); }}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>
            
            <Block
              flex={0}
              marginBottom={sizes.sm}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: 6,
                paddingHorizontal: sizes.s,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Ionicons name="search" size={16} color={colors.gray} />
              <TextInput
                placeholder="Search carriers..."
                placeholderTextColor={String(colors.gray)}
                value={freightCarrierSearch}
                onChangeText={setFreightCarrierSearch}
                style={{ flex: 1, padding: 8, color: String(colors.text), fontSize: 12 }}
              />
            </Block>

            <FlatList
              data={supplierDetails?.freight_carriers?.filter(c => 
                c.carrier_name.toLowerCase().includes(freightCarrierSearch.toLowerCase())
              ) || []}
              keyExtractor={(item) => item.freight_carrier_id.toString()}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setSelectedFreightCarrierId(item.freight_carrier_id);
                    setShowFreightCarrierPicker(false);
                    setFreightCarrierSearch('');
                  }}
                  style={{
                    padding: sizes.s,
                    borderBottomWidth: 1,
                    borderBottomColor: `${String(colors.gray)}20`,
                    backgroundColor: selectedFreightCarrierId === item.freight_carrier_id ? `${String(colors.primary)}10` : 'transparent',
                  }}>
                  <Text size={12} semibold>{item.carrier_name}</Text>
                </Pressable>
              )}
            />
          </Block>
        </Block>
      </Modal>

      {/* Payment Term Picker Modal */}
      <Modal visible={showPaymentTermPicker} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
          <Block
            flex={0.5}
            white
            padding={sizes.sm}
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>Select Payment Term</Text>
              <Pressable onPress={() => { setShowPaymentTermPicker(false); setPaymentTermSearch(''); }}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>
            
            <Block
              flex={0}
              marginBottom={sizes.sm}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: 6,
                paddingHorizontal: sizes.s,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Ionicons name="search" size={16} color={colors.gray} />
              <TextInput
                placeholder="Search payment terms..."
                placeholderTextColor={String(colors.gray)}
                value={paymentTermSearch}
                onChangeText={setPaymentTermSearch}
                style={{ flex: 1, padding: 8, color: String(colors.text), fontSize: 12 }}
              />
            </Block>

            <FlatList
              data={supplierDetails?.payment_terms?.filter(t => 
                t.payment_term_name.toLowerCase().includes(paymentTermSearch.toLowerCase())
              ) || []}
              keyExtractor={(item) => item.payment_term_id.toString()}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setSelectedPaymentTermId(item.payment_term_id);
                    setShowPaymentTermPicker(false);
                    setPaymentTermSearch('');
                  }}
                  style={{
                    padding: sizes.s,
                    borderBottomWidth: 1,
                    borderBottomColor: `${String(colors.gray)}20`,
                    backgroundColor: selectedPaymentTermId === item.payment_term_id ? `${String(colors.primary)}10` : 'transparent',
                  }}>
                  <Text size={12} semibold>{item.payment_term_name}</Text>
                </Pressable>
              )}
            />
          </Block>
        </Block>
      </Modal>

      {/* Payment Method Picker Modal */}
      <Modal visible={showPaymentMethodPicker} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
          <Block
            flex={0.5}
            white
            padding={sizes.sm}
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>Select Payment Method</Text>
              <Pressable onPress={() => { setShowPaymentMethodPicker(false); setPaymentMethodSearch(''); }}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>
            
            <Block
              flex={0}
              marginBottom={sizes.sm}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: 6,
                paddingHorizontal: sizes.s,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Ionicons name="search" size={16} color={colors.gray} />
              <TextInput
                placeholder="Search payment methods..."
                placeholderTextColor={String(colors.gray)}
                value={paymentMethodSearch}
                onChangeText={setPaymentMethodSearch}
                style={{ flex: 1, padding: 8, color: String(colors.text), fontSize: 12 }}
              />
            </Block>

            <FlatList
              data={supplierDetails?.payment_methods?.filter(m => 
                m.payment_method_name.toLowerCase().includes(paymentMethodSearch.toLowerCase())
              ) || []}
              keyExtractor={(item) => item.payment_method_id.toString()}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setSelectedPaymentMethodId(item.payment_method_id);
                    setShowPaymentMethodPicker(false);
                    setPaymentMethodSearch('');
                  }}
                  style={{
                    padding: sizes.s,
                    borderBottomWidth: 1,
                    borderBottomColor: `${String(colors.gray)}20`,
                    backgroundColor: selectedPaymentMethodId === item.payment_method_id ? `${String(colors.primary)}10` : 'transparent',
                  }}>
                  <Text size={12} semibold>{item.payment_method_name}</Text>
                </Pressable>
              )}
            />
          </Block>
        </Block>
      </Modal>

      {/* Insurance Term Picker Modal */}
      <Modal visible={showInsuranceTermPicker} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
          <Block
            flex={0.5}
            white
            padding={sizes.sm}
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>Select Insurance Term</Text>
              <Pressable onPress={() => { setShowInsuranceTermPicker(false); setInsuranceTermSearch(''); }}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>
            
            <Block
              flex={0}
              marginBottom={sizes.sm}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: 6,
                paddingHorizontal: sizes.s,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Ionicons name="search" size={16} color={colors.gray} />
              <TextInput
                placeholder="Search insurance terms..."
                placeholderTextColor={String(colors.gray)}
                value={insuranceTermSearch}
                onChangeText={setInsuranceTermSearch}
                style={{ flex: 1, padding: 8, color: String(colors.text), fontSize: 12 }}
              />
            </Block>

            <FlatList
              data={supplierDetails?.insurance_terms?.filter(t => 
                t.insurance_term_name.toLowerCase().includes(insuranceTermSearch.toLowerCase())
              ) || []}
              keyExtractor={(item) => item.insurance_term_id.toString()}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setSelectedInsuranceTermId(item.insurance_term_id);
                    setShowInsuranceTermPicker(false);
                    setInsuranceTermSearch('');
                  }}
                  style={{
                    padding: sizes.s,
                    borderBottomWidth: 1,
                    borderBottomColor: `${String(colors.gray)}20`,
                    backgroundColor: selectedInsuranceTermId === item.insurance_term_id ? `${String(colors.primary)}10` : 'transparent',
                  }}>
                  <Text size={12} semibold>{item.insurance_term_name}</Text>
                </Pressable>
              )}
            />
          </Block>
        </Block>
      </Modal>

      {/* Freight Term Picker Modal */}
      <Modal visible={showFreightTermPicker} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
          <Block
            flex={0.5}
            white
            padding={sizes.sm}
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>Select Freight Term (FOB Point)</Text>
              <Pressable onPress={() => { setShowFreightTermPicker(false); setFreightTermSearch(''); }}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>
            
            <Block
              flex={0}
              marginBottom={sizes.sm}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: 6,
                paddingHorizontal: sizes.s,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Ionicons name="search" size={16} color={colors.gray} />
              <TextInput
                placeholder="Search freight terms..."
                placeholderTextColor={String(colors.gray)}
                value={freightTermSearch}
                onChangeText={setFreightTermSearch}
                style={{ flex: 1, padding: 8, color: String(colors.text), fontSize: 12 }}
              />
            </Block>

            <FlatList
              data={supplierDetails?.freight_terms?.filter(t => 
                t.fob_point_name.toLowerCase().includes(freightTermSearch.toLowerCase())
              ) || []}
              keyExtractor={(item) => item.frieghtterm_id.toString()}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setSelectedFreightTermId(item.frieghtterm_id);
                    setShowFreightTermPicker(false);
                    setFreightTermSearch('');
                  }}
                  style={{
                    padding: sizes.s,
                    borderBottomWidth: 1,
                    borderBottomColor: `${String(colors.gray)}20`,
                    backgroundColor: selectedFreightTermId === item.frieghtterm_id ? `${String(colors.primary)}10` : 'transparent',
                  }}>
                  <Text size={12} semibold>{item.fob_point_name}</Text>
                  {item.freight_terms_type && (
                    <Text size={10} color={colors.gray}>{item.freight_terms_type}</Text>
                  )}
                </Pressable>
              )}
            />
          </Block>
        </Block>
      </Modal>

      {/* Delivery Term Picker Modal */}
      <Modal visible={showDeliveryTermPicker} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
          <Block
            flex={0.5}
            white
            padding={sizes.sm}
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>Select Delivery Term</Text>
              <Pressable onPress={() => { setShowDeliveryTermPicker(false); setDeliveryTermSearch(''); }}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>
            
            <Block
              flex={0}
              marginBottom={sizes.sm}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: 6,
                paddingHorizontal: sizes.s,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Ionicons name="search" size={16} color={colors.gray} />
              <TextInput
                placeholder="Search delivery terms..."
                placeholderTextColor={String(colors.gray)}
                value={deliveryTermSearch}
                onChangeText={setDeliveryTermSearch}
                style={{ flex: 1, padding: 8, color: String(colors.text), fontSize: 12 }}
              />
            </Block>

            <FlatList
              data={supplierDetails?.delivery_terms?.filter(t => 
                t.delivery_term_name.toLowerCase().includes(deliveryTermSearch.toLowerCase())
              ) || []}
              keyExtractor={(item) => item.delivery_terms_id.toString()}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setSelectedDeliveryTermId(item.delivery_terms_id);
                    setShowDeliveryTermPicker(false);
                    setDeliveryTermSearch('');
                  }}
                  style={{
                    padding: sizes.s,
                    borderBottomWidth: 1,
                    borderBottomColor: `${String(colors.gray)}20`,
                    backgroundColor: selectedDeliveryTermId === item.delivery_terms_id ? `${String(colors.primary)}10` : 'transparent',
                  }}>
                  <Text size={12} semibold>{item.delivery_term_name}</Text>
                </Pressable>
              )}
            />
          </Block>
        </Block>
      </Modal>

      {/* Project Picker Modal */}
      <Modal visible={showProjectPicker} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
          <Block
            flex={0.5}
            white
            padding={sizes.sm}
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>Select Project</Text>
              <Pressable onPress={() => { setShowProjectPicker(false); setProjectSearch(''); }}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>
            
            <Block
              flex={0}
              marginBottom={sizes.sm}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: 6,
                paddingHorizontal: sizes.s,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Ionicons name="search" size={16} color={colors.gray} />
              <TextInput
                placeholder="Search projects..."
                placeholderTextColor={String(colors.gray)}
                value={projectSearch}
                onChangeText={setProjectSearch}
                style={{ flex: 1, padding: 8, color: String(colors.text), fontSize: 12 }}
              />
            </Block>

            <FlatList
              data={projects.filter(p => 
                p.project_name.toLowerCase().includes(projectSearch.toLowerCase())
              )}
              keyExtractor={(item) => item.project_id.toString()}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setSelectedProjectId(item.project_id);
                    setShowProjectPicker(false);
                    setProjectSearch('');
                  }}
                  style={{
                    padding: sizes.s,
                    borderBottomWidth: 1,
                    borderBottomColor: `${String(colors.gray)}20`,
                    backgroundColor: selectedProjectId === item.project_id ? `${String(colors.primary)}10` : 'transparent',
                  }}>
                  <Text size={12} semibold>{item.project_name}</Text>
                </Pressable>
              )}
              ListEmptyComponent={
                <Text size={11} color={colors.gray} style={{ padding: 10 }}>
                  No projects available
                </Text>
              }
            />

            {/* Clear Selection Button */}
            <TouchableOpacity
              onPress={() => {
                setSelectedProjectId(null);
                setShowProjectPicker(false);
                setProjectSearch('');
              }}
              style={{
                marginTop: sizes.sm,
                padding: sizes.xs,
                backgroundColor: colors.gray,
                borderRadius: 4,
                alignItems: 'center',
              }}>
              <Text size={11} white>
                Clear Selection
              </Text>
            </TouchableOpacity>
          </Block>
        </Block>
      </Modal>

      {/* Charges Popup Modal */}
      <Modal visible={showChargesPopup} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
          <Block
            flex={0.85}
            white
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
              paddingBottom: sizes.navBar,
            }}>
            {/* Header */}
            <Block flex={0} padding={sizes.sm} row align="center" justify="space-between" style={{ borderBottomWidth: 1, borderBottomColor: colors.gray }}>
              <Text h5 semibold>
                {activeChargeType === 'packing' && 'Packing Charges'}
                {activeChargeType === 'transport' && 'Transport Charges'}
                {activeChargeType === 'insurance' && 'Insurance Charges'}
                {activeChargeType === 'unloading' && 'Unloading Charges'}
                {activeChargeType === 'otherFreight' && 'Other Freight Amount'}
                {activeChargeType === 'otherTax' && 'Other Tax Amount'}
              </Text>
              <Pressable onPress={() => setShowChargesPopup(false)}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>

            {/* Content - Scrollable */}
            <ScrollView 
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: sizes.md }}>
              <Block padding={sizes.sm}>
                {/* Amount Input */}
                <Block marginBottom={sizes.md}>
                  <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                    Amount
                  </Text>
                  <TextInput
                    placeholder="Enter amount..."
                    placeholderTextColor={String(colors.gray)}
                    value={tempChargeAmount}
                    onChangeText={setTempChargeAmount}
                    keyboardType="decimal-pad"
                    style={{
                      borderWidth: 1,
                      borderColor: colors.gray,
                      borderRadius: 6,
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.s,
                      fontSize: 12,
                      color: String(colors.text),
                      backgroundColor: String(colors.background),
                    }}
                  />
                </Block>

                {/* Tax Group Selector - Using mapping instead of FlatList */}
                <Block marginBottom={sizes.md}>
                  <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                    Tax Group
                  </Text>
                  {taxGroups.length > 0 ? (
                    taxGroups.map((taxGroup) => (
                      <Pressable
                        key={taxGroup.tax_group_id}
                        onPress={() => setTempChargeTaxGroupId(taxGroup.tax_group_id)}
                        style={{
                          padding: sizes.s,
                          borderBottomWidth: 1,
                          borderBottomColor: `${String(colors.gray)}20`,
                          backgroundColor: tempChargeTaxGroupId === taxGroup.tax_group_id ? `${String(colors.primary)}10` : 'transparent',
                        }}>
                        <Text 
                          size={12} 
                          semibold={tempChargeTaxGroupId === taxGroup.tax_group_id}
                          color={tempChargeTaxGroupId === taxGroup.tax_group_id ? colors.primary : colors.text}>
                          {taxGroup.tax_group_name} ({taxGroup.tax_percentage}%)
                        </Text>
                      </Pressable>
                    ))
                  ) : (
                    <Text size={11} color={colors.gray} style={{ padding: sizes.s }}>
                      No tax groups available
                    </Text>
                  )}
                </Block>

                {/* Tax Amount Preview */}
                {tempChargeAmount && tempChargeTaxGroupId && (
                  <Block 
                    marginBottom={sizes.md} 
                    padding={sizes.sm} 
                    style={{ 
                      backgroundColor: `${String(colors.primary)}15`, 
                      borderRadius: 6,
                      borderLeftWidth: 3,
                      borderLeftColor: colors.primary,
                    }}>
                    <Text size={12} semibold color={colors.primary}>
                      Tax Amount: ₹{(
                        (parseFloat(tempChargeAmount) || 0) * 
                        ((taxGroups.find(t => t.tax_group_id === tempChargeTaxGroupId)?.tax_percentage || 0) / 100)
                      ).toFixed(2)}
                    </Text>
                  </Block>
                )}
              </Block>
            </ScrollView>

            {/* Buttons - Fixed at Bottom */}
            <Block flex={0} padding={sizes.sm} row style={{ borderTopWidth: 1, borderTopColor: colors.gray }}>
              <TouchableOpacity
                onPress={() => {
                  const clearCharge = { amount: '', tax_group_id: null, tax_amount: 0 };
                  if (activeChargeType === 'packing') setPackingCharges(clearCharge);
                  if (activeChargeType === 'transport') setTransportCharges(clearCharge);
                  if (activeChargeType === 'insurance') setInsuranceCharges(clearCharge);
                  if (activeChargeType === 'unloading') setUnloadingCharges(clearCharge);
                  if (activeChargeType === 'otherFreight') setOtherFreightAmount(clearCharge);
                  if (activeChargeType === 'otherTax') setOtherTaxAmount(clearCharge);
                  setShowChargesPopup(false);
                }}
                style={{
                  flex: 1,
                  marginRight: sizes.xs,
                  paddingVertical: sizes.s,
                  backgroundColor: `${String(colors.gray)}20`,
                  borderRadius: 6,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text size={11} color={colors.gray} semibold>Clear</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const taxPercentage = taxGroups.find(t => t.tax_group_id === tempChargeTaxGroupId)?.tax_percentage || 0;
                  const taxAmount = (parseFloat(tempChargeAmount) || 0) * (taxPercentage / 100);
                  const newCharge = {
                    amount: tempChargeAmount,
                    tax_group_id: tempChargeTaxGroupId,
                    tax_amount: taxAmount,
                  };
                  
                  if (activeChargeType === 'packing') setPackingCharges(newCharge);
                  if (activeChargeType === 'transport') setTransportCharges(newCharge);
                  if (activeChargeType === 'insurance') setInsuranceCharges(newCharge);
                  if (activeChargeType === 'unloading') setUnloadingCharges(newCharge);
                  if (activeChargeType === 'otherFreight') setOtherFreightAmount(newCharge);
                  if (activeChargeType === 'otherTax') setOtherTaxAmount(newCharge);
                  
                  setShowChargesPopup(false);
                }}
                style={{
                  flex: 1.5,
                  marginLeft: sizes.xs,
                  paddingVertical: sizes.s,
                  backgroundColor: colors.primary,
                  borderRadius: 6,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text size={11} white semibold>Apply</Text>
              </TouchableOpacity>
            </Block>
          </Block>
        </Block>
      </Modal>

      {/* Previous Costs Modal */}
      <Modal visible={showPrevCostsModal} animationType="fade" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="center" align="center">
          <Block flex={0} white padding={sizes.md} marginHorizontal={sizes.md} style={{ borderRadius: sizes.cardRadius, maxWidth: 420, width: '95%', maxHeight: '80%' }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.md}>
              <Text h5 semibold>Previous Purchase Prices</Text>
              <Pressable onPress={() => setShowPrevCostsModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </Block>

            <ScrollView style={{ maxHeight: 350 }} showsVerticalScrollIndicator={true}>
              {activePrevProductId && prevCostsLoadingIds.has(activePrevProductId) ? (
                <Block align="center" padding={sizes.md}><ActivityIndicator size="large" color={colors.primary} /></Block>
              ) : (activePrevProductId && (prevCostsByProduct[activePrevProductId] || []).length > 0) ? (
                prevCostsByProduct[activePrevProductId].map((item: any, idx: number) => (
                  <Block key={`${item.po_invoice_lines_id || idx}`} padding={sizes.sm} style={{ borderBottomWidth: 1, borderBottomColor: `${String(colors.gray)}15`, backgroundColor: idx % 2 === 0 ? `${String(colors.gray)}05` : 'transparent' }}>
                    <Block row align="center" justify="space-between" marginBottom={sizes.xs}>
                      <Text size={11} semibold color={colors.text}>{item.supplier_name}</Text>
                      <Text size={10} color={colors.primary} semibold>₹{Number(item.pvs_cost).toFixed(2)}</Text>
                    </Block>
                    <Block row align="center" justify="space-between" marginBottom={sizes.xs}>
                      <Text size={10} gray>Invoice: {item.supplier_invoice_no || '-'}</Text>
                      <Text size={10} gray>Qty: {item.inv_qty || '-'}</Text>
                    </Block>
                    <Text size={10} gray>Date: {item.supplier_invoice_date ? formatDateDisplay(new Date(item.supplier_invoice_date)) : '-'}</Text>
                  </Block>
                ))
              ) : (
                <Block align="center" padding={sizes.l}>
                  <Ionicons name="document-text" size={32} color={colors.gray} style={{ marginBottom: sizes.sm }} />
                  <Text size={12} color={colors.gray} align="center">No previous purchase records found</Text>
                </Block>
              )}
            </ScrollView>

            <TouchableOpacity onPress={() => setShowPrevCostsModal(false)} style={{ marginTop: sizes.md, padding: sizes.sm, backgroundColor: colors.primary, borderRadius: 8, alignItems: 'center' }}>
              <Text size={12} white semibold>Close</Text>
            </TouchableOpacity>
          </Block>
        </Block>
      </Modal>

      {/* Product Picker Modal */}
      <Modal visible={showProductPicker} animationType="slide" transparent={true}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{flex: 1}}>
          <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
            <Block
              flex={0.9}
              white
              padding={sizes.sm}
              style={{
                borderTopLeftRadius: sizes.cardRadius,
                borderTopRightRadius: sizes.cardRadius,
              }}>

              <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
                <Text h5 semibold>
                  Select Products ({selectedProductIds.size} selected)
                </Text>
                <Pressable onPress={() => { setShowProductPicker(false); setProductSearch(''); setSelectedProductIds(new Set()); }}>
                  <Ionicons name="close" size={20} color={colors.text} />
                </Pressable>
              </Block>

              {/* Search Input */}
              <Block
                flex={0}
                marginBottom={sizes.sm}
                style={{
                  borderWidth: 1,
                  borderColor: colors.gray,
                  borderRadius: 6,
                  paddingHorizontal: sizes.s,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}>
                <Ionicons name="search" size={16} color={colors.gray} />
                <TextInput
                  placeholder="Search product code or name..."
                  placeholderTextColor={String(colors.gray)}
                  value={productSearch}
                  onChangeText={(text) => {
                    setProductSearch(text);
                    // Debounce API search: wait 400 ms after last keystroke
                    if (productSearchDebounceRef.current) {
                      clearTimeout(productSearchDebounceRef.current);
                    }
                    productSearchDebounceRef.current = setTimeout(() => {
                      setProducts([]);
                      setProductPage(1);
                      setProductHasMore(false);
                      loadProductsPage(1, text);
                    }, 400);
                  }}
                  style={{
                    flex: 1,
                    padding: 8,
                    color: String(colors.text),
                    fontSize: 12,
                  }}
                />
                {productSearch ? (
                  <Pressable onPress={() => {
                    setProductSearch('');
                    if (productSearchDebounceRef.current) clearTimeout(productSearchDebounceRef.current);
                    setProducts([]);
                    setProductPage(1);
                    setProductHasMore(false);
                    loadProductsPage(1, '');
                  }}>
                    <Ionicons name="close-circle" size={16} color={colors.gray} />
                  </Pressable>
                ) : null}
              </Block>

              {/* Products List */}
              <Block flex={1} style={{minHeight: 200}}>
                {loadingProducts ? (
                  <Block flex={0} align="center" marginTop={sizes.md}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text gray size={11} marginTop={sizes.xs}>Loading products...</Text>
                  </Block>
                ) : (
                  <FlatList
                    data={products}
                    keyExtractor={(item, index) => `product_${item.product_id}_${index}`}
                    contentContainerStyle={{paddingBottom: sizes.navBar}}
                    onEndReachedThreshold={0.3}
                    onEndReached={() => {
                      if (productHasMore && !productLoadingMore && !loadingProducts) {
                        loadProductsPage(productPage + 1, productSearch, true);
                      }
                    }}
                    ListFooterComponent={
                      productLoadingMore ? (
                        <Block flex={0} align="center" paddingVertical={sizes.s}>
                          <ActivityIndicator size="small" color={colors.primary} />
                        </Block>
                      ) : null
                    }
                    renderItem={({item}) => (
                      <Pressable
                        onPress={() => toggleProductSelection(item.product_id)}
                        style={{
                          padding: sizes.s,
                          borderBottomWidth: 1,
                          borderBottomColor: `${String(colors.gray)}20`,
                          flexDirection: 'row',
                          alignItems: 'center',
                          backgroundColor: selectedProductIds.has(item.product_id) ? `${String(colors.primary)}10` : 'transparent',
                        }}>
                        <Ionicons 
                          name={selectedProductIds.has(item.product_id) ? "checkbox" : "checkbox-outline"} 
                          size={20} 
                          color={selectedProductIds.has(item.product_id) ? colors.primary : colors.gray}
                          style={{marginRight: sizes.s}}
                        />
                        <Block flex={1}>
                          <Text size={12} semibold>{item.concatenated_product}</Text>
                          <Block flex={0} row align="center" marginTop={4}>
                            <Text size={10} gray>
                              Code: {item.product_code}
                            </Text>
                            <Text size={10} gray marginLeft={sizes.s}>
                              • ₹{item.unit_price.toFixed(2)}
                            </Text>
                            {item.hsn_code && (
                              <Text size={10} gray marginLeft={sizes.s}>
                                • HSN: {item.hsn_code}
                              </Text>
                            )}
                          </Block>
                        </Block>
                      </Pressable>
                    )}
                    ListEmptyComponent={
                      <Block flex={0} align="center" marginTop={sizes.md}>
                        <Text gray size={12}>
                          {productSearch.trim()
                            ? 'No products found for your search'
                            : noProductAccessMessage}
                        </Text>
                      </Block>
                    }
                  />
                )}
              </Block>

              {/* Add Button */}
              {selectedProductIds.size > 0 && (
                <Button
                  primary
                  marginTop={sizes.sm}
                  marginBottom={sizes.navBar}
                  marginHorizontal={0}
                  onPress={addSelectedProductsToOrder}>
                  <Text white bold size={12} transform="uppercase">
                    Add {selectedProductIds.size} Product{selectedProductIds.size !== 1 ? 's' : ''} to Quotation
                  </Text>
                </Button>
              )}
            </Block>
          </Block>
        </KeyboardAvoidingView>
      </Modal>
    </Block>
  );
};

export default PurchaseQuoteCreate;
