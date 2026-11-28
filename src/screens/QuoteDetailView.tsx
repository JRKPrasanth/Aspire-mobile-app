/**
 * QuoteDetailView.tsx
 *
 * Displays full purchase quotation details with view/edit capability
 * Used for approval workflow - allows viewing and editing before approve/reject
 */
import React, {useState, useEffect, useCallback} from 'react';
import {
  Alert,
  ScrollView,
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  Linking,
  RefreshControl,
  View,
  Modal,
} from 'react-native';
import {useNavigation, useRoute, RouteProp} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';

import {useTheme, useTranslation} from '../hooks';
import {Block, Button, Text} from '../components';
import PurchaseQuoteService from '../services/PurchaseQuoteService';
import SessionGuardService from '../services/SessionGuardService';

type RouteParams = {
  QuoteDetailView: {
    quotationId: number;
    quotationNo: string;
    mode: 'view' | 'approval' | 'edit';
  };
};

interface QuotationLine {
  line_no: number;
  product_id: number;
  product_code: string;
  product_name: string;
  concatenated_product: string;
  qty: number;
  unit_price: number;
  discount_percentage: number;
  discount_amount: number;
  line_sub_total: number;
  tax_group_id: number;
  tax_amount: number;
  line_total: number;
  hsn_code: string;
  promised_date: string;
  comments: string;
}

interface Attachment {
  id: number | null;
  name: string;
  url: string;
  path: string;
  size: number;
  mime_type: string;
  source: 'api' | 'web';
  uploaded_at: string | null;
}

interface QuotationDetails {
  quotation_hdr_id: number;
  quotation_no: string;
  quotation_date: string;
  quote_status: string;
  supplier_id: number;
  supplier_name: string;
  supplier_site_id: number;
  supplier_site_name: string;
  supplier_address: string;
  payment_term_name: string;
  payment_method_name: string;
  delivery_term_name: string;
  insurance_term_name: string;
  freight_carrier_name: string;
  bill_to_address: string;
  ship_to_address: string;
  delivery_date: string;
  supplier_ref_no: string;
  project_name: string;
  remarks: string;
  // Charges
  packing_charges: number;
  packing_tax_amount: number;
  transport_charges: number;
  transport_tax_amount: number;
  insurance_charges: number;
  insurance_charge_tax_amount: number;
  unloading_charges: number;
  unloading_tax_amount: number;
  other_frieght_amount: number;
  other_freight_tax_amount: number;
  other_tax_amount: number;
  // Totals
  quote_sub_total: number;
  quote_tax_total: number;
  quote_discount_total: number;
  quote_grand_total: number;
  // Lines
  lines: QuotationLine[];
}

const QuoteDetailView = () => {
  const {t} = useTranslation();
  const {colors, sizes} = useTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RouteParams, 'QuoteDetailView'>>();

  const {quotationId, quotationNo, mode = 'view'} = route.params || {};

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [quote, setQuote] = useState<QuotationDetails | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [expandedSections, setExpandedSections] = useState({
    supplier: true,
    products: true,
    charges: false,
    attachments: true,
    terms: false,
  });
  const [isEditing, setIsEditing] = useState(false);
  const [editedRemarks, setEditedRemarks] = useState('');
  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    if (quotationId) {
      fetchQuoteDetails();
      fetchAttachments();
    }
  }, [quotationId]);

  const fetchQuoteDetails = async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      console.log('[QuoteDetailView] Fetching quote details:', quotationId);
      const data = await PurchaseQuoteService.getQuotationDetails(quotationId);
      console.log(
        '[QuoteDetailView] Quote details received:',
        data?.quotation_no,
      );

      // Handle nested structure
      const quoteData = data?.header || data;
      const linesData = data?.lines || quoteData?.lines || [];

      setQuote({
        ...quoteData,
        lines: linesData,
      });
      setEditedRemarks(quoteData?.remarks || '');
    } catch (error: any) {
      console.error('[QuoteDetailView] Error fetching details:', error);
      Alert.alert('Error', error.message || 'Failed to load quotation details');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchAttachments = async () => {
    try {
      console.log('[QuoteDetailView] Fetching attachments:', quotationId);
      const data =
        await PurchaseQuoteService.getQuotationAttachments(quotationId);
      console.log('[QuoteDetailView] Attachments received:', data?.length || 0);
      setAttachments(data || []);
    } catch (error: any) {
      console.error('[QuoteDetailView] Error fetching attachments:', error);
      // Don't show alert, just log - attachments are optional
    }
  };

  const handleApprove = async () => {
    Alert.alert(
      'Approve Quote',
      `Are you sure you want to approve "${quote?.quotation_no}"?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Approve',
          style: 'default',
          onPress: async () => {
            setActionLoading(true);
            try {
              await PurchaseQuoteService.approveQuotation(quotationId);
              Alert.alert('Success', 'Quote approved successfully', [
                {text: 'OK', onPress: () => navigation.goBack()},
              ]);
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to approve quote');
            } finally {
              setActionLoading(false);
            }
          },
        },
      ],
    );
  };

  const handleRejectConfirm = async () => {
    if (!rejectReason.trim()) {
      Alert.alert('Error', 'Please enter a rejection reason');
      return;
    }

    setActionLoading(true);
    try {
      await PurchaseQuoteService.rejectQuotation(quotationId, rejectReason);
      setRejectModalVisible(false);
      Alert.alert('Success', 'Quote rejected', [
        {text: 'OK', onPress: () => navigation.goBack()},
      ]);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to reject quote');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveChanges = async () => {
    setActionLoading(true);
    try {
      await PurchaseQuoteService.updateQuotation(quotationId, {
        remarks: editedRemarks,
      });
      setIsEditing(false);
      Alert.alert('Success', 'Changes saved successfully');
      fetchQuoteDetails();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to save changes');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenAttachment = async (attachment: Attachment) => {
    try {
      const url = attachment.url;
      await SessionGuardService.runExternalActivity(
        'quote_attachment_viewer',
        async () => {
          const supported = await Linking.canOpenURL(url);
          if (!supported) {
            throw new Error('Unsupported attachment URL');
          }
          await Linking.openURL(url);
        },
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to open file');
    }
  };

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
    }).format(amount || 0);
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return '-';
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType?.includes('pdf')) return 'document-text';
    if (mimeType?.includes('image')) return 'image';
    if (mimeType?.includes('word') || mimeType?.includes('document'))
      return 'document';
    if (mimeType?.includes('excel') || mimeType?.includes('spreadsheet'))
      return 'grid';
    return 'attach';
  };

  const SectionHeader = ({
    title,
    section,
    icon,
  }: {
    title: string;
    section: keyof typeof expandedSections;
    icon: string;
  }) => (
    <Pressable
      onPress={() => toggleSection(section)}
      style={[styles.sectionHeader, {backgroundColor: colors.card}]}
    >
      <Block row align="center">
        <Ionicons name={icon as any} size={18} color={colors.primary} />
        <Text semibold size={14} marginLeft={sizes.sm}>
          {title}
        </Text>
      </Block>
      <Ionicons
        name={expandedSections[section] ? 'chevron-up' : 'chevron-down'}
        size={20}
        color={colors.gray}
      />
    </Pressable>
  );

  const InfoRow = ({label, value}: {label: string; value: string}) => (
    <Block row justify="space-between" marginBottom={sizes.xs}>
      <Text size={12} gray style={{flex: 1}}>
        {label}
      </Text>
      <Text size={12} semibold style={{flex: 2}} align="right">
        {value || '-'}
      </Text>
    </Block>
  );

  if (loading) {
    return (
      <Block safe flex={1} justify="center" align="center">
        <ActivityIndicator size="large" color={colors.primary} />
        <Text gray size={12} marginTop={sizes.sm}>
          Loading quotation details...
        </Text>
      </Block>
    );
  }

  if (!quote) {
    return (
      <Block safe flex={1} justify="center" align="center">
        <Ionicons name="alert-circle-outline" size={48} color={colors.danger} />
        <Text size={14} marginTop={sizes.sm}>
          Quotation not found
        </Text>
        <Button
          marginTop={sizes.md}
          paddingHorizontal={sizes.l}
          onPress={() => navigation.goBack()}
        >
          <Text white>Go Back</Text>
        </Button>
      </Block>
    );
  }

  return (
    <Block safe>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingBottom: sizes.xxl}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchQuoteDetails(true)}
            tintColor={colors.primary}
          />
        }
      >
        <Block paddingHorizontal={sizes.padding} paddingTop={sizes.sm}>
          {/* Header Card */}
          <Block
            card
            padding={sizes.md}
            marginBottom={sizes.md}
            style={{backgroundColor: colors.card}}
          >
            <Block row justify="space-between" align="center">
              <Block flex={0}>
                <Text h5 semibold>
                  {quote.quotation_no}
                </Text>
                <Text size={12} gray>
                  {formatDate(quote.quotation_date)}
                </Text>
              </Block>
              <Block
                flex={0}
                paddingHorizontal={sizes.sm}
                paddingVertical={sizes.xs}
                radius={sizes.xs}
                style={{
                  backgroundColor:
                    quote.quote_status === 'INITIATED'
                      ? String(colors.warning) + '33'
                      : quote.quote_status === 'APPROVED'
                        ? String(colors.success) + '33'
                        : String(colors.danger) + '33',
                }}
              >
                <Text
                  size={11}
                  semibold
                  color={
                    quote.quote_status === 'INITIATED'
                      ? colors.warning
                      : quote.quote_status === 'APPROVED'
                        ? colors.success
                        : colors.danger
                  }
                >
                  {quote.quote_status}
                </Text>
              </Block>
            </Block>

            <Block marginTop={sizes.md}>
              <Block row justify="space-between" marginBottom={sizes.xs}>
                <Text size={12} gray>
                  Grand Total
                </Text>
                <Text h5 semibold color={colors.primary}>
                  {formatCurrency(quote.quote_grand_total)}
                </Text>
              </Block>
              <Block row justify="space-between">
                <Text size={11} gray>
                  Subtotal: {formatCurrency(quote.quote_sub_total)}
                </Text>
                <Text size={11} gray>
                  Tax: {formatCurrency(quote.quote_tax_total)}
                </Text>
              </Block>
            </Block>
          </Block>

          {/* Supplier Section */}
          <SectionHeader
            title="Supplier Information"
            section="supplier"
            icon="business-outline"
          />
          {expandedSections.supplier && (
            <Block
              card
              padding={sizes.md}
              marginBottom={sizes.md}
              style={{backgroundColor: colors.card}}
            >
              <InfoRow label="Supplier" value={quote.supplier_name} />
              <InfoRow label="Site" value={quote.supplier_site_name} />
              <InfoRow label="Address" value={quote.supplier_address} />
              <InfoRow label="Ref No." value={quote.supplier_ref_no} />
              <InfoRow
                label="Delivery Date"
                value={formatDate(quote.delivery_date)}
              />
            </Block>
          )}

          {/* Products Section */}
          <SectionHeader
            title={`Products (${quote.lines?.length || 0})`}
            section="products"
            icon="cart-outline"
          />
          {expandedSections.products && (
            <Block marginBottom={sizes.md}>
              {quote.lines?.map((line, index) => (
                <Block
                  key={`line-${index}`}
                  card
                  padding={sizes.sm}
                  marginBottom={sizes.xs}
                  style={{backgroundColor: colors.card}}
                >
                  <Block row justify="space-between" marginBottom={sizes.xs}>
                    <Text size={12} semibold style={{flex: 1}}>
                      {line.concatenated_product || line.product_name}
                    </Text>
                    <Text size={12} semibold color={colors.primary}>
                      {formatCurrency(line.line_total)}
                    </Text>
                  </Block>
                  <Block row justify="space-between">
                    <Text size={11} gray>
                      Qty: {line.qty} × {formatCurrency(line.unit_price)}
                    </Text>
                    <Text size={11} gray>
                      Tax: {formatCurrency(line.tax_amount)}
                    </Text>
                  </Block>
                  {line.discount_amount > 0 && (
                    <Text size={11} color={colors.success}>
                      Discount: -{formatCurrency(line.discount_amount)}
                    </Text>
                  )}
                  {line.comments && (
                    <Text size={10} gray marginTop={sizes.xs}>
                      Note: {line.comments}
                    </Text>
                  )}
                </Block>
              ))}
            </Block>
          )}

          {/* Additional Charges Section */}
          <SectionHeader
            title="Additional Charges"
            section="charges"
            icon="cash-outline"
          />
          {expandedSections.charges && (
            <Block
              card
              padding={sizes.md}
              marginBottom={sizes.md}
              style={{backgroundColor: colors.card}}
            >
              {quote.packing_charges > 0 && (
                <InfoRow
                  label="Packing Charges"
                  value={`${formatCurrency(quote.packing_charges)} (Tax: ${formatCurrency(
                    quote.packing_tax_amount,
                  )})`}
                />
              )}
              {quote.transport_charges > 0 && (
                <InfoRow
                  label="Transport Charges"
                  value={`${formatCurrency(quote.transport_charges)} (Tax: ${formatCurrency(
                    quote.transport_tax_amount,
                  )})`}
                />
              )}
              {quote.insurance_charges > 0 && (
                <InfoRow
                  label="Insurance Charges"
                  value={`${formatCurrency(quote.insurance_charges)} (Tax: ${formatCurrency(
                    quote.insurance_charge_tax_amount,
                  )})`}
                />
              )}
              {quote.unloading_charges > 0 && (
                <InfoRow
                  label="Unloading Charges"
                  value={`${formatCurrency(quote.unloading_charges)} (Tax: ${formatCurrency(
                    quote.unloading_tax_amount,
                  )})`}
                />
              )}
              {quote.other_frieght_amount > 0 && (
                <InfoRow
                  label="Other Freight"
                  value={`${formatCurrency(quote.other_frieght_amount)} (Tax: ${formatCurrency(
                    quote.other_freight_tax_amount,
                  )})`}
                />
              )}
              {!quote.packing_charges &&
                !quote.transport_charges &&
                !quote.insurance_charges &&
                !quote.unloading_charges &&
                !quote.other_frieght_amount && (
                  <Text size={12} gray center>
                    No additional charges
                  </Text>
                )}
            </Block>
          )}

          {/* Attachments Section */}
          <SectionHeader
            title={`Attachments (${attachments.length})`}
            section="attachments"
            icon="attach-outline"
          />
          {expandedSections.attachments && (
            <Block marginBottom={sizes.md}>
              {attachments.length === 0 ? (
                <Block
                  card
                  padding={sizes.md}
                  align="center"
                  style={{backgroundColor: colors.card}}
                >
                  <Ionicons
                    name="document-outline"
                    size={32}
                    color={colors.gray}
                  />
                  <Text size={12} gray marginTop={sizes.xs}>
                    No attachments
                  </Text>
                </Block>
              ) : (
                attachments.map((att, index) => (
                  <Pressable
                    key={`att-${index}`}
                    onPress={() => handleOpenAttachment(att)}
                    style={({pressed}) => [
                      styles.attachmentItem,
                      {
                        backgroundColor: colors.card,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <Block row align="center">
                      <Block
                        flex={0}
                        padding={sizes.xs}
                        radius={sizes.xs}
                        style={{backgroundColor: String(colors.primary) + '33'}}
                      >
                        <Ionicons
                          name={getFileIcon(att.mime_type) as any}
                          size={20}
                          color={colors.primary}
                        />
                      </Block>
                      <Block marginLeft={sizes.sm} flex={1}>
                        <Text size={12} semibold numberOfLines={1}>
                          {att.name}
                        </Text>
                        <Text size={10} gray>
                          {formatFileSize(att.size)} •{' '}
                          {att.source === 'api' ? 'Mobile' : 'Web'}
                        </Text>
                      </Block>
                      <Ionicons
                        name="open-outline"
                        size={18}
                        color={colors.primary}
                      />
                    </Block>
                  </Pressable>
                ))
              )}
            </Block>
          )}

          {/* Terms Section */}
          <SectionHeader
            title="Terms & Conditions"
            section="terms"
            icon="document-text-outline"
          />
          {expandedSections.terms && (
            <Block
              card
              padding={sizes.md}
              marginBottom={sizes.md}
              style={{backgroundColor: colors.card}}
            >
              <InfoRow label="Payment Terms" value={quote.payment_term_name} />
              <InfoRow
                label="Payment Method"
                value={quote.payment_method_name}
              />
              <InfoRow
                label="Delivery Terms"
                value={quote.delivery_term_name}
              />
              <InfoRow
                label="Insurance Terms"
                value={quote.insurance_term_name}
              />
              <InfoRow
                label="Freight Carrier"
                value={quote.freight_carrier_name}
              />
              <InfoRow label="Project" value={quote.project_name} />
            </Block>
          )}

          {/* Remarks */}
          <Block
            card
            padding={sizes.md}
            marginBottom={sizes.md}
            style={{backgroundColor: colors.card}}
          >
            <Block
              row
              justify="space-between"
              align="center"
              marginBottom={sizes.sm}
            >
              <Text semibold size={14}>
                Remarks
              </Text>
              {mode === 'approval' && !isEditing && (
                <Pressable onPress={() => setIsEditing(true)}>
                  <Ionicons name="pencil" size={18} color={colors.primary} />
                </Pressable>
              )}
            </Block>
            {isEditing ? (
              <>
                <TextInput
                  style={[
                    styles.textInput,
                    {
                      borderColor: colors.gray,
                      color: colors.text,
                      backgroundColor: colors.input,
                    },
                  ]}
                  value={editedRemarks}
                  onChangeText={setEditedRemarks}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  placeholder="Enter remarks..."
                  placeholderTextColor={colors.gray}
                />
                <Block row justify="flex-end" marginTop={sizes.sm}>
                  <Button
                    flex={0}
                    paddingHorizontal={sizes.sm}
                    paddingVertical={sizes.xs}
                    marginRight={sizes.sm}
                    style={{backgroundColor: String(colors.gray) + '4D'}}
                    onPress={() => {
                      setIsEditing(false);
                      setEditedRemarks(quote.remarks || '');
                    }}
                  >
                    <Text size={12}>Cancel</Text>
                  </Button>
                  <Button
                    flex={0}
                    paddingHorizontal={sizes.sm}
                    paddingVertical={sizes.xs}
                    color={colors.primary}
                    disabled={actionLoading}
                    onPress={handleSaveChanges}
                  >
                    <Text white size={12}>
                      Save
                    </Text>
                  </Button>
                </Block>
              </>
            ) : (
              <Text size={12} gray={!quote.remarks}>
                {quote.remarks || 'No remarks'}
              </Text>
            )}
          </Block>

          {/* Addresses */}
          <Block
            card
            padding={sizes.md}
            marginBottom={sizes.md}
            style={{backgroundColor: colors.card}}
          >
            <Text semibold size={14} marginBottom={sizes.sm}>
              Addresses
            </Text>
            <Text size={11} semibold marginBottom={sizes.xs}>
              Bill To:
            </Text>
            <Text size={11} gray marginBottom={sizes.sm}>
              {quote.bill_to_address || '-'}
            </Text>
            <Text size={11} semibold marginBottom={sizes.xs}>
              Ship To:
            </Text>
            <Text size={11} gray>
              {quote.ship_to_address || '-'}
            </Text>
          </Block>
        </Block>
      </ScrollView>

      {/* Action Buttons for Approval Mode */}
      {mode === 'approval' && quote.quote_status === 'INITIATED' && (
        <Block
          flex={0}
          row
          padding={sizes.padding}
          style={[styles.actionBar, {backgroundColor: colors.card}]}
        >
          <Button
            flex={1}
            row
            color={colors.danger}
            marginRight={sizes.sm}
            disabled={actionLoading}
            onPress={() => setRejectModalVisible(true)}
          >
            <Ionicons name="close" size={20} color="#fff" />
            <Text white semibold marginLeft={sizes.xs}>
              Reject
            </Text>
          </Button>
          <Button
            flex={1}
            row
            color={colors.success}
            disabled={actionLoading}
            onPress={handleApprove}
          >
            {actionLoading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Ionicons name="checkmark" size={20} color="#fff" />
                <Text white semibold marginLeft={sizes.xs}>
                  Approve
                </Text>
              </>
            )}
          </Button>
        </Block>
      )}

      {/* Reject Modal */}
      <Modal
        visible={rejectModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRejectModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, {backgroundColor: colors.card}]}>
            <Text h5 semibold marginBottom={sizes.sm}>
              Reject Quote
            </Text>
            <Text size={12} gray marginBottom={sizes.md}>
              {quote.quotation_no}
            </Text>

            <Text size={12} semibold marginBottom={sizes.xs}>
              Rejection Reason *
            </Text>
            <TextInput
              style={[
                styles.textInput,
                {
                  borderColor: colors.gray,
                  color: colors.text,
                  backgroundColor: colors.input,
                },
              ]}
              placeholder="Enter reason for rejection..."
              placeholderTextColor={colors.gray}
              value={rejectReason}
              onChangeText={setRejectReason}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />

            <Block row justify="space-between" marginTop={sizes.md}>
              <Button
                flex={0}
                paddingHorizontal={sizes.l}
                paddingVertical={sizes.sm}
                radius={sizes.sm}
                style={{backgroundColor: String(colors.gray) + '4D'}}
                onPress={() => setRejectModalVisible(false)}
                disabled={actionLoading}
              >
                <Text size={14}>Cancel</Text>
              </Button>

              <Button
                flex={0}
                paddingHorizontal={sizes.l}
                paddingVertical={sizes.sm}
                radius={sizes.sm}
                color={colors.danger}
                onPress={handleRejectConfirm}
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text white size={14} semibold>
                    Reject
                  </Text>
                )}
              </Button>
            </Block>
          </View>
        </View>
      </Modal>

      {/* Loading Overlay */}
      {actionLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}
    </Block>
  );
};

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginBottom: 4,
  },
  attachmentItem: {
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    minHeight: 80,
    fontSize: 14,
  },
  actionBar: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.1)',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: -2},
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
  },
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

export default QuoteDetailView;
