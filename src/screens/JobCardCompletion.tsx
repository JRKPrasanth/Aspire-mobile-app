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
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import DateTimePickerModal from 'react-native-modal-datetime-picker';

import {Block, Text} from '../components';
import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import MaterialService, {
  Employee,
  Locator,
  Machine,
  MaterialJobCard,
  QaSubmitEmployee,
  QaSubmitLine,
  QaSubmitPayload,
  Subinventory,
} from '../services/MaterialService';
import PermissionService from '../services/permissionService';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmtDate = (d: string): string => {
  if (!d) return '—';
  try { return new Date(d).toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'}); }
  catch { return d; }
};
const fmtDT = (iso: string) => {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return `${d.toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'})} ${d.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit', hour12: false})}`;
  } catch { return iso; }
};
const toLocalISO = (d: Date): string => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:00`;
};
const localDateStr = (d: Date): string => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
};
const diffHours = (start: string, end: string): number => {
  try {
    const diff = (new Date(end).getTime() - new Date(start).getTime()) / 3600000;
    return Math.max(0, parseFloat(diff.toFixed(2)));
  } catch { return 0; }
};

// ─── SimplePicker ─────────────────────────────────────────────────────────────
interface PickerItem {id: number | string; label: string}
interface SimplePickerProps {
  visible: boolean; title: string; items: PickerItem[];
  onSelect: (item: PickerItem) => void; onClose: () => void;
}
const SimplePicker = ({visible, title, items, onSelect, onClose}: SimplePickerProps) => {
  const [q, setQ] = useState('');
  const filtered = q.trim() ? items.filter(i => i.label.toLowerCase().includes(q.toLowerCase())) : items;
  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={qaS.pickerOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={qaS.pickerSheet}>
          <View style={qaS.pickerHeader}>
            <Text semibold size={15} style={{color:'#FFF',flex:1}}>{title}</Text>
            <Pressable onPress={() => {setQ(''); onClose();}} style={qaS.pickerClose}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.8)" />
            </Pressable>
          </View>
          <TextInput value={q} onChangeText={setQ} placeholder="Search…"
            placeholderTextColor="rgba(255,255,255,0.4)" style={qaS.pickerSearch} autoFocus />
          <FlatList data={filtered} keyExtractor={i => String(i.id)}
            keyboardShouldPersistTaps="handled"
            renderItem={({item}) => (
              <Pressable onPress={() => {onSelect(item); setQ('');}} style={qaS.pickerItem}>
                <Text size={14} style={{color:'#FFF'}}>{item.label}</Text>
              </Pressable>
            )} style={{maxHeight:320}} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// ─── Employee Row ─────────────────────────────────────────────────────────────
type EmpRowData = {key: string; employee_id: number; empName: string;
  start_time: string; end_time: string; actual_hrs: number; working_hrs: number; emp_qty: string;};

interface EmpRowProps {
  row: EmpRowData;
  employees: Employee[];
  onPickEmp: () => void;
  onChange: (field: keyof EmpRowData, val: any) => void;
  onRemove: () => void;
  canRemove: boolean;
}
const EmpRow = ({row, onPickEmp, onChange, onRemove, canRemove}: EmpRowProps) => {
  const [dtMode, setDtMode] = useState<'start'|'end'|null>(null);
  return (
    <View style={qaS.empRow}>
      <View style={{flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginBottom:8}}>
        <Text size={12} semibold style={{color:'rgba(255,255,255,0.7)'}}>Employee</Text>
        {canRemove && (
          <Pressable onPress={onRemove} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color="#F87171" />
          </Pressable>
        )}
      </View>
      <Pressable onPress={onPickEmp} style={qaS.pickBtn}>
        <Text size={13} style={{color: row.empName ? '#FFF' : 'rgba(255,255,255,0.4)'}}>
          {row.empName || 'Select employee…'}
        </Text>
        <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.5)" />
      </Pressable>
      <View style={{flexDirection:'row', gap:8, marginTop:8}}>
        <Pressable onPress={() => setDtMode('start')} style={[qaS.pickBtn, {flex:1}]}>
          <Text size={12} style={{color: row.start_time ? '#FFF' : 'rgba(255,255,255,0.4)', flex:1}}>
            {row.start_time ? fmtDT(row.start_time) : 'Start time'}
          </Text>
          <Ionicons name="time-outline" size={14} color="rgba(255,255,255,0.5)" />
        </Pressable>
        <Pressable onPress={() => setDtMode('end')} style={[qaS.pickBtn, {flex:1}]}>
          <Text size={12} style={{color: row.end_time ? '#FFF' : 'rgba(255,255,255,0.4)', flex:1}}>
            {row.end_time ? fmtDT(row.end_time) : 'End time'}
          </Text>
          <Ionicons name="time-outline" size={14} color="rgba(255,255,255,0.5)" />
        </Pressable>
      </View>
      {row.working_hrs > 0 && (
        <Text size={11} style={{color:'rgba(255,255,255,0.5)', marginTop:4}}>
          Working hrs: {row.working_hrs.toFixed(2)}
        </Text>
      )}
      <View style={{flexDirection:'row', alignItems:'center', marginTop:8, gap:8}}>
        <Text size={12} style={{color:'rgba(255,255,255,0.6)'}}>Emp Qty:</Text>
        <TextInput value={row.emp_qty} onChangeText={v => onChange('emp_qty', v)}
          keyboardType="numeric" style={qaS.miniInput}
          placeholderTextColor="rgba(255,255,255,0.4)" placeholder="0" />
      </View>
      <DateTimePickerModal
        isVisible={dtMode !== null}
        mode="datetime"
        maximumDate={new Date()}
        onConfirm={date => {
          const iso = toLocalISO(date);
          if (dtMode === 'start') {
            onChange('start_time', iso);
            if (row.end_time && new Date(iso) >= new Date(row.end_time)) {
              onChange('end_time', ''); onChange('working_hrs', 0); onChange('actual_hrs', 0);
            }
          } else {
            if (row.start_time && date <= new Date(row.start_time)) {
              Alert.alert('Invalid Time', 'End time must be after start time.');
            } else {
              onChange('end_time', iso);
              const hrs = diffHours(row.start_time, iso);
              onChange('working_hrs', hrs); onChange('actual_hrs', hrs);
            }
          }
          setDtMode(null);
        }}
        onCancel={() => setDtMode(null)}
      />
    </View>
  );
};

// ─── Material Line Row ────────────────────────────────────────────────────────
interface LineRowProps {
  line: QaSubmitLine; idx: number;
  onChange: (idx: number, field: keyof QaSubmitLine, val: any) => void;
}
const LineRow = ({line, idx, onChange}: LineRowProps) => {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={qaS.lineCard}>
      <Pressable onPress={() => setExpanded(e => !e)} style={{flexDirection:'row', alignItems:'center'}}>
        <View style={{flex:1}}>
          <Text semibold size={13} style={{color:'#FFF'}} numberOfLines={1}>
            {line.concatenated_product || `Product #${line.product_id}`}
          </Text>
          <Text size={11} style={{color:'rgba(255,255,255,0.5)'}}>
            {line.product_code}  •  BOM Qty: {line.qty}  ({line.uom_code})
          </Text>
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color="rgba(255,255,255,0.5)" />
      </Pressable>
      {expanded && (
        <View style={{marginTop:10, gap:8}}>
          <View style={qaS.lineFieldRow}>
            <View style={{flex:1}}>
              <Text size={11} style={qaS.lineLabel}>Production Qty *</Text>
              <TextInput style={qaS.lineInput} value={String(line.production_qty)}
                onChangeText={v => onChange(idx, 'production_qty', parseFloat(v)||0)}
                keyboardType="numeric" placeholderTextColor="rgba(255,255,255,0.4)" />
            </View>
            <View style={{flex:1}}>
              <Text size={11} style={qaS.lineLabel}>Scrap Qty</Text>
              <TextInput style={qaS.lineInput} value={String(line.scrap_qty)}
                onChangeText={v => onChange(idx, 'scrap_qty', parseFloat(v)||0)}
                keyboardType="numeric" placeholderTextColor="rgba(255,255,255,0.4)" />
            </View>
          </View>
          <View style={qaS.lineFieldRow}>
            <View style={{flex:1}}>
              <Text size={11} style={qaS.lineLabel}>Return Qty</Text>
              <TextInput style={qaS.lineInput} value={String(line.return_qty)}
                onChangeText={v => onChange(idx, 'return_qty', parseFloat(v)||0)}
                keyboardType="numeric" placeholderTextColor="rgba(255,255,255,0.4)" />
            </View>
            <View style={{flex:1}}>
              <Text size={11} style={qaS.lineLabel}>Exceed Qty</Text>
              <TextInput style={qaS.lineInput} value={String(line.exceed_qty)}
                onChangeText={v => onChange(idx, 'exceed_qty', parseFloat(v)||0)}
                keyboardType="numeric" placeholderTextColor="rgba(255,255,255,0.4)" />
            </View>
          </View>
          <View>
            <Text size={11} style={qaS.lineLabel}>Batch Number</Text>
            <TextInput style={qaS.lineInput} value={line.batchnum}
              onChangeText={v => onChange(idx, 'batchnum', v)}
              placeholderTextColor="rgba(255,255,255,0.4)" placeholder="Batch no" />
          </View>
          <View>
            <Text size={11} style={qaS.lineLabel}>Comments</Text>
            <TextInput style={qaS.lineInput} value={line.comments}
              onChangeText={v => onChange(idx, 'comments', v)}
              placeholderTextColor="rgba(255,255,255,0.4)" placeholder="Optional" />
          </View>
        </View>
      )}
    </View>
  );
};

// ─── Main Screen ──────────────────────────────────────────────────────────────
const JobCardCompletion = () => {
  const {sizes} = useTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const initType: 'production' | 'packing' = route.params?.type ?? 'production';
  const lockTab = !!route.params?.lockTab;
  const [activeTab, setActiveTab] = useState<'production' | 'packing'>(initType);
  const [allowedTabs, setAllowedTabs] = useState<Array<'production' | 'packing'>>([initType]);

  const [loading, setLoading]         = useState(false);
  const [refreshing, setRefreshing]   = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [jobs, setJobs]               = useState<MaterialJobCard[]>([]);
  const [page, setPage]               = useState(1);
  const [hasMore, setHasMore]         = useState(true);
  const [total, setTotal]             = useState(0);
  const [searchText, setSearchText]   = useState('');
  const momentumEnded                 = useRef(false);

  // ── QA Form state ───────────────────────────────────────────────────────────
  const [qaJob, setQaJob]                 = useState<MaterialJobCard | null>(null);
  const [formLoading, setFormLoading]     = useState(false);
  const [submitting, setSubmitting]       = useState(false);

  // form field data loaded from API
  const [formEmployees,     setFormEmployees]     = useState<Employee[]>([]);
  const [formMachines,      setFormMachines]      = useState<Machine[]>([]);
  const [machinesLoading,   setMachinesLoading]   = useState(false);
  const [formSubinvs,       setFormSubinvs]       = useState<Subinventory[]>([]);
  const [formSublocators,   setFormSublocators]   = useState<Locator[]>([]);
  const [formQaStatuses,    setFormQaStatuses]    = useState<string[]>([]);

  // header fields
  const [qatrxDate,      setQatrxDate]      = useState(localDateStr(new Date()));
  const [productionQty,  setProductionQty]  = useState('');
  const [qualityCheck,   setQualityCheck]   = useState<'Yes'|'No'>('Yes');
  const [qaStatus,       setQaStatus]       = useState('');
  const [batchNo,        setBatchNo]        = useState('');
  const [mfgDate,        setMfgDate]        = useState('');
  const [expDate,        setExpDate]        = useState('');
  const [fromTime,       setFromTime]       = useState('');
  const [toTime,         setToTime]         = useState('');

  // machine
  const [machineId,    setMachineId]    = useState<number|null>(null);
  const [machineName,  setMachineName]  = useState('');
  const [machineHrs,   setMachineHrs]   = useState('');

  // store move (production only)
  const [moveToSub,   setMoveToSub]   = useState<'Yes'|'No'>('No');
  const [subinvId,    setSubinvId]    = useState<number|null>(null);
  const [subinvName,  setSubinvName]  = useState('');
  const [sublocId,    setSublocId]    = useState<number|null>(null);
  const [sublocName,  setSublocName]  = useState('');

  // employees
  const empKey = useRef(0);
  const [empRows, setEmpRows] = useState<EmpRowData[]>([]);

  // material lines
  const [formLines, setFormLines] = useState<QaSubmitLine[]>([]);

  // pickers / date pickers
  const [pickerVisible,   setPickerVisible]   = useState(false);
  const [pickerTitle,     setPickerTitle]     = useState('');
  const [pickerItems,     setPickerItems]     = useState<PickerItem[]>([]);
  const [pickerCallback,  setPickerCallback]  = useState<(item: PickerItem) => void>(() => () => {});

  const [dtVisible,   setDtVisible]   = useState(false);
  const [dtTarget,    setDtTarget]    = useState('');   // 'qatrx'|'from'|'to'|'empStart-key'|'empEnd-key' etc
  const [dtMode,      setDtMode]      = useState<'date'|'datetime'>('date');

  const openPicker = (title: string, items: PickerItem[], cb: (item: PickerItem) => void) => {
    setPickerTitle(title); setPickerItems(items);
    setPickerCallback(() => cb); setPickerVisible(true);
  };

  const openDt = (target: string, mode: 'date'|'datetime') => {
    setDtTarget(target); setDtMode(mode); setDtVisible(true);
  };

  // ── List fetching ────────────────────────────────────────────────────────────
  const fetchJobs = useCallback(async (fetchPage = 1, append = false, tabOverride = activeTab) => {
    if (!append) setLoading(true);
    try {
      const res: any = await MaterialService.getCompletionList(tabOverride, fetchPage, searchText);
      const d = res?.data;
      if (d?.success) {
        const items: MaterialJobCard[] = d.data ?? [];
        const apiTotal = d.total ?? 0;
        if (append) {
          const seen = new Set(jobs.map((j: MaterialJobCard) => j.w_jobs_hdr_id));
          const fresh = items.filter((i: MaterialJobCard) => !seen.has(i.w_jobs_hdr_id));
          setJobs(prev => [...prev, ...fresh]);
        } else {
          // Deduplicate by w_jobs_hdr_id (guards against leftJoin duplicates from DB)
          const seen = new Set<number>();
          const unique = items.filter(i => { if (seen.has(i.w_jobs_hdr_id)) return false; seen.add(i.w_jobs_hdr_id); return true; });
          setJobs(unique);
          setTotal(apiTotal);
        }
        const loaded = append ? (jobs.length + items.length) : items.length;
        setHasMore(loaded < apiTotal);
        setPage(fetchPage);
      }
    } catch { /* silent */ }
    finally { setLoading(false); setLoadingMore(false); setRefreshing(false); }
  }, [activeTab, jobs.length, searchText]);

  useFocusEffect(useCallback(() => {
    const loadScreen = async () => {
      await PermissionService.loadEmployeeAccess();

      const canAccessProduction = PermissionService.canAccessCompleteProd();
      const canAccessPacking = PermissionService.canAccessCompletePack();
      const permissionTabs: Array<'production' | 'packing'> = [];

      if (canAccessProduction) permissionTabs.push('production');
      if (canAccessPacking) permissionTabs.push('packing');

      let nextTabs = permissionTabs.length > 0 ? permissionTabs : [initType];
      if (lockTab) {
        nextTabs = nextTabs.includes(initType) ? [initType] : [nextTabs[0]];
      }

      const nextTab = nextTabs.includes(initType) ? initType : nextTabs[0];
      setAllowedTabs(nextTabs);
      setActiveTab(nextTab);
      setPage(1);
      setHasMore(true);
      setTotal(0);
      fetchJobs(1, false, nextTab);
    };

    loadScreen();
  }, [fetchJobs, initType, lockTab]));

  const onRefresh = () => { setRefreshing(true); fetchJobs(1, false); };
  const onEndReached = () => {
    if (!momentumEnded.current || loadingMore || !hasMore) return;
    momentumEnded.current = false; setLoadingMore(true); fetchJobs(page + 1, true);
  };

  // ── Open QA Form ─────────────────────────────────────────────────────────────
  const openQaForm = async (job: MaterialJobCard) => {
    setQaJob(job);
    setFormLoading(true);
    // reset all form fields
    setQatrxDate(localDateStr(new Date()));
    setProductionQty(String(job.job_adjusted_qty ?? ''));
    setQualityCheck('Yes'); setQaStatus(''); setBatchNo(job.batch_no ?? '');
    setMfgDate(''); setExpDate(''); setFromTime(''); setToTime('');
    setMachineId(null); setMachineName(''); setMachineHrs('');
    setMoveToSub('No'); setSubinvId(null); setSubinvName(''); setSublocId(null); setSublocName('');
    empKey.current = 0;
    setEmpRows([{key: String(empKey.current++), employee_id: 0, empName: '', start_time: '', end_time: '', actual_hrs: 0, working_hrs: 0, emp_qty: String(job.job_adjusted_qty ?? '')}]);
        setFormLines([]);
    // Reset form data arrays so stale data from a previous job is never shown
    setFormEmployees([]);
    setFormMachines([]);
    setMachinesLoading(false);
    setFormSubinvs([]);
    setFormSublocators([]);
    setFormQaStatuses([]);
    try {
      const res: any = await MaterialService.getCompletionFormData(job.w_jobs_hdr_id);
      const d = res?.data;
      if (d?.success) {
        const employees: Employee[] = d.employees ?? [];
        const subinventories: Subinventory[] = d.subinventories ?? [];
        const sublocators: Locator[] = d.sublocators ?? [];
        setFormEmployees(employees);
        setFormSubinvs(subinventories);
        setFormSublocators(sublocators);
        setFormQaStatuses(
          Array.isArray(d.qa_statuses) && d.qa_statuses.length > 0
            ? d.qa_statuses
            : ['APPROVED', 'REJECTED', 'PENDING', 'ON HOLD']
        );
        const rawLines: QaSubmitLine[] = (d.lines ?? []).map((l: any) => ({
          product_id:           l.product_id,
          uom_code_id:          l.uom_code_id,
          qty:                  parseFloat(l.qty ?? 0),
          issue_qty:            parseFloat(l.issue_qty ?? 0),
          production_qty:       parseFloat(l.production_qty ?? l.issue_qty ?? 0),
          scrap_qty:            parseFloat(l.scrap_qty ?? 0),
          return_qty:           parseFloat(l.return_qty ?? 0),
          exceed_qty:           parseFloat(l.exceed_qty ?? 0),
          batchnum:             l.batchnum ?? '',
          subinventoryid:       l.subinventoryid ?? '',
          locatorid:            l.locatorid ?? '',
          comments:             l.comments ?? '',
          product_code:         l.product_code,
          concatenated_product: l.concatenated_product,
          uom_code:             l.uom_code,
        }));
        setFormLines(rawLines);
        // Pre-fill job batch_no
        if (!job.batch_no) setBatchNo(d.job?.batch_no ?? '');
        // Pre-fill from existing QA if present
        if (d.existing_qa) {
          const qa = d.existing_qa;
          if (qa.qatrx_date)     setQatrxDate(qa.qatrx_date.substring(0, 10));
          if (qa.production_qty) setProductionQty(String(qa.production_qty));
          if (qa.quality_check)  setQualityCheck(qa.quality_check as 'Yes' | 'No');
          if (qa.qa_status)      setQaStatus(qa.qa_status);
          if (qa.batch_no)       setBatchNo(qa.batch_no);
          if (qa.manufacturer_date) {
            // DB stores YYYY-MM-DD; the text input expects MM/YYYY
            const mfgParsed = new Date(qa.manufacturer_date);
            if (!isNaN(mfgParsed.getTime())) {
              setMfgDate(`${String(mfgParsed.getMonth() + 1).padStart(2, '0')}/${mfgParsed.getFullYear()}`);
            } else {
              setMfgDate(qa.manufacturer_date);
            }
          }
          if (qa.product_expire_date) setExpDate(qa.product_expire_date.substring(0, 10));
          if (qa.from_time) setFromTime(qa.from_time);
          if (qa.to_time)   setToTime(qa.to_time);
          if (qa.moveto_subinventory) setMoveToSub(qa.moveto_subinventory as 'Yes' | 'No');
          // Restore subinventory + locator selections
          if (qa.subinventory_id) {
            const savedSubId = Number(qa.subinventory_id);
            setSubinvId(savedSubId);
            const sub = subinventories.find(s => s.subinventory_id === savedSubId);
            if (sub) setSubinvName(sub.subinventory_name);
            // Load locators for the saved subinventory
            try {
              const locRes: any = await MaterialService.getLocators(savedSubId);
              const loadedLocs: Locator[] = locRes?.data?.locators ?? [];
              setFormSublocators(loadedLocs);
              if (qa.sublocator_id) {
                const savedLocId = Number(qa.sublocator_id);
                setSublocId(savedLocId);
                const loc = loadedLocs.find(l => l.sublocator_id === savedLocId);
                if (loc) setSublocName(loc.locator_code);
              }
            } catch { /* locators are optional */ }
          } else if (qa.sublocator_id && sublocators.length > 0) {
            const savedLocId = Number(qa.sublocator_id);
            setSublocId(savedLocId);
            const loc = sublocators.find(l => l.sublocator_id === savedLocId);
            if (loc) setSublocName(loc.locator_code);
          }
          // Restore employee rows from comma-separated saved values
          const savedEmpIds = (qa.job_assigned_to ?? '')
            .split(',')
            .map((s: string) => parseInt(s.trim(), 10))
            .filter((n: number) => n > 0);
          if (savedEmpIds.length > 0) {
            const wHrsArr   = (qa.working_hrs ?? '').split(',');
            const startArr  = (qa.start_time  ?? '').split(',');
            const endArr    = (qa.end_time    ?? '').split(',');
            const empQtyArr = (qa.emp_qty     ?? '').split(',');
            const actualArr = (qa.actual_hrs  ?? '').split(',');
            const restoredRows: EmpRowData[] = savedEmpIds.map((eid: number, i: number) => {
              const emp = employees.find(e => e.employee_id === eid);
              return {
                key:         String(empKey.current++),
                employee_id: eid,
                empName:     emp ? emp.first_name : `Employee #${eid}`,
                start_time:  (startArr[i]  ?? '').trim(),
                end_time:    (endArr[i]    ?? '').trim(),
                actual_hrs:  parseFloat(actualArr[i] ?? '0') || 0,
                working_hrs: parseFloat(wHrsArr[i]   ?? '0') || 0,
                emp_qty:     (empQtyArr[i] ?? '').trim(),
              };
            });
            setEmpRows(restoredRows);
          }
        }
      } else {
        Alert.alert('Error', d?.message ?? 'Failed to load form data. Please try again.');
      }
    } catch {
      Alert.alert('Error', 'Could not load form data. Please check your connection and try again.');
    }
    finally { setFormLoading(false); }
  };

  const closeQaForm = () => setQaJob(null);

  // ── Submit QA ────────────────────────────────────────────────────────────────
  const doSubmitQa = async () => {
    if (!qaJob) return;
    if (!productionQty || parseFloat(productionQty) <= 0) {
      Alert.alert('Validation', 'Production Qty is required.'); return;
    }
    if (empRows.length === 0 || !empRows[0].employee_id) {
      Alert.alert('Validation', 'At least one employee is required.'); return;
    }

    const totalWH = empRows.reduce((s, r) => s + r.working_hrs, 0);

    const payload: QaSubmitPayload = {
      qatrx_date:        qatrxDate,
      production_qty:    parseFloat(productionQty),
      quality_check:     qualityCheck,
      qa_status:         qaStatus,
      batch_no:          batchNo,
      manufacturer_date: mfgDate,
      product_expire_date: expDate,
      from_time:         fromTime,
      to_time:           toTime,
      total_working_hrs: parseFloat(totalWH.toFixed(2)),
      machine_id:        machineId ?? undefined,
      machine_running_hrs: machineHrs ? parseFloat(machineHrs) : undefined,
      moveto_subinventory: moveToSub,
      subinventory_id:   moveToSub === 'Yes' ? (subinvId ?? undefined) : undefined,
      sublocator_id:     moveToSub === 'Yes' ? (sublocId ?? undefined) : undefined,
      employees: empRows.map(r => ({
        employee_id: r.employee_id,
        start_time:  r.start_time,
        end_time:    r.end_time,
        actual_hrs:  r.actual_hrs,
        working_hrs: r.working_hrs,
        emp_qty:     parseFloat(r.emp_qty) || 0,
      })),
      lines: formLines,
    };

    setSubmitting(true);
    try {
      const res: any = await MaterialService.submitQaCompletion(qaJob.w_jobs_hdr_id, payload);
      const d = res?.data;
      if (d?.success) {
        Alert.alert('Success', `QA submitted — Ref: ${d.reference_no}`);
        closeQaForm();
        fetchJobs(1, false);
      } else {
        Alert.alert('Error', d?.message ?? 'Failed to submit QA.');
      }
    } catch { Alert.alert('Error', 'Network error. Please try again.'); }
    finally { setSubmitting(false); }
  };

  // ── Employee helpers ──────────────────────────────────────────────────────────
  const addEmpRow = () => {
    setEmpRows(prev => [...prev, {
      key: String(empKey.current++), employee_id: 0, empName: '',
      start_time: '', end_time: '', actual_hrs: 0, working_hrs: 0, emp_qty: '',
    }]);
  };
  const removeEmpRow = (key: string) => setEmpRows(prev => prev.filter(r => r.key !== key));
  const updateEmpRow = (key: string, field: keyof EmpRowData, val: any) => {
    setEmpRows(prev => prev.map(r => r.key === key ? {...r, [field]: val} : r));
  };

  // ── Line helper ───────────────────────────────────────────────────────────────
  const updateLine = (idx: number, field: keyof QaSubmitLine, val: any) => {
    setFormLines(prev => prev.map((l, i) => i === idx ? {...l, [field]: val} : l));
  };

  // ── Date confirm ─────────────────────────────────────────────────────────────
  const handleDtConfirm = (date: Date) => {
    setDtVisible(false);
    const iso = toLocalISO(date);
    const ds  = localDateStr(date);
    if (dtTarget === 'qatrx')  { setQatrxDate(ds); }
    else if (dtTarget === 'exp')    { setExpDate(ds); }
    else if (dtTarget === 'from')   { setFromTime(iso); }
    else if (dtTarget === 'to')     { setToTime(iso); }
    // emp datetime handled inside EmpRow
  };

  // ── Card render ───────────────────────────────────────────────────────────────
  const renderJob = ({item}: {item: MaterialJobCard}) => {
    const alreadySubmitted = !!(item as any).qa_submitstage_trx_hdr_id;
    return (
      <View style={cmpStyles.card}>
        <View style={cmpStyles.cardHeader}>
          <View style={cmpStyles.jobBadge}>
            <Text size={11} semibold style={{color:'#C4B5FD'}}>{item.job_no}</Text>
          </View>
          <Text size={11} style={{color:'rgba(255,255,255,0.5)'}}>{fmtDate(item.job_date)}</Text>
        </View>
        <Text semibold size={14} style={{color:'#FFFFFF',marginTop:4}} numberOfLines={1}>
          {item.concatenated_product}
        </Text>
        <Text size={12} style={{color:'rgba(255,255,255,0.6)',marginTop:2}}>{item.product_code}</Text>
        <View style={cmpStyles.infoRow}>
          {item.plan_no ? (
            <Text size={11} style={{color:'rgba(255,255,255,0.5)'}}>Plan: {item.plan_no}</Text>
          ) : <View />}
          <View style={cmpStyles.qtyBadge}>
            <Text size={11} semibold style={{color:'#FCD34D'}}>Qty: {item.job_adjusted_qty}</Text>
          </View>
        </View>
        <View style={{flexDirection:'row', marginTop:6, gap:6, flexWrap:'wrap'}}>
          <View style={[cmpStyles.statusChip, {backgroundColor:'rgba(52,211,153,0.15)'}]}>
            <Text size={11} style={{color:'#34D399'}}>{item.job_status}</Text>
          </View>
          {alreadySubmitted && (
            <View style={[cmpStyles.statusChip, {backgroundColor:'rgba(96,165,250,0.15)'}]}>
              <Text size={11} style={{color:'#60A5FA'}}>QA: {(item as any).qa_status || 'Submitted'}</Text>
            </View>
          )}
        </View>
        <View style={cmpStyles.statusRow}>
          <Pressable onPress={() => openQaForm(item)} style={cmpStyles.closeBtn}>
            <Ionicons name="clipboard-outline" size={15} color="#FFFFFF" />
            <Text size={12} semibold style={{color:'#FFFFFF',marginLeft:4}}>
              {alreadySubmitted ? 'View / Edit QA' : 'QA Submit'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  };

  const renderEmpty = () => (
    <View style={cmpStyles.empty}>
      <Ionicons name="checkmark-done-circle-outline" size={48} color="rgba(255,255,255,0.2)" />
      <Text style={{color:'rgba(255,255,255,0.4)',marginTop:12}}>
        {loading ? 'Loading…' : 'No job cards ready for completion'}
      </Text>
    </View>
  );

  const isPacking = activeTab === 'packing';

  // ── QA Form Modal ─────────────────────────────────────────────────────────────
  const qaFormModal = (
    <Modal visible={!!qaJob} animationType="slide" onRequestClose={closeQaForm}>
      <LinearGradient colors={['#4a1d96','#1e3a8a','#312e81']} style={{flex:1}}>
        {/* Form Header */}
        <View style={[qaS.formHeader, {paddingTop: statusBarHeight + 10}]}>
          <Pressable onPress={closeQaForm} style={qaS.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFF" />
          </Pressable>
          <View style={{flex:1, marginLeft:10}}>
            <Text semibold size={15} style={{color:'#FFF'}}>Job Card Completion</Text>
            <Text size={11} style={{color:'rgba(255,255,255,0.6)'}}>{qaJob?.job_no} — {qaJob?.product_code}</Text>
          </View>
          <Pressable onPress={doSubmitQa} disabled={submitting}
            style={[qaS.submitHeaderBtn, submitting && {opacity:0.5}]}>
            {submitting
              ? <ActivityIndicator color="#FFF" size="small" />
              : <Text semibold size={13} style={{color:'#FFF'}}>Submit</Text>
            }
          </Pressable>
        </View>

        {formLoading ? (
          <View style={{flex:1,alignItems:'center',justifyContent:'center'}}>
            <ActivityIndicator color="#FFFFFF" size="large" />
            <Text style={{color:'rgba(255,255,255,0.6)',marginTop:12}}>Loading form data…</Text>
          </View>
        ) : (
          <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={{padding:16, paddingBottom: bottomBarHeight + 80}}
              keyboardShouldPersistTaps="handled">

              {/* ── Job Info chip ── */}
              <View style={qaS.infoChip}>
                <Ionicons name="information-circle-outline" size={16} color="#60A5FA" />
                <Text size={12} style={{color:'rgba(255,255,255,0.7)',marginLeft:6, flex:1}}>
                  Batch: {qaJob?.batch_no || '—'}  •  Job Qty: {qaJob?.job_adjusted_qty}
                </Text>
              </View>

              {/* ── Section: QA Details ── */}
              <Text semibold size={13} style={qaS.sectionTitle}>QA Details</Text>
              <View style={qaS.section}>
                {/* QA Date */}
                <View style={qaS.fieldRow}>
                  <Text size={12} style={qaS.label}>QA Date *</Text>
                  <Pressable onPress={() => openDt('qatrx','date')} style={qaS.dtBtn}>
                    <Text size={13} style={{color:'#FFF'}}>{qatrxDate || 'Select date…'}</Text>
                    <Ionicons name="calendar-outline" size={16} color="rgba(255,255,255,0.5)" />
                  </Pressable>
                </View>
                {/* Production Qty */}
                <View style={qaS.fieldRow}>
                  <Text size={12} style={qaS.label}>Production Qty *</Text>
                  <TextInput value={productionQty} onChangeText={setProductionQty}
                    keyboardType="numeric" style={qaS.input}
                    placeholderTextColor="rgba(255,255,255,0.4)" placeholder="0" />
                </View>
                {/* Quality Check */}
                <View style={qaS.fieldRow}>
                  <Text size={12} style={qaS.label}>Quality Check</Text>
                  <View style={{flexDirection:'row', gap:8}}>
                    {(['Yes','No'] as const).map(v => (
                      <Pressable key={v} onPress={() => setQualityCheck(v)}
                        style={[qaS.toggleBtn, qualityCheck===v && qaS.toggleActive]}>
                        <Text size={13} semibold={qualityCheck===v}
                          style={{color: qualityCheck===v ? '#FFF' : 'rgba(255,255,255,0.5)'}}>{v}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                {/* QA Status */}
                <View style={qaS.fieldRow}>
                  <Text size={12} style={qaS.label}>QA Status</Text>
                  <Pressable style={qaS.pickBtn} onPress={() =>
                    openPicker('QA Status', formQaStatuses.map(s => ({id:s, label:s})), item => {
                      setQaStatus(String(item.id)); setPickerVisible(false);
                    })}>
                    <Text size={13} style={{color: qaStatus ? '#FFF' : 'rgba(255,255,255,0.4)', flex:1}}>
                      {qaStatus || 'Select status…'}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.5)" />
                  </Pressable>
                </View>
                {/* Batch No */}
                <View style={qaS.fieldRow}>
                  <Text size={12} style={qaS.label}>Batch No</Text>
                  <TextInput value={batchNo} onChangeText={setBatchNo} style={qaS.input}
                    placeholderTextColor="rgba(255,255,255,0.4)" placeholder="Batch number" />
                </View>
                {/* Manufacturer Date */}
                <View style={qaS.fieldRow}>
                  <Text size={12} style={qaS.label}>Mfg Date (MM/YYYY)</Text>
                  <TextInput value={mfgDate} onChangeText={setMfgDate} style={qaS.input}
                    placeholderTextColor="rgba(255,255,255,0.4)" placeholder="e.g. 04/2025"
                    keyboardType="numbers-and-punctuation" maxLength={7} />
                </View>
                {/* Expire Date */}
                <View style={qaS.fieldRow}>
                  <Text size={12} style={qaS.label}>Expire Date</Text>
                  <Pressable onPress={() => openDt('exp','date')} style={qaS.dtBtn}>
                    <Text size={13} style={{color: expDate ? '#FFF' : 'rgba(255,255,255,0.4)'}}>
                      {expDate || 'Select date…'}
                    </Text>
                    <Ionicons name="calendar-outline" size={16} color="rgba(255,255,255,0.5)" />
                  </Pressable>
                </View>
                {/* From / To Time */}
                <View style={{flexDirection:'row', gap:8}}>
                  <View style={{flex:1}}>
                    <Text size={12} style={qaS.label}>From Time</Text>
                    <Pressable onPress={() => openDt('from','datetime')} style={qaS.dtBtn}>
                      <Text size={12} style={{color: fromTime ? '#FFF' : 'rgba(255,255,255,0.4)', flex:1}} numberOfLines={1}>
                        {fromTime ? fmtDT(fromTime) : 'Select…'}
                      </Text>
                      <Ionicons name="time-outline" size={14} color="rgba(255,255,255,0.5)" />
                    </Pressable>
                  </View>
                  <View style={{flex:1}}>
                    <Text size={12} style={qaS.label}>To Time</Text>
                    <Pressable onPress={() => openDt('to','datetime')} style={qaS.dtBtn}>
                      <Text size={12} style={{color: toTime ? '#FFF' : 'rgba(255,255,255,0.4)', flex:1}} numberOfLines={1}>
                        {toTime ? fmtDT(toTime) : 'Select…'}
                      </Text>
                      <Ionicons name="time-outline" size={14} color="rgba(255,255,255,0.5)" />
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* ── Section: Machine ── */}
              <Text semibold size={13} style={qaS.sectionTitle}>Machine</Text>
              <View style={qaS.section}>
                <Pressable style={qaS.pickBtn} onPress={async () => {
                  if (machinesLoading) return;
                  let list = formMachines;
                  if (list.length === 0 && qaJob) {
                    setMachinesLoading(true);
                    try {
                      const res: any = await MaterialService.getMachinesForProduct(qaJob.product_id);
                      const raw: any[] = res?.data?.data ?? [];
                      list = raw.map((m: any) => ({machine_id: m.machine_hdr_id ?? m.machine_id, machine_name: m.machine_name}));
                      setFormMachines(list);
                    } catch { /* ignore */ } finally { setMachinesLoading(false); }
                  }
                  openPicker('Select Machine', list.map(m => ({id: m.machine_id, label: m.machine_name})), item => {
                    setMachineId(Number(item.id)); setMachineName(String(item.label)); setPickerVisible(false);
                  });
                }}>
                  <Text size={13} style={{color: machineName ? '#FFF' : 'rgba(255,255,255,0.4)', flex:1}}>
                    {machinesLoading ? 'Loading machines�' : (machineName || 'Select machine (optional)�')}
                  </Text>
                  {machinesLoading
                    ? <ActivityIndicator size="small" color="rgba(255,255,255,0.5)" />
                    : <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.5)" />}
                </Pressable>
                {machineId && (
                  <View style={qaS.fieldRow}>
                    <Text size={12} style={qaS.label}>Running Hrs</Text>
                    <TextInput value={machineHrs} onChangeText={setMachineHrs}
                      keyboardType="numeric" style={qaS.input}
                      placeholderTextColor="rgba(255,255,255,0.4)" placeholder="0.00" />
                  </View>
                )}
              </View>

              {/* ── Section: Employees ── */}
              <View style={{flexDirection:'row', alignItems:'center', marginBottom:6}}>
                <Text semibold size={13} style={[qaS.sectionTitle, {flex:1, marginBottom:0}]}>Employees</Text>
                <Pressable onPress={addEmpRow} style={qaS.addBtn}>
                  <Ionicons name="add-circle-outline" size={16} color="#34D399" />
                  <Text size={12} style={{color:'#34D399', marginLeft:4}}>Add</Text>
                </Pressable>
              </View>
              <View style={qaS.section}>
                {empRows.map((row, idx) => (
                  <EmpRow
                    key={row.key}
                    row={row}
                    employees={formEmployees}
                    canRemove={empRows.length > 1}
                    onPickEmp={() =>
                      openPicker('Select Employee',
                        formEmployees.map(e => ({id: e.employee_id, label: e.first_name})),
                        item => {
                          updateEmpRow(row.key, 'employee_id', Number(item.id));
                          updateEmpRow(row.key, 'empName', String(item.label));
                          setPickerVisible(false);
                        }
                      )
                    }
                    onChange={(field, val) => updateEmpRow(row.key, field as keyof EmpRowData, val)}
                    onRemove={() => removeEmpRow(row.key)}
                  />
                ))}
              </View>

              {/* ── Section: Material Lines ── */}
              {formLines.length > 0 && (
                <>
                  <Text semibold size={13} style={qaS.sectionTitle}>
                    Material Lines ({formLines.length}) — tap to expand
                  </Text>
                  <View style={qaS.section}>
                    {formLines.map((line, idx) => (
                      <LineRow key={`${line.product_id}-${idx}`} line={line} idx={idx} onChange={updateLine} />
                    ))}
                  </View>
                </>
              )}

              {/* ── Section: Store Move (production only) ── */}
              {!isPacking && (
                <>
                  <Text semibold size={13} style={qaS.sectionTitle}>Store Move</Text>
                  <View style={qaS.section}>
                    <View style={qaS.fieldRow}>
                      <Text size={12} style={qaS.label}>Move to Subinventory</Text>
                      <View style={{flexDirection:'row', gap:8}}>
                        {(['Yes','No'] as const).map(v => (
                          <Pressable key={v} onPress={() => setMoveToSub(v)}
                            style={[qaS.toggleBtn, moveToSub===v && qaS.toggleActive]}>
                            <Text size={13} semibold={moveToSub===v}
                              style={{color: moveToSub===v ? '#FFF' : 'rgba(255,255,255,0.5)'}}>{v}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    {moveToSub === 'Yes' && (
                      <>
                        <Pressable style={qaS.pickBtn} onPress={() =>
                          openPicker('Subinventory', formSubinvs.map(s => ({id: s.subinventory_id, label: s.subinventory_name})), item => {
                            const newSubId = Number(item.id);
                            setSubinvId(newSubId); setSubinvName(String(item.label));
                            setSublocId(null); setSublocName('');
                            setFormSublocators([]); // clear while loading
                            setPickerVisible(false);
                            // Load locators for the selected subinventory
                            MaterialService.getLocators(newSubId)
                              .then((r: any) => setFormSublocators(r?.data?.locators ?? []))
                              .catch(() => setFormSublocators([]));
                          })}>
                          <Text size={13} style={{color: subinvName ? '#FFF' : 'rgba(255,255,255,0.4)', flex:1}}>
                            {subinvName || 'Select subinventory\u2026'}
                          </Text>
                          <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.5)" />
                        </Pressable>
                        {subinvId && (
                          <Pressable style={[qaS.pickBtn,{marginTop:8}]} onPress={() =>
                            openPicker('Locator', formSublocators.map(l => ({id: l.sublocator_id, label: l.locator_code})), item => {
                              setSublocId(Number(item.id)); setSublocName(String(item.label)); setPickerVisible(false);
                            })}>
                            <Text size={13} style={{color: sublocName ? '#FFF' : 'rgba(255,255,255,0.4)', flex:1}}>
                              {sublocName || 'Select locator (optional)…'}
                            </Text>
                            <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.5)" />
                          </Pressable>
                        )}
                      </>
                    )}
                  </View>
                </>
              )}

              {/* Submit button */}
              <Pressable onPress={doSubmitQa} disabled={submitting}
                style={[qaS.submitBtn, submitting && {opacity:0.5}]}>
                {submitting
                  ? <ActivityIndicator color="#FFF" size="small" />
                  : <>
                      <Ionicons name="checkmark-circle-outline" size={20} color="#FFF" />
                      <Text semibold size={15} style={{color:'#FFF', marginLeft:8}}>Submit QA</Text>
                    </>
                }
              </Pressable>

            </ScrollView>
          </KeyboardAvoidingView>
        )}

        {/* Shared pickers */}
        <SimplePicker
          visible={pickerVisible} title={pickerTitle} items={pickerItems}
          onSelect={pickerCallback} onClose={() => setPickerVisible(false)} />
        <DateTimePickerModal
          isVisible={dtVisible} mode={dtMode} maximumDate={new Date()}
          onConfirm={handleDtConfirm} onCancel={() => setDtVisible(false)} />
      </LinearGradient>
    </Modal>
  );

  // ── Main list render ──────────────────────────────────────────────────────────
  return (
    <LinearGradient colors={['#4a1d96','#1e3a8a','#312e81']} style={{flex:1}}>
      {/* Header */}
      <Block flex={0} row align="center" paddingHorizontal={sizes.padding}
        style={[cmpStyles.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
        <Pressable onPress={() => navigation.goBack()} style={cmpStyles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
        <View style={[cmpStyles.headerIcon, {backgroundColor: '#10B981'}]}>
          <Ionicons name="checkmark-done-circle-outline" size={20} color="#FFFFFF" />
        </View>
        <Block flex={1} marginLeft={10}>
          <Text h5 semibold style={{color:'#FFFFFF'}}>Job Card Completion</Text>
          <Text size={11} style={{color:'rgba(255,255,255,0.6)'}}>QA Submit for completed job cards</Text>
        </Block>
      </Block>

      {/* Tabs */}
      <View style={cmpStyles.tabRow}>
        {allowedTabs.map(t => (
          <Pressable key={t} onPress={() => { setActiveTab(t); setPage(1); setHasMore(true); setTotal(0); fetchJobs(1, false, t); }}
            style={[cmpStyles.tab, activeTab === t && cmpStyles.tabActive]}>
            <Text size={13} semibold={activeTab === t}
              style={{color: activeTab === t ? '#FFFFFF' : 'rgba(255,255,255,0.5)'}}>
              {t === 'production' ? 'Production' : 'Packing'}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Total bar */}
      {total > 0 && (
        <View style={cmpStyles.totalBar}>
          <Ionicons name="list-outline" size={14} color="rgba(255,255,255,0.6)" />
          <Text size={12} style={{color:'rgba(255,255,255,0.6)', marginLeft:6}}>
            {total} job card{total !== 1 ? 's' : ''} pending QA submission
          </Text>
        </View>
      )}

      {/* Search */}
      <View style={[cmpStyles.searchRow, {marginHorizontal: sizes.padding}]}>
        <Ionicons name="search" size={16} color="rgba(255,255,255,0.5)" style={{marginRight:8}} />
        <TextInput value={searchText} onChangeText={setSearchText}
          onSubmitEditing={() => fetchJobs(1, false)}
          returnKeyType="search" placeholder="Search job no / product…"
          placeholderTextColor="rgba(255,255,255,0.4)" style={cmpStyles.searchInput} />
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
          paddingHorizontal: sizes.padding, paddingTop: 12,
          paddingBottom: bottomBarHeight + 24, flexGrow: 1,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="rgba(255,255,255,0.5)" />}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.3}
        onMomentumScrollBegin={() => { momentumEnded.current = true; }}
        ListFooterComponent={loadingMore ? <ActivityIndicator color="rgba(255,255,255,0.5)" style={{marginVertical:12}} /> : null}
      />

      {qaFormModal}
    </LinearGradient>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const cmpStyles = {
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
  tabRow: {
    flexDirection: 'row' as const,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginHorizontal: 16, marginTop: 12, marginBottom: 4,
    borderRadius: 12, padding: 4,
  },
  tab: {flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' as const},
  tabActive: {backgroundColor: 'rgba(255,255,255,0.15)'},
  totalBar: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    marginHorizontal: 16, marginBottom: 6, marginTop: 2,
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
    flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const,
  },
  jobBadge: {
    backgroundColor: 'rgba(139,92,246,0.3)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
  },
  infoRow: {
    flexDirection: 'row' as const, justifyContent: 'space-between' as const,
    alignItems: 'center' as const, marginTop: 8,
  },
  qtyBadge: {
    backgroundColor: 'rgba(245,158,11,0.2)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
  },
  statusRow: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    justifyContent: 'flex-end' as const, marginTop: 10,
  },
  statusChip: {
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3,
  },
  closeBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    backgroundColor: '#059669', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7,
  },
  empty: {flex: 1, justifyContent: 'center' as const, alignItems: 'center' as const, paddingVertical: 60},
};

const qaS = {
  formHeader: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    paddingHorizontal: 16, paddingBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.15)',
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center' as const, alignItems: 'center' as const, marginRight: 10,
  },
  submitHeaderBtn: {
    backgroundColor: '#10B981', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8,
  },
  infoChip: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    backgroundColor: 'rgba(96,165,250,0.1)', borderRadius: 10, padding: 10,
    borderWidth: 1, borderColor: 'rgba(96,165,250,0.2)', marginBottom: 12,
  },
  sectionTitle: {color: 'rgba(255,255,255,0.9)', marginBottom: 8, marginTop: 12},
  section: {
    backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 14,
    padding: 12, gap: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginBottom: 4,
  },
  fieldRow: {gap: 4},
  label: {color: 'rgba(255,255,255,0.55)'},
  input: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    color: '#FFFFFF', fontSize: 13, paddingHorizontal: 12, paddingVertical: 8,
  },
  dtBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const,
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 12, paddingVertical: 8,
  },
  pickBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const,
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 12, paddingVertical: 10,
  },
  toggleBtn: {
    paddingHorizontal: 16, paddingVertical: 7, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  toggleActive: {backgroundColor: 'rgba(16,185,129,0.25)', borderColor: '#10B981'},
  addBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  empRow: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginBottom: 6,
  },
  miniInput: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    color: '#FFFFFF', fontSize: 13, paddingHorizontal: 10, paddingVertical: 6, minWidth: 70,
  },
  lineCard: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginBottom: 6,
  },
  lineFieldRow: {flexDirection: 'row' as const, gap: 8},
  lineLabel: {color: 'rgba(255,255,255,0.55)', marginBottom: 4},
  lineInput: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    color: '#FFFFFF', fontSize: 13, paddingHorizontal: 10, paddingVertical: 6,
  },
  submitBtn: {
    flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const,
    backgroundColor: '#059669', borderRadius: 14, paddingVertical: 14, marginTop: 16,
  },
  // Picker modal
  pickerOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center' as const, alignItems: 'center' as const, paddingHorizontal: 20,
  },
  pickerSheet: {
    backgroundColor: '#1e1b4b', borderRadius: 20, paddingTop: 16, paddingBottom: 8,
    width: '100%' as any, maxWidth: 440, maxHeight: '80%' as any,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  pickerHeader: {
    flexDirection: 'row' as const, alignItems: 'center' as const,
    paddingHorizontal: 16, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  pickerClose: {
    width: 32, height: 32, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center' as const, alignItems: 'center' as const,
  },
  pickerSearch: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 10, margin: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    color: '#FFFFFF', fontSize: 14, paddingHorizontal: 12, paddingVertical: 8,
  },
  pickerItem: {
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
  },
};

export default JobCardCompletion;
