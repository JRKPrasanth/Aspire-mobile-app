import React, {useCallback, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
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
import PurchaseQcService from '../services/PurchaseQcService';
import QcTestProcessModal from '../components/qc/QcTestProcessModal';
import QcInspectionUnitPicker, {QcInspectionUnit} from '../components/qc/QcInspectionUnitPicker';
import {QcTestContext} from '../services/QcTestProcessService';

type RouteParams = {
  mode: 'create' | 'edit' | 'view' | 'approval';
  recordId?: number;
  source?: {
    grnId: number;
    productId: number;
    poId?: number;
  };
};

type PopupState = {
  visible: boolean;
  lineIndex: number;
  lineId: number | string;
  productId: number | string;
  serial: number | string;
  batch: string;
  header: any | null;
  tests: any[];
  remarksOptions: Array<{id: number | string; label: string}>;
  qcDecision: 'Accepted' | 'Rejected';
  approvalDecision: 'Accepted' | 'Rejected' | 'conditionalaccepted';
  unit: QcInspectionUnit | null;
};

const EMPTY_POPUP: PopupState = {
  visible: false,
  lineIndex: -1,
  lineId: '',
  productId: '',
  serial: '',
  batch: '',
  header: null,
  tests: [],
  remarksOptions: [],
  qcDecision: 'Accepted',
  approvalDecision: 'Accepted',
  unit: null,
};

type InspectionPickerState = {
  visible: boolean;
  line: any | null;
  lineIndex: number;
  units: QcInspectionUnit[];
};

const EMPTY_INSPECTION_PICKER: InspectionPickerState = {
  visible: false,
  line: null,
  lineIndex: -1,
  units: [],
};

const decodeList = (value: any): any[] => {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined || value === '') return [];
  try {
    const parsed = JSON.parse(String(value));
    return Array.isArray(parsed) ? parsed : [value];
  } catch {
    return [value];
  }
};

const inspectionUnitsFor = (line: any): QcInspectionUnit[] => {
  if (Array.isArray(line.inspection_units) && line.inspection_units.length) {
    return line.inspection_units;
  }
  const serials = decodeList(line.serial_number);
  const batches = decodeList(line.batch_number);
  const quantities = decodeList(line.box_product_qty ?? line.box_product);
  const count = Math.max(serials.length, batches.length, quantities.length, 1);
  return Array.from({length: count}, (_, index) => {
    const serial = String(serials[index] ?? '');
    const batch = String(batches[index] ?? '');
    return {
      index,
      key: `${index}|${batch}|${serial}`,
      serial_number: serial,
      batch_number: batch,
      quantity: quantities[index] ?? (index === 0 ? line.receive_qty ?? line.total_box_qty : null),
      label: [batch ? `Batch ${batch}` : '', serial ? `Serial ${serial}` : ''].filter(Boolean).join(' / ') || `Inspection Unit ${index + 1}`,
    };
  });
};

const requiresTestProcess = (test: any) =>
  test?.requires_process === true ||
  (test?.requires_process === undefined && test?.test_mode === 'EXPERIMENT' && Number(test?.element_count || 0) > 0);

const PurchaseQcActionScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const {sizes, gradients} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const {mode, recordId, source} = (route.params || {}) as RouteParams;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [header, setHeader] = useState<any>(null);
  const [lines, setLines] = useState<any[]>([]);
  const [specTransactions, setSpecTransactions] = useState<any[]>([]);
  const [popup, setPopup] = useState<PopupState>(EMPTY_POPUP);
  const [processTest, setProcessTest] = useState<any | null>(null);
  const [inspectionPicker, setInspectionPicker] = useState<InspectionPickerState>(EMPTY_INSPECTION_PICKER);

  const readOnly = mode === 'view';
  const approvalMode = mode === 'approval';

  const screenTitle = useMemo(() => {
    switch (mode) {
      case 'create':
        return 'Create Purchase QC';
      case 'edit':
        return 'Edit Purchase QC';
      case 'approval':
        return 'Purchase QC Approval';
      default:
        return 'Purchase QC View';
    }
  }, [mode]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (mode === 'create' && source) {
        const data = await PurchaseQcService.createContext(source.grnId, source.productId, source.poId);
        setHeader(data?.header || null);
        setLines((data?.lines || []).map((line: any) => ({
          ...line,
          inspection_units: inspectionUnitsFor(line),
          inspection_results: {},
        })));
        setSpecTransactions([]);
      } else if (recordId) {
        const data = await PurchaseQcService.detail(recordId);
        setHeader(data?.header || null);
        setLines((data?.lines || []).map((line: any) => {
          const transactions = (data?.spec_transactions || []).filter(
            (transaction: any) => String(transaction.reference_source_line_id) === String(line.qc_line_id),
          );
          const units = transactions.map((transaction: any, index: number) => ({
            index,
            key: `${index}|${transaction.batch_number || ''}|${transaction.serial_number || ''}`,
            serial_number: String(transaction.serial_number || ''),
            batch_number: String(transaction.batch_number || ''),
            quantity: transaction.box_product_qty,
            label: [
              transaction.batch_number ? `Batch ${transaction.batch_number}` : '',
              transaction.serial_number ? `Serial ${transaction.serial_number}` : '',
            ].filter(Boolean).join(' / ') || `Inspection Unit ${index + 1}`,
          }));
          return {...line, inspection_units: units, inspection_results: {}};
        }));
        setSpecTransactions(data?.spec_transactions || []);
      }
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Failed to load purchase QC data');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [mode, recordId, source?.grnId, source?.productId, source?.poId])
  );

  const updateLine = (index: number, patch: Record<string, any>) => {
    setLines((prev) => prev.map((line, idx) => (idx === index ? {...line, ...patch} : line)));
  };

  const openPopup = async (line: any, lineIndex: number, unit: QcInspectionUnit | null = null) => {
    try {
      const effectiveLineId = approvalMode
        ? line.qc_line_id
        : line.grn_line_id || line.qc_line_id;

      if (!effectiveLineId) {
        Alert.alert('Missing data', 'QC line reference is missing for this record.');
        return;
      }

      const data = await PurchaseQcService.specification({
        product_id: line.product_id,
        line_id: effectiveLineId,
        serial: unit?.serial_number || '',
        batch: unit?.batch_number || '',
        source: approvalMode ? 'qcapproval' : '',
      });
      setPopup({
        visible: true,
        lineIndex,
        lineId: effectiveLineId,
        productId: line.product_id,
        serial: data?.header?.serial ?? unit?.serial_number ?? '',
        batch: data?.header?.batch ?? unit?.batch_number ?? '',
        header: {
          ...(data?.header || null),
          comments: data?.header?.comments || '',
          remarks: data?.header?.remarks || '',
        },
        tests: Array.isArray(data?.tests) ? data.tests : [],
        remarksOptions: Array.isArray(data?.remarks_options) ? data.remarks_options : [],
        qcDecision:
          data?.header?.current_status === 'Rejected' || line?.qc_local_status === 'Rejected'
            ? 'Rejected'
            : 'Accepted',
        approvalDecision:
          data?.header?.current_status === 'Rejected'
            ? 'Rejected'
            : data?.header?.current_status === 'conditionalaccepted'
              ? 'conditionalaccepted'
              : 'Accepted',
        unit,
      });
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Unable to load QC popup data');
    }
  };

  const beginQcCheck = (line: any, lineIndex: number) => {
    if (approvalMode) {
      openPopup(line, lineIndex);
      return;
    }
    setInspectionPicker({
      visible: true,
      line,
      lineIndex,
      units: inspectionUnitsFor(line),
    });
  };

  const commitPopupToLine = (urgentProcessBypass = false) => {
    if (popup.lineIndex < 0) {
      return;
    }

    const derivedAccepted = popup.tests.every((test) => {
      const measurement = String(test.measurement ?? '').trim();
      if (!measurement) {
        return false;
      }
      if (test.spec_criteria === 'PASS/FAIL') {
        return measurement === '1';
      }
      return true;
    });

    const currentLine = lines[popup.lineIndex];
    const unit = popup.unit || inspectionUnitsFor(currentLine)[0];
    const previousResults = currentLine.inspection_results || {};
    const nextResults = {
      ...previousResults,
      [unit.key]: {
        unit,
        tests: popup.tests,
        qcDecision: popup.qcDecision,
        measurementStatus: derivedAccepted ? 'Accepted' : 'Rejected',
        urgentProcessBypass,
      },
    };
    const units = inspectionUnitsFor(currentLine);
    const completed = units.every(item => Boolean(nextResults[item.key]));
    const acceptedQuantity = units.reduce((sum, item) =>
      sum + (nextResults[item.key]?.qcDecision === 'Accepted' ? Number(item.quantity || 0) : 0), 0);
    const rejectedQuantity = units.reduce((sum, item) =>
      sum + (nextResults[item.key]?.qcDecision === 'Rejected' ? Number(item.quantity || 0) : 0), 0);

    updateLine(popup.lineIndex, {
      inspection_results: nextResults,
      popupTests: popup.tests,
      accept_qty: String(acceptedQuantity),
      reject_qty: String(rejectedQuantity),
      reason: rejectedQuantity > 0 ? 'Rejected in QC check' : '',
      qc_local_status: completed ? (rejectedQuantity > 0 ? 'Rejected' : 'Accepted') : 'Pending',
      qc_measurement_status: derivedAccepted ? 'Accepted' : 'Rejected',
    });

    setPopup(EMPTY_POPUP);
  };

  const applyPopupToLine = () => {
    const unfinishedTests = popup.tests.filter(test =>
      requiresTestProcess(test) && test.process_status !== 'FINALIZED'
    );
    const missingMeasurement = unfinishedTests.find(test => !String(test.measurement ?? '').trim());
    if (missingMeasurement) {
      Alert.alert('Measurement required', `Enter a measurement for ${missingMeasurement.parameter} before urgent submission.`);
      return;
    }
    if (unfinishedTests.length) {
      Alert.alert(
        'Experiment not finalized',
        'Save this measurement urgently? A reminder will remain until the Experiment Process is Final Submitted.',
        [
          {text: 'Cancel', style: 'cancel'},
          {text: 'Save urgently', onPress: () => commitPopupToLine(true)},
        ],
      );
      return;
    }

    commitPopupToLine(false);
  };

  const popupSequenceLabel = useMemo(() => {
    if (!approvalMode) {
      return 'QC Check';
    }

    const current = popup.lineIndex >= 0 ? popup.lineIndex + 1 : 1;
    const total = lines.length > 0 ? lines.length : 1;

    return `Quality Check ( ${current}/${total} )`;
  }, [approvalMode, lines.length, popup.lineIndex]);

  const submitApprovalLine = async () => {
    try {
      const remarksValue = popup.header?.remarks || '';
      const commentsValue = popup.header?.comments || '';
      const qualitySpecTrxId = popup.header?.quality_spec_trx_id;
      if (!qualitySpecTrxId) {
        Alert.alert('Missing data', 'Quality spec transaction is missing for approval.');
        return;
      }

      setSaving(true);
      await PurchaseQcService.saveApprovalLine({
        qcstatusd: popup.approvalDecision,
        pqcline: qualitySpecTrxId,
        qcline: popup.lineId,
        remarks: remarksValue,
        comments: commentsValue,
      });

      updateLine(popup.lineIndex, {
        approval_status:
          popup.approvalDecision === 'Accepted' || popup.approvalDecision === 'conditionalaccepted'
            ? 'APPROVED'
            : 'REJECTED',
        qc_local_status:
          popup.approvalDecision === 'conditionalaccepted'
            ? 'Conditional Acceptance'
            : popup.approvalDecision,
      });
      setPopup(EMPTY_POPUP);
      Alert.alert('Success', 'QC approval line updated successfully.');
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Failed to update approval line');
    } finally {
      setSaving(false);
    }
  };

  const finalizeApproval = async () => {
    const firstLine = lines[0];
    if (!firstLine || !header) {
      return;
    }

    try {
      setSaving(true);
      await PurchaseQcService.finalizeApproval({
        qcline: firstLine.qc_line_id,
        po_number: header.po_hdr_id,
        product_id: firstLine.product_id,
        box_qty: firstLine.total_box_qty || firstLine.box_qty || 0,
      });
      Alert.alert('Success', 'Purchase QC approval finalized successfully.', [
        {
          text: 'OK',
          onPress: () => navigation.goBack(),
        },
      ]);
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Failed to finalize approval');
    } finally {
      setSaving(false);
    }
  };

  const saveRecord = async (qcStatus: 'DRAFT' | 'INITIATED', confirmedUrgent = false) => {
    const firstLine = lines[0];
    if (!header || !firstLine) {
      Alert.alert('Missing data', 'Purchase QC lines are not available.');
      return;
    }
    const units = inspectionUnitsFor(firstLine);
    const inspectionResults = firstLine.inspection_results || {};
    const missingUnit = units.find(unit => !inspectionResults[unit.key]);
    if (qcStatus !== 'DRAFT' && missingUnit) {
      Alert.alert('QC required', `Complete all parameter tests for ${missingUnit.label}.`);
      return;
    }

    const payload: Record<string, any> = {
      qc_header_id: header.qc_header_id || '',
      qc_number: header.qc_number || '',
      qc_date: header.qc_date,
      qc_status: qcStatus,
      source_type: header.source_type || 'PURCHASE QUALITY',
      supplier_id: header.supplier_id || '',
      subcontract_supplier_id: header.subcontract_supplier_id || '',
      po_number: header.po_hdr_id || '',
      grn_number: header.grn_id || '',
      remarks: header.remarks || '',
      employee_id: header.employee_id || '',
      batch_no: header.batch_no || '',
      qc_type: firstLine.qc_type || '',
      grn_line_id: firstLine.grn_line_id,
      serialno: units.map(unit => unit.serial_number),
      batchno: units.map(unit => unit.batch_number),
      box_product_qty: units.map(unit => unit.quantity ?? 0),
      bulk_line_no: [firstLine.line_no || 1],
      bulk_qc_line_id: [firstLine.qc_line_id || ''],
      bulk_product_id: [firstLine.product_id],
      bulk_uom_code_id: [firstLine.uom_code_id],
      bulk_total_box_qty: [firstLine.total_box_qty || firstLine.receive_qty || firstLine.qty || 0],
      bulk_accept_qty: [firstLine.accept_qty || '0'],
      bulk_reject_qty: [firstLine.reject_qty || '0'],
      bulk_reason: [firstLine.reason || ''],
      bulk_po_hdr_id: [firstLine.po_hdr_id || header.po_hdr_id || ''],
      urgent_process_bypass: confirmedUrgent || units.some(unit => inspectionResults[unit.key]?.urgentProcessBypass) ? 1 : 0,
    };

    units.forEach((unit, index) => {
      const result = inspectionResults[unit.key];
      const tests = result?.tests || [];
      payload[`bulk_parameter${index}`] = tests.map((test: any) => test.parameter || '');
      payload[`bulk_specification_line_id${index}`] = tests.map((test: any) => test.quality_product_specs_line_id || '');
      payload[`bulk_spec_criteria${index}`] = tests.map((test: any) => test.spec_criteria || '');
      payload[`bulk_measurement${index}`] = tests.map((test: any) => String(test.measurement ?? ''));
      payload[`bulk_spec_value_from${index}`] = tests.map((test: any) => test.spec_value_from || '');
      payload[`bulk_spec_value_to${index}`] = tests.map((test: any) => test.spec_value_to || '');
      payload[`qcstatus${index}`] = result?.qcDecision || 'Accepted';
    });

    try {
      setSaving(true);
      const response = await PurchaseQcService.save(payload);
      const savedId = response?.id || response?.qc_header_id;
      Alert.alert('Success', 'Purchase QC saved successfully.', [
        {
          text: 'OK',
          onPress: () => {
            if (savedId) {
              (navigation as any).setParams({mode: 'edit', recordId: savedId});
            }
            navigation.goBack();
          },
        },
      ]);
    } catch (error: any) {
      if (error?.code === 'QC_PROCESS_BYPASS_CONFIRMATION_REQUIRED') {
        Alert.alert(
          'Experiment not finalized',
          error.message,
          [
            {text: 'Cancel', style: 'cancel'},
            {text: 'Save urgently', onPress: () => saveRecord(qcStatus, true)},
          ],
        );
        return;
      }
      Alert.alert('Error', error?.message || 'Failed to save purchase QC');
    } finally {
      setSaving(false);
    }
  };

  const renderLineCard = (line: any, index: number) => (
    <View key={`${line.qc_line_id || line.grn_line_id || index}`} style={styles.card}>
      <View style={styles.cardHeaderRow}>
        <View style={{flex: 1}}>
          <Text semibold style={styles.cardTitle}>
            {line.product_code} - {line.product_name}
          </Text>
          <Text size={12} style={styles.cardSubTitle}>
            {line.uom_code ? `UOM: ${line.uom_code}` : ''} {line.qc_type ? `  |  QC Type: ${line.qc_type}` : ''}
          </Text>
        </View>
        <Pressable
          onPress={() => beginQcCheck(line, index)}
          style={[styles.actionPill, {backgroundColor: approvalMode ? '#0F766E' : '#1D4ED8'}]}>
          <Ionicons name="flask-outline" size={16} color="#FFFFFF" />
          <Text size={11} semibold style={{color: '#FFFFFF', marginLeft: 6}}>
            QC Check
          </Text>
        </Pressable>
      </View>

      <Text size={12} style={styles.metaText}>
        Qty: {line.total_box_qty || line.receive_qty || line.qty || 0}
      </Text>
      {!approvalMode ? (
        <Text size={12} style={styles.metaText}>
          Batches completed: {Object.keys(line.inspection_results || {}).length}/{inspectionUnitsFor(line).length}
        </Text>
      ) : null}
      {(line.qc_local_status || line.approval_status) ? (
        <Text size={12} style={styles.metaText}>
          Status: {line.qc_local_status || line.approval_status}
        </Text>
      ) : null}

      {!approvalMode ? (
        <View style={styles.lineSummaryRow}>
          <View style={styles.summaryBox}>
            <Text size={11} style={styles.summaryLabel}>Accept Qty</Text>
            <Text size={13} semibold style={styles.summaryValue}>{line.accept_qty || '0'}</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text size={11} style={styles.summaryLabel}>Reject Qty</Text>
            <Text size={13} semibold style={styles.summaryValue}>{line.reject_qty || '0'}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );

  const approvalReadyToSave = approvalMode && lines.some((line) => String(line.approval_status || '').trim() !== '');

  return (
    <LinearGradient colors={['#10243E', '#0F172A', '#111827']} style={styles.gradient}>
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
            <Ionicons name="flask-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>{screenTitle}</Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.68)'}}>
              Purchase quality check workflow
            </Text>
          </Block>
        </Block>

        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color="#0EA5E9" />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: sizes.padding,
              paddingTop: sizes.sm,
              paddingBottom: sizes.l + bottomBarHeight,
            }}
            showsVerticalScrollIndicator={false}>
            {header ? (
              <View style={styles.qcIdentityRow}>
                <View style={styles.qcIdentityItem}>
                  <Text size={10} semibold style={styles.qcIdentityLabel}>QC NUMBER</Text>
                  <Text semibold style={styles.qcIdentityValue} numberOfLines={1}>
                    {header.qc_number || 'Auto on save'}
                  </Text>
                </View>
                <View style={styles.qcIdentityDivider} />
                <View style={[styles.qcIdentityItem, styles.qcDateItem]}>
                  <Text size={10} semibold style={styles.qcIdentityLabel}>QC DATE</Text>
                  <Text semibold style={styles.qcIdentityValue} numberOfLines={1}>
                    {header.qc_date || '-'}
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={styles.sectionHeader}>
              <Text h5 semibold style={{color: '#FFFFFF'}}>Products</Text>
            </View>
            {lines.map(renderLineCard)}

            {!readOnly && !approvalMode ? (
              <View style={styles.footerActions}>
                <Button gradient={gradients.primary} style={styles.primaryButton} onPress={() => saveRecord('DRAFT')} disabled={saving}>
                  <Text semibold style={{color: '#FFFFFF'}}>
                    {saving ? 'Saving...' : 'Save Draft'}
                  </Text>
                </Button>
                <Button style={styles.secondaryButton} onPress={() => saveRecord('INITIATED')} disabled={saving}>
                  <Text semibold style={{color: '#FFFFFF'}}>Submit</Text>
                </Button>
              </View>
            ) : null}

            {approvalReadyToSave ? (
              <View style={styles.footerActions}>
                <Button gradient={gradients.success} style={styles.primaryButton} onPress={finalizeApproval} disabled={saving}>
                  <Text semibold style={{color: '#FFFFFF'}}>
                    {saving ? 'Saving...' : 'Save'}
                  </Text>
                </Button>
              </View>
            ) : null}

          </ScrollView>
        )}
      </View>

      <QcInspectionUnitPicker
        visible={inspectionPicker.visible}
        productName={inspectionPicker.line
          ? `${inspectionPicker.line.product_code || ''} - ${inspectionPicker.line.product_name || ''}`
          : ''}
        units={inspectionPicker.units}
        completedKeys={Object.keys(inspectionPicker.line?.inspection_results || {})}
        onClose={() => setInspectionPicker(EMPTY_INSPECTION_PICKER)}
        onSelect={unit => {
          const {line, lineIndex} = inspectionPicker;
          setInspectionPicker(EMPTY_INSPECTION_PICKER);
          if (line) openPopup(line, lineIndex, unit);
        }}
      />

      <Modal visible={popup.visible && !processTest} animationType="slide" transparent onRequestClose={() => setPopup(EMPTY_POPUP)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, {paddingBottom: bottomBarHeight + 16}]}>
            <View style={styles.modalHeader}>
              <Text h5 semibold style={{color: '#FFFFFF'}}>
                {popupSequenceLabel}
              </Text>
              <Pressable onPress={() => setPopup(EMPTY_POPUP)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{paddingHorizontal: 16, paddingBottom: 12}}>
              <View style={styles.popupIntroCard}>
                <View style={styles.popupIntroRow}>
                  <Text size={12} semibold style={styles.popupIntroLabel}>QC Line</Text>
                  <Text size={12} style={styles.popupIntroValue}>
                    {popup.lineIndex >= 0 ? `${popup.lineIndex + 1}/${lines.length || 1}` : '1/1'}
                  </Text>
                </View>
                <View style={styles.popupIntroRow}>
                  <Text size={12} semibold style={styles.popupIntroLabel}>Batch Number</Text>
                  <Text size={12} style={styles.popupIntroValue}>{popup.batch || 'N/A'}</Text>
                </View>
                <View style={styles.popupIntroRow}>
                  <Text size={12} semibold style={styles.popupIntroLabel}>Line ID</Text>
                  <Text size={12} style={styles.popupIntroValue}>{String(popup.lineId || '-')}</Text>
                </View>
                <View style={styles.popupIntroRow}>
                  <Text size={12} semibold style={styles.popupIntroLabel}>Status</Text>
                  <Text size={12} style={styles.popupIntroValue}>
                    {approvalMode
                      ? popup.header?.current_status || popup.header?.quality_status || 'Pending'
                      : popup.qcDecision}
                  </Text>
                </View>
              </View>

              {popup.tests.map((test, index) => (
                <View key={`${test.parameter}-${index}`} style={styles.testCard}>
                  <View style={styles.testTableHeader}>
                    <Text size={11} semibold style={StyleSheet.flatten([styles.testTableCell, styles.colNo])}>No</Text>
                    <Text size={11} semibold style={StyleSheet.flatten([styles.testTableCell, styles.colParameter])}>Parameter</Text>
                  </View>
                  <View style={styles.testTableRow}>
                    <Text size={12} style={StyleSheet.flatten([styles.testTableValue, styles.colNo])}>{index + 1}</Text>
                    <Text size={12} style={StyleSheet.flatten([styles.testTableValue, styles.colParameter])}>{test.parameter}</Text>
                  </View>

                  {requiresTestProcess(test) ? (
                    <View style={styles.processActionRow}>
                      <View style={[
                        styles.processStatus,
                        test.process_status === 'FINALIZED' && styles.processStatusFinal,
                      ]}>
                        <Text size={10} semibold style={{color: '#FFFFFF'}}>
                          {test.process_status || 'NOT_STARTED'}
                        </Text>
                      </View>
                      <Pressable
                        disabled={(approvalMode || readOnly) && !test.process_id}
                        onPress={() => setProcessTest(test)}
                        style={styles.processButton}>
                        <Ionicons
                          name={test.test_mode === 'EXPERIMENT' ? 'flask-outline' : 'checkmark-circle-outline'}
                          size={16}
                          color="#FFFFFF"
                        />
                        <Text size={11} semibold style={{color: '#FFFFFF', marginLeft: 6}}>
                          {approvalMode || readOnly
                            ? 'View Process'
                            : test.process_status === 'FINALIZED'
                              ? 'View Process'
                              : test.test_mode === 'EXPERIMENT'
                                ? `Experiment Test (${test.element_count || 0})`
                                : 'Direct Test'}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}

                  <View style={styles.testTableHeader}>
                    <Text size={11} semibold style={StyleSheet.flatten([styles.testTableCell, styles.colHalf])}>Specification Criteria</Text>
                    <Text size={11} semibold style={StyleSheet.flatten([styles.testTableCell, styles.colHalf])}>Measurement</Text>
                  </View>
                  <View style={styles.testTableRow}>
                    <Text size={12} style={StyleSheet.flatten([styles.testTableValue, styles.colHalf])}>{test.spec_criteria || '-'}</Text>
                    <Text size={12} style={StyleSheet.flatten([styles.testTableValue, styles.colHalf])}>
                      {test.measurement_input === 'select'
                        ? (test.measurement === '1' ? 'Pass' : test.measurement === '2' ? 'Fail' : '-- Please Select --')
                        : String(test.measurement ?? '-- Please Select --')}
                    </Text>
                  </View>

                  <View style={styles.testTableHeader}>
                    <Text size={11} semibold style={StyleSheet.flatten([styles.testTableCell, styles.colHalf])}>Spec Value From</Text>
                    <Text size={11} semibold style={StyleSheet.flatten([styles.testTableCell, styles.colHalf])}>Spec Value To</Text>
                  </View>
                  <View style={styles.testTableRow}>
                    <Text size={12} style={StyleSheet.flatten([styles.testTableValue, styles.colHalf])}>{test.spec_value_from || '-'}</Text>
                    <Text size={12} style={StyleSheet.flatten([styles.testTableValue, styles.colHalf])}>{test.spec_value_to || '-'}</Text>
                  </View>

                  {test.measurement_input === 'select' ? (
                    approvalMode ? (
                      <View style={styles.measurementBadgeRow}>
                        <View style={styles.measurementBadge}>
                          <Text size={12} semibold style={{color: '#FFFFFF'}}>
                            {test.measurement === '1'
                              ? 'Pass'
                              : test.measurement === '2'
                                ? 'Fail'
                                : '-- Please Select --'}
                          </Text>
                        </View>
                      </View>
                    ) : (
                      <View style={styles.passFailRow}>
                        {[
                          {value: '1', label: 'Pass'},
                          {value: '2', label: 'Fail'},
                        ].map((option) => (
                          <Pressable
                            key={option.value}
                            disabled={approvalMode}
                            onPress={() =>
                              setPopup((prev) => ({
                                ...prev,
                                tests: prev.tests.map((row, rowIndex) =>
                                  rowIndex === index ? {...row, measurement: option.value} : row
                                ),
                              }))
                            }
                            style={[
                              styles.passFailBtn,
                              test.measurement === option.value && styles.passFailBtnActive,
                            ]}>
                            <Text size={12} style={{color: '#FFFFFF'}}>{option.label}</Text>
                          </Pressable>
                        ))}
                      </View>
                    )
                  ) : (
                    <TextInput
                      value={String(test.measurement ?? '')}
                      editable={!approvalMode}
                      onChangeText={(value) =>
                        setPopup((prev) => ({
                          ...prev,
                          tests: prev.tests.map((row, rowIndex) =>
                            rowIndex === index ? {...row, measurement: value} : row
                          ),
                        }))
                      }
                      placeholder="Enter measurement"
                      placeholderTextColor="#94A3B8"
                      style={styles.measurementInput}
                    />
                  )}
                </View>
              ))}

              {approvalMode ? (
                <>
                  <Text semibold marginTop={sizes.sm} marginBottom={sizes.xs} style={styles.formSectionLabel}>
                    QC Decision
                  </Text>
                  <View style={styles.decisionRow}>
                    {[
                      {value: 'Accepted', label: 'Accepted'},
                      {value: 'Rejected', label: 'Rejected'},
                      {value: 'conditionalaccepted', label: 'Conditional Acceptance'},
                    ].map((option) => (
                      <Pressable
                        key={option.value}
                        onPress={() =>
                          setPopup((prev) => ({
                            ...prev,
                            approvalDecision: option.value as 'Accepted' | 'Rejected' | 'conditionalaccepted',
                          }))
                        }
                        style={[
                          styles.decisionBtn,
                          popup.approvalDecision === option.value && styles.passFailBtnActive,
                        ]}>
                        <Text size={12} semibold style={styles.selectionText}>
                          {option.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text semibold marginTop={sizes.sm} marginBottom={sizes.xs} style={styles.formSectionLabel}>
                    Comments
                  </Text>
                  <TextInput
                    value={String(popup.header?.comments ?? '')}
                    onChangeText={(value) =>
                      setPopup((prev) => ({
                        ...prev,
                        header: {...prev.header, comments: value},
                      }))
                    }
                    placeholder="Enter comments"
                    placeholderTextColor="#94A3B8"
                    style={styles.measurementInput}
                  />
                  <Text semibold marginTop={sizes.sm} marginBottom={sizes.xs} style={styles.formSectionLabel}>
                    Remarks
                  </Text>
                  {popup.remarksOptions.length > 0 ? (
                    <View style={styles.remarksWrap}>
                      {popup.remarksOptions.map((option) => {
                        const optionValue = String(option.id);
                        const active = String(popup.header?.remarks ?? '') === optionValue;

                        return (
                          <Pressable
                            key={optionValue}
                            onPress={() =>
                              setPopup((prev) => ({
                                ...prev,
                                header: {...prev.header, remarks: optionValue},
                              }))
                            }
                            style={[styles.remarksChip, active && styles.passFailBtnActive]}>
                            <Text size={12} style={styles.selectionText}>{option.label}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : (
                    <TextInput
                      value={String(popup.header?.remarks ?? '')}
                      onChangeText={(value) =>
                        setPopup((prev) => ({
                          ...prev,
                          header: {...prev.header, remarks: value},
                        }))
                      }
                      placeholder="Enter remarks"
                      placeholderTextColor="#94A3B8"
                      style={styles.measurementInput}
                    />
                  )}
                </>
              ) : (
                <>
                  <Text semibold marginTop={sizes.sm} marginBottom={sizes.xs} style={styles.formSectionLabel}>
                    QC Status
                  </Text>
                  <View style={styles.decisionRow}>
                    {[
                      {value: 'Accepted', label: 'Accepted'},
                      {value: 'Rejected', label: 'Rejected'},
                    ].map((option) => (
                      <Pressable
                        key={option.value}
                        onPress={() =>
                          setPopup((prev) => ({
                            ...prev,
                            qcDecision: option.value as 'Accepted' | 'Rejected',
                          }))
                        }
                        style={[
                          styles.decisionBtn,
                          popup.qcDecision === option.value && styles.passFailBtnActive,
                        ]}>
                        <Text size={12} semibold style={styles.selectionText}>
                          {option.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}

              <View style={styles.statusWrap}>
                <Text semibold style={styles.formSectionLabel}>Status:</Text>
                <Text style={styles.statusValueText}>
                  {approvalMode
                    ? popup.header?.current_status || popup.header?.quality_status || 'Pending'
                    : popup.qcDecision}
                </Text>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              {approvalMode ? (
                <Button gradient={gradients.success} style={styles.approveButton} onPress={submitApprovalLine} disabled={saving}>
                  <Text semibold style={{color: '#FFFFFF'}}>
                    {saving ? 'Saving...' : 'Approve'}
                  </Text>
                </Button>
              ) : (
                <Button gradient={gradients.primary} style={styles.approveButton} onPress={applyPopupToLine}>
                  <Text semibold style={{color: '#FFFFFF'}}>Check</Text>
                </Button>
              )}
            </View>
          </View>
        </View>
      </Modal>

      <QcTestProcessModal
        visible={Boolean(processTest)}
        test={processTest}
        context={processTest ? ({
          source: 'purchase',
          sourceLineId: popup.lineId,
          productId: popup.productId,
          specificationLineId: processTest.quality_product_specs_line_id,
          batchNumber: popup.batch,
          serialNumber: popup.serial,
        } as QcTestContext) : null}
        readOnly={approvalMode || readOnly || processTest?.process_status === 'FINALIZED'}
        onClose={() => setProcessTest(null)}
        onFinalized={(measurement, processId) => {
          setPopup(previous => ({
            ...previous,
            tests: previous.tests.map(row =>
              row.quality_product_specs_line_id === processTest?.quality_product_specs_line_id
                ? {
                    ...row,
                    measurement:
                      row.spec_criteria === 'PASS/FAIL'
                        ? measurement === 'Rejected' ? '2' : '1'
                        : measurement,
                    process_id: processId,
                    process_status: 'FINALIZED',
                    status: 'Completed',
                  }
                : row
            ),
          }));
        }}
      />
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
    backgroundColor: '#0EA5E9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  loaderWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qcIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingVertical: 10,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.14)',
  },
  qcIdentityItem: {
    flex: 1,
  },
  qcDateItem: {
    paddingLeft: 14,
  },
  qcIdentityDivider: {
    width: 1,
    height: 34,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  qcIdentityLabel: {
    color: 'rgba(148,163,184,0.9)',
    letterSpacing: 0.7,
  },
  qcIdentityValue: {
    color: '#FFFFFF',
    fontSize: 15,
    marginTop: 3,
  },
  sectionHeader: {
    marginBottom: 10,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    padding: 14,
    marginBottom: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cardTitle: {
    color: '#FFFFFF',
  },
  cardSubTitle: {
    color: 'rgba(255,255,255,0.72)',
    marginTop: 4,
  },
  metaText: {
    color: '#CBD5E1',
    marginTop: 6,
  },
  actionPill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  lineSummaryRow: {
    flexDirection: 'row',
    marginTop: 10,
    gap: 10,
  },
  summaryBox: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 12,
  },
  summaryLabel: {
    color: 'rgba(255,255,255,0.64)',
  },
  summaryValue: {
    color: '#FFFFFF',
    marginTop: 4,
  },
  footerActions: {
    marginTop: 8,
    marginBottom: 12,
  },
  primaryButton: {
    marginBottom: 10,
  },
  secondaryButton: {
    backgroundColor: '#1D4ED8',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,6,23,0.72)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    height: '90%',
    backgroundColor: '#E9EFF7',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: '#B9C9D8',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    backgroundColor: '#1E3A5F',
    borderBottomColor: '#34597F',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  testCard: {
    marginTop: 14,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7E1EC',
  },
  measurementInput: {
    borderWidth: 1,
    borderColor: '#C9D6E2',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#172033',
    marginTop: 10,
  },
  passFailRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    flexWrap: 'wrap',
  },
  decisionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    flexWrap: 'wrap',
  },
  passFailBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#334E68',
    borderWidth: 1,
    borderColor: '#476581',
  },
  passFailBtnActive: {
    backgroundColor: '#0F766E',
    borderColor: '#14B8A6',
  },
  decisionBtn: {
    minWidth: '30%',
    flexGrow: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#334E68',
    borderWidth: 1,
    borderColor: '#476581',
  },
  popupIntroCard: {
    marginTop: 14,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#DDF1FB',
    borderWidth: 1,
    borderColor: '#A9D8EC',
  },
  popupIntroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  popupIntroLabel: {
    color: '#526579',
  },
  popupIntroValue: {
    color: '#172033',
  },
  measurementBadgeRow: {
    marginTop: 10,
  },
  measurementBadge: {
    borderWidth: 1,
    borderColor: 'rgba(20,184,166,0.35)',
    backgroundColor: 'rgba(15,118,110,0.22)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  processActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 8,
  },
  processStatus: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 6,
    backgroundColor: '#92400E',
  },
  processStatusFinal: {
    backgroundColor: '#047857',
  },
  processButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#0369A1',
  },
  testTableHeader: {
    flexDirection: 'row',
    marginTop: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#D7E1EC',
  },
  testTableRow: {
    flexDirection: 'row',
    paddingTop: 6,
  },
  testTableCell: {
    color: '#526579',
  },
  testTableValue: {
    color: '#172033',
  },
  colNo: {
    width: 38,
  },
  colParameter: {
    flex: 1,
    paddingLeft: 8,
  },
  colHalf: {
    flex: 1,
    paddingRight: 8,
  },
  statusWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    marginBottom: 4,
  },
  statusValueText: {
    color: '#0369A1',
    marginLeft: 8,
  },
  formSectionLabel: {
    color: '#172033',
  },
  selectionText: {
    color: '#FFFFFF',
    textAlign: 'center',
  },
  remarksWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  remarksChip: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#334E68',
    borderWidth: 1,
    borderColor: '#476581',
  },
  modalFooter: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  approveButton: {
    flex: 1,
  },
});

export default PurchaseQcActionScreen;
