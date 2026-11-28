import React, {useEffect, useState} from 'react';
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
import {Ionicons} from '@expo/vector-icons';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import dayjs from 'dayjs';

import {Text} from '..';
import {useAppInsets} from '../../hooks/useAppInsets';
import {useQcTestProcess} from '../../hooks/useQcTestProcess';
import {QcProcessAction, QcTestContext} from '../../services/QcTestProcessService';

type Props = {
  visible: boolean;
  test: any | null;
  context: QcTestContext | null;
  readOnly?: boolean;
  onClose: () => void;
  onFinalized: (measurement: string, processId: number | string) => void;
};

type PickerField = 'test_started_at' | 'test_completed_at' | null;

const displayDateTime = (value?: string | null) =>
  value ? dayjs(value).format('DD-MM-YYYY HH:mm') : 'Select date and time';

const apiDateTime = (value: Date) => dayjs(value).format('YYYY-MM-DD HH:mm:ss');

const QcTestProcessModal = ({visible, test, context, readOnly = false, onClose, onFinalized}: Props) => {
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const process = useQcTestProcess({visible, test, context, readOnly});
  const [pickerField, setPickerField] = useState<PickerField>(null);
  const [equipmentSearch, setEquipmentSearch] = useState('');
  const [showEquipmentDropdown, setShowEquipmentDropdown] = useState(false);

  const active = process.activeProcess;
  const minimumTestStart = process.workspace?.minimum_test_started_at
    ? dayjs(process.workspace.minimum_test_started_at).toDate()
    : undefined;
  const searchEquipment = process.searchEquipment;
  const isVisualDirect = active?.test_mode === 'DIRECT' && active.result_input_type === 'VISUAL';
  const duration = active?.test_started_at && active?.test_completed_at
    ? Math.max(0, dayjs(active.test_completed_at).diff(dayjs(active.test_started_at), 'minute'))
    : null;

  useEffect(() => {
    if (!visible || !showEquipmentDropdown || !active?.editable || readOnly || isVisualDirect) return;

    const timer = setTimeout(() => {
      searchEquipment(equipmentSearch);
    }, 300);

    return () => clearTimeout(timer);
  }, [active?.id, active?.editable, equipmentSearch, isVisualDirect, readOnly, searchEquipment, showEquipmentDropdown, visible]);

  useEffect(() => {
    if (!visible) {
      setShowEquipmentDropdown(false);
      setEquipmentSearch('');
    }
  }, [visible]);

  const performSave = async (action: QcProcessAction) => {
    try {
      const activeId = active?.id || '';
      const result = await process.save(action);
      if (result.status === 'FINALIZED') {
        onFinalized(String(result.final_measurement ?? ''), activeId);
        Alert.alert('Final submission completed', result.message, [{text: 'OK', onPress: onClose}]);
        return;
      }
      Alert.alert('Process saved', result.message);
    } catch (reason: any) {
      Alert.alert('Unable to save process', reason?.message || 'Check the entered process values.');
    }
  };

  const requestSave = (action: QcProcessAction) => {
    if (action !== 'draft') {
      performSave(action);
      return;
    }
    Alert.alert(
      'Lock this process?',
      'Saving the draft locks this process and opens the next process. It cannot be edited afterward.',
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Save and lock', onPress: () => performSave('draft')},
      ],
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.screen}>
        <View style={[styles.header, {paddingTop: statusBarHeight + 10}]}>
          <Pressable onPress={onClose} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerText}>
            <Text h5 semibold style={styles.whiteText}>{test?.parameter || 'QC Test Process'}</Text>
            <Text size={11} style={styles.headerMutedText}>
              {context ? `Batch ${context.batchNumber || '-'} / Serial ${context.serialNumber || '-'}` : ''}
            </Text>
          </View>
          {process.workspace?.finalized ? (
            <View style={styles.finalBadge}><Text size={10} semibold style={styles.whiteText}>FINALIZED</Text></View>
          ) : null}
        </View>

        {process.loading ? (
          <View style={styles.center}><ActivityIndicator size="large" color="#38BDF8" /></View>
        ) : process.error && !active ? (
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={36} color="#FCA5A5" />
            <Text semibold style={styles.errorTitle}>Test process unavailable</Text>
            <Text size={12} style={styles.errorText}>{process.error}</Text>
            <Pressable onPress={process.reload} style={styles.retryButton}>
              <Text semibold style={styles.whiteText}>Try Again</Text>
            </Pressable>
          </View>
        ) : active ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{padding: 14, paddingBottom: bottomBarHeight + 110}}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
              {process.workspace?.processes.map(item => (
                <Pressable
                  key={item.id}
                  onPress={() => process.selectProcess(item.id)}
                  style={[styles.tab, item.id === process.activeProcessId && styles.tabActive]}>
                  <Text size={12} semibold style={styles.whiteText}>Process {item.process_no}</Text>
                  <Text size={10} style={styles.headerMutedText}>{item.status}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.summaryPanel}>
              <View style={styles.summaryItem}>
                <Text size={10} style={styles.label}>Test Type</Text>
                <Text size={12} semibold style={styles.bodyValue}>{active.test_mode}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text size={10} style={styles.label}>Elements</Text>
                <Text size={12} semibold style={styles.bodyValue}>{active.lines.length}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text size={10} style={styles.label}>Status</Text>
                <Text size={12} semibold style={styles.bodyValue}>{active.status}</Text>
              </View>
            </View>

            <View style={styles.panel}>
              <Text semibold style={styles.panelTitle}>Process Timing</Text>
              <View style={styles.auditRow}>
                <View style={styles.auditItem}>
                  <Text size={10} style={styles.label}>System Created</Text>
                  <Text size={11} semibold style={styles.auditValue}>{displayDateTime(active.started_at)}</Text>
                </View>
                <View style={styles.auditItem}>
                  <Text size={10} style={styles.label}>System Closed</Text>
                  <Text size={11} semibold style={styles.auditValue}>{displayDateTime(active.completed_at)}</Text>
                </View>
              </View>
              <View style={styles.timeRow}>
                {(['test_started_at', 'test_completed_at'] as const).map(field => (
                  <Pressable
                    key={field}
                    disabled={!active.editable || readOnly}
                    onPress={() => setPickerField(field)}
                    style={styles.timeField}>
                    <Text size={10} style={styles.label}>
                      {field === 'test_started_at' ? 'Test Start *' : 'Test End *'}
                    </Text>
                    <Text size={11} style={styles.bodyValue}>{displayDateTime(active[field])}</Text>
                  </Pressable>
                ))}
              </View>
              <Text size={11} style={styles.duration}>Duration: {duration === null ? '-' : `${duration} minutes`}</Text>
            </View>

            {!isVisualDirect ? (
              <View style={styles.panel}>
                <Text semibold style={styles.panelTitle}>Lab Equipment</Text>
                {active.equipment.length === 0 ? <Text size={11} style={styles.mutedText}>No equipment selected.</Text> : null}
                {active.equipment.map(item => (
                  <View key={item.machine_hdr_id} style={styles.equipmentChip}>
                    <Text size={12} style={StyleSheet.flatten([styles.bodyValue, styles.flexText])}>
                      {item.label || item.name}
                    </Text>
                    {active.editable && !readOnly ? (
                      <Pressable onPress={() => process.removeEquipment(item.machine_hdr_id)}>
                        <Ionicons name="close-circle" size={20} color="#FCA5A5" />
                      </Pressable>
                    ) : null}
                  </View>
                ))}
                {active.editable && !readOnly ? (
                  <>
                    <Pressable
                      onPress={() => setShowEquipmentDropdown(value => !value)}
                      style={[styles.equipmentSelect, showEquipmentDropdown && styles.equipmentSelectOpen]}>
                      <View style={styles.flexText}>
                        <Text size={10} style={styles.selectLabel}>LAB EQUIPMENT</Text>
                        <Text size={12} semibold style={styles.bodyValue} numberOfLines={1}>
                          {active.equipment.length > 0
                            ? `${active.equipment.length} equipment selected`
                            : 'Select lab equipment'}
                        </Text>
                      </View>
                      <Ionicons
                        name={showEquipmentDropdown ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color="#526579"
                      />
                    </Pressable>
                    {showEquipmentDropdown ? (
                      <View style={styles.equipmentDropdown}>
                        <View style={styles.searchRow}>
                          <TextInput
                            value={equipmentSearch}
                            onChangeText={setEquipmentSearch}
                            onSubmitEditing={() => searchEquipment(equipmentSearch)}
                            placeholder="Search by equipment name or code"
                            placeholderTextColor="#7A8B9C"
                            style={styles.searchInput}
                          />
                          <Pressable onPress={() => searchEquipment(equipmentSearch)} style={styles.searchButton}>
                            {process.equipmentLoading
                              ? <ActivityIndicator color="#FFFFFF" />
                              : <Ionicons name="search" size={18} color="#FFFFFF" />}
                          </Pressable>
                        </View>
                        <ScrollView
                          nestedScrollEnabled
                          keyboardShouldPersistTaps="handled"
                          style={styles.equipmentOptions}
                          showsVerticalScrollIndicator>
                          {process.equipmentResults.map(item => {
                            const selected = active.equipment.some(row => row.machine_hdr_id === item.id);

                            return (
                              <Pressable
                                key={item.id}
                                onPress={() => selected
                                  ? process.removeEquipment(item.id)
                                  : process.addEquipment(item)}
                                style={[styles.searchResult, selected && styles.searchResultSelected]}>
                                <Text size={12} style={StyleSheet.flatten([styles.bodyValue, styles.flexText])}>
                                  {item.text}
                                </Text>
                                <Ionicons
                                  name={selected ? 'checkbox' : 'square-outline'}
                                  size={20}
                                  color={selected ? '#047857' : '#64748B'}
                                />
                              </Pressable>
                            );
                          })}
                          {!process.equipmentLoading && process.equipmentResults.length === 0 ? (
                            <Text size={11} style={styles.noEquipmentResult}>No equipment found</Text>
                          ) : null}
                        </ScrollView>
                      </View>
                    ) : null}
                  </>
                ) : null}
              </View>
            ) : null}

            <View style={styles.panel}>
              <Text semibold style={styles.panelTitle}>
                {active.test_mode === 'EXPERIMENT' ? 'Experiments / Elements' : 'Direct Verification'}
              </Text>
              {active.lines.map(line => (
                <View key={line.id} style={styles.elementRow}>
                  {active.test_mode === 'EXPERIMENT' ? (
                    <>
                      <View style={styles.experimentTitleRow}>
                        <View style={styles.lineNumber}><Text size={10} semibold style={styles.whiteText}>{line.line_no}</Text></View>
                        <Text size={12} semibold style={styles.elementName} numberOfLines={1}>{line.name}</Text>
                      </View>
                      <View style={styles.experimentFieldsRow}>
                        <View style={styles.experimentHalfField}>
                          <View style={styles.compactQuantityRow}>
                            <TextInput
                              editable={active.editable && !readOnly}
                              value={String(line.actual_quantity ?? '')}
                              onChangeText={value => process.updateLine(line.id, {actual_quantity: value})}
                              placeholder="Quantity *"
                              placeholderTextColor="#64748B"
                              keyboardType="decimal-pad"
                              style={styles.compactQuantityInput}
                            />
                            <View style={styles.compactUomBox}>
                              <Text size={10} semibold style={styles.compactUom} numberOfLines={1}>
                                {line.uom_code || active.uom_code || '-'}
                              </Text>
                            </View>
                          </View>
                        </View>
                        <TextInput
                          editable={active.editable && !readOnly}
                          value={String(line.observation ?? '')}
                          onChangeText={value => process.updateLine(line.id, {observation: value})}
                          placeholder="Observation (Optional)"
                          placeholderTextColor="#64748B"
                          style={[styles.compactObservationInput, styles.experimentHalfField]}
                        />
                      </View>
                    </>
                  ) : (
                    <>
                      <View style={styles.elementHeading}>
                        <View style={styles.lineNumber}><Text size={10} semibold style={styles.whiteText}>{line.line_no}</Text></View>
                        <View style={styles.headerText}>
                          <Text size={13} semibold style={styles.elementName}>{line.name}</Text>
                          {line.standard_quantity ? (
                            <Text size={10} style={styles.mutedText}>
                              Standard: {line.standard_quantity} {line.uom_code || ''}
                            </Text>
                          ) : null}
                        </View>
                      </View>

                      {active.result_input_type === 'VISUAL' ? (
                        <View style={styles.choiceRow}>
                          {['Accepted', 'Rejected', 'Conditional Acceptance'].map(value => (
                            <Pressable
                              key={value}
                              disabled={!active.editable || readOnly}
                              onPress={() => process.updateLine(line.id, {result_status: value})}
                              style={[styles.choice, line.result_status === value && styles.choiceActive]}>
                              <Text size={10} style={styles.whiteText}>{value}</Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : active.result_input_type === 'TEXT' ? (
                        <TextInput
                          editable={active.editable && !readOnly}
                          value={String(line.result_value ?? '')}
                          onChangeText={value => process.updateLine(line.id, {result_value: value})}
                          placeholder="Enter result"
                          placeholderTextColor="#94A3B8"
                          style={styles.input}
                        />
                      ) : (
                        <View style={styles.quantityRow}>
                          <TextInput
                            editable={active.editable && !readOnly}
                            value={String(line.actual_quantity ?? '')}
                            onChangeText={value => process.updateLine(line.id, {actual_quantity: value})}
                            placeholder="Numeric result"
                            placeholderTextColor="#94A3B8"
                            keyboardType="decimal-pad"
                            style={[styles.input, styles.quantityInput]}
                          />
                          <Text size={11} style={styles.uom}>{line.uom_code || active.uom_code || '-'}</Text>
                        </View>
                      )}

                      <TextInput
                        editable={active.editable && !readOnly}
                        value={String(line.observation ?? '')}
                        onChangeText={value => process.updateLine(line.id, {observation: value})}
                        placeholder="Observation Remarks (Optional)"
                        placeholderTextColor="#94A3B8"
                        multiline
                        style={styles.input}
                      />
                    </>
                  )}
                </View>
              ))}
            </View>

            <View style={styles.panel}>
              <Text size={11} style={styles.label}>Process Remarks</Text>
              <TextInput
                editable={active.editable && !readOnly}
                value={String(active.process_remarks ?? '')}
                onChangeText={value => process.updateProcess({process_remarks: value})}
                placeholder="Optional remarks"
                placeholderTextColor="#94A3B8"
                multiline
                style={styles.input}
              />
              {active.test_mode === 'EXPERIMENT' ? (
                <>
                  <Text size={11} style={styles.finalLabel}>Final Parameter Measurement *</Text>
                  <TextInput
                    editable={active.editable && !readOnly}
                    value={String(active.final_measurement ?? '')}
                    onChangeText={value => process.updateProcess({final_measurement: value})}
                    placeholder="Enter final result"
                    placeholderTextColor="#94A3B8"
                    keyboardType={active.result_input_type === 'NUMBER' ? 'decimal-pad' : 'default'}
                    style={styles.input}
                  />
                </>
              ) : null}
            </View>

            {process.error ? <Text size={11} style={styles.inlineError}>{process.error}</Text> : null}

            {active.editable && !readOnly ? (
              <View style={styles.actions}>
                <Pressable disabled={process.saving} onPress={() => requestSave('draft')} style={[styles.action, styles.draftAction]}>
                  <Text size={12} semibold style={styles.whiteText}>Save Draft & Next</Text>
                </Pressable>
                <Pressable disabled={process.saving} onPress={() => requestSave('next')} style={[styles.action, styles.nextAction]}>
                  <Text size={12} semibold style={styles.whiteText}>Complete & Next</Text>
                </Pressable>
                <Pressable disabled={process.saving} onPress={() => requestSave('final')} style={[styles.action, styles.finalAction]}>
                  {process.saving ? <ActivityIndicator color="#FFFFFF" /> : <Text size={12} semibold style={styles.whiteText}>Final Submit</Text>}
                </Pressable>
              </View>
            ) : null}
          </ScrollView>
        ) : null}

        <DateTimePickerModal
          isVisible={pickerField !== null}
          mode="datetime"
          is24Hour
          date={pickerField && active?.[pickerField] ? dayjs(active[pickerField]).toDate() : new Date()}
          minimumDate={pickerField === 'test_started_at'
            ? minimumTestStart
            : active?.test_started_at ? dayjs(active.test_started_at).toDate() : minimumTestStart}
          maximumDate={new Date()}
          onConfirm={value => {
            if (pickerField) process.updateProcess({[pickerField]: apiDateTime(value)});
            setPickerField(null);
          }}
          onCancel={() => setPickerField(null)}
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#E9EFF7'},
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingBottom: 12, backgroundColor: '#1E3A5F', borderBottomWidth: 1, borderBottomColor: '#34597F'},
  headerText: {flex: 1}, iconButton: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)', marginRight: 10},
  whiteText: {color: '#FFFFFF'}, bodyValue: {color: '#172033'}, mutedText: {color: '#64748B', marginTop: 2}, headerMutedText: {color: '#D5E5F5', marginTop: 2}, flexText: {flex: 1}, finalBadge: {paddingHorizontal: 9, paddingVertical: 6, borderRadius: 999, backgroundColor: '#047857'},
  center: {flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center'}, errorTitle: {color: '#172033', marginTop: 12}, errorText: {color: '#B91C1C', textAlign: 'center', marginTop: 7}, retryButton: {marginTop: 16, backgroundColor: '#0369A1', paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12},
  tabs: {marginBottom: 10, flexGrow: 0}, tab: {paddingHorizontal: 14, paddingVertical: 9, marginRight: 8, borderRadius: 13, backgroundColor: '#3D5874', borderWidth: 1, borderColor: '#52708D'}, tabActive: {backgroundColor: '#0369A1', borderColor: '#0EA5E9'},
  summaryPanel: {flexDirection: 'row', marginBottom: 10, padding: 12, borderRadius: 15, backgroundColor: '#DDF1FB', borderWidth: 1, borderColor: '#A9D8EC'}, summaryItem: {flex: 1},
  panel: {padding: 13, marginBottom: 10, borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D7E1EC'}, panelTitle: {color: '#172033', marginBottom: 10}, label: {color: '#526579', marginBottom: 5},
  auditRow: {flexDirection: 'row', padding: 9, marginBottom: 9, borderRadius: 11, backgroundColor: '#EEF4F8'}, auditItem: {flex: 1}, auditValue: {color: '#334E68'},
  timeRow: {flexDirection: 'row'}, timeField: {flex: 1, minHeight: 64, borderRadius: 11, backgroundColor: '#F7FAFC', borderWidth: 1, borderColor: '#C9D6E2', padding: 9, marginRight: 7}, duration: {color: '#0369A1', marginTop: 8, textAlign: 'right'},
  equipmentChip: {flexDirection: 'row', alignItems: 'center', borderRadius: 11, padding: 10, marginTop: 7, backgroundColor: '#EEF4F8', borderWidth: 1, borderColor: '#D5E0E9'}, equipmentSelect: {minHeight: 50, flexDirection: 'row', alignItems: 'center', marginTop: 9, paddingHorizontal: 11, borderRadius: 11, borderWidth: 1, borderColor: '#C9D6E2', backgroundColor: '#F8FAFC'}, equipmentSelectOpen: {borderColor: '#0EA5E9', borderBottomLeftRadius: 6, borderBottomRightRadius: 6}, selectLabel: {color: '#64748B', marginBottom: 2}, equipmentDropdown: {marginTop: 5, padding: 8, borderRadius: 12, borderWidth: 1, borderColor: '#B8C8D6', backgroundColor: '#FFFFFF'}, searchRow: {flexDirection: 'row'}, searchInput: {flex: 1, color: '#172033', backgroundColor: '#F8FAFC', borderRadius: 9, borderWidth: 1, borderColor: '#C9D6E2', paddingHorizontal: 11, minHeight: 42}, searchButton: {width: 44, marginLeft: 7, borderRadius: 9, backgroundColor: '#0369A1', alignItems: 'center', justifyContent: 'center'}, equipmentOptions: {maxHeight: 322, marginTop: 4}, searchResult: {minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, marginTop: 2, borderRadius: 8, backgroundColor: '#F4F8FB', borderWidth: 1, borderColor: '#DFE8EF'}, searchResultSelected: {backgroundColor: '#DCFCE7', borderColor: '#86CFA2'}, noEquipmentResult: {color: '#64748B', textAlign: 'center', paddingVertical: 18},
  elementRow: {padding: 11, marginBottom: 8, borderRadius: 13, backgroundColor: '#EBF1F5'}, elementHeading: {flexDirection: 'row', alignItems: 'center'}, lineNumber: {width: 25, height: 25, borderRadius: 8, backgroundColor: '#0369A1', alignItems: 'center', justifyContent: 'center', marginRight: 8}, elementName: {color: '#172033'},
  experimentTitleRow: {flexDirection: 'row', alignItems: 'center', marginBottom: 7}, experimentFieldsRow: {flexDirection: 'row', alignItems: 'center', gap: 7}, experimentHalfField: {flex: 1}, compactQuantityRow: {height: 40, flexDirection: 'row'}, compactQuantityInput: {flex: 1, color: '#172033', borderTopLeftRadius: 9, borderBottomLeftRadius: 9, borderWidth: 1, borderRightWidth: 0, borderColor: '#B8C8D6', backgroundColor: '#FFFFFF', paddingHorizontal: 8}, compactUomBox: {width: 48, alignItems: 'center', justifyContent: 'center', borderTopRightRadius: 9, borderBottomRightRadius: 9, borderWidth: 1, borderColor: '#B8C8D6', backgroundColor: '#E6EEF5'}, compactUom: {color: '#334E68', textAlign: 'center'}, compactObservationInput: {height: 40, color: '#172033', borderRadius: 9, borderWidth: 1, borderColor: '#B8C8D6', backgroundColor: '#FFFFFF', paddingHorizontal: 8},
  input: {color: '#172033', minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: '#C9D6E2', backgroundColor: '#FFFFFF', paddingHorizontal: 11, paddingVertical: 8, marginTop: 7}, quantityRow: {flexDirection: 'row', alignItems: 'center'}, quantityInput: {flex: 1}, uom: {color: '#334155', marginLeft: 8, minWidth: 36},
  choiceRow: {flexDirection: 'row', flexWrap: 'wrap', marginTop: 8}, choice: {paddingHorizontal: 9, paddingVertical: 8, marginRight: 6, marginBottom: 6, borderRadius: 10, backgroundColor: '#334E68'}, choiceActive: {backgroundColor: '#0F766E'}, finalLabel: {color: '#526579', marginTop: 12},
  inlineError: {color: '#B91C1C', marginBottom: 9}, actions: {marginTop: 2}, action: {minHeight: 45, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 8}, draftAction: {backgroundColor: '#475569'}, nextAction: {backgroundColor: '#0369A1'}, finalAction: {backgroundColor: '#047857'},
});

export default QcTestProcessModal;
