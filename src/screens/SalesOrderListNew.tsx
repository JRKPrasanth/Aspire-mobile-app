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
  TextInput,
} from 'react-native';
import {useNavigation, useFocusEffect} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {useTheme, useTranslation} from '../hooks';
import {Block, Button, Input, Text} from '../components';
import ApiService from '../services/api';
import {formatDateDisplay} from '../config/dateUtils';
import DateTimePicker from '@react-native-community/datetimepicker';

interface SalesOrder {
  sales_hdr_id: number;
  order_number: string;
  customer_name: string;
  customer_id: number;
  order_date: string;
  delivery_date: string | null;
  order_total: number;
  order_quantity: number;
  order_status: string;
  order_type?: string;
  created_by_name: string;
}

interface OrderLine {
  line_number: number;  // Backend sends line_number
  product_id: number;
  product_code: string;
  product_name: string;
  quantity: number;      // Backend sends quantity
  unit_price: number;
  total_amount: number;  // Backend sends total_amount
  uom_code?: string;
  discount_percentage?: number;
  discount_amount?: number;
  tax_percentage?: number;
  tax_amount?: number;
  free_qty?: number;
}

interface OrderDetail {
  sales_hdr_id: number;
  sales_order_no: string;
  sales_order_date: string;
  delivery_date: string | null;
  order_status: string;
  order_total: number;
  order_tax: number;
  order_sub_total: number | null;
  qty_total: number;
  customer_id: number;
  customer_name: string;
  customer_number: string;
  pricelist_name?: string;
  created_by: number;
  created_at: string;
  created_by_name: string;
  order_lines: OrderLine[];
}

const SalesOrderListNew = () => {
  const {t} = useTranslation();
  const {colors, sizes, gradients} = useTheme();
  const navigation = useNavigation();

  // States
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderDetail | null>(null);
  const [showOrderDetail, setShowOrderDetail] = useState(false);
  const [pagination, setPagination] = useState({
    current_page: 1,
    per_page: 20,
    total: 0,
    last_page: 1,
    has_more: false,
  });
  const [statusSummary, setStatusSummary] = useState({
    total: 0,
    initiated: 0,
    approved: 0,
    rejected: 0,
    draft: 0,
    completed: 0,
    pending: 0,
  });

  // Search and Filter states
  const [searchText, setSearchText] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [filters, setFilters] = useState({
    order_status: '',
    order_type: '',
    from_date: '',
    to_date: '',
    month: '',
    year: '',
    sort_by: 'created_at',
    sort_order: 'desc',
  });

  // Date picker states
  const [showFromDatePicker, setShowFromDatePicker] = useState(false);
  const [showToDatePicker, setShowToDatePicker] = useState(false);
  const [tempFromDate, setTempFromDate] = useState<Date>(new Date());
  const [tempToDate, setTempToDate] = useState<Date>(new Date());

  const orderOnEndReachedDuringMomentum = React.useRef(false);

  // Fetch orders on mount and when screen is focused
  useFocusEffect(
    useCallback(() => {
      fetchOrders(1, false);
    }, [searchText, filters])
  );

  const fetchOrders = async (page: number = 1, append: boolean = false) => {
    if (page === 1) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }

    try {
      console.log(`[SalesOrderList] Fetching page ${page}...`);

      // Build query parameters
      const params: any = {
        page,
        per_page: 20,
      };

      // Add search if present
      if (searchText.trim()) {
        params.search = searchText.trim();
      }

      // Add filters if present
      if (filters.order_status) params.order_status = filters.order_status;
      if (filters.order_type) params.order_type = filters.order_type;
      if (filters.from_date) params.from_date = filters.from_date;
      if (filters.to_date) params.to_date = filters.to_date;
      if (filters.month) params.month = filters.month;
      if (filters.year) params.year = filters.year;
      if (filters.sort_by) params.sort_by = filters.sort_by;
      if (filters.sort_order) params.sort_order = filters.sort_order;

      const queryString = Object.keys(params)
        .map((key) => `${key}=${encodeURIComponent(params[key])}`)
        .join('&');

      const response = await ApiService.get(`/sales/orders/all?${queryString}`);

      console.log('[SalesOrderList] Response:', JSON.stringify(response, null, 2));

      if (response.success && response.data) {
        const newOrders = response.data.orders || [];
        const paginationData = response.data.pagination || {
          current_page: page,
          per_page: 20,
          total: newOrders.length,
          last_page: 1,
          has_more: false,
        };
        const summary = response.data.summary || {};

        console.log('[SalesOrderList] Found orders:', newOrders.length);

        if (Array.isArray(newOrders)) {
          setOrders(append ? [...orders, ...newOrders] : newOrders);
          setPagination(paginationData);
          if (summary) {
            setStatusSummary(summary);
          }
        } else {
          if (!append) {
            setOrders([]);
          }
        }
      } else {
        console.error('[SalesOrderList] API call failed:', response.error || response.message);
        if (page === 1) {
          Alert.alert('Error', response.error || response.message || 'Failed to load orders');
        }
      }
    } catch (error: any) {
      console.error('[SalesOrderList] Exception:', error);
      if (page === 1) {
        Alert.alert('Error', error.message || 'Failed to load orders');
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    setOrders([]);
    setPagination({current_page: 1, per_page: 20, total: 0, last_page: 1, has_more: false});
    fetchOrders(1, false);
  };

  const loadMoreOrders = () => {
    if (orderOnEndReachedDuringMomentum.current) {
      return;
    }

    const shouldLoadMore =
      pagination.has_more !== undefined
        ? pagination.has_more
        : pagination.current_page < pagination.last_page;

    if (loadingMore || loading || !shouldLoadMore) {
      return;
    }

    const nextPage = pagination.current_page + 1;
    console.log('[SalesOrderList] Loading more orders, page:', nextPage);
    fetchOrders(nextPage, true);
  };

  const renderFooter = () => {
    if (!loadingMore) return null;

    return (
      <Block flex={0} align="center" padding={sizes.sm}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text size={12} gray marginTop={sizes.xs}>
          Loading more orders...
        </Text>
      </Block>
    );
  };

  const handleOrderPress = async (order: SalesOrder) => {
    setLoading(true);
    try {
      const response = await ApiService.get(`/sales/orders/${order.sales_hdr_id}`);

      if (!response.success) {
        Alert.alert('Error', 'Failed to load order details');
        return;
      }

      const orderData = response.data?.order;
      const orderLines = Array.isArray(response.data?.order_lines) ? response.data.order_lines : [];

      if (!orderData) {
        Alert.alert('Error', 'No order data found');
        return;
      }

      const orderDetail: OrderDetail = {
        sales_hdr_id: orderData?.sales_hdr_id || 0,
        sales_order_no: orderData?.sales_order_no || '',
        sales_order_date: orderData?.sales_order_date || '',
        delivery_date: orderData?.delivery_date || null,
        order_status: orderData?.order_status || '',
        order_total: orderData?.order_total || 0,
        order_tax: orderData?.order_tax || 0,
        order_sub_total: orderData?.order_sub_total || null,
        qty_total: orderData?.qty_total || 0,
        customer_id: orderData?.customer_id || 0,
        customer_name: orderData?.customer_name || '',
        customer_number: orderData?.customer_number || '',
        pricelist_name: orderData?.pricelist_name || undefined,
        created_by: orderData?.created_by || 0,
        created_at: orderData?.created_at || '',
        created_by_name: orderData?.created_by_name || '',
        order_lines: orderLines,
      };

      setSelectedOrder(orderDetail);
      setShowOrderDetail(true);
    } catch (error: any) {
      console.error('Error fetching order:', error);
      Alert.alert('Error', error.message || 'Failed to load order details handleOrderPress');
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string | undefined) => {
    if (!status) return colors.gray;
    const upperStatus = status.toUpperCase().trim();
    switch (upperStatus) {
      case 'COMPLETED':
      case 'APPROVED':
        return '#66BB6A'; // Green
      case 'INITIATED':
      case 'PENDING':
        return '#29B6F6'; // Blue
      case 'DRAFT':
        return '#FFA726'; // Orange
      case 'REJECTED':
        return '#EF5350'; // Red
      default:
        return colors.gray;
    }
  };

  const getStatusDisplayName = (status: string | undefined) => {
    if (!status) return 'Unknown';
    const upperStatus = status.toUpperCase().trim();
    // Show "Pending" instead of "INITIATED"
    if (upperStatus === 'INITIATED') return 'Pending';
    return status;
  };

  const applyFilters = () => {
    setShowAdvancedFilters(false);
    fetchOrders(1, false);
  };

  const clearFilters = () => {
    setFilters({
      order_status: '',
      order_type: '',
      month: '',
      year: '',
      from_date: '',
      to_date: '',
      sort_by: 'created_at',
      sort_order: 'desc',
    });
    setSearchText('');
    setShowAdvancedFilters(false);
  };

  const renderOrderCard = ({item}: {item: SalesOrder}) => (
    <Pressable
      onPress={() => handleOrderPress(item)}
      style={({pressed}) => [
        {
          opacity: pressed ? 0.7 : 1,
          backgroundColor: colors.card,
          borderRadius: sizes.cardRadius,
          padding: sizes.sm,
          marginBottom: sizes.sm,
          borderLeftWidth: 4,
          borderLeftColor: getStatusColor(item.order_status),
        },
      ]}>
      <Block flex={0} row justify="space-between" align="center" marginBottom={sizes.xs}>
        <Text h5 semibold>
          {item.order_number}
        </Text>
        <Block
          flex={0}
          paddingHorizontal={sizes.xs}
          paddingVertical={2}
          radius={4}
          style={{
            backgroundColor: `${String(getStatusColor(item.order_status))}20`,
          }}>
          <Text size={10} semibold style={{color: getStatusColor(item.order_status)}}>
            {getStatusDisplayName(item.order_status)}
          </Text>
        </Block>
      </Block>

      <Block flex={0} marginBottom={sizes.xs}>
        <Text semibold numberOfLines={2}>
          {item.customer_name}
        </Text>
      </Block>

      <Block flex={0} row justify="space-between" marginBottom={sizes.xs}>
        <Block flex={0}>
          <Text size={11} gray>
            Order Date
          </Text>
          <Text size={12}>{formatDateDisplay(item.order_date) || 'N/A'}</Text>
        </Block>

        {item.delivery_date && (
          <Block flex={0}>
            <Text size={11} gray>
              Delivery Date
            </Text>
            <Text size={12}>{formatDateDisplay(item.delivery_date)}</Text>
          </Block>
        )}
      </Block>

      <Block flex={0} row justify="space-between" align="center">
        <Block flex={1}>
          <Text size={11} gray>
            {item.order_type && item.order_type !== 'STANDARD' ? item.order_type : 'ORDER'}
          </Text>
        </Block>
        <Text semibold primary>
          ₹{item.order_total?.toFixed(2) || '0.00'}
        </Text>
      </Block>

      {item.created_by_name && (
        <Block row marginTop={sizes.xs}>
          <Text size={11} color={colors.info}>
            By: {item.created_by_name}
          </Text>
        </Block>
      )}
    </Pressable>
  );

  const renderOrderDetail = () => {
    if (!selectedOrder) return null;

    return (
      <Modal
        visible={showOrderDetail}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowOrderDetail(false)}>
        <Block flex={1} style={{backgroundColor: 'rgba(0,0,0,0.5)'}}>
          <Block
            flex={1}
            style={{
              backgroundColor: colors.card,
              marginTop: 50,
              borderTopLeftRadius: sizes.cardRadius * 2,
              borderTopRightRadius: sizes.cardRadius * 2,
            }}>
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
              }}>
              <Text h5 semibold>
                Order Details
              </Text>

              <Pressable onPress={() => setShowOrderDetail(false)}>
                <Ionicons name="close" size={28} color={colors.text} />
              </Pressable>
            </Block>

            {/* Content */}
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{padding: sizes.sm}}>
              {/* Order Info */}
              <Block
                flex={0}
                padding={sizes.sm}
                radius={sizes.cardRadius}
                marginBottom={sizes.sm}
                style={{backgroundColor: colors.background}}>
                <Text h5 semibold marginBottom={sizes.sm}>
                  Order Info
                </Text>

                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{flex: 1}}>
                    Order Number:
                  </Text>
                  <Text semibold style={{flex: 2}}>
                    {selectedOrder.sales_order_no}
                  </Text>
                </Block>

                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{flex: 1}}>
                    Status:
                  </Text>
                  <Block
                    flex={0}
                    paddingHorizontal={sizes.xs}
                    paddingVertical={2}
                    radius={4}
                    style={{
                      backgroundColor: `${String(getStatusColor(selectedOrder.order_status))}20`,
                      marginLeft: 'auto',
                    }}>
                    <Text semibold style={{color: getStatusColor(selectedOrder.order_status)}}>
                      {getStatusDisplayName(selectedOrder.order_status)}
                    </Text>
                  </Block>
                </Block>

                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{flex: 1}}>
                    Customer:
                  </Text>
                  <Text semibold style={{flex: 2}}>
                    {selectedOrder.customer_name}
                  </Text>
                </Block>

                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{flex: 1}}>
                    Order Date:
                  </Text>
                  <Text semibold style={{flex: 2}}>
                    {formatDateDisplay(selectedOrder.sales_order_date) || 'N/A'}
                  </Text>
                </Block>

                {selectedOrder.delivery_date && (
                  <Block row marginBottom={sizes.xs}>
                    <Text gray style={{flex: 1}}>
                      Delivery Date:
                    </Text>
                    <Text semibold style={{flex: 2}}>
                      {formatDateDisplay(selectedOrder.delivery_date)}
                    </Text>
                  </Block>
                )}

                {selectedOrder.created_by_name && (
                  <Block row marginBottom={sizes.xs}>
                    <Text gray style={{flex: 1}}>
                      Created By:
                    </Text>
                    <Text semibold style={{flex: 2}}>
                      {selectedOrder.created_by_name}
                    </Text>
                  </Block>
                )}
              </Block>

              {/* Order Items - Following PurchaseOrderList pattern */}
              {selectedOrder.order_lines && selectedOrder.order_lines.length > 0 && (
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  marginBottom={sizes.sm}
                  style={{backgroundColor: colors.background}}>
                  <Text h5 semibold marginBottom={sizes.sm}>
                    Products ({selectedOrder.order_lines.length})
                  </Text>

                  {selectedOrder.order_lines.map((line: OrderLine, index: number) => (
                    <Block
                      key={index}
                      padding={sizes.sm}
                      marginBottom={sizes.xs}
                      radius={sizes.cardRadius}
                      style={{
                        backgroundColor: colors.card,
                        borderLeftWidth: 3,
                        borderLeftColor: colors.primary,
                      }}>
                      {/* Product name + total */}
                      <Block row justify="space-between" marginBottom={sizes.xs}>
                        <Text semibold style={{flex: 1}}>
                          {String(line.product_name || 'Unknown Product')}
                        </Text>
                        <Text semibold primary size={12}>
                          ₹{Number(line.total_amount || 0).toFixed(2)}
                        </Text>
                      </Block>

                      {/* Product code */}
                      {/* {line.product_code && (
                        <Text size={11} gray marginBottom={sizes.xs}>
                          Code: {String(line.product_code)}
                        </Text>
                      )} */}

                      {/* Qty and unit price */}
                      <Block row justify="space-between" marginBottom={sizes.xs}>
                        <Text size={12}>Qty: {Number(line.quantity || 0)} {String(line.uom_code)}</Text>
                        <Text size={12}>@₹{Number(line.unit_price || 0).toFixed(2)}</Text>
                      </Block>

                      {/* UOM */}
                      {/* {line.uom_code && (
                        <Text size={11} gray marginBottom={sizes.xs}>
                          UOM: {String(line.uom_code)}
                        </Text>
                      )} */}

                      {/* Free quantity */}
                      {Number(line.free_qty || 0) > 0 && (
                        <Block row justify="space-between" marginBottom={sizes.xs}>
                          <Text size={11} gray>
                            Free Qty:  {Number(line.free_qty)}
                          </Text>
                          <Text size={12} primary>
                           
                          </Text>
                        </Block>
                      )}

                      {/* Discount */}
                      {Number(line.discount_percentage || 0) > 0 && (
                        <Block row justify="space-between" marginBottom={sizes.xs}>
                          <Text size={11} gray>
                            Discount:
                          </Text>
                          <Text size={12}>{Number(line.discount_percentage)}% (₹{Number(line.discount_amount || 0).toFixed(2)})</Text>
                        </Block>
                      )}

                      {/* Tax */}
                      {Number(line.tax_amount || 0) > 0 && (
                        <Block row justify="space-between">
                          <Text size={11} gray>
                            Tax: {Number(line.tax_percentage || 0) > 0 && `${Number(line.tax_percentage)}%  `}
                          </Text>
                          <Text size={12} primary>
                            ₹{Number(line.tax_amount).toFixed(2)}
                          </Text>
                        </Block>
                      )}
                    </Block>
                  ))}
                </Block>
              )}

              {/* Summary */}
              <Block
                padding={sizes.sm}
                radius={sizes.cardRadius}
                style={{backgroundColor: colors.background}}>
                <Text h5 semibold marginBottom={sizes.sm}>
                  Order Summary
                </Text>

                <Block row justify="space-between" marginBottom={sizes.xs}>
                  <Text gray>Subtotal:</Text>
                  <Text semibold>
                    ₹
                    {Number(
                      selectedOrder.order_sub_total && selectedOrder.order_sub_total > 0
                        ? selectedOrder.order_sub_total
                        : (selectedOrder.order_total ?? 0) - (selectedOrder.order_tax ?? 0)
                    ).toFixed(2)}
                  </Text>
                </Block>

                <Block row justify="space-between" marginBottom={sizes.xs}>
                  <Text gray>Tax:</Text>
                  <Text semibold>₹{Number(selectedOrder.order_tax ?? 0).toFixed(2)}</Text>
                </Block>

                <Block row justify="space-between" marginTop={sizes.sm}>
                  <Text h5 semibold>
                    Total:
                  </Text>
                  <Text h5 semibold primary>
                    ₹{Number(selectedOrder.order_total ?? 0).toFixed(2)}
                  </Text>
                </Block>
              </Block>

              <Block height={sizes.xxl} />
            </ScrollView>
          </Block>
        </Block>
      </Modal>
    );
  };

  const renderAdvancedFiltersModal = () => (
    <Modal
      visible={showAdvancedFilters}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setShowAdvancedFilters(false)}>
      <Block flex={1} style={{backgroundColor: 'rgba(0,0,0,0.5)'}} justify="flex-end">
        <Block
          white
          padding={sizes.sm}
          style={{
            borderTopLeftRadius: sizes.cardRadius * 2,
            borderTopRightRadius: sizes.cardRadius * 2,
            maxHeight: '80%',
          }}>
          <Block row justify="space-between" align="center" marginBottom={sizes.sm}>
            <Text h5 semibold>
              Advanced Filters
            </Text>
            <Pressable onPress={() => setShowAdvancedFilters(false)}>
              <Ionicons name="close" size={28} color={colors.text} />
            </Pressable>
          </Block>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Order Status */}
            <Block flex={0} marginBottom={sizes.sm}>
              <Text p size={12} semibold marginBottom={sizes.xs}>
                Order Status
              </Text>
              <Block row wrap="wrap">
                {['', 'DRAFT', 'INITIATED', 'APPROVED', 'REJECTED', 'COMPLETED'].map((status) => (
                  <Pressable
                    key={status}
                    onPress={() => setFilters({...filters, order_status: status})}
                    style={{
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.xs,
                      borderRadius: sizes.cardRadius,
                      marginRight: sizes.xs,
                      marginBottom: sizes.xs,
                      backgroundColor:
                        filters.order_status === status ? colors.primary : colors.card,
                    }}>
                    <Text
                      size={12}
                      semibold
                      style={{color: filters.order_status === status ? colors.white : colors.text}}>
                      {status || 'All'}
                    </Text>
                  </Pressable>
                ))}
              </Block>
            </Block>

            {/* Order Type */}
            <Block flex={0} marginBottom={sizes.sm}>
              <Text p size={12} semibold marginBottom={sizes.xs}>
                Order Type {/* Note: May not be available in all database versions */}
              </Text>
              <Block row>
                {['', 'STANDARD', 'SAMPLE'].map((type) => (
                  <Pressable
                    key={type}
                    onPress={() => setFilters({...filters, order_type: type})}
                    style={{
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.xs,
                      borderRadius: sizes.cardRadius,
                      marginRight: sizes.xs,
                      backgroundColor: filters.order_type === type ? colors.primary : colors.card,
                    }}>
                    <Text
                      size={12}
                      semibold
                      style={{color: filters.order_type === type ? colors.white : colors.text}}>
                      {type || 'All'}
                    </Text>
                  </Pressable>
                ))}
              </Block>
            </Block>

            {/* Quick Month Filter - Last 3 months */}
            <Block flex={0} marginBottom={sizes.sm}>
              <Text p size={12} semibold marginBottom={sizes.xs}>
                Quick Month Filter
              </Text>
              <Block row wrap="wrap">{(() => {
                  const months = [];
                  const currentDate = new Date();
                  for (let i = 0; i < 3; i++) {
                    const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
                    const monthYear = date.toISOString().substring(0, 7); // YYYY-MM format
                    const monthName = date.toLocaleDateString('en-US', {month: 'short', year: 'numeric'});
                    months.push({value: monthYear, label: monthName});
                  }
                  return [{value: '', label: 'All Months'}, ...months].map((month) => (
                    <Pressable
                      key={month.value || 'all'}
                      onPress={() => {
                        setFilters({
                          ...filters,
                          month: month.value || '',
                          from_date: '',
                          to_date: '',
                          year: '',
                        });
                      }}
                      style={{
                        paddingHorizontal: sizes.sm,
                        paddingVertical: sizes.xs,
                        borderRadius: sizes.cardRadius,
                        marginRight: sizes.xs,
                        marginBottom: sizes.xs,
                        backgroundColor:
                          filters.month === (month.value || '') ? colors.primary : colors.card,
                      }}>
                      <Text
                        size={11}
                        semibold
                        style={{
                          color:
                            filters.month === (month.value || '') ? colors.white : colors.text,
                        }}>
                        {month.label || 'All Months'}
                      </Text>
                    </Pressable>
                  ));
                })()}
              </Block>
            </Block>

            {/* Year Filter */}
            <Block flex={0} marginBottom={sizes.sm}>
              <Text p size={12} semibold marginBottom={sizes.xs}>
                Year Filter
              </Text>
              <Block row wrap="wrap">
                {(() => {
                  const currentYear = new Date().getFullYear();
                  const years = ['', currentYear, currentYear - 1, currentYear - 2];
                  return years.map((year) => (
                    <Pressable
                      key={year || 'all'}
                      onPress={() => {
                        setFilters({
                          ...filters,
                          year: year ? String(year) : '',
                          from_date: '',
                          to_date: '',
                          month: '',
                        });
                      }}
                      style={{
                        paddingHorizontal: sizes.sm,
                        paddingVertical: sizes.xs,
                        borderRadius: sizes.cardRadius,
                        marginRight: sizes.xs,
                        marginBottom: sizes.xs,
                        backgroundColor:
                          filters.year === (year ? String(year) : '') ? colors.primary : colors.card,
                      }}>
                      <Text
                        size={11}
                        semibold
                        style={{
                          color:
                            filters.year === (year ? String(year) : '') ? colors.white : colors.text,
                        }}>
                        {year || 'All Years'}
                      </Text>
                    </Pressable>
                  ));
                })()}
              </Block>
            </Block>

            {/* Date Range (Custom) */}
            {/* Custom Date Range */}
            <Block flex={0} marginBottom={sizes.sm}>
              <Text p size={12} semibold marginBottom={sizes.xs}>
                Custom Date Range
              </Text>
              <Block row justify="space-between">
                <Block flex={0.48}>
                  <Pressable
                    onPress={() => setShowFromDatePicker(true)}
                    style={{
                      borderWidth: 1,
                      borderColor: colors.gray,
                      borderRadius: sizes.inputRadius,
                      padding: sizes.xs,
                    }}>
                    <Text size={12}>{filters.from_date || 'From Date'}</Text>
                  </Pressable>
                </Block>
                <Block flex={0.48}>
                  <Pressable
                    onPress={() => setShowToDatePicker(true)}
                    style={{
                      borderWidth: 1,
                      borderColor: colors.gray,
                      borderRadius: sizes.inputRadius,
                      padding: sizes.xs,
                    }}>
                    <Text size={12}>{filters.to_date || 'To Date'}</Text>
                  </Pressable>
                </Block>
              </Block>
            </Block>

            {/* Sort By */}
            <Block flex={0} marginBottom={sizes.sm}>
              <Text p size={12} semibold marginBottom={sizes.xs}>
                Sort By
              </Text>
              <Block row wrap="wrap">
                {[
                  {label: 'Date', value: 'created_at'},
                  {label: 'Order Date', value: 'order_date'},
                  {label: 'Customer', value: 'customer_name'},
                  {label: 'Amount', value: 'order_total'},
                  {label: 'Quantity', value: 'qty_total'},
                ].map((sort) => (
                  <Pressable
                    key={sort.value}
                    onPress={() => setFilters({...filters, sort_by: sort.value})}
                    style={{
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.xs,
                      borderRadius: sizes.cardRadius,
                      marginRight: sizes.xs,
                      marginBottom: sizes.xs,
                      backgroundColor:
                        filters.sort_by === sort.value ? colors.primary : colors.card,
                    }}>
                    <Text
                      size={12}
                      semibold
                      style={{color: filters.sort_by === sort.value ? colors.white : colors.text}}>
                      {sort.label}
                    </Text>
                  </Pressable>
                ))}
              </Block>
            </Block>

            {/* Sort Order */}
            <Block flex={0} marginBottom={sizes.sm}>
              <Text p size={12} semibold marginBottom={sizes.xs}>
                Sort Order
              </Text>
              <Block row>
                {[
                  {label: 'Descending', value: 'desc'},
                  {label: 'Ascending', value: 'asc'},
                ].map((order) => (
                  <Pressable
                    key={order.value}
                    onPress={() => setFilters({...filters, sort_order: order.value})}
                    style={{
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.xs,
                      borderRadius: sizes.cardRadius,
                      marginRight: sizes.xs,
                      backgroundColor:
                        filters.sort_order === order.value ? colors.primary : colors.card,
                    }}>
                    <Text
                      size={12}
                      semibold
                      style={{
                        color: filters.sort_order === order.value ? colors.white : colors.text,
                      }}>
                      {order.label}
                    </Text>
                  </Pressable>
                ))}
              </Block>
            </Block>

            {/* Action Buttons */}
            <Block row justify="space-between" marginTop={sizes.sm}>
              <Button
                flex={0.48}
                onPress={clearFilters}
                color={colors.gray}
                style={{marginHorizontal: 0}}>
                <Text white semibold>
                  Clear
                </Text>
              </Button>
              <Button
                flex={0.48}
                onPress={applyFilters}
                gradient={gradients.primary}
                style={{marginHorizontal: 0}}>
                <Text white semibold>
                  Apply
                </Text>
              </Button>
            </Block>
          </ScrollView>
        </Block>
      </Block>

      {/* Date Pickers */}
      {showFromDatePicker && (
        <DateTimePicker
          value={tempFromDate}
          mode="date"
          display="default"
          onChange={(event, selectedDate) => {
            setShowFromDatePicker(false);
            if (selectedDate) {
              setTempFromDate(selectedDate);
              const dateStr = selectedDate.toISOString().split('T')[0];
              setFilters({...filters, from_date: dateStr, month: '', year: ''});
            }
          }}
        />
      )}

      {showToDatePicker && (
        <DateTimePicker
          value={tempToDate}
          mode="date"
          display="default"
          onChange={(event, selectedDate) => {
            setShowToDatePicker(false);
            if (selectedDate) {
              setTempToDate(selectedDate);
              const dateStr = selectedDate.toISOString().split('T')[0];
              setFilters({...filters, to_date: dateStr, month: '', year: ''});
            }
          }}
        />
      )}
    </Modal>
  );

  return (
    <Block safe marginTop={sizes.md} flex={1}>
      {/* Header */}
      <Block flex={0} paddingHorizontal={sizes.s} marginBottom={sizes.sm}>
        <Text h4 semibold>
          Sales Orders
        </Text>
        {pagination.total > 0 && (
          <Text size={12} gray marginTop={sizes.xs}>
            Showing {orders.length} of {pagination.total} orders
          </Text>
        )}
      </Block>

      {/* Search Bar */}
      <Block flex={0} row paddingHorizontal={sizes.s} marginBottom={sizes.sm}>
        <Block
          flex={1}
          row
          align="center"
          style={{
            borderWidth: 1,
            borderColor: colors.gray,
            borderRadius: sizes.inputRadius,
            paddingHorizontal: sizes.sm,
            marginRight: sizes.xs,
          }}>
          <Ionicons name="search" size={20} color={colors.gray} />
          <TextInput
            placeholder="Search by customer, order#, or creator..."
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={() => fetchOrders(1, false)}
            style={{
              flex: 1,
              paddingVertical: sizes.xs,
              paddingHorizontal: sizes.xs,
              color: colors.text,
            }}
            placeholderTextColor={colors.gray}
          />
          {searchText.length > 0 && (
            <Pressable onPress={() => setSearchText('')}>
              <Ionicons name="close-circle" size={20} color={colors.gray} />
            </Pressable>
          )}
        </Block>
        <Pressable
          onPress={() => setShowAdvancedFilters(true)}
          style={{
            backgroundColor: colors.primary,
            borderRadius: sizes.inputRadius,
            padding: sizes.sm,
            justifyContent: 'center',
            alignItems: 'center',
          }}>
          <Ionicons name="filter" size={20} color={colors.white} />
        </Pressable>
      </Block>

      {/* Loading State */}
      {loading && !refreshing ? (
        <Block flex={1} align="center" justify="center">
          <ActivityIndicator size="large" color={colors.primary} />
        </Block>
      ) : orders.length === 0 ? (
        <Block flex={1} align="center" justify="center">
          <Ionicons name="document-text-outline" size={64} color={colors.gray} />
          <Text gray marginTop={sizes.sm}>
            No sales orders found
          </Text>
        </Block>
      ) : (
        <FlatList
          data={orders}
          renderItem={renderOrderCard}
          keyExtractor={(item) => String(item.sales_hdr_id)}
          contentContainerStyle={{paddingHorizontal: sizes.s, paddingBottom: sizes.xxl}}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          onEndReached={loadMoreOrders}
          onEndReachedThreshold={0.5}
          onMomentumScrollBegin={() => {
            orderOnEndReachedDuringMomentum.current = false;
          }}
          onMomentumScrollEnd={() => {
            orderOnEndReachedDuringMomentum.current = true;
          }}
          ListFooterComponent={renderFooter}
          initialNumToRender={20}
          maxToRenderPerBatch={20}
          windowSize={10}
          removeClippedSubviews={true}
        />
      )}

      {/* Order Detail Modal */}
      {renderOrderDetail()}

      {/* Advanced Filters Modal */}
      {renderAdvancedFiltersModal()}
    </Block>
  );
};

export default SalesOrderListNew;
