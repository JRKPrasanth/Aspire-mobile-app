/**
 * PackingJobCardStatus — shows FINISHED GOODS job cards at MATERIAL RECEIVED/STORE MOVED/QA SUBMITTED.
 * Each card has a "Store Move" button that opens a full-screen form for capturing process entry data.
 *
 * Store Move flow:
 *   PROCESS-1 → PROCESS-2 → … → FINALPROCESS
 *   When FINALPROCESS move_qty sum == PROCESS-1 move_qty sum → store_move_status=1, status=STORE MOVED
 *
 * UI v2 improvements:
 *   - Job creation date shown on each card
 *   - Process Level + Move Qty in same row
 *   - Job Qty / Moved Qty / Prev Process Qty shown as read-only info chips
 *   - Subinventory + Locator in same row; locator auto-selects when ≤2 options
 *   - Pickers are centered modals (keyboard-safe, not bottom-sheet)
 *   - Process Start/End and Employee Start/End use native DateTimePickerModal (calendar+clock)
 *   - All employees returned from API (no 300-record limit)
 */
import React, {useCallback, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';

import {useFocusEffect, useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import DateTimePickerModal from 'react-native-modal-datetime-picker';

import {Block, Text} from '../components';
import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import MaterialService, {
  BomProcess,
  Employee,
  Locator,
  Machine,
  MaterialJobCard,
  StoreMoveEmployee,
  StoreMovePayload,
  Subinventory,
} from '../services/MaterialService';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmtDate = (d: string) => {
  if (!d) return '—';
  try { return new Date(d).toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'}); }
  catch { return d; }
};

/** Format a stored ISO/datetime string for display (e.g. "16 Apr 2025, 14:30") */
const fmtDateTimeDisplay = (iso: string) => {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return `${d.toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'})} ${d.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit', hour12: false})}`;
  } catch { return iso; }
};

/** Convert a JS Date to "YYYY-MM-DD HH:mm:ss" string for the API */
const toLocalISO = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
};

const statusColorMap: Record<string, string> = {
  'MATERIAL RECEIVED': '#F59E0B',
  'STORE MOVED':       '#10B981',
  'QA SUBMITTED':      '#60A5FA',
};

// ─── Centered Picker Modal ─────────────────────────────────────────────────────
interface PickerItem {id: number | string; label: string}
interface SimplePickerProps {
  visible: boolean;
  title: string;
  items: PickerItem[];
  onSelect: (item: PickerItem) => void;
  onClose: () => void;
}
const SimplePicker = ({visible, title, items, onSelect, onClose}: SimplePickerProps) => {
  const [q, setQ] = useState('');
  const filtered = q.trim() ? items.filter(i => i.label.toLowerCase().includes(q.toLowerCase())) : items;
  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={smStyles.pickerOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={smStyles.pickerSheet}>
          <View style={smStyles.pickerHeader}>
            <Text semibold size={15} style={{color: '#FFFFFF', flex: 1}}>{title}</Text>
            <Pressable onPress={() => { setQ(''); onClose(); }} style={smStyles.pickerClose}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.8)" />
            </Pressable>
          </View>
          <TextInput
            value={q} onChangeText={setQ}
            placeholder="Search…" placeholderTextColor="rgba(255,255,255,0.4)"
            style={smStyles.pickerSearch}
            autoFocus
          />
          <FlatList
            data={filtered}
            keyExtractor={i => String(i.id)}
            keyboardShouldPersistTaps="handled"
            renderItem={({item}) => (
              <Pressable onPress={() => { onSelect(item); setQ(''); }} style={smStyles.pickerItem}>
                <Text size={14} style={{color: '#FFFFFF'}}>{item.label}</Text>
              </Pressable>
            )}
            style={{maxHeight: 340}}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// ─── Employee Row ─────────────────────────────────────────────────────────────
interface EmpRowProps {
  row: StoreMoveEmployee & {key: string};
  employees: Employee[];
  onChange: (key: string, field: string, val: any) => void;
  onRemove: (key: string) => void;
  onPickEmp: (key: string) => void;
  onPickActivity: (key: string) => void;
  empName: string;
  processStartDate: string;
  processEndDate: string;
  jobDate: string;
  remainingQty: number;
}
const EmpRow = ({row, onChange, onRemove, onPickEmp, onPickActivity, empName, processStartDate, processEndDate, jobDate, remainingQty}: EmpRowProps) => {
  const [dtMode, setDtMode] = useState<'start' | 'end' | null>(null);

  const handleConfirmDt = (date: Date) => {
    const now = new Date();
    if (dtMode === 'start') {
      // Cannot be in the future
      if (date > now) {
        Alert.alert('Invalid Time', 'Start time cannot be in the future.');
        setDtMode(null);
        return;
      }
      // MAJOR: cannot be before process start
      if (row.type === 'MAJOR' && processStartDate) {
        if (date < new Date(processStartDate)) {
          Alert.alert('Invalid Time', 'Start time cannot be before process start time.');
          setDtMode(null);
          return;
        }
      }
      // SUB: cannot be before job date
      if (row.type === 'SUB' && jobDate) {
        if (date < new Date(jobDate)) {
          Alert.alert('Invalid Time', 'Start time cannot be before job date.');
          setDtMode(null);
          return;
        }
      }
      // Cannot be after process end time
      if (processEndDate && date > new Date(processEndDate)) {
        Alert.alert('Invalid Time', 'Start time cannot be after process end time.');
        setDtMode(null);
        return;
      }
      const iso = toLocalISO(date);
      onChange(row.key, 'start_time', iso);
      // Reset end time if it's before new start or on a different day
      if (row.end_time) {
        const endDt = new Date(row.end_time);
        if (endDt <= date || endDt.toDateString() !== date.toDateString()) {
          onChange(row.key, 'end_time', '');
          onChange(row.key, 'working_hrs', 0);
          onChange(row.key, 'actual_hrs', 0);
        }
      }
    } else if (dtMode === 'end') {
      // Cannot be in the future
      if (date > now) {
        Alert.alert('Invalid Time', 'End time cannot be in the future.');
        setDtMode(null);
        return;
      }
      // Must be after start
      if (row.start_time) {
        const startDt = new Date(row.start_time);
        if (date <= startDt) {
          Alert.alert('Invalid Time', 'End time must be after start time.');
          setDtMode(null);
          return;
        }
        // Must be same day as start
        if (date.toDateString() !== startDt.toDateString()) {
          Alert.alert('Invalid Time', 'End time must be on the same day as start time.');
          setDtMode(null);
          return;
        }
      }
      // Cannot be after process end time
      if (processEndDate && date > new Date(processEndDate)) {
        Alert.alert('Invalid Time', 'End time cannot be after process end time.');
        setDtMode(null);
        return;
      }
      const iso = toLocalISO(date);
      onChange(row.key, 'end_time', iso);
      // Auto-calc working_hrs in HH.MM format (matching web hourscal: 1h 30m = 1.30)
      if (row.start_time) {
        const startMs = new Date(row.start_time).getTime();
        const endMs = date.getTime();
        if (endMs > startMs) {
          const diffMs = endMs - startMs;
          const totalMinutes = Math.floor(diffMs / 60000);
          const hours = Math.floor(totalMinutes / 60);
          const minutes = totalMinutes % 60;
          const result = parseFloat((hours + (minutes / 100)).toFixed(2));
          onChange(row.key, 'working_hrs', result);
          onChange(row.key, 'actual_hrs', result);
        } else {
          onChange(row.key, 'working_hrs', 0);
          onChange(row.key, 'actual_hrs', 0);
        }
      }
    }
    setDtMode(null);
  };

  const startDateObj = row.start_time ? new Date(row.start_time) : new Date();
  const endDateObj   = row.end_time   ? new Date(row.end_time)   : new Date();

  return (
    <View style={smStyles.empRow}>
      {/* Employee selector + remove */}
      <View style={smStyles.empRowHeader}>
        <Pressable onPress={() => onPickEmp(row.key)} style={smStyles.empPickBtn}>
          <Text size={12} style={{color: empName ? '#FFFFFF' : 'rgba(255,255,255,0.4)', flex: 1}}>
            {empName || 'Select Employee'}
          </Text>
          <Ionicons name="chevron-down" size={14} color="rgba(255,255,255,0.5)" />
        </Pressable>
        <Pressable onPress={() => onRemove(row.key)} style={smStyles.empRemoveBtn}>
          <Ionicons name="trash-outline" size={16} color="#F87171" />
        </Pressable>
      </View>

      {/* Type (MAJOR/SUB) + Activity */}
      <View style={smStyles.empTypeRow}>
        {(['MAJOR', 'SUB'] as const).map(t => (
          <Pressable key={t} onPress={() => onChange(row.key, 'type', t)}
            style={[smStyles.typeBadge, row.type === t && smStyles.typeBadgeActive]}>
            <Text size={11} semibold={row.type === t}
              style={{color: row.type === t ? '#FFFFFF' : 'rgba(255,255,255,0.5)'}}>
              {t}
            </Text>
          </Pressable>
        ))}
        <Pressable onPress={() => onPickActivity(row.key)}
          style={[smStyles.empSmInput, {flex: 1, marginLeft: 6, flexDirection: 'row', alignItems: 'center'}]}>
          <Text size={11} style={{color: row.activity_name ? '#FFFFFF' : 'rgba(255,255,255,0.35)', flex: 1}} numberOfLines={1}>
            {row.activity_name || 'Activity'}
          </Text>
          <Ionicons name="chevron-down" size={12} color="rgba(255,255,255,0.4)" />
        </Pressable>
      </View>

      {/* Start / End (tap to pick) + Hrs (auto-calc) + Qty */}
      <View style={smStyles.empTimesRow}>
        <View style={{flex: 1.4}}>
          <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginBottom: 3}}>Start</Text>
          <Pressable onPress={() => {
            if (!row.type) { Alert.alert('', 'Select type (MAJOR/SUB) first.'); return; }
            if (row.type === 'MAJOR' && !processStartDate) { Alert.alert('', 'Set process start date first.'); return; }
            setDtMode('start');
          }} style={smStyles.dtPickerBtnSm}>
            <Ionicons name="time-outline" size={11} color="rgba(255,255,255,0.45)" />
            <Text size={10} style={{color: row.start_time ? '#FFFFFF' : 'rgba(255,255,255,0.35)', marginLeft: 3}} numberOfLines={1}>
              {row.start_time ? fmtDateTimeDisplay(row.start_time) : 'Set time'}
            </Text>
          </Pressable>
        </View>
        <View style={{flex: 1.4, marginHorizontal: 4}}>
          <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginBottom: 3}}>End</Text>
          <Pressable onPress={() => {
            if (!row.start_time) { Alert.alert('', 'Set start time first.'); return; }
            setDtMode('end');
          }} style={smStyles.dtPickerBtnSm}>
            <Ionicons name="time-outline" size={11} color="rgba(255,255,255,0.45)" />
            <Text size={10} style={{color: row.end_time ? '#FFFFFF' : 'rgba(255,255,255,0.35)', marginLeft: 3}} numberOfLines={1}>
              {row.end_time ? fmtDateTimeDisplay(row.end_time) : 'Set time'}
            </Text>
          </Pressable>
        </View>
        <View style={{flex: 0.8}}>
          <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginBottom: 3}}>Hrs</Text>
          <View style={[smStyles.empSmInput, {justifyContent: 'center' as const}]}>
            <Text size={12} style={{color: row.working_hrs ? '#FFFFFF' : 'rgba(255,255,255,0.35)', textAlign: 'center'}}>
              {row.working_hrs ? String(row.working_hrs) : '\u2014'}
            </Text>
          </View>
        </View>
        <View style={{flex: 0.7, marginLeft: 4}}>
          <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginBottom: 3}}>Qty</Text>
          <TextInput
            value={String(row.emp_qty || '')} onChangeText={v => {
              const val = parseInt(v, 10) || 0;
              if (val > remainingQty) {
                Alert.alert('Qty Limit', `Maximum available qty is ${remainingQty}. Total employee qty cannot exceed move qty.`);
                onChange(row.key, 'emp_qty', remainingQty);
              } else {
                onChange(row.key, 'emp_qty', val);
              }
            }}
            keyboardType="numeric" placeholder="1"
            placeholderTextColor="rgba(255,255,255,0.35)"
            style={smStyles.empSmInput}
          />
        </View>
      </View>

      {/* DateTime picker for employee start/end */}
      <DateTimePickerModal
        isVisible={dtMode !== null}
        mode="datetime"
        display="spinner"
        is24Hour={true}
        onConfirm={handleConfirmDt}
        onCancel={() => setDtMode(null)}
        date={dtMode === 'end' ? endDateObj : startDateObj}
        minimumDate={
          dtMode === 'end'
            ? (row.start_time ? new Date(row.start_time) : undefined)
            : (row.type === 'SUB' && jobDate
                ? new Date(jobDate)
                : (processStartDate ? new Date(processStartDate) : undefined))
        }
        maximumDate={(() => {
          const now = new Date();
          if (dtMode === 'end') {
            let max = now;
            if (row.start_time) {
              const eod = new Date(row.start_time);
              eod.setHours(23, 59, 59, 999);
              if (eod < max) max = eod;
            }
            if (processEndDate) {
              const pe = new Date(processEndDate);
              if (pe < max) max = pe;
            }
            return max;
          } else {
            let max = now;
            if (processEndDate) {
              const pe = new Date(processEndDate);
              if (pe < max) max = pe;
            }
            return max;
          }
        })()}
      />
    </View>
  );
};

// ─── Store Move Form ──────────────────────────────────────────────────────────
interface StoreMoveFormProps {
  visible: boolean;
  job: MaterialJobCard | null;
  onClose: () => void;
  onSuccess: () => void;
}

const blankEmployee = (): StoreMoveEmployee & {key: string} => ({
  key: String(Date.now() + Math.random()),
  employee_id: 0,
  type: 'MAJOR',
  activity_name: '',
  start_time: '',
  end_time: '',
  actual_hrs: 0,
  working_hrs: 0,
  emp_qty: 1,
});

const StoreMoveForm = ({visible, job, onClose, onSuccess}: StoreMoveFormProps) => {
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const [loadingDetails, setLoadingDetails] = useState(false);

  // dropdown data
  const [processes, setProcesses]           = useState<BomProcess[]>([]);
  const [subinvList, setSubinvList]         = useState<Subinventory[]>([]);
  const [locatorList, setLocatorList]       = useState<Locator[]>([]);
  const [machineList, setMachineList]       = useState<Machine[]>([]);
  const [empList, setEmpList]               = useState<Employee[]>([]);
  const [calibEmpList, setCalibEmpList]     = useState<Employee[]>([]);
  const [activityList, setActivityList]     = useState<string[]>([]);
  const [movedQty, setMovedQty]             = useState<Record<string, number>>({});
  const [latestProcess, setLatestProcess]   = useState('');

  // form selections
  const [selProcess, setSelProcess]     = useState<BomProcess | null>(null);
  const [selSubinv, setSelSubinv]       = useState<Subinventory | null>(null);
  const [selLocator, setSelLocator]     = useState<Locator | null>(null);
  const [selMachine, setSelMachine]     = useState<Machine | null>(null);
  const [selCalibEmp, setSelCalibEmp]   = useState<Employee | null>(null);
  const [qty, setQty]                   = useState('');
  const [machineTime, setMachineTime]   = useState('');
  const [startDate, setStartDate]       = useState('');
  const [endDate, setEndDate]           = useState('');
  const [empRows, setEmpRows]           = useState<(StoreMoveEmployee & {key: string})[]>([blankEmployee()]);

  // picker state
  const [activePicker, setActivePicker] = useState<string | null>(null);
  const [activeEmpRowKey, setActiveEmpRowKey] = useState<string | null>(null);
  const [activeActivityRowKey, setActiveActivityRowKey] = useState<string | null>(null);

  // datetime picker state (for process start/end) — 2-step: date then time
  const [startPickStep, setStartPickStep] = useState<'date' | 'time' | null>(null);
  const [endPickStep, setEndPickStep]     = useState<'time' | null>(null);
  const [tempPickDate, setTempPickDate]   = useState<Date>(new Date());

  const [saving, setSaving]             = useState(false);
  const [showPreview, setShowPreview]   = useState(false);

  // ── Load details when form opens ──────────────────────────────────────────
  React.useEffect(() => {
    if (visible && job) {
      setLoadingDetails(true);
      MaterialService.getStoreMoveDetails(job.w_jobs_hdr_id)
        .then((res: any) => {
          const d = res?.data;
          if (d?.success) {
            const procs = d.bom_processes ?? [];
            if (procs.length === 0) {
              Alert.alert('Warning', 'No process levels found for this product in the BOM. Please check BOM setup.');
            }
            setProcesses(procs);
            setSubinvList(d.subinventories ?? []);
            setMachineList(d.machines ?? []);
            setEmpList(d.employees ?? []);
            setCalibEmpList(d.calibration_employees ?? []);
            setActivityList(d.activities ?? []);
            setMovedQty(d.moved_qty ?? {});
            setLatestProcess(d.latest_process ?? '');
          } else {
            Alert.alert('Error', d?.message ?? 'Failed to load store move details.');
          }
        })
        .catch(() => Alert.alert('Error', 'Failed to load store move details.'))
        .finally(() => setLoadingDetails(false));
    }
    if (!visible) resetForm();
  }, [visible, job]);

  // ── Load locators when subinventory changes; auto-select if ≤2 options ────
  React.useEffect(() => {
    if (selSubinv) {
      setSelLocator(null);
      MaterialService.getLocators(selSubinv.subinventory_id)
        .then((res: any) => {
          const d = res?.data;
          if (d?.success) {
            const locs: Locator[] = d.locators ?? [];
            setLocatorList(locs);
            // Auto-select default when only 1 or 2 options
            if (locs.length >= 1) setSelLocator(locs[0]);
          }
        })
        .catch(() => {});
    } else {
      setLocatorList([]);
      setSelLocator(null);
    }
  }, [selSubinv]);

  const resetForm = () => {
    setSelProcess(null); setSelSubinv(null); setSelLocator(null);
    setSelMachine(null); setSelCalibEmp(null);
    setQty(''); setMachineTime('');
    setStartDate(''); setEndDate('');
    setEmpRows([blankEmployee()]);
    setCalibEmpList([]);
    setActivePicker(null); setActiveEmpRowKey(null); setActiveActivityRowKey(null);
    setStartPickStep(null); setEndPickStep(null);
  };

  const updateEmpRow = (key: string, field: string, val: any) => {
    setEmpRows(prev => prev.map(r => r.key === key ? {...r, [field]: val} : r));
  };

  const removeEmpRow = (key: string) => {
    setEmpRows(prev => prev.length > 1 ? prev.filter(r => r.key !== key) : prev);
  };

  // ── Derived: prev process moved qty ───────────────────────────────────────
  const prevProcessMovedQty = (): number => {
    if (!selProcess || processes.length === 0) return 0;
    const idx = processes.findIndex(p => p.process_level === selProcess.process_level);
    if (idx <= 0) return 0;
    const prevLevel = processes[idx - 1].process_level;
    return movedQty[prevLevel] ?? 0;
  };

  const alreadyMovedQty = selProcess ? (movedQty[selProcess.process_level] ?? 0) : 0;

  // ── Submit ─────────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!selProcess) { Alert.alert('Validation', 'Please select a process level.'); return; }
    if (!selSubinv)  { Alert.alert('Validation', 'Please select a subinventory.'); return; }
    if (!selLocator) { Alert.alert('Validation', 'Please select a locator.'); return; }
    if (!selMachine) { Alert.alert('Validation', 'Please select a machine.'); return; }
    if (!qty || parseFloat(qty) <= 0) { Alert.alert('Validation', 'Enter a valid move quantity.'); return; }
    if (!machineTime) { Alert.alert('Validation', 'Set process start and end time to calculate machine time.'); return; }
    if (!startDate || !endDate) { Alert.alert('Validation', 'Please select process start and end date/time.'); return; }
    // Qty validation (matching web logic)
    const moveQty = parseFloat(qty);
    const jobQty = parseFloat(String(job?.job_adjusted_qty ?? 0));
    if (isFirstProcess) {
      const tolerance = (jobQty * 0.5) / 100;
      const maxAllowed = jobQty + tolerance - alreadyMovedQty;
      if (moveQty > maxAllowed) { Alert.alert('Validation', 'Qty should not exceed Job Qty.'); return; }
    } else {
      const prevMoved = prevProcessMovedQty();
      if (moveQty + alreadyMovedQty > prevMoved) { Alert.alert('Validation', 'Qty should not exceed previous Process Qty.'); return; }
      if (moveQty > jobQty) { Alert.alert('Validation', 'Qty should not exceed Job Qty.'); return; }
    }
    const hasEmployee = empRows.some(r => r.employee_id > 0);
    if (!hasEmployee) { Alert.alert('Validation', 'Add at least one employee for this process.'); return; }
    // Employee qty sum should not exceed move qty
    const empQtySum = empRows.filter(r => r.employee_id > 0).reduce((sum, r) => sum + (r.emp_qty || 0), 0);
    if (empQtySum > moveQty) { Alert.alert('Validation', 'Employee Qty sum should not exceed Move Qty.'); return; }

    const payload: StoreMovePayload = {
      process_level:      selProcess.process_level,
      process_name:       selProcess.process_name,
      subinventory_id:    selSubinv.subinventory_id,
      locator_id:         selLocator.sublocator_id,
      machine_id:         selMachine.machine_id,
      machine_time:       parseFloat(machineTime),
      qty:                parseFloat(qty),
      trx_date:           new Date().toISOString().slice(0, 10),
      process_start_date: startDate,
      process_end_date:   endDate,
      prev_process_level: latestProcess,
      prev_process_name:  processes.find(p => p.process_level === latestProcess)?.process_name ?? '',
      calibration_checked_by: selCalibEmp?.employee_id,
      employees:          empRows.filter(r => r.employee_id > 0),
    };

    // Build confirmation message (warn if employee qty doesn't fully cover move qty)
    let confirmMsg = 'Are you sure you want to save this store move entry?';
    if (empQtySum < moveQty) {
      const remaining = moveQty - empQtySum;
      confirmMsg = `Employee total qty (${empQtySum}) is less than move qty (${moveQty}).\nRemaining: ${remaining}\n\nDo you still want to continue?`;
    }

    Alert.alert('Confirm Save', confirmMsg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save', onPress: async () => {
        setSaving(true);
        try {
          const res: any = await MaterialService.saveStoreMoveEntry(job!.w_jobs_hdr_id, payload);
          const d = res?.data;
          if (d?.success) {
            Alert.alert('Success', d.message ?? 'Store move saved successfully.');
            onSuccess();
            onClose();
          } else {
            Alert.alert('Error', d?.message ?? 'Failed to save store move.');
          }
        } catch { Alert.alert('Error', 'Network error. Please try again.'); }
        finally { setSaving(false); }
      }},
    ]);
  };

  // ── Picker item lists ──────────────────────────────────────────────────────
  const processPicker:   PickerItem[] = processes.map(p => ({id: p.process_level, label: `${p.process_level} — ${p.process_name}`}));
  const subinvPicker:    PickerItem[] = subinvList.map(s => ({id: s.subinventory_id, label: s.subinventory_name}));
  const locatorPicker:   PickerItem[] = locatorList.map(l => ({id: l.sublocator_id, label: l.locator_code}));
  const machinePicker:   PickerItem[] = machineList.map(m => ({id: m.machine_id, label: m.machine_name}));
  // Filter out already-selected employees to prevent duplicate selection
  const selectedEmpIds = new Set(empRows.filter(r => r.employee_id > 0 && r.key !== activeEmpRowKey).map(r => r.employee_id));
  const empPicker:       PickerItem[] = empList.filter(e => !selectedEmpIds.has(e.employee_id)).map(e => ({id: e.employee_id, label: `${e.first_name}`}));
  const calibEmpPicker:  PickerItem[] = calibEmpList.map(e => ({id: e.employee_id, label: `${e.first_name}`}));
  const activityPicker:  PickerItem[] = activityList.map(a => ({id: a, label: a}));

  const getEmpName = (empId: number) => {
    const e = empList.find(x => x.employee_id === empId);
    return e ? `${e.first_name}` : '';
  };

  const isFirstProcess = !!(selProcess && processes.length > 0 &&
    selProcess.process_level === processes[0]?.process_level);

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <LinearGradient colors={['#3b0764', '#1e3a8a', '#312e81']} style={{flex: 1}}>
          {/* Header */}
          <View style={[smStyles.formHeader, {paddingTop: statusBarHeight + 14}]}>
            <Pressable onPress={onClose} style={smStyles.formBackBtn}>
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </Pressable>
            <View style={{flex: 1}}>
              <Text semibold size={16} style={{color: '#FFFFFF'}}>Store Move Entry</Text>
              <Text size={12} style={{color: 'rgba(255,255,255,0.6)'}} numberOfLines={1}>
                {job?.job_no} — {job?.concatenated_product}
              </Text>
            </View>
          </View>

          {loadingDetails ? (
            <ActivityIndicator color="rgba(255,255,255,0.6)" style={{marginTop: 40}} />
          ) : (
            <View style={{flex: 1}}>
            <KeyboardAvoidingView
              style={{flex: 1}}
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              keyboardVerticalOffset={statusBarHeight + 78}>

              {/* ── Summary bar: always-visible key values ───────────────── */}
              {((job as any)?.batch_no || selProcess || qty || selMachine || machineTime) ? (
                <View style={{paddingHorizontal: 16, paddingTop: 6, paddingBottom: 2}}>
                  <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6}}>
                    {(job as any)?.batch_no ? (
                      <View style={{flexDirection:'row', alignItems:'center', backgroundColor:'rgba(255,255,255,0.06)', borderRadius:8, paddingHorizontal:8, paddingVertical:4}}>
                        <Ionicons name="barcode-outline" size={11} color="rgba(255,255,255,0.45)" />
                        <Text size={11} style={{color:'rgba(255,255,255,0.45)', marginLeft:3}}>Batch: </Text>
                        <Text size={11} semibold style={{color:'#FFFFFF'}}>{(job as any).batch_no}</Text>
                      </View>
                    ) : null}
                    {selProcess ? (
                      <View style={{flexDirection:'row', alignItems:'center', backgroundColor:'rgba(255,255,255,0.06)', borderRadius:8, paddingHorizontal:8, paddingVertical:4}}>
                        <Ionicons name="layers-outline" size={11} color="rgba(255,255,255,0.45)" />
                        <Text size={11} style={{color:'rgba(255,255,255,0.45)', marginLeft:3}}>Process: </Text>
                        <Text size={11} semibold style={{color:'#A78BFA'}}>{selProcess.process_level}</Text>
                      </View>
                    ) : null}
                    {qty ? (
                      <View style={{flexDirection:'row', alignItems:'center', backgroundColor:'rgba(255,255,255,0.06)', borderRadius:8, paddingHorizontal:8, paddingVertical:4}}>
                        <Ionicons name="cube-outline" size={11} color="rgba(255,255,255,0.45)" />
                        <Text size={11} style={{color:'rgba(255,255,255,0.45)', marginLeft:3}}>Qty: </Text>
                        <Text size={11} semibold style={{color:'#FFFFFF'}}>{qty}</Text>
                      </View>
                    ) : null}
                    {selMachine ? (
                      <View style={{flexDirection:'row', alignItems:'center', backgroundColor:'rgba(255,255,255,0.06)', borderRadius:8, paddingHorizontal:8, paddingVertical:4}}>
                        <Ionicons name="construct-outline" size={11} color="rgba(255,255,255,0.45)" />
                        <Text size={11} style={{color:'rgba(255,255,255,0.45)', marginLeft:3}}>Machine: </Text>
                        <Text size={11} semibold style={{color:'#FFFFFF'}} numberOfLines={1}>{selMachine.machine_name}</Text>
                      </View>
                    ) : null}
                    {machineTime ? (
                      <View style={{flexDirection:'row', alignItems:'center', backgroundColor:'rgba(255,255,255,0.06)', borderRadius:8, paddingHorizontal:8, paddingVertical:4}}>
                        <Ionicons name="time-outline" size={11} color="rgba(255,255,255,0.45)" />
                        <Text size={11} style={{color:'rgba(255,255,255,0.45)', marginLeft:3}}>Time: </Text>
                        <Text size={11} semibold style={{color:'#FFFFFF'}}>{machineTime}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              ) : null}

              {/* ── Single scrollable form + employees ───────────────────── */}
              <ScrollView
                style={{flex: 1}}
                contentContainerStyle={{paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4}}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}>

              {/* ── Job Info (read-only) ────────────────────────────────── */}
              <View style={smStyles.infoRow}>
                <View style={smStyles.infoChip}>
                  <Text size={9} style={{color: 'rgba(255,255,255,0.45)'}}>JOB DATE</Text>
                  <Text size={12} semibold style={{color: '#FFFFFF', marginTop: 2}}>
                    {fmtDate(job?.job_date ?? '')}
                  </Text>
                </View>
                <View style={smStyles.infoChip}>
                  <Text size={9} style={{color: 'rgba(255,255,255,0.45)'}}>JOB QTY</Text>
                  <Text size={12} semibold style={{color: '#FFFFFF', marginTop: 2}}>
                    {job?.job_adjusted_qty ?? '—'}
                  </Text>
                </View>
                <View style={smStyles.infoChip}>
                  <Text size={9} style={{color: 'rgba(255,255,255,0.45)'}}>MOVED</Text>
                  <Text size={12} semibold style={{color: alreadyMovedQty > 0 ? '#34D399' : '#FFFFFF', marginTop: 2}}>
                    {alreadyMovedQty}
                  </Text>
                </View>
                <View style={smStyles.infoChip}>
                  <Text size={9} style={{color: 'rgba(255,255,255,0.45)'}}>PREV PROC</Text>
                  <Text size={12} semibold style={{color: prevProcessMovedQty() > 0 ? '#60A5FA' : '#FFFFFF', marginTop: 2}}>
                    {prevProcessMovedQty()}
                  </Text>
                </View>
              </View>

              {/* Batch No (if available) */}
              {(job as any)?.batch_no ? (
                <View style={{flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, marginTop: 4, marginBottom: 2}}>
                  <Ionicons name="barcode-outline" size={12} color="rgba(255,255,255,0.45)" />
                  <Text size={11} style={{color: 'rgba(255,255,255,0.45)', marginLeft: 4}}>Batch No: </Text>
                  <Text size={11} semibold style={{color: '#FFFFFF'}}>{(job as any).batch_no}</Text>
                </View>
              ) : null}

              {/* ── Row 1: Process Level + Move Qty ────────────────────── */}
              <View style={{flexDirection: 'row', gap: 8}}>
                <View style={{flex: 1.6}}>
                  <Text size={12} style={smStyles.label}>Process Level *</Text>
                  <Pressable onPress={() => setActivePicker('process')} style={smStyles.selectBtn}>
                    <Text size={13} style={{color: selProcess ? '#FFFFFF' : 'rgba(255,255,255,0.4)', flex: 1}} numberOfLines={1}>
                      {selProcess ? `${selProcess.process_level}` : 'Select process'}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.5)" />
                  </Pressable>
                  {selProcess && (
                    <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginTop: 2}} numberOfLines={1}>
                      {selProcess.process_name}
                    </Text>
                  )}
                </View>
                <View style={{flex: 1}}>
                  <Text size={12} style={smStyles.label}>Move Qty *</Text>
                  <TextInput
                    value={qty} onChangeText={setQty}
                    keyboardType="numeric" placeholder="0"
                    placeholderTextColor="rgba(255,255,255,0.35)"
                    style={smStyles.textInput}
                  />
                </View>
              </View>

              {/* Subinventory + Locator auto-selected (hidden from user) */}

              {/* ── Row 2: Machine + Machine Time (auto-calc) ──────────── */}
              <View style={{flexDirection: 'row', gap: 8, marginTop: 2}}>
                <View style={{flex: 1.6}}>
                  <Text size={12} style={smStyles.label}>Machine *</Text>
                  <Pressable onPress={() => setActivePicker('machine')} style={smStyles.selectBtn}>
                    <Text size={13} style={{color: selMachine ? '#FFFFFF' : 'rgba(255,255,255,0.4)', flex: 1}} numberOfLines={1}>
                      {selMachine?.machine_name ?? 'Select machine'}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.5)" />
                  </Pressable>
                </View>
                <View style={{flex: 1}}>
                  <Text size={12} style={smStyles.label}>Machine Time</Text>
                  <View style={[smStyles.textInput, {backgroundColor: 'rgba(255,255,255,0.05)'}]}>
                    <Text size={14} style={{color: machineTime ? '#FFFFFF' : 'rgba(255,255,255,0.35)'}}>
                      {machineTime || 'Auto'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* ── Calibration Checked By (PROCESS-1 only) ────────────── */}
              {isFirstProcess && (
                <>
                  <Text size={12} style={smStyles.label}>Calibration Checked By</Text>
                  <Pressable onPress={() => setActivePicker('calibEmp')} style={smStyles.selectBtn}>
                    <Text size={13} style={{color: selCalibEmp ? '#FFFFFF' : 'rgba(255,255,255,0.4)', flex: 1}} numberOfLines={1}>
                      {selCalibEmp ? `${selCalibEmp.first_name}` : 'Select employee'}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.5)" />
                  </Pressable>
                </>
              )}

              {/* ── Row 4: Process Start / End (native date+time picker) ─ */}
              <View style={{flexDirection: 'row', gap: 8}}>
                <View style={{flex: 1}}>
                  <Text size={12} style={smStyles.label}>Process Start *</Text>
                  <Pressable onPress={() => { setTempPickDate(startDate ? new Date(startDate) : (job?.job_date ? new Date(job.job_date) : new Date())); setStartPickStep('date'); }} style={smStyles.dtPickerBtn}>
                    <Ionicons name="calendar-outline" size={14} color="rgba(255,255,255,0.5)" />
                    <Text size={12} style={{color: startDate ? '#FFFFFF' : 'rgba(255,255,255,0.35)', flex: 1, marginLeft: 6}} numberOfLines={1}>
                      {startDate ? fmtDateTimeDisplay(startDate) : 'Select date, then time'}
                    </Text>
                  </Pressable>
                </View>
                <View style={{flex: 1}}>
                  <Text size={12} style={smStyles.label}>Process End *</Text>
                  <Pressable onPress={() => { if (!startDate) { Alert.alert('', 'Set start date first.'); return; } setTempPickDate(endDate ? new Date(endDate) : new Date(startDate)); setEndPickStep('time'); }} style={[smStyles.dtPickerBtn, !startDate && {opacity: 0.5}]}>
                    <Ionicons name="calendar-outline" size={14} color="rgba(255,255,255,0.5)" />
                    <Text size={12} style={{color: endDate ? '#FFFFFF' : 'rgba(255,255,255,0.35)', flex: 1, marginLeft: 6}} numberOfLines={1}>
                      {endDate ? fmtDateTimeDisplay(endDate) : 'Select time'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* ── Employees section header ──────────────────────────────── */}
              <View style={[smStyles.sectionHeader, {marginTop: 12, marginBottom: 4}]}>
                <Text semibold size={14} style={{color: '#C4B5FD', flex: 1}}>Employees</Text>
                <Text size={11} style={{color: 'rgba(255,255,255,0.45)', marginRight: 8}}>{empRows.length} added</Text>
                <Pressable
                  onPress={() => setEmpRows(prev => [...prev, blankEmployee()])}
                  style={{flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(96,165,250,0.15)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4}}>
                  <Ionicons name="add-circle-outline" size={14} color="#60A5FA" />
                  <Text size={12} style={{color: '#60A5FA', marginLeft: 4}}>Add</Text>
                </Pressable>
              </View>
              {empRows.map(row => {
                const moveQtyNum = parseFloat(qty) || 0;
                const otherEmpQtySum = empRows.filter(r => r.key !== row.key && r.employee_id > 0).reduce((s, r) => s + (r.emp_qty || 0), 0);
                const remaining = Math.max(0, moveQtyNum - otherEmpQtySum);
                return (
                <EmpRow key={row.key} row={row}
                  employees={empList}
                  onChange={updateEmpRow}
                  onRemove={removeEmpRow}
                  onPickEmp={k => { setActiveEmpRowKey(k); setActivePicker('empRow'); }}
                  onPickActivity={k => { setActiveActivityRowKey(k); setActivePicker('activity'); }}
                  empName={getEmpName(row.employee_id)}
                  processStartDate={startDate}
                  processEndDate={endDate}
                  jobDate={job?.job_date ?? ''}
                  remainingQty={remaining}
                />
                );
              })}

              {/* ── Add Employee button at bottom of list ─────────────────── */}
              <Pressable
                onPress={() => setEmpRows(prev => [...prev, blankEmployee()])}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(96,165,250,0.12)',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: 'rgba(96,165,250,0.3)',
                  paddingVertical: 11,
                  marginTop: 6,
                  marginBottom: 4,
                }}>
                <Ionicons name="add-circle-outline" size={18} color="#60A5FA" />
                <Text size={13} style={{color: '#60A5FA', marginLeft: 6}}>Add Employee</Text>
              </Pressable>
              </ScrollView>

            </KeyboardAvoidingView>

              {/* ── Fixed bottom: Preview + Submit (outside KAV — never moves) ── */}
              <View style={{
                paddingHorizontal: 16,
                paddingTop: 10,
                paddingBottom: bottomBarHeight + 10,
                borderTopWidth: 1,
                borderTopColor: 'rgba(255,255,255,0.12)',
                backgroundColor: 'rgba(0,0,0,0.25)',
              }}>
                <View style={{flexDirection: 'row', gap: 10}}>
                  <Pressable onPress={() => setShowPreview(true)}
                    style={[smStyles.submitBtn, {flex: 1, backgroundColor: '#6B7280', marginTop: 0, paddingVertical: 12}]}>
                    <Ionicons name="eye-outline" size={20} color="#FFFFFF" />
                    <Text semibold size={14} style={{color: '#FFFFFF', marginLeft: 6}}>Preview</Text>
                  </Pressable>
                  <Pressable onPress={handleSubmit} disabled={saving}
                    style={[smStyles.submitBtn, {flex: 1.5, marginTop: 0, paddingVertical: 12}, saving && {opacity: 0.6}]}>
                    {saving
                      ? <ActivityIndicator color="#FFFFFF" size="small" />
                      : <>
                          <Ionicons name="checkmark-done-circle-outline" size={20} color="#FFFFFF" />
                          <Text semibold size={14} style={{color: '#FFFFFF', marginLeft: 6}}>Save Store Move</Text>
                        </>
                    }
                  </Pressable>
                </View>
              </View>
            </View>
          )}

        {/* ── Process Start — Step 1: Date ───────────────────────────── */}
        <DateTimePickerModal
          isVisible={startPickStep === 'date'}
          mode="date"
          display="spinner"
          onConfirm={d => {
            const today = new Date(); today.setHours(23, 59, 59, 999);
            if (d > today) {
              Alert.alert('Invalid Date', 'Start date cannot be in the future.');
              setStartPickStep(null);
              return;
            }
            if (job?.job_date) {
              const jobDt = new Date(job.job_date); jobDt.setHours(0, 0, 0, 0);
              const selDt = new Date(d); selDt.setHours(0, 0, 0, 0);
              if (selDt < jobDt) {
                Alert.alert('Invalid Date', 'Start date cannot be before job date.');
                setStartPickStep(null);
                return;
              }
            }
            const base = new Date(d);
            if (startDate) {
              const ex = new Date(startDate);
              if (ex.toDateString() === d.toDateString()) {
                base.setHours(ex.getHours(), ex.getMinutes(), 0, 0);
              }
            }
            setTempPickDate(base);
            setStartPickStep('time');
          }}
          onCancel={() => setStartPickStep(null)}
          date={tempPickDate}
          minimumDate={job?.job_date ? new Date(job.job_date) : undefined}
          maximumDate={new Date()}
        />

        {/* ── Process Start — Step 2: Time ───────────────────────────── */}
        <DateTimePickerModal
          isVisible={startPickStep === 'time'}
          mode="time"
          display="spinner"
          is24Hour={true}
          onConfirm={t => {
            const combined = new Date(tempPickDate);
            combined.setHours(t.getHours(), t.getMinutes(), 0, 0);
            if (combined > new Date()) {
              Alert.alert('Invalid Time', 'Start time cannot be in the future.');
              setStartPickStep(null);
              return;
            }
            const iso = toLocalISO(combined);
            setStartDate(iso);
            setStartPickStep(null);
            if (endDate) {
              const endDt = new Date(endDate);
              if (endDt <= combined || endDt.toDateString() !== combined.toDateString()) {
                setEndDate('');
                setMachineTime('');
              } else {
                const diffMs = endDt.getTime() - combined.getTime();
                if (diffMs > 0) {
                  const diffSec = Math.floor(diffMs / 1000);
                  const HH = Math.floor(diffSec / 3600);
                  const MM = Math.floor((diffSec % 3600) / 60);
                  setMachineTime(`${HH}.${MM}`);
                }
              }
            }
            setEmpRows(prev => prev.map(r => ({
              ...r,
              start_time: '',
              end_time: '',
              working_hrs: 0,
              actual_hrs: 0,
            })));
          }}
          onCancel={() => setStartPickStep(null)}
          date={tempPickDate}
        />

        {/* ── Process End — Time (same day as start) ─────────────────── */}
        <DateTimePickerModal
          isVisible={endPickStep === 'time'}
          mode="time"
          display="spinner"
          is24Hour={true}
          onConfirm={t => {
            if (!startDate) { setEndPickStep(null); return; }
            const combined = new Date(startDate);
            combined.setHours(t.getHours(), t.getMinutes(), 0, 0);
            if (combined > new Date()) {
              Alert.alert('Invalid Time', 'Process end time cannot be in the future.');
              setEndPickStep(null);
              return;
            }
            if (combined <= new Date(startDate)) {
              Alert.alert('Invalid Time', 'Process end time must be after process start time.');
              setEndPickStep(null);
              return;
            }
            const iso = toLocalISO(combined);
            setEndDate(iso);
            setEndPickStep(null);
            const diffMs = combined.getTime() - new Date(startDate).getTime();
            if (diffMs > 0) {
              const diffSec = Math.floor(diffMs / 1000);
              const HH = Math.floor(diffSec / 3600);
              const MM = Math.floor((diffSec % 3600) / 60);
              setMachineTime(`${HH}.${MM}`);
            }
          }}
          onCancel={() => setEndPickStep(null)}
          date={tempPickDate}
        />

        {/* ── Pickers ───────────────────────────────────────────────────── */}
        <SimplePicker visible={activePicker === 'process'} title="Select Process" items={processPicker}
          onSelect={item => {
            const idx = processes.findIndex(p => p.process_level === item.id);
            if (idx > 0) {
              const prevLevel = processes[idx - 1].process_level;
              const prevMoved = movedQty[prevLevel] ?? 0;
              if (prevMoved <= 0) {
                Alert.alert(
                  'Process Order',
                  `Cannot select ${item.id}.\n\n"${prevLevel}" has no moved qty yet. Complete that process first.`,
                );
                setActivePicker(null);
                return;
              }
            }
            setSelProcess(processes.find(p => p.process_level === item.id)!);
            // Auto-select subinventory (production store) — triggers locator auto-load via useEffect
            if (subinvList.length > 0) {
              setSelSubinv(subinvList[0]);
            }
            setActivePicker(null);
          }}
          onClose={() => setActivePicker(null)} />

        <SimplePicker visible={activePicker === 'subinv'} title="Select Subinventory" items={subinvPicker}
          onSelect={item => { setSelSubinv(subinvList.find(s => s.subinventory_id === item.id)!); setActivePicker(null); }}
          onClose={() => setActivePicker(null)} />

        <SimplePicker visible={activePicker === 'locator'} title="Select Locator" items={locatorPicker}
          onSelect={item => { setSelLocator(locatorList.find(l => l.sublocator_id === item.id)!); setActivePicker(null); }}
          onClose={() => setActivePicker(null)} />

        <SimplePicker visible={activePicker === 'machine'} title="Select Machine" items={machinePicker}
          onSelect={item => { setSelMachine(machineList.find(m => m.machine_id === item.id)!); setActivePicker(null); }}
          onClose={() => setActivePicker(null)} />

        <SimplePicker visible={activePicker === 'calibEmp'} title="Calibration Checked By" items={calibEmpPicker}
          onSelect={item => { setSelCalibEmp(calibEmpList.find(e => e.employee_id === item.id)!); setActivePicker(null); }}
          onClose={() => setActivePicker(null)} />

        <SimplePicker visible={activePicker === 'empRow'} title="Select Employee" items={empPicker}
          onSelect={item => {
            if (activeEmpRowKey) updateEmpRow(activeEmpRowKey, 'employee_id', item.id as number);
            setActivePicker(null); setActiveEmpRowKey(null);
          }}
          onClose={() => { setActivePicker(null); setActiveEmpRowKey(null); }} />

        <SimplePicker visible={activePicker === 'activity'} title="Select Activity" items={activityPicker}
          onSelect={item => {
            if (activeActivityRowKey) updateEmpRow(activeActivityRowKey, 'activity_name', item.label);
            setActivePicker(null); setActiveActivityRowKey(null);
          }}
          onClose={() => { setActivePicker(null); setActiveActivityRowKey(null); }} />

        {/* ── Preview Modal ─────────────────────────────────────────────── */}
        <Modal visible={showPreview} animationType="fade" transparent onRequestClose={() => setShowPreview(false)}>
          <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', paddingHorizontal: 16}}>
            <View style={{backgroundColor: '#1e1b4b', borderRadius: 20, maxHeight: '85%' as any, padding: 16}}>
              <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 14}}>
                <Text semibold size={16} style={{color: '#F87171', flex: 1}}>Store Move Preview</Text>
                <Pressable onPress={() => setShowPreview(false)} style={smStyles.pickerClose}>
                  <Ionicons name="close" size={20} color="rgba(255,255,255,0.8)" />
                </Pressable>
              </View>
              <ScrollView showsVerticalScrollIndicator={false}>
                {[
                  ['Process Level', selProcess?.process_level ?? '\u2014'],
                  ['Process Name', selProcess?.process_name ?? '\u2014'],
                  ['Machine', selMachine?.machine_name ?? '\u2014'],
                  ['Machine Time', machineTime || '\u2014'],
                  ['Job Qty', String(job?.job_adjusted_qty ?? '\u2014')],
                  ['Move Qty', qty || '\u2014'],
                  ['Moved Qty', String(alreadyMovedQty)],
                  ['Prev Process Moved', String(prevProcessMovedQty())],
                  ['Process Start', startDate ? fmtDateTimeDisplay(startDate) : '\u2014'],
                  ['Process End', endDate ? fmtDateTimeDisplay(endDate) : '\u2014'],
                  ...(isFirstProcess && selCalibEmp
                    ? [['Calibration Checked By', `${selCalibEmp.first_name}`]]
                    : []),
                ].map(([label, value]) => (
                  <View key={label} style={{flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)'}}>
                    <Text size={12} style={{color: 'rgba(255,255,255,0.5)', flex: 1}}>{label}</Text>
                    <Text size={12} semibold style={{color: '#FFFFFF', flex: 1, textAlign: 'right'}}>{value}</Text>
                  </View>
                ))}

                <Text semibold size={13} style={{color: '#C4B5FD', marginTop: 16, marginBottom: 8}}>Employees</Text>
                {empRows.filter(r => r.employee_id > 0).map((r, i) => (
                  <View key={r.key} style={{backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: 10, marginBottom: 6}}>
                    <Text size={12} semibold style={{color: '#FFFFFF'}}>
                      #{i + 1} {getEmpName(r.employee_id)}
                    </Text>
                    <Text size={11} style={{color: 'rgba(255,255,255,0.6)', marginTop: 3}}>
                      Type: {r.type} | Activity: {r.activity_name || '\u2014'} | Qty: {r.emp_qty}
                    </Text>
                    <Text size={11} style={{color: 'rgba(255,255,255,0.6)', marginTop: 2}}>
                      {r.start_time ? fmtDateTimeDisplay(r.start_time) : '\u2014'} \u2192 {r.end_time ? fmtDateTimeDisplay(r.end_time) : '\u2014'} | Hrs: {r.working_hrs || '\u2014'}
                    </Text>
                  </View>
                ))}
                {empRows.filter(r => r.employee_id > 0).length === 0 && (
                  <Text size={12} style={{color: 'rgba(255,255,255,0.4)', textAlign: 'center', paddingVertical: 12}}>No employees added</Text>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </LinearGradient>
    </Modal>
  );
};

// ─── Main Screen ──────────────────────────────────────────────────────────────
const PackingJobCardStatus = () => {
  const {sizes} = useTheme();
  const navigation = useNavigation<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const [loading, setLoading]         = useState(false);
  const [refreshing, setRefreshing]   = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [jobs, setJobs]               = useState<MaterialJobCard[]>([]);
  const [page, setPage]               = useState(1);
  const [hasMore, setHasMore]         = useState(true);
  const [searchText, setSearchText]   = useState('');
  const momentumEnded                 = useRef(false);

  const [smJob, setSmJob]   = useState<MaterialJobCard | null>(null);
  const [showSM, setShowSM] = useState(false);

  const fetchJobs = useCallback(async (fetchPage = 1, append = false) => {
    if (!append) setLoading(true);
    try {
      const res: any = await MaterialService.getPackingJobCardStatus(fetchPage, searchText);
      const d = res?.data;
      if (d?.success) {
        const items: MaterialJobCard[] = d.data ?? [];
        setJobs(prev => (append ? [...prev, ...items] : items));
        const loaded = append ? (jobs.length + items.length) : items.length;
        setHasMore(loaded < (d.total ?? 0));
        setPage(fetchPage);
      }
    } catch { /* silent */ }
    finally { setLoading(false); setLoadingMore(false); setRefreshing(false); }
  }, [searchText]);

  useFocusEffect(useCallback(() => {
    setPage(1); setHasMore(true); fetchJobs(1, false);
  }, [fetchJobs]));

  const onRefresh = () => { setRefreshing(true); fetchJobs(1, false); };

  const onEndReached = () => {
    if (!momentumEnded.current || loadingMore || !hasMore) return;
    momentumEnded.current = false;
    setLoadingMore(true);
    fetchJobs(page + 1, true);
  };

  const renderJob = ({item}: {item: MaterialJobCard}) => {
    const statusCol = statusColorMap[item.job_status] ?? '#94A3B8';
    const entries: any[] = item.process_entries ?? [];
    return (
      <View style={pkgStyles.card}>
        {/* Card header row: job no + status */}
        <View style={pkgStyles.cardHeader}>
          <View style={pkgStyles.jobBadge}>
            <Text size={11} semibold style={{color: '#C4B5FD'}}>{item.job_no}</Text>
          </View>
          <View style={[pkgStyles.statusBadge, {backgroundColor: `${statusCol}22`, borderColor: `${statusCol}55`}]}>
            <Text size={10} semibold style={{color: statusCol}}>{item.job_status}</Text>
          </View>
        </View>

        <Text semibold size={14} style={{color: '#FFFFFF', marginTop: 4}} numberOfLines={1}>
          {item.concatenated_product}
        </Text>

        {/* Key fields row */}
        <View style={pkgStyles.metaRow}>
          <Ionicons name="calendar-outline" size={11} color="rgba(255,255,255,0.5)" />
          <Text size={11} style={{color: 'rgba(255,255,255,0.55)', marginLeft: 4, marginRight: 12}}>
            {fmtDate(item.job_date)}
          </Text>
          <Ionicons name="cube-outline" size={11} color="rgba(255,255,255,0.5)" />
          <Text size={11} style={{color: 'rgba(255,255,255,0.55)', marginLeft: 4, marginRight: 12}}>
            {item.product_code}
          </Text>
          <Ionicons name="layers-outline" size={11} color="rgba(255,255,255,0.5)" />
          <Text size={11} style={{color: 'rgba(255,255,255,0.55)', marginLeft: 4}}>
            Qty: {item.job_adjusted_qty}
          </Text>
          {(item as any).batch_no ? (
            <>
              <Ionicons name="barcode-outline" size={11} color="rgba(255,255,255,0.5)" style={{marginLeft: 8}} />
              <Text size={11} style={{color: 'rgba(255,255,255,0.55)', marginLeft: 4}}>
                {(item as any).batch_no}
              </Text>
            </>
          ) : null}
        </View>

        {/* Process entries summary */}
        {entries.length > 0 && (
          <View style={pkgStyles.entriesBlock}>
            {entries.map((e: any, i: number) => (
              <View key={i} style={pkgStyles.entryRow}>
                <Ionicons name="checkmark-circle" size={12} color="#34D399" style={{marginTop: 2}} />
                <View style={{flex: 1, marginLeft: 4}}>
                  <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>
                    {e.process_level}: {e.move_qty} — {fmtDate(e.process_date)}
                  </Text>
                  {e.employee_names ? (
                    <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 2}}>
                      <Ionicons name="person-outline" size={10} color="rgba(255,255,255,0.4)" />
                      <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginLeft: 3}}>
                        {e.employee_names}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Action buttons */}
        {item.store_move_status !== 1 && item.job_status !== 'QA SUBMITTED' && (
          <Pressable onPress={() => { setSmJob(item); setShowSM(true); }} style={pkgStyles.smBtn}>
            <Ionicons name="swap-horizontal-outline" size={16} color="#FFFFFF" />
            <Text size={13} semibold style={{color: '#FFFFFF', marginLeft: 6}}>Store Move</Text>
          </Pressable>
        )}
        {item.store_move_status === 1 && (
          <View style={pkgStyles.completedBadge}>
            <Ionicons name="checkmark-done-circle-outline" size={14} color="#10B981" />
            <Text size={12} style={{color: '#10B981', marginLeft: 4}}>All processes moved — ready for completion</Text>
          </View>
        )}
      </View>
    );
  };

  const renderEmpty = () => (
    <View style={pkgStyles.empty}>
      <Ionicons name="swap-horizontal-outline" size={48} color="rgba(255,255,255,0.2)" />
      <Text style={{color: 'rgba(255,255,255,0.4)', marginTop: 12}}>
        {loading ? 'Loading…' : 'No packing job cards pending'}
      </Text>
    </View>
  );

  return (
    <LinearGradient colors={['#4a1d96', '#1e3a8a', '#312e81']} style={{flex: 1}}>
      {/* Header */}
      <Block flex={0} row align="center" paddingHorizontal={sizes.padding}
        style={[pkgStyles.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
        <Pressable onPress={() => navigation.goBack()} style={pkgStyles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
        <View style={[pkgStyles.headerIcon, {backgroundColor: '#8B5CF6'}]}>
          <Ionicons name="swap-horizontal-outline" size={20} color="#FFFFFF" />
        </View>
        <Block flex={1} marginLeft={10}>
          <Text h5 semibold style={{color: '#FFFFFF'}}>Packing Job Status</Text>
          <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>Process-wise store move for packing</Text>
        </Block>
      </Block>

      {/* Search */}
      <View style={[pkgStyles.searchRow, {marginHorizontal: sizes.padding, marginTop: 12}]}>
        <Ionicons name="search" size={16} color="rgba(255,255,255,0.5)" style={{marginRight: 8}} />
        <TextInput
          value={searchText} onChangeText={setSearchText}
          onSubmitEditing={() => fetchJobs(1, false)}
          returnKeyType="search"
          placeholder="Search job no / product…"
          placeholderTextColor="rgba(255,255,255,0.4)"
          style={pkgStyles.searchInput}
        />
        {searchText.length > 0 && (
          <Pressable onPress={() => { setSearchText(''); fetchJobs(1, false); }}>
            <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.5)" />
          </Pressable>
        )}
      </View>

      <FlatList
        data={jobs}
        keyExtractor={item => String(item.w_jobs_hdr_id)}
        renderItem={renderJob}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={{
          paddingHorizontal: sizes.padding,
          paddingTop: 12,
          paddingBottom: bottomBarHeight + 24,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="rgba(255,255,255,0.5)" />
        }
        onEndReached={onEndReached}
        onEndReachedThreshold={0.3}
        onMomentumScrollBegin={() => { momentumEnded.current = true; }}
        ListFooterComponent={loadingMore ? <ActivityIndicator color="rgba(255,255,255,0.5)" style={{marginVertical: 12}} /> : null}
      />

      <StoreMoveForm
        visible={showSM}
        job={smJob}
        onClose={() => { setShowSM(false); setSmJob(null); }}
        onSuccess={() => fetchJobs(1, false)}
      />
    </LinearGradient>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const pkgStyles = {
  header: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center' as const, alignItems: 'center' as const, marginRight: 10,
  },
  headerIcon: {
    width: 40, height: 40, borderRadius: 12,
    justifyContent: 'center' as const, alignItems: 'center' as const,
  },
  searchRow: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 8, marginBottom: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  searchInput: {flex: 1, color: '#FFFFFF', fontSize: 14, padding: 0},
  card: {
    backgroundColor: 'rgba(255,255,255,0.10)', borderRadius: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
    padding: 14, marginBottom: 10,
  },
  cardHeader: {
    flexDirection: 'row' as const, justifyContent: 'space-between' as const,
    alignItems: 'center' as const, marginBottom: 2,
  },
  jobBadge: {
    backgroundColor: 'rgba(139,92,246,0.3)', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  statusBadge: {
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
    borderWidth: 1,
  },
  metaRow: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    marginTop: 6, flexWrap: 'wrap' as const,
  },
  entriesBlock: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 10,
    padding: 10, marginTop: 8,
  },
  entryRow: {
    flexDirection: 'row' as const, alignItems: 'flex-start' as const, marginBottom: 4,
  },
  smBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: '#7C3AED', borderRadius: 12,
    paddingVertical: 10, marginTop: 12,
  },
  completedBadge: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    backgroundColor: 'rgba(16,185,129,0.12)', borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: 1, borderColor: 'rgba(16,185,129,0.25)',
    marginTop: 10,
  },
  empty: {flex: 1, justifyContent: 'center' as const, alignItems: 'center' as const, paddingVertical: 60},
};

const smStyles = {
  formHeader: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    paddingHorizontal: 16, paddingBottom: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  formBackBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center' as const, alignItems: 'center' as const, marginRight: 12,
  },
  // Read-only info chips row
  infoRow: {
    flexDirection: 'row' as const, gap: 6, marginTop: 10, marginBottom: 4,
  },
  infoChip: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 8, paddingVertical: 6, alignItems: 'center' as const,
  },
  label: {
    color: 'rgba(255,255,255,0.6)', marginTop: 14, marginBottom: 5,
  },
  textInput: {
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
    color: '#FFFFFF', fontSize: 14, paddingHorizontal: 12, paddingVertical: 10,
  },
  selectBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12, paddingVertical: 10,
  },
  // DateTime picker trigger button (full row)
  dtPickerBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12, paddingVertical: 10,
  },
  // DateTime picker trigger button (small, inside employee row)
  dtPickerBtnSm: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 6, paddingVertical: 6,
  },
  sectionHeader: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    marginTop: 20, marginBottom: 10,
    paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  addEmpBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    backgroundColor: 'rgba(96,165,250,0.15)', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, borderColor: 'rgba(96,165,250,0.3)',
  },
  submitBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: '#7C3AED', borderRadius: 14,
    paddingVertical: 14, marginTop: 24,
  },
  // Employee row
  empRow: {
    backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    padding: 12, marginBottom: 8,
  },
  empRowHeader: {
    flexDirection: 'row' as const, alignItems: 'center' as const, marginBottom: 6,
  },
  empPickBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 6, flex: 1, marginRight: 6,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  empRemoveBtn: {
    width: 32, height: 32, borderRadius: 8,
    backgroundColor: 'rgba(248,113,113,0.1)', borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.25)',
    justifyContent: 'center' as const, alignItems: 'center' as const,
  },
  empTypeRow: {
    flexDirection: 'row' as const, alignItems: 'center' as const, marginBottom: 6,
  },
  typeBadge: {
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.07)', marginRight: 4,
  },
  typeBadgeActive: {
    backgroundColor: 'rgba(139,92,246,0.35)', borderColor: 'rgba(139,92,246,0.6)',
  },
  empSmInput: {
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    color: '#FFFFFF', fontSize: 12, paddingHorizontal: 8, paddingVertical: 6,
    textAlign: 'center' as const,
  },
  empTimesRow: {
    flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 4,
  },
  // Centered picker modal (replaces bottom-sheet)
  pickerOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center' as const,
    paddingHorizontal: 20,
  },
  pickerSheet: {
    backgroundColor: '#1e1b4b', borderRadius: 20,
    padding: 16, maxHeight: '75%' as any,
  },
  pickerHeader: {
    flexDirection: 'row' as const, alignItems: 'center' as const, marginBottom: 10,
  },
  pickerClose: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center' as const, alignItems: 'center' as const,
  },
  pickerSearch: {
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    color: '#FFFFFF', fontSize: 13, paddingHorizontal: 10, paddingVertical: 7,
    marginBottom: 8,
  },
  pickerItem: {
    paddingVertical: 11, paddingHorizontal: 4,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.07)',
  },
};

export default PackingJobCardStatus;
