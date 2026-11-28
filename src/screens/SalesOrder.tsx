import React, {useState, useEffect, useRef} from 'react';
import {
  Pressable,
  ActivityIndicator,
  Modal,
  ScrollView,
  Alert,
  View,
  KeyboardAvoidingView,
  Platform,
  FlatList,
  TextInput,
  LayoutRectangle,
} from 'react-native';
import {useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import {useTheme, useTranslation} from '../hooks';
import {Block, Button, Input, Text} from '../components';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';
import {formatDateAPI, formatDateDisplay, getTodayDate, getDateFromToday} from '../config/dateUtils';

interface Customer {
  customer_id: number;
  customer_name: string;
  customer_number: string;
  pricelist_id: number;
  pricelist_name: string;
  schemes: string;
  approver_id: string;
  ar_discount_hdr_id: number;
}

interface Product {
  product_id: number;
  product_code: string;
  concatenated_product: string;
  product_group_id?: number;
  group_name?: string;
  product_subcategory_id?: number;
  subcategory_name?: string;
  category_name?: string;
}

interface ProductDetail {
  product_id: number;
  product_code: string;
  concatenated_product: string;
  unit_price: number;
  std_price: number;
  uom_code: string;
  defalut_hsn_code: string;
}

interface OrderLine {
  product_id: number | null;
  product_code: string;
  product_name: string;
  quantity: string;
  free_qty: number;
  unit_price: number;
  total: number;
  hsn_code?: string;
  uom_code_id?: number;
  tax_group_id?: number;
  tax_percentage?: number; // Dynamic tax percentage from API
  tax_amount: number;
  discount_percentage: string;
  discount_amount: number;
  mpq_qty?: number;
  max_order_qty?: number;
}

interface CustomerData {
  customer_id: number;
  customer_name: string;
  customer_site_id: number;
  pricelist_id: number;
  pricelist_name: string;
  address: string;
  city_name: string;
  state_name: string;
  first_name: string; // Sales person
  payment_method_name: string;
  employee_number: string;
}

const SalesOrder = () => {
  const {t} = useTranslation();
  const {colors, sizes, gradients} = useTheme();
  const navigation = useNavigation();
  const scrollViewRef = useRef<ScrollView | null>(null);
  const rowRefs = useRef<(View | null)[]>([]);
  // Synchronous in-flight guard — prevents duplicate submissions on fast double-tap
  // useState is async (batched re-render); useRef updates take effect immediately in JS
  const isSubmittingRef = useRef(false);

  // Loading States
  const [loading, setLoading] = useState(false);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [loadingCustomerData, setLoadingCustomerData] = useState(false);

  // Customer States
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerData, setCustomerData] = useState<CustomerData | null>(null);
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [showCustomerInfo, setShowCustomerInfo] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');

  // Product States
  const [products, setProducts] = useState<Product[]>([]);
  const [orderLines, setOrderLines] = useState<OrderLine[]>([
    {product_id: null, product_code: '', product_name: '', quantity: '', free_qty: 0, unit_price: 0, total: 0, tax_group_id: 0, tax_percentage: 0, tax_amount: 0, discount_percentage: '0', discount_amount: 0},
  ]);



  // Date States
  const [orderDate, setOrderDate] = useState<Date>(getTodayDate());
  const [deliveryDate, setDeliveryDate] = useState<Date>(getTodayDate());
  const [showOrderDatePicker, setShowOrderDatePicker] = useState(false);
  const [showDeliveryDatePicker, setShowDeliveryDatePicker] = useState(false);

  // Remarks State
  const [remarks, setRemarks] = useState('');

  // Product Picker State
  const [selectedLineIndex, setSelectedLineIndex] = useState<number | null>(null);
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<Set<number>>(new Set());

  // Product picker pagination (client-side lazy display)
  const [productPickerPage, setProductPickerPage] = useState(1);
  const [productPickerPerPage] = useState(60); // show 60 at a time
  // Filter the full products list first (by search + subcategory), then apply pagination
  const normalizedSearch = productSearch.trim().toLowerCase();
  const filteredProducts = products.filter((item) =>
    (!selectedSubcategory || item.subcategory_name === selectedSubcategory) &&
    (((item.concatenated_product || "").toLowerCase().includes(normalizedSearch)) ||
      ((item.product_code || "").toLowerCase().includes(normalizedSearch)))
  );
  const displayedProducts = filteredProducts.slice(0, productPickerPage * productPickerPerPage);

  // Prevent onEndReached auto-triggering on mount: require momentum scroll
  const productPickerOnEndReachedDuringMomentum = React.useRef(false);

  // Currency States
  const [currencies, setCurrencies] = useState<any[]>([]);

  // Helper to check if quantity is valid
  // mpq_qty = Minimum Packaging Quantity - quantity must be a multiple of this
  const isQuantityValid = (line: OrderLine): boolean => {
    const qty = parseFloat(line.quantity) || 0;
    if (qty === 0) return true; // Allow empty
    const mpqQty = line.mpq_qty || 0;
    
    // Must be at least one packaging unit
    if (mpqQty > 0 && qty < mpqQty) return false;
    
    // Quantity must be a multiple of mpq_qty (if mpq_qty is set)
    if (mpqQty > 0 && qty % mpqQty !== 0) return false;
    
    return true;
  };

  // Helper to get quantity error message
  // mpq_qty = Minimum Packaging Quantity - must order in multiples
  const getQuantityError = (line: OrderLine): string => {
    const qty = parseFloat(line.quantity) || 0;
    if (qty === 0) return '';
    const mpqQty = line.mpq_qty || 0;
    
    // Check if less than minimum packaging quantity
    if (mpqQty > 0 && qty < mpqQty) {
      return `Min: ${mpqQty}`;
    }
    
    // Check if not a multiple of packaging quantity
    if (mpqQty > 0 && qty % mpqQty !== 0) {
      const validQty = Math.ceil(qty / mpqQty) * mpqQty;
      return `Must be multiple of ${mpqQty}\n(Next: ${validQty})`;
    }
    
    return '';
  };

  // Calculate totals
  const calculateTotals = () => {
    let subtotal = 0;
    let taxTotal = 0;

    orderLines.forEach((line) => {
      const qty = parseFloat(line.quantity) || 0;
      if (qty > 0) {
        subtotal += line.total; // Already has discount applied
        taxTotal += line.tax_amount;
      }
    });

    const grandTotal = subtotal + taxTotal;
    return {subtotal: subtotal, tax: taxTotal, total: grandTotal};
  };

  // Fetch customers on mount
  useEffect(() => {
    fetchCustomers();
  }, []);

  const fetchCustomers = async () => {
    setLoadingCustomers(true);
    try {
      console.log('[SalesOrder] Fetching customers from API...');
      const response = await ApiService.get('/sales/customers');

      // console.log('[SalesOrder] Customers API response:', JSON.stringify(response, null, 2));

      if (response.success && response.data.customerlist) {
        // console.log('[SalesOrder] Customers fetched successfully:', {
        //   count: response.data.customerlist.length,
        //   customers: response.data.customerlist.map((c: any) => ({
        //     id: c.customer_id,
        //     name: c.customer_name,
        //     number: c.customer_number,
        //     pricelist_id: c.pricelist_id,
        //   })),
        // });
        setCustomers(response.data.customerlist);
      } else {
        console.error('[SalesOrder] Failed to load customers:', response.data?.message);
        Alert.alert('Error', response.data?.message || 'Failed to load customers');
      }
    } catch (error: any) {
      console.error('[SalesOrder] Error fetching customers:', error.message);
      Alert.alert('Error', error.message || 'Failed to load customers');
    } finally {
      setLoadingCustomers(false);
    }
  };

  const handleCustomerSelect = async (customer: Customer) => {
    // console.log('[Customer Selection] Customer selected:', {
    //   id: customer.customer_id,
    //   name: customer.customer_name,
    //   number: customer.customer_number,
    //   pricelist_id: customer.pricelist_id,
    //   pricelist_name: customer.pricelist_name,
    // });
    
    setSelectedCustomer(customer);
    setShowCustomerPicker(false);
    
    // Fetch customer details from old API
    setLoadingCustomerData(true);
    try {
      console.log('[Customer Details] Fetching customer details from API...');
      console.log('[Customer Details] Request URL: /sales/customer/' + customer.customer_id);
      
      const response = await ApiService.get(`/sales/customer/${customer.customer_id}`);

      // console.log('[Customer Details] Full API response:', JSON.stringify(response, null, 2));

      // Check the response structure - handle both cases
      const custData = (response as any).customer || (response as any).data?.customer;
      const prodList = (response as any).products || (response as any).data?.products || [];
      const currList = (response as any).currencies || (response as any).data?.currencies || [];

      if (!response.success) {
        console.error('[Customer Details] API returned success: false');
        Alert.alert('Error', response.message || 'Failed to load customer details');
        return;
      }

      if (!custData) {
        console.error('[Customer Details] No customer data in response. Response keys:', Object.keys(response));
        Alert.alert('Error', 'Customer data not found in response');
        return;
      }

      // console.log('[Customer Details] Customer data extracted:', {
      //   id: custData.customer_id,
      //   name: custData.customer_name,
      //   pricelist_id: custData.pricelist_id,
      // });
        
      // Group products by group_name, then by subcategory_name (same logic as backend)
      const groupedProducts: {[key: string]: {[key: string]: Product[]}} = {};
      const flattenedProducts: Product[] = [];
      
      prodList.forEach((product: any) => {
        const groupName = product.group_name || 'UNCATEGORIZED';
        const subcategoryName = product.subcategory_name || 'Uncategorized';
        
        // Initialize group if it doesn't exist
        if (!groupedProducts[groupName]) {
          groupedProducts[groupName] = {};
        }
        
        // Initialize subcategory if it doesn't exist
        if (!groupedProducts[groupName][subcategoryName]) {
          groupedProducts[groupName][subcategoryName] = [];
        }
        
        // Create flattened product with grouping info
        const flatProduct: Product = {
          product_id: product.product_id,
          product_code: product.product_code,
          concatenated_product: product.concatenated_product,
          product_group_id: product.product_group_id,
          group_name: product.group_name,
          product_subcategory_id: product.product_subcategory_id,
          subcategory_name: product.subcategory_name,
          category_name: product.category_name,
        };
        
        // Add to grouped structure
        groupedProducts[groupName][subcategoryName].push(flatProduct);
        
        // Add to flattened list
        flattenedProducts.push(flatProduct);
      });
      
      // console.log('[Customer Details] Customer details loaded successfully:', {
      //   customer: {
      //     id: custData.customer_id,
      //     name: custData.customer_name,
      //     site_id: custData.customer_site_id,
      //     pricelist_id: custData.pricelist_id,
      //     pricelist_name: custData.pricelist_name,
      //     address: custData.address,
      //     city: custData.city_name,
      //     state: custData.state_name,
      //     sales_person: custData.first_name,
      //   },
      //   products_count: flattenedProducts.length,
      //   product_groups: Object.keys(groupedProducts),
      // });
      
      // console.log('[Pricelist] Selected pricelist:', {
      //   id: custData.pricelist_id,
      //   name: custData.pricelist_name,
      //   customer_id: customer.customer_id,
      // });
      
      console.log('[Products Grouped] Grouped structure:', {
        groups: Object.keys(groupedProducts),
        details: Object.entries(groupedProducts).map(([group, subgroups]) => ({
          group,
          subcategories: Object.keys(subgroups),
          total: Object.values(subgroups).reduce((sum, prods) => sum + prods.length, 0),
        })),
      });
      
      setCustomerData(custData);
      setProducts(flattenedProducts);
      setCurrencies(currList);
      // Reset product picker pagination and selection when customer changes
      setProductPickerPage(1);
      setSelectedProductIds(new Set());
      setProductSearch('');

      // Reset displayed products pagination on customer load
      setProductPickerPage(1);
    } catch (error: any) {
      console.error('[Customer Details] Error fetching customer details:', error.message);
      console.error('[Customer Details] Error stack:', error);
      Alert.alert('Error', error.message || 'Failed to load customer details');
    } finally {
      setLoadingCustomerData(false);
    }
  };

  const fetchFreeQuantity = async (lineIndex: number, productId: number | null, quantityValue: string, unitPrice: number) => {
    if (!selectedCustomer || !productId) {
      return;
    }

    const qty = parseFloat(quantityValue) || 0;
    if (qty <= 0) {
      setOrderLines(currentLines =>
        currentLines.map((line, index) =>
          index === lineIndex ? {...line, free_qty: 0} : line,
        ),
      );
      return;
    }

    try {
      const response = await ApiService.get(
        `/sales/free-qty?customer_id=${selectedCustomer.customer_id}&product_id=${productId}&qty=${qty}&unit_price=${unitPrice}`,
      );

      if (response.success) {
        const freeQty = response.data?.free_qty ?? response.data?.data?.free_qty ?? 0;
        setOrderLines(currentLines =>
          currentLines.map((line, index) => {
            if (index !== lineIndex) {
              return line;
            }

            if (line.product_id !== productId || line.quantity !== quantityValue) {
              return line;
            }

            return {
              ...line,
              free_qty: Number(freeQty) || 0,
            };
          }),
        );
      }
    } catch (error) {
      console.error('[Free Qty] Error fetching free quantity:', error);
    }
  };

  const toggleProductSelection = (productId: number) => {
    const newSelected = new Set(selectedProductIds);
    if (newSelected.has(productId)) {
      newSelected.delete(productId);
    } else {
      newSelected.add(productId);
    }
    setSelectedProductIds(newSelected);
  };

  const addSelectedProductsToOrder = async () => {
    if (selectedProductIds.size === 0) {
      Alert.alert('Warning', 'Please select at least one product');
      return;
    }

    if (!customerData) {
      console.error('[Product Selection] Customer data not available');
      return;
    }

    console.log('[Multi Select] Adding', selectedProductIds.size, 'products to order');
    
    const updatedLines = [...orderLines];
    let addedCount = 0;

    // Parallelize product detail fetches for selected products (faster on many items)
    const requests = Array.from(selectedProductIds).map((productId) => {
      const product = products.find((p) => p.product_id === productId);
      if (!product) return Promise.resolve({skipped: true, productId});
      return ApiService.get(
        `/sales/product/${product.product_id}`,
        {
          headers: {
            pricelistid: customerData.pricelist_id.toString(),
            customersiteid: customerData.customer_site_id.toString(),
          },
        }
      ).then((res) => ({res, product})).catch((err) => ({err, product}));
    });

    const results = await Promise.all(requests);

    for (const r of results) {
      if ((r as any).skipped) continue;
      const product = (r as any).product;
      const response = (r as any).res;
      const error = (r as any).err;

      if (error) {
        console.error('[Product Selection] Error fetching product detail for', product?.product_code, error);
        continue;
      }

      if (response && response.success && response.data.pricelist_tbl && response.data.pricelist_tbl.length > 0) {
        const productDetail = response.data.pricelist_tbl[0];
        const unitPrice = parseFloat(productDetail.unit_price) || 0;

        if (unitPrice === 0) {
          console.warn('[Product Pricing] Product expired or zero price:', product.product_code);
          continue;
        }

        const minQty = productDetail.mpq_qty || 1;
        const maxQty = productDetail.max_order_qty || 999999;
        const orderQty = minQty; // Auto-set to minimum packaging quantity
        const subtotal = orderQty * unitPrice;
        
        // Extract tax info from API response (check both data.taxgroup and taxgroup)
        const taxGroupArray = (response as any).data?.taxgroup || (response as any).taxgroup || [];
        const taxGroupId = taxGroupArray[0]?.tax_group_id || 0;
        const taxPercentage = taxGroupArray[0]?.display_name ? parseFloat(taxGroupArray[0].display_name) / 100 : 0.05;
        const taxAmount = subtotal * taxPercentage;
        
        console.log('[Product Tax] Product:', product.product_code, 'tax_group_id:', taxGroupId, 'tax_percentage:', (taxPercentage * 100) + '%');
        
        const discountPercentage = '0';
        const discountAmount = 0;

        const newOrderLine: OrderLine = {
          product_id: productDetail.product_id,
          product_code: productDetail.product_code,
          product_name: productDetail.concatenated_product,
          quantity: orderQty.toString(),
          free_qty: 0,
          unit_price: unitPrice,
          total: subtotal - discountAmount,
          hsn_code: productDetail.defalut_hsn_code,
          uom_code_id: 1,
          tax_group_id: taxGroupId,
          tax_percentage: taxPercentage * 100, // Store as percentage (e.g., 5 for 5%)
          tax_amount: taxAmount,
          discount_percentage: discountPercentage,
          discount_amount: discountAmount,
          mpq_qty: minQty,
          max_order_qty: maxQty,
        };

        (newOrderLine as any).group_name = product.group_name;
        (newOrderLine as any).subcategory_name = product.subcategory_name;

        // Find first empty line or add new line
        const emptyLineIndex = updatedLines.findIndex((l) => l.product_id === null);
        if (emptyLineIndex !== -1) {
          updatedLines[emptyLineIndex] = newOrderLine;
          void fetchFreeQuantity(emptyLineIndex, newOrderLine.product_id, newOrderLine.quantity, newOrderLine.unit_price);
        } else {
          updatedLines.push(newOrderLine);
          void fetchFreeQuantity(updatedLines.length - 1, newOrderLine.product_id, newOrderLine.quantity, newOrderLine.unit_price);
        }
        addedCount++;
      } else {
        console.warn('[Product Selection] No pricing returned for product:', product.product_code);
      }
    }

    if (addedCount > 0) {
      setOrderLines(updatedLines);
      setShowProductPicker(false);
      setSelectedProductIds(new Set());
      setSelectedSubcategory(null);
      setProductSearch('');
      console.log('[Multi Select] Added', addedCount, 'products to order');
    } else {
      Alert.alert('Error', 'Failed to add products');
    }
  };

  const handleQuantityChange = (lineIndex: number, quantity: string) => {
    console.log('[Quantity Change] Quantity changed for line', lineIndex, ':', quantity);
    
    const updatedLines = [...orderLines];
    const qty = parseFloat(quantity) || 0;
    const unitPrice = updatedLines[lineIndex].unit_price;
    const subtotal = qty * unitPrice;
    const discountPercentage = parseFloat(updatedLines[lineIndex].discount_percentage) || 0;
    const discountAmount = (subtotal * discountPercentage) / 100;
    const taxPercentage = (updatedLines[lineIndex].tax_percentage || 5) / 100; // Use stored tax percentage or default to 5%
    const taxAmount = ((subtotal - discountAmount) * taxPercentage);
    
    console.log('[Quantity Calculation] Line', lineIndex, 'calculations:', {
      quantity: qty,
      unit_price: unitPrice,
      subtotal: subtotal,
      discount_percentage: discountPercentage,
      discount_amount: discountAmount,
      tax_amount: taxAmount,
      total: subtotal - discountAmount,
      min_qty: updatedLines[lineIndex].mpq_qty,
      max_qty: updatedLines[lineIndex].max_order_qty,
    });
    
    updatedLines[lineIndex].quantity = quantity;
    updatedLines[lineIndex].tax_amount = taxAmount;
    updatedLines[lineIndex].discount_amount = discountAmount;
    updatedLines[lineIndex].total = subtotal - discountAmount;
    if (!quantity || qty <= 0) {
      updatedLines[lineIndex].free_qty = 0;
    }
    setOrderLines(updatedLines);

    if (updatedLines[lineIndex].product_id) {
      void fetchFreeQuantity(
        lineIndex,
        updatedLines[lineIndex].product_id,
        quantity,
        updatedLines[lineIndex].unit_price,
      );
    }
  };

  // Scroll the main scroll view so the focused row is visible above the keyboard
  const scrollToRow = (rowIndex: number) => {
    // For products beyond the 6th position, scroll to end with extra offset
    if (rowIndex >= 6) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({animated: true});
      }, 150);
    } else {
      // For earlier products, use calculated position with keyboard offset
      setTimeout(() => {
        const scrollOffset = rowIndex * 100 + 200; // row height + keyboard buffer
        scrollViewRef.current?.scrollTo({y: scrollOffset, animated: true});
      }, 150);
    }
  };

  const handleCloseProductPicker = () => {
    setShowProductPicker(false);
    setProductSearch('');
    setSelectedSubcategory(null);
  };

  const addNewLine = () => {
    setOrderLines([
      ...orderLines,
      {product_id: null, product_code: '', product_name: '', quantity: '', free_qty: 0, unit_price: 0, total: 0, tax_group_id: 0, tax_percentage: 0, tax_amount: 0, discount_percentage: '0', discount_amount: 0},
    ]);
  };

  // Reset product picker pagination when search or category changes
  useEffect(() => {
    setProductPickerPage(1);
  }, [productSearch, selectedSubcategory]);

  // Reset product picker page when opened
  useEffect(() => {
    if (showProductPicker) setProductPickerPage(1);
  }, [showProductPicker]);

  const removeLine = (lineIndex: number) => {
    const updatedLines = [...orderLines];
    
    // If the line has a product, clear it instead of removing the row
    if (updatedLines[lineIndex].product_id) {
      updatedLines[lineIndex] = {
        product_id: null, 
        product_code: '', 
        product_name: '', 
        quantity: '', 
        free_qty: 0,
        unit_price: 0, 
        total: 0, 
        tax_group_id: 0,
        tax_percentage: 0,
        tax_amount: 0, 
        discount_percentage: '0', 
        discount_amount: 0
      };
      setOrderLines(updatedLines);
    } else if (orderLines.length > 1) {
      // Only remove the row if it's empty and there's more than one row
      const filteredLines = orderLines.filter((_, index) => index !== lineIndex);
      setOrderLines(filteredLines);
    }
  };

  const handleSubmit = async () => {
    console.log('[Submit] Submit button clicked');

    // Synchronous ref guard fires before React re-renders — blocks a second tap
    if (isSubmittingRef.current) {
      console.warn('[Submit] Already submitting, ignoring duplicate tap');
      return;
    }
    isSubmittingRef.current = true;

    // Set loading IMMEDIATELY to prevent double-clicks
    setLoading(true);
    
    // Validation
    if (!selectedCustomer) {
      console.error('[Submit] No customer selected');
      setLoading(false);
      Alert.alert('Error', 'Please select a customer');
      return;
    }

    if (!customerData) {
      console.error('[Submit] Customer data not loaded');
      setLoading(false);
      Alert.alert('Error', 'Customer data not loaded');
      return;
    }

    const validLines = orderLines.filter(
      (line) => line.product_id && parseFloat(line.quantity) > 0
    );

    console.log('[Submit] Order validation:', {
      total_lines: orderLines.length,
      valid_lines: validLines.length,
      customer_id: selectedCustomer.customer_id,
      customer_name: selectedCustomer.customer_name,
      pricelist_id: selectedCustomer.pricelist_id,
    });

    if (validLines.length === 0) {
      console.error('[Submit] No valid lines in order');
      setLoading(false);
      Alert.alert('Error', 'Please add at least one product with quantity');
      return;
    }

    // Validate quantities and packaging quantity multiples
    for (let line of validLines) {
      const qty = parseFloat(line.quantity) || 0;
      const mpqQty = line.mpq_qty || 0;

      console.log('[Submit] Validating line:', {
        product: line.product_name,
        quantity: qty,
        mpq_qty: mpqQty,
      });

      // Check minimum packaging quantity
      if (mpqQty > 0 && qty < mpqQty) {
        console.error('[Submit] Quantity below minimum packaging quantity:', {product: line.product_name, qty, mpqQty});
        setLoading(false);
        Alert.alert('Warning', `${line.product_name}\nMinimum order quantity is ${mpqQty}`);
        return;
      }

      // Check if quantity is a multiple of packaging quantity
      if (mpqQty > 0 && qty % mpqQty !== 0) {
        const nextValidQty = Math.ceil(qty / mpqQty) * mpqQty;
        console.error('[Submit] Quantity not a multiple of packaging quantity:', {product: line.product_name, qty, mpqQty});
        setLoading(false);
        Alert.alert('Warning', `${line.product_name}\nQuantity must be a multiple of ${mpqQty}\nSuggested: ${nextValidQty}`);
        return;
      }
    }
    try {
      const {subtotal, tax, total} = calculateTotals();

      console.log('[Submit] Calculated Totals:', {
        subtotal: subtotal,
        tax: tax,
        total: total,
        subtotalFixed: parseFloat(subtotal.toFixed(2)),
        taxFixed: parseFloat(tax.toFixed(2)),
        totalFixed: parseFloat(total.toFixed(2)),
      });

      const orderData = {
        ship_to_customer_id: selectedCustomer.customer_id,
        pricelist_id: selectedCustomer.pricelist_id,
        scheme_hdr_id: selectedCustomer.schemes,
        sales_order_date: formatDateAPI(orderDate),
        delivery_date: formatDateAPI(deliveryDate),
        remarks: remarks.trim(),
        invoice_currency: 37,
        ar_delivery_terms_id: 2,
        ar_payment_method_id: 3,
        order_sub_total: parseFloat(subtotal.toFixed(2)),
        order_tax: parseFloat(tax.toFixed(2)),
        order_total: parseFloat(total.toFixed(2)),
        so_lines: validLines.map((line, index) => ({
          line_number: index + 1,
          product_id: line.product_id,
          part_no: line.product_code,
          product_description: line.product_name,
          uom_code_id: line.uom_code_id || 1,
          qty: parseFloat(line.quantity),
          unit_price: line.unit_price,
          delivery_date: formatDateAPI(deliveryDate),
          hsn_code: line.hsn_code || '',
          tax_group_id: line.tax_group_id,
          free_qty: line.free_qty || 0,
          discount_percentage: parseFloat(line.discount_percentage) || 0,
          discount_amount: parseFloat(line.discount_amount.toFixed(2)),
          line_subtotal: parseFloat(line.total.toFixed(2)), // Subtotal after discount
          tax_amount: parseFloat(line.tax_amount.toFixed(2)),
          line_total: parseFloat((line.total + line.tax_amount).toFixed(2)), // Total with tax
          comments: '',
        })),
      };

      console.log('[Submit] Sending order to API:', JSON.stringify(orderData, null, 2));
      console.log('[Submit] Order summary:', {
        customer: orderData.ship_to_customer_id,
        pricelist: orderData.pricelist_id,
        scheme: orderData.scheme_hdr_id,
        order_date: orderData.sales_order_date,
        delivery_date: orderData.delivery_date,
        line_count: orderData.so_lines.length,
        subtotal: subtotal,
        tax: tax,
        total: total,
      });

      const response = await ApiService.post('/sales/create', orderData);

      console.log('[Submit] API response:', JSON.stringify(response, null, 2));

      if (response.success) {
        console.log('[Submit] Order created successfully');
        Alert.alert('Success', response.data?.message || 'Sales order created successfully', [
          {
            text: 'OK',
            onPress: () => {
              // Reset form
              setSelectedCustomer(null);
              setCustomerData(null);
              setOrderLines([
                {product_id: null, product_code: '', product_name: '', quantity: '', free_qty: 0, unit_price: 0, total: 0, tax_group_id: 0, tax_percentage: 0, tax_amount: 0, discount_percentage: '0', discount_amount: 0},
              ]);
              setOrderDate(getTodayDate());
              setDeliveryDate(getTodayDate());
              console.log('[Submit] Form reset after successful order');
            },
          },
        ]);
      } else {
        console.error('[Submit] Failed to create order:', response.data?.message);
        Alert.alert('Error', response.data?.message || 'Failed to create sales order');
      }
    } catch (error: any) {
      console.error('[Submit] Error submitting order:', error.message);
      Alert.alert('Error', error.message || 'Failed to create sales order');
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const totals = calculateTotals();

  return (
    <KeyboardAvoidingView
      style={{flex: 1}}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Block safe marginTop={sizes.md}>
        <Block
          scroll
          scrollViewRef={scrollViewRef as any}
          keyboardShouldPersistTaps="handled"
          paddingHorizontal={sizes.s}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: 300}}>
          {/* Header */}
          <Block flex={0} style={{zIndex: 0}}>
            <Text h5 semibold marginBottom={sizes.s}>
              Create Sales Order
            </Text>
          </Block>

          {/* Order Date */}
          <Block flex={0} marginTop={sizes.s}>
            <Text p size={12} semibold marginBottom={sizes.xs}>
              Order Date
            </Text>
            <Pressable
              onPress={() => setShowOrderDatePicker(true)}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: sizes.inputRadius,
                padding: 8,
              }}>
              <Text size={12}>{formatDateDisplay(orderDate)}</Text>
            </Pressable>

            {showOrderDatePicker && (
              <DateTimePicker
                value={orderDate}
                mode="date"
                display="default"
                minimumDate={getTodayDate()}
                maximumDate={getTodayDate()}
                onChange={(event, selectedDate) => {
                  setShowOrderDatePicker(false);
                  if (selectedDate) {
                    // Set hours to midnight local time (00:00:00)
                    selectedDate.setHours(0, 0, 0, 0);
                    setOrderDate(selectedDate);
                  }
                }}
              />
            )}
          </Block>

          {/* Customer Selection */}
          <Block flex={0} marginTop={sizes.s}>
            <Text p size={12} semibold marginBottom={sizes.xs}>
              Customer *
            </Text>
            <Block
              row
              align="center"
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: sizes.inputRadius,
                paddingHorizontal: 10,
                paddingVertical: 8,
                backgroundColor: loadingCustomers ? colors.card : 'transparent',
              }}>
              <Pressable
                onPress={() => setShowCustomerPicker(!showCustomerPicker)}
                disabled={loadingCustomers}
                style={{flex: 1}}>
                <Text size={12} semibold>
                  {selectedCustomer
                    ? selectedCustomer.customer_name
                    : 'Select Customer'}
                </Text>
              </Pressable>
              {loadingCustomers ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons name={showCustomerPicker ? "chevron-up" : "chevron-down"} size={16} color={colors.gray} />
              )}
              {selectedCustomer && customerData && !loadingCustomerData && (
                <Pressable
                  onPress={() => setShowCustomerInfo(true)}
                  style={{
                    padding: 4,
                    marginLeft: sizes.xs,
                  }}>
                  <Ionicons name="information-circle" size={16} color={colors.primary} />
                </Pressable>
              )}
            </Block>

            {/* Inline Customer Dropdown */}
            {showCustomerPicker && (
              <Block
                style={{
                  borderWidth: 1,
                  borderColor: colors.gray,
                  borderRadius: sizes.inputRadius,
                  marginTop: 4,
                  maxHeight: 250,
                  backgroundColor: colors.card,
                }}>
                {/* Search Box */}
                <Block
                  style={{
                    borderBottomWidth: 1,
                    borderBottomColor: colors.gray,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                  }}>
                  <TextInput
                    placeholder="Search customers..."
                    value={customerSearch}
                    onChangeText={setCustomerSearch}
                    style={{
                      fontSize: 12,
                      color: colors.text,
                    }}
                    placeholderTextColor={colors.gray}
                  />
                </Block>

                {/* Customer List */}
                <ScrollView style={{maxHeight: 200}}>
                  {customers
                    .filter((customer) =>
                      customer.customer_name
                        .toLowerCase()
                        .includes(customerSearch.toLowerCase()) ||
                      customer.customer_number
                        .toLowerCase()
                        .includes(customerSearch.toLowerCase())
                    )
                    .map((customer) => (
                      <Pressable
                        key={customer.customer_id}
                        onPress={() => {
                          handleCustomerSelect(customer);
                          setShowCustomerPicker(false);
                          setCustomerSearch('');
                        }}
                        style={{
                          padding: 10,
                          borderBottomWidth: 1,
                          borderBottomColor: `${String(colors.gray)}20`,
                        }}>
                        <Text size={12} semibold>
                          {customer.customer_name}
                        </Text>
                      </Pressable>
                    ))}
                </ScrollView>
              </Block>
            )}

            {selectedCustomer && loadingCustomerData && (
              <Block flex={0} marginTop={sizes.xs} align="center">
                <ActivityIndicator size="small" color={colors.primary} />
                <Text size={10} gray marginTop={sizes.xs}>
                  Loading customer details...
                </Text>
              </Block>
            )}
          </Block>

          {/* Delivery Date */}
          <Block flex={0} marginTop={sizes.s}>
            <Text p size={12} semibold marginBottom={sizes.xs}>
              Delivery Date
            </Text>
            <Pressable
              onPress={() => setShowDeliveryDatePicker(true)}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: sizes.inputRadius,
                padding: 8,
              }}>
              <Text size={12}>{formatDateDisplay(deliveryDate)}</Text>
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
                    // Set hours to midnight local time (00:00:00)
                    selectedDate.setHours(0, 0, 0, 0);
                    setDeliveryDate(selectedDate);
                  }
                }}
              />
            )}
          </Block>

          {/* Remarks */}
          <Block flex={0} marginTop={sizes.s}>
            <Text p size={12} semibold marginBottom={sizes.xs}>
              Remarks
            </Text>
            <Input
              multiline
              numberOfLines={3}
              placeholder="Add remarks or notes for this order..."
              value={remarks}
              onChangeText={setRemarks}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: sizes.inputRadius,
                padding: 8,
                minHeight: 70,
                textAlignVertical: 'top',
              }}
            />
          </Block>

          {/* Product Table */}
          {selectedCustomer && products.length > 0 && (
            <Block flex={0} marginTop={sizes.s}>
              <Text h5 semibold marginBottom={sizes.s}>
                Products
              </Text>

              {/* Table Header */}
              <Block
                flex={0}
                row
                style={{
                  borderWidth: 1,
                  borderColor: colors.gray,
                  borderRadius: sizes.inputRadius,
                  padding: 6,
                  backgroundColor: colors.card,
                }}>
                <Block flex={1.5}><Text size={11} semibold>Product</Text></Block>
                {/* <Block flex={0.6} style={{alignItems: 'center'}}><Text size={11} semibold>Category</Text></Block> */}
                <Block flex={0.6} style={{alignItems: 'center'}}><Text size={11} semibold>Rate</Text></Block>
                <Block flex={0.6} style={{alignItems: 'center'}}><Text size={11} semibold>Qty</Text></Block>
                <Block flex={0.6} style={{alignItems: 'flex-end'}}><Text size={11} semibold>Amount</Text></Block>
                <Block flex={0.3} />
              </Block>

              {/* Table Rows */}
              {orderLines.map((line, index) => (
                <Block
                  key={index}
                  flex={0}
                  row
                  align="center"
                  marginTop={sizes.xs}
                  style={{
                    borderWidth: 1,
                    borderColor: !isQuantityValid(line) && line.quantity ? colors.danger : colors.gray,
                    borderRadius: sizes.inputRadius,
                    padding: 6,
                    paddingHorizontal: 8,
                    backgroundColor: !isQuantityValid(line) && line.quantity ? 'rgba(220, 38, 38, 0.05)' : 'transparent',
                  }}
                >
                  <Pressable
                    style={{flex: 1.4, marginHorizontal: 4}}
                    onPress={() => {
                      setSelectedLineIndex(index);
                      setShowProductPicker(true);
                      setProductPickerPage(1);
                    }}
                  >
                    <Text size={11} color={line.product_id ? colors.text : colors.gray} numberOfLines={2}>
                      {line.product_name || 'Select Product'}
                    </Text>
                    {(line as any).group_name || (line as any).subcategory_name ? (
                      <Text size={9} gray numberOfLines={1} marginTop={2}>
                        {((line as any).group_name || '') + ((line as any).group_name && (line as any).subcategory_name ? ' / ' : '') + ((line as any).subcategory_name || '')}
                      </Text>
                    ) : null}
                  </Pressable>

                  <Block flex={0.6} style={{alignItems: 'center', marginHorizontal: 2}}>
                    <Text size={11}>{line.unit_price > 0 ? line.unit_price.toFixed(2) : ''}</Text>
                  </Block>

                  <Block flex={0.6} style={{marginHorizontal: 2}}>
                    <TextInput
                      value={line.quantity}
                      onChangeText={(text) => handleQuantityChange(index, text)}
                      onFocus={() => {
                        setTimeout(() => {
                          const yOffset = (index + 1) * 80;
                          scrollViewRef.current?.scrollTo({y: yOffset + 400, animated: true});
                        }, 100);
                      }}
                      keyboardType="numeric"
                      placeholder="0"
                      placeholderTextColor={colors.gray}
                      style={{
                        borderWidth: 1,
                        borderColor: !isQuantityValid(line) && line.quantity ? colors.danger : colors.gray,
                        borderRadius: 4,
                        padding: 4,
                        textAlign: 'center',
                        color: !isQuantityValid(line) && line.quantity ? colors.danger : colors.text,
                        fontSize: 11,
                        fontWeight: !isQuantityValid(line) && line.quantity ? '600' : '400',
                      }}
                      editable={!!line.product_id}
                    />
                    {getQuantityError(line) ? (
                      <Text size={9} color={colors.danger} style={{marginTop: 1, textAlign: 'center'}}>
                        {getQuantityError(line)}
                      </Text>
                    ) : null}
                    {!!line.product_id && parseFloat(line.quantity || '0') > 0 ? (
                      <Text size={9} color={colors.primary} style={{marginTop: 1, textAlign: 'center'}}>
                        Free: {line.free_qty || 0}
                      </Text>
                    ) : null}
                  </Block>

                  <Block flex={0.6} style={{alignItems: 'flex-end', marginHorizontal: 2}}>
                    <Text size={11} semibold>{line.total > 0 ? line.total.toFixed(2) : ''}</Text>
                  </Block>

                  <Pressable style={{flex: 0.3, alignItems: 'center'}} onPress={() => removeLine(index)}>
                    <Ionicons name="close-circle" size={16} color={colors.danger} />
                  </Pressable>
                </Block>
              ))}

              {/* Add Row Button */}
              <Pressable
                onPress={addNewLine}
                style={{
                  marginTop: sizes.s,
                  padding: 8,
                  borderWidth: 1,
                  borderColor: colors.primary,
                  borderRadius: sizes.inputRadius,
                  borderStyle: 'dashed',
                  alignItems: 'center',
                }}>
                <Text primary semibold size={12}>
                  + Add Product
                </Text>
              </Pressable>

              {/* Totals */}
              <Block flex={0} marginTop={sizes.s} style={{alignItems: 'flex-end'}}>
                <Block flex={0} row>
                  <Text semibold size={13} marginRight={sizes.s}>
                    Order Total:
                  </Text>
                  <Text size={13} semibold>₹{totals.subtotal.toFixed(2)}</Text>
                </Block>
                <Block flex={0} row marginTop={sizes.xs}>
                  <Text semibold size={13} marginRight={sizes.s}>
                    Tax Total:
                  </Text>
                  <Text size={13} semibold>₹{totals.tax.toFixed(2)}</Text>
                </Block>
                <Block flex={0} row marginTop={sizes.xs}>
                  <Text h5 semibold marginRight={sizes.s}>
                    Grand Total:
                  </Text>
                  <Text h5 semibold>
                    ₹{totals.total.toFixed(2)}
                  </Text>
                </Block>
              </Block>
            </Block>
          )}

          {/* Submit Button */}
          {selectedCustomer && (
            <Button
              primary
              marginTop={sizes.s}
              marginHorizontal={0}
              onPress={handleSubmit}
              disabled={loading}>
              <Text white bold size={13} transform="uppercase">
                {loading ? 'Creating...' : 'Create Order'}
              </Text>
            </Button>
          )}

          {loading && (
            <Block flex={0} marginTop={sizes.sm} align="center">
              <ActivityIndicator size="large" color={colors.primary} />
            </Block>
          )}
        </Block>
      </Block>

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
                <Pressable onPress={handleCloseProductPicker}>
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
                  borderRadius: sizes.inputRadius,
                  paddingHorizontal: sizes.s,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}>
                <Ionicons name="search" size={16} color={colors.gray} />
                <TextInput
                  placeholder="Search product..."
                  placeholderTextColor={colors.gray}
                  value={productSearch}
                  onChangeText={setProductSearch}
                  style={{
                    flex: 1,
                    padding: 8,
                    color: colors.text,
                    fontSize: 12,
                  }}
                />
                {productSearch ? (
                  <Pressable onPress={() => setProductSearch('')}>
                    <Ionicons name="close-circle" size={16} color={colors.gray} />
                  </Pressable>
                ) : null}
              </Block>

              {/* Subcategory Filter Buttons - Wrap to Multiple Rows */}
              {products && products.length > 0 && (
                <Block flex={0} marginBottom={sizes.sm}>
                  <Text size={11} semibold marginBottom={sizes.xs}>
                    Filter by Category:
                  </Text>
                  <Block flex={0} style={{flexDirection: 'row', flexWrap: 'wrap'}}>
                    <Pressable
                      onPress={() => setSelectedSubcategory(null)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 16,
                        marginRight: 8,
                        marginBottom: 8,
                        backgroundColor: selectedSubcategory === null ? colors.primary : colors.card,
                        borderWidth: 1,
                        borderColor: colors.gray,
                      }}>
                      <Text
                        size={11}
                        color={selectedSubcategory === null ? colors.white : colors.text}
                        semibold>
                        All
                      </Text>
                    </Pressable>
                    {Array.from(new Set(products.map(p => p.subcategory_name)))
                      .filter(Boolean)
                      .sort()
                      .map((subcategory) => (
                        <Pressable
                          key={subcategory}
                          onPress={() => setSelectedSubcategory(subcategory || null)}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 6,
                            borderRadius: 16,
                            marginRight: 8,
                            marginBottom: 8,
                            backgroundColor: selectedSubcategory === subcategory ? colors.primary : colors.card,
                            borderWidth: 1,
                            borderColor: colors.gray,
                          }}>
                          <Text
                            size={11}
                            color={selectedSubcategory === subcategory ? colors.white : colors.text}
                            semibold>
                            {subcategory}
                          </Text>
                        </Pressable>
                      ))}
                  </Block>
                </Block>
              )}

              {/* Filtered Products List with Checkboxes */}
              <Block flex={1} style={{minHeight: 200}}>
                <FlatList
                  data={displayedProducts}
                  keyExtractor={(item) => `${item.product_id}`}
                  contentContainerStyle={{paddingBottom: sizes.navBar}}
                  onEndReached={() => {
                    // Only load next 'page' when user actually scrolled (avoid automatic triggers on mount)
                    if (!productPickerOnEndReachedDuringMomentum.current) return;
                    if (productPickerPage * productPickerPerPage < filteredProducts.length) {
                      setProductPickerPage((p) => p + 1);
                    }
                    productPickerOnEndReachedDuringMomentum.current = false;
                  }}
                  onEndReachedThreshold={0.5}
                  onMomentumScrollBegin={() => { productPickerOnEndReachedDuringMomentum.current = true; }}
                  renderItem={({item}) => (
                    <Pressable
                      onPress={() => toggleProductSelection(item.product_id)}
                      style={{
                        padding: sizes.s,
                        borderBottomWidth: 1,
                        borderBottomColor: colors.gray,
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
                          {item.subcategory_name && (
                            <Text size={10} gray marginLeft={sizes.s}>
                              • {item.subcategory_name}
                            </Text>
                          )}
                        </Block>
                      </Block>
                    </Pressable>
                  )}
                  ListEmptyComponent={
                    <Block flex={0} align="center" marginTop={sizes.md}>
                      <Text gray size={12}>No products found</Text>
                    </Block>
                  }
                />
              </Block>

              {/* Done Button - Fixed at Bottom */}
              {selectedProductIds.size > 0 && (
                <Button
                  primary
                  marginTop={sizes.sm}
                  marginBottom={sizes.navBar}
                  marginHorizontal={0}
                  onPress={addSelectedProductsToOrder}>
                  <Text white bold size={12} transform="uppercase">
                    Add {selectedProductIds.size} Product{selectedProductIds.size !== 1 ? 's' : ''} to Order
                  </Text>
                </Button>
              )}
            </Block>
          </Block>
        </KeyboardAvoidingView>
      </Modal>

      {/* Customer Info Modal */}
      <Modal visible={showCustomerInfo} animationType="slide" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="center" align="center">
          <Block
            white
            padding={sizes.sm}
            style={{
              borderRadius: sizes.cardRadius,
              width: '85%',
              maxHeight: '70%',
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>
                Customer Info
              </Text>
              <Pressable onPress={() => setShowCustomerInfo(false)}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </Block>

            {customerData && (
              <ScrollView>
                <Block flex={0} marginBottom={sizes.s}>
                  <Text semibold size={12}>Customer Name:</Text>
                  <Text gray size={11}>{customerData?.customer_name}</Text>
                </Block>

                <Block flex={0} marginBottom={sizes.s}>
                  <Text semibold size={12}>Price List:</Text>
                  <Text gray size={11}>{customerData?.pricelist_name}</Text>
                </Block>

                <Block flex={0} marginBottom={sizes.s}>
                  <Text semibold size={12}>Address:</Text>
                  <Text gray size={11}>
                    {customerData?.address}, {customerData?.city_name}, {customerData?.state_name}
                  </Text>
                </Block>

                <Block flex={0} marginBottom={sizes.s}>
                  <Text semibold size={12}>Sales Person:</Text>
                  <Text gray size={11}>
                    {customerData?.first_name} ({customerData?.employee_number})
                  </Text>
                </Block>

                <Block flex={0} marginBottom={sizes.s}>
                  <Text semibold size={12}>Payment Method:</Text>
                  <Text gray size={11}>{customerData?.payment_method_name}</Text>
                </Block>
              </ScrollView>
            )}
          </Block>
        </Block>
      </Modal>
    </KeyboardAvoidingView>
  );
};

export default SalesOrder;
