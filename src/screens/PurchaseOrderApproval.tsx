import React, {useState, useCallback} from 'react';
import {
  Pressable,
  ActivityIndicator,
  Modal,
  ScrollView,
  Alert,
  FlatList,
  RefreshControl,
  TextInput,
  Linking,
  Platform,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import {useTheme} from '../hooks';
import {Block, Button, Text, ZoomableView} from '../components';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';
import {formatDateDisplay} from '../config/dateUtils';
import fileUploadService from '../services/FileUploadService';
import SessionGuardService from '../services/SessionGuardService';

const FILE_BASE_URL = 'https://jrkerpaspire.in';

interface Attachment {
  id?: number | null;
  name: string;
  url?: string | null;
  path?: string | null;
  size?: number | null;
  mime_type?: string | null;
  source?: string;
}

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
}

interface OrderDetail {
  order: any;
  lines: any[];
  bill_to_address?: string;
  ship_to_address?: string;
  summary?: any;
  attachments?: Attachment[];
}

const PurchaseOrderApproval = () => {
  const {colors, sizes, gradients} = useTheme();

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

  // Approval/Rejection states
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalDecision, setApprovalDecision] = useState<
    'APPROVED' | 'REJECTED' | null
  >(null);
  const [approvalComments, setApprovalComments] = useState('');
  const [processingOrderId, setProcessingOrderId] = useState<number | null>(
    null,
  );

  const orderOnEndReachedDuringMomentum = React.useRef(false);

  // Fetch pending orders on mount and when screen is focused
  useFocusEffect(
    useCallback(() => {
      setPage(1);
      setHasMore(true);
      fetchPendingOrders(1, false);
    }, []),
  );

  const fetchPendingOrders = async (
    fetchPage: number = 1,
    append: boolean = false,
  ) => {
    if (!append) setLoading(true);

    try {
      console.log(
        `[PurchaseOrderApproval] Fetching pending page ${fetchPage}...`,
      );
      const response = await ApiService.get(
        `/purchase/orders/pending?page=${fetchPage}&per_page=${perPage}`,
      );

      console.log(
        '[PurchaseOrderApproval] Response:',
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

        console.log(
          '[PurchaseOrderApproval] Found pending orders:',
          newOrders.length,
        );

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
            '[PurchaseOrderApproval] Successfully loaded',
            newOrders.length,
            'pending orders',
          );
        } else {
          if (!append) {
            setOrders([]);
          }
        }
      } else {
        console.error(
          '[PurchaseOrderApproval] API call failed:',
          response.error || response.message,
        );
        if (!append) {
          Alert.alert(
            'Error',
            response.error ||
              response.message ||
              'Failed to load pending orders',
          );
        }
      }
    } catch (error: any) {
      console.error('[PurchaseOrderApproval] Exception:', error);
      if (!append) {
        Alert.alert('Error', error.message || 'Failed to load pending orders');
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
    fetchPendingOrders(1, false);
  };

  const loadMoreOrders = () => {
    if (!hasMore || loadingMore || loading) {
      console.log('[PurchaseOrderApproval] loadMore: skip');
      return;
    }

    if (orderOnEndReachedDuringMomentum.current) {
      return;
    }

    orderOnEndReachedDuringMomentum.current = true;

    console.log('[PurchaseOrderApproval] Loading more, page:', page + 1);
    setLoadingMore(true);
    const nextPage = page + 1;
    setPage(nextPage);
    fetchPendingOrders(nextPage, true);
  };

  const handleOpenAttachment = async (attachment: Attachment) => {
    try {
      let downloadUrl = '';

      // If attachment has an ID (from files_t table), use the download API endpoint
      if (attachment.id) {
        downloadUrl = `${FILE_BASE_URL}/api/files/${attachment.id}/download`;
        console.log('[PurchaseOrderApproval] Opening via API:', downloadUrl);
      } else {
        // Fallback for legacy web uploads (no ID) - try direct URL
        let url = attachment.url || attachment.path || '';
        if (!url) {
          Alert.alert('Error', 'File URL not available');
          return;
        }
        if (!url.startsWith('http')) {
          url = `${FILE_BASE_URL}/${url.replace(/^\/+/, '')}`;
        }
        downloadUrl = url;
        console.log('[PurchaseOrderApproval] Opening attachment:', downloadUrl);
      }

      // Get auth token for authenticated request
      const token = await TokenService.getToken();

      // Extract file name
      const fileName = attachment.name || 'download';

      // Create temporary file path in cache directory
      const downloadDest = `${FileSystem.cacheDirectory}${Date.now()}_${fileName}`;

      console.log('[PurchaseOrderApproval] Downloading to:', downloadDest);

      // Download file with authentication using expo-file-system
      const downloadResult = await FileSystem.downloadAsync(
        downloadUrl,
        downloadDest,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      console.log(
        '[PurchaseOrderApproval] Download successful:',
        downloadResult.uri,
      );

      // On Android, get a content URI that can be opened by other apps
      if (Platform.OS === 'android') {
        const contentUri = await FileSystem.getContentUriAsync(
          downloadResult.uri,
        );
        console.log('[PurchaseOrderApproval] Content URI:', contentUri);

        await SessionGuardService.runExternalActivity(
          'purchase_order_attachment_viewer',
          () => Linking.openURL(contentUri),
        );
      } else {
        // On iOS, use the file URI directly
        await SessionGuardService.runExternalActivity(
          'purchase_order_attachment_viewer',
          () => Linking.openURL(downloadResult.uri),
        );
      }
    } catch (error: any) {
      console.error('[PurchaseOrderApproval] Error opening attachment:', error);
      Alert.alert(
        'Error',
        'Failed to download or open file. Please try again.',
      );
    }
  };

  const getFileIcon = (mimeType?: string | null, fileName?: string | null) => {
    const name = fileName?.toLowerCase() || '';
    const mime = mimeType?.toLowerCase() || '';
    if (mime.includes('pdf') || name.endsWith('.pdf')) return 'document-text';
    if (mime.includes('image') || name.match(/\.(jpg|jpeg|png|gif|webp)$/))
      return 'image';
    if (mime.includes('word') || name.match(/\.(doc|docx)$/)) return 'document';
    if (
      mime.includes('excel') ||
      mime.includes('spreadsheet') ||
      name.match(/\.(xls|xlsx)$/)
    )
      return 'grid';
    return 'attach';
  };

  const formatFileSize = (bytes?: number | null) => {
    if (!bytes) return '';
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  };

  const fetchOrderDetail = async (id: number) => {
    try {
      setLoading(true);
      console.log('[PurchaseOrderApproval] Fetching order detail:', id);
      const response = await ApiService.get(`/purchase/orders/${id}`);

      if (response.success && response.data && response.data.data) {
        const detailData = response.data.data;
        const attachments = detailData.attachments || [];
        console.log(
          '[PurchaseOrderApproval] Attachments count:',
          attachments.length,
        );
        setSelectedOrder({...detailData, attachments});
        setShowOrderDetail(true);
      } else {
        Alert.alert(
          'Error',
          response.error || response.message || 'Failed to load order details',
        );
      }
    } catch (error: any) {
      console.error(
        '[PurchaseOrderApproval] Error fetching order details:',
        error,
      );
      Alert.alert('Error', error.message || 'Failed to load order details');
    } finally {
      setLoading(false);
    }
  };

  const handleApproveReject = (
    orderId: number,
    decision: 'APPROVED' | 'REJECTED',
  ) => {
    setProcessingOrderId(orderId);
    setApprovalDecision(decision);
    setApprovalComments('');
    setShowApprovalModal(true);
  };

  const submitApproval = async () => {
    if (!processingOrderId || !approvalDecision) return;

    try {
      setActionLoading(true);
      setShowApprovalModal(false);

      const response = await ApiService.post(
        `/purchase/orders/${processingOrderId}/approve`,
        {
          decision: approvalDecision,
          comments: approvalComments,
        },
      );

      if (response.success) {
        Alert.alert(
          'Success',
          `Order ${approvalDecision.toLowerCase()} successfully`,
        );
        onRefresh();
      } else {
        Alert.alert(
          'Error',
          response.error ||
            response.message ||
            `Failed to ${approvalDecision.toLowerCase()} order`,
        );
      }
    } catch (error: any) {
      Alert.alert(
        'Error',
        error.message || `Failed to ${approvalDecision?.toLowerCase()} order`,
      );
    } finally {
      setActionLoading(false);
      setProcessingOrderId(null);
      setApprovalDecision(null);
      setApprovalComments('');
    }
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
        style={{borderLeftWidth: 4, borderLeftColor: colors.warning}}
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
            style={{backgroundColor: `${String(colors.warning)}20`}}
          >
            <Text size={10} semibold style={{color: colors.warning}}>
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

        {item.created_by_name && (
          <Block row marginTop={sizes.xs}>
            <Text size={11} color={colors.info}>
              Created by: {item.created_by_name}
            </Text>
          </Block>
        )}
      </Block>
    </Pressable>
  );

  const renderOrderDetailModal = () => {
    if (!selectedOrder) return null;

    const {
      order,
      lines,
      bill_to_address,
      ship_to_address,
      summary,
      attachments,
    } = selectedOrder;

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
                      backgroundColor: `${String(colors.warning)}20`,
                      marginLeft: 'auto',
                    }}
                  >
                    <Text semibold style={{color: colors.warning}}>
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
              {Array.isArray(attachments) && attachments.length > 0 && (
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  marginBottom={sizes.sm}
                  style={{backgroundColor: colors.background}}
                >
                  <Text h5 semibold marginBottom={sizes.sm}>
                    Attachments ({attachments.length})
                  </Text>

                  {attachments.map((attachment: Attachment, index: number) => (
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
                  ))}
                </Block>
              )}

              {/* Summary */}
              {summary && (
                <Block
                  padding={sizes.sm}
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

              {/* Bottom spacing */}
              <Block flex={0} style={{height: sizes.sm}} />
            </ScrollView>

            {/* Approve / Reject buttons — outside scroll, always visible */}
            <Block
              flex={0}
              row
              justify="space-between"
              padding={sizes.sm}
              marginBottom={sizes.navBar}
              style={{
                backgroundColor: colors.card,
                borderTopWidth: 1,
                borderTopColor: `${String(colors.gray)}20`,
              }}
            >
              <Button
                flex={1}
                gradient={gradients.danger}
                onPress={() => {
                  setShowOrderDetail(false);
                  handleApproveReject(order.po_hdr_id, 'REJECTED');
                }}
                marginRight={sizes.xs}
              >
                <Text white semibold size={13}>
                  REJECT
                </Text>
              </Button>

              <Button
                flex={1}
                gradient={gradients.success}
                onPress={() => {
                  setShowOrderDetail(false);
                  handleApproveReject(order.po_hdr_id, 'APPROVED');
                }}
                marginLeft={sizes.xs}
              >
                <Text white semibold size={13}>
                  APPROVE
                </Text>
              </Button>
            </Block>
          </Block>
        </Block>
      </Modal>
    );
  };

  const renderApprovalModal = () => (
    <Modal
      visible={showApprovalModal}
      animationType="fade"
      transparent={true}
      onRequestClose={() => setShowApprovalModal(false)}
    >
      <Block
        flex={1}
        color="rgba(0,0,0,0.5)"
        justify="center"
        align="center"
        padding={sizes.padding}
      >
        <Block
          flex={0}
          card
          padding={sizes.sm}
          style={{width: '90%', maxWidth: 400, backgroundColor: colors.card}}
        >
          <Text h6 semibold marginBottom={sizes.xs}>
            {approvalDecision === 'APPROVED' ? 'Approve Order' : 'Reject Order'}
          </Text>

          <Text size={12} marginBottom={sizes.sm} color={colors.gray}>
            Please provide comments (optional):
          </Text>

          <TextInput
            value={approvalComments}
            onChangeText={setApprovalComments}
            placeholder="Enter comments..."
            placeholderTextColor={colors.gray}
            multiline
            numberOfLines={3}
            style={{
              borderWidth: 1,
              borderColor: colors.gray,
              borderRadius: sizes.s,
              padding: sizes.xs,
              marginBottom: sizes.sm,
              minHeight: 70,
              color: colors.text,
            }}
          />

          <Block flex={0} row justify="space-between" marginTop={sizes.sm}>
            <Block flex={1} marginRight={sizes.xs}>
              <Button
                outlined
                gray
                onPress={() => {
                  setShowApprovalModal(false);
                  setApprovalComments('');
                  setProcessingOrderId(null);
                  setApprovalDecision(null);
                }}
                style={{paddingVertical: 8}}
              >
                <Text semibold size={11}>
                  Cancel
                </Text>
              </Button>
            </Block>

            <Block flex={1} marginLeft={sizes.xs}>
              <Button
                gradient={
                  approvalDecision === 'APPROVED'
                    ? gradients.success
                    : gradients.danger
                }
                onPress={submitApproval}
                style={{paddingVertical: 8}}
              >
                <Text white semibold size={11}>
                  {approvalDecision === 'APPROVED' ? 'Approve' : 'Reject'}
                </Text>
              </Button>
            </Block>
          </Block>
        </Block>
      </Block>
    </Modal>
  );

  if (loading && orders.length === 0) {
    return (
      <Block safe flex={1} justify="center" align="center">
        <ActivityIndicator size="large" color={colors.primary} />
        <Text p marginTop={sizes.sm}>
          Loading pending orders...
        </Text>
      </Block>
    );
  }

  return (
    <Block safe flex={1}>
      <Block flex={1} paddingHorizontal={sizes.padding}>
        <Block
          row
          justify="space-between"
          align="center"
          marginVertical={sizes.sm}
        >
          <Text h4 semibold>
            Purchase Order Approval
          </Text>
        </Block>

        {orders.length === 0 ? (
          <Block flex={1} justify="center" align="center">
            <Ionicons
              name="checkmark-done-circle-outline"
              size={80}
              color={colors.gray}
            />
            <Text h5 marginTop={sizes.sm} color={colors.gray}>
              No pending orders
            </Text>
            <Text p marginTop={sizes.xs} color={colors.gray}>
              All orders have been processed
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

      {renderOrderDetailModal()}
      {renderApprovalModal()}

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

export default PurchaseOrderApproval;
