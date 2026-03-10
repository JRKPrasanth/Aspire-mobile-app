import React, {useState, useEffect, useCallback} from 'react';
import {
  Pressable,
  ActivityIndicator,
  Modal,
  ScrollView,
  Alert,
  View,
  FlatList,
  RefreshControl,
} from 'react-native';
import {useNavigation, useFocusEffect} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {useTheme, useTranslation} from '../hooks';
import {Block, Button, Input, Text} from '../components';
import ApiService from '../services/api';
import {formatDateDisplay} from '../config/dateUtils';

interface SalesOrder {
  sales_hdr_id: number;
  sales_order_no: string;
  customer_name: string | null;
  customer_number?: string | null;
  sales_order_date: string;
  delivery_date?: string | null;
  order_total: number | null;
  order_tax: number | null;
  order_sub_total: number | null;
  order_status: string;
  order_type: string;
  remarks?: string | null;
  approver_id?: string | null;
  created_by_name?: string;
  created_at?: string;
  qty_total?: number;
  customer_id?: number;
  created_by?: number;
  order_lines?: OrderLine[];
}

interface OrderLine {
  line_number: number;
  product_id?: number;
  product_code: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  uom_code?: string;
  discount_percentage?: number;
  discount_amount?: number;
  tax_amount?: number;
  tax_group_id?: number;  // Tax group ID from backend
  tax_group_name?: string; // Tax group name for display  
  free_qty?: number;
  mpq_qty?: number;  // Minimum Pack Quantity - must order in multiples
}

interface OrderDetail extends SalesOrder {
  pricelist_name?: string;
  order_lines: OrderLine[];
}

const SalesApproval = () => {
  const {t} = useTranslation();
  const {colors, sizes, gradients} = useTheme();
  const navigation = useNavigation();

  // States
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderDetail | null>(null);
  const [showOrderDetail, setShowOrderDetail] = useState(false);
  const [processingApproval, setProcessingApproval] = useState(false);
  
  // Edit mode states
  const [isEditMode, setIsEditMode] = useState(false);
  const [editedQuantities, setEditedQuantities] = useState<{[lineNumber: number]: number}>({});
  const [editedRemarks, setEditedRemarks] = useState('');
  const [savingChanges, setSavingChanges] = useState(false);

  // Add Products in Edit Mode
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [addProductList, setAddProductList] = useState<any[]>([]);
  const [addProductLoading, setAddProductLoading] = useState(false);
  const [addProductSearch, setAddProductSearch] = useState('');
  const [selectedAddProductIds, setSelectedAddProductIds] = useState<Set<number>>(new Set());
  const [addProductPricelistId, setAddProductPricelistId] = useState<number | null>(null);
  const [addProductSiteId, setAddProductSiteId] = useState<number | null>(null);

  // Pagination state
  const [page, setPage] = useState(1);
  const [perPage] = useState(20);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Prevent onEndReached auto-trigger
  const salesOnEndReachedDuringMomentum = React.useRef(false);

  // Fetch orders on mount and when screen is focused
  useFocusEffect(
    useCallback(() => {
      // Reset paging and load first page when screen focuses
      setPage(1);
      setHasMore(true);
      fetchOrders(1, false);
    }, [])
  );

  const fetchOrders = async (fetchPage: number = 1, append: boolean = false) => {
    // If not appending, we show loading; if appending, show loadingMore
    if (!append) setLoading(true);
    try {
      console.log(`Fetching sales orders page=${fetchPage} per_page=${perPage} append=${append}`);
      const response = await ApiService.get(`/sales/orders/pending?page=${fetchPage}&per_page=${perPage}`);
      console.log('Sales orders response:', JSON.stringify(response?.data || response, null, 2));

      // Normalize result array from multiple possible shapes
      let fetched: SalesOrder[] = [];
      if (Array.isArray((response as any)?.data?.orders)) fetched = (response as any).data.orders;
      else if (Array.isArray((response as any)?.orders)) fetched = (response as any).orders;
      else if (Array.isArray((response as any)?.data?.data)) fetched = (response as any).data.data;
      else if (Array.isArray((response as any)?.data)) fetched = (response as any).data;

      // Filter out undesired statuses (exclude final states only)
      const filtered = fetched.filter((order) => {
        const status = (order.order_status || '').toUpperCase().trim();
        return status !== 'INITIATED' && status !== 'APPROVED' && status !== 'REJECTED' && status !== 'COMPLETED';
      });

      // Update hasMore based on received count
      if (filtered.length < perPage) {
        setHasMore(false);
      } else {
        setHasMore(true);
      }

      // Merge or replace
      if (append) {
        // Append and dedupe by sales_hdr_id
        const combined = [...orders, ...filtered];
        const map = new Map<number, SalesOrder>();
        combined.forEach((o) => map.set(o.sales_hdr_id, o));
        setOrders(Array.from(map.values()));
      } else {
        setOrders(filtered);
      }
    } catch (error: any) {
      console.error('Error fetching sales orders:', error);
      Alert.alert('Error', error.message || 'Failed to load orders');
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    setPage(1);
    setHasMore(true);
    fetchOrders(1, false);
  };

  const handleOrderPress = async (order: SalesOrder) => {
    // Reset edit mode and add-products state when opening a new order
    setIsEditMode(false);
    setEditedQuantities({});
    setAddProductList([]);
    setAddProductPricelistId(null);
    setAddProductSiteId(null);
    
    // If order already has order_lines from the list API, use it directly
    if (order.order_lines && order.order_lines.length > 0) {
      setSelectedOrder(order as OrderDetail);
      setShowOrderDetail(true);
      return;
    }

    // Otherwise fetch the detailed order
    setLoading(true);
    try {
      const response = await ApiService.get(`/sales/order/${order.sales_hdr_id}`);

      if (response.success && response.data.order) {
        // Merge order_lines (with mpq_qty) into the order object
        const orderData = {
          ...response.data.order,
          order_lines: response.data.order_lines || response.data.order.order_lines || [],
        };
        setSelectedOrder(orderData);
        setShowOrderDetail(true);
        setIsEditMode(false);
        setEditedQuantities({});
      } else {
        Alert.alert('Error', response.data?.message || 'Failed to load order details');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to load order details');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (order: SalesOrder | OrderDetail, action: 'approve' | 'reject') => {
    if (!order) return;

    Alert.alert(
      `${action === 'approve' ? 'Approve' : 'Reject'} Order`,
      `Are you sure you want to ${action} this sales order?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: action === 'approve' ? 'Approve' : 'Reject',
          style: action === 'approve' ? 'default' : 'destructive',
          onPress: async () => {
            setProcessingApproval(true);
            try {
              const response = await ApiService.post('/sales/approve', {
                sales_hdr_id: order.sales_hdr_id,
                action: action,
              });

              if (response.success) {
                Alert.alert(
                  'Success',
                  response.data?.message || `Order ${action}d successfully`,
                  [
                    {
                      text: 'OK',
                      onPress: () => {
                        setShowOrderDetail(false);
                        setSelectedOrder(null);
                        // Reload first page after approve/reject
                        setPage(1);
                        setHasMore(true);
                        fetchOrders(1, false);
                      },
                    },
                  ]
                );
              } else {
                Alert.alert('Error', response.data?.message || `Failed to ${action} order`);
              }
            } catch (error: any) {
              Alert.alert('Error', error.message || `Failed to ${action} order`);
            } finally {
              setProcessingApproval(false);
            }
          },
        },
      ]
    );
  };

  const handleEditToggle = () => {
    if (isEditMode) {
      // Cancel edit - reset edited quantities and remarks
      setEditedQuantities({});
      setEditedRemarks('');
      setIsEditMode(false);
    } else {
      // Enter edit mode - initialize edited quantities and remarks with current values
      if (selectedOrder?.order_lines) {
        const initialQty: {[lineNumber: number]: number} = {};
        selectedOrder.order_lines.forEach((line) => {
          initialQty[line.line_number] = line.quantity;
        });
        setEditedQuantities(initialQty);
        setEditedRemarks(selectedOrder.remarks ?? '');
        setIsEditMode(true);
      }
    }
  };

  const handleQuantityChange = (lineNumber: number, value: string) => {
    const qty = parseFloat(value) || 0;
    setEditedQuantities((prev) => ({
      ...prev,
      [lineNumber]: qty,
    }));
  };

  // Helper to check if quantity is valid for a line
  const isQuantityValid = (line: OrderLine, quantity: number): boolean => {
    if (quantity === 0) return true; // Allow empty
    const mpqQty = line.mpq_qty || 0;
    
    // Must be at least one packaging unit
    if (mpqQty > 0 && quantity < mpqQty) return false;
    
    // Quantity must be a multiple of mpq_qty (if mpq_qty is set)
    if (mpqQty > 0 && quantity % mpqQty !== 0) return false;
    
    return true;
  };

  // Helper to get quantity error message
  const getQuantityError = (line: OrderLine, quantity: number): string => {
    if (quantity === 0) return '';
    const mpqQty = line.mpq_qty || 0;
    
    // Check if less than minimum packaging quantity
    if (mpqQty > 0 && quantity < mpqQty) {
      return `Min: ${mpqQty}`;
    }
    
    // Check if not a multiple of packaging quantity
    if (mpqQty > 0 && quantity % mpqQty !== 0) {
      const validQty = Math.ceil(quantity / mpqQty) * mpqQty;
      return `Must be multiple of ${mpqQty}\n(Next: ${validQty})`;
    }
    
    return '';
  };

  // Check if all edited quantities are valid
  const areAllQuantitiesValid = (): boolean => {
    if (!selectedOrder || !isEditMode) return true;
    // SAMPLE orders have no MPQ rules — always valid
    if (isSampleOrder(selectedOrder)) return true;

    for (const line of selectedOrder.order_lines) {
      const qty = editedQuantities[line.line_number] ?? line.quantity;
      if (!isQuantityValid(line, qty)) {
        return false;
      }
    }

    return true;
  };

  // Calculate recalculated values for a line based on edited quantity
  // Mirrors backend logic: discount, tax, total all recalculate when qty changes
  const getLineCalcs = (line: OrderLine) => {
    const originalQty = line.quantity || 0;
    const editedQty = isEditMode ? (editedQuantities[line.line_number] ?? originalQty) : originalQty;
    const unitPrice = line.unit_price ?? 0;
    const discountPercentage = line.discount_percentage ?? 0;

    // Recalculate discount amount
    const discountAmount = (unitPrice * editedQty * discountPercentage) / 100;

    // Line subtotal after discount
    const lineSubtotal = (unitPrice * editedQty) - discountAmount;

    // Derive tax percentage from original line values
    let taxPercentage = 0;
    if ((line.tax_amount ?? 0) > 0 && originalQty > 0) {
      const origSubtotal = (unitPrice * originalQty) - (line.discount_amount ?? 0);
      if (origSubtotal > 0) {
        taxPercentage = ((line.tax_amount ?? 0) / origSubtotal) * 100;
      }
    }

    // Apply same tax percentage to new subtotal
    const taxAmount = (lineSubtotal * taxPercentage) / 100;
    const totalAmount = lineSubtotal + taxAmount;

    return { discountAmount, taxAmount, totalAmount, lineSubtotal };
  };

  // Calculate order totals based on all edited quantities (real-time)
  const getEditedOrderTotals = () => {
    if (!selectedOrder?.order_lines) return { subtotal: 0, tax: 0, total: 0 };

    let subtotal = 0;
    let tax = 0;

    for (const line of selectedOrder.order_lines) {
      const calcs = getLineCalcs(line);
      subtotal += calcs.lineSubtotal;
      tax += calcs.taxAmount;
    }

    return { subtotal, tax, total: subtotal + tax };
  };

  const handleSaveChanges = async () => {
    if (!selectedOrder) return;

    const isSample = isSampleOrder(selectedOrder);

    // MPQ validation only applies to STANDARD orders
    if (!isSample) {
      for (const line of selectedOrder.order_lines) {
        const qty = editedQuantities[line.line_number] ?? line.quantity;
        if (qty === 0) continue; // skip empty/removed lines
        const mpqQty = line.mpq_qty || 0;

        // Check minimum packaging quantity
        if (mpqQty > 0 && qty < mpqQty) {
          Alert.alert('Quantity Validation', `${line.product_name}\nMinimum order quantity is ${mpqQty}`);
          return;
        }

        // Check if quantity is a multiple of packaging quantity
        if (mpqQty > 0 && qty % mpqQty !== 0) {
          const nextValidQty = Math.ceil(qty / mpqQty) * mpqQty;
          Alert.alert('Quantity Validation', `${line.product_name}\nQuantity must be a multiple of ${mpqQty}\nSuggested: ${nextValidQty}`);
          return;
        }
      }
    }

    // Build active lines (qty > 0) for both order types
    const activeLines = selectedOrder.order_lines.filter(
      (line) => (editedQuantities[line.line_number] ?? line.quantity) > 0
    );

    setSavingChanges(true);
    try {
      if (isSample) {
        // ── SAMPLE ORDER: PUT /sales/sample-orders/{id} ──────────────────
        console.log('Saving SAMPLE order changes...', {order_id: selectedOrder.sales_hdr_id, lines: activeLines.length});

        const samplePayload = {
          so_lines: activeLines.map((line, index) => ({
            product_id: line.product_id,
            qty: editedQuantities[line.line_number] ?? line.quantity,
            line_no: index + 1,
            delivery_date: selectedOrder.delivery_date || new Date().toISOString().split('T')[0],
            amount: 0,
            tax_amount: 0,
            discount_amount: 0,
            tax_group_id: 0,
          })),
        };

        const response = await ApiService.put(`/sales/sample-orders/${selectedOrder.sales_hdr_id}`, samplePayload);
        console.log('Sample save response:', response);

        if (response.success) {
          setIsEditMode(false);
          setEditedQuantities({});

          // Rebuild order lines locally (sample endpoint doesn't return order_lines)
          const updatedOrder = {...selectedOrder};
          updatedOrder.order_lines = activeLines.map((line, idx) => ({
            ...line,
            line_number: idx + 1,
            quantity: editedQuantities[line.line_number] ?? line.quantity,
          }));
          // Update totals from response if available
          const respData = response.data || response;
          if (respData.order_total !== undefined) {
            updatedOrder.order_total = respData.order_total;
            updatedOrder.order_tax = respData.order_tax;
            updatedOrder.qty_total = respData.qty_total;
          }

          setSelectedOrder(updatedOrder);
          fetchOrders(1, false).catch(() => {});
          Alert.alert('Success', 'Sample order updated successfully');
        } else {
          const errorMsg = response.data?.message || response.message || 'Failed to update sample order';
          Alert.alert('Error', errorMsg);
        }
        return;
      }

      // ── STANDARD ORDER: PUT /sales/order/{id} ────────────────────────
      const updatedLines = activeLines.map((line) => ({
        line_number: line.line_number,
        product_id: line.product_id,
        quantity: editedQuantities[line.line_number] ?? line.quantity,
        // Include pricing data so backend can INSERT new lines added via Add Products
        unit_price: line.unit_price,
        tax_group_id: line.tax_group_id,
        discount_percentage: line.discount_percentage ?? 0,
        is_new: !line.line_number || line.line_number > (selectedOrder.qty_total ?? 0) ? true : undefined,
      }));

      console.log('Saving STANDARD order changes...', {order_id: selectedOrder.sales_hdr_id, lines: updatedLines.length});

      const response = await ApiService.put(`/sales/order/${selectedOrder.sales_hdr_id}`, {
        order_lines: updatedLines,
        remarks: editedRemarks.trim(),
      });

      console.log('Save response:', response);

      if (response.success) {
        console.log('Order saved successfully');
        
        // Exit edit mode first
        setIsEditMode(false);
        setEditedQuantities({});
        
        // Build updated order from save response (includes fresh free_qty, tax_amount, line_total)
        const updatedOrder = {...selectedOrder};
        
        // Use updated lines from backend response (has correct free_qty, tax, totals)
        if (response.data?.order_lines && Array.isArray(response.data.order_lines) && response.data.order_lines.length > 0) {
          updatedOrder.order_lines = response.data.order_lines;
          console.log('Using fresh order lines from save response');
        }
        
        // Use totals from the save response
        if (response.data?.order_total !== undefined) {
          updatedOrder.order_total = response.data.order_total;
          updatedOrder.order_tax = response.data.order_tax;
          updatedOrder.order_sub_total = response.data.order_sub_total;
          updatedOrder.qty_total = response.data.qty_total;
        }
        
        setSelectedOrder(updatedOrder);
        
        // Reload the order list in background (non-blocking)
        fetchOrders(1, false).catch(() => {});
        
        Alert.alert('Success', 'Order quantities updated successfully');
      } else {
        // Handle backend validation errors
        const errorData = response.data || {};
        const errorMsg = errorData.message || response.message || 'Failed to update order';
        console.error('Backend validation error:', errorMsg);
        Alert.alert('Error', errorMsg);
      }
    } catch (error: any) {
      console.error('Save changes error:', error);
      
      // Handle AbortError specifically (timeout)
      if (error.name === 'AbortError' || error.message === 'Aborted') {
        Alert.alert(
          'Request Timeout', 
          'The server is taking too long to respond. Please check your connection and try again.'
        );
        return;
      }
      
      // Parse error response
      const errorData = error?.response?.data || error?.data || {};
      const errorMsg = errorData.message || error.message || 'Failed to update order';
      Alert.alert('Error', errorMsg);
    } finally {
      setSavingChanges(false);
    }
  };

  // Helper: is the given order a SAMPLE type
  const isSampleOrder = (order?: SalesOrder | OrderDetail | null) =>
    (order?.order_type || '').toUpperCase().includes('SAMPLE');

  const handleOpenAddProductModal = async () => {
    setShowAddProductModal(true);
    setAddProductSearch('');
    setSelectedAddProductIds(new Set());

    // Already loaded – skip re-fetch
    if (addProductList.length > 0) return;

    setAddProductLoading(true);
    try {
      if (isSampleOrder(selectedOrder)) {
        const response = await ApiService.get('/sales/sample-products') as any;
        const prods = response.data?.products || response.products || [];
        setAddProductList(prods);
      } else {
        const customerId = selectedOrder?.customer_id;
        if (!customerId) {
          Alert.alert('Error', 'Customer info not available');
          setShowAddProductModal(false);
          return;
        }
        const response = await ApiService.get(`/sales/customer/${customerId}`) as any;
        const prods = response.products || response.data?.products || [];
        const custData = response.customer || response.data?.customer;
        if (custData?.pricelist_id) setAddProductPricelistId(custData.pricelist_id);
        if (custData?.customer_site_id) setAddProductSiteId(custData.customer_site_id);
        setAddProductList(prods);
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load products');
    } finally {
      setAddProductLoading(false);
    }
  };

  const handleToggleAddProduct = (productId: number) => {
    const next = new Set(selectedAddProductIds);
    if (next.has(productId)) next.delete(productId);
    else next.add(productId);
    setSelectedAddProductIds(next);
  };

  const handleConfirmAddProducts = async () => {
    if (!selectedOrder || selectedAddProductIds.size === 0) return;

    const existingLines = selectedOrder.order_lines || [];
    const existingProductIds = new Set(existingLines.map((l) => l.product_id));
    let maxLineNum = existingLines.length > 0
      ? Math.max(...existingLines.map((l) => l.line_number))
      : 0;

    const newLines: OrderLine[] = [...existingLines];
    const newQtyMap: {[lineNumber: number]: number} = {...editedQuantities};

    if (isSampleOrder(selectedOrder)) {
      selectedAddProductIds.forEach((pid) => {
        if (existingProductIds.has(pid)) return;
        const prod = addProductList.find((p) => p.product_id === pid);
        if (!prod) return;
        maxLineNum += 1;
        newLines.push({
          line_number: maxLineNum,
          product_id: prod.product_id,
          product_code: prod.product_code,
          product_name: prod.concatenated_product,
          quantity: 1,
          unit_price: 0,
          total_amount: 0,
          tax_amount: 0,
          discount_percentage: 0,
          discount_amount: 0,
          mpq_qty: 0,
        });
        newQtyMap[maxLineNum] = 1;
      });
      setSelectedOrder({...selectedOrder, order_lines: newLines});
      setEditedQuantities(newQtyMap);
      setShowAddProductModal(false);
      setSelectedAddProductIds(new Set());
      setAddProductList([]);
    } else {
      // Standard order – fetch pricing per product
      setAddProductLoading(true);
      try {
        for (const pid of Array.from(selectedAddProductIds)) {
          if (existingProductIds.has(pid)) continue;
          const prod = addProductList.find((p) => p.product_id === pid);
          if (!prod) continue;
          try {
            const priceRes = await ApiService.get(`/sales/product/${pid}`, {
              headers: {
                pricelistid: String(addProductPricelistId || ''),
                customersiteid: String(addProductSiteId || ''),
              },
            }) as any;
            if (priceRes.success && priceRes.data?.pricelist_tbl?.length > 0) {
              const pd = priceRes.data.pricelist_tbl[0];
              maxLineNum += 1;
              newLines.push({
                line_number: maxLineNum,
                product_id: pid,
                product_code: prod.product_code,
                product_name: prod.concatenated_product,
                quantity: 1,
                unit_price: pd.unit_price || 0,
                total_amount: pd.unit_price || 0,
                tax_amount: 0,
                tax_group_id: pd.tax_group_id || 0,
                discount_percentage: pd.discount_percentage || 0,
                discount_amount: 0,
                mpq_qty: pd.mpq_qty || 0,
              });
              newQtyMap[maxLineNum] = 1;
            }
          } catch {
            // skip product on price-fetch failure
          }
        }
        setSelectedOrder({...selectedOrder, order_lines: newLines});
        setEditedQuantities(newQtyMap);
        setShowAddProductModal(false);
        setSelectedAddProductIds(new Set());
        setAddProductList([]);
      } finally {
        setAddProductLoading(false);
      }
    }
  };

  const getStatusColor = (status: string | undefined) => {
    if (!status) return colors.gray;
    const upperStatus = status.toUpperCase().trim();
    switch (upperStatus) {
      case 'INITIATED':
      case 'DRAFT':
        return colors.warning;
      case 'APPROVED':
        return colors.success;
      case 'REJECTED':
        return colors.danger;
      default:
        return colors.gray;
    }
  };

  const renderOrderCard = ({item}: {item: SalesOrder}) => (
    <Block flex={0} marginBottom={sizes.sm}>
      {/* Card */}
      <Pressable
        onPress={() => handleOrderPress(item)}
        style={{
          backgroundColor: colors.card,
          borderRadius: sizes.cardRadius,
          padding: sizes.sm,
          borderLeftWidth: 4,
          borderLeftColor: getStatusColor(item.order_status),
        }}>
        <Block flex={0} row justify="space-between" align="center" marginBottom={sizes.xs}>
          <Text h5 semibold>
            {item.sales_order_no}
          </Text>
          <Block
            flex={0}
            padding={sizes.xs}
            radius={sizes.cardRadius}
            style={{backgroundColor: String(getStatusColor(item.order_status)) + '20'}}>
            <Text size={12} semibold style={{color: getStatusColor(item.order_status)}}>
              {item.order_type}
            </Text>
          </Block>
        </Block>

        {item.customer_name && (
          <Block flex={0} marginBottom={sizes.xs}>
            <Text semibold>{item.customer_name}</Text>
            {item.customer_number && (
              <Text size={12} gray>
                {item.customer_number}
              </Text>
            )}
          </Block>
        )}

        <Block flex={0} row justify="space-between" marginBottom={sizes.xs}>
          <Block flex={0}>
            <Text size={12} gray>
              Order Date
            </Text>
            <Text size={13}>
              {formatDateDisplay(item.sales_order_date)}
            </Text>
          </Block>
          {item.delivery_date && (
            <Block flex={0}>
              <Text size={12} gray>
                Delivery Date
              </Text>
              <Text size={13}>
                {formatDateDisplay(item.delivery_date)}
              </Text>
            </Block>
          )}
        </Block>

        <Block flex={0} row justify="space-between">
          <Block flex={1}>
            <Text size={12} gray>
              Created: {new Date(item.created_at || item.sales_order_date).toLocaleString()}
            </Text>
          </Block>
          {item.order_total !== null && (
            <Block flex={0}>
              <Text semibold primary>
                ₹{parseFloat(item.order_total.toString()).toFixed(2)}
              </Text>
            </Block>
          )}
        </Block>

        {item.created_by_name && (
          <Text size={12} gray marginTop={sizes.xs}>
            Created by: {item.created_by_name}
          </Text>
        )}
      </Pressable>

      {/* Action Button - View Details */}
      <Block flex={0} row paddingHorizontal={sizes.sm} marginTop={sizes.xs}>
        <Button
          flex={1}
          gradient={gradients.primary}
          onPress={() => handleOrderPress(item)}>
          <Text white semibold size={12}>
            VIEW DETAILS
          </Text>
        </Button>
      </Block>
    </Block>
  );

  const renderOrderDetail = () => {
    if (!showOrderDetail || !selectedOrder) {
      return null;
    }

    return (
      <Modal
        visible={showOrderDetail}
        animationType="slide"
        transparent
        onRequestClose={() => setShowOrderDetail(false)}
      >
        <Block flex={1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <Block
            flex={1}
            style={{
              backgroundColor: colors.card,
              marginTop: 50,
              borderTopLeftRadius: sizes.cardRadius * 2,
              borderTopRightRadius: sizes.cardRadius * 2,
            }}
          >
            {/* Header */}
            <Block
              flex={0}
              row
              justify="space-between"
              align="center"
              padding={sizes.sm}
              style={{
                borderBottomWidth: 1,
                borderBottomColor: `${String(colors.gray)}30`,
              }}
            >
              <Block flex={0} row align="center">
                <Text h5 semibold>
                  Order Details
                </Text>
                {isEditMode && (
                  <Block
                    flex={0}
                    padding={sizes.xs}
                    radius={sizes.cardRadius}
                    marginLeft={sizes.sm}
                    style={{ backgroundColor: String(colors.warning) + '20' }}
                  >
                    <Text size={11} semibold style={{ color: colors.warning }}>
                      EDITING
                    </Text>
                  </Block>
                )}
              </Block>

              <Pressable onPress={() => setShowOrderDetail(false)} disabled={processingApproval || savingChanges}>
                <Ionicons name="close" size={28} color={colors.text} />
              </Pressable>
            </Block>

            {loading ? (
              <Block flex={1} align="center" justify="center">
                <ActivityIndicator size="large" color={colors.primary} />
              </Block>
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ padding: sizes.sm }}
              >
                {/* Order Info */}
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  style={{ backgroundColor: colors.background, marginBottom: sizes.sm }}
                >
                  <Text h5 semibold marginBottom={sizes.s}>
                    {String(selectedOrder.sales_order_no)}
                  </Text>

                  <Block row marginBottom={sizes.xs}>
                    <Text gray style={{ flex: 1 }}>
                      Status:
                    </Text>
                    <Text
                      semibold
                      style={{ flex: 2, color: getStatusColor(selectedOrder.order_status) }}
                    >
                      {String(selectedOrder.order_type ?? 'N/A')}
                    </Text>
                  </Block>

                  {selectedOrder.customer_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{ flex: 1 }}>
                        Customer:
                      </Text>
                      <Text semibold style={{ flex: 2 }}>
                        {String(selectedOrder.customer_name)}
                      </Text>
                    </Block>
                  )}

                  {selectedOrder.customer_number && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{ flex: 1 }}>
                        Customer No:
                      </Text>
                      <Text semibold style={{ flex: 2 }}>
                        {String(selectedOrder.customer_number)}
                      </Text>
                    </Block>
                  )}

                  <Block row marginBottom={sizes.xs}>
                    <Text gray style={{ flex: 1 }}>
                      Order Date:
                    </Text>
                    <Text semibold style={{ flex: 2 }}>
                      {selectedOrder.sales_order_date
                        ? formatDateDisplay(selectedOrder.sales_order_date)
                        : 'N/A'}
                    </Text>
                  </Block>

                  {selectedOrder.delivery_date && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{ flex: 1 }}>
                        Delivery Date:
                      </Text>
                      <Text semibold style={{ flex: 2 }}>
                        {formatDateDisplay(selectedOrder.delivery_date)}
                      </Text>
                    </Block>
                  )}

                  {selectedOrder.created_by_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{ flex: 1 }}>
                        Created By:
                      </Text>
                      <Text semibold style={{ flex: 2 }}>
                        {String(selectedOrder.created_by_name)}
                      </Text>
                    </Block>
                  )}

                  {selectedOrder.pricelist_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{ flex: 1 }}>
                        Price List:
                      </Text>
                      <Text semibold style={{ flex: 2 }}>
                        {String(selectedOrder.pricelist_name)}
                      </Text>
                    </Block>
                  )}

                  {/* Remarks - editable in edit mode, read-only otherwise (not for SAMPLE orders) */}
                  {isEditMode && selectedOrder.order_status?.toUpperCase().trim() === 'DRAFT' && !isSampleOrder(selectedOrder) ? (
                    <Block flex={0} marginTop={sizes.xs}>
                      <Text gray marginBottom={sizes.xs}>
                        Remarks:
                      </Text>
                      <Input
                        multiline
                        numberOfLines={3}
                        placeholder="Add remarks or notes..."
                        value={editedRemarks}
                        onChangeText={setEditedRemarks}
                        style={{
                          borderWidth: 1,
                          borderColor: colors.primary,
                          borderRadius: sizes.inputRadius,
                          padding: 8,
                          minHeight: 60,
                          textAlignVertical: 'top',
                          backgroundColor: colors.card,
                        }}
                      />
                    </Block>
                  ) : selectedOrder.remarks ? (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{ flex: 1 }}>
                        Remarks:
                      </Text>
                      <Text style={{ flex: 2 }}>
                        {String(selectedOrder.remarks)}
                      </Text>
                    </Block>
                  ) : null}
                </Block>

                {/* Order Items */}
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  style={{ backgroundColor: colors.background, marginBottom: sizes.sm }}
                >
                  <Block flex={0} row justify="space-between" align="center" marginBottom={sizes.sm}>
                    <Text h5 semibold>
                      Order Items
                    </Text>
                    {isEditMode && selectedOrder.order_status?.toUpperCase().trim() === 'DRAFT' && (
                      <Pressable
                        onPress={handleOpenAddProductModal}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          backgroundColor: String(colors.primary) + '15',
                          borderRadius: sizes.cardRadius,
                          paddingHorizontal: sizes.sm,
                          paddingVertical: sizes.xs,
                        }}
                      >
                        <Ionicons name="add-circle-outline" size={16} color={colors.primary} style={{marginRight: 4}} />
                        <Text size={12} semibold style={{color: colors.primary}}>
                          ADD PRODUCTS
                        </Text>
                      </Pressable>
                    )}
                  </Block>

                  {Array.isArray(selectedOrder.order_lines) &&
                  selectedOrder.order_lines.length > 0 ? (
                    selectedOrder.order_lines.map((line: OrderLine, index: number) => (
                      <Block
                        key={index}
                        padding={sizes.sm}
                        marginBottom={sizes.xs}
                        radius={sizes.cardRadius}
                        style={{
                          backgroundColor: colors.card,
                          borderLeftWidth: 3,
                          borderLeftColor: colors.primary,
                        }}
                      >
                        {/* Product name + total */}
                        <Block row justify="space-between" marginBottom={sizes.xs}>
                          <Text semibold style={{ flex: 1 }}>
                            {String(line.product_name ?? 'Unknown Product')}
                          </Text>
                          <Text semibold primary>
                            ₹{isEditMode
                              ? getLineCalcs(line).totalAmount.toFixed(2)
                              : Number(line.total_amount ?? 0).toFixed(2)}
                          </Text>
                        </Block>

                        {/* Code / UOM */}
                        {line.product_code && (
                          <Text size={11} gray marginBottom={sizes.xs}>
                            Code: {String(line.product_code)}
                          </Text>
                        )}

                        {/* {line.uom_code && (
                          <Text size={11} gray marginBottom={sizes.xs}>
                            UOM: {String(line.uom_code)}
                          </Text>
                        )} */}

                        {/* Qty */}
                        <Block row justify="space-between" marginBottom={sizes.xs} align="center">
                          {isEditMode && selectedOrder.order_status?.toUpperCase().trim() === 'DRAFT' ? (
                            <Block flex={0}>
                              <Block row align="center">
                                <Text size={12} marginRight={sizes.xs}>
                                  Qty:
                                </Text>
                                <Input
                                  style={{
                                    width: 80,
                                    height: 35,
                                    paddingHorizontal: sizes.xs,
                                    backgroundColor: colors.card,
                                    borderWidth: 1,
                                    borderColor: (isSampleOrder(selectedOrder) || isQuantityValid(line, editedQuantities[line.line_number] ?? line.quantity))
                                      ? colors.primary
                                      : colors.danger,
                                  }}
                                  keyboardType="numeric"
                                  value={String(editedQuantities[line.line_number] ?? line.quantity)}
                                  onChangeText={(value) => handleQuantityChange(line.line_number, value)}
                                />
                              </Block>
                              {(() => {
                                const qty = editedQuantities[line.line_number] ?? line.quantity;
                                const errorMsg = getQuantityError(line, qty);
                                
                                if (errorMsg && !isSampleOrder(selectedOrder)) {
                                  return (
                                    <Text size={10} danger marginTop={2}>
                                      {errorMsg}
                                    </Text>
                                  );
                                }
                                
                                if (line.mpq_qty && line.mpq_qty > 0 && !isSampleOrder(selectedOrder)) {
                                  return (
                                    <Text size={10} gray marginTop={2}>
                                      Min: {line.mpq_qty} (multiples only)
                                    </Text>
                                  );
                                }
                                
                                return null;
                              })()}
                            </Block>
                          ) : (
                            <Text size={12}>
                              Qty: {Number(line.quantity ?? 0)}
                            </Text>
                          )}
                          <Text size={12}>
                            @ ₹{Number(line.unit_price ?? 0).toFixed(2)}
                          </Text>
                        </Block>

                        {Number(line.free_qty) > 0 && !(isEditMode && selectedOrder?.order_type?.toUpperCase().includes('SAMPLE')) && (
                          <Block flex={0} marginBottom={sizes.xs}>
                            <Text size={12} primary>
                              Free Qty: {Number(line.free_qty)}
                              {isEditMode && (editedQuantities[line.line_number] ?? line.quantity) !== line.quantity
                                ? ' (updates after save)'
                                : ''}
                            </Text>
                          </Block>
                        )}

                        {(line.discount_percentage != null ||
                          line.discount_amount != null) && (
                          <Block row justify="space-between" marginBottom={sizes.xs}>
                            <Text size={11} gray>
                              Discount:
                            </Text>
                            <Text size={12}>
                              {line.discount_percentage != null && Number(line.discount_percentage) > 0
                                ? `${Number(line.discount_percentage)}% (₹${isEditMode
                                    ? getLineCalcs(line).discountAmount.toFixed(2)
                                    : Number(line.discount_amount ?? 0).toFixed(2)})`
                                : `₹${isEditMode
                                    ? getLineCalcs(line).discountAmount.toFixed(2)
                                    : Number(line.discount_amount ?? 0).toFixed(2)}`}
                            </Text>
                          </Block>
                        )}

                        {(isEditMode ? getLineCalcs(line).taxAmount > 0 : Number(line.tax_amount) > 0) && (
                          <Block row justify="space-between">
                            <Text size={11} gray>
                              Tax:{line.tax_group_name ? ` ${line.tax_group_name}` : ''}
                            </Text>
                            <Text size={12} primary>
                              ₹{isEditMode
                                ? getLineCalcs(line).taxAmount.toFixed(2)
                                : Number(line.tax_amount).toFixed(2)}
                            </Text>
                          </Block>
                        )}
                      </Block>
                    ))
                  ) : (
                    <Text gray align="center">
                      No items in this order
                    </Text>
                  )}
                </Block>

                {/* Order Summary */}
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  style={{ backgroundColor: colors.background, marginBottom: sizes.sm }}
                >
                  <Text h5 semibold marginBottom={sizes.sm}>
                    Order Summary
                  </Text>

                  {(() => {
                    const totals = isEditMode
                      ? getEditedOrderTotals()
                      : {
                          subtotal: (selectedOrder.order_sub_total && selectedOrder.order_sub_total > 0)
                            ? selectedOrder.order_sub_total
                            : (selectedOrder.order_total ?? 0) - (selectedOrder.order_tax ?? 0),
                          tax: selectedOrder.order_tax ?? 0,
                          total: selectedOrder.order_total ?? 0,
                        };
                    return (
                      <>
                        <Block row justify="space-between" marginBottom={sizes.xs}>
                          <Text gray>Subtotal:</Text>
                          <Text semibold>
                            ₹{Number(totals.subtotal).toFixed(2)}
                          </Text>
                        </Block>

                        <Block row justify="space-between" marginBottom={sizes.xs}>
                          <Text gray>Tax:</Text>
                          <Text semibold>
                            ₹{Number(totals.tax).toFixed(2)}
                          </Text>
                        </Block>

                        <Block
                          row
                          justify="space-between"
                          marginTop={sizes.sm}
                          style={{
                            borderTopWidth: 1,
                            borderTopColor: `${String(colors.gray)}30`,
                            paddingTop: sizes.xs,
                          }}
                        >
                          <Text h5 semibold>
                            Total:
                          </Text>
                          <Text h5 semibold primary>
                            ₹{Number(totals.total).toFixed(2)}
                          </Text>
                        </Block>
                      </>
                    );
                  })()}
                </Block>

                <Block height={sizes.xxl} />
              </ScrollView>
            )}

            {/* Action Buttons - Fixed at Bottom */}
            <Block
              flex={0}
              padding={sizes.sm}
              marginBottom={sizes.navBar}
              style={{
                backgroundColor: colors.card,
                borderTopWidth: 1,
                borderTopColor: `${String(colors.gray)}20`,
              }}
            >
              {isEditMode ? (
                // Edit Mode Buttons
                <Block flex={0} row justify="space-between">
                  <Button
                    flex={1}
                    gradient={gradients.secondary}
                    onPress={handleEditToggle}
                    disabled={savingChanges}
                    marginRight={sizes.xs}
                  >
                    <Text white semibold size={13}>
                      CANCEL
                    </Text>
                  </Button>
                  <Button
                    flex={1}
                    gradient={gradients.primary}
                    onPress={handleSaveChanges}
                    disabled={savingChanges || !areAllQuantitiesValid()}
                    marginLeft={sizes.xs}
                  >
                    <Text white semibold size={13}>
                      {savingChanges ? 'SAVING...' : 'SAVE CHANGES'}
                    </Text>
                  </Button>
                </Block>
              ) : (
                // Normal Mode Buttons
                <>
                  {selectedOrder?.order_status?.toUpperCase().trim() === 'DRAFT' && (
                    <Block flex={0} marginBottom={sizes.sm}>
                      <Button
                        gradient={gradients.primary}
                        onPress={handleEditToggle}
                        disabled={processingApproval}
                      >
                        <Block row align="center" justify="center">
                          <Ionicons name="pencil" size={16} color="white" style={{ marginRight: 8 }} />
                          <Text white semibold size={13}>
                            EDIT QUANTITIES
                          </Text>
                        </Block>
                      </Button>
                    </Block>
                  )}
                  <Block flex={0} row justify="space-between">
                    <Button
                      flex={1}
                      gradient={gradients.danger}
                      onPress={() => {
                        if (selectedOrder) handleApprove(selectedOrder, 'reject');
                      }}
                      disabled={processingApproval}
                      marginRight={sizes.xs}
                    >
                      <Text white semibold size={13}>
                        {processingApproval ? 'Processing...' : 'REJECT'}
                      </Text>
                    </Button>
                    <Button
                      flex={1}
                      gradient={gradients.success}
                      onPress={() => {
                        if (selectedOrder) handleApprove(selectedOrder, 'approve');
                      }}
                      disabled={processingApproval}
                      marginLeft={sizes.xs}
                    >
                      <Text white semibold size={13}>
                        {processingApproval ? 'Processing...' : 'APPROVE'}
                      </Text>
                    </Button>
                  </Block>
                </>
              )}
            </Block>
          </Block>
        </Block>
      </Modal>
    );
  };

  return (
    <Block safe marginTop={sizes.md}>
      <Block
        paddingHorizontal={sizes.s}
        style={{flex: 1, paddingBottom: sizes.xxl}}>
        {/* Header */}
        <Block flex={0} marginBottom={sizes.sm}>
          <Text h4 semibold>
            Sales Order Approval
          </Text>
          <Text gray marginTop={sizes.xs}>
            Review and approve pending sales orders
          </Text>
        </Block>

        {/* Loading State */}
        {loading && !refreshing ? (
          <Block flex={0} align="center" marginTop={sizes.xl}>
            <ActivityIndicator size="large" color={colors.primary} />
          </Block>
        ) : orders.length === 0 ? (
          <Block flex={0} align="center" marginTop={sizes.xl}>
            <Ionicons name="document-text-outline" size={64} color={colors.gray} />
            <Text gray marginTop={sizes.sm}>
              No pending orders
            </Text>
          </Block>
        ) : (
          <FlatList
            data={orders}
            keyExtractor={(item) => item.sales_hdr_id.toString()}
            renderItem={renderOrderCard}
            onEndReached={() => {
              // Prevent automatic onEndReached triggers; require momentum
              if (!salesOnEndReachedDuringMomentum.current) return;
              if (hasMore && !loadingMore) {
                setLoadingMore(true);
                const nextPage = page + 1;
                fetchOrders(nextPage, true).then(() => setPage(nextPage)).finally(() => setLoadingMore(false));
              }
              salesOnEndReachedDuringMomentum.current = false;
            }}
            onEndReachedThreshold={0.5}
            onMomentumScrollBegin={() => { salesOnEndReachedDuringMomentum.current = true; }}
            ListFooterComponent={loadingMore ? <ActivityIndicator size="small" color={colors.primary} /> : null}
            refreshing={refreshing}
            onRefresh={onRefresh}
          />
        )}
      </Block>

      {/* Order Detail Modal */}
      {renderOrderDetail()}

      {/* Add Products Modal (during edit mode) */}
      <Modal
        visible={showAddProductModal}
        animationType="slide"
        transparent
        onRequestClose={() => {
          setShowAddProductModal(false);
          setSelectedAddProductIds(new Set());
        }}
      >
        <Block flex={1} style={{backgroundColor: 'rgba(0,0,0,0.5)'}} justify="flex-end">
          <Block
            flex={0.85}
            style={{
              backgroundColor: colors.card,
              borderTopLeftRadius: sizes.cardRadius * 2,
              borderTopRightRadius: sizes.cardRadius * 2,
            }}
          >
            {/* Modal Header */}
            <Block
              flex={0}
              row
              justify="space-between"
              align="center"
              padding={sizes.sm}
              style={{borderBottomWidth: 1, borderBottomColor: `${String(colors.gray)}30`}}
            >
              <Block flex={0}>
                <Text h5 semibold>
                  {isSampleOrder(selectedOrder) ? 'Add Sample Products' : 'Add Products'}
                </Text>
                {selectedAddProductIds.size > 0 && (
                  <Text size={12} gray marginTop={2}>
                    {selectedAddProductIds.size} selected
                  </Text>
                )}
              </Block>
              <Pressable
                onPress={() => {
                  setShowAddProductModal(false);
                  setSelectedAddProductIds(new Set());
                }}
              >
                <Ionicons name="close" size={26} color={colors.text} />
              </Pressable>
            </Block>

            {/* Search */}
            <Block flex={0} padding={sizes.sm} paddingBottom={0}>
              <Input
                placeholder="Search product..."
                value={addProductSearch}
                onChangeText={setAddProductSearch}
                style={{minHeight: 42, paddingHorizontal: sizes.s}}
              />
            </Block>

            {addProductLoading ? (
              <Block flex={1} align="center" justify="center">
                <ActivityIndicator size="large" color={colors.primary} />
                <Text gray marginTop={sizes.sm}>
                  {isSampleOrder(selectedOrder) ? 'Loading products...' : 'Loading & fetching pricing...'}
                </Text>
              </Block>
            ) : (
              <FlatList
                data={addProductList.filter((p) => {
                  const q = addProductSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    (p.concatenated_product || '').toLowerCase().includes(q) ||
                    (p.product_code || '').toLowerCase().includes(q)
                  );
                })}
                keyExtractor={(item) => item.product_id.toString()}
                showsVerticalScrollIndicator
                keyboardShouldPersistTaps="handled"
                initialNumToRender={20}
                contentContainerStyle={{padding: sizes.sm}}
                ListEmptyComponent={
                  <Block flex={0} align="center" justify="center" marginTop={sizes.xxl}>
                    <Ionicons name="search-outline" size={48} color={colors.gray} />
                    <Text gray marginTop={sizes.sm}>
                      No products found
                    </Text>
                  </Block>
                }
                renderItem={({item}) => {
                  const alreadyInOrder = selectedOrder?.order_lines?.some((l) => l.product_id === item.product_id);
                  const isSelected = selectedAddProductIds.has(item.product_id);
                  return (
                    <Pressable
                      onPress={() => {
                        if (alreadyInOrder) return;
                        handleToggleAddProduct(item.product_id);
                      }}
                      style={{
                        padding: sizes.sm,
                        marginBottom: sizes.xs,
                        borderRadius: sizes.cardRadius,
                        borderWidth: 1,
                        borderColor: alreadyInOrder
                          ? `${String(colors.gray)}40`
                          : isSelected
                          ? colors.primary
                          : `${String(colors.gray)}30`,
                        backgroundColor: alreadyInOrder
                          ? `${String(colors.gray)}10`
                          : isSelected
                          ? String(colors.primary) + '15'
                          : colors.card,
                        opacity: alreadyInOrder ? 0.5 : 1,
                      }}
                    >
                      <Block flex={0} row justify="space-between" align="center">
                        <Block flex={1}>
                          <Text
                            size={13}
                            semibold={isSelected}
                            style={isSelected ? {color: colors.primary} : undefined}
                          >
                            {item.concatenated_product}
                          </Text>
                          <Text size={11} gray marginTop={2}>
                            {item.product_code}
                            {item.uom_code ? `  •  ${item.uom_code}` : ''}
                          </Text>
                        </Block>
                        {alreadyInOrder ? (
                          <Text size={11} gray>In order</Text>
                        ) : isSelected ? (
                          <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                        ) : (
                          <Ionicons name="add-circle-outline" size={20} color={colors.gray} />
                        )}
                      </Block>
                    </Pressable>
                  );
                }}
              />
            )}

            {/* Confirm Button */}
            {!addProductLoading && (
              <Block
                flex={0}
                padding={sizes.sm}
                style={{borderTopWidth: 1, borderTopColor: `${String(colors.gray)}20`}}
              >
                <Button
                  gradient={gradients.primary}
                  onPress={handleConfirmAddProducts}
                  disabled={selectedAddProductIds.size === 0}
                >
                  <Text white semibold size={13}>
                    {selectedAddProductIds.size === 0
                      ? 'SELECT PRODUCTS TO ADD'
                      : `ADD ${selectedAddProductIds.size} PRODUCT${selectedAddProductIds.size > 1 ? 'S' : ''}`}
                  </Text>
                </Button>
              </Block>
            )}
          </Block>
        </Block>
      </Modal>
    </Block>
  );
};

export default SalesApproval;
