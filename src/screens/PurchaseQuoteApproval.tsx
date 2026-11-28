import React, {useState, useCallback, useRef} from 'react';
import {
  Alert,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  TextInput,
  Modal,
  View,
  FlatList,
  Linking,
  Platform,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';

import {useTheme, useTranslation} from '../hooks';
import {Block, Button, Text} from '../components';
import PurchaseQuoteService from '../services/PurchaseQuoteService';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';
import {formatDateDisplay} from '../config/dateUtils';
import {useNavigation} from '@react-navigation/core';
import fileUploadService from '../services/FileUploadService';
import SessionGuardService from '../services/SessionGuardService';

// Base URL for file downloads
const FILE_BASE_URL = 'https://jrkerpaspire.in';

interface PendingQuote {
  quotation_hdr_id: number;
  quotation_no: string;
  quotation_date: string;
  supplier_name: string;
  supplier_site_name?: string;
  quote_grand_total: number;
  quote_status: string;
  remarks?: string;
  created_at: string;
  created_by_name?: string;
  delivery_date?: string;
  has_attachments?: boolean;
  attachments_count?: number;
  attachment_details?: {
    api_uploads: number;
    web_uploads: number;
  };
}

interface QuoteLine {
  line_no: number;
  product_id: number;
  product_code: string;
  product_name: string;
  concatenated_product: string;
  qty: number;
  uom_code?: string;
  unit_price: number;
  discount_percentage: number;
  discount_amount: number;
  line_sub_total: number;
  tax_amount: number;
  line_total: number;
  hsn_code_name?: string;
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

interface QuoteDetail extends PendingQuote {
  quote_lines?: QuoteLine[];
  quote_sub_total?: number;
  quote_tax_total?: number;
  quote_discount_total?: number;
  bill_to_address?: string;
  ship_to_address?: string;
  payment_term_name?: string;
  delivery_term_name?: string;
  packing_charges?: number;
  insurance_charges?: number;
  unloading_charges?: number;
  transport_charges?: number;
  other_frieght_amount?: number;
  other_tax_amount?: number;
  attachments?: Attachment[];
}

const PurchaseQuoteApproval = () => {
  const {t} = useTranslation();
  const {colors, sizes, gradients} = useTheme();

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const navigation = useNavigation();
  const [loadingMore, setLoadingMore] = useState(false);
  const [quotes, setQuotes] = useState<PendingQuote[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const onEndReachedDuringMomentum = useRef(false);

  // Detail modal state
  const [showQuoteDetail, setShowQuoteDetail] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState<QuoteDetail | null>(null);
  const [processingApproval, setProcessingApproval] = useState(false);

  // Reject modal state
  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  // Previous-costs cache & modal state (price history)
  const [prevCostsByProduct, setPrevCostsByProduct] = useState<
    Record<number, any[]>
  >({});
  const [prevCostsLoadingIds, setPrevCostsLoadingIds] = useState<Set<number>>(
    new Set(),
  );
  const [showPrevCostsModal, setShowPrevCostsModal] = useState(false);
  const [activePrevProductId, setActivePrevProductId] = useState<number | null>(
    null,
  );

  useFocusEffect(
    useCallback(() => {
      setPage(1);
      setHasMore(true);
      fetchPendingQuotes(1, false);
    }, []),
  );

  const fetchPendingQuotes = async (
    pageNum: number = 1,
    append: boolean = false,
  ) => {
    if (append) {
      setLoadingMore(true);
    } else if (pageNum === 1) {
      setLoading(true);
    }

    try {
      console.log(
        '[PurchaseQuoteApproval] Fetching all quotes, page:',
        pageNum,
      );

      // Use getAllPurchaseQuotations and filter for INITIATED status
      const response = await ApiService.get(
        `/purchase/quotes/all?page=${pageNum}&per_page=50`,
      );
      console.log('[PurchaseQuoteApproval] Response:', response);

      // Extract quotes from nested ApiService response structure
      // ApiService returns: {success, data: {status, data: [...], pagination, message}, message}
      let quotesData: PendingQuote[] = [];
      if (response?.data?.data && Array.isArray(response.data.data)) {
        // Filter for INITIATED status only
        quotesData = response.data.data.filter(
          (q: any) => q.quote_status === 'INITIATED',
        );
      }

      // Ensure newest quotes show first (descending by id / created order)
      if (Array.isArray(quotesData) && quotesData.length > 0) {
        quotesData.sort(
          (a: any, b: any) =>
            (b.quotation_hdr_id || 0) - (a.quotation_hdr_id || 0),
        );
      }

      console.log(
        '[PurchaseQuoteApproval] Total quotes:',
        response?.data?.data?.length || 0,
      );
      console.log(
        '[PurchaseQuoteApproval] Initiated quotes (sorted desc):',
        quotesData.length,
      );

      if (append) {
        const map = new Map();
        quotes.forEach((q) => map.set(q.quotation_hdr_id, q));
        quotesData.forEach((q) => map.set(q.quotation_hdr_id, q));
        setQuotes(Array.from(map.values()));
      } else {
        setQuotes(quotesData);
      }

      // Update pagination state from backend response
      if (response?.data?.pagination) {
        setHasMore(response.data.pagination.has_more);
      } else {
        setHasMore(false);
      }
    } catch (error: any) {
      console.error('[PurchaseQuoteApproval] Error fetching quotes:', error);
      if (!append) {
        Alert.alert('Error', error.message || 'Failed to load quotes');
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
    fetchPendingQuotes(1, false);
  };

  const handleQuotePress = async (quote: PendingQuote) => {
    // If the quote already has line items, show it directly
    if (
      (quote as QuoteDetail).quote_lines &&
      Array.isArray((quote as QuoteDetail).quote_lines)
    ) {
      setSelectedQuote(quote as QuoteDetail);
      setShowQuoteDetail(true);
      return;
    }

    // Fetch the detailed quote using getPurchaseQuotationByID
    setLoading(true);
    try {
      console.log(
        '[PurchaseQuoteApproval] Fetching quote details:',
        quote.quotation_hdr_id,
      );
      const response = await ApiService.get(
        `/purchase/quotes/${quote.quotation_hdr_id}`,
      );
      console.log('[PurchaseQuoteApproval] Quote details response:', response);

      // ApiService returns: {success, data: {status, data: {...}, message}, message}
      if (response?.data?.status === 'success' && response.data.data) {
        const detailData = response.data.data;

        // detailData structure: {quotation, lines, bill_to_address, ship_to_address, attachments, summary}
        const header = detailData.quotation;
        const lines = detailData.lines || [];
        const attachments = detailData.attachments || [];

        console.log(
          '[PurchaseQuoteApproval] Parsed header:',
          header?.quotation_no,
        );
        console.log('[PurchaseQuoteApproval] Lines count:', lines.length);
        console.log(
          '[PurchaseQuoteApproval] Attachments count:',
          attachments.length,
        );

        const quoteDetail: QuoteDetail = {
          ...quote,
          ...header,
          quote_lines: lines,
          bill_to_address: detailData.bill_to_address,
          ship_to_address: detailData.ship_to_address,
          quote_sub_total:
            detailData.summary?.subtotal || header.quote_sub_total,
          quote_tax_total:
            detailData.summary?.tax_total || header.quote_tax_total,
          attachments: attachments,
        };

        setSelectedQuote(quoteDetail);
        setShowQuoteDetail(true);

        // preload previous-costs for lines so inline "Last PVS" is available immediately
        if (Array.isArray(lines)) {
          lines.forEach((ln: any) => {
            if (ln && ln.product_id) loadPrevCosts(ln.product_id);
          });
        }
      } else {
        Alert.alert(
          'Error',
          response?.data?.message ||
            response?.message ||
            'Failed to load quote details',
        );
      }
    } catch (error: any) {
      console.error(
        '[PurchaseQuoteApproval] Error fetching quote details:',
        error,
      );
      Alert.alert('Error', error.message || 'Failed to load quote details');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAttachment = async (attachment: Attachment) => {
    try {
      let downloadUrl = '';

      // If attachment has an ID (from files_t table), use the download API endpoint
      if (attachment.id) {
        downloadUrl = `${FILE_BASE_URL}/api/files/${attachment.id}/download`;
        console.log('[PurchaseQuoteApproval] Opening via API:', downloadUrl);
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
        console.log('[PurchaseQuoteApproval] Opening attachment:', downloadUrl);
      }

      // Get auth token for authenticated request
      const token = await TokenService.getToken();

      // Extract file name
      const fileName = attachment.file_name || attachment.name || 'download';

      // Create temporary file path in cache directory
      const downloadDest = `${FileSystem.cacheDirectory}${Date.now()}_${fileName}`;

      console.log('[PurchaseQuoteApproval] Downloading to:', downloadDest);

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
        '[PurchaseQuoteApproval] Download successful:',
        downloadResult.uri,
      );

      // On Android, get a content URI that can be opened by other apps
      if (Platform.OS === 'android') {
        const contentUri = await FileSystem.getContentUriAsync(
          downloadResult.uri,
        );
        console.log('[PurchaseQuoteApproval] Content URI:', contentUri);

        await SessionGuardService.runExternalActivity(
          'purchase_quote_attachment_viewer',
          () => Linking.openURL(contentUri),
        );
      } else {
        // On iOS, use the file URI directly
        await SessionGuardService.runExternalActivity(
          'purchase_quote_attachment_viewer',
          () => Linking.openURL(downloadResult.uri),
        );
      }
    } catch (error: any) {
      console.error('[PurchaseQuoteApproval] Error opening attachment:', error);
      Alert.alert(
        'Error',
        'Failed to download or open file. Please try again.',
      );
    }
  };

  const getFileIcon = (mimeType?: string, fileName?: string) => {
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

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  };

  /**
   * Load previous costs for a product (cached)
   */
  const loadPrevCosts = async (productId: number | null) => {
    if (!productId) return;
    // already cached
    if (prevCostsByProduct[productId]) return;

    setPrevCostsLoadingIds((prev) => new Set(prev).add(productId));
    try {
      const response =
        await PurchaseQuoteService.getProductPreviousCost(productId);
      const data = response && response.data ? response.data : response;
      setPrevCostsByProduct((prev) => ({
        ...prev,
        [productId]: Array.isArray(data) ? data : [],
      }));
    } catch (err) {
      console.error(
        '[PurchaseQuoteApproval] Error loading prev costs for',
        productId,
        err,
      );
      setPrevCostsByProduct((prev) => ({...prev, [productId]: []}));
    } finally {
      setPrevCostsLoadingIds((prev) => {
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

  const handleApprove = async (
    quote: QuoteDetail,
    action: 'approve' | 'reject',
  ) => {
    if (!quote) return;

    if (action === 'reject') {
      // Show reject modal for reason input
      setSelectedQuote(quote);
      setRejectReason('');
      setRejectModalVisible(true);
      return;
    }

    Alert.alert(
      'Approve Quote',
      `Are you sure you want to approve "${quote.quotation_no}"?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Approve',
          style: 'default',
          onPress: async () => {
            setProcessingApproval(true);
            try {
              console.log(
                '[PurchaseQuoteApproval] Approving quote:',
                quote.quotation_hdr_id,
              );
              // Use existing approve endpoint with decision parameter
              const response = await ApiService.post(
                `/purchase/quote/${quote.quotation_hdr_id}/approve`,
                {decision: 'APPROVED'},
              );

              // Be tolerant to different ApiService response shapes
              const ok =
                response?.status === 'success' ||
                response?.success === true ||
                response?.data?.status === 'success' ||
                response?.data?.status === 'success';
              if (ok) {
                Alert.alert('Success', 'Quote approved successfully', [
                  {
                    text: 'OK',
                    onPress: () => {
                      setShowQuoteDetail(false);
                      setSelectedQuote(null);
                      setPage(1);
                      setHasMore(true);
                      fetchPendingQuotes(1, false);
                    },
                  },
                ]);
              } else {
                Alert.alert(
                  'Error',
                  response?.message ||
                    response?.data?.message ||
                    'Failed to approve quote',
                );
              }
            } catch (error: any) {
              console.error(
                '[PurchaseQuoteApproval] Error approving quote:',
                error,
              );
              Alert.alert('Error', error.message || 'Failed to approve quote');
            } finally {
              setProcessingApproval(false);
            }
          },
        },
      ],
    );
  };

  const handleRejectConfirm = async () => {
    if (!selectedQuote) return;

    if (!rejectReason.trim()) {
      Alert.alert('Error', 'Please enter a rejection reason');
      return;
    }

    setProcessingApproval(true);
    try {
      console.log(
        '[PurchaseQuoteApproval] Rejecting quote:',
        selectedQuote.quotation_hdr_id,
      );
      // Use existing approve endpoint with decision=REJECTED and comments
      const response = await ApiService.post(
        `/purchase/quote/${selectedQuote.quotation_hdr_id}/approve`,
        {
          decision: 'REJECTED',
          comments: rejectReason,
        },
      );

      // tolerate multiple ApiService response shapes (success | data.status | success flag)
      const ok =
        response?.status === 'success' ||
        response?.success === true ||
        response?.data?.status === 'success' ||
        response?.data?.success === true;
      if (ok) {
        setRejectModalVisible(false);
        Alert.alert('Success', 'Quote rejected', [
          {
            text: 'OK',
            onPress: () => {
              setShowQuoteDetail(false);
              setSelectedQuote(null);
              setPage(1);
              setHasMore(true);
              // ensure pending list refreshes immediately
              fetchPendingQuotes(1, false);
            },
          },
        ]);
      } else {
        Alert.alert(
          'Error',
          response?.message ||
            response?.data?.message ||
            'Failed to reject quote',
        );
      }
    } catch (error: any) {
      console.error('[PurchaseQuoteApproval] Error rejecting quote:', error);
      Alert.alert('Error', error.message || 'Failed to reject quote');
    } finally {
      setProcessingApproval(false);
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

  const renderQuoteCard = ({item}: {item: PendingQuote}) => (
    <Block flex={0} marginBottom={sizes.sm}>
      {/* Card */}
      <Pressable
        onPress={() => handleQuotePress(item)}
        style={{
          backgroundColor: colors.card,
          borderRadius: sizes.cardRadius,
          padding: sizes.sm,
          borderLeftWidth: 4,
          borderLeftColor: getStatusColor(item.quote_status),
        }}
      >
        <Block
          flex={0}
          row
          justify="space-between"
          align="center"
          marginBottom={sizes.xs}
        >
          <Text h5 semibold>
            {item.quotation_no}
          </Text>
          <Block
            flex={0}
            padding={sizes.xs}
            radius={sizes.cardRadius}
            style={{
              backgroundColor: String(getStatusColor(item.quote_status)) + '20',
            }}
          >
            <Text
              size={12}
              semibold
              style={{color: getStatusColor(item.quote_status)}}
            >
              {item.quote_status}
            </Text>
          </Block>
        </Block>

        {item.supplier_name && (
          <Block flex={0} marginBottom={sizes.xs}>
            <Text semibold>{item.supplier_name}</Text>
            {item.supplier_site_name && (
              <Text size={12} gray>
                {item.supplier_site_name}
              </Text>
            )}
          </Block>
        )}

        <Block flex={0} row justify="space-between" marginBottom={sizes.xs}>
          <Block flex={0}>
            <Text size={12} gray>
              Quote Date
            </Text>
            <Text size={13}>{formatDateDisplay(item.quotation_date)}</Text>
          </Block>
          {item.delivery_date && (
            <Block flex={0}>
              <Text size={12} gray>
                Delivery Date
              </Text>
              <Text size={13}>{formatDateDisplay(item.delivery_date)}</Text>
            </Block>
          )}
        </Block>

        <Block flex={0} row justify="space-between">
          <Block flex={1}>
            <Text size={12} gray>
              Created:{' '}
              {new Date(
                item.created_at || item.quotation_date,
              ).toLocaleString()}
            </Text>
          </Block>
          {item.quote_grand_total !== null && (
            <Block flex={0}>
              <Text semibold primary>
                ₹{parseFloat(item.quote_grand_total.toString()).toFixed(2)}
              </Text>
            </Block>
          )}
        </Block>

        {item.created_by_name && (
          <Text size={12} gray marginTop={sizes.xs}>
            Created by: {item.created_by_name}
          </Text>
        )}

        {/* Attachment indicator */}
        {item.has_attachments &&
          item.attachments_count &&
          item.attachments_count > 0 && (
            <Block flex={0} row align="center" marginTop={sizes.xs}>
              <Ionicons name="attach" size={14} color={colors.primary} />
              <Text size={12} primary marginLeft={4}>
                {item.attachments_count} attachment
                {item.attachments_count > 1 ? 's' : ''}
              </Text>
            </Block>
          )}
      </Pressable>

      {/* Action Button - View Details */}
      <Block flex={0} row paddingHorizontal={sizes.sm} marginTop={sizes.xs}>
        <Button
          flex={1}
          gradient={gradients.primary}
          onPress={() => handleQuotePress(item)}
        >
          <Text white semibold size={12}>
            VIEW DETAILS
          </Text>
        </Button>
      </Block>
    </Block>
  );

  const renderQuoteDetail = () => {
    if (!showQuoteDetail || !selectedQuote) {
      return null;
    }

    return (
      <Modal
        visible={showQuoteDetail}
        animationType="slide"
        transparent
        onRequestClose={() => setShowQuoteDetail(false)}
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
                Quote Details
              </Text>

              <Pressable
                onPress={() => setShowQuoteDetail(false)}
                disabled={processingApproval}
              >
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
                contentContainerStyle={{padding: sizes.sm}}
              >
                {/* Quote Info */}
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  style={{
                    backgroundColor: colors.background,
                    marginBottom: sizes.sm,
                  }}
                >
                  <Text h5 semibold marginBottom={sizes.s}>
                    {String(selectedQuote.quotation_no)}
                  </Text>

                  <Block row marginBottom={sizes.xs}>
                    <Text gray style={{flex: 1}}>
                      Status:
                    </Text>
                    <Text
                      semibold
                      style={{
                        flex: 2,
                        color: getStatusColor(selectedQuote.quote_status),
                      }}
                    >
                      {String(selectedQuote.quote_status ?? 'N/A')}
                    </Text>
                  </Block>

                  {selectedQuote.supplier_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Supplier:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {String(selectedQuote.supplier_name)}
                      </Text>
                    </Block>
                  )}

                  <Block row marginBottom={sizes.xs}>
                    <Text gray style={{flex: 1}}>
                      Quote Date:
                    </Text>
                    <Text semibold style={{flex: 2}}>
                      {selectedQuote.quotation_date
                        ? formatDateDisplay(selectedQuote.quotation_date)
                        : 'N/A'}
                    </Text>
                  </Block>

                  {selectedQuote.delivery_date && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Delivery Date:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {formatDateDisplay(selectedQuote.delivery_date)}
                      </Text>
                    </Block>
                  )}

                  {selectedQuote.created_by_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Created By:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {String(selectedQuote.created_by_name)}
                      </Text>
                    </Block>
                  )}

                  {selectedQuote.payment_term_name && (
                    <Block row marginBottom={sizes.xs}>
                      <Text gray style={{flex: 1}}>
                        Payment Term:
                      </Text>
                      <Text semibold style={{flex: 2}}>
                        {String(selectedQuote.payment_term_name)}
                      </Text>
                    </Block>
                  )}

                  {/* Additional Details (mirrors PurchaseQuoteList) */}
                  {(selectedQuote.organization_name ||
                    selectedQuote.project_name ||
                    selectedQuote.source ||
                    selectedQuote.reference_number ||
                    selectedQuote.payment_method_name ||
                    selectedQuote.delivery_term_name ||
                    selectedQuote.insurance_term_name) && (
                    <Block
                      flex={0}
                      radius={sizes.cardRadius}
                      style={{
                        backgroundColor: colors.background,
                        marginBottom: sizes.sm,
                        marginTop: sizes.sm,
                      }}
                    >
                      <Text h5 semibold marginBottom={sizes.sm}>
                        Additional Details
                      </Text>

                      {selectedQuote.organization_name && (
                        <Block row marginBottom={sizes.xs}>
                          <Text gray style={{flex: 1}}>
                            Organization:
                          </Text>
                          <Text semibold style={{flex: 2}}>
                            {String(selectedQuote.organization_name)}
                          </Text>
                        </Block>
                      )}

                      {selectedQuote.project_name && (
                        <Block row marginBottom={sizes.xs}>
                          <Text gray style={{flex: 1}}>
                            Project:
                          </Text>
                          <Text semibold style={{flex: 2}}>
                            {String(selectedQuote.project_name)}
                          </Text>
                        </Block>
                      )}

                      {selectedQuote.source && (
                        <Block row marginBottom={sizes.xs}>
                          <Text gray style={{flex: 1}}>
                            Source:
                          </Text>
                          <Text semibold style={{flex: 2}}>
                            {String(selectedQuote.source)}
                          </Text>
                        </Block>
                      )}

                      {selectedQuote.reference_number && (
                        <Block row marginBottom={sizes.xs}>
                          <Text gray style={{flex: 1}}>
                            Reference No:
                          </Text>
                          <Text semibold style={{flex: 2}}>
                            {String(selectedQuote.reference_number)}
                          </Text>
                        </Block>
                      )}

                      {selectedQuote.payment_method_name && (
                        <Block row marginBottom={sizes.xs}>
                          <Text gray style={{flex: 1}}>
                            Payment Method:
                          </Text>
                          <Text semibold style={{flex: 2}}>
                            {String(selectedQuote.payment_method_name)}
                          </Text>
                        </Block>
                      )}

                      {selectedQuote.delivery_term_name && (
                        <Block row marginBottom={sizes.xs}>
                          <Text gray style={{flex: 1}}>
                            Delivery Term:
                          </Text>
                          <Text semibold style={{flex: 2}}>
                            {String(selectedQuote.delivery_term_name)}
                          </Text>
                        </Block>
                      )}

                      {selectedQuote.insurance_term_name && (
                        <Block row marginBottom={sizes.xs}>
                          <Text gray style={{flex: 1}}>
                            Insurance Term:
                          </Text>
                          <Text semibold style={{flex: 2}}>
                            {String(selectedQuote.insurance_term_name)}
                          </Text>
                        </Block>
                      )}
                    </Block>
                  )}

                  {/* Address Details (combine if identical) */}
                  {(selectedQuote.bill_to_address ||
                    selectedQuote.ship_to_address) && (
                    <Block
                      flex={0}
                      radius={sizes.cardRadius}
                      marginBottom={sizes.sm}
                      style={{backgroundColor: colors.background}}
                    >
                      <Text h5 semibold marginBottom={sizes.sm}>
                        Address Details
                      </Text>

                      {(() => {
                        const bill = String(
                          selectedQuote.bill_to_address || '',
                        ).trim();
                        const ship = String(
                          selectedQuote.ship_to_address || '',
                        ).trim();
                        const addressesSame = bill && ship && bill === ship;

                        if (addressesSame) {
                          return (
                            <>
                              <Text size={12} gray marginBottom={sizes.sm}>
                                (Ship to Address and bill to address is same)
                              </Text>
                              <Block marginBottom={sizes.sm}>
                                <Text gray size={12} marginBottom={sizes.xs}>
                                  Ship To Address:
                                </Text>
                                <Text size={12}>{bill}</Text>
                              </Block>
                            </>
                          );
                        }

                        return (
                          <>
                            {selectedQuote.bill_to_address && (
                              <Block marginBottom={sizes.sm}>
                                <Text gray size={12} marginBottom={sizes.xs}>
                                  Bill To Address:
                                </Text>
                                <Text size={12}>
                                  {String(selectedQuote.bill_to_address)}
                                </Text>
                              </Block>
                            )}

                            {selectedQuote.ship_to_address && (
                              <Block>
                                <Text gray size={12} marginBottom={sizes.xs}>
                                  Ship To Address:
                                </Text>
                                <Text size={12}>
                                  {String(selectedQuote.ship_to_address)}
                                </Text>
                              </Block>
                            )}
                          </>
                        );
                      })()}
                    </Block>
                  )}
                </Block>

                {/* Quote Items */}
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  style={{
                    backgroundColor: colors.background,
                    marginBottom: sizes.sm,
                  }}
                >
                  <Text h5 semibold marginBottom={sizes.sm}>
                    Quote Items
                  </Text>

                  {Array.isArray(selectedQuote.quote_lines) &&
                  selectedQuote.quote_lines.length > 0 ? (
                    selectedQuote.quote_lines.map(
                      (line: QuoteLine, index: number) => (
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
                          <Block
                            row
                            justify="space-between"
                            marginBottom={sizes.xs}
                          >
                            <Text semibold style={{flex: 1}}>
                              {String(
                                line.product_name ??
                                  line.concatenated_product ??
                                  'Unknown Product',
                              )}
                            </Text>
                            <Text semibold primary>
                              ₹{Number(line.line_total ?? 0).toFixed(2)}
                            </Text>
                          </Block>

                          {/* Code */}
                          {line.product_code && (
                            <Text size={11} gray marginBottom={sizes.xs}>
                              Code: {String(line.product_code)}
                            </Text>
                          )}

                          {/* HSN */}
                          {line.hsn_code_name && (
                            <Text size={11} gray marginBottom={sizes.xs}>
                              HSN: {String(line.hsn_code_name)}
                            </Text>
                          )}

                          {/* Qty */}
                          <Block
                            row
                            justify="space-between"
                            marginBottom={sizes.xs}
                          >
                            <Text size={12}>
                              Qty: {Number(line.qty ?? 0)} {line.uom_code || ''}
                            </Text>
                            <Text size={12}>
                              @ ₹{Number(line.unit_price ?? 0).toFixed(2)}
                            </Text>
                          </Block>

                          {/* Inline previous-cost (last PVS) + History button */}
                          <Block row align="center" marginBottom={sizes.xs}>
                            {line.product_id &&
                              prevCostsByProduct[line.product_id] &&
                              prevCostsByProduct[line.product_id].length >
                                0 && (
                                <Text size={11} gray>
                                  • Last PVS: ₹
                                  {Number(
                                    prevCostsByProduct[line.product_id][0]
                                      .pvs_cost,
                                  ).toFixed(2)}{' '}
                                  on{' '}
                                  {formatDateDisplay(
                                    new Date(
                                      prevCostsByProduct[line.product_id][0]
                                        .supplier_invoice_date,
                                    ),
                                  )}
                                </Text>
                              )}

                            <TouchableOpacity
                              onPress={() =>
                                openPrevCostsForProduct(line.product_id)
                              }
                              style={{marginLeft: sizes.xs}}
                            >
                              <Text size={11} color={colors.primary}>
                                History
                              </Text>
                            </TouchableOpacity>
                          </Block>

                          {(Number(line.discount_percentage || 0) > 0 ||
                            Number(line.discount_amount || 0) > 0) && (
                            <Block
                              row
                              justify="space-between"
                              marginBottom={sizes.xs}
                            >
                              <Text size={11} gray>
                                Discount:
                              </Text>
                              <Text size={12}>
                                {Number(line.discount_percentage || 0) > 0
                                  ? `${Number(line.discount_percentage)}%`
                                  : `₹${Number(line.discount_amount || 0).toFixed(2)}`}
                              </Text>
                            </Block>
                          )}

                          {Number(
                            line.tax_amount || (line as any).tax_amount || 0,
                          ) > 0 && (
                            <Block row justify="space-between">
                              <Text size={11} gray>
                                Tax:{' '}
                                {String((line as any).tax_group_name || '')}
                              </Text>
                              <Text size={12} primary>
                                ₹
                                {Number(
                                  line.tax_amount ||
                                    (line as any).tax_amount ||
                                    0,
                                ).toFixed(2)}
                              </Text>
                            </Block>
                          )}
                        </Block>
                      ),
                    )
                  ) : (
                    <Text gray align="center">
                      No items in this quote
                    </Text>
                  )}
                </Block>

                {/* Additional Charges */}
                {(Number(selectedQuote.packing_charges || 0) > 0 ||
                  Number(selectedQuote.insurance_charges || 0) > 0 ||
                  Number(selectedQuote.unloading_charges || 0) > 0 ||
                  Number(selectedQuote.transport_charges || 0) > 0 ||
                  Number(selectedQuote.other_frieght_amount || 0) > 0 ||
                  Number(selectedQuote.other_tax_amount || 0) > 0) && (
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

                    {Number(selectedQuote.packing_charges || 0) > 0 && (
                      <Block
                        row
                        justify="space-between"
                        marginBottom={sizes.xs}
                      >
                        <Text gray>Packing Charges:</Text>
                        <Text semibold>
                          ₹
                          {Number(selectedQuote.packing_charges || 0).toFixed(
                            2,
                          )}
                        </Text>
                      </Block>
                    )}

                    {Number(selectedQuote.insurance_charges || 0) > 0 && (
                      <Block
                        row
                        justify="space-between"
                        marginBottom={sizes.xs}
                      >
                        <Text gray>Insurance Charges:</Text>
                        <Text semibold>
                          ₹
                          {Number(selectedQuote.insurance_charges || 0).toFixed(
                            2,
                          )}
                        </Text>
                      </Block>
                    )}

                    {Number(selectedQuote.unloading_charges || 0) > 0 && (
                      <Block
                        row
                        justify="space-between"
                        marginBottom={sizes.xs}
                      >
                        <Text gray>Unloading Charges:</Text>
                        <Text semibold>
                          ₹
                          {Number(selectedQuote.unloading_charges || 0).toFixed(
                            2,
                          )}
                        </Text>
                      </Block>
                    )}

                    {Number(selectedQuote.transport_charges || 0) > 0 && (
                      <Block
                        row
                        justify="space-between"
                        marginBottom={sizes.xs}
                      >
                        <Text gray>Transport Charges:</Text>
                        <Text semibold>
                          ₹
                          {Number(selectedQuote.transport_charges || 0).toFixed(
                            2,
                          )}
                        </Text>
                      </Block>
                    )}

                    {Number(selectedQuote.other_frieght_amount || 0) > 0 && (
                      <Block
                        row
                        justify="space-between"
                        marginBottom={sizes.xs}
                      >
                        <Text gray>Other Freight:</Text>
                        <Text semibold>
                          ₹
                          {Number(
                            selectedQuote.other_frieght_amount || 0,
                          ).toFixed(2)}
                        </Text>
                      </Block>
                    )}

                    {Number(selectedQuote.other_tax_amount || 0) > 0 && (
                      <Block
                        row
                        justify="space-between"
                        marginBottom={sizes.xs}
                      >
                        <Text gray>Other Tax:</Text>
                        <Text semibold>
                          ₹
                          {Number(selectedQuote.other_tax_amount || 0).toFixed(
                            2,
                          )}
                        </Text>
                      </Block>
                    )}
                  </Block>
                )}

                {/* Attachments Section (moved above Quote Summary) */}
                {Array.isArray(selectedQuote.attachments) &&
                  selectedQuote.attachments.length > 0 && (
                    <Block
                      flex={0}
                      padding={sizes.sm}
                      radius={sizes.cardRadius}
                      style={{
                        backgroundColor: colors.background,
                        marginBottom: sizes.sm,
                      }}
                    >
                      <Text h5 semibold marginBottom={sizes.sm}>
                        Attachments ({selectedQuote.attachments.length})
                      </Text>

                      {selectedQuote.attachments.map(
                        (attachment: Attachment, index: number) => (
                          <Pressable
                            key={index}
                            onPress={() => handleOpenAttachment(attachment)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              backgroundColor: colors.card,
                              padding: sizes.sm,
                              borderRadius: sizes.cardRadius,
                              marginBottom: sizes.xs,
                              borderLeftWidth: 3,
                              borderLeftColor: colors.info,
                            }}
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
                            </Block>
                            <Ionicons
                              name="download-outline"
                              size={20}
                              color={colors.primary}
                            />
                          </Pressable>
                        ),
                      )}
                    </Block>
                  )}

                {/* Quote Summary */}
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  style={{
                    backgroundColor: colors.background,
                    marginBottom: sizes.sm,
                  }}
                >
                  <Text h5 semibold marginBottom={sizes.sm}>
                    Quote Summary
                  </Text>

                  <Block row justify="space-between" marginBottom={sizes.xs}>
                    <Text gray>Subtotal:</Text>
                    <Text semibold>
                      ₹
                      {Number(
                        selectedQuote.quote_sub_total ??
                          selectedQuote.quote_grand_total -
                            (selectedQuote.quote_tax_total ?? 0),
                      ).toFixed(2)}
                    </Text>
                  </Block>

                  <Block row justify="space-between" marginBottom={sizes.xs}>
                    <Text gray>Tax:</Text>
                    <Text semibold>
                      ₹{Number(selectedQuote.quote_tax_total ?? 0).toFixed(2)}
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
                      ₹{Number(selectedQuote.quote_grand_total ?? 0).toFixed(2)}
                    </Text>
                  </Block>
                </Block>

                <Block height={sizes.xxl} />
              </ScrollView>
            )}

            {/* Action Buttons - Fixed at Bottom */}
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
                  if (selectedQuote) handleApprove(selectedQuote, 'reject');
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
                  if (selectedQuote) handleApprove(selectedQuote, 'approve');
                }}
                disabled={processingApproval}
                marginLeft={sizes.xs}
              >
                <Text white semibold size={13}>
                  {processingApproval ? 'Processing...' : 'APPROVE'}
                </Text>
              </Button>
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
        style={{flex: 1, paddingBottom: sizes.xxl}}
      >
        {/* Header */}
        <Block flex={0} marginBottom={sizes.sm}>
          <Text h4 semibold>
            Purchase Quote Approval
          </Text>
          <Text gray marginTop={sizes.xs}>
            Review and approve pending purchase quotes
          </Text>
        </Block>

        {/* Loading State */}
        {loading && !refreshing ? (
          <Block flex={0} align="center" marginTop={sizes.xl}>
            <ActivityIndicator size="large" color={colors.primary} />
          </Block>
        ) : quotes.length === 0 ? (
          <Block flex={0} align="center" marginTop={sizes.xl}>
            <Ionicons
              name="document-text-outline"
              size={64}
              color={colors.gray}
            />
            <Text gray marginTop={sizes.sm}>
              No pending quotes
            </Text>
          </Block>
        ) : (
          <FlatList
            data={quotes}
            keyExtractor={(item) => item.quotation_hdr_id.toString()}
            renderItem={renderQuoteCard}
            onEndReached={() => {
              if (!onEndReachedDuringMomentum.current) return;
              if (hasMore && !loadingMore) {
                setLoadingMore(true);
                const nextPage = page + 1;
                fetchPendingQuotes(nextPage, true)
                  .then(() => setPage(nextPage))
                  .finally(() => setLoadingMore(false));
              }
              onEndReachedDuringMomentum.current = false;
            }}
            onEndReachedThreshold={0.5}
            onMomentumScrollBegin={() => {
              onEndReachedDuringMomentum.current = true;
            }}
            ListFooterComponent={
              loadingMore ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : null
            }
            refreshing={refreshing}
            onRefresh={onRefresh}
          />
        )}
      </Block>

      {/* Quote Detail Modal */}
      {renderQuoteDetail()}

      {/* Previous Costs Modal */}
      <Modal
        visible={showPrevCostsModal}
        animationType="fade"
        transparent={true}
      >
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="center" align="center">
          <Block
            flex={0}
            white
            padding={sizes.md}
            marginHorizontal={sizes.md}
            style={{
              borderRadius: sizes.cardRadius,
              maxWidth: 420,
              width: '95%',
              maxHeight: '80%',
            }}
          >
            <Block
              flex={0}
              row
              align="center"
              justify="space-between"
              marginBottom={sizes.md}
            >
              <Text h5 semibold>
                Previous Purchase Prices
              </Text>
              <Pressable onPress={() => setShowPrevCostsModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </Block>

            <ScrollView
              style={{maxHeight: 350}}
              showsVerticalScrollIndicator={true}
            >
              {activePrevProductId &&
              prevCostsLoadingIds.has(activePrevProductId) ? (
                <Block align="center" padding={sizes.md}>
                  <ActivityIndicator size="large" color={colors.primary} />
                </Block>
              ) : activePrevProductId &&
                (prevCostsByProduct[activePrevProductId] || []).length > 0 ? (
                prevCostsByProduct[activePrevProductId].map(
                  (item: any, idx: number) => (
                    <Block
                      key={`${item.po_invoice_lines_id || idx}`}
                      padding={sizes.sm}
                      style={{
                        borderBottomWidth: 1,
                        borderBottomColor: `${String(colors.gray)}15`,
                        backgroundColor:
                          idx % 2 === 0
                            ? `${String(colors.gray)}05`
                            : 'transparent',
                      }}
                    >
                      <Block
                        row
                        align="center"
                        justify="space-between"
                        marginBottom={sizes.xs}
                      >
                        <Text size={11} semibold color={colors.text}>
                          {item.supplier_name}
                        </Text>
                        <Text size={12} color={colors.primary} semibold>
                          ₹{Number(item.pvs_cost).toFixed(2)}
                        </Text>
                      </Block>
                      <Block
                        row
                        align="center"
                        justify="space-between"
                        marginBottom={sizes.xs}
                      >
                        <Text size={10} gray>
                          Invoice: {item.supplier_invoice_no || '-'}
                        </Text>
                        <Text size={10} gray>
                          Qty: {item.inv_qty || '-'}
                        </Text>
                      </Block>
                      <Text size={10} gray>
                        Date:{' '}
                        {item.supplier_invoice_date
                          ? formatDateDisplay(
                              new Date(item.supplier_invoice_date),
                            )
                          : '-'}
                      </Text>
                    </Block>
                  ),
                )
              ) : (
                <Block align="center" padding={sizes.l}>
                  <Ionicons
                    name="document-text"
                    size={32}
                    color={colors.gray}
                    style={{marginBottom: sizes.sm}}
                  />
                  <Text size={12} color={colors.gray} align="center">
                    No previous purchase records found
                  </Text>
                </Block>
              )}
            </ScrollView>

            <TouchableOpacity
              onPress={() => setShowPrevCostsModal(false)}
              style={{
                marginTop: sizes.md,
                padding: sizes.sm,
                backgroundColor: colors.primary,
                borderRadius: 8,
                alignItems: 'center',
              }}
            >
              <Text size={12} white semibold>
                Close
              </Text>
            </TouchableOpacity>
          </Block>
        </Block>
      </Modal>

      {/* Reject Modal */}
      <Modal
        visible={rejectModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() =>
          !processingApproval && setRejectModalVisible(false)
        }
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, {backgroundColor: colors.card}]}>
            {/* Close button */}
            <View style={{alignItems: 'flex-end', marginBottom: sizes.xs}}>
              <Pressable
                onPress={() =>
                  !processingApproval && setRejectModalVisible(false)
                }
                disabled={processingApproval}
              >
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>

            <Text size={13} semibold marginBottom={sizes.xs}>
              Rejection Reason *
            </Text>
            <TextInput
              style={[
                styles.textInput,
                {
                  borderColor: '#cccccc',
                  color: colors.text,
                  backgroundColor: '#f5f5f5',
                },
              ]}
              placeholder="Enter reason for rejection..."
              placeholderTextColor="#999999"
              value={rejectReason}
              onChangeText={setRejectReason}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />

            <View style={{flexDirection: 'row', marginTop: sizes.md}}>
              <Button
                flex={1}
                color={colors.gray}
                onPress={() => setRejectModalVisible(false)}
                disabled={processingApproval}
                marginRight={sizes.xs}
              >
                <Text semibold size={14}>
                  Cancel
                </Text>
              </Button>

              <Button
                flex={1}
                gradient={gradients.danger}
                onPress={handleRejectConfirm}
                disabled={processingApproval}
                marginLeft={sizes.xs}
              >
                {processingApproval ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text white semibold size={14}>
                    Reject
                  </Text>
                )}
              </Button>
            </View>
          </View>
        </View>
      </Modal>

      {/* Loading Overlay */}
      {processingApproval && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}
    </Block>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    padding: 20,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    minHeight: 100,
    fontSize: 14,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default PurchaseQuoteApproval;
