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

import { useNavigation, useRoute } from '@react-navigation/core';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '../hooks';
import { formatDateDisplay, formatDateAPI, getTodayDate, getDateFromToday } from '../config/dateUtils';
import { Block, Button, Text } from '../components';
import purchaseOrderService from '../services/PurchaseOrderService';
import fileUploadService, { PickedFile } from '../services/FileUploadService';

// Suppress VirtualizedLists warning - we handle nested scrolling with nestedScrollEnabled
LogBox.ignoreLogs(['VirtualizedLists should never be nested']);

// Dynamic import for expo-document-picker (not available in Expo Go)
let DocumentPicker: typeof import('expo-document-picker') | null = null;
try {
  DocumentPicker = require('expo-document-picker');
} catch (e) {
  console.warn('expo-document-picker not available - file uploads will be disabled');
}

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
  hsn_display_code?: string; // classification_code for display
  qty: string;
  uom: string;
  uom_code_id?: number | null;
  unit_price: string;
  discount_percentage: string;
  discount_amount: string;
  tax_group_id: number | null;
  tax_percentage: number;
  tax_amount: number;
  line_total: number;
  promised_date: string;
  comments: string;
  qoh_qty?: string; // quantity on hand (informational only)
}

interface ChargeWithTax {
  amount: string;
  tax_group_id: number | null;
  tax_amount: number;
}

const PurchaseOrderCreate = () => {
  const { colors, sizes } = useTheme();
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params as any;

  // Edit mode states
  const [editMode] = useState(params?.editMode || false);
  const [orderId] = useState(params?.orderId || null);

  // ── From-Quotation mode ───────────────────────────────────────────────────
  // When navigated from PurchaseQuoteList with { fromQuotation: true, quotationData: {...} }
  // the form is pre-populated with all quotation header + line data.
  const [fromQuotation] = useState<boolean>(params?.fromQuotation || false);
  // Stored so we can pass source / reference_id on submit
  const [poSource, setPoSource] = useState<string>('');
  const [poReferenceId, setPoReferenceId] = useState<number | null>(null);
  // Human-readable ref shown in the header banner
  const [quotationRefNo, setQuotationRefNo] = useState<string>('');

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
  const [selectedFreightTermId, setSelectedFreightTermId] = useState<number | null>(null);
  const [selectedPaymentTermId, setSelectedPaymentTermId] = useState<number | null>(null);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<number | null>(null);
  const [selectedInsuranceTermId, setSelectedInsuranceTermId] = useState<number | null>(null);
  const [selectedDeliveryTermId, setSelectedDeliveryTermId] = useState<number | null>(null);
  const [selectedPricelist, setSelectedPricelist] = useState<any>(null);
  const [poDate, setPoDate] = useState<Date>(getTodayDate());
  const [poType, setPoType] = useState<'STANDARD' | 'LABOUR'>('STANDARD');
  const [poForVerdura, setPoForVerdura] = useState<'No' | 'Yes'>('No');
  const [reverseCharge, setReverseCharge] = useState<'No' | 'Yes'>('No');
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
  const [supplierRefNo, setSupplierRefNo] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Supplier Search State
  const [showSupplierPicker, setShowSupplierPicker] = useState(false);
  const [supplierSearch, setSupplierSearch] = useState('');

  // Date Picker States
  const [showPoDatePicker, setShowPoDatePicker] = useState(false);
  const [showDeliveryDatePicker, setShowDeliveryDatePicker] = useState(false);

  // Modal Picker States
  const [showSitePicker, setShowSitePicker] = useState(false);
  const [showFreightCarrierPicker, setShowFreightCarrierPicker] = useState(false);
  const [showFreightTermPicker, setShowFreightTermPicker] = useState(false);
  const [showPaymentTermPicker, setShowPaymentTermPicker] = useState(false);
  const [showPaymentMethodPicker, setShowPaymentMethodPicker] = useState(false);
  const [showInsuranceTermPicker, setShowInsuranceTermPicker] = useState(false);
  const [showDeliveryTermPicker, setShowDeliveryTermPicker] = useState(false);
  const [showPricelistPicker, setShowPricelistPicker] = useState(false);

  // Search states for pickers
  const [siteSearch, setSiteSearch] = useState('');
  const [freightTermSearch, setFreightTermSearch] = useState('');
  const [freightCarrierSearch, setFreightCarrierSearch] = useState('');
  const [paymentTermSearch, setPaymentTermSearch] = useState('');
  const [paymentMethodSearch, setPaymentMethodSearch] = useState('');
  const [insuranceTermSearch, setInsuranceTermSearch] = useState('');
  const [deliveryTermSearch, setDeliveryTermSearch] = useState('');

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

  // Project Selection
  const [projects, setProjects] = useState<Array<{ project_id: number; project_name: string }>>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [showProjectPicker, setShowProjectPicker] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');

  // Tax Groups for charges
  const [taxGroups, setTaxGroups] = useState<Array<{ tax_group_id: number; tax_group_name: string; tax_percentage: number }>>([]);

  // Charges with Tax
  const [packingCharges, setPackingCharges] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });
  const [transportCharges, setTransportCharges] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });
  const [insuranceCharges, setInsuranceCharges] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });
  const [unloadingCharges, setUnloadingCharges] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });
  const [otherFreightAmount, setOtherFreightAmount] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });
  const [otherTaxAmount, setOtherTaxAmount] = useState<ChargeWithTax>({ amount: '', tax_group_id: null, tax_amount: 0 });

  // Charges Popup State
  const [showChargesPopup, setShowChargesPopup] = useState(false);
  const [activeChargeType, setActiveChargeType] = useState<string | null>(null);
  const [tempChargeAmount, setTempChargeAmount] = useState('');
  const [tempChargeTaxGroupId, setTempChargeTaxGroupId] = useState<number | null>(null);

  // Promised Date Picker for Lines
  const [showPromisedDatePicker, setShowPromisedDatePicker] = useState(false);
  const [promisedDateLineId, setPromisedDateLineId] = useState<string | null>(null);

  // File Attachments
  const [selectedFiles, setSelectedFiles] = useState<PickedFile[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  // Attachments already present on server (loaded in edit mode)
  const [serverAttachments, setServerAttachments] = useState<any[]>([]);

  /**
   * Load suppliers and tax groups on mount
   */
  useEffect(() => {
    loadSuppliers();
    loadTaxGroups();
    loadProjects();
    loadFreightTerms();

    if (editMode && orderId) {
      loadOrderForEdit();
    } else if (fromQuotation && params?.quotationData) {
      loadFromQuotation(params.quotationData);
    }
  }, []);

  /**
   * Fetch suppliers list
   */
  const loadSuppliers = async () => {
    setLoadingSuppliers(true);
    try {
      const response = await purchaseOrderService.getSuppliers();
      console.log('[PurchaseOrderCreate] Suppliers response:', response);

      if (Array.isArray(response) && response.length > 0) {
        setSuppliers(response);
      } else if (!response) {
        setSuppliers([]);
        Alert.alert('Error', 'No response from suppliers API');
      } else {
        setSuppliers([]);
        Alert.alert('Warning', 'No suppliers found');
      }
    } catch (error: any) {
      console.error('[PurchaseOrderCreate] Error loading suppliers:', error);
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
      const response = await purchaseOrderService.getTaxGroups();
      console.log('[PurchaseOrderCreate] Tax Groups response:', response);
      if (Array.isArray(response) && response.length > 0) {
        setTaxGroups(response);
      } else {
        setTaxGroups([]);
      }
    } catch (error: any) {
      console.error('[PurchaseOrderCreate] Error loading tax groups:', error);
      setTaxGroups([]);
    }
  };

  /**
   * Load projects list
   */
  const loadProjects = async () => {
    try {
      const response = await purchaseOrderService.getProjects();
      console.log('[PurchaseOrderCreate] Projects response:', response);
      if (Array.isArray(response) && response.length > 0) {
        setProjects(response);
      } else {
        setProjects([]);
      }
    } catch (error: any) {
      console.error('[PurchaseOrderCreate] Error loading projects:', error);
      setProjects([]);
    }
  };

  /**
   * Load freight terms from API for all suppliers
   */
  const loadFreightTerms = async () => {
    try {
      const response = await purchaseOrderService.getFreightTerms();
      console.log('[PurchaseOrderCreate] Freight terms response:', response);
      if (Array.isArray(response) && response.length > 0) {
        // Store freight terms globally or in supplierDetails (we'll update supplierDetails when supplier is selected)
        console.log('[PurchaseOrderCreate] Loaded freight terms:', response);
      }
    } catch (error: any) {
      console.error('[PurchaseOrderCreate] Error loading freight terms:', error);
    }
  };

  /**
   * Load order for editing
   */
  const loadOrderForEdit = async () => {
    // setLoading is already set from PurchaseOrderList, no need again
    try {
      console.log('[PurchaseOrderCreate] Loading order for edit:', orderId);
      const response = await purchaseOrderService.getOrderById(orderId);
      console.log('[PurchaseOrderCreate] Order detail response:', JSON.stringify(response, null, 2));

      if (response.success && response.data && response.data.data) {
        const orderData = response.data.data;
        const { order, lines, bill_to_address, ship_to_address, summary } = orderData;

        if (!order) {
          Alert.alert('Error', 'Invalid order data');
          navigation.goBack();
          return;
        }

        // Set basic order info
        setPoDate(new Date(order.po_date));
        setPoType((order.po_type as 'STANDARD' | 'LABOUR') || 'STANDARD');
        setPoForVerdura((order.po_for_verdura as 'Yes' | 'No') || 'No');
        setReverseCharge((order.reverse_charge as 'Yes' | 'No') || 'No');
        if (order.delivery_date) {
          setDeliveryDate(new Date(order.delivery_date));
        }
        setRemarks(order.remarks || '');
        setSupplierRefNo(order.supplier_reference_no || '');
        setReferenceNumber(order.reference_number || '');
        setSelectedProjectId(order.project_id || null);

        // Set supplier and load supplier details
        if (order.supplier_id) {
          setSelectedSupplierId(order.supplier_id);
          try {
            const supplierDetailsResponse = await purchaseOrderService.getSupplierDetails(order.supplier_id);
            const details = (supplierDetailsResponse?.data?.data || supplierDetailsResponse?.data || supplierDetailsResponse) as SupplierDetails;
            setSupplierDetails(details);

            // Set site
            if (order.suppliersite_id) {
              setSelectedSiteId(order.suppliersite_id);
            } else if (details.primary_site) {
              setSelectedSiteId(details.primary_site.supplier_site_id);
            } else if (details.sites && details.sites.length > 0) {
              setSelectedSiteId(details.sites[0].supplier_site_id);
            }

            // Load products for supplier
            const siteId = order.suppliersite_id || details.primary_site?.supplier_site_id || (details.sites && details.sites[0]?.supplier_site_id);
            if (siteId) {
              loadSupplierProducts(order.supplier_id, siteId);
            }
          } catch (err) {
            console.error('[PurchaseOrderCreate] Error loading supplier details during edit:', err);
          }
        }

        // Set addresses
        if (bill_to_address) {
          setBillToAddress(bill_to_address);
        }
        if (ship_to_address) {
          setShipToAddress(ship_to_address);
        }

        // Set location IDs if available
        if (order.bill_to_location_id) {
          setBillToLocationId(order.bill_to_location_id);
        }
        if (order.ship_to_location_id) {
          setShipToLocationId(order.ship_to_location_id);
        }

        // Set pricelist
        if (order.pricelist_id) {
          if (supplierDetails?.pricelist) {
            setSelectedPricelist(supplierDetails.pricelist);
          }
        }

        // Set payment and delivery terms
        if (order.payment_term_id) {
          setSelectedPaymentTermId(order.payment_term_id);
        }
        if (order.payment_method_id) {
          setSelectedPaymentMethodId(order.payment_method_id);
        }
        if (order.freight_carrier_id) {
          setSelectedFreightCarrierId(order.freight_carrier_id);
        }
        if (order.insurance_term_id) {
          setSelectedInsuranceTermId(order.insurance_term_id);
        }
        if (order.delivery_terms_id) {
          setSelectedDeliveryTermId(order.delivery_terms_id);
        }

        // Populate charges if available
        if (order.packing_charges) {
          setPackingCharges({
            amount: String(order.packing_charges),
            tax_group_id: order.packing_tax_group_id || null,
            tax_amount: order.packing_tax_amount || 0,
          });
        }
        if (order.transport_charges) {
          setTransportCharges({
            amount: String(order.transport_charges),
            tax_group_id: order.transport_tax_group_id || null,
            tax_amount: order.transport_tax_amount || 0,
          });
        }
        if (order.insurance_charges) {
          setInsuranceCharges({
            amount: String(order.insurance_charges),
            tax_group_id: order.insurance_charge_tax_group_id || null,
            tax_amount: order.insurance_charge_tax_amount || 0,
          });
        }
        if (order.unloading_charges) {
          setUnloadingCharges({
            amount: String(order.unloading_charges),
            tax_group_id: order.unloading_tax_group_id || null,
            tax_amount: order.unloading_tax_amount || 0,
          });
        }
        if (order.other_frieght_amount) {
          setOtherFreightAmount({
            amount: String(order.other_frieght_amount),
            tax_group_id: order.other_freight_tax_group_id || null,
            tax_amount: order.other_freight_tax_amount || 0,
          });
        }
        if (order.other_tax_amount) {
          setOtherTaxAmount({
            amount: String(order.other_tax_amount),
            tax_group_id: order.other_tax_group_id || null,
            tax_amount: order.other_tax_amount,
          });
        }

        // Populate product lines
        if (lines && Array.isArray(lines) && lines.length > 0) {
          let counter = 0;
          const populatedLines: ProductLine[] = lines.map((line: any) => {
            counter++;
            const qty = parseFloat(line.qty) || 0;
            const price = parseFloat(line.unit_price) || 0;
            const discount = parseFloat(line.discount_percentage) || 0;
            const subtotal = qty * price;
            const discountAmount = (subtotal * discount) / 100;
            const taxableAmount = subtotal - discountAmount;
            const taxRate = parseFloat(String(line.tax_percentage)) || 0;
            const taxAmount = (taxableAmount * taxRate) / 100;
            const lineTotal = taxableAmount + taxAmount;

            return {
              line_id: `line_${counter}`,
              product_id: line.product_id || null,
              product_name: line.concatenated_product || line.product_code || 'Unknown Product',
              hsn_code: String(line.gst_code_hdr_id || line.hsn_code || ''),
              hsn_display_code: line.hsn_code_name || line.hsn_display_code || '',
              qty: String(qty),
              uom: line.uom_code || '',
              uom_code_id: line.uom_code_id || null,
              unit_price: String(price),
              discount_percentage: String(discount),
              discount_amount: String(discountAmount.toFixed(2)),
              tax_group_id: line.tax_group_id || null,
              tax_percentage: taxRate,
              tax_amount: taxAmount,
              line_total: lineTotal,
              promised_date: line.promised_date ? formatDateAPI(new Date(line.promised_date)) : formatDateAPI(deliveryDate),
              comments: line.remarks || line.comments || '',
              qoh_qty: line.qoh_qty ? String(line.qoh_qty) : '0',
            };
          });
          lineIdCounter.current = counter;
          setProductLines(populatedLines);
        }

        console.log('[PurchaseOrderCreate] Order loaded successfully for editing');

        // Prefill server attachments (API uploads + legacy web uploads)
        if (Array.isArray(orderData.attachments) && orderData.attachments.length > 0) {
          setServerAttachments(orderData.attachments);
        } else {
          setServerAttachments([]);
        }
      } else {
        Alert.alert('Error', response.error || response.message || 'Failed to load order');
        navigation.goBack();
      }
    } catch (error: any) {
      console.error('[PurchaseOrderCreate] Error loading order for edit:', error);
      Alert.alert('Error', error.message || 'Failed to load order details');
      navigation.goBack();
    }
  };

  /**
   * Pre-populate the PO create form from an APPROVED quotation.
   * Called when the screen is navigated with { fromQuotation: true, quotationData }.
   *
   * quotationData shape (returned by prepareFromQuotation backend):
   *   { quotation: {...}, lines: [...], bill_to_address: '', ship_to_address: '' }
   */
  const loadFromQuotation = async (qData: any) => {
    setLoading(true);
    try {
      const quotation  = qData?.quotation  || {};
      const lines      = qData?.lines      || [];
      const billAddr   = qData?.bill_to_address || '';
      const shipAddr   = qData?.ship_to_address || '';

      // ── Source / reference tracking ──────────────────────────────────────
      setPoSource('QUOTATION');
      setPoReferenceId(quotation.quotation_hdr_id || null);
      setQuotationRefNo(quotation.quotation_no || '');
      setReferenceNumber(quotation.quotation_no || '');
      setSupplierRefNo(quotation.supplier_ref_no || '');

      // ── PO type & remarks ────────────────────────────────────────────────
      setPoType((quotation.quotation_type as 'STANDARD' | 'LABOUR') || 'STANDARD');
      setRemarks(quotation.remarks || '');

      // ── Dates ────────────────────────────────────────────────────────────
      if (quotation.delivery_date) {
        try { setDeliveryDate(new Date(quotation.delivery_date)); } catch (_) {}
      }

      // ── Addresses & location IDs ─────────────────────────────────────────
      setBillToAddress(billAddr);
      setShipToAddress(shipAddr);
      setBillToLocationId(quotation.bill_to_location_id   || null);
      setShipToLocationId(quotation.ship_to_location_id   || null);

      // ── Additional charges (no tax group – user may edit if needed) ───────
      if (quotation.packing_charges    > 0) setPackingCharges(   { amount: String(quotation.packing_charges),    tax_group_id: null, tax_amount: 0 });
      if (quotation.transport_charges  > 0) setTransportCharges( { amount: String(quotation.transport_charges),  tax_group_id: null, tax_amount: 0 });
      if (quotation.insurance_charges  > 0) setInsuranceCharges( { amount: String(quotation.insurance_charges),  tax_group_id: null, tax_amount: 0 });
      if (quotation.unloading_charges  > 0) setUnloadingCharges( { amount: String(quotation.unloading_charges),  tax_group_id: null, tax_amount: 0 });
      if (quotation.other_frieght_amount > 0) setOtherFreightAmount({ amount: String(quotation.other_frieght_amount), tax_group_id: null, tax_amount: 0 });
      if (quotation.other_tax_amount   > 0) setOtherTaxAmount(   { amount: String(quotation.other_tax_amount),   tax_group_id: null, tax_amount: 0 });

      // ── Supplier & supplier-specific IDs ─────────────────────────────────
      if (quotation.supplier_id) {
        setSelectedSupplierId(quotation.supplier_id);
        setLoadingSupplierDetails(true);
        try {
          const detailsRes = await purchaseOrderService.getSupplierDetails(quotation.supplier_id);
          const details = (detailsRes?.data?.data || detailsRes?.data || detailsRes) as SupplierDetails;
          setSupplierDetails(details);

          // Override with the exact IDs from the quotation (not supplier defaults)
          if (quotation.supplier_site_id)          setSelectedSiteId(quotation.supplier_site_id);
          if (quotation.freight_carrier_id)        setSelectedFreightCarrierId(quotation.freight_carrier_id);
          if (quotation.payment_term_id)           setSelectedPaymentTermId(quotation.payment_term_id);
          if (quotation.default_payment_method_id) setSelectedPaymentMethodId(quotation.default_payment_method_id);
          if (quotation.insurance_term_id)         setSelectedInsuranceTermId(quotation.insurance_term_id);
          if (quotation.delivery_terms_id)         setSelectedDeliveryTermId(quotation.delivery_terms_id);

          // Pricelist
          if (details.pricelist) {
            setSelectedPricelist(details.pricelist);
          }
        } catch (err) {
          console.error('[PurchaseOrderCreate] Error loading supplier details for quotation:', err);
        } finally {
          setLoadingSupplierDetails(false);
        }
      }

      // ── Map quotation lines → ProductLine ─────────────────────────────────
      if (Array.isArray(lines) && lines.length > 0) {
        let counter = lineIdCounter.current;
        const mappedLines: ProductLine[] = lines.map((line: any) => {
          counter++;
          const qty            = parseFloat(line.qty)            || 0;
          const price          = parseFloat(line.unit_price)     || 0;
          const discountPct    = parseFloat(line.discount_percentage) || 0;
          const subtotal       = qty * price;
          const discountAmt    = parseFloat(line.discount_amount) || (subtotal * discountPct / 100);
          const taxableAmount  = subtotal - discountAmt;
          const taxAmount      = parseFloat(line.tax_amount)      || 0;
          // Recalculate tax_percentage so that on-form qty/price edits work correctly
          const taxRate        = (taxableAmount > 0 && taxAmount > 0)
            ? (taxAmount / taxableAmount) * 100
            : parseFloat(line.tax_percentage) || 0;
          const lineTotal      = parseFloat(line.line_total)      || (taxableAmount + taxAmount);

          return {
            line_id:             `line_${counter}`,
            product_id:          line.product_id   || null,
            product_name:        line.product_name || line.concatenated_product || '',
            // gst_code_hdr_id is the PO form's hsn_code (integer FK)
            hsn_code:            String(line.gst_code_hdr_id || line.hsn_code || ''),
            hsn_display_code:    line.hsn_display_code || '',
            qty:                 String(qty),
            uom:                 line.uom_code      || '',
            uom_code_id:         line.uom_code_id   || null,
            unit_price:          String(price),
            discount_percentage: String(discountPct),
            discount_amount:     discountAmt.toFixed(2),
            tax_group_id:        line.tax_group_id  || null,
            tax_percentage:      taxRate,
            tax_amount:          taxAmount,
            line_total:          lineTotal,
            promised_date:       line.promised_date
              ? formatDateAPI(new Date(line.promised_date))
              : formatDateAPI(deliveryDate),
            comments:            line.comments || '',
            qoh_qty:             '0',
          };
        });
        lineIdCounter.current = counter;
        setProductLines(mappedLines);
      }

      console.log('[PurchaseOrderCreate] Quotation data loaded for PO creation:', quotation.quotation_no);
    } catch (error: any) {
      console.error('[PurchaseOrderCreate] Error loading from quotation:', error);
      Alert.alert('Error', 'Failed to load quotation data');
    } finally {
      setLoading(false);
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
    overrideSupplierId?: number,
    overrideSiteId?: number
  ) => {
    const sid  = overrideSupplierId ?? selectedSupplierId;
    const stid = overrideSiteId ?? selectedSiteId;

    if (!sid) return;

    if (append) {
      setProductLoadingMore(true);
    } else {
      setLoadingProducts(true);
    }

    try {
      const result = await purchaseOrderService.getOrderSupplierProductsPaginated(
        sid,
        stid ?? undefined,
        page,
        50,
        search || undefined,
        selectedPricelist?.pricelist_hdr_id,
        poType as 'STANDARD' | 'LABOUR'
      );

      if (append) {
        setProducts(prev => [...prev, ...result.data]);
      } else {
        setProducts(result.data);
      }
      setProductPage(result.pagination.current_page);
      setProductHasMore(result.pagination.has_more);
    } catch (error: any) {
      console.error('[PurchaseOrderCreate] Error loading products page:', error);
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
   * (Legacy kept for site-change callers)
   * No longer pre-loads products — just resets picker state.
   */
  const loadSupplierProducts = async (supplierId: number, supplierSiteId: number) => {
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
      const response = await purchaseOrderService.getSupplierDetails(supplierId);
      console.log('[PurchaseOrderCreate] Comprehensive supplier details:', response);

      // Handle wrapped response
      const details = (response?.data?.data || response?.data || response) as SupplierDetails;
      setSupplierDetails(details);

      // Auto-select primary site or first site
      if (details.primary_site) {
        setSelectedSiteId(details.primary_site.supplier_site_id);
      } else if (details.sites && details.sites.length > 0) {
        const primarySite = details.sites.find((s: any) => s.primary_address === 'Yes' || s.primary_address === 'Y') || details.sites[0];
        setSelectedSiteId(primarySite.supplier_site_id);
      }

      // Auto-select pricelist
      if (details.pricelist) {
        setSelectedPricelist(details.pricelist);
      }

      // Auto-select freight carrier from supplier default
      if (details.freight_carriers && details.freight_carriers.length > 0) {
        const defaultCarrierId = details.supplier?.frieghtcarriers_id;
        const carrier = defaultCarrierId
          ? details.freight_carriers.find((c: any) => c.freight_carrier_id === defaultCarrierId)
          : details.freight_carriers[0];
        if (carrier) setSelectedFreightCarrierId(carrier.freight_carrier_id);
      }

      // Auto-select payment terms from supplier default
      if (details.payment_terms && details.payment_terms.length > 0) {
        const defaultTermId = details.supplier?.default_payment_terms_id;
        const term = defaultTermId
          ? details.payment_terms.find((t: any) => t.payment_term_id === defaultTermId)
          : details.payment_terms[0];
        if (term) setSelectedPaymentTermId(term.payment_term_id);
      }

      // Auto-select payment method from supplier default
      if (details.payment_methods && details.payment_methods.length > 0) {
        const defaultMethodId = details.supplier?.default_payment_method_id;
        const method = defaultMethodId
          ? details.payment_methods.find((m: any) => m.payment_method_id === defaultMethodId)
          : details.payment_methods[0];
        if (method) setSelectedPaymentMethodId(method.payment_method_id);
      }

      // Auto-select insurance term from supplier default
      if (details.insurance_terms && details.insurance_terms.length > 0) {
        const defaultInsuranceId = details.supplier?.insurance_term_id;
        const insurance = defaultInsuranceId
          ? details.insurance_terms.find((i: any) => i.insurance_term_id === defaultInsuranceId)
          : details.insurance_terms[0];
        if (insurance) setSelectedInsuranceTermId(insurance.insurance_term_id);
      }

      // Auto-select delivery term from supplier default
      if (details.delivery_terms && details.delivery_terms.length > 0) {
        const defaultDeliveryId = details.supplier?.delivery_terms_id;
        const delivery = defaultDeliveryId
          ? details.delivery_terms.find((d: any) => d.delivery_terms_id === defaultDeliveryId)
          : details.delivery_terms[0];
        if (delivery) setSelectedDeliveryTermId(delivery.delivery_terms_id);
      }

      // Auto-select freight term from supplier default
      if (details.freight_terms && details.freight_terms.length > 0) {
        const defaultFreightTermId = details.supplier?.frieghtterm_id;
        const freightTerm = defaultFreightTermId
          ? details.freight_terms.find((f: any) => f.frieghtterm_id === defaultFreightTermId)
          : details.freight_terms[0];
        if (freightTerm) setSelectedFreightTermId(freightTerm.frieghtterm_id);
      }

      // Set bill to and ship to addresses and IDs
      if (details.bill_to_location) {
        setBillToLocationId(details.bill_to_location.location_id);
        const address = `${details.bill_to_location.address || ''}, ${details.bill_to_location.city_name || ''}, ${details.bill_to_location.state_name || ''}, ${details.bill_to_location.country_name || ''} - ${details.bill_to_location.pincode || ''}`.trim();
        setBillToAddress(address.replace(/^,\s*/, '').replace(/,\s*,/g, ','));
      } else {
        setBillToLocationId(null);
        setBillToAddress('');
      }

      // Ship to address - same as bill to address for purchase orders
      if (details.bill_to_location) {
        setShipToLocationId(details.bill_to_location.location_id);
        const address = `${details.bill_to_location.address || ''}, ${details.bill_to_location.city_name || ''}, ${details.bill_to_location.state_name || ''}, ${details.bill_to_location.country_name || ''} - ${details.bill_to_location.pincode || ''}`.trim();
        setShipToAddress(address.replace(/^,\s*/, '').replace(/,\s*,/g, ','));
      } else if (details.ship_to_location) {
        setShipToLocationId(details.ship_to_location.location_id);
        const address = `${details.ship_to_location.address || ''}, ${details.ship_to_location.city_name || ''}, ${details.ship_to_location.state_name || ''}, ${details.ship_to_location.country_name || ''} - ${details.ship_to_location.pincode || ''}`.trim();
        setShipToAddress(address.replace(/^,\s*/, '').replace(/,\s*,/g, ','));
      } else {
        setShipToLocationId(null);
        setShipToAddress('');
      }

      // Set default delivery date (7 days from now)
      setDeliveryDate(getDateFromToday(7));

      // Load products for this supplier
      const siteId = details.primary_site?.supplier_site_id || (details.sites && details.sites[0]?.supplier_site_id) || 0;
      if (siteId) {
        loadSupplierProducts(supplierId, siteId);
      }
    } catch (error: any) {
      console.error('[PurchaseOrderCreate] Error loading supplier details:', error);
      Alert.alert('Error', error.message || 'Failed to load supplier details');
    } finally {
      setLoadingSupplierDetails(false);
    }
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
          const productDetails = await purchaseOrderService.getProductDetails(
            productId,
            selectedSupplierId,
            selectedSiteId,
            poType
          );

          if (productDetails && typeof productDetails === 'object') {
            const newLine: ProductLine = {
              line_id: `line_${++lineIdCounter.current}`,
              product_id: productId,
              product_name: productDetails.product_name || productDetails.concatenated_product || '',
              hsn_code: String(productDetails.hsn_code_id || productDetails.gst_code_hdr_id || ''),
              hsn_display_code: productDetails.classification_code || productDetails.hsn_code || '',
              qty: String(productDetails.min_order_qty || 1),
              uom: productDetails.uom_code || '',
              uom_code_id: productDetails.uom_code_id || null,
              unit_price: String(productDetails.unit_price || 0),
              discount_percentage: '0',
              discount_amount: '0',
              tax_group_id: productDetails.tax_group_id || null,
              tax_percentage: productDetails.tax_percentage || 0,
              tax_amount: 0,
              line_total: 0,
              promised_date: formatDateAPI(deliveryDate),
              comments: '',
              qoh_qty: String(productDetails.qoh_qty || 0),
            };
            
            // Calculate line totals
            const qty = parseFloat(newLine.qty) || 0;
            const price = parseFloat(newLine.unit_price) || 0;
            const subtotal = qty * price;
            const taxAmount = (subtotal * newLine.tax_percentage) / 100;
            newLine.tax_amount = taxAmount;
            newLine.line_total = subtotal + taxAmount;

            newLines.push(newLine);
          }
        } catch (err) {
          console.error(`[PurchaseOrderCreate] Error loading details for product ${productId}:`, err);
        }
      }

      // Remove any empty lines and add new ones
      const existingLinesWithProducts = productLines.filter((line) => line.product_id !== null);
      setProductLines([...existingLinesWithProducts, ...newLines]);

      // Close modal and reset
      setShowProductPicker(false);
      setSelectedProductIds(new Set());
      setProductSearch('');
    } catch (error: any) {
      console.error('[PurchaseOrderCreate] Error adding products:', error);
      Alert.alert('Error', error.message || 'Failed to add products');
    } finally {
      setLoadingProducts(false);
    }
  };

  /**
   * Handle quantity change
   */
  const handleQuantityChange = (lineId: string, newQty: string) => {
    setProductLines((prevLines) =>
      prevLines.map((line) => {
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
    setProductLines((prevLines) =>
      prevLines.map((line) => {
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

    setProductLines((prevLines) =>
      prevLines.map((line) => {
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
    setProductLines((prevLines) =>
      prevLines.map((line) => {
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
    setProductLines((prevLines) =>
      prevLines.map((line) => (line.line_id === lineId ? { ...line, comments: newComments } : line))
    );
  };

  /**
   * Calculate PO totals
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

    // Final totals
    const subTotal = productSubTotal;
    const totalTax = productTax + otherTaxValue;
    const grandTotal = subTotal + totalTax + chargesTotal;

    return {
      productSubTotal,
      productTax,
      packingWithTax,
      transportWithTax,
      insuranceWithTax,
      unloadingWithTax,
      otherFreightWithTax,
      chargesTotal,
      otherTaxValue,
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

    if (!selectedPricelist || !selectedPricelist.pricelist_hdr_id) {
      Alert.alert('Validation Error', 'Please select a pricelist');
      return false;
    }

    if (!selectedDeliveryTermId) {
      Alert.alert('Validation Error', 'Please select delivery term');
      return false;
    }

    if (!selectedPaymentTermId) {
      Alert.alert('Validation Error', 'Please select payment term');
      return false;
    }

    if (!selectedFreightTermId) {
      Alert.alert('Validation Error', 'Please select freight term (FOB Point)');
      return false;
    }

    if (!shipToLocationId || !shipToAddress) {
      Alert.alert('Validation Error', 'Please select ship to address');
      return false;
    }

    if (!selectedFreightCarrierId) {
      Alert.alert('Validation Error', 'Please select freight carrier');
      return false;
    }

    if (productLines.length === 0) {
      Alert.alert('Validation Error', 'Please add at least one product line');
      return false;
    }

    for (let i = 0; i < productLines.length; i++) {
      const line = productLines[i];
      if (!line.product_id) {
        Alert.alert('Validation Error', `Line ${i + 1}: Product is required`);
        return false;
      }
      const qty = parseFloat(line.qty) || 0;
      if (qty <= 0) {
        Alert.alert('Validation Error', `Line ${i + 1}: Quantity must be greater than 0`);
        return false;
      }
    }

    return true;
  };

  /**
   * Handle file picking
   */
  const handlePickFiles = async () => {
    if (!DocumentPicker) {
      Alert.alert('Not Available', 'File picker is not available in Expo Go. Please use a development build.');
      return;
    }

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (result.canceled) {
        return;
      }

      // Validate files
      const validFiles: PickedFile[] = [];
      for (const file of result.assets || []) {
        // Check file size (max 1 MB)
        if (file.size && file.size > 1048576) {
          Alert.alert('File Too Large', `${file.name} exceeds 1 MB limit`);
          continue;
        }

        // Check file type
        const allowedTypes = [
          'application/pdf',
          'image/jpeg',
          'image/jpg',
          'image/png',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ];

        if (file.mimeType && !allowedTypes.includes(file.mimeType)) {
          Alert.alert('Invalid File Type', `${file.name} is not a supported file type`);
          continue;
        }

        validFiles.push({
          uri: file.uri,
          name: file.name,
          size: file.size || 0,
          mimeType: file.mimeType || 'application/octet-stream',
        });
      }

      if (validFiles.length > 0) {
        setSelectedFiles((prev) => [...prev, ...validFiles]);
      }
    } catch (error: any) {
      if (error.code !== 'ERR_DOCUMENT_PICKER_CANCELED') {
        console.error('[PurchaseOrderCreate] Error picking files:', error);
        Alert.alert('Error', 'Failed to pick files');
      }
    }
  };

  /**
   * Remove selected file
   */
  const handleRemoveFile = (index: number) => {
    Alert.alert('Remove File', 'Are you sure you want to remove this file?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
        },
      },
    ]);
  };

  /**
   * Delete an attachment already on the server (API-uploaded files only)
   * Legacy web-uploaded files (no id) cannot be deleted from mobile.
   */
  const handleDeleteServerAttachment = async (attachment: any) => {
    if (!attachment) return;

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
                setServerAttachments((prev) => prev.filter((a) => a.id !== attachment.id));
                Alert.alert('Success', 'File deleted successfully');
              } else {
                Alert.alert('Error', 'Failed to delete file');
              }
            } catch (err) {
              console.error('[PurchaseOrderCreate] Error deleting server attachment:', err);
              Alert.alert('Error', 'Failed to delete file');
            }
          },
        },
      ]
    );
  };

  /**
   * Upload files after order creation
   */
  const uploadAttachments = async (orderId: number) => {
    if (selectedFiles.length === 0) {
      return { success: true, message: 'No files to upload' };
    }

    setUploadingFiles(true);
    let successCount = 0;
    let failCount = 0;

    try {
      for (const file of selectedFiles) {
        try {
          await fileUploadService.uploadFile(file, orderId.toString(), 'purchase_order');
          successCount++;
        } catch (error) {
          console.error('[PurchaseOrderCreate] Error uploading file:', file.name, error);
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
   * Submit purchase order
   */
  const handleSubmit = async () => {
    if (!validateForm()) {
      return;
    }

    setSaving(true);
    try {
      const payload: any = {
        supplier_id: selectedSupplierId,
        suppliersite_id: selectedSiteId,
        po_date: formatDateAPI(poDate),
        delivery_date: formatDateAPI(deliveryDate),
        po_type: poType,
        po_for_verdura: poForVerdura,
        reverse_charge: reverseCharge,
        pricelist_id: selectedPricelist?.pricelist_hdr_id || null,
        payment_term_id: selectedPaymentTermId || null,
        payment_method_id: selectedPaymentMethodId || null,
        delivery_terms_id: selectedDeliveryTermId || null,
        freight_carrier_id: selectedFreightCarrierId || null,
        freight_terms_id: selectedFreightTermId || null,
        insurance_term_id: selectedInsuranceTermId || null,
        project_id: selectedProjectId || null,
        bill_to_location_id: billToLocationId || null,
        ship_to_location_id: shipToLocationId || null,
        supplier_reference_no: supplierRefNo,
        source: poSource || (fromQuotation ? 'QUOTATION' : 'STANDARD'),
        reference_id: poReferenceId || null,
        reference_number: referenceNumber,
        remarks: remarks,
        packing_charges: parseFloat(packingCharges.amount) || 0,
        packing_tax_amount: parseFloat(String(packingCharges.tax_amount)) || 0,
        packing_tax_group_id: packingCharges.tax_group_id || 0,
        transport_charges: parseFloat(transportCharges.amount) || 0,
        transport_tax_amount: parseFloat(String(transportCharges.tax_amount)) || 0,
        transport_tax_group_id: transportCharges.tax_group_id || 0,
        insurance_charges: parseFloat(insuranceCharges.amount) || 0,
        insurance_charge_tax_amount: parseFloat(String(insuranceCharges.tax_amount)) || 0,
        insurance_charge_tax_group_id: insuranceCharges.tax_group_id || 0,
        unloading_charges: parseFloat(unloadingCharges.amount) || 0,
        unloading_tax_amount: parseFloat(String(unloadingCharges.tax_amount)) || 0,
        unloading_tax_group_id: unloadingCharges.tax_group_id || 0,
        other_frieght_amount: parseFloat(otherFreightAmount.amount) || 0,
        other_freight_tax_amount: parseFloat(String(otherFreightAmount.tax_amount)) || 0,
        other_freight_tax_group_id: otherFreightAmount.tax_group_id || 0,
        other_tax_amount: parseFloat(otherTaxAmount.amount) || 0,
        other_tax_group_id: otherTaxAmount.tax_group_id || 0,
        lines: productLines.map((line) => ({
          product_id: line.product_id,
          qty: parseFloat(line.qty) || 0,
          uom_code_id: line.uom_code_id,
          unit_price: parseFloat(line.unit_price) || 0,
          discount_percentage: parseFloat(line.discount_percentage) || 0,
          discount_amount: parseFloat(line.discount_amount) || 0,
          tax_group_id: line.tax_group_id,
          tax_amount: parseFloat(String(line.tax_amount)) || 0,
          line_total: parseFloat(String(line.line_total)) || 0,
          gst_code_hdr_id: line.hsn_code ? parseInt(line.hsn_code) : null,
          qoh_qty: line.qoh_qty ? parseFloat(line.qoh_qty) : 0,
          remarks: line.comments,
          promised_date: line.promised_date ? formatDateAPI(line.promised_date) : null,
        })),
      };

      let response;
      if (editMode && orderId) {
        response = await purchaseOrderService.updateOrder(orderId, payload);
        
        // Upload files for edit mode too
        if (response.success && selectedFiles.length > 0) {
          await uploadAttachments(orderId);
        }
      } else {
        response = await purchaseOrderService.createOrder(payload);

        // ApiService wraps the backend response: { success, data: { id, po_hdr_id, ... } }
        const newOrderId = response.data?.id || response.data?.po_hdr_id;

        // Upload files after creating order
        if (response.success && newOrderId && selectedFiles.length > 0) {
          let fileUploadMessage = '';
          try {
            const uploadResult = await uploadAttachments(newOrderId);
            fileUploadMessage = uploadResult?.success
              ? `\n\n${uploadResult.message}`
              : `\n\nWarning: ${uploadResult?.message || 'Some files failed to upload'}`;
          } catch (uploadError) {
            console.error('[PurchaseOrderCreate] File upload error:', uploadError);
            fileUploadMessage = '\n\nWarning: File upload failed';
          }

          Alert.alert(
            'Success',
            `Purchase order created successfully!${fileUploadMessage}`,
            [{ text: 'OK', onPress: () => navigation.goBack() }]
          );
          return;
        }
      }

      if (response.success) {
        Alert.alert('Success', editMode ? 'Purchase order updated successfully' : 'Purchase order created successfully', [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ]);
      } else {
        Alert.alert('Error', response.error || response.message || 'Failed to save purchase order');
      }
    } catch (error: any) {
      console.error('[PurchaseOrderCreate] Error saving:', error);
      Alert.alert('Error', error.message || 'Failed to save purchase order');
    } finally {
      setSaving(false);
    }
  };

  const { subTotal, totalTax, grandTotal, productSubTotal, productTax, packingWithTax, transportWithTax, insuranceWithTax, unloadingWithTax, otherFreightWithTax, chargesTotal, otherTaxValue } = calculateTotals();
  const selectedSupplier = suppliers.find((s) => s.supplier_id === selectedSupplierId);

  if (loading) {
    return (
      <Block safe flex={1} justify="center" align="center">
        <ActivityIndicator size="large" color={colors.primary} />
        <Text p marginTop={sizes.sm}>
          Loading...
        </Text>
      </Block>
    );
  }

  return (
    <Block safe>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: sizes.xxl }}>
        <Block paddingHorizontal={sizes.padding} paddingTop={sizes.sm}>
          {/* Header */}
          <Text h5 semibold marginBottom={sizes.sm}>
            {editMode ? 'Edit Purchase Order' : fromQuotation ? 'Create PO from Quotation' : 'Create Purchase Order'}
          </Text>

          {/* Quotation reference banner */}
          {fromQuotation && quotationRefNo ? (
            <Block
              flex={0}
              row
              align="center"
              padding={sizes.sm}
              marginBottom={sizes.sm}
              style={{
                backgroundColor: '#E3F2FD',
                borderRadius: 8,
                borderLeftWidth: 4,
                borderLeftColor: '#1976D2',
              }}
            >
              <Ionicons name="document-text" size={18} color="#1976D2" style={{ marginRight: 8 }} />
              <Block flex={1}>
                <Text size={11} style={{ color: '#1565C0' }} semibold>
                  Creating PO from Quotation
                </Text>
                <Text size={13} style={{ color: '#0D47A1' }} semibold>
                  {quotationRefNo}
                </Text>
                <Text size={10} style={{ color: '#1976D2' }}>
                  Source: QUOTATION · Reference: {quotationRefNo}
                </Text>
              </Block>
            </Block>
          ) : null}

          {/* PO Type Selection */}
          <Block card padding={sizes.sm} marginBottom={sizes.sm} style={{ backgroundColor: colors.card }}>
            <Text size={13} semibold marginBottom={sizes.sm} color={colors.primary}>
              PO Type
            </Text>
            <Block row>
              <Pressable
                onPress={() => setPoType('STANDARD')}
                style={{
                  flex: 1,
                  padding: sizes.s,
                  marginRight: sizes.xs,
                  borderRadius: 6,
                  backgroundColor: poType === 'STANDARD' ? colors.primary : colors.light,
                  alignItems: 'center',
                }}>
                <Text size={12} color={poType === 'STANDARD' ? '#fff' : colors.text} semibold>
                  Standard
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPoType('LABOUR')}
                style={{
                  flex: 1,
                  padding: sizes.s,
                  marginLeft: sizes.xs,
                  borderRadius: 6,
                  backgroundColor: poType === 'LABOUR' ? colors.primary : colors.light,
                  alignItems: 'center',
                }}>
                <Text size={12} color={poType === 'LABOUR' ? '#fff' : colors.text} semibold>
                  Labour
                </Text>
              </Pressable>
            </Block>
          </Block>

          {/* Is this PO for VERDURA? */}
          <Block card padding={sizes.sm} marginBottom={sizes.sm} style={{ backgroundColor: colors.card }}>
            <Text size={13} semibold marginBottom={sizes.sm} color={colors.primary}>
              Is this PO for VERDURA?
            </Text>
            <Block row>
              <Pressable
                onPress={() => setPoForVerdura('No')}
                style={{
                  flex: 1,
                  padding: sizes.s,
                  marginRight: sizes.xs,
                  borderRadius: 6,
                  backgroundColor: poForVerdura === 'No' ? colors.success : colors.light,
                  alignItems: 'center',
                }}>
                <Text size={12} color={poForVerdura === 'No' ? '#fff' : colors.text} semibold>
                  No
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPoForVerdura('Yes')}
                style={{
                  flex: 1,
                  padding: sizes.s,
                  marginLeft: sizes.xs,
                  borderRadius: 6,
                  backgroundColor: poForVerdura === 'Yes' ? colors.warning : colors.light,
                  alignItems: 'center',
                }}>
                <Text size={12} color={poForVerdura === 'Yes' ? '#fff' : colors.text} semibold>
                  Yes
                </Text>
              </Pressable>
            </Block>
          </Block>

          {/* Supplier Information */}
          <Block card padding={sizes.sm} marginBottom={sizes.sm} style={{ backgroundColor: colors.card }}>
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
                      .filter(
                        (supplier) =>
                          supplier.supplier_name.toLowerCase().includes(supplierSearch.toLowerCase()) ||
                          (supplier.supplier_number || '').toLowerCase().includes(supplierSearch.toLowerCase())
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

            {/* Pricelist */}
            <Block marginBottom={sizes.sm}>
              <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                Pricelist *
              </Text>
              <TouchableOpacity
                disabled={!supplierDetails}
                onPress={() => setShowPricelistPicker(true)}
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
                  {selectedPricelist?.pricelist_name || 'Auto (from supplier)'}
                </Text>
                <Ionicons name="list-outline" size={16} color={colors.gray} />
              </TouchableOpacity>
            </Block>

            {/* Supplier Ref No + Project Name - Same Row */}
            <Block row marginBottom={sizes.sm}>
              {/* Supplier Ref No */}
              <Block flex={1} marginRight={sizes.xs}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Supplier Ref No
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
          <Block card padding={sizes.sm} marginBottom={sizes.sm} style={{ backgroundColor: colors.card }}>
            <Text size={13} semibold marginBottom={sizes.sm} color={colors.primary}>
              Additional Details
            </Text>

            {/* Payment Term + Payment Method - Same Row */}
            <Block row marginBottom={sizes.sm}>
              {/* Payment Term */}
              <Block flex={1} marginRight={sizes.xs}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  Payment Term *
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
                  Payment Method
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
                  Insurance Term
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
                  Freight Term (FOB) *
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

            {/* PO Date - Full Width */}
            <Block marginBottom={sizes.sm}>
              <Block flex={1}>
                <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                  PO Date
                </Text>
                <Pressable
                  onPress={() => setShowPoDatePicker(true)}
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
                  <Text size={10}>{formatDateDisplay(poDate)}</Text>
                  <Ionicons name="calendar-outline" size={14} color={colors.primary} />
                </Pressable>
                {showPoDatePicker && (
                  <DateTimePicker
                    value={poDate}
                    mode="date"
                    display="default"
                    minimumDate={getTodayDate()}
                    maximumDate={getTodayDate()}
                    onChange={(event, selectedDate) => {
                      setShowPoDatePicker(false);
                      if (selectedDate) {
                        selectedDate.setHours(0, 0, 0, 0);
                        setPoDate(selectedDate);
                      }
                    }}
                  />
                )}
              </Block>
            </Block>

            {/* Delivery Term */}
            <Block marginBottom={sizes.sm}>
              <Text size={11} semibold marginBottom={sizes.xs} color={colors.gray}>
                Delivery Term *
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

            {/* Charges Section - Grid */}
            <Block marginBottom={sizes.sm}>
              <TouchableOpacity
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
                  <Text size={9} color={colors.gray}>
                    Packing
                  </Text>
                  <Text size={11} semibold color={packingCharges.amount ? colors.primary : colors.text}>
                    {packingCharges.amount ? `₹${packingCharges.amount}` : 'Add...'}
                  </Text>
                  {packingCharges.amount && packingCharges.tax_amount > 0 && (
                    <Text size={8} color={colors.gray} marginTop={2}>
                      +₹{packingCharges.tax_amount.toFixed(2)} tax
                    </Text>
                  )}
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
                  <Text size={9} color={colors.gray}>
                    Transport
                  </Text>
                  <Text size={11} semibold color={transportCharges.amount ? colors.primary : colors.text}>
                    {transportCharges.amount ? `₹${transportCharges.amount}` : 'Add...'}
                  </Text>
                  {transportCharges.amount && transportCharges.tax_amount > 0 && (
                    <Text size={8} color={colors.gray} marginTop={2}>
                      +₹{transportCharges.tax_amount.toFixed(2)} tax
                    </Text>
                  )}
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
                  <Text size={9} color={colors.gray}>
                    Insurance
                  </Text>
                  <Text size={11} semibold color={insuranceCharges.amount ? colors.primary : colors.text}>
                    {insuranceCharges.amount ? `₹${insuranceCharges.amount}` : 'Add...'}
                  </Text>
                  {insuranceCharges.amount && insuranceCharges.tax_amount > 0 && (
                    <Text size={8} color={colors.gray} marginTop={2}>
                      +₹{insuranceCharges.tax_amount.toFixed(2)} tax
                    </Text>
                  )}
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
                  <Text size={9} color={colors.gray}>
                    Unloading
                  </Text>
                  <Text size={11} semibold color={unloadingCharges.amount ? colors.primary : colors.text}>
                    {unloadingCharges.amount ? `₹${unloadingCharges.amount}` : 'Add...'}
                  </Text>
                  {unloadingCharges.amount && unloadingCharges.tax_amount > 0 && (
                    <Text size={8} color={colors.gray} marginTop={2}>
                      +₹{unloadingCharges.tax_amount.toFixed(2)} tax
                    </Text>
                  )}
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
                  <Text size={9} color={colors.gray}>
                    Other Freight
                  </Text>
                  <Text size={11} semibold color={otherFreightAmount.amount ? colors.primary : colors.text}>
                    {otherFreightAmount.amount ? `₹${otherFreightAmount.amount}` : 'Add...'}
                  </Text>
                  {otherFreightAmount.amount && otherFreightAmount.tax_amount > 0 && (
                    <Text size={8} color={colors.gray} marginTop={2}>
                      +₹{otherFreightAmount.tax_amount.toFixed(2)} tax
                    </Text>
                  )}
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
                  <Text size={9} color={colors.gray}>
                    Other Tax
                  </Text>
                  <Text size={11} semibold color={otherTaxAmount.amount ? colors.primary : colors.text}>
                    {otherTaxAmount.amount ? `₹${otherTaxAmount.amount}` : 'Add...'}
                  </Text>
                  {otherTaxAmount.amount && Number(otherTaxAmount.amount) > 0 && (
                    <Text size={8} color={colors.gray} marginTop={2}>
                      Tax adjustment
                    </Text>
                  )}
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
                  {shipToAddress ? 'View Ship To Address *' : 'Ship To Address * (Not Available)'}
                </Text>
              </TouchableOpacity>
            )}

            {/* Reverse Charge */}
            <Block row align="center" justify="space-between" marginTop={sizes.xs}>
              <Text size={11} semibold color={colors.gray}>
                Reverse Charge Applicable?
              </Text>
              <Block row flex={0}>
                <Pressable
                  onPress={() => setReverseCharge('No')}
                  style={{
                    paddingHorizontal: sizes.sm,
                    paddingVertical: 5,
                    borderRadius: 5,
                    marginRight: sizes.xs,
                    backgroundColor: reverseCharge === 'No' ? colors.success : colors.light,
                  }}>
                  <Text size={11} color={reverseCharge === 'No' ? '#fff' : colors.text} semibold>
                    No
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setReverseCharge('Yes')}
                  style={{
                    paddingHorizontal: sizes.sm,
                    paddingVertical: 5,
                    borderRadius: 5,
                    backgroundColor: reverseCharge === 'Yes' ? colors.warning : colors.light,
                  }}>
                  <Text size={11} color={reverseCharge === 'Yes' ? '#fff' : colors.text} semibold>
                    Yes
                  </Text>
                </Pressable>
              </Block>
            </Block>
          </Block>

          {/* Product Lines */}
          {selectedSupplierId && selectedSiteId && (
            <Block marginBottom={sizes.sm}>
              <Block row justify="space-between" align="center" marginBottom={sizes.sm}>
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
                <Block card padding={sizes.l} flex={0} align="center" justify="center" style={{ backgroundColor: colors.card }}>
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
                              <Text size={9} gray>
                                HSN: {line.hsn_display_code || line.hsn_code}
                              </Text>
                            )}

                            <Text size={9} gray marginLeft={sizes.xs}>
                              • Qty: {line.qty || '0'} × ₹{parseFloat(line.unit_price || '0').toFixed(2)}
                            </Text>
                          </Block>
                        </Block>
                        <Block flex={0} row align="center">
                          <Block flex={0} marginRight={sizes.s}>
                            <Text size={11} semibold color={colors.primary}>
                              ₹{line.line_total.toFixed(2)}
                            </Text>
                          </Block>
                          <Ionicons name={expandedLineId === line.line_id ? 'chevron-up' : 'chevron-down'} size={16} color={colors.gray} />
                        </Block>
                      </TouchableOpacity>

                      {/* Expanded Editing Section */}
                      {expandedLineId === line.line_id && (
                        <Block padding={sizes.s} style={{ borderTopWidth: 1, borderTopColor: colors.gray }}>
                          {/* Row 1: Price + Qty + Discount % + Discount Amt */}
                          <Block row marginBottom={sizes.s}>
                            <Block flex={1} marginRight={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>
                                Unit Price
                              </Text>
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
                              <Text size={10} gray marginBottom={2}>
                                Quantity
                              </Text>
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
                              <Text size={10} gray marginBottom={2}>
                                Discount (%)
                              </Text>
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
                              <Text size={10} gray marginBottom={2}>
                                Discount Amt
                              </Text>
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

                          {/* Row 2: Tax Info (Read Only) */}
                          <Block row marginBottom={sizes.s}>
                            <Block flex={1} marginRight={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>
                                Tax %
                              </Text>
                              <Block
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.gray,
                                  borderRadius: 4,
                                  padding: 6,
                                  backgroundColor: `${String(colors.gray)}20`,
                                }}>
                                <Text size={11} color={colors.text}>
                                  {line.tax_percentage}%
                                </Text>
                              </Block>
                            </Block>
                            <Block flex={1} marginLeft={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>
                                Tax Amount
                              </Text>
                              <Block
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.gray,
                                  borderRadius: 4,
                                  padding: 6,
                                  backgroundColor: `${String(colors.gray)}20`,
                                }}>
                                <Text size={11} color={colors.text}>
                                  ₹{line.tax_amount.toFixed(2)}
                                </Text>
                              </Block>
                            </Block>
                          </Block>

                          {/* Row 3: Line Total + Promised Date */}
                          <Block row marginBottom={sizes.s}>
                            <Block flex={1} marginRight={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>
                                Line Total
                              </Text>
                              <Block
                                style={{
                                  borderWidth: 1,
                                  borderColor: colors.primary,
                                  borderRadius: 4,
                                  padding: 6,
                                  backgroundColor: `${String(colors.primary)}10`,
                                }}>
                                <Text size={12} semibold color={colors.primary}>
                                  ₹{line.line_total.toFixed(2)}
                                </Text>
                              </Block>
                            </Block>
                            <Block flex={1} marginLeft={sizes.xs}>
                              <Text size={10} gray marginBottom={2}>
                                Promised Date
                              </Text>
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

                          {/* Row 4: Comments */}
                          <Block marginBottom={sizes.s}>
                            <Text size={10} gray marginBottom={2}>
                              Comments
                            </Text>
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
                                  setProductLines((prev) => prev.map((l) => (l.line_id === line.line_id ? { ...l, promised_date: formattedDate } : l)));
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
          <Block card padding={sizes.sm} marginBottom={sizes.sm} style={{ backgroundColor: colors.card }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Block flex={0} row align="center">
                <Ionicons name="attach" size={18} color={colors.primary} style={{ marginRight: sizes.xs }} />
                <Text size={12} semibold color={colors.text}>
                  Attachments
                </Text>
              </Block>
              {DocumentPicker && (
                <TouchableOpacity
                  onPress={handlePickFiles}
                  disabled={uploadingFiles}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingVertical: sizes.xs,
                    paddingHorizontal: sizes.s,
                    backgroundColor: colors.primary,
                    borderRadius: 6,
                  }}>
                  <Ionicons name="add-circle-outline" size={16} color="#fff" style={{ marginRight: 4 }} />
                  <Text size={11} white semibold>
                    Add File
                  </Text>
                </TouchableOpacity>
              )}
            </Block>

            {/* Existing server attachments (shown in edit mode) */}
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
                          {att.size ? `${(att.size / 1024).toFixed(1)} KB` : ''}{att.source === 'web' ? ' (web)' : ''}
                        </Text>
                      </Block>
                    </Block>
                    <TouchableOpacity
                      onPress={() => handleDeleteServerAttachment(att)}
                      style={{ padding: sizes.xs }}>
                      <Ionicons name="trash" size={18} color={att.id ? colors.danger : colors.gray} />
                    </TouchableOpacity>
                  </Block>
                ))}
              </Block>
            )}

            {selectedFiles.length === 0 ? (
              <Block flex={0} align="center" padding={sizes.md} style={{ backgroundColor: `${String(colors.gray)}10`, borderRadius: 6 }}>
                <Ionicons name="cloud-upload-outline" size={32} color={colors.gray} style={{ marginBottom: sizes.xs }} />
                <Text size={11} color={colors.gray} align="center">
                  No files selected
                </Text>
                {DocumentPicker && (
                  <Text size={10} color={colors.gray} align="center" marginTop={sizes.xs}>
                    PDF, Image, DOC, DOCX, XLS, XLSX (Max 1 MB)
                  </Text>
                )}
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
                        name={file.mimeType?.includes('pdf') ? 'document-text' : file.mimeType?.includes('image') ? 'image' : 'document'}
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
                    <TouchableOpacity onPress={() => handleRemoveFile(index)} style={{ padding: sizes.xs }}>
                      <Ionicons name="close-circle" size={20} color={colors.danger} />
                    </TouchableOpacity>
                  </Block>
                ))}
                <Text size={10} color={colors.gray} marginTop={sizes.xs}>
                  {selectedFiles.length} file(s) selected • Files will be uploaded after order creation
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
                Order Summary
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
            disabled={saving || uploadingFiles || productLines.length === 0 || !selectedSupplierId}>
            <Text white bold size={13} transform="uppercase">
              {saving ? (editMode ? 'Updating...' : 'Creating...') : (editMode ? 'Update Order' : 'Create Order')}
            </Text>
          </Button>

          <Button secondary onPress={() => navigation.goBack()}>
            <Text semibold size={13} transform="uppercase">
              Cancel
            </Text>
          </Button>

          {(saving || uploadingFiles) && (
            <Block flex={0} marginTop={sizes.sm} align="center">
              <ActivityIndicator size="large" color={colors.primary} />
              <Text size={11} color={colors.gray} marginTop={sizes.xs}>
                {uploadingFiles ? 'Uploading files...' : (editMode ? 'Updating order...' : 'Creating order...')}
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
              minHeight: 150,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.md}>
              <Text h5 semibold>
                Ship To Address *
              </Text>
              <Pressable onPress={() => setShowShipToAddressPopup(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </Block>

            <Block
              style={{
                borderWidth: 1,
                borderColor: colors.primary,
                borderRadius: 8,
                padding: sizes.sm,
                backgroundColor: `${String(colors.primary)}08`,
                minHeight: 80,
                marginBottom: sizes.md,
              }}>
              <Block row align="flex-start">
                <Ionicons name="location" size={20} color={colors.primary} style={{ marginRight: sizes.s, marginTop: 2 }} />
                <Block flex={1}>
                  <Text size={11} color={shipToAddress ? colors.text : colors.gray} style={{ lineHeight: 18 }}>
                    {shipToAddress || 'Ship to address not available'}
                  </Text>
                </Block>
              </Block>
            </Block>

            <TouchableOpacity
              onPress={() => setShowShipToAddressPopup(false)}
              style={{
                backgroundColor: colors.primary,
                padding: sizes.sm,
                borderRadius: 6,
                alignItems: 'center',
              }}>
              <Text size={12} white semibold>
                Close
              </Text>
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
              <Text h5 semibold>
                Select Supplier Site
              </Text>
              <Pressable
                onPress={() => {
                  setShowSitePicker(false);
                  setSiteSearch('');
                }}>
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
              data={
                supplierDetails?.sites?.filter(
                  (s) =>
                    s.supplier_site_name.toLowerCase().includes(siteSearch.toLowerCase()) ||
                    (s.supplier_site_number || '').toLowerCase().includes(siteSearch.toLowerCase())
                ) || []
              }
              keyExtractor={(item) => item.supplier_site_id.toString()}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setSelectedSiteId(item.supplier_site_id);
                    setShowSitePicker(false);
                    setSiteSearch('');
                    // Reload products when site changes
                    if (selectedSupplierId) {
                      loadSupplierProducts(selectedSupplierId, item.supplier_site_id);
                    }
                  }}
                  style={{
                    padding: sizes.s,
                    borderBottomWidth: 1,
                    borderBottomColor: `${String(colors.gray)}20`,
                    backgroundColor: selectedSiteId === item.supplier_site_id ? `${String(colors.primary)}10` : 'transparent',
                  }}>
                  <Text size={12} semibold>
                    {item.supplier_site_number || ''} / {item.supplier_site_name}
                  </Text>
                  <Text size={10} gray>
                    {item.city || ''} {item.state || ''}
                  </Text>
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
              <Text h5 semibold>
                Select Freight Carrier
              </Text>
              <Pressable
                onPress={() => {
                  setShowFreightCarrierPicker(false);
                  setFreightCarrierSearch('');
                }}>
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
              data={
                supplierDetails?.freight_carriers?.filter((c) => c.carrier_name.toLowerCase().includes(freightCarrierSearch.toLowerCase())) || []
              }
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
                  <Text size={12} semibold>
                    {item.carrier_name}
                  </Text>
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
              <Text h5 semibold>
                Select Payment Term
              </Text>
              <Pressable
                onPress={() => {
                  setShowPaymentTermPicker(false);
                  setPaymentTermSearch('');
                }}>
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
              data={
                supplierDetails?.payment_terms?.filter((t) => t.payment_term_name.toLowerCase().includes(paymentTermSearch.toLowerCase())) || []
              }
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
                  <Text size={12} semibold>
                    {item.payment_term_name}
                  </Text>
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
              <Text h5 semibold>
                Select Payment Method
              </Text>
              <Pressable
                onPress={() => {
                  setShowPaymentMethodPicker(false);
                  setPaymentMethodSearch('');
                }}>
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
              data={
                supplierDetails?.payment_methods?.filter((m) => m.payment_method_name.toLowerCase().includes(paymentMethodSearch.toLowerCase())) ||
                []
              }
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
                  <Text size={12} semibold>
                    {item.payment_method_name}
                  </Text>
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
              <Text h5 semibold>
                Select Insurance Term
              </Text>
              <Pressable
                onPress={() => {
                  setShowInsuranceTermPicker(false);
                  setInsuranceTermSearch('');
                }}>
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
              data={
                supplierDetails?.insurance_terms?.filter((t) => t.insurance_term_name.toLowerCase().includes(insuranceTermSearch.toLowerCase())) || []
              }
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
                  <Text size={12} semibold>
                    {item.insurance_term_name}
                  </Text>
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
              <Text h5 semibold>
                Select Freight Term (FOB Point)
              </Text>
              <Pressable
                onPress={() => {
                  setShowFreightTermPicker(false);
                  setFreightTermSearch('');
                }}>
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
              data={
                supplierDetails?.freight_terms?.filter((t) => t.fob_point_name.toLowerCase().includes(freightTermSearch.toLowerCase())) || []
              }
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
                  <Text size={12} semibold>
                    {item.fob_point_name}
                  </Text>
                  {item.freight_terms_type && (
                    <Text size={10} color={colors.gray}>
                      {item.freight_terms_type}
                    </Text>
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
              <Text h5 semibold>
                Select Delivery Term
              </Text>
              <Pressable
                onPress={() => {
                  setShowDeliveryTermPicker(false);
                  setDeliveryTermSearch('');
                }}>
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
              data={
                supplierDetails?.delivery_terms?.filter((t) => t.delivery_term_name.toLowerCase().includes(deliveryTermSearch.toLowerCase())) || []
              }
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
                  <Text size={12} semibold>
                    {item.delivery_term_name}
                  </Text>
                </Pressable>
              )}
            />
          </Block>
        </Block>
      </Modal>

      {/* Pricelist Picker Modal */}
      <Modal visible={showPricelistPicker} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
          <Block
            flex={0.4}
            white
            padding={sizes.sm}
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>
                Select Pricelist
              </Text>
              <Pressable onPress={() => setShowPricelistPicker(false)}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>

            <ScrollView>
              {supplierDetails?.pricelist && (
                <Pressable
                  onPress={() => {
                    setSelectedPricelist(supplierDetails.pricelist);
                    setShowPricelistPicker(false);
                  }}
                  style={{
                    padding: sizes.sm,
                    borderBottomWidth: 1,
                    borderBottomColor: `${String(colors.gray)}20`,
                    backgroundColor:
                      selectedPricelist?.pricelist_hdr_id === supplierDetails.pricelist.pricelist_hdr_id ? `${String(colors.primary)}10` : 'transparent',
                  }}>
                  <Text size={12} semibold>
                    {supplierDetails.pricelist.pricelist_name}
                  </Text>
                  <Text size={10} gray>
                    Default for supplier
                  </Text>
                </Pressable>
              )}
              {!supplierDetails?.pricelist && (
                <Block padding={sizes.padding} align="center">
                  <Text color={colors.gray}>No pricelist available for this supplier</Text>
                </Block>
              )}
            </ScrollView>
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
              <Text h5 semibold>
                Select Project
              </Text>
              <Pressable
                onPress={() => {
                  setShowProjectPicker(false);
                  setProjectSearch('');
                }}>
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
              data={projects.filter((p) => p.project_name.toLowerCase().includes(projectSearch.toLowerCase()))}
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
                  <Text size={12} semibold>
                    {item.project_name}
                  </Text>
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
            flex={0.7}
            white
            style={{
              borderTopLeftRadius: sizes.cardRadius,
              borderTopRightRadius: sizes.cardRadius,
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
            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: sizes.md }}>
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

                {/* Tax Group Selector */}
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
                        <Text size={12} semibold={tempChargeTaxGroupId === taxGroup.tax_group_id} color={tempChargeTaxGroupId === taxGroup.tax_group_id ? colors.primary : colors.text}>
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
                      Tax Amount: ₹
                      {((parseFloat(tempChargeAmount) || 0) * ((taxGroups.find((t) => t.tax_group_id === tempChargeTaxGroupId)?.tax_percentage || 0) / 100)).toFixed(
                        2
                      )}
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
                <Text size={11} color={colors.gray} semibold>
                  Clear
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const taxPercentage = taxGroups.find((t) => t.tax_group_id === tempChargeTaxGroupId)?.tax_percentage || 0;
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
                <Text size={11} white semibold>
                  Apply
                </Text>
              </TouchableOpacity>
            </Block>
          </Block>
        </Block>
      </Modal>

      {/* Product Picker Modal */}
      <Modal visible={showProductPicker} animationType="slide" transparent={true}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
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
                <Pressable
                  onPress={() => {
                    setShowProductPicker(false);
                    setProductSearch('');
                    setSelectedProductIds(new Set());
                  }}>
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
              <Block flex={1} style={{ minHeight: 200 }}>
                {loadingProducts ? (
                  <Block flex={0} align="center" marginTop={sizes.md}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text gray size={11} marginTop={sizes.xs}>Loading products...</Text>
                  </Block>
                ) : (
                  <FlatList
                    data={products}
                    keyExtractor={(item, index) => `product_${item.product_id}_${index}`}
                    contentContainerStyle={{ paddingBottom: sizes.navBar }}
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
                    renderItem={({ item }) => (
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
                          name={selectedProductIds.has(item.product_id) ? 'checkbox' : 'checkbox-outline'}
                          size={20}
                          color={selectedProductIds.has(item.product_id) ? colors.primary : colors.gray}
                          style={{ marginRight: sizes.s }}
                        />
                        <Block flex={1}>
                          <Text size={12} semibold>
                            {item.concatenated_product}
                          </Text>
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
                <Button primary marginTop={sizes.sm} marginBottom={sizes.navBar} marginHorizontal={0} onPress={addSelectedProductsToOrder}>
                  <Text white bold size={12} transform="uppercase">
                    Add {selectedProductIds.size} Product{selectedProductIds.size !== 1 ? 's' : ''} to Order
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

export default PurchaseOrderCreate;
