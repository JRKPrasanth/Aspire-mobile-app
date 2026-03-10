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
  created_by_name: string;
}

interface OrderLine {
  line_number: number;
  product_code: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  uom_code?: string;
  discount_percentage?: number;
  discount_amount?: number;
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

const SalesOrderList = () => {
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
    per_page: 50,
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

  // Fetch orders on mount and when screen is focused
  useFocusEffect(
    useCallback(() => {
      fetchOrders();
    }, [])
  );

  const fetchOrders = async (page: number = 1, append: boolean = false) => {
    if (page === 1) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }

    try {
      console.log(`[SalesOrderList] Fetching page ${page}...`);
      // Add pagination parameters to API call
      const response = await ApiService.get(`/sales/orders/all?get_all=true&page=${page}&per_page=50`);
      
      console.log('[SalesOrderList] Response:', JSON.stringify(response, null, 2));

      // ApiService wraps the response: {success, data, message}
      // Backend returns: {success, message, orders, pagination, summary}
      if (response.success && response.data) {
        const newOrders = response.data.orders || [];
        const paginationData = response.data.pagination || {
          current_page: page,
          per_page: 50,
          total: newOrders.length,
          last_page: 1,
          has_more: false,
        };
        const summary = response.data.summary || {};

        console.log('[SalesOrderList] Found orders:', newOrders.length);
        console.log('[SalesOrderList] Pagination:', paginationData);
        console.log('[SalesOrderList] Summary:', summary);

        if (Array.isArray(newOrders)) {
          // Append to existing orders or replace
          setOrders(append ? [...orders, ...newOrders] : newOrders);
          setPagination(paginationData);
          if (summary) {
            setStatusSummary(summary);
          }
          console.log('[SalesOrderList] Successfully loaded', newOrders.length, 'orders');
        } else {
          if (!append) {
            setOrders([]);
          }
          console.warn('[SalesOrderList] No orders in response');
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
    setOrders([]); // Clear existing orders
    setPagination({current_page: 1, per_page: 50, total: 0, last_page: 1, has_more: false});
    fetchOrders(1, false);
  };

  const loadMoreOrders = () => {
    // Use has_more flag from backend if available, otherwise check current_page vs last_page
    const shouldLoadMore = pagination.has_more !== undefined 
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

      console.log('===== API RESPONSE START =====');
      console.log('Full response:', JSON.stringify(response, null, 2));
      console.log('===== API RESPONSE END =====');

      if (!response.success) {
        Alert.alert('Error', 'API call failed');
        return;
      }

      // The new API wraps response: {success, data: {order, order_lines, ...}}
      // Extract order and lines from response.data
      const orderData = response.data?.order;
      const orderLines = Array.isArray(response.data?.order_lines) ? response.data.order_lines : [];
      
      console.log('===== ORDER DATA =====');
      console.log('orderData:', JSON.stringify(orderData, null, 2));
      console.log('order_lines count:', orderLines?.length);
      console.log('order_lines:', JSON.stringify(orderLines, null, 2));
      console.log('Is array?', Array.isArray(orderLines));
      console.log('===== ORDER DATA END =====');

      if (!orderData) {
        Alert.alert('Error', 'No order data found');
        return;
      }

      console.log('Final order_lines count:', orderLines.length);
      if (orderLines.length > 0) {
        console.log('First product:', JSON.stringify(orderLines[0], null, 2));
      }

      // Create the order detail object - ensure all required fields exist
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

      console.log('Setting selected order with', orderDetail.order_lines.length, 'items');
      console.log('Order detail:', JSON.stringify(orderDetail, null, 2));
      setSelectedOrder(orderDetail);
      setShowOrderDetail(true);

    } catch (error: any) {
      console.error('Error fetching order:', error);
      Alert.alert('Error', error.message || 'Failed to load order details');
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
        return colors.success;
      case 'PARTIAL':
        return colors.warning;
      case 'CANCELLED':
        return colors.danger;
      default:
        return colors.info;
    }
  };

  const renderOrderCard = ({item}: {item: SalesOrder}) => (
    <Pressable
      onPress={() => handleOrderPress(item)}
      style={{
        backgroundColor: colors.card,
        borderRadius: sizes.cardRadius,
        padding: sizes.sm,
        marginBottom: sizes.sm,
        borderLeftWidth: 4,
        borderLeftColor: colors.primary,
      }}>
      <Block flex={0} row justify="space-between" marginBottom={sizes.xs}>
        <Text h5 semibold>
          {item.order_number}
        </Text>
        {/* <Block
          flex={0}
          paddingHorizontal={sizes.s}
          paddingVertical={2}
          radius={4}
          style={{
            backgroundColor: getStatusColor(item.order_status) + '20',
          }}>
          <Text size={10} semibold style={{color: getStatusColor(item.order_status)}}>
            {item.order_status}
          </Text>
        </Block> */}
      </Block>

      <Block flex={0} marginBottom={sizes.xs}>
        <Text semibold>{item.customer_name}</Text>
      </Block>

{(() => {
          const orderDateDisplay = formatDateDisplay(item.order_date);
          const deliveryDateDisplay = formatDateDisplay(item.delivery_date);

          return (
            <Block flex={0} row justify="space-between" marginBottom={sizes.xs}>
              <Block flex={0}>
                <Text size={11} gray>
                  Order Date
                </Text>
                <Text size={12}>
                  {orderDateDisplay || 'N/A'}
                </Text>
              </Block>

              {deliveryDateDisplay && (
                <Block flex={0}>
                  <Text size={11} gray>
                    Delivery Date
                  </Text>
                  <Text size={12}>
                    {deliveryDateDisplay}
                  </Text>
                </Block>
              )}
            </Block>
          );
        })()} 

      <Block flex={0} row justify="space-between" align="center">
        <Block flex={1}>
          <Text size={11} gray>
            Qty: {item.order_quantity} | {item.created_by_name}
          </Text>
        </Block>
        <Text semibold primary>
          ₹{Number(item.order_total ?? 0).toFixed(2)}
        </Text>
      </Block>
    </Pressable>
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
            <Text h5 semibold>Order Details</Text>

            <Pressable onPress={() => setShowOrderDetail(false)}>
              <Ionicons name="close" size={28} color={colors.text} />
            </Pressable>
          </Block>

          {/* Content */}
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
                <Text gray style={{ flex: 1 }}>Customer:</Text>
                <Text semibold style={{ flex: 2 }}>
                  {String(selectedOrder.customer_name ?? 'N/A')}
                </Text>
              </Block>

              <Block row marginBottom={sizes.xs}>
                <Text gray style={{ flex: 1 }}>Customer No:</Text>
                <Text semibold style={{ flex: 2 }}>
                  {String(selectedOrder.customer_number ?? 'N/A')}
                </Text>
              </Block>

{(() => {
                const orderDateDisplay = formatDateDisplay(selectedOrder.sales_order_date);
                const deliveryDateDisplay = formatDateDisplay(selectedOrder.delivery_date);

                return (
                  <>
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{ flex: 1 }}>Order Date:</Text>
                      <Text semibold style={{ flex: 2 }}>
                        {orderDateDisplay || 'N/A'}
                      </Text>
                    </Block>

                    {deliveryDateDisplay && (
                      <Block row marginBottom={sizes.xs}>
                        <Text gray style={{ flex: 1 }}>Delivery Date:</Text>
                        <Text semibold style={{ flex: 2 }}>
                          {deliveryDateDisplay}
                        </Text>
                      </Block>
                    )}
                  </>
                );
              })()}

              {selectedOrder.created_by_name && (
                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{ flex: 1 }}>Created By:</Text>
                  <Text semibold style={{ flex: 2 }}>
                    {String(selectedOrder.created_by_name)}
                  </Text>
                </Block>
              )}
            </Block>

            {/* Order Items */}
            <Block
              flex={0}
              padding={sizes.sm}
              radius={sizes.cardRadius}
              style={{ backgroundColor: colors.background, marginBottom: sizes.sm }}
            >
              <Text h5 semibold marginBottom={sizes.sm}>Order Items</Text>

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
                        ₹{Number(line.total_amount ?? 0).toFixed(2)}
                      </Text>
                    </Block>

                    {/* Code / UOM */}
                    {line.product_code && (
                      <Text size={11} gray marginBottom={sizes.xs}>
                        Code: {String(line.product_code)}
                      </Text>
                    )}

                    {/* Qty */}
                    <Block row justify="space-between" marginBottom={sizes.xs}>
                      <Text size={12}>Qty: {Number(line.quantity ?? 0)}</Text>
                      <Text size={12}>
                        ₹{Number(line.unit_price ?? 0).toFixed(2)}
                      </Text>
                    </Block>

                    {Number(line.free_qty) > 0 && (
                      <Text size={12} primary>
                        Free Qty: {Number(line.free_qty)}
                      </Text>
                    )}

                    {/* {(line.discount_percentage != null ||
                      line.discount_amount != null) && (
                      <Block row justify="space-between" marginBottom={sizes.xs}>
                        <Text size={11} gray>Discount:</Text>
                        <Text size={12}>
                          {line.discount_percentage != null
                            ? `${Number(line.discount_percentage)}%`
                            : `₹${Number(line.discount_amount ?? 0).toFixed(2)}`}
                        </Text>
                      </Block>
                    )} */}

                    {Number(line.tax_amount) > 0 && (
                      <Block row justify="space-between">
                        <Text size={11} gray>Tax:</Text>
                        <Text size={12} primary>
                          ₹{Number(line.tax_amount).toFixed(2)}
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

            {/* Summary */}
            <Block
              padding={sizes.sm}
              radius={sizes.cardRadius}
              style={{ backgroundColor: colors.background }}
            >
              <Text h5 semibold marginBottom={sizes.sm}>Order Summary</Text>

              <Block row justify="space-between" marginBottom={sizes.xs}>
                <Text gray>Subtotal:</Text>
                <Text semibold>
                  ₹{Number(
                        (selectedOrder.order_sub_total && selectedOrder.order_sub_total > 0)
                          ? selectedOrder.order_sub_total
                          : (selectedOrder.order_total ?? 0) - (selectedOrder.order_tax ?? 0)
                      ).toFixed(2)}
                </Text>
              </Block>

              <Block row justify="space-between" marginBottom={sizes.xs}>
                <Text gray>Tax:</Text>
                <Text semibold>
                  ₹{Number(selectedOrder.order_tax ?? 0).toFixed(2)}
                </Text>
              </Block>

              <Block row justify="space-between" marginTop={sizes.sm}>
                <Text h5 semibold>Total:</Text>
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


  return (
    <Block safe marginTop={sizes.md}>
      <Block
        scroll
        paddingHorizontal={sizes.s}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingBottom: sizes.xxl}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        {/* Header */}
        <Block flex={0} marginBottom={sizes.sm}>
          <Text h4 semibold>
            All Sales Orders
          </Text>
          {pagination.total > 0 && (
            <Text size={12} gray marginTop={sizes.xs}>
              Showing {orders.length} of {pagination.total} orders
            </Text>
          )}
          {/* {statusSummary.total > 0 && (
            <Block flex={0} row marginTop={sizes.xs} wrap="wrap">
              {statusSummary.draft > 0 && (
                <Text size={11} gray marginRight={sizes.s}>
                  Draft: {statusSummary.draft}
                </Text>
              )}
              {statusSummary.initiated > 0 && (
                <Text size={11} gray marginRight={sizes.s}>
                  Initiated: {statusSummary.initiated}
                </Text>
              )}
              {statusSummary.approved > 0 && (
                <Text size={11} gray marginRight={sizes.s}>
                  Approved: {statusSummary.approved}
                </Text>
              )}
              {statusSummary.pending > 0 && (
                <Text size={11} gray marginRight={sizes.s}>
                  Pending: {statusSummary.pending}
                </Text>
              )}
            </Block>
          )} */}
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
              No sales orders found
            </Text>
          </Block>
        ) : (
          <FlatList
            data={orders}
            renderItem={renderOrderCard}
            keyExtractor={(item) => String(item.sales_hdr_id)}
            scrollEnabled={false}
            onEndReached={loadMoreOrders}
            onEndReachedThreshold={0.5}
            ListFooterComponent={renderFooter}
            initialNumToRender={20}
            maxToRenderPerBatch={20}
            windowSize={10}
            removeClippedSubviews={true}
          />
        )}
      </Block>

      {/* Order Detail Modal */}
      {renderOrderDetail()}
    </Block>
  );
};

export default SalesOrderList;
