import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';

import {Block, Text} from '../components';
import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import JobCardService, {
  ApprovedPlanItem,
  MachineItem,
  EmployeeItem,
  BomProductItem,
  PlanLineItem,
} from '../services/JobCardService';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const formatDate = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const displayDate = (d: Date): string =>
  d.toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});

const displayApiDate = (value?: string | null): string => {
  if (!value) return '—';
  const normalized = value.includes(' ') ? value.split(' ')[0] : value;
  const date = new Date(`${normalized}T00:00:00`);
  return Number.isNaN(date.getTime()) ? normalized : displayDate(date);
};

// ─── Centered Picker Modal ──────────────────────────────────────────────────
interface PickerItem {id: number | string; label: string}
interface SimplePickerProps {
  visible: boolean;
  title: string;
  items: PickerItem[];
  onSelect: (item: PickerItem) => void;
  onClose: () => void;
  multiSelect?: boolean;
  selectedIds?: (number | string)[];
  onMultiConfirm?: (ids: (number | string)[]) => void;
}

const SimplePicker = ({visible, title, items, onSelect, onClose, multiSelect, selectedIds, onMultiConfirm}: SimplePickerProps) => {
  const [q, setQ] = useState('');
  const [multiSel, setMultiSel] = useState<(number | string)[]>(selectedIds ?? []);

  React.useEffect(() => {
    if (visible) setMultiSel(selectedIds ?? []);
  }, [visible, selectedIds]);

  const filtered = q.trim() ? items.filter(i => i.label.toLowerCase().includes(q.toLowerCase())) : items;

  const toggleItem = (id: number | string) => {
    setMultiSel(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={pStyles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={pStyles.sheet}>
          <View style={pStyles.header}>
            <Text semibold size={15} style={{color: '#FFFFFF', flex: 1}}>{title}</Text>
            <Pressable onPress={() => { setQ(''); onClose(); }} style={pStyles.closeBtn}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.8)" />
            </Pressable>
          </View>
          <TextInput
            value={q} onChangeText={setQ}
            placeholder="Search…" placeholderTextColor="rgba(255,255,255,0.4)"
            style={pStyles.search}
            autoFocus
          />
          <FlatList
            data={filtered}
            keyExtractor={i => String(i.id)}
            keyboardShouldPersistTaps="handled"
            renderItem={({item}) => {
              const isSelected = multiSelect ? multiSel.includes(item.id) : false;
              return (
                <Pressable
                  onPress={() => {
                    if (multiSelect) {
                      toggleItem(item.id);
                    } else {
                      onSelect(item); setQ('');
                    }
                  }}
                  style={[pStyles.item, isSelected && {backgroundColor: 'rgba(139,92,246,0.3)'}]}>
                  {multiSelect && (
                    <Ionicons
                      name={isSelected ? 'checkbox' : 'square-outline'}
                      size={18} color={isSelected ? '#8B5CF6' : 'rgba(255,255,255,0.4)'}
                      style={{marginRight: 10}}
                    />
                  )}
                  <Text size={14} style={{color: '#FFFFFF', flex: 1}}>{item.label}</Text>
                </Pressable>
              );
            }}
            style={{maxHeight: 340}}
          />
          {multiSelect && (
            <Pressable
              onPress={() => { onMultiConfirm?.(multiSel); setQ(''); }}
              style={pStyles.confirmBtn}>
              <Text semibold size={14} style={{color: '#FFFFFF'}}>
                Confirm ({multiSel.length} selected)
              </Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const pStyles = StyleSheet.create({
  overlay: {flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20},
  sheet: {backgroundColor: '#1e1b4b', borderRadius: 20, width: '100%', maxWidth: 420, maxHeight: '80%', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', overflow: 'hidden'},
  header: {flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)'},
  closeBtn: {width: 32, height: 32, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center', alignItems: 'center'},
  search: {backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 10, marginHorizontal: 12, marginVertical: 8, paddingHorizontal: 12, paddingVertical: 8, color: '#FFFFFF', fontSize: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)'},
  item: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)'},
  confirmBtn: {backgroundColor: '#8B5CF6', margin: 12, paddingVertical: 12, borderRadius: 12, alignItems: 'center'},
});

// ─── Component ────────────────────────────────────────────────────────────────

const JobCardCreate = () => {
  const {colors, sizes} = useTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const preselectedPlan: ApprovedPlanItem | undefined = route.params?.plan;

  // ── Plan selection ─────────────────────────────────────────────────────────
  const [approvedPlans, setApprovedPlans] = useState<ApprovedPlanItem[]>([]);
  const [plansLoading, setPlansLoading]   = useState(false);
  const [planSearch, setPlanSearch]       = useState('');
  const [showPlanPicker, setShowPlanPicker] = useState(false);
  const [planType, setPlanType] = useState<'' | 'production' | 'packing'>('');
  const [planSort, setPlanSort] = useState('date_desc');
  const [selectedPlan, setSelectedPlan]   = useState<ApprovedPlanItem | null>(
    preselectedPlan ?? null,
  );

  // ── Form fields ────────────────────────────────────────────────────────────
  const [jobDate, setJobDate]               = useState<Date>(new Date());
  const [completionDate, setCompletionDate] = useState<Date>(() => {
    const d = new Date(); d.setDate(d.getDate() + 7); return d;
  });
  const [batchNo, setBatchNo]         = useState('');
  const [remarks, setRemarks]         = useState('');
  const [jobAdjustedQty, setJobAdjustedQty] = useState('');

  // ── Machine ────────────────────────────────────────────────────────────────
  const [machines, setMachines]             = useState<MachineItem[]>([]);
  const [selectedMachine, setSelectedMachine] = useState<MachineItem | null>(null);
  const [machineCapacity, setMachineCapacity] = useState('');
  const [hours, setHours]                   = useState('');
  const [machineAvailable, setMachineAvailable] = useState(true);
  const [showMachinePicker, setShowMachinePicker] = useState(false);

  // ── Employees ──────────────────────────────────────────────────────────────
  const [allEmployees, setAllEmployees]     = useState<EmployeeItem[]>([]);
  const [assignedEmployeeIds, setAssignedEmployeeIds] = useState<number[]>([]);
  const [showEmployeePicker, setShowEmployeePicker] = useState(false);

  // ── BOM Product ────────────────────────────────────────────────────────────
  const [bomProducts, setBomProducts]       = useState<BomProductItem[]>([]);
  const [selectedBom, setSelectedBom]       = useState<BomProductItem | null>(null);
  const [showBomPicker, setShowBomPicker]   = useState(false);

  // ── Date picker ────────────────────────────────────────────────────────────
  type DateField = 'job' | 'completion';
  const [activeDateField, setActiveDateField] = useState<DateField>('job');
  const [showDatePicker, setShowDatePicker]   = useState(false);

  // ── Save state ─────────────────────────────────────────────────────────────
  const [saving, setSaving]       = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // ── Plan lines (subordinate materials) ─────────────────────────────────────
  const [planLines, setPlanLines] = useState<PlanLineItem[]>([]);
  const [planLinesLoading, setPlanLinesLoading] = useState(false);
  const [materialLinesExpanded, setMaterialLinesExpanded] = useState(false);

  const isPacking = selectedPlan?.group_name === 'FINISHED GOODS';

  // ── Load approved plans ────────────────────────────────────────────────────
  const loadApprovedPlans = useCallback(async (search = '', type: '' | 'production' | 'packing' = '', sort = 'date_desc') => {
    setPlansLoading(true);
    try {
      const res: any = await JobCardService.getApprovedPlans(type, search, sort);
      if (res?.data?.success) setApprovedPlans(res.data.data ?? []);
    } catch { /* silent */ }
    finally { setPlansLoading(false); }
  }, []);

  useEffect(() => {
    if (!preselectedPlan) loadApprovedPlans('', planType, planSort);
  }, [loadApprovedPlans, preselectedPlan, planType, planSort]);

  // ── On plan selected: load machines, employees, bom products ───────────────
  useEffect(() => {
    if (!selectedPlan) return;
    const productId = selectedPlan.product_id ?? 0;
    const planId = selectedPlan.productionplan_hdr_id;
    const type = isPacking ? 'packing' : 'production';

    // Reset dependent selections before loading fresh plan-specific data.
    setSelectedMachine(null);
    setMachineCapacity('');
    setHours('');
    setAssignedEmployeeIds([]);
    setSelectedBom(null);
    setMachineAvailable(true);
    setPlanLines([]);
    setMaterialLinesExpanded(false);

    // Set initial qty from plan
    setJobAdjustedQty(String(selectedPlan.production_qty ?? ''));
    setBatchNo(selectedPlan.batch_no ?? '');

    // Load machines for product
    JobCardService.getMachines(productId).then((res: any) => {
      if (res?.data?.success) setMachines(res.data.data ?? []);
    }).catch(() => {});

    // Load employees
    JobCardService.getEmployees(type).then((res: any) => {
      if (res?.data?.success) setAllEmployees(res.data.data ?? []);
    }).catch(() => {});

    // Load BOM products
    JobCardService.getBomProducts(planId, productId).then((res: any) => {
      if (res?.data?.success) setBomProducts(res.data.data ?? []);
    }).catch(() => {});

    // Load plan lines (subordinate material lines)
    setPlanLinesLoading(true);
    JobCardService.getPlanLines(planId).then((res: any) => {
      if (res?.data?.success) setPlanLines(res.data.data ?? []);
    }).catch(() => {}).finally(() => setPlanLinesLoading(false));
  }, [selectedPlan]);

  // ── Machine change → auto-fill capacity, assigned employees, hours ────────
  const handleMachineSelect = async (machine: MachineItem) => {
    if (!completionDate) {
      Alert.alert('Warning', 'Please select job completion date first.');
      return;
    }

    setSelectedMachine(machine);
    setShowMachinePicker(false);
    const productId = (selectedPlan as any)?.product_id ?? 0;

    try {
      // Get machine details (capacity + assigned employees)
      const detailRes: any = await JobCardService.getMachineDetails(machine.machine_hdr_id, productId);
      if (detailRes?.data?.success) {
        const cap = detailRes.data.machine_capacity ?? 0;
        setMachineCapacity(String(cap));

        // Auto-assign employees from machine
        const empList: EmployeeItem[] = detailRes.data.assigned_employees ?? [];
        setAssignedEmployeeIds(empList.map(e => e.employee_id));
      }

      // Get auto-calculated hours
      const qty = parseFloat(jobAdjustedQty) || 0;
      if (qty > 0) {
        const hourRes: any = await JobCardService.getMachineHours(machine.machine_hdr_id, productId, qty);
        if (hourRes?.data?.success) {
          setHours(String(hourRes.data.hours ?? 0));
        }
      }

      // Check PM / breakdown availability
      const pmRes: any = await JobCardService.getMachinePmStatus(machine.machine_hdr_id, formatDate(completionDate));
      if (pmRes?.data?.success) {
        setMachineAvailable(pmRes.data.available);
        if (!pmRes.data.available) {
          Alert.alert('Machine Not Available', 'This machine has pending PM or breakdown issues.');
        }
      }
    } catch { /* silent */ }
  };

  // ── Adjusted qty change → recalculate hours ───────────────────────────────
  const handleAdjustedQtyChange = async (val: string) => {
    setJobAdjustedQty(val);
    const qty = parseFloat(val) || 0;
    const cap = parseFloat(machineCapacity) || 0;

    if (qty > cap && cap > 0) {
      Alert.alert('Validation', 'Job adjusted qty should not exceed machine capacity.');
      setJobAdjustedQty('');
      return;
    }

    if (selectedMachine && qty > 0) {
      const productId = (selectedPlan as any)?.product_id ?? 0;
      try {
        const res: any = await JobCardService.getMachineHours(selectedMachine.machine_hdr_id, productId, qty);
        if (res?.data?.success) {
          const h = res.data.hours ?? 0;
          setHours(h > 0 ? String(h) : '');
        }
      } catch { /* silent */ }
    }
  };

  // ── Date picker ────────────────────────────────────────────────────────────
  const openDatePicker = (field: DateField) => {
    setActiveDateField(field);
    setShowDatePicker(true);
  };
  const handleDateChange = (_: any, date?: Date) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (!date) return;
    if (activeDateField === 'job') setJobDate(date);
    else setCompletionDate(date);
  };
  const getActiveDate = (): Date => activeDateField === 'job' ? jobDate : completionDate;

  // ── BOM product change → auto-fill batch no ───────────────────────────────
  const handleBomSelect = (bom: BomProductItem) => {
    setSelectedBom(bom);
    setShowBomPicker(false);
    if (bom.batch_number) {
      setBatchNo(bom.batch_number);
    }
  };

  // ── Validate & Save ───────────────────────────────────────────────────────
  const validateForm = (): boolean => {
    if (!selectedPlan) {
      Alert.alert('Validation', 'Please select an approved production plan.');
      return false;
    }
    if (!completionDate) {
      Alert.alert('Validation', 'Please select job completion date.');
      return false;
    }
    if (!selectedMachine) {
      Alert.alert('Validation', 'Please select a machine.');
      return false;
    }
    if (!machineAvailable) {
      Alert.alert('Validation', 'Selected machine is not available.');
      return false;
    }
    const qty = parseFloat(jobAdjustedQty);
    if (!qty || qty <= 0) {
      Alert.alert('Validation', 'Please enter a valid job adjusted qty.');
      return false;
    }
    if (assignedEmployeeIds.length === 0) {
      Alert.alert('Validation', 'Please assign at least one employee.');
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    setShowConfirm(false);
    if (!validateForm()) return;

    setSaving(true);
    try {
      const res: any = await JobCardService.createJobCard({
        productionplan_hdr_id: selectedPlan!.productionplan_hdr_id,
        job_date:              formatDate(jobDate),
        job_completion_date:   formatDate(completionDate),
        job_adjusted_qty:      parseFloat(jobAdjustedQty),
        machine_hdr_id:        selectedMachine!.machine_hdr_id,
        machine_capacity:      parseFloat(machineCapacity) || 0,
        hour:                  parseFloat(hours) || 0,
        job_assigned_to:       assignedEmployeeIds.join(','),
        batch_no:              batchNo,
        remarks:               remarks.trim(),
        bom_product_id:        selectedBom ? String(selectedBom.product_id) : '',
        bom_process:           '',
        kitpack_no:            '',
      });

      if (res?.data?.success) {
        Alert.alert(
          'Success',
          `Job card created!\n\nJob No: ${res.data.job_no}\nType: ${res.data.job_process}`,
          [{text: 'OK', onPress: () => navigation.goBack()}],
        );
      } else {
        Alert.alert('Error', res?.data?.message ?? 'Failed to create job card.');
      }
    } catch {
      Alert.alert('Error', 'Could not create job card.');
    } finally {
      setSaving(false);
    }
  };

  // ── Derived ────────────────────────────────────────────────────────────────
  const assignedNames = assignedEmployeeIds
    .map(id => allEmployees.find(e => e.employee_id === id))
    .filter(Boolean)
    .map(e => `${e!.employee_number}-${e!.first_name}`)
    .join(', ');

  // ── Render helpers ─────────────────────────────────────────────────────────
  const renderField = (label: string, value: string, icon: string, editable = false, onChangeText?: (t: string) => void, keyboardType: any = 'default') => (
    <View style={s.fieldWrap}>
      <Text size={11} style={s.fieldLabel}>{label}</Text>
      <View style={s.fieldRow}>
        <Ionicons name={icon as any} size={15} color="rgba(255,255,255,0.4)" style={{marginRight: 8}} />
        {editable ? (
          <TextInput
            value={value}
            onChangeText={onChangeText}
            style={s.fieldInput}
            placeholderTextColor="rgba(255,255,255,0.3)"
            keyboardType={keyboardType}
          />
        ) : (
          <Text size={13} style={{color: '#FFFFFF', flex: 1}}>{value || '—'}</Text>
        )}
      </View>
    </View>
  );

  const renderPickerField = (label: string, value: string, icon: string, onPress: () => void, required = false) => (
    <View style={s.fieldWrap}>
      <Text size={11} style={s.fieldLabel}>
        {required && <Text size={11} style={{color: '#F87171'}}>* </Text>}{label}
      </Text>
      <Pressable onPress={onPress} style={s.fieldRow}>
        <Ionicons name={icon as any} size={15} color="rgba(255,255,255,0.4)" style={{marginRight: 8}} />
        <Text size={13} style={{color: value ? '#FFFFFF' : 'rgba(255,255,255,0.3)', flex: 1}} numberOfLines={1}>
          {value || `Select ${label.toLowerCase()}…`}
        </Text>
        <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.4)" />
      </Pressable>
    </View>
  );

  const renderDateField = (label: string, date: Date, field: DateField, required = false) => (
    <View style={s.fieldWrap}>
      <Text size={11} style={s.fieldLabel}>
        {required && <Text size={11} style={{color: '#F87171'}}>* </Text>}{label}
      </Text>
      <Pressable onPress={() => openDatePicker(field)} style={s.fieldRow}>
        <Ionicons name="calendar-outline" size={15} color="rgba(255,255,255,0.4)" style={{marginRight: 8}} />
        <Text size={13} style={{color: '#FFFFFF', flex: 1}}>{displayDate(date)}</Text>
        <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.3)" />
      </Pressable>
    </View>
  );

  // ── Plan picker modal ──────────────────────────────────────────────────────
  const renderPlanPicker = () => (
    <Modal
      visible={showPlanPicker}
      animationType="slide"
      transparent
      onRequestClose={() => setShowPlanPicker(false)}>
      <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.6)'}}>
        <View style={{flex: 1, marginTop: statusBarHeight + 60, backgroundColor: '#1e1b4b', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden'}}>
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)'}}>
            <Text semibold size={16} style={{color: '#FFFFFF'}}>Select Approved Plan</Text>
            <Pressable onPress={() => setShowPlanPicker(false)} style={{width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center', alignItems: 'center'}}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.8)" />
            </Pressable>
          </View>
          <View style={{flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 10, marginHorizontal: 12, marginVertical: 8, paddingHorizontal: 12}}>
            <Ionicons name="search" size={16} color="rgba(255,255,255,0.4)" />
            <TextInput
              placeholder="Search plan no, product name, batch no..."
              value={planSearch}
              onChangeText={text => { setPlanSearch(text); loadApprovedPlans(text, planType, planSort); }}
              style={{flex: 1, paddingVertical: 10, paddingHorizontal: 8, fontSize: 14, color: '#FFFFFF'}}
              placeholderTextColor="rgba(255,255,255,0.4)"
            />
            {planSearch.length > 0 && (
              <Pressable onPress={() => { setPlanSearch(''); loadApprovedPlans('', planType, planSort); }}>
                <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.4)" />
              </Pressable>
            )}
          </View>
          {/* Type filter tabs: ALL | Production | Packing */}
          <View style={{flexDirection: 'row', marginHorizontal: 12, marginBottom: 8, gap: 6}}>
            {(['', 'production', 'packing'] as const).map(t => {
              const label = t === '' ? 'ALL' : t === 'production' ? 'Production' : 'Packing';
              const active = planType === t;
              const clr = t === 'packing' ? '#F59E0B' : '#8B5CF6';
              return (
                <Pressable
                  key={t}
                  onPress={() => {
                    setPlanType(t);
                    setPlanSearch('');
                    loadApprovedPlans('', t, planSort);
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 7,
                    borderRadius: 8,
                    alignItems: 'center',
                    backgroundColor: active ? `${clr}30` : 'rgba(255,255,255,0.05)',
                    borderWidth: 1,
                    borderColor: active ? clr : 'rgba(255,255,255,0.1)',
                  }}>
                  <Text size={12} semibold style={{color: active ? clr : 'rgba(255,255,255,0.5)'}}>{label}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* Sort row */}
          <View style={{flexDirection: 'row', alignItems: 'center', marginHorizontal: 12, marginBottom: 8, gap: 6}}>
            <Ionicons name="swap-vertical" size={13} color="rgba(255,255,255,0.4)" />
            <Text size={10} style={{color: 'rgba(255,255,255,0.4)', marginRight: 4}}>Sort:</Text>
            {([
              {key: 'date_desc', label: 'Date ↓'},
              {key: 'date_asc',  label: 'Date ↑'},
              {key: 'plan_no_asc', label: 'Plan ↑'},
              {key: 'plan_no_desc', label: 'Plan ↓'},
              {key: 'wo_asc',   label: 'WO ↑'},
              {key: 'wo_desc',  label: 'WO ↓'},
            ] as const).map(opt => (
              <Pressable
                key={opt.key}
                onPress={() => {
                  setPlanSort(opt.key);
                  loadApprovedPlans(planSearch, planType, opt.key);
                }}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 6,
                  backgroundColor: planSort === opt.key ? 'rgba(139,92,246,0.3)' : 'rgba(255,255,255,0.05)',
                  borderWidth: 1,
                  borderColor: planSort === opt.key ? '#8B5CF6' : 'rgba(255,255,255,0.1)',
                }}>
                <Text size={10} semibold style={{color: planSort === opt.key ? '#C4B5FD' : 'rgba(255,255,255,0.4)'}}>{opt.label}</Text>
              </Pressable>
            ))}
          </View>

          {plansLoading ? (
            <View style={{flex: 1, justifyContent: 'center', alignItems: 'center'}}>
              <ActivityIndicator size="large" color="#8B5CF6" />
            </View>
          ) : (
            <FlatList
              data={approvedPlans}
              keyExtractor={item => String(item.productionplan_hdr_id)}
              contentContainerStyle={{padding: 12}}
              ListEmptyComponent={
                <View style={{alignItems: 'center', padding: 20}}>
                  <Text style={{color: 'rgba(255,255,255,0.4)'}}>No approved plans available.</Text>
                </View>
              }
              renderItem={({item}) => {
                const isFG = item.group_name === 'FINISHED GOODS';
                const planClr = isFG ? '#F59E0B' : '#8B5CF6';
                return (
                  <Pressable onPress={() => { setSelectedPlan(item); setShowPlanPicker(false); }}>
                    <View style={{backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 14, marginBottom: 8, borderLeftWidth: 3, borderLeftColor: planClr}}>
                      <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                        <Text semibold size={13} style={{color: '#FFFFFF'}}>{item.plan_no}</Text>
                        <View style={{backgroundColor: `${planClr}25`, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6}}>
                          <Text size={9} semibold style={{color: planClr}}>{isFG ? 'PACKING' : 'PRODUCTION'}</Text>
                        </View>
                      </View>
                      <Text size={11} style={{color: 'rgba(255,255,255,0.5)', marginTop: 4}} numberOfLines={2}>{item.concatenated_product}</Text>
                      <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 6}}>
                        <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>WO: <Text semibold size={11} style={{color: 'rgba(255,255,255,0.7)'}}>{item.reference_no || '—'}</Text></Text>
                        <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>Qty: <Text semibold size={11} style={{color: 'rgba(255,255,255,0.7)'}}>{item.production_qty} {item.uom_code}</Text></Text>
                      </View>
                      <Text size={11} style={{color: 'rgba(255,255,255,0.5)', marginTop: 4}}>
                        Start: <Text semibold size={11} style={{color: 'rgba(255,255,255,0.7)'}}>{displayApiDate(item.start_date)}</Text>
                      </Text>
                      {(item.job_card_status ?? 0) === 1 && (
                        <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 4}}>
                          <Ionicons name="checkmark-circle" size={12} color="#10B981" style={{marginRight: 4}} />
                          <Text size={10} style={{color: '#10B981'}}>Job card already created</Text>
                        </View>
                      )}
                    </View>
                  </Pressable>
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
  );

  // ── Confirmation modal ─────────────────────────────────────────────────────
  const renderConfirmModal = () => (
    <Modal visible={showConfirm} animationType="fade" transparent onRequestClose={() => setShowConfirm(false)}>
      <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24}}>
        <View style={{backgroundColor: '#1e1b4b', borderRadius: 20, padding: 24, width: '100%', maxWidth: 400, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)'}}>
          <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 16}}>
            <View style={{width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(139,92,246,0.15)', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(139,92,246,0.3)', marginRight: 12}}>
              <Ionicons name="document-text" size={22} color="#8B5CF6" />
            </View>
            <View style={{flex: 1}}>
              <Text semibold size={16} style={{color: '#FFFFFF'}}>Save Confirmation</Text>
            </View>
          </View>
          <Text size={14} style={{color: 'rgba(255,255,255,0.7)', textAlign: 'center', marginBottom: 20}}>
            After submit, you <Text semibold style={{color: '#F87171'}}>cannot change Job Qty</Text>.{'\n\n'}Do you want to save?
          </Text>
          <View style={{flexDirection: 'row', gap: 10}}>
            <Pressable onPress={() => setShowConfirm(false)} style={{flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)'}}>
              <Text semibold size={14} style={{color: 'rgba(255,255,255,0.7)'}}>Cancel</Text>
            </Pressable>
            <Pressable onPress={handleSave} style={{flex: 2, paddingVertical: 12, borderRadius: 12, backgroundColor: '#8B5CF6', alignItems: 'center'}}>
              <Text semibold size={14} style={{color: '#FFFFFF'}}>Confirm</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );

  // ── Main render ────────────────────────────────────────────────────────────
  const planColor = isPacking ? '#F59E0B' : '#8B5CF6';

  return (
    <LinearGradient colors={['#4a1d96', '#1e3a8a', '#312e81']} style={{flex: 1}}>
      {/* Header */}
      <View style={[s.header, {paddingTop: statusBarHeight + 10, paddingBottom: 10}]}>
        <Pressable onPress={() => navigation.goBack()} style={s.headerBack}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <View style={{flex: 1, marginLeft: 10}}>
          <Text semibold size={17} style={{color: '#FFFFFF'}}>Create Job Card</Text>
          <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>From approved production plan</Text>
        </View>
        {selectedPlan && (
          <View style={{backgroundColor: `${planColor}25`, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8}}>
            <Text size={10} semibold style={{color: planColor}}>{isPacking ? 'PACKING' : 'PRODUCTION'}</Text>
          </View>
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{paddingHorizontal: 16, paddingTop: 12, paddingBottom: bottomBarHeight + 24}}>

        {/* STEP 1 — Select Plan */}
        <View style={s.section}>
          <Text size={11} semibold style={{color: '#8B5CF6', marginBottom: 8}}>STEP 1 — SELECT APPROVED PLAN</Text>
          <Pressable onPress={() => setShowPlanPicker(true)} style={s.planSelector}>
            {selectedPlan ? (
              <View style={{flex: 1}}>
                <Text semibold size={13} style={{color: '#FFFFFF'}}>{selectedPlan.plan_no}</Text>
                <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}} numberOfLines={1}>{selectedPlan.concatenated_product}</Text>
                <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>
                  WO: {selectedPlan.reference_no || '—'} · Qty: {selectedPlan.production_qty} {selectedPlan.uom_code}
                </Text>
                <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>
                  Start Date: {displayApiDate(selectedPlan.start_date)}
                </Text>
              </View>
            ) : (
              <Text size={13} style={{color: 'rgba(255,255,255,0.3)', flex: 1}}>Tap to choose an approved plan…</Text>
            )}
            <Ionicons name="chevron-down" size={18} color="rgba(255,255,255,0.4)" style={{marginLeft: 8}} />
          </Pressable>
        </View>

        {/* STEP 2 — Job Card Details */}
        {selectedPlan && (
          <>
            <View style={s.section}>
              <Text size={11} semibold style={{color: '#8B5CF6', marginBottom: 8}}>STEP 2 — JOB CARD DETAILS</Text>

              {/* Job No (auto) */}
              {renderField('Job No', `Auto Generated (${isPacking ? 'JOBOP' : 'JOBPR'} series)`, 'document-text-outline')}

              {/* Two columns: Job Date + Completion Date */}
              <View style={{flexDirection: 'row', gap: 10}}>
                <View style={{flex: 1}}>
                  {renderDateField('Job Date', jobDate, 'job')}
                </View>
                <View style={{flex: 1}}>
                  {renderDateField('Completion Date', completionDate, 'completion', true)}
                </View>
              </View>

              {/* Two columns: Batch No + Job Status */}
              <View style={{flexDirection: 'row', gap: 10}}>
                <View style={{flex: 1}}>
                  {renderField('Batch No', batchNo, 'barcode-outline', true, setBatchNo)}
                </View>
                <View style={{flex: 1}}>
                  {renderField('Job Status', 'OPEN', 'ellipse-outline')}
                </View>
              </View>

              {/* Remarks */}
              <View style={s.fieldWrap}>
                <Text size={11} style={s.fieldLabel}>Remarks</Text>
                <View style={[s.fieldRow, {minHeight: 48}]}>
                  <Ionicons name="chatbubble-outline" size={15} color="rgba(255,255,255,0.4)" style={{marginRight: 8, alignSelf: 'flex-start', marginTop: 2}} />
                  <TextInput
                    value={remarks}
                    onChangeText={setRemarks}
                    placeholder="Optional remarks…"
                    multiline
                    style={[s.fieldInput, {textAlignVertical: 'top'}]}
                    placeholderTextColor="rgba(255,255,255,0.3)"
                  />
                </View>
              </View>
            </View>

            {/* STEP 3 — Product & Qty */}
            <View style={s.section}>
              <Text size={11} semibold style={{color: '#8B5CF6', marginBottom: 8}}>STEP 3 — PRODUCT & QUANTITY</Text>

              {renderField('Product', selectedPlan.concatenated_product, 'cube-outline')}
              {renderField('UOM', selectedPlan.uom_code, 'resize-outline')}

              <View style={{flexDirection: 'row', gap: 10}}>
                <View style={{flex: 1}}>
                  {renderField('Job Qty', String(selectedPlan.production_qty), 'layers-outline')}
                </View>
                <View style={{flex: 1}}>
                  <View style={s.fieldWrap}>
                    <Text size={11} style={s.fieldLabel}>
                      <Text size={11} style={{color: '#F87171'}}>* </Text>Job Adjusted Qty
                    </Text>
                    <View style={s.fieldRow}>
                      <Ionicons name="create-outline" size={15} color="rgba(255,255,255,0.4)" style={{marginRight: 8}} />
                      <TextInput
                        value={jobAdjustedQty}
                        onChangeText={handleAdjustedQtyChange}
                        keyboardType="numeric"
                        style={s.fieldInput}
                        placeholderTextColor="rgba(255,255,255,0.3)"
                      />
                    </View>
                  </View>
                </View>
              </View>

              {/* BOM Product (if available) */}
              {bomProducts.length > 0 && (
                renderPickerField('BOM Product', selectedBom?.label ?? '', 'git-branch-outline', () => setShowBomPicker(true))
              )}

              {/* Subordinate Material Lines */}
              {planLinesLoading ? (
                <View style={{alignItems: 'center', paddingVertical: 12}}>
                  <ActivityIndicator size="small" color="#8B5CF6" />
                  <Text size={11} style={{color: 'rgba(255,255,255,0.4)', marginTop: 4}}>Loading materials…</Text>
                </View>
              ) : planLines.length > 0 ? (
                <View style={{marginTop: 4}}>
                  {/* Collapsible header */}
                  <Pressable
                    onPress={() => setMaterialLinesExpanded(prev => !prev)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: materialLinesExpanded ? 'rgba(139,92,246,0.2)' : 'rgba(139,92,246,0.08)',
                      borderRadius: 10,
                      paddingVertical: 9,
                      paddingHorizontal: 12,
                      borderWidth: 1,
                      borderColor: materialLinesExpanded ? 'rgba(139,92,246,0.5)' : 'rgba(139,92,246,0.2)',
                    }}>
                    <Ionicons
                      name="layers-outline"
                      size={14}
                      color="#C4B5FD"
                      style={{marginRight: 8}}
                    />
                    <Text size={11} semibold style={{color: '#C4B5FD', flex: 1}}>
                      MATERIAL LINES
                    </Text>
                    <View style={{
                      backgroundColor: 'rgba(139,92,246,0.3)',
                      borderRadius: 10,
                      paddingHorizontal: 7,
                      paddingVertical: 2,
                      marginRight: 8,
                    }}>
                      <Text size={10} semibold style={{color: '#C4B5FD'}}>{planLines.length}</Text>
                    </View>
                    <Ionicons
                      name={materialLinesExpanded ? 'chevron-up' : 'chevron-down'}
                      size={15}
                      color="rgba(196,181,253,0.7)"
                    />
                  </Pressable>

                  {/* Collapsible body */}
                  {materialLinesExpanded && (
                    <View style={{marginTop: 6}}>
                      {/* Table header */}
                      <View style={{flexDirection: 'row', backgroundColor: 'rgba(139,92,246,0.15)', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 6, marginBottom: 4}}>
                        <Text size={9} semibold style={{color: '#C4B5FD', width: 22, textAlign: 'center'}}>#</Text>
                        <Text size={9} semibold style={{color: '#C4B5FD', flex: 3}}>Product</Text>
                        <Text size={9} semibold style={{color: '#C4B5FD', flex: 1, textAlign: 'right'}}>UOM</Text>
                        <Text size={9} semibold style={{color: '#C4B5FD', flex: 1, textAlign: 'right'}}>Qty</Text>
                        <Text size={9} semibold style={{color: '#C4B5FD', flex: 1, textAlign: 'right'}}>Pending</Text>
                        <Text size={9} semibold style={{color: '#C4B5FD', flex: 1, textAlign: 'right'}}>QOH</Text>
                      </View>

                      {/* Table rows */}
                      {planLines.map((line, idx) => (
                        <View
                          key={line.productionplan_line_id}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: idx % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'transparent',
                            borderRadius: 6,
                            paddingVertical: 6,
                            paddingHorizontal: 6,
                            borderBottomWidth: 1,
                            borderBottomColor: 'rgba(255,255,255,0.04)',
                          }}>
                          <Text size={10} style={{color: 'rgba(255,255,255,0.4)', width: 22, textAlign: 'center'}}>{idx + 1}</Text>
                          <View style={{flex: 3, paddingRight: 4}}>
                            <Text size={10} style={{color: '#FFFFFF'}} numberOfLines={2}>
                              {line.concatenated_product}
                            </Text>
                          </View>
                          <Text size={10} style={{color: 'rgba(255,255,255,0.6)', flex: 1, textAlign: 'right'}}>{line.uom_code}</Text>
                          <Text size={10} style={{color: 'rgba(255,255,255,0.7)', flex: 1, textAlign: 'right'}}>{line.qty ?? '—'}</Text>
                          <Text size={10} style={{color: line.pending_qty < 0 ? '#F87171' : 'rgba(255,255,255,0.7)', flex: 1, textAlign: 'right'}}>{line.pending_qty ?? '—'}</Text>
                          <Text size={10} style={{color: (line.live_qoh ?? 0) < 0 ? '#F87171' : '#10B981', flex: 1, textAlign: 'right'}}>{line.live_qoh ?? line.qoh ?? '—'}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              ) : null}
            </View>

            {/* STEP 4 — Machine & Hour */}
            <View style={s.section}>
              <Text size={11} semibold style={{color: '#8B5CF6', marginBottom: 8}}>STEP 4 — MACHINE ASSIGNMENT</Text>

              {renderPickerField('Machine Name', selectedMachine?.machine_name ?? '', 'construct-outline', () => setShowMachinePicker(true), true)}

              {!machineAvailable && selectedMachine && (
                <View style={{flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(239,68,68,0.15)', borderRadius: 8, padding: 8, marginBottom: 8, borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)'}}>
                  <Ionicons name="warning" size={14} color="#EF4444" style={{marginRight: 6}} />
                  <Text size={11} style={{color: '#EF4444'}}>Machine not available (PM/Breakdown pending)</Text>
                </View>
              )}

              <View style={{flexDirection: 'row', gap: 10}}>
                <View style={{flex: 1}}>
                  {renderField('Capacity', machineCapacity, 'speedometer-outline')}
                </View>
                <View style={{flex: 1}}>
                  {renderField('Hour(s)', hours || (hours === '0' ? '' : ''), 'time-outline')}
                </View>
              </View>

              {!hours && selectedMachine && (
                <Text size={10} style={{color: '#F59E0B', marginTop: -4, marginBottom: 8}}>
                  ⚠ Please add hour in Machine Capacity based on qty range.
                </Text>
              )}
            </View>

            {/* STEP 5 — Employee Assignment */}
            <View style={s.section}>
              <Text size={11} semibold style={{color: '#8B5CF6', marginBottom: 8}}>STEP 5 — EMPLOYEE ASSIGNMENT</Text>

              {renderPickerField(
                'Assigned To',
                assignedNames || '',
                'people-outline',
                () => setShowEmployeePicker(true),
                true,
              )}

              {assignedEmployeeIds.length > 0 && (
                <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8}}>
                  {assignedEmployeeIds.map(id => {
                    const emp = allEmployees.find(e => e.employee_id === id);
                    if (!emp) return null;
                    return (
                      <View key={id} style={{flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(139,92,246,0.15)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: 'rgba(139,92,246,0.25)'}}>
                        <Text size={11} style={{color: '#C4B5FD'}}>{emp.employee_number}-{emp.first_name}</Text>
                        <Pressable onPress={() => setAssignedEmployeeIds(prev => prev.filter(x => x !== id))} style={{marginLeft: 6}}>
                          <Ionicons name="close-circle" size={14} color="rgba(255,255,255,0.4)" />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Save Button */}
            <Pressable
              onPress={() => {
                if (validateForm()) setShowConfirm(true);
              }}
              disabled={saving || !machineAvailable}
              style={[s.saveBtn, (!machineAvailable || saving) && {opacity: 0.5}]}>
              {saving ? (
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                  <ActivityIndicator size="small" color="#FFFFFF" style={{marginRight: 8}} />
                  <Text semibold size={15} style={{color: '#FFFFFF'}}>Creating Job Card…</Text>
                </View>
              ) : (
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                  <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" style={{marginRight: 8}} />
                  <Text semibold size={15} style={{color: '#FFFFFF'}}>
                    Create {isPacking ? 'Packing' : 'Production'} Job Card
                  </Text>
                </View>
              )}
            </Pressable>
          </>
        )}
      </ScrollView>

      {/* Modals */}
      {renderPlanPicker()}
      {renderConfirmModal()}

      {/* Machine Picker */}
      <SimplePicker
        visible={showMachinePicker}
        title="Select Machine"
        items={machines.map(m => ({id: m.machine_hdr_id, label: m.machine_name}))}
        onSelect={(item) => {
          const mch = machines.find(m => m.machine_hdr_id === item.id);
          if (mch) handleMachineSelect(mch);
        }}
        onClose={() => setShowMachinePicker(false)}
      />

      {/* Employee Multi-Picker */}
      <SimplePicker
        visible={showEmployeePicker}
        title="Assign Employees"
        items={allEmployees.map(e => ({id: e.employee_id, label: `${e.employee_number} - ${e.first_name}`}))}
        onSelect={() => {}}
        onClose={() => setShowEmployeePicker(false)}
        multiSelect
        selectedIds={assignedEmployeeIds}
        onMultiConfirm={(ids) => {
          setAssignedEmployeeIds(ids as number[]);
          setShowEmployeePicker(false);
        }}
      />

      {/* BOM Product Picker */}
      <SimplePicker
        visible={showBomPicker}
        title="Select BOM Product"
        items={bomProducts.map(b => ({id: b.product_id, label: b.label}))}
        onSelect={(item) => {
          const bom = bomProducts.find(b => b.product_id === item.id);
          if (bom) handleBomSelect(bom);
        }}
        onClose={() => setShowBomPicker(false)}
      />

      {/* Date picker */}
      {showDatePicker && (
        <DateTimePicker
          value={getActiveDate()}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={handleDateChange}
          minimumDate={new Date()}
          onTouchCancel={() => setShowDatePicker(false)}
        />
      )}
    </LinearGradient>
  );
};

// ─── Styles ──────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  headerBack: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center',
  },
  section: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 14,
    marginBottom: 12,
  },
  planSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 12,
  },
  fieldWrap: {
    marginBottom: 10,
  },
  fieldLabel: {
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 4,
    fontWeight: '600',
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 40,
  },
  fieldInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    padding: 0,
  },
  saveBtn: {
    backgroundColor: '#8B5CF6',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 8,
  },
});

export default JobCardCreate;
