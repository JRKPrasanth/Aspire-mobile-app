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
  Linking,
  TextInput,
} from 'react-native';
import {useNavigation, useFocusEffect} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import {useTheme, useTranslation} from '../hooks';
import {Block, Button, Input, Text} from '../components';
import ApiService from '../services/api';
import purchaseOrderService from '../services/PurchaseOrderService';
import fileUploadService from '../services/FileUploadService';
import SessionGuardService from '../services/SessionGuardService';
import {formatDateDisplay} from '../config/dateUtils';

// Base URL for file downloads
const FILE_BASE_URL = 'https://jrkerpaspire.in';

interface PurchaseQuote {
  quotation_hdr_id: number;
  quotation_no: string;
  quotation_date: string;
  delivery_date: string | null;
  supplier_id: number;
  supplier_name: string;
  quote_status: string;
  quotation_type: string;
  quote_grand_total: number;
  created_by: number;
  created_at: string;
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

interface QuoteDetail {
  quotation_hdr_id: number;
  quotation_no: string;
  quotation_date: string;
  delivery_date: string | null;
  supplier_id: number;
  supplier_name: string;
  supplier_site_name?: string;
  supplier_site_state?: string;
  supplier_site_city?: string;
  supplier_site_address?: string;
  supplier_site_pincode?: string;
  quote_status: string;
  quotation_type: string;
  quote_grand_total: number;
  quote_tax_total?: number;
  tax_group_name?: string;
  created_by: number;
  created_by_name?: string;
  created_at: string;
  source?: string;
  reference_number?: string;
  payment_method_name?: string;
  payment_term_name?: string;
  supplier_quotation_date?: string;
  delivery_term_name?: string;
  insurance_term_name?: string;
  project_name?: string;
  organization_name?: string;
  bill_to_location?: string;
  ship_to_location?: string;
  bill_to_address?: string;
  ship_to_address?: string;
  supplier_ref_no?: string;
  remarks?: string;
  packing_charges?: number;
  insurance_charges?: number;
  unloading_charges?: number;
  transport_charges?: number;
  other_frieght_amount?: number;
  other_tax_amount?: number;
  line_items?: any[];
  summary?: any;
  attachments?: Attachment[];
}

const PurchaseQuoteList = () => {
  const {t} = useTranslation();
  const {colors, sizes, gradients} = useTheme();
  const navigation = useNavigation();

  // States
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [quotes, setQuotes] = useState<PurchaseQuote[]>([]);
  const [selectedQuote, setSelectedQuote] = useState<QuoteDetail | null>(null);
  const [showQuoteDetail, setShowQuoteDetail] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage] = useState(20);
  const [hasMore, setHasMore] = useState(true);
  const [pagination, setPagination] = useState({
    current_page: 1,
    per_page: 20,
    total: 0,
    last_page: 1,
    has_more: false,
  });

  // Loading state for Create PO action
  const [creatingPO, setCreatingPO] = useState(false);

  // Search and Filter states
  const [searchText, setSearchText] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [filters, setFilters] = useState({
    quote_status: '',
    quotation_type: '',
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

  // Prevent onEndReached auto-trigger - only load when user scrolls (momentum)
  const quoteOnEndReachedDuringMomentum = React.useRef(false);

  // Fetch quotes on mount and when screen is focused
  useFocusEffect(
    useCallback(() => {
      setPage(1);
      setHasMore(true);
      fetchPurchaseQuotes(1, false);
    }, [searchText, filters]),
  );

  /**
   * Validate the quotation (APPROVED, no duplicate PO) and navigate to PO create
   * screen with all quotation data pre-populated.
   */
  const handleCreatePOFromQuote = async () => {
    if (!selectedQuote) return;

    setCreatingPO(true);
    try {
      console.log(
        '[PurchaseQuoteList] Validating quotation for PO creation:',
        selectedQuote.quotation_hdr_id,
      );
      const response = await purchaseOrderService.prepareOrderFromQuotation(
        selectedQuote.quotation_hdr_id,
      );

      console.log(
        '[PurchaseQuoteList] prepare-po response:',
        JSON.stringify(response, null, 2),
      );

      if (!response.success) {
        // Backend returns 422 with a meaningful message (not approved / duplicate PO)
        const errMsg =
          response.data?.message ||
          response.error ||
          response.message ||
          'Failed to prepare PO from quotation';
        Alert.alert('Cannot Create PO', errMsg);
        return;
      }

      const poData = response.data?.data || response.data;

      // Close detail modal then navigate
      setShowQuoteDetail(false);

      // Small delay so the modal closes first
      setTimeout(() => {
        (navigation as any).navigate('PurchaseOrderCreate', {
          fromQuotation: true,
          quotationData: poData, // { quotation, lines, bill_to_address, ship_to_address }
        });
      }, 300);
    } catch (error: any) {
      console.error('[PurchaseQuoteList] Error creating PO from quote:', error);
      Alert.alert(
        'Error',
        error.message || 'Failed to prepare PO from quotation',
      );
    } finally {
      setCreatingPO(false);
    }
  };

  const fetchPurchaseQuotes = async (
    fetchPage: number = 1,
    append: boolean = false,
  ) => {
    if (!append) setLoading(true);

    try {
      console.log(`[PurchaseQuoteList] Fetching page ${fetchPage}...`);

      // Build query parameters
      const params: any = {
        page: fetchPage,
        per_page: perPage,
      };

      // Add search if present
      if (searchText.trim()) {
        params.search = searchText.trim();
      }

      // Add filters if present
      if (filters.quote_status) params.quote_status = filters.quote_status;
      if (filters.quotation_type)
        params.quotation_type = filters.quotation_type;
      if (filters.from_date) params.from_date = filters.from_date;
      if (filters.to_date) params.to_date = filters.to_date;
      if (filters.month) params.month = filters.month;
      if (filters.year) params.year = filters.year;
      if (filters.sort_by) params.sort_by = filters.sort_by;
      if (filters.sort_order) params.sort_order = filters.sort_order;

      const queryString = Object.keys(params)
        .map((key) => `${key}=${encodeURIComponent(params[key])}`)
        .join('&');

      const response = await ApiService.get(
        `/purchase/quotes/all?${queryString}`,
      );

      console.log(
        '[PurchaseQuoteList] Response:',
        JSON.stringify(response, null, 2),
      );

      // ApiService wraps the response: {success, data, message}
      // Backend returns: {status, message, data, pagination}
      if (response.success && response.data) {
        const newQuotes = response.data.data || [];
        const paginationData = response.data.pagination || {
          current_page: fetchPage,
          per_page: perPage,
          total: newQuotes.length,
          last_page: 1,
          has_more: false,
        };

        console.log('[PurchaseQuoteList] Found quotes:', newQuotes.length);
        console.log('[PurchaseQuoteList] Pagination:', paginationData);

        // Update hasMore based on received count
        if (newQuotes.length < perPage) {
          setHasMore(false);
        } else {
          setHasMore(true);
        }

        if (Array.isArray(newQuotes)) {
          // Ensure newest quotes show first (descending by id)
          newQuotes.sort(
            (a: any, b: any) =>
              (b.quotation_hdr_id || 0) - (a.quotation_hdr_id || 0),
          );

          // Merge or replace
          if (append) {
            // Append (older pages come after) and dedupe by quotation_hdr_id
            const combined = [...quotes, ...newQuotes];
            const map = new Map<number, PurchaseQuote>();
            combined.forEach((q) => map.set(q.quotation_hdr_id, q));
            setQuotes(Array.from(map.values()));
          } else {
            setQuotes(newQuotes);
          }
          setPagination(paginationData);
          console.log(
            '[PurchaseQuoteList] Successfully loaded (sorted desc) ',
            newQuotes.length,
            'quotes',
          );
        } else {
          if (!append) {
            setQuotes([]);
          }
          console.warn('[PurchaseQuoteList] No quotes in response');
        }
      } else {
        console.error(
          '[PurchaseQuoteList] API call failed:',
          response.error || response.message,
        );
        if (!append) {
          Alert.alert(
            'Error',
            response.error || response.message || 'Failed to load quotes',
          );
        }
      }
    } catch (error: any) {
      console.error('[PurchaseQuoteList] Exception:', error);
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
    fetchPurchaseQuotes(1, false);
  };

  const applyFilters = () => {
    setShowAdvancedFilters(false);
    setPage(1);
    fetchPurchaseQuotes(1, false);
  };

  const clearFilters = () => {
    setFilters({
      quote_status: '',
      quotation_type: '',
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

  const renderFooter = () => {
    if (!loadingMore) return null;

    return (
      <Block flex={0} align="center" padding={sizes.sm}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text size={12} gray marginTop={sizes.xs}>
          Loading more quotes...
        </Text>
      </Block>
    );
  };

  const handleQuotePress = async (quote: PurchaseQuote) => {
    setLoading(true);
    try {
      console.log(
        '[PurchaseQuoteList] Fetching quotation details...',
        quote.quotation_hdr_id,
      );
      const response = await ApiService.get(
        `/purchase/quotes/${quote.quotation_hdr_id}`,
      );

      console.log(
        '[PurchaseQuoteList] Full Response:',
        JSON.stringify(response, null, 2),
      );

      if (!response.success) {
        Alert.alert(
          'Error',
          response.error || 'Failed to load quotation details',
        );
        return;
      }

      // Extract quotation data from response.data
      const quotationData = response.data?.data?.quotation;
      const lineItems = Array.isArray(response.data?.data?.lines)
        ? response.data.data.lines
        : [];
      const billToAddress = response.data?.data?.bill_to_address || '';
      const shipToAddress = response.data?.data?.ship_to_address || '';
      const summary = response.data?.data?.summary || {};
      const attachments = Array.isArray(response.data?.data?.attachments)
        ? response.data.data.attachments
        : [];

      console.log(
        '[PurchaseQuoteList] Quotation Data:',
        JSON.stringify(quotationData, null, 2),
      );
      console.log('[PurchaseQuoteList] Line Items Count:', lineItems.length);
      console.log('[PurchaseQuoteList] Attachments Count:', attachments.length);

      if (!quotationData) {
        Alert.alert('Error', 'No quotation data found');
        return;
      }

      const quoteDetail: QuoteDetail = {
        quotation_hdr_id: quotationData?.quotation_hdr_id || 0,
        quotation_no: quotationData?.quotation_no || '',
        quotation_date: quotationData?.quotation_date || '',
        delivery_date: quotationData?.delivery_date || null,
        supplier_id: quotationData?.supplier_id || 0,
        supplier_name: quotationData?.supplier_name || '',
        supplier_site_name: quotationData?.supplier_site_name || '',
        supplier_site_state: quotationData?.supplier_site_state || '',
        supplier_site_city: quotationData?.supplier_site_city || '',
        supplier_site_address: quotationData?.supplier_site_address || '',
        supplier_site_pincode: quotationData?.supplier_site_pincode || '',
        quote_status: quotationData?.quote_status || '',
        quotation_type: quotationData?.quotation_type || '',
        quote_grand_total: quotationData?.quote_grand_total || 0,
        quote_tax_total: quotationData?.quote_tax_total || 0,
        created_by: quotationData?.created_by || 0,
        created_by_name: quotationData?.created_by_name || '',
        created_at: quotationData?.created_at || '',
        source: quotationData?.source || '',
        reference_number: quotationData?.reference_number || '',
        payment_method_name: quotationData?.payment_method_name || '',
        payment_term_name: quotationData?.payment_term_name || '',
        supplier_quotation_date: quotationData?.supplier_quotation_date || '',
        delivery_term_name: quotationData?.delivery_term_name || '',
        insurance_term_name: quotationData?.insurance_term_name || '',
        project_name: quotationData?.project_name || '',
        organization_name: quotationData?.organization_name || '',
        bill_to_location: quotationData?.bill_to_location || '',
        ship_to_location: quotationData?.ship_to_location || '',
        bill_to_address: billToAddress,
        ship_to_address: shipToAddress,
        supplier_ref_no: quotationData?.supplier_ref_no || '',
        remarks: quotationData?.remarks || '',
        packing_charges: quotationData?.packing_charges || 0,
        insurance_charges: quotationData?.insurance_charges || 0,
        unloading_charges: quotationData?.unloading_charges || 0,
        transport_charges: quotationData?.transport_charges || 0,
        other_frieght_amount: quotationData?.other_frieght_amount || 0,
        other_tax_amount: quotationData?.other_tax_amount || 0,
        line_items: lineItems,
        summary: summary,
        attachments: attachments,
      };

      console.log(
        '[PurchaseQuoteList] Setting selected quote with',
        lineItems.length,
        'items',
      );
      setSelectedQuote(quoteDetail);
      setShowQuoteDetail(true);
    } catch (error: any) {
      console.error('[PurchaseQuoteList] Error fetching quotation:', error);
      Alert.alert('Error', error.message || 'Failed to load quotation details');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAttachment = async (attachment: Attachment) => {
    try {
      // If attachment has an ID (from files_t table), use authenticated download
      if (attachment.id) {
        console.log(
          '[PurchaseQuoteList] Downloading and opening file:',
          attachment.id,
          attachment.name,
        );
        await fileUploadService.downloadAndOpenFile(
          String(attachment.id),
          attachment.name,
        );
        return;
      }

      // Fallback for legacy web uploads (no ID) - try direct URL with browser
      let url = attachment.url || attachment.path || '';
      if (!url) {
        Alert.alert('Error', 'File URL not available');
        return;
      }
      if (!url.startsWith('http')) {
        url = `${FILE_BASE_URL}/${url.replace(/^\/+/, '')}`;
      }

      console.log(
        '[PurchaseQuoteList] Opening legacy attachment in browser:',
        url,
      );
      await SessionGuardService.runExternalActivity(
        'purchase_quote_attachment_viewer',
        async () => {
          const supported = await Linking.canOpenURL(url);
          if (!supported) {
            throw new Error('Unsupported attachment URL');
          }
          await Linking.openURL(url);
        },
      );
    } catch (error: any) {
      console.error('[PurchaseQuoteList] Error opening attachment:', error);
      Alert.alert('Error', 'Failed to open file');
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

  const getStatusColor = (status: string | undefined) => {
    if (!status) return colors.gray;
    const upperStatus = status.toUpperCase().trim();
    switch (upperStatus) {
      case 'APPROVED':
        return colors.success;
      case 'REJECTED':
        return colors.danger;
      case 'DRAFT':
        return colors.warning;
      case 'INITIATED':
        return colors.info;
      default:
        return colors.gray;
    }
  };

  const renderQuoteCard = ({item}: {item: PurchaseQuote}) => (
    <Pressable
      onPress={() => handleQuotePress(item)}
      style={{
        backgroundColor: colors.card,
        borderRadius: sizes.cardRadius,
        padding: sizes.sm,
        marginBottom: sizes.sm,
        borderLeftWidth: 4,
        borderLeftColor: getStatusColor(item.quote_status),
      }}
    >
      <Block flex={0} row justify="space-between" marginBottom={sizes.xs}>
        <Text h5 semibold>
          {item.quotation_no}
        </Text>
        <Block
          flex={0}
          paddingHorizontal={sizes.s}
          paddingVertical={2}
          radius={4}
          style={{
            backgroundColor: getStatusColor(item.quote_status) + '20',
          }}
        >
          <Text
            size={10}
            semibold
            style={{color: getStatusColor(item.quote_status)}}
          >
            {item.quote_status}
          </Text>
        </Block>
      </Block>

      <Block flex={0} marginBottom={sizes.xs}>
        <Text semibold numberOfLines={2}>
          {item.supplier_name}
        </Text>
      </Block>

      {(() => {
        const quoteDateDisplay = formatDateDisplay(item.quotation_date);
        const deliveryDateDisplay = formatDateDisplay(item.delivery_date);

        return (
          <Block flex={0} row justify="space-between" marginBottom={sizes.xs}>
            <Block flex={0}>
              <Text size={11} gray>
                Quote Date
              </Text>
              <Text size={12}>{quoteDateDisplay || 'N/A'}</Text>
            </Block>

            {deliveryDateDisplay && (
              <Block flex={0}>
                <Text size={11} gray>
                  Delivery Date
                </Text>
                <Text size={12}>{deliveryDateDisplay}</Text>
              </Block>
            )}
          </Block>
        );
      })()}

      <Block flex={0} row justify="space-between" align="center">
        <Block flex={1}>
          <Text size={11} gray>
            {item.quotation_type}
          </Text>
        </Block>
        <Text semibold primary>
          ₹{Number(item.quote_grand_total ?? 0).toFixed(2)}
        </Text>
      </Block>
    </Pressable>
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

              <Pressable onPress={() => setShowQuoteDetail(false)}>
                <Ionicons name="close" size={28} color={colors.text} />
              </Pressable>
            </Block>

            {/* Content */}
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{padding: sizes.sm}}
            >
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
                    Quotation No:
                  </Text>
                  <Text semibold style={{flex: 2}}>
                    {String(selectedQuote.quotation_no)}
                  </Text>
                </Block>

                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{flex: 1}}>
                    Supplier:
                  </Text>
                  <Text semibold style={{flex: 2}}>
                    {String(selectedQuote.supplier_name)}
                  </Text>
                </Block>

                {selectedQuote.supplier_site_name && (
                  <Block row marginBottom={sizes.xs}>
                    <Text gray style={{flex: 1}}>
                      Supplier Site:
                    </Text>
                    <Text semibold style={{flex: 2}}>
                      {String(selectedQuote.supplier_site_city) +
                        (selectedQuote.supplier_site_state
                          ? ', ' + String(selectedQuote.supplier_site_state)
                          : '')}
                    </Text>
                  </Block>
                )}

                {/* {selectedQuote.supplier_site_address && (
                  <Block flex={0} marginBottom={sizes.xs}>
                    <Text gray marginBottom={2}>Site Address:</Text>
                    <Text semibold>
                      {String(selectedQuote.supplier_site_address)}
                      {selectedQuote.supplier_site_city && selectedQuote.supplier_site_state && (
                        <Text semibold>
                          {'\n'}
                          {selectedQuote.supplier_site_city}, {selectedQuote.supplier_site_state}
                        </Text>
                      )}
                      {selectedQuote.supplier_site_pincode && (
                        <Text semibold>
                          {'\n'}
                          PIN: {selectedQuote.supplier_site_pincode}
                        </Text>
                      )}
                    </Text>
                  </Block>
                )} */}

                <Block
                  row
                  justify="space-between"
                  align="center"
                  marginBottom={sizes.xs}
                >
                  <Text gray style={{flex: 1}}>
                    Status:
                  </Text>
                  <Block
                    flex={0}
                    paddingHorizontal={sizes.xs}
                    paddingVertical={2}
                    radius={4}
                    style={{
                      // use a translucent background and colored text for readability
                      backgroundColor:
                        getStatusColor(selectedQuote.quote_status) + '20',
                      marginLeft: 'auto',
                    }}
                  >
                    <Text
                      semibold
                      size={11}
                      style={{
                        color: getStatusColor(selectedQuote.quote_status),
                      }}
                    >
                      {String(selectedQuote.quote_status)}
                    </Text>
                  </Block>
                </Block>

                <Block row marginBottom={sizes.xs}>
                  <Text gray style={{flex: 1}}>
                    Type:
                  </Text>
                  <Text semibold style={{flex: 2}}>
                    {String(selectedQuote.quotation_type)}
                  </Text>
                </Block>

                {(() => {
                  const quoteDateDisplay = formatDateDisplay(
                    selectedQuote.quotation_date,
                  );
                  const deliveryDateDisplay = formatDateDisplay(
                    selectedQuote.delivery_date,
                  );

                  return (
                    <>
                      <Block row marginBottom={sizes.xs}>
                        <Text gray style={{flex: 1}}>
                          Quote Date:
                        </Text>
                        <Text semibold style={{flex: 2}}>
                          {quoteDateDisplay || 'N/A'}
                        </Text>
                      </Block>

                      {deliveryDateDisplay && (
                        <Block row marginBottom={sizes.xs}>
                          <Text gray style={{flex: 1}}>
                            Delivery Date:
                          </Text>
                          <Text semibold style={{flex: 2}}>
                            {deliveryDateDisplay}
                          </Text>
                        </Block>
                      )}
                    </>
                  );
                })()}
              </Block>

              {/* Additional Details */}
              {(selectedQuote.organization_name ||
                selectedQuote.project_name ||
                selectedQuote.source) && (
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

              {/* Addresses */}
              {(selectedQuote.bill_to_address ||
                selectedQuote.ship_to_address) && (
                <Block
                  flex={0}
                  padding={sizes.sm}
                  radius={sizes.cardRadius}
                  marginBottom={sizes.sm}
                  style={{backgroundColor: colors.background}}
                >
                  <Text h5 semibold marginBottom={sizes.xs}>
                    Address Details
                  </Text>

                  {/* show a note if both addresses exist and are identical */}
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

              {/* Line Items */}
              {Array.isArray(selectedQuote.line_items) &&
                selectedQuote.line_items.length > 0 && (
                  <Block
                    flex={0}
                    padding={sizes.sm}
                    radius={sizes.cardRadius}
                    marginBottom={sizes.sm}
                    style={{backgroundColor: colors.background}}
                  >
                    <Text h5 semibold marginBottom={sizes.sm}>
                      Quote Items ({selectedQuote.line_items.length})
                    </Text>

                    {selectedQuote.line_items.map(
                      (line: any, index: number) => (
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
                              {String(line.product_name || 'Unknown')}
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
                                Tax: {String(line.tax_group_name)}
                              </Text>
                              <Text size={12} primary>
                                ₹{Number(line.tax_amount).toFixed(2)}
                              </Text>
                            </Block>
                          )}

                          {line.hsn_code_display && (
                            <Text size={10} gray marginTop={sizes.xs}>
                              HSN: {String(line.hsn_code_display)}
                            </Text>
                          )}
                        </Block>
                      ),
                    )}
                  </Block>
                )}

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
                    <Block row justify="space-between" marginBottom={sizes.xs}>
                      <Text gray>Packing Charges:</Text>
                      <Text semibold>
                        ₹{Number(selectedQuote.packing_charges || 0).toFixed(2)}
                      </Text>
                    </Block>
                  )}

                  {Number(selectedQuote.insurance_charges || 0) > 0 && (
                    <Block row justify="space-between" marginBottom={sizes.xs}>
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
                    <Block row justify="space-between" marginBottom={sizes.xs}>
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
                    <Block row justify="space-between" marginBottom={sizes.xs}>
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
                    <Block row justify="space-between" marginBottom={sizes.xs}>
                      <Text gray>Other Freight Amount:</Text>
                      <Text semibold>
                        ₹
                        {Number(
                          selectedQuote.other_frieght_amount || 0,
                        ).toFixed(2)}
                      </Text>
                    </Block>
                  )}

                  {Number(selectedQuote.other_tax_amount || 0) > 0 && (
                    <Block row justify="space-between">
                      <Text gray>Other Tax Amount:</Text>
                      <Text semibold>
                        ₹
                        {Number(selectedQuote.other_tax_amount || 0).toFixed(2)}
                      </Text>
                    </Block>
                  )}
                </Block>
              )}

              {/* Attachments Section */}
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
                            <Text size={13} semibold numberOfLines={1}>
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

              {/* Summary */}
              <Block
                padding={sizes.sm}
                radius={sizes.cardRadius}
                marginBottom={sizes.xxl}
                style={{backgroundColor: colors.background}}
              >
                <Text h5 semibold marginBottom={sizes.sm}>
                  Quote Summary
                </Text>

                {selectedQuote.summary?.total_quantity !== undefined && (
                  <Block row justify="space-between" marginBottom={sizes.xs}>
                    <Text gray>Total Items:</Text>
                    <Text semibold>
                      {selectedQuote.summary.total_items || 0}
                    </Text>
                  </Block>
                )}

                {selectedQuote.summary?.subtotal !== undefined && (
                  <Block row justify="space-between" marginBottom={sizes.xs}>
                    <Text gray>Subtotal:</Text>
                    <Text semibold>
                      ₹{Number(selectedQuote.summary.subtotal || 0).toFixed(2)}
                    </Text>
                  </Block>
                )}

                <Block row justify="space-between" marginBottom={sizes.xs}>
                  <Text gray>Tax:</Text>
                  <Text semibold>
                    ₹{Number(selectedQuote.quote_tax_total || 0).toFixed(2)}
                  </Text>
                </Block>

                {selectedQuote.remarks && (
                  <Block marginBottom={sizes.sm}>
                    <Text gray size={12}>
                      Remarks:
                    </Text>
                    <Text size={12}>{String(selectedQuote.remarks)}</Text>
                  </Block>
                )}

                <Block
                  row
                  justify="space-between"
                  marginTop={sizes.sm}
                  paddingTop={sizes.sm}
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: colors.gray + '30',
                  }}
                >
                  <Text h5 semibold>
                    Total:
                  </Text>
                  <Text h5 semibold primary>
                    ₹{Number(selectedQuote.quote_grand_total || 0).toFixed(2)}
                  </Text>
                </Block>
              </Block>
            </ScrollView>

            {/* Action Buttons - CREATE PO (only for APPROVED quotes) */}
            {selectedQuote.quote_status === 'APPROVED' && (
              <Block
                flex={0}
                row
                justify="center"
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
                  color={'#1976D2'}
                  disabled={creatingPO}
                  onPress={handleCreatePOFromQuote}
                >
                  {creatingPO ? (
                    <Text white semibold size={13}>
                      Preparing...
                    </Text>
                  ) : (
                    <>
                      <Text white semibold size={13}>
                        🛒 CREATE PURCHASE ORDER
                      </Text>
                    </>
                  )}
                </Button>
              </Block>
            )}

            {/* Action Buttons - EDIT (only for INITIATED quotes) */}
            {selectedQuote.quote_status === 'INITIATED' && (
              <Block
                flex={0}
                row
                justify="center"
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
                  color={colors.primary}
                  onPress={() => {
                    if (selectedQuote) {
                      navigation.navigate('PurchaseQuoteCreate' as any, {
                        quotation_hdr_id: selectedQuote.quotation_hdr_id,
                        editMode: true,
                      });
                      setShowQuoteDetail(false);
                    }
                  }}
                >
                  <Text white semibold size={13}>
                    EDIT
                  </Text>
                </Button>
              </Block>
            )}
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
      onRequestClose={() => setShowAdvancedFilters(false)}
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
            <Pressable onPress={() => setShowAdvancedFilters(false)}>
              <Ionicons name="close" size={28} color={colors.text} />
            </Pressable>
          </Block>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Status Filter */}
            <Block marginBottom={sizes.sm}>
              <Text semibold marginBottom={sizes.xs}>
                Status
              </Text>
              <Block row wrap>
                {['', 'INITIATED', 'APPROVED', 'REJECTED', 'DRAFT'].map(
                  (status) => (
                    <Pressable
                      key={status}
                      onPress={() =>
                        setFilters({...filters, quote_status: status})
                      }
                      style={{
                        paddingHorizontal: sizes.sm,
                        paddingVertical: sizes.xs,
                        borderRadius: sizes.cardRadius,
                        marginRight: sizes.xs,
                        marginBottom: sizes.xs,
                        backgroundColor:
                          filters.quote_status === status
                            ? colors.primary
                            : colors.gray + '20',
                      }}
                    >
                      <Text
                        semibold
                        size={12}
                        style={{
                          color:
                            filters.quote_status === status
                              ? '#fff'
                              : colors.text,
                        }}
                      >
                        {status || 'All'}
                      </Text>
                    </Pressable>
                  ),
                )}
              </Block>
            </Block>

            {/* Quotation Type Filter */}
            <Block marginBottom={sizes.sm}>
              <Text semibold marginBottom={sizes.xs}>
                Quotation Type
              </Text>
              <Block row wrap>
                {['', 'STANDARD', 'LABOUR'].map((type) => (
                  <Pressable
                    key={type}
                    onPress={() =>
                      setFilters({...filters, quotation_type: type})
                    }
                    style={{
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.xs,
                      borderRadius: sizes.cardRadius,
                      marginRight: sizes.xs,
                      marginBottom: sizes.xs,
                      backgroundColor:
                        filters.quotation_type === type
                          ? colors.primary
                          : colors.gray + '20',
                    }}
                  >
                    <Text
                      semibold
                      size={12}
                      style={{
                        color:
                          filters.quotation_type === type
                            ? '#fff'
                            : colors.text,
                      }}
                    >
                      {type || 'All'}
                    </Text>
                  </Pressable>
                ))}
              </Block>
            </Block>

            {/* Date Range */}
            <Block marginBottom={sizes.sm}>
              <Text semibold marginBottom={sizes.xs}>
                Date Range
              </Text>
              <Block row justify="space-between" marginBottom={sizes.xs}>
                <Pressable
                  onPress={() => setShowFromDatePicker(true)}
                  style={{
                    flex: 1,
                    marginRight: sizes.xs,
                    padding: sizes.sm,
                    borderRadius: sizes.cardRadius,
                    backgroundColor: colors.gray + '20',
                    borderWidth: 1,
                    borderColor: filters.from_date
                      ? colors.primary
                      : 'transparent',
                  }}
                >
                  <Text size={11} gray marginBottom={2}>
                    From Date
                  </Text>
                  <Text size={12} semibold>
                    {filters.from_date || 'Select'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setShowToDatePicker(true)}
                  style={{
                    flex: 1,
                    padding: sizes.sm,
                    borderRadius: sizes.cardRadius,
                    backgroundColor: colors.gray + '20',
                    borderWidth: 1,
                    borderColor: filters.to_date
                      ? colors.primary
                      : 'transparent',
                  }}
                >
                  <Text size={11} gray marginBottom={2}>
                    To Date
                  </Text>
                  <Text size={12} semibold>
                    {filters.to_date || 'Select'}
                  </Text>
                </Pressable>
              </Block>
            </Block>

            {/* Month Filter */}
            <Block marginBottom={sizes.sm}>
              <Text semibold marginBottom={sizes.xs}>
                Month
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <Block row>
                  {[
                    '',
                    '01',
                    '02',
                    '03',
                    '04',
                    '05',
                    '06',
                    '07',
                    '08',
                    '09',
                    '10',
                    '11',
                    '12',
                  ].map((month) => (
                    <Pressable
                      key={month}
                      onPress={() =>
                        setFilters({
                          ...filters,
                          month,
                          from_date: '',
                          to_date: '',
                        })
                      }
                      style={{
                        paddingHorizontal: sizes.sm,
                        paddingVertical: sizes.xs,
                        borderRadius: sizes.cardRadius,
                        marginRight: sizes.xs,
                        backgroundColor:
                          filters.month === month
                            ? colors.primary
                            : colors.gray + '20',
                      }}
                    >
                      <Text
                        semibold
                        size={12}
                        style={{
                          color: filters.month === month ? '#fff' : colors.text,
                        }}
                      >
                        {month || 'All'}
                      </Text>
                    </Pressable>
                  ))}
                </Block>
              </ScrollView>
            </Block>

            {/* Year Filter */}
            <Block marginBottom={sizes.sm}>
              <Text semibold marginBottom={sizes.xs}>
                Year
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <Block row>
                  {['', '2024', '2025', '2026'].map((year) => (
                    <Pressable
                      key={year}
                      onPress={() =>
                        setFilters({
                          ...filters,
                          year,
                          from_date: '',
                          to_date: '',
                        })
                      }
                      style={{
                        paddingHorizontal: sizes.sm,
                        paddingVertical: sizes.xs,
                        borderRadius: sizes.cardRadius,
                        marginRight: sizes.xs,
                        backgroundColor:
                          filters.year === year
                            ? colors.primary
                            : colors.gray + '20',
                      }}
                    >
                      <Text
                        semibold
                        size={12}
                        style={{
                          color: filters.year === year ? '#fff' : colors.text,
                        }}
                      >
                        {year || 'All'}
                      </Text>
                    </Pressable>
                  ))}
                </Block>
              </ScrollView>
            </Block>

            {/* Sort Options */}
            <Block marginBottom={sizes.sm}>
              <Text semibold marginBottom={sizes.xs}>
                Sort By
              </Text>
              <Block row wrap>
                {[
                  {label: 'Date', value: 'created_at'},
                  {label: 'Amount', value: 'quote_grand_total'},
                  {label: 'Status', value: 'quote_status'},
                ].map((option) => (
                  <Pressable
                    key={option.value}
                    onPress={() =>
                      setFilters({...filters, sort_by: option.value})
                    }
                    style={{
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.xs,
                      borderRadius: sizes.cardRadius,
                      marginRight: sizes.xs,
                      marginBottom: sizes.xs,
                      backgroundColor:
                        filters.sort_by === option.value
                          ? colors.primary
                          : colors.gray + '20',
                    }}
                  >
                    <Text
                      semibold
                      size={12}
                      style={{
                        color:
                          filters.sort_by === option.value
                            ? '#fff'
                            : colors.text,
                      }}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </Block>
            </Block>

            {/* Sort Order */}
            <Block marginBottom={sizes.xl}>
              <Text semibold marginBottom={sizes.xs}>
                Sort Order
              </Text>
              <Block row>
                {[
                  {label: 'Newest First', value: 'desc'},
                  {label: 'Oldest First', value: 'asc'},
                ].map((option) => (
                  <Pressable
                    key={option.value}
                    onPress={() =>
                      setFilters({...filters, sort_order: option.value})
                    }
                    style={{
                      paddingHorizontal: sizes.sm,
                      paddingVertical: sizes.xs,
                      borderRadius: sizes.cardRadius,
                      marginRight: sizes.xs,
                      backgroundColor:
                        filters.sort_order === option.value
                          ? colors.primary
                          : colors.gray + '20',
                    }}
                  >
                    <Text
                      semibold
                      size={12}
                      style={{
                        color:
                          filters.sort_order === option.value
                            ? '#fff'
                            : colors.text,
                      }}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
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
      <Block flex={1} paddingHorizontal={sizes.s}>
        {/* Header */}
        <Block flex={0} marginBottom={sizes.sm}>
          <Text h4 semibold>
            Purchase Quotes
          </Text>
          {pagination.total > 0 && (
            <Text size={12} gray marginTop={sizes.xs}>
              Showing {quotes.length} of {pagination.total} quotes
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
              placeholder="Search by quote no, supplier..."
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
            onPress={() => setShowAdvancedFilters(true)}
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
        ) : quotes.length === 0 ? (
          <Block flex={1} align="center" justify="center">
            <Ionicons
              name="document-text-outline"
              size={64}
              color={colors.gray}
            />
            <Text gray marginTop={sizes.sm}>
              No purchase quotes found
            </Text>
          </Block>
        ) : (
          <FlatList
            data={quotes}
            renderItem={renderQuoteCard}
            keyExtractor={(item) => String(item.quotation_hdr_id)}
            onEndReached={() => {
              // Prevent automatic onEndReached triggers; require momentum scroll
              if (!quoteOnEndReachedDuringMomentum.current) return;
              if (hasMore && !loadingMore) {
                setLoadingMore(true);
                const nextPage = page + 1;
                console.log(
                  '[PurchaseQuoteList] Loading more quotes, page:',
                  nextPage,
                );
                fetchPurchaseQuotes(nextPage, true)
                  .then(() => setPage(nextPage))
                  .finally(() => setLoadingMore(false));
              }
              quoteOnEndReachedDuringMomentum.current = false;
            }}
            onEndReachedThreshold={0.5}
            onMomentumScrollBegin={() => {
              quoteOnEndReachedDuringMomentum.current = true;
            }}
            ListFooterComponent={renderFooter}
            refreshing={refreshing}
            onRefresh={onRefresh}
            initialNumToRender={20}
            maxToRenderPerBatch={20}
            windowSize={10}
            removeClippedSubviews={true}
          />
        )}
      </Block>

      {/* Quote Detail Modal */}
      {renderQuoteDetail()}

      {/* Advanced Filters Modal */}
      {renderAdvancedFiltersModal()}
    </Block>
  );
};

export default PurchaseQuoteList;
