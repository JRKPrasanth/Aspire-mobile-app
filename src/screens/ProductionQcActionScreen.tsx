import React, {useCallback, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {Block, Button, Text} from '../components';
import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import QcWorkflowService from '../services/QcWorkflowService';

type RouteParams = {
  mode: 'create' | 'view' | 'approval';
  recordId?: number;
  source?: {
    qaSubmitId: number;
  };
};

const ProductionQcActionScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const {sizes, gradients} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const {mode, recordId, source} = (route.params || {}) as RouteParams;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [header, setHeader] = useState<any>(null);
  const [lines, setLines] = useState<any[]>([]);
  const [lookups, setLookups] = useState<any>({});
  const [showTrxStatusOptions, setShowTrxStatusOptions] = useState(false);
  const [showRejectionTypeOptions, setShowRejectionTypeOptions] = useState(false);

  const approvalMode = mode === 'approval';
  const readOnly = mode === 'view';

  const screenTitle = useMemo(() => {
    switch (mode) {
      case 'create':
        return 'Create Production QC';
      case 'approval':
        return 'Production QC Approval';
      default:
        return 'Production QC View';
    }
  }, [mode]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (mode === 'create' && source?.qaSubmitId) {
        const response = await QcWorkflowService.getCreateContext('productionQc', {
          qaSubmitId: source.qaSubmitId,
          type: 'QCCHECK',
        });
        const data = response.data?.data || response.data;
        setHeader(data?.header || null);
        setLines(data?.lines || []);
        setLookups(data?.lookups || {});
      } else if (recordId) {
        const response = await QcWorkflowService.getDetail('productionQc', recordId, {
          type: approvalMode ? 'QCAPPROVE' : 'QCCHECK',
        });
        const data = response.data?.data || response.data;
        setHeader(data?.header || null);
        setLines(data?.lines || []);
        setLookups(data?.lookups || {});
      }
      setShowTrxStatusOptions(false);
      setShowRejectionTypeOptions(false);
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Failed to load production QC data');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [mode, recordId, source?.qaSubmitId])
  );

  const updateLine = (index: number, patch: Record<string, any>) => {
    setLines((prev) => prev.map((line, idx) => (idx === index ? {...line, ...patch} : line)));
  };

  const trxStatusOptions = useMemo(() => (Array.isArray(lookups?.trx_status) ? lookups.trx_status : []), [lookups]);
  const rejectionTypeOptions = useMemo(() => (Array.isArray(lookups?.rejection_type) ? lookups.rejection_type : []), [lookups]);
  const qcType = String(header?.qc_type || 'batchwise').toLowerCase();

  const saveRecord = async (approvalAction?: 'APPROVED' | 'REJECTED' | 'Conditional Acceptance') => {
    if (!header) {
      return;
    }

    if (!approvalMode) {
      if (!String(header?.trx_status || '').trim()) {
        Alert.alert('Required', 'Trx Status is required.');
        return;
      }

      if (!String(header?.rejection_type || '').trim()) {
        Alert.alert('Required', 'Rejection Type is required.');
        return;
      }

      if (qcType === 'qtywise') {
        if (!String(header?.accepted_qty || '').trim()) {
          Alert.alert('Required', 'Accepted Qty is required for Qtywise.');
          return;
        }

        if (!String(header?.rejected_qty || '').trim()) {
          Alert.alert('Required', 'Rejected Qty is required for Qtywise.');
          return;
        }
      }
    }

    try {
      setSaving(true);
      const payloadHeader = {...header};

      if (!approvalMode) {
        payloadHeader.qa_status = payloadHeader.qa_status || 'INITIATED';
      } else if (approvalAction === 'APPROVED') {
        payloadHeader.qa_status = 'APPROVED';
      } else if (approvalAction === 'REJECTED') {
        payloadHeader.qa_status = 'REJECTED';
      } else if (approvalAction === 'Conditional Acceptance') {
        payloadHeader.qa_status = 'APPROVED';
        payloadHeader.trx_status = 'CONDITIONAL ACCEPTED';
      }

      const payload = {
        ...payloadHeader,
        type: approvalMode ? 'QCAPPROVE' : 'QCCHECK',
        lines: lines.map((line) => ({
          quality_spec_trx_line_id: line.quality_spec_trx_line_id || '',
          line_no: line.line_no,
          parameter: line.parameter,
          spec_criteria: line.spec_criteria_id || line.spec_criteria,
          spec_value_from: line.spec_value_from,
          spec_value_to: line.spec_value_to,
          measurement: line.measurement || '',
          comments: line.comments || '',
          qc_comments: line.qc_comments || '',
          uom: line.uom || '',
        })),
      };

      await QcWorkflowService.saveProductionQc(payload);
      Alert.alert('Success', 'Production QC saved successfully.', [
        {text: 'OK', onPress: () => navigation.goBack()},
      ]);
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Failed to save production QC');
    } finally {
      setSaving(false);
    }
  };

  return (
    <LinearGradient colors={['#0A2B29', '#0F172A', '#111827']} style={styles.gradient}>
      <View style={{flex: 1}}>
        <Block
          flex={0}
          row
          align="center"
          paddingHorizontal={sizes.padding}
          style={[styles.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerIcon}>
            <Ionicons name="construct-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>{screenTitle}</Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.68)'}}>
              Production quality check workflow
            </Text>
          </Block>
        </Block>

        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color="#14B8A6" />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: sizes.padding,
              paddingTop: sizes.sm,
              paddingBottom: sizes.l + bottomBarHeight,
            }}>
            {header ? (
              <View style={styles.summaryCard}>
                  <Text h5 semibold style={{color: '#FFFFFF'}}>Header</Text>
                <Text size={12} style={styles.headerField}>Reference No: {header.reference_no || ''}</Text>
                <Text size={12} style={styles.headerField}>QA Status: {header.qa_status || 'INITIATED'}</Text>
                <Text size={12} style={styles.headerField}>Job No: {header.job_no || ''}</Text>
                <Text size={12} style={styles.headerField}>Product: {header.product_code ? `${header.product_code} - ${header.product_name || ''}` : header.product_name || ''}</Text>
                <Text size={12} style={styles.headerField}>Batch No: {header.batch_no || ''}</Text>
                <Text size={12} style={styles.headerField}>Quality Type: {header.quality_type || ''}</Text>
                <Text size={12} style={styles.headerField}>QA Trx Date: {header.qatrx_date || ''}</Text>
                <Text size={12} style={styles.headerField}>Job Date: {header.job_date || ''}</Text>
                <Text size={12} style={styles.headerField}>UOM Code: {header.uom_code || ''}</Text>
                <Text size={12} style={styles.headerField}>Verifier: {header.verifier_name || header.verifier || ''}</Text>
                <Text size={12} style={styles.headerField}>Manufacturer Date: {header.manufacturer_date || ''}</Text>
                <Text size={12} style={styles.headerField}>Product Expiry Date: {header.product_expiry_date || ''}</Text>
                <Text size={12} style={styles.headerField}>Jobcard Qty: {header.jobcard_qty || ''}</Text>
                <Text size={12} style={styles.headerField}>Production Qty: {header.production_qty || ''}</Text>
                <Text size={12} style={styles.headerField}>Trx Status: {header.trx_status || '-- Please Select --'}</Text>
              </View>
            ) : null}

            {!approvalMode ? (
              <View style={styles.card}>
                <Text semibold style={styles.cardTitle}>QC Entry</Text>
                <TextInput
                  value={String(header?.remarks ?? '')}
                  editable={!readOnly}
                  onChangeText={(value) => setHeader((prev: any) => ({...prev, remarks: value}))}
                  placeholder="Remarks"
                  placeholderTextColor="#94A3B8"
                  style={styles.input}
                />
                <Text size={12} style={styles.groupLabel}>Trx Status *</Text>
                <Pressable
                  onPress={() => {
                    setShowTrxStatusOptions((prev) => !prev);
                    setShowRejectionTypeOptions(false);
                  }}
                  style={styles.selectField}>
                  <Text size={13} style={styles.selectFieldText}>
                    {String(header?.trx_status || '').trim() || '-- Please Select --'}
                  </Text>
                  <Ionicons
                    name={showTrxStatusOptions ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color="#E2E8F0"
                  />
                </Pressable>
                {showTrxStatusOptions ? (
                  <View style={styles.selectMenu}>
                    {trxStatusOptions.map((option: any) => {
                      const active = String(header?.trx_status ?? '') === String(option.value);

                      return (
                        <Pressable
                          key={String(option.value)}
                          onPress={() => {
                            setHeader((prev: any) => ({
                              ...prev,
                              trx_status: option.value,
                              qa_status: prev?.qa_status || 'INITIATED',
                            }));
                            setShowTrxStatusOptions(false);
                          }}
                          style={[styles.selectOption, active && styles.selectOptionActive]}>
                          <Text size={13} style={styles.selectOptionText}>{option.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                <Text size={12} style={styles.groupLabel}>Rejection Type *</Text>
                <Pressable
                  onPress={() => {
                    setShowRejectionTypeOptions((prev) => !prev);
                    setShowTrxStatusOptions(false);
                  }}
                  style={styles.selectField}>
                  <Text size={13} style={styles.selectFieldText}>
                    {String(header?.rejection_type || '').trim() || '-- Please Select --'}
                  </Text>
                  <Ionicons
                    name={showRejectionTypeOptions ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color="#E2E8F0"
                  />
                </Pressable>
                {showRejectionTypeOptions ? (
                  <View style={styles.selectMenu}>
                    {rejectionTypeOptions.map((option: any) => {
                      const active = String(header?.rejection_type ?? '') === String(option.value);

                      return (
                        <Pressable
                          key={String(option.value)}
                          onPress={() => {
                            setHeader((prev: any) => ({...prev, rejection_type: option.value}));
                            setShowRejectionTypeOptions(false);
                          }}
                          style={[styles.selectOption, active && styles.selectOptionActive]}>
                          <Text size={13} style={styles.selectOptionText}>{option.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                <Text size={12} style={styles.groupLabel}>QC Type</Text>
                <View style={styles.optionWrap}>
                  {[
                    {value: 'batchwise', label: 'Batchwise'},
                    {value: 'qtywise', label: 'Qtywise'},
                  ].map((option) => {
                    const active = qcType === option.value;

                    return (
                      <Pressable
                        key={option.value}
                        onPress={() =>
                          setHeader((prev: any) => ({
                            ...prev,
                            qc_type: option.value,
                          }))
                        }
                        style={[styles.optionChip, active && styles.optionChipActive]}>
                        <Text size={12} style={{color: '#FFFFFF'}}>{option.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                {qcType === 'qtywise' ? (
                  <View style={styles.qtyPanel}>
                    <Text size={12} style={styles.groupLabel}>Accepted Qty</Text>
                    <TextInput
                      value={String(header?.accepted_qty ?? '')}
                      editable={!readOnly}
                      onChangeText={(value) => setHeader((prev: any) => ({...prev, accepted_qty: value}))}
                      placeholder="Accepted Qty"
                      placeholderTextColor="#94A3B8"
                      style={styles.input}
                    />
                    <Text size={12} style={styles.groupLabel}>Rejected Qty</Text>
                    <TextInput
                      value={String(header?.rejected_qty ?? '')}
                      editable={!readOnly}
                      onChangeText={(value) => setHeader((prev: any) => ({...prev, rejected_qty: value}))}
                      placeholder="Rejected Qty"
                      placeholderTextColor="#94A3B8"
                      style={styles.input}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}

            {qcType === 'batchwise' ? lines.map((line, index) => (
              <View key={`${line.quality_spec_trx_line_id || index}`} style={styles.card}>
                <Text semibold style={styles.cardTitle}>
                  {line.line_no}. {line.parameter}
                </Text>
                <Text size={11} style={styles.metaText}>
                  {line.spec_criteria} | {line.spec_value_from || '-'} to {line.spec_value_to || '-'} | {line.uom || '-'}
                </Text>
                {line.old_measurement ? (
                  <Text size={11} style={styles.metaText}>Old Observation: {String(line.old_measurement)}</Text>
                ) : null}
                {line.measurement_input === 'select' ? (
                  <View style={styles.optionWrap}>
                    {(line.pass_fail_options || []).map((option: any) => {
                      const active = String(line.measurement ?? '') === String(option.value);
                      return (
                        <Pressable
                          key={String(option.value)}
                          onPress={() => updateLine(index, {measurement: option.value})}
                          style={[styles.optionChip, active && styles.optionChipActive]}>
                          <Text size={12} style={{color: '#FFFFFF'}}>{option.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <TextInput
                    value={String(line.measurement ?? '')}
                    editable={!readOnly}
                    onChangeText={(value) => updateLine(index, {measurement: value})}
                    placeholder="Observation"
                    placeholderTextColor="#94A3B8"
                    style={styles.input}
                  />
                )}
                {!approvalMode ? (
                  <TextInput
                    value={String(line.comments ?? '')}
                    editable={!readOnly}
                    onChangeText={(value) => updateLine(index, {comments: value})}
                    placeholder="Comments"
                    placeholderTextColor="#94A3B8"
                    style={styles.input}
                  />
                ) : null}
                {approvalMode ? (
                  <View style={styles.optionWrap}>
                    {(line.qc_comments_options || []).map((option: any) => {
                      const active = String(line.qc_comments ?? '') === String(option.value);
                      return (
                        <Pressable
                          key={String(option.value)}
                          onPress={() => updateLine(index, {qc_comments: option.value})}
                          style={[styles.optionChip, active && styles.optionChipActive]}>
                          <Text size={12} style={{color: '#FFFFFF'}}>{option.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            )) : null}

            {!readOnly ? (
              <View style={{marginTop: 8}}>
                {approvalMode ? (
                  <View style={styles.actionStack}>
                    <Button gradient={gradients.success} onPress={() => saveRecord('APPROVED')} disabled={saving}>
                      <Text semibold style={{color: '#FFFFFF'}}>{saving ? 'Saving...' : 'Approve'}</Text>
                    </Button>
                    <Button style={styles.warningButton} onPress={() => saveRecord('Conditional Acceptance')} disabled={saving}>
                      <Text semibold style={{color: '#FFFFFF'}}>Conditional Acceptance</Text>
                    </Button>
                    <Button style={styles.rejectButton} onPress={() => saveRecord('REJECTED')} disabled={saving}>
                      <Text semibold style={{color: '#FFFFFF'}}>Reject</Text>
                    </Button>
                  </View>
                ) : (
                  <Button gradient={gradients.primary} onPress={() => saveRecord()} disabled={saving}>
                    <Text semibold style={{color: '#FFFFFF'}}>
                      {saving ? 'Saving...' : 'Save Quality Check'}
                    </Text>
                  </Button>
                )}
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {flex: 1},
  header: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.16)',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#14B8A6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  loaderWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    padding: 16,
    marginBottom: 14,
  },
  headerField: {
    color: '#CBD5E1',
    marginTop: 6,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    padding: 14,
    marginBottom: 12,
  },
  cardTitle: {
    color: '#FFFFFF',
  },
  metaText: {
    color: '#CBD5E1',
    marginTop: 6,
    marginBottom: 10,
  },
  groupLabel: {
    color: 'rgba(255,255,255,0.8)',
    marginTop: 12,
    marginBottom: 8,
  },
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 2,
  },
  selectField: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectFieldText: {
    color: '#FFFFFF',
    flex: 1,
    paddingRight: 12,
  },
  selectMenu: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(15,23,42,0.96)',
    borderRadius: 14,
    overflow: 'hidden',
  },
  selectOption: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  selectOptionActive: {
    backgroundColor: 'rgba(15,118,110,0.26)',
  },
  selectOptionText: {
    color: '#FFFFFF',
  },
  optionChip: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  optionChipActive: {
    backgroundColor: '#0F766E',
    borderColor: '#14B8A6',
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFFFFF',
    marginTop: 10,
  },
  actionStack: {
    gap: 10,
  },
  qtyPanel: {
    marginTop: 8,
  },
  warningButton: {
    backgroundColor: '#D97706',
  },
  rejectButton: {
    backgroundColor: '#B91C1C',
  },
});

export default ProductionQcActionScreen;
