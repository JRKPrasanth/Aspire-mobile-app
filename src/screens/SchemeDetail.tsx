import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {Text} from '../components';
import {useAppInsets} from '../hooks/useAppInsets';
import useSchemes from '../hooks/useSchemes';
import {SchemeViewType} from '../services/SchemesService';

const SCREEN_GRADIENT = ['#4a1d96', '#1e3a8a', '#312e81'] as const;
const GLASS_BG = 'rgba(255,255,255,0.08)';
const GLASS_BORDER = 'rgba(255,255,255,0.16)';
const TEXT_SECONDARY = 'rgba(255,255,255,0.65)';
const ACCENT = '#8B5CF6';

const formatValue = (value?: string | number | null) => {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  return String(value);
};

const SchemeDetail = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const {selectedScheme, detailLoading, error, loadSchemeDetail, resetSchemeDetail, decideScheme} = useSchemes();
  const [submittingAction, setSubmittingAction] = useState<'approve' | 'reject' | null>(null);
  const [headerExpanded, setHeaderExpanded] = useState(false);

  const schemeId = Number(route.params?.schemeId || 0);
  const sourceViewType = (route.params?.sourceViewType || 'schemes') as SchemeViewType;
  const isSchemeListingView = sourceViewType === 'schemes';

  const refreshDetail = useCallback(async () => {
    if (schemeId > 0) {
      await loadSchemeDetail(schemeId);
    }
  }, [loadSchemeDetail, schemeId]);

  useEffect(() => {
    if (schemeId > 0) {
      void refreshDetail();
    }

    return () => {
      resetSchemeDetail();
    };
  }, [refreshDetail, resetSchemeDetail, schemeId]);

  const handleDecision = (action: 'approve' | 'reject') => {
    const label = action === 'approve' ? 'Approve' : 'Reject';

    Alert.alert(
      `${label} Scheme`,
      `Are you sure you want to ${action} this scheme?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: label,
          style: action === 'reject' ? 'destructive' : 'default',
          onPress: async () => {
            try {
              setSubmittingAction(action);
              await decideScheme(schemeId, action);
              await refreshDetail();
              Alert.alert('Success', `Scheme ${action === 'approve' ? 'approved' : 'rejected'} successfully`, [
                {
                  text: 'OK',
                  onPress: () => navigation.goBack(),
                },
              ]);
            } catch (err: any) {
              Alert.alert('Approval Failed', err?.message || 'Unable to update scheme approval');
            } finally {
              setSubmittingAction(null);
            }
          },
        },
      ],
    );
  };

  if (detailLoading || !selectedScheme) {
    return (
      <LinearGradient colors={SCREEN_GRADIENT} style={styles.gradient}>
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="rgba(255,255,255,0.72)" />
          <Text size={13} style={styles.helperText}>
            {error || 'Loading scheme details...'}
          </Text>
        </View>
      </LinearGradient>
    );
  }

  const {header, lines, actions} = selectedScheme;
  const showApprovalActions = actions.can_approve_level1 || actions.can_approve_level2;
  const showEditButton = isSchemeListingView && actions.can_edit;
  const commonSchemeBase = lines.length > 0 && lines.every(line => line.scheme_base === lines[0]?.scheme_base)
    ? formatValue(lines[0]?.scheme_base)
    : null;
  const commonSchemesType = lines.length > 0 && lines.every(line => line.schemes_type === lines[0]?.schemes_type)
    ? formatValue(lines[0]?.schemes_type)
    : null;

  return (
    <LinearGradient colors={SCREEN_GRADIENT} style={styles.gradient}>
      <View style={[styles.header, {paddingTop: statusBarHeight + 10}]}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <View style={{flex: 1}}>
          <Text size={20} semibold style={styles.headerTitle}>
            Scheme Detail
          </Text>
          <Text size={12} style={styles.headerSubtitle}>
            #{header.schemes_hdr_id} • {header.schemes_name}
          </Text>
        </View>
        <View style={styles.headerIcon}>
          <Ionicons name="document-text-outline" size={20} color="#FFFFFF" />
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 14,
          paddingBottom: 22 + bottomBarHeight,
        }}>
        <View style={styles.heroCard}>
          <Text size={20} semibold style={styles.heroTitle}>
            {header.schemes_name}
          </Text>
          <Text size={12} style={styles.headerSubtitle}>
            {formatValue(header.scheme_type).replace('_', ' ')} • {formatValue(header.created_by_name)}
          </Text>
        </View>

        <View style={styles.glassCard}>
          <Text size={15} semibold style={styles.sectionTitle}>
            Header Information
          </Text>
          <View style={styles.pairedRow}>
            <View style={styles.pairedItem}>
              <Text size={12} style={styles.fieldLabel}>
                Zone
              </Text>
              <Text size={12} semibold style={styles.fieldValueLeft}>
                {formatValue(header.zone_name)}
              </Text>
            </View>
            <View style={styles.pairedItem}>
              <Text size={12} style={styles.fieldLabel}>
                Active
              </Text>
              <Text size={12} semibold style={styles.fieldValueLeft}>
                {formatValue(header.active)}
              </Text>
            </View>
          </View>

          {headerExpanded && (
            <>
              <View style={styles.fieldRow}>
                <Text size={12} style={styles.fieldLabelWide}>
                  Date Range
                </Text>
                <Text size={12} semibold style={styles.fieldValue}>
                  {formatValue(header.start_date)} to {formatValue(header.end_date)}
                </Text>
              </View>

              <View style={styles.pairedRow}>
                <View style={styles.pairedItem}>
                  <Text size={12} style={styles.fieldLabelWide}>
                    Scheme Type
                  </Text>
                  <Text size={12} semibold style={styles.fieldValueLeft}>
                    {formatValue(header.scheme_type).replace('_', ' ')}
                  </Text>
                </View>
                <View style={styles.pairedItem}>
                  <Text size={12} style={styles.fieldLabelWide}>
                    Save Status
                  </Text>
                  <Text size={12} semibold style={styles.fieldValueLeft}>
                    {formatValue(header.savestatus)}
                  </Text>
                </View>
              </View>

              <View style={styles.pairedRow}>
                <View style={styles.pairedItem}>
                  <Text size={12} style={styles.fieldLabelWide}>
                    Created By
                  </Text>
                  <Text size={12} semibold style={styles.fieldValueLeft}>
                    {formatValue(header.created_by_name)}
                  </Text>
                </View>
                <View style={styles.pairedItem}>
                  <Text size={12} style={styles.fieldLabelWide}>
                    Approve Status
                  </Text>
                  <Text size={12} semibold style={styles.fieldValueLeft}>
                    {formatValue(header.approvestatus)}
                  </Text>
                </View>
              </View>
            </>
          )}

          <Pressable onPress={() => setHeaderExpanded(current => !current)} style={styles.collapseBtn}>
            <Ionicons
              name={headerExpanded ? 'chevron-up-outline' : 'chevron-down-outline'}
              size={16}
              color="#FFFFFF"
            />
            <Text size={12} semibold style={styles.collapseText}>
              {headerExpanded ? 'Hide Header Details' : 'Show Header Details'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.linesHeader}>
          <Text size={16} semibold style={styles.sectionTitle}>
            Scheme Lines
          </Text>
          <View style={styles.lineCountBadge}>
            <Text size={10} semibold style={styles.lineCountText}>
              {lines.length} line(s)
            </Text>
          </View>
        </View>

        {(commonSchemeBase || commonSchemesType) && (
          <View style={styles.lineSummaryCard}>
            {commonSchemeBase && (
              <View style={styles.summaryItem}>
                <Text size={10} style={styles.summaryLabel}>
                  Scheme Base
                </Text>
                <Text size={12} semibold style={styles.summaryValue}>
                  {commonSchemeBase}
                </Text>
              </View>
            )}
            {commonSchemesType && (
              <View style={styles.summaryItem}>
                <Text size={12} style={styles.summaryLabelWide}>
                  Schemes Type
                </Text>
                <Text size={12} semibold style={styles.summaryValue}>
                  {commonSchemesType}
                </Text>
              </View>
            )}
          </View>
        )}

        {lines.map(line => (
          <View key={String(line.schemes_lines_id)} style={styles.lineCard}>
            <View style={styles.lineTopRow}>
              <View style={styles.lineNoBadge}>
                <Text size={10} semibold style={styles.lineCountText}>
                  L{line.line_no}
                </Text>
              </View>
              <Text size={13} semibold style={[styles.lineTitle, {flex: 1}]}>
                {formatValue(line.product_name)}
              </Text>
            </View>

            {!commonSchemeBase && (
              <View style={styles.fieldRow}>
                <Text size={12} style={styles.fieldLabel}>
                  Scheme Base
                </Text>
                <Text size={12} semibold style={styles.fieldValue}>
                  {formatValue(line.scheme_base)}
                </Text>
              </View>
            )}

            {!commonSchemesType && (
              <View style={styles.fieldRow}>
                <Text size={12} style={styles.fieldLabel}>
                  Schemes Type
                </Text>
                <Text size={12} semibold style={styles.fieldValue}>
                  {formatValue(line.schemes_type)}
                </Text>
              </View>
            )}

            <View style={styles.fieldRow}>
              <Text size={12} style={styles.fieldLabel}>
                Gift Product
              </Text>
              <Text size={12} semibold style={styles.fieldValue}>
                {formatValue(line.gift_product_name)}
              </Text>
            </View>

            <View style={styles.fieldRow}>
              <Text size={12} style={styles.fieldLabel}>
                Gift Qty
              </Text>
              <Text size={12} semibold style={styles.fieldValue}>
                {formatValue(line.gift_product_qty)}
              </Text>
            </View>

            <View style={styles.pairedRow}>
              <View style={styles.pairedItem}>
                <Text size={12} style={styles.fieldLabelWide}>
                  Value Range
                </Text>
                <Text size={12} semibold style={styles.fieldValueLeft}>
                  {formatValue(line.scheme_base_value_from)} to {formatValue(line.scheme_base_value_to)}
                </Text>
              </View>
              <View style={styles.pairedItem}>
                <Text size={12} style={styles.fieldLabelWide}>
                  Type Value
                </Text>
                <Text size={12} semibold style={styles.fieldValueLeft}>
                  {formatValue(line.schemes_type_value)}
                </Text>
              </View>
            </View>

            <View style={styles.fieldRow}>
              <Text size={12} style={styles.fieldLabel}>
                Comments
              </Text>
              <Text size={12} semibold style={styles.fieldValue}>
                {formatValue(line.comments)}
              </Text>
            </View>
          </View>
        ))}

        {(showEditButton || showApprovalActions) && (
          <View style={styles.bottomActionWrap}>
            {showEditButton && (
              <Pressable
                onPress={() =>
                  navigation.navigate('SchemeCreate', {
                    mode: 'edit',
                    schemeId: header.schemes_hdr_id,
                  })
                }
                style={[styles.bottomActionBtn, styles.editBtn]}>
                <Ionicons name="create-outline" size={17} color="#FFFFFF" />
                <Text size={12} semibold style={styles.bottomActionText}>
                  Edit Scheme
                </Text>
              </Pressable>
            )}

            {showApprovalActions && (
              <View style={styles.bottomDecisionRow}>
                <Pressable
                  disabled={submittingAction !== null}
                  onPress={() => handleDecision('approve')}
                  style={[styles.bottomActionBtn, styles.approveBtn, submittingAction !== null && styles.actionBtnDisabled]}>
                  <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                  <Text size={12} semibold style={styles.bottomActionText}>
                    {submittingAction === 'approve' ? 'Approving...' : 'Approve'}
                  </Text>
                </Pressable>

                <Pressable
                  disabled={submittingAction !== null}
                  onPress={() => handleDecision('reject')}
                  style={[styles.bottomActionBtn, styles.rejectBtn, submittingAction !== null && styles.actionBtnDisabled]}>
                  <Ionicons name="close-circle-outline" size={17} color="#FFFFFF" />
                  <Text size={12} semibold style={styles.bottomActionText}>
                    {submittingAction === 'reject' ? 'Rejecting...' : 'Reject'}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {flex: 1},
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helperText: {
    color: TEXT_SECONDARY,
    marginTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: GLASS_BG,
    borderBottomWidth: 1,
    borderBottomColor: GLASS_BORDER,
  },
  headerBack: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  headerTitle: {
    color: '#FFFFFF',
  },
  headerSubtitle: {
    color: TEXT_SECONDARY,
    marginTop: 3,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT,
    marginLeft: 10,
  },
  heroCard: {
    backgroundColor: 'rgba(139,92,246,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(139,92,246,0.35)',
    borderRadius: 22,
    padding: 18,
    marginBottom: 16,
  },
  heroTitle: {
    color: '#FFFFFF',
  },
  glassCard: {
    backgroundColor: GLASS_BG,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#FFFFFF',
    marginBottom: 12,
  },
  pairedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  pairedItem: {
    width: '48.5%',
    justifyContent: 'flex-start',
    minWidth: 0,
  },
  fieldValueLeft: {
    color: '#FFFFFF',
    marginTop: 2,
    textAlign: 'left',
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  fieldLabel: {
    color: TEXT_SECONDARY,
    width: '40%',
    flexWrap: 'nowrap',
  },
  fieldLabelWide: {
    color: TEXT_SECONDARY,
    width: '55%',
    flexWrap: 'nowrap',
  },
  fieldValue: {
    color: '#FFFFFF',
    flex: 1,
    textAlign: 'right',
  },
  linesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  lineCountBadge: {
    backgroundColor: 'rgba(96,165,250,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(96,165,250,0.35)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  lineCountText: {
    color: '#BFDBFE',
  },
  lineCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  lineSummaryCard: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  summaryItem: {
    flex: 1,
  },
  summaryLabel: {
    color: TEXT_SECONDARY,
  },
  summaryLabelWide: {
    color: TEXT_SECONDARY,
    flexWrap: 'nowrap',
  },
  summaryValue: {
    color: '#FFFFFF',
    marginTop: 4,
  },
  lineTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  lineNoBadge: {
    backgroundColor: 'rgba(139,92,246,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(139,92,246,0.35)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 10,
  },
  lineTitle: {
    color: '#FFFFFF',
    textAlign: 'left',
  },
  bottomActionWrap: {
    marginTop: 4,
  },
  collapseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  collapseText: {
    color: '#FFFFFF',
    marginLeft: 6,
  },
  bottomDecisionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
  },
  bottomActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minWidth: 140,
    marginRight: 10,
    marginBottom: 10,
  },
  editBtn: {
    backgroundColor: '#F59E0B',
  },
  approveBtn: {
    backgroundColor: '#10B981',
  },
  rejectBtn: {
    backgroundColor: '#EF4444',
  },
  actionBtnDisabled: {
    opacity: 0.7,
  },
  bottomActionText: {
    color: '#FFFFFF',
    marginLeft: 6,
  },
});

export default SchemeDetail;
