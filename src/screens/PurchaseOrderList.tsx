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
  Platform,
  Linking,
} from 'react-native';
import {useNavigation, useFocusEffect} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import {useTheme} from '../hooks';
import {Block, Button, Text, ZoomableView} from '../components';
import ApiService from '../services/api';
import {formatDateDisplay} from '../config/dateUtils';
import fileUploadService from '../services/FileUploadService';
import SessionGuardService from '../services/SessionGuardService';

// Base URL for file downloads
const FILE_BASE_URL = 'https://jrkerpaspire.in';

interface PurchaseOrder {
  po_hdr_id: number;
  po_number: string;
  po_date: string;
  po_type: string;
  po_status: string;
  delivery_date: string | null;
  supplier_id: number;
  supplier_name: string;
  supplier_code?: string;
  po_grand_total: number;
  created_by: number;
  created_by_name?: string;
  created_at: string;
  source?: string;
  reference_number?: string;
  approval_status?: number;
}

interface Attachment {
  id?: number | null;
  name: string;
  path: string;
  url?: string;
  size?: number;
  mime_type?: string;
  source?: 'api' | 'web';
  uploaded_at?: string;
}

interface OrderDetail {
  order: any;
  lines: any[];
  bill_to_address?: string;
  ship_to_address?: string;
  summary?: any;
  attachments?: Attachment[];
}

const PurchaseOrderList = () => {
  const {colors, sizes} = useTheme();
  const navigation = useNavigation();

  // States
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderDetail | null>(null);
  const [showOrderDetail, setShowOrderDetail] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage] = useState(20);
  const [hasMore, setHasMore] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Search and filter states
  const [searchText, setSearchText] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [poStatus, setPoStatus] = useState('');
  const [poType, setPoType] = useState('');
  const [fromDate, setFromDate] = useState<Date | null>(null);
  const [toDate, setToDate] = useState<Date | null>(null);
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');

  // Date picker states
  const [showFromDatePicker, setShowFromDatePicker] = useState(false);
  const [showToDatePicker, setShowToDatePicker] = useState(false);
  const [tempFromDate, setTempFromDate] = useState<Date | null>(null);
  const [tempToDate, setTempToDate] = useState<Date | null>(null);

  const orderOnEndReachedDuringMomentum = React.useRef(false);

  // Fetch orders on mount and when screen is focused
  useFocusEffect(
    useCallback(() => {
      setPage(1);
      setHasMore(true);
      fetchPurchaseOrders(1, false);
    }, [
      searchText,
      poStatus,
      poType,
      fromDate,
      toDate,
      month,
      year,
      sortBy,
      sortOrder,
    ]),
  );

  const fetchPurchaseOrders = async (
    fetchPage: number = 1,
    append: boolean = false,
  ) => {
    if (!append) setLoading(true);

    try {
      // Build query string with filters
      let queryString = `page=${fetchPage}&per_page=${perPage}`;

      if (searchText.trim()) {
        queryString += `&search=${encodeURIComponent(searchText.trim())}`;
      }
      if (poStatus) {
        queryString += `&po_status=${encodeURIComponent(poStatus)}`;
      }
      if (poType) {
        queryString += `&po_type=${encodeURIComponent(poType)}`;
      }
      if (fromDate) {
        const formattedDate = fromDate.toISOString().split('T')[0];
        queryString += `&from_date=${formattedDate}`;
      }
      if (toDate) {
        const formattedDate = toDate.toISOString().split('T')[0];
        queryString += `&to_date=${formattedDate}`;
      }
      if (month) {
        queryString += `&month=${month}`;
      }
      if (year) {
        queryString += `&year=${year}`;
      }
      if (sortBy) {
        queryString += `&sort_by=${sortBy}`;
      }
      if (sortOrder) {
        queryString += `&sort_order=${sortOrder}`;
      }

      console.log(
        `[PurchaseOrderList] Fetching page ${fetchPage} with filters:`,
        queryString,
      );
      const response = await ApiService.get(
        `/purchase/orders/all?${queryString}`,
      );

      console.log(
        '[PurchaseOrderList] Response:',
        JSON.stringify(response, null, 2),
      );

      if (response.success && response.data) {
        const newOrders = response.data.data || [];
        const paginationData = response.data.pagination || {
          current_page: fetchPage,
          per_page: perPage,
          total: newOrders.length,
          last_page: 1,
          has_more: false,
        };

        console.log('[PurchaseOrderList] Found orders:', newOrders.length);

        if (newOrders.length < perPage) {
          setHasMore(false);
        } else {
          setHasMore(true);
        }

        if (Array.isArray(newOrders)) {
          newOrders.sort(
            (a: any, b: any) => (b.po_hdr_id || 0) - (a.po_hdr_id || 0),
          );

          if (append) {
            const combined = [...orders, ...newOrders];
            const map = new Map<number, PurchaseOrder>();
            combined.forEach((o) => map.set(o.po_hdr_id, o));
            setOrders(Array.from(map.values()));
          } else {
            setOrders(newOrders);
          }
          console.log(
            '[PurchaseOrderList] Successfully loaded',
            newOrders.length,
            'orders',
          );
        } else {
          if (!append) {
            setOrders([]);
          }
        }
      } else {
        console.error(
          '[PurchaseOrderList] API call failed:',
          response.error || response.message,
        );
        if (!append) {
          Alert.alert(
            'Error',
            response.error || response.message || 'Failed to load orders',
          );
        }
      }
    } catch (error: any) {
      console.error('[PurchaseOrderList] Exception:', error);
      if (!append) {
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
    setPage(1);
    setHasMore(true);
    fetchPurchaseOrders(1, false);
  };

  const loadMoreOrders = () => {
    if (!hasMore || loadingMore || loading) {
      console.log(
        '[PurchaseOrderList] loadMore: skip (hasMore=',
        hasMore,
        ', loadingMore=',
        loadingMore,
        ', loading=',
        loading,
        ')',
      );
      return;
    }

    if (orderOnEndReachedDuringMomentum.current) {
      console.log(
        '[PurchaseOrderList] loadMore already triggered during momentum',
      );
      return;
    }

    orderOnEndReachedDuringMomentum.current = true;

    console.log('[PurchaseOrderList] Loading more orders, page:', page + 1);
    setLoadingMore(true);
    const nextPage = page + 1;
    setPage(nextPage);
    fetchPurchaseOrders(nextPage, true);
  };

  const fetchOrderDetail = async (id: number) => {
    try {
      setLoading(true);
      console.log('[PurchaseOrderList] Fetching order detail:', id);
      const response = await ApiService.get(`/purchase/orders/${id}`);

      console.log(
        '[PurchaseOrderList] Order detail response:',
        JSON.stringify(response, null, 2),
      );

      if (response.success && response.data && response.data.data) {
        setSelectedOrder(response.data.data);
        setShowOrderDetail(true);
      } else {
        Alert.alert(
          'Error',
          response.error || response.message || 'Failed to load order details',
        );
      }
    } catch (error: any) {
      console.error('[PurchaseOrderList] Error fetching order details:', error);
      Alert.alert('Error', error.message || 'Failed to load order details');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteOrder = async (id: number, poNumber: string) => {
    Alert.alert(
      'Delete Order',
      `Are you sure you want to delete order ${poNumber}?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setActionLoading(true);
              const response = await ApiService.delete(
                `/purchase/orders/${id}`,
              );

              if (response.success) {
                Alert.alert('Success', 'Order deleted successfully');
                onRefresh();
              } else {
                Alert.alert(
                  'Error',
                  response.error ||
                    response.message ||
                    'Failed to delete order',
                );
              }
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to delete order');
            } finally {
              setActionLoading(false);
            }
          },
        },
      ],
    );
  };

  const handleEditOrder = (order: PurchaseOrder) => {
    (navigation as any).navigate('PurchaseOrderCreate', {
      editMode: true,
      orderId: order.po_hdr_id,
    });
  };

  const getStatusColor = (status: string) => {
    switch (status.toUpperCase()) {
      case 'DRAFT':
        return '#FFA726';
      case 'INITIATED':
        return '#29B6F6';
      case 'APPROVED':
        return '#66BB6A';
      case 'REJECTED':
        return '#EF5350';
      case 'CANCELLED':
        return '#BDBDBD';
      case 'CLOSED':
        return '#78909C';
      case 'COMPLETED':
        return '#26A69A';
      default:
        return '#9E9E9E';
    }
  };

  const canEditOrDelete = (status: string) => {
    return ['DRAFT', 'INITIATED'].includes(status.toUpperCase());
  };

  const handleOpenAttachment = async (attachment: Attachment) => {
    try {
      // If attachment has an ID (from files_t table), use the download API endpoint
      if (attachment.id) {
        const downloadUrl = `${FILE_BASE_URL}/api/files/${attachment.id}/download`;
        console.log(
          '[PurchaseOrderList] Opening attachment via download API:',
          downloadUrl,
        );

        await SessionGuardService.runExternalActivity(
          'purchase_order_attachment_viewer',
          async () => {
            const supported = await Linking.canOpenURL(downloadUrl);
            if (!supported) {
              throw new Error('Unsupported attachment URL');
            }
            await Linking.openURL(downloadUrl);
          },
        );
        return;
      }

      // Fallback for legacy web uploads (no ID) - try direct URL
      let url = attachment.url || attachment.path || '';
      if (!url) {
        Alert.alert('Error', 'File URL not available');
        return;
      }
      if (!url.startsWith('http')) {
        url = `${FILE_BASE_URL}/${url.replace(/^\/+/, '')}`;
      }

      console.log('[PurchaseOrderList] Opening legacy attachment:', url);
      await SessionGuardService.runExternalActivity(
        'purchase_order_attachment_viewer',
        async () => {
          const supported = await Linking.canOpenURL(url);
          if (!supported) {
            throw new Error('Unsupported attachment URL');
          }
          await Linking.openURL(url);
        },
      );
    } catch (error: any) {
      console.error('[PurchaseOrderList] Error opening attachment:', error);
      Alert.alert('Error', 'Failed to open file');
    }
  };

  const getFileIcon = (mimeType?: string | null, fileName?: string | null) => {
    const name = fileName?.toLowerCase() || '';
    const mime = mimeType?.toLowerCase() || '';

    if (mime.includes('pdf') || name.endsWith('.pdf')) return 'document-text';
    if (mime.includes('image') || /\.(jpg|jpeg|png|gif)$/.test(name))
      return 'image';
    if (
      mime.includes('word') ||
      name.endsWith('.doc') ||
      name.endsWith('.docx')
    )
      return 'document';
    if (
      mime.includes('excel') ||
      name.endsWith('.xls') ||
      name.endsWith('.xlsx')
    )
      return 'stats-chart';
    if (
      mime.includes('presentation') ||
      name.endsWith('.ppt') ||
      name.endsWith('.pptx')
    )
      return 'easel';
    return 'document-attach';
  };

  const formatFileSize = (bytes?: number | null): string => {
    if (!bytes) return 'Unknown size';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const applyFilters = () => {
    setShowFilters(false);
    setPage(1);
    setHasMore(true);
    fetchPurchaseOrders(1, false);
  };

  const clearFilters = () => {
    setSearchText('');
    setPoStatus('');
    setPoType('');
    setFromDate(null);
    setToDate(null);
    setMonth('');
    setYear('');
    setSortBy('created_at');
    setSortOrder('desc');
    setShowFilters(false);
    setPage(1);
    setHasMore(true);
    fetchPurchaseOrders(1, false);
  };

  const renderAdvancedFiltersModal = () => {
    return (
      <Modal
        visible={showFilters}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowFilters(false)}
      >
        <Block
          flex={1}
          style={{backgroundColor: 'rgba(0,0,0,0.5)'}}
          justify="flex-end"
        >
          <Block
            white
            padding={sizes.sm}
            style={{
              borderTopLeftRadius: sizes.cardRadius * 2,
              borderTopRightRadius: sizes.cardRadius * 2,
              maxHeight: '80%',
            }}
          >
            {/* Header */}
            <Block
              flex={0}
              row
              justify="space-between"
              align="center"
              marginBottom={sizes.sm}
            >
              <Text h5 semibold>
                Advanced Filters
              </Text>
              <Pressable onPress={() => setShowFilters(false)}>
                <Ionicons name="close" size={28} color={colors.text} />
              </Pressable>
            </Block>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* PO Status Filter */}
              <Block flex={0} marginBottom={sizes.sm}>
                <Text semibold marginBottom={sizes.xs}>
                  Order Status
                </Text>
                <Block row wrap>
                  {[
                    'DRAFT',
                    'INITIATED',
                    'APPROVED',
                    'REJECTED',
                    'CANCELLED',
                    'CLOSED',
                    'COMPLETED',
                  ].map((status) => (
                    <Pressable
                      key={status}
                      onPress={() =>
                        setPoStatus(poStatus === status ? '' : status)
                      }
                      style={{
                        paddingHorizontal: sizes.sm,
                        paddingVertical: sizes.xs,
                        borderRadius: sizes.cardRadius,
                        marginRight: sizes.xs,
                        marginBottom: sizes.xs,
                        backgroundColor:
                          poStatus === status
                            ? colors.primary
                            : `${String(colors.gray)}20`,
                      }}
                    >
                      <Text
                        semibold
                        size={12}
                        color={poStatus === status ? colors.white : colors.text}
                      >
                        {status}
                      </Text>
                    </Pressable>
                  ))}
                </Block>
              </Block>

              {/* PO Type Filter */}
              <Block flex={0} marginBottom={sizes.sm}>
                <Text semibold marginBottom={sizes.xs}>
                  Order Type
                </Text>
                <Block row wrap>
                  {['STANDARD', 'CONTRACT', 'PLANNED', 'BLANKET'].map(
                    (type) => (
                      <Pressable
                        key={type}
                        onPress={() => setPoType(poType === type ? '' : type)}
                        style={{
                          paddingHorizontal: sizes.sm,
                          paddingVertical: sizes.xs,
                          borderRadius: sizes.cardRadius,
                          marginRight: sizes.xs,
                          marginBottom: sizes.xs,
                          backgroundColor:
                            poType === type
                              ? colors.primary
                              : `${String(colors.gray)}20`,
                        }}
                      >
                        <Text
                          semibold
                          size={12}
                          color={poType === type ? colors.white : colors.text}
                        >
                          {type}
                        </Text>
                      </Pressable>
                    ),
                  )}
                </Block>
              </Block>

              {/* Date Range Filters */}
              <Block flex={0} marginBottom={sizes.sm}>
                <Text semibold marginBottom={sizes.xs}>
                  Date Range
                </Text>
                <Block row justify="space-between">
                  {/* From Date */}
                  <Block flex={1} marginRight={sizes.xs}>
                    <Text size={12} gray marginBottom={4}>
                      From Date
                    </Text>
                    <Pressable
                      onPress={() => {
                        setTempFromDate(fromDate || new Date());
                        setShowFromDatePicker(true);
                      }}
                      style={{
                        padding: sizes.xs,
                        borderWidth: 1,
                        borderColor: `${String(colors.gray)}50`,
                        borderRadius: sizes.cardRadius,
                        backgroundColor: colors.card,
                      }}
                    >
                      <Text size={12}>
                        {fromDate
                          ? formatDateDisplay(fromDate.toISOString())
                          : 'Select'}
                      </Text>
                    </Pressable>
                  </Block>

                  {/* To Date */}
                  <Block flex={1}>
                    <Text size={12} gray marginBottom={4}>
                      To Date
                    </Text>
                    <Pressable
                      onPress={() => {
                        setTempToDate(toDate || new Date());
                        setShowToDatePicker(true);
                      }}
                      style={{
                        padding: sizes.xs,
                        borderWidth: 1,
                        borderColor: `${String(colors.gray)}50`,
                        borderRadius: sizes.cardRadius,
                        backgroundColor: colors.card,
                      }}
                    >
                      <Text size={12}>
                        {toDate
                          ? formatDateDisplay(toDate.toISOString())
                          : 'Select'}
                      </Text>
                    </Pressable>
                  </Block>
                </Block>

                {/* Clear date filters */}
                {(fromDate || toDate) && (
                  <Pressable
                    onPress={() => {
                      setFromDate(null);
                      setToDate(null);
                    }}
                    style={{marginTop: sizes.xs}}
                  >
                    <Text size={12} color={colors.danger}>
                      Clear Dates
                    </Text>
                  </Pressable>
                )}
              </Block>

              {/* Month / Year Filters */}
              <Block flex={0} marginBottom={sizes.sm}>
                <Text semibold marginBottom={sizes.xs}>
                  Month / Year
                </Text>
                <Block row justify="space-between">
                  {/* Month */}
                  <Block flex={1} marginRight={sizes.xs}>
                    <Text size={12} gray marginBottom={4}>
                      Month
                    </Text>
                    <TextInput
                      value={month}
                      onChangeText={setMonth}
                      placeholder="MM (01-12)"
                      keyboardType="numeric"
                      maxLength={2}
                      style={{
                        padding: sizes.xs,
                        borderWidth: 1,
                        borderColor: `${String(colors.gray)}50`,
                        borderRadius: sizes.cardRadius,
                        backgroundColor: colors.card,
                        color: colors.text,
                      }}
                      placeholderTextColor={colors.gray}
                    />
                  </Block>

                  {/* Year */}
                  <Block flex={1}>
                    <Text size={12} gray marginBottom={4}>
                      Year
                    </Text>
                    <TextInput
                      value={year}
                      onChangeText={setYear}
                      placeholder="YYYY"
                      keyboardType="numeric"
                      maxLength={4}
                      style={{
                        padding: sizes.xs,
                        borderWidth: 1,
                        borderColor: `${String(colors.gray)}50`,
                        borderRadius: sizes.cardRadius,
                        backgroundColor: colors.card,
                        color: colors.text,
                      }}
                      placeholderTextColor={colors.gray}
                    />
                  </Block>
                </Block>
              </Block>

              {/* Sort Options */}
              <Block flex={0} marginBottom={sizes.sm}>
                <Text semibold marginBottom={sizes.xs}>
                  Sort By
                </Text>
                <Block row wrap>
                  {[
                    {label: 'Date Created', value: 'created_at'},
                    {label: 'PO Date', value: 'po_date'},
                    {label: 'Amount', value: 'po_grand_total'},
                    {label: 'Status', value: 'po_status'},
                  ].map((sort) => (
                    <Pressable
                      key={sort.value}
                      onPress={() => setSortBy(sort.value)}
                      style={{
                        paddingHorizontal: sizes.sm,
                        paddingVertical: sizes.xs,
                        borderRadius: sizes.cardRadius,
                        marginRight: sizes.xs,
                        marginBottom: sizes.xs,
                        backgroundColor:
                          sortBy === sort.value
                            ? colors.primary
                            : `${String(colors.gray)}20`,
                      }}
                    >
                      <Text
                        semibold
                        size={12}
                        color={
                          sortBy === sort.value ? colors.white : colors.text
                        }
                      >
                        {sort.label}
                      </Text>
                    </Pressable>
                  ))}
                </Block>
              </Block>

              {/* Sort Order */}
              <Block flex={0} marginBottom={sizes.sm}>
                <Text semibold marginBottom={sizes.xs}>
                  Sort Order
                </Text>
                <Block row>
                  <Pressable
                    onPress={() => setSortOrder('asc')}
                    style={{
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.xs,
                      borderRadius: sizes.cardRadius,
                      marginRight: sizes.xs,
                      backgroundColor:
                        sortOrder === 'asc'
                          ? colors.primary
                          : `${String(colors.gray)}20`,
                    }}
                  >
                    <Text
                      semibold
                      size={12}
                      color={sortOrder === 'asc' ? colors.white : colors.text}
                    >
                      Ascending
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setSortOrder('desc')}
                    style={{
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.xs,
                      borderRadius: sizes.cardRadius,
                      backgroundColor:
                        sortOrder === 'desc'
                          ? colors.primary
                          : `${String(colors.gray)}20`,
                    }}
                  >
                    <Text
                      semibold
                      size={12}
                      color={sortOrder === 'desc' ? colors.white : colors.text}
                    >
                      Descending
                    </Text>
                  </Pressable>
                </Block>
              </Block>

              {/* Action Buttons */}
              <Block flex={0} row marginTop={sizes.sm}>
                <Button
                  flex={1}
                  outlined
                  marginRight={sizes.s}
                  onPress={clearFilters}
                >
                  <Text semibold primary>
                    Clear All
                  </Text>
                </Button>
                <Button flex={1} color={colors.primary} onPress={applyFilters}>
                  <Text semibold white>
                    Apply Filters
                  </Text>
                </Button>
              </Block>
            </ScrollView>
          </Block>
        </Block>

        {/* Date Pickers */}
        {showFromDatePicker && tempFromDate && (
          <DateTimePicker
            value={tempFromDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, selectedDate) => {
              if (Platform.OS === 'android') {
                setShowFromDatePicker(false);
              }
              if (event.type === 'set' && selectedDate) {
                setFromDate(selectedDate);
                if (Platform.OS === 'ios') {
                  setShowFromDatePicker(false);
                }
              } else if (event.type === 'dismissed') {
                setShowFromDatePicker(false);
              }
            }}
          />
        )}

        {showToDatePicker && tempToDate && (
          <DateTimePicker
            value={tempToDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, selectedDate) => {
              if (Platform.OS === 'android') {
                setShowToDatePicker(false);
              }
              if (event.type === 'set' && selectedDate) {
                setToDate(selectedDate);
                if (Platform.OS === 'ios') {
                  setShowToDatePicker(false);
                }
              } else if (event.type === 'dismissed') {
                setShowToDatePicker(false);
              }
            }}
          />
        )}
      </Modal>
    );
  };

  const renderOrderItem = ({item}: {item: PurchaseOrder}) => (
    <Pressable
      onPress={() => fetchOrderDetail(item.po_hdr_id)}
      style={({pressed}) => [{opacity: pressed ? 0.7 : 1}]}
    >
      <Block
        card
        padding={sizes.sm}
        marginBottom={sizes.sm}
        style={{
          borderLeftWidth: 4,
          borderLeftColor: getStatusColor(item.po_status),
        }}
      >
        {/* Row 1: PO Number and Status Badge */}
        <Block
          row
          justify="space-between"
          align="center"
          marginBottom={sizes.xs}
        >
          <Text h5 semibold>
            {item.po_number}
          </Text>
          <Block
            flex={0}
            paddingHorizontal={sizes.xs}
            paddingVertical={2}
            radius={4}
            style={{backgroundColor: getStatusColor(item.po_status) + '20'}}
          >
            <Text
              size={10}
              semibold
              style={{color: getStatusColor(item.po_status)}}
            >
              {item.po_status}
            </Text>
          </Block>
        </Block>

        {/* Row 2: Supplier Name */}
        <Block flex={0} marginBottom={sizes.xs}>
          <Text semibold numberOfLines={2}>
            {item.supplier_name}
          </Text>
        </Block>

        {/* Row 3: PO Date and Delivery Date */}
        <Block flex={0} row justify="space-between" marginBottom={sizes.xs}>
          <Block flex={0}>
            <Text size={11} gray>
              PO Date
            </Text>
            <Text size={12}>{formatDateDisplay(item.po_date)}</Text>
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

        {/* Row 4: PO Type and Amount */}
        <Block row justify="space-between" align="center">
          <Block flex={1}>
            <Text size={11} gray>
              {item.po_type || 'STANDARD'}
            </Text>
          </Block>
          <Text semibold primary>
            ₹{item.po_grand_total?.toFixed(2) || '0.00'}
          </Text>
        </Block>

        {/* Row 5: Source info if available */}
        {item.source && (
          <Block row marginTop={sizes.xs}>
            <Text size={11} color={colors.info}>
              Source: {item.source}{' '}
              {item.reference_number ? `(${item.reference_number})` : ''}
            </Text>
          </Block>
        )}
      </Block>
    </Pressable>
  );

  const renderOrderDetailModal = () => {
    if (!selectedOrder) return null;

    const {order, lines, bill_to_address, ship_to_address, summary} =
      selectedOrder;

    return (
      <Modal
        visible={showOrderDetail}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowOrderDetail(false)}
      >
        <Block flex={1} style={{backgroundColor: 'rgba(0,0,0,0.5)'}}>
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
              contentContainerStyle={{padding: sizes.sm}}
              nestedScrollEnabled={true}
              scrollEventThrottle={16}
            >
              {/* Order Header Info */}
              <Block
                flex={0}
                padding={sizes.sm}
                radius={sizes.cardRadius}
                marginBottom={sizes.sm}
                style={{backgroundColor: colors.background}}
              >
                <Text h5 semibold marginBottom={sizes.sm}>
                  Order Info
                </Text>

                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{flex: 1}}>
                    PO Number:
                  </Text>
                  <Text semibold style={{flex: 2}}>
                    {order.po_number}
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
                      backgroundColor: getStatusColor(order.po_status) + '20',
                      marginLeft: 'auto',
                    }}
                  >
                    <Text
                      semibold
                      style={{color: getStatusColor(order.po_status)}}
                    >
                      {order.po_status}
                    </Text>
                  </Block>
                </Block>

                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{flex: 1}}>
                    PO Date:
                  </Text>
                  <Text semibold style={{flex: 2}}>
                    {formatDateDisplay(order.po_date)}
                  </Text>
                </Block>

                {order.delivery_date && (
                  <Block row marginBottom={sizes.xs}>
                    <Text gray style={{flex: 1}}>
                      Delivery Date:
                    </Text>
                    <Text semibold style={{flex: 2}}>
                      {formatDateDisplay(order.delivery_date)}
                    </Text>
                  </Block>
                )}

                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{flex: 1}}>
                    Type:
                  </Text>
                  <Text semibold style={{flex: 2}}>
                    {order.po_type || 'STANDARD'}
                  </Text>
                </Block>
              </Block>

              {/* Supplier Info */}
              <Block
                flex={0}
                padding={sizes.sm}
                radius={sizes.cardRadius}
                marginBottom={sizes.sm}
                style={{backgroundColor: colors.background}}
              >
                <Text h5 semibold marginBottom={sizes.sm}>
                  Supplier Info
                </Text>

                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{flex: 1}}>
                    Supplier:
                  </Text>
                  <Text semibold style={{flex: 2}}>
                    {order.supplier_name}
                  </Text>
                </Block>

                {order.supplier_site_name && (
                  <Block row marginBottom={sizes.xs}>
                    <Text gray style={{flex: 1}}>
                      Site:
                    </Text>
                    <Text semibold style={{flex: 2}}>
                      {order.supplier_site_name}
                    </Text>
                  </Block>
                )}

                {order.created_by_name && (
                  <Block row marginBottom={sizes.xs}>
                    <Text gray style={{flex: 1}}>
                      Created By:
                    </Text>
                    <Text semibold style={{flex: 2}}>
                      {order.created_by_name}
                    </Text>
                  </Block>
                )}
              </Block>

              {/* Additional Details */}
              {(order.payment_term_name ||
                order.payment_method_name ||
                order.delivery_term_name ||
                order.insurance_term_name ||
                order.freight_carrier_name ||
                order.supplier_reference_no ||
                order.reference_number ||
                bill_to_address ||
                order.remarks) && (
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  marginBottom={sizes.sm}
                  style={{backgroundColor: colors.background}}
                >
                  <Text h5 semibold marginBottom={sizes.sm}>
                    Additional Details
                  </Text>

                  {order.payment_term_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Payment Terms:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {order.payment_term_name}
                      </Text>
                    </Block>
                  )}

                  {order.payment_method_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Payment Method:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {order.payment_method_name}
                      </Text>
                    </Block>
                  )}

                  {order.delivery_term_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Delivery Terms:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {order.delivery_term_name}
                      </Text>
                    </Block>
                  )}

                  {order.insurance_term_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Insurance Terms:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {order.insurance_term_name}
                      </Text>
                    </Block>
                  )}

                  {order.freight_carrier_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Freight Carrier:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {order.freight_carrier_name}
                      </Text>
                    </Block>
                  )}

                  {order.supplier_reference_no && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Supplier Ref:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {order.supplier_reference_no}
                      </Text>
                    </Block>
                  )}

                  {order.reference_number && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Reference No:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {order.reference_number}
                      </Text>
                    </Block>
                  )}

                  {bill_to_address && (
                    <Block marginBottom={sizes.xs}>
                      <Text gray marginBottom={4}>
                        Bill To:
                      </Text>
                      <Text semibold size={12}>
                        {bill_to_address}
                      </Text>
                    </Block>
                  )}

                  {ship_to_address && ship_to_address !== bill_to_address && (
                    <Block marginBottom={sizes.xs}>
                      <Text gray marginBottom={4}>
                        Ship To:
                      </Text>
                      <Text semibold size={12}>
                        {ship_to_address}
                      </Text>
                    </Block>
                  )}

                  {order.remarks && (
                    <Block marginBottom={sizes.xs}>
                      <Text gray marginBottom={4}>
                        Remarks:
                      </Text>
                      <Text semibold size={12}>
                        {order.remarks}
                      </Text>
                    </Block>
                  )}
                </Block>
              )}

              {/* Additional Charges */}
              {(Number(order.packing_charges || 0) > 0 ||
                Number(order.transport_charges || 0) > 0 ||
                Number(order.insurance_charges || 0) > 0 ||
                Number(order.unloading_charges || 0) > 0 ||
                Number(order.other_frieght_amount || 0) > 0 ||
                Number(order.other_tax_amount || 0) > 0) && (
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  marginBottom={sizes.sm}
                  style={{backgroundColor: colors.background}}
                >
                  <Text h5 semibold marginBottom={sizes.sm}>
                    Additional Charges
                  </Text>

                  {Number(order.packing_charges || 0) > 0 && (
                    <Block row justify="space-between" marginBottom={sizes.xs}>
                      <Text gray size={12}>
                        Packing Charges:
                      </Text>
                      <Text semibold size={12}>
                        ₹{Number(order.packing_charges).toFixed(2)}
                      </Text>
                    </Block>
                  )}

                  {Number(order.transport_charges || 0) > 0 && (
                    <Block row justify="space-between" marginBottom={sizes.xs}>
                      <Text gray size={12}>
                        Transport Charges:
                      </Text>
                      <Text semibold size={12}>
                        ₹{Number(order.transport_charges).toFixed(2)}
                      </Text>
                    </Block>
                  )}

                  {Number(order.insurance_charges || 0) > 0 && (
                    <Block row justify="space-between" marginBottom={sizes.xs}>
                      <Text gray size={12}>
                        Insurance Charges:
                      </Text>
                      <Text semibold size={12}>
                        ₹{Number(order.insurance_charges).toFixed(2)}
                      </Text>
                    </Block>
                  )}

                  {Number(order.unloading_charges || 0) > 0 && (
                    <Block row justify="space-between" marginBottom={sizes.xs}>
                      <Text gray size={12}>
                        Unloading Charges:
                      </Text>
                      <Text semibold size={12}>
                        ₹{Number(order.unloading_charges).toFixed(2)}
                      </Text>
                    </Block>
                  )}

                  {Number(order.other_frieght_amount || 0) > 0 && (
                    <Block row justify="space-between" marginBottom={sizes.xs}>
                      <Text gray size={12}>
                        Other Freight:
                      </Text>
                      <Text semibold size={12}>
                        ₹{Number(order.other_frieght_amount).toFixed(2)}
                      </Text>
                    </Block>
                  )}

                  {Number(order.other_tax_amount || 0) > 0 && (
                    <Block row justify="space-between">
                      <Text gray size={12}>
                        Other Tax:
                      </Text>
                      <Text semibold size={12}>
                        ₹{Number(order.other_tax_amount).toFixed(2)}
                      </Text>
                    </Block>
                  )}
                </Block>
              )}

              {/* Line Items */}
              {lines && lines.length > 0 && (
                <ZoomableView minScale={1} maxScale={3}>
                  <Block
                    flex={0}
                    padding={sizes.sm}
                    radius={sizes.cardRadius}
                    marginBottom={sizes.sm}
                    style={{backgroundColor: colors.background}}
                  >
                    <Text h5 semibold marginBottom={sizes.sm}>
                      Order Items ({lines.length})
                    </Text>

                    {lines.map((line: any, index: number) => (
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
                        <Block
                          row
                          justify="space-between"
                          marginBottom={sizes.xs}
                        >
                          <Text semibold style={{flex: 1}}>
                            {String(
                              line.concatenated_product ||
                                line.product_name ||
                                line.product_code ||
                                'Unknown',
                            )}
                          </Text>
                          <Text semibold primary size={12}>
                            ₹{Number(line.line_total || 0).toFixed(2)}
                          </Text>
                        </Block>

                        {line.product_code && (
                          <Text size={11} gray marginBottom={sizes.xs}>
                            Code: {String(line.product_code)}
                          </Text>
                        )}

                        <Block
                          row
                          justify="space-between"
                          marginBottom={sizes.xs}
                        >
                          <Text size={12}>Qty: {Number(line.qty || 0)}</Text>
                          <Text size={12}>
                            @₹{Number(line.unit_price || 0).toFixed(2)}
                          </Text>
                        </Block>

                        {line.uom_code && (
                          <Text size={11} gray marginBottom={sizes.xs}>
                            UOM: {String(line.uom_code)}
                          </Text>
                        )}

                        {Number(line.discount_percentage || 0) > 0 && (
                          <Block
                            row
                            justify="space-between"
                            marginBottom={sizes.xs}
                          >
                            <Text size={11} gray>
                              Discount:
                            </Text>
                            <Text size={12}>
                              {Number(line.discount_percentage)}%
                            </Text>
                          </Block>
                        )}

                        {Number(line.tax_amount || 0) > 0 && (
                          <Block row justify="space-between">
                            <Text size={11} gray>
                              Tax: {String(line.tax_group_name || '')}
                            </Text>
                            <Text size={12} primary>
                              ₹{Number(line.tax_amount).toFixed(2)}
                            </Text>
                          </Block>
                        )}

                        {line.hsn_code_name && (
                          <Text size={10} gray marginTop={sizes.xs}>
                            HSN: {String(line.hsn_code_name)}
                          </Text>
                        )}
                      </Block>
                    ))}
                  </Block>
                </ZoomableView>
              )}

              {/* Attachments Section */}
              {selectedOrder?.attachments &&
                Array.isArray(selectedOrder.attachments) &&
                selectedOrder.attachments.length > 0 && (
                  <Block
                    flex={0}
                    padding={sizes.sm}
                    radius={sizes.cardRadius}
                    marginBottom={sizes.sm}
                    style={{backgroundColor: colors.background}}
                  >
                    <Text h5 semibold marginBottom={sizes.sm}>
                      Attachments ({selectedOrder.attachments.length})
                    </Text>

                    {selectedOrder.attachments.map(
                      (attachment: Attachment, index: number) => (
                        <Pressable
                          key={index}
                          onPress={() => handleOpenAttachment(attachment)}
                          style={({pressed}) => [
                            {
                              flexDirection: 'row',
                              alignItems: 'center',
                              backgroundColor: colors.card,
                              padding: sizes.sm,
                              borderRadius: sizes.cardRadius,
                              marginBottom: sizes.xs,
                              borderLeftWidth: 3,
                              borderLeftColor: colors.info,
                              opacity: pressed ? 0.7 : 1,
                            },
                          ]}
                        >
                          <Ionicons
                            name={
                              getFileIcon(
                                attachment.mime_type,
                                attachment.name,
                              ) as any
                            }
                            size={24}
                            color={colors.primary}
                          />
                          <Block flex={1} marginLeft={sizes.sm}>
                            <Text semibold numberOfLines={1}>
                              {attachment.name}
                            </Text>
                            {attachment.size && (
                              <Text size={11} gray>
                                {formatFileSize(attachment.size)}
                              </Text>
                            )}
                            {attachment.source === 'web' && (
                              <Text size={10} style={{color: colors.info}}>
                                Web upload
                              </Text>
                            )}
                          </Block>
                          <Ionicons
                            name="open-outline"
                            size={20}
                            color={colors.primary}
                          />
                        </Pressable>
                      ),
                    )}
                  </Block>
                )}

              {/* Summary */}
              {summary && (
                <Block
                  padding={sizes.sm}
                  marginBottom={sizes.xl}
                  radius={sizes.cardRadius}
                  style={{backgroundColor: `${String(colors.success)}15`}}
                >
                  <Text h5 semibold marginBottom={sizes.sm}>
                    Order Summary
                  </Text>

                  <Block row justify="space-between" marginBottom={sizes.xs}>
                    <Text gray size={12}>
                      Subtotal:
                    </Text>
                    <Text semibold size={12}>
                      ₹{summary.subtotal?.toFixed(2) || '0.00'}
                    </Text>
                  </Block>

                  <Block row justify="space-between" marginBottom={sizes.xs}>
                    <Text gray size={12}>
                      Tax Total:
                    </Text>
                    <Text semibold size={12}>
                      ₹{summary.tax_total?.toFixed(2) || '0.00'}
                    </Text>
                  </Block>

                  <Block
                    style={{
                      borderTopWidth: 1,
                      borderTopColor: colors.gray,
                      paddingTop: sizes.sm,
                      marginTop: sizes.sm,
                    }}
                  >
                    <Block row justify="space-between">
                      <Text h5 semibold color={colors.success}>
                        Grand Total:
                      </Text>
                      <Text h5 semibold color={colors.success}>
                        ₹{order.po_grand_total?.toFixed(2) || '0.00'}
                      </Text>
                    </Block>
                  </Block>
                </Block>
              )}

              {/* Bottom Edit Button — only for editable statuses */}
              {selectedOrder && canEditOrDelete(order.po_status) && (
                <Block
                  flex={0}
                  row
                  justify="center"
                  padding={sizes.sm}
                  marginBottom={sizes.xl}
                  style={{
                    backgroundColor: colors.card,
                    borderTopWidth: 1,
                    borderTopColor: `${String(colors.gray)}20`,
                    paddingBottom: 20,
                  }}
                >
                  <Button
                    flex={1}
                    color={colors.primary}
                    onPress={() => {
                      setShowOrderDetail(false);
                      handleEditOrder(order as PurchaseOrder);
                    }}
                  >
                    <Text white semibold size={13}>
                      EDIT
                    </Text>
                  </Button>
                </Block>
              )}
            </ScrollView>
          </Block>
        </Block>
      </Modal>
    );
  };

  if (loading && orders.length === 0) {
    return (
      <Block safe flex={1} justify="center" align="center">
        <ActivityIndicator size="large" color={colors.primary} />
        <Text p marginTop={sizes.sm}>
          Loading purchase orders...
        </Text>
      </Block>
    );
  }

  return (
    <Block safe marginTop={sizes.md} flex={1}>
      <Block flex={1} paddingHorizontal={sizes.s}>
        {/* Header */}
        <Block flex={0} marginBottom={sizes.sm}>
          <Text h4 semibold>
            Purchase Orders
          </Text>
          {orders.length > 0 && (
            <Text size={12} gray marginTop={sizes.xs}>
              Showing {orders.length} orders
            </Text>
          )}
        </Block>

        {/* Search Bar */}
        <Block flex={0} row paddingHorizontal={0} marginBottom={sizes.sm}>
          <Block
            flex={1}
            row
            align="center"
            paddingHorizontal={sizes.sm}
            marginRight={sizes.xs}
            style={{
              backgroundColor: colors.card,
              borderRadius: sizes.cardRadius,
              borderWidth: 1,
              borderColor: colors.gray + '30',
            }}
          >
            <Ionicons name="search" size={20} color={colors.gray} />
            <TextInput
              placeholder="Search PO number, supplier..."
              value={searchText}
              onChangeText={setSearchText}
              style={{
                flex: 1,
                paddingVertical: sizes.s,
                paddingHorizontal: sizes.sm,
                fontSize: 14,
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
            onPress={() => setShowFilters(true)}
            style={{
              backgroundColor: colors.primary,
              paddingHorizontal: sizes.sm,
              paddingVertical: sizes.s,
              borderRadius: sizes.cardRadius,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Ionicons name="options" size={24} color="#fff" />
          </Pressable>
        </Block>

        {/* Loading State */}
        {loading && !refreshing ? (
          <Block flex={1} align="center" justify="center">
            <ActivityIndicator size="large" color={colors.primary} />
          </Block>
        ) : orders.length === 0 ? (
          <Block flex={1} align="center" justify="center">
            <Ionicons
              name="document-text-outline"
              size={64}
              color={colors.gray}
            />
            <Text gray marginTop={sizes.sm}>
              No purchase orders found
            </Text>
          </Block>
        ) : (
          <FlatList
            data={orders}
            renderItem={renderOrderItem}
            keyExtractor={(item) => item.po_hdr_id.toString()}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.primary]}
              />
            }
            onEndReached={loadMoreOrders}
            onEndReachedThreshold={0.1}
            onMomentumScrollBegin={() => {
              orderOnEndReachedDuringMomentum.current = false;
            }}
            ListFooterComponent={
              loadingMore ? (
                <Block padding={sizes.sm} align="center">
                  <ActivityIndicator size="small" color={colors.primary} />
                </Block>
              ) : null
            }
            showsVerticalScrollIndicator={false}
          />
        )}
      </Block>

      {renderAdvancedFiltersModal()}
      {renderOrderDetailModal()}

      {actionLoading && (
        <Block
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.3)',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <ActivityIndicator size="large" color={colors.primary} />
        </Block>
      )}
    </Block>
  );
};

export default PurchaseOrderList;
