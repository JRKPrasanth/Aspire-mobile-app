import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/core';
import {StackActions} from '@react-navigation/native';
import {Ionicons} from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import {LinearGradient} from 'expo-linear-gradient';

import {Block, Button, Text} from '../components';
import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import ManualActivityService, {
  ManualActivityOption,
  ManualActivityPayload,
} from '../services/ManualActivityService';

type RouteParams = {
  id?: number;
  editMode?: boolean;
};

type FormState = {
  activity_date: string;
  department_id: string;
  sub_location: string;
  machine_id: string;
  activity_type: string;
  employee_ids: string[];
  supplier_id: string;
  actual_problem: string;
  issue_type: string;
  work_description: string;
  material_usage: string;
  start_time: string;
  end_time: string;
  duration: string;
  remarks: string;
};

const EMPTY_FORM: FormState = {
  activity_date: new Date().toISOString().split('T')[0],
  department_id: '',
  sub_location: '',
  machine_id: '',
  activity_type: '',
  employee_ids: [],
  supplier_id: '',
  actual_problem: '',
  issue_type: '',
  work_description: '',
  material_usage: '',
  start_time: '',
  end_time: '',
  duration: '',
  remarks: '',
};

const ISSUE_TYPES = [
  'Corrective Action',
  'On Duty',
  'Project',
  'Electrical',
  'Mechanical',
  'Other',
];

const ACTIVITY_TYPES = ['Internal', 'External'];
const MAINTENANCE_DEPARTMENT_ID = '53';

const formatDate = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatTime = (date: Date) => {
  const hours = `${date.getHours()}`.padStart(2, '0');
  const minutes = `${date.getMinutes()}`.padStart(2, '0');
  return `${hours}:${minutes}`;
};

const calculateDuration = (startTime: string, endTime: string) => {
  if (!startTime || !endTime) {
    return '';
  }

  const [startHour, startMinute] = startTime.split(':').map(Number);
  const [endHour, endMinute] = endTime.split(':').map(Number);
  if ([startHour, startMinute, endHour, endMinute].some(Number.isNaN)) {
    return '';
  }

  const startTotal = startHour * 60 + startMinute;
  const endTotal = endHour * 60 + endMinute;
  if (endTotal <= startTotal) {
    return '';
  }

  const diff = endTotal - startTotal;
  const hours = Math.floor(diff / 60);
  const minutes = diff % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
};

const toOptions = (items: any[], idKeys: string[], labelKeys: string[]): ManualActivityOption[] =>
  (Array.isArray(items) ? items : []).map((item) => {
    const idKey = idKeys.find((key) => item?.[key] !== undefined);
    const labelKey = labelKeys.find((key) => item?.[key] !== undefined);

    return {
      ...item,
      id: idKey ? item[idKey] : '',
      label: labelKey ? String(item[labelKey]) : '',
      parent_class_id: item?.parent_class_id ?? item?.parent_id ?? null,
    };
  });

const PickerField = ({
  label,
  value,
  onPress,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onPress: () => void;
  placeholder: string;
  disabled?: boolean;
}) => {
  const {colors, sizes} = useTheme();

  return (
    <Block marginBottom={sizes.sm}>
      <Text semibold marginBottom={sizes.xs} style={{color: 'rgba(255,255,255,0.82)'}}>
        {label}
      </Text>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        style={{
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.2)',
          backgroundColor: disabled ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.1)',
          borderRadius: 12,
          paddingHorizontal: sizes.sm,
          paddingVertical: sizes.sm,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
        <Text style={{color: value ? '#FFFFFF' : 'rgba(255,255,255,0.45)'}}>
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color="rgba(255,255,255,0.5)" />
      </Pressable>
    </Block>
  );
};

const ManualActivityForm = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const {colors, sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const params = (route.params || {}) as RouteParams;
  const isEditMode = Boolean(params.editMode && params.id);

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickerType, setPickerType] = useState<
    '' | 'department' | 'sub_location' | 'machine' | 'employee' | 'supplier' | 'issue_type' | 'activity_type'
  >('');
  const [pickerSearch, setPickerSearch] = useState('');
  const [showActivityDatePicker, setShowActivityDatePicker] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const [departments, setDepartments] = useState<ManualActivityOption[]>([]);
  const [subLocations, setSubLocations] = useState<ManualActivityOption[]>([]);
  const [machines, setMachines] = useState<ManualActivityOption[]>([]);
  const [employees, setEmployees] = useState<ManualActivityOption[]>([]);
  const [suppliers, setSuppliers] = useState<ManualActivityOption[]>([]);

  const currentDepartment = useMemo(
    () => departments.find((item) => String(item.id) === form.department_id),
    [departments, form.department_id],
  );

  const selectedEmployeeLabels = useMemo(
    () =>
      employees
        .filter((item) => form.employee_ids.includes(String(item.id)))
        .map((item) => item.label)
        .join(', '),
    [employees, form.employee_ids],
  );

  const selectedSupplierLabel = useMemo(
    () => suppliers.find((item) => String(item.id) === form.supplier_id)?.label || '',
    [suppliers, form.supplier_id],
  );

  const selectedMachineLabel = useMemo(
    () => machines.find((item) => String(item.id) === form.machine_id)?.label || '',
    [machines, form.machine_id],
  );

  const selectedSubLocationLabel = useMemo(
    () => subLocations.find((item) => String(item.id) === form.sub_location)?.label || '',
    [subLocations, form.sub_location],
  );

  const updateField = (field: keyof FormState, value: string | string[]) => {
    setForm((prev) => {
      const next = {...prev, [field]: value} as FormState;

      if (field === 'start_time' || field === 'end_time') {
        next.duration = calculateDuration(
          field === 'start_time' ? (value as string) : prev.start_time,
          field === 'end_time' ? (value as string) : prev.end_time,
        );
      }

      if (field === 'department_id') {
        next.sub_location = '';
        next.employee_ids = [];
      }

      if (field === 'activity_type') {
        next.employee_ids = [];
        next.supplier_id = '';
      }

      return next;
    });
  };

  const loadDepartments = async () => {
    const response = await ManualActivityService.getDepartments();
    if (!response.success) {
      throw new Error(response.error || response.message || 'Failed to load departments');
    }

    const rows = response.data?.data || response.data || [];
    setDepartments(
      toOptions(rows, ['department_line_id', 'id'], ['sub_department_name', 'name', 'label']),
    );
  };

  const loadSubLocations = async (departmentId: string, keepValue?: string) => {
    if (!departmentId) {
      setSubLocations([]);
      return;
    }

    const response = await ManualActivityService.getSubLocations(departmentId);
    if (!response.success) {
      throw new Error(response.error || response.message || 'Failed to load sub locations');
    }

    const rows = response.data?.data || response.data || [];
    const options = toOptions(
      rows,
      ['department_line_id', 'id', 'sub_location_id'],
      ['sub_department_name', 'sub_location_name', 'name', 'label'],
    );

    setSubLocations(options);

    if (keepValue && options.some((item) => String(item.id) === keepValue)) {
      setForm((prev) => ({...prev, sub_location: keepValue}));
    }
  };

  const loadMachines = async () => {
    const response = await ManualActivityService.getMachines();
    if (!response.success) {
      throw new Error(response.error || response.message || 'Failed to load machines');
    }

    const rows = response.data?.data || response.data || [];
    setMachines(toOptions(rows, ['id', 'machine_id'], ['label', 'machine_name', 'name']));
  };

  const loadEmployees = async (selectedIds?: string[]) => {
    const response = await ManualActivityService.getEmployees({
      department_id: MAINTENANCE_DEPARTMENT_ID,
    });
    if (!response.success) {
      throw new Error(response.error || response.message || 'Failed to load employees');
    }

    const rows = response.data?.data || response.data || [];
    const options = toOptions(rows, ['id', 'employee_id'], ['label', 'employee_name', 'name']);
    setEmployees(options);

    if (selectedIds?.length) {
      setForm((prev) => ({
        ...prev,
        employee_ids: selectedIds.filter((id) => options.some((item) => String(item.id) === id)),
      }));
    }
  };

  const loadSuppliers = async (selectedId?: string) => {
    const response = await ManualActivityService.getSuppliers();
    if (!response.success) {
      throw new Error(response.error || response.message || 'Failed to load suppliers');
    }

    const rows = response.data?.data || response.data || [];
    const options = toOptions(rows, ['id', 'supplier_id'], ['label', 'supplier_name', 'name']);
    setSuppliers(options);

    if (selectedId && options.some((item) => String(item.id) === selectedId)) {
      setForm((prev) => ({...prev, supplier_id: selectedId}));
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      await Promise.all([loadDepartments(), loadMachines(), loadSuppliers()]);

      if (isEditMode && params.id) {
        const detailResponse = await ManualActivityService.show(params.id);
        if (!detailResponse.success) {
          throw new Error(detailResponse.error || detailResponse.message || 'Failed to load activity');
        }

        const row = detailResponse.data?.data || detailResponse.data || {};
        const employeeIds =
          row.activity_type === 'Internal' && row.assigned_to
            ? String(row.assigned_to)
                .split(',')
                .map((value: string) => value.trim())
                .filter(Boolean)
            : [];
        const supplierId =
          row.activity_type === 'External' && row.assigned_to ? String(row.assigned_to) : '';
        const departmentId = String(row.department_id ?? '');
        const subLocation = String(row.sub_location ?? row.sub_location_id ?? '');

        setForm({
          activity_date: row.activity_date || EMPTY_FORM.activity_date,
          department_id: departmentId,
          sub_location: subLocation,
          machine_id: String(row.machine_id ?? ''),
          activity_type: row.activity_type || '',
          employee_ids: employeeIds,
          supplier_id: supplierId,
          actual_problem: row.actual_problem || '',
          issue_type: row.issue_type || '',
          work_description: row.work_description || '',
          material_usage: row.material_usage || '',
          start_time: row.start_time || '',
          end_time: row.end_time || '',
          duration: row.duration || calculateDuration(row.start_time || '', row.end_time || ''),
          remarks: row.remarks || '',
        });

        if (departmentId) {
          await loadSubLocations(departmentId, subLocation);
          if (row.activity_type === 'Internal') {
            await loadEmployees(employeeIds);
          }
        }
      }
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Failed to load form data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!loading && form.department_id) {
      loadSubLocations(form.department_id, form.sub_location).catch(() => undefined);
      if (form.activity_type === 'Internal') {
        loadEmployees(form.employee_ids).catch(() => undefined);
      } else {
        setEmployees([]);
      }
    } else if (!form.department_id) {
      setSubLocations([]);
      setEmployees([]);
    }
  }, [form.department_id]);

  useEffect(() => {
    if (!loading && form.activity_type === 'Internal' && form.department_id) {
      loadEmployees(form.employee_ids).catch(() => undefined);
    }

    if (form.activity_type !== 'Internal') {
      setEmployees([]);
    }
  }, [form.activity_type]);

  const handleSave = async () => {
    if (!form.activity_date) {
      Alert.alert('Validation', 'Activity date is required.');
      return;
    }
    if (!form.department_id) {
      Alert.alert('Validation', 'Department is required.');
      return;
    }
    if (!form.actual_problem.trim()) {
      Alert.alert('Validation', 'Actual problem is required.');
      return;
    }
    if (!form.issue_type) {
      Alert.alert('Validation', 'Issue type is required.');
      return;
    }
    if (!form.work_description.trim()) {
      Alert.alert('Validation', 'Work description is required.');
      return;
    }
    if (!form.activity_type) {
      Alert.alert('Validation', 'Activity type is required.');
      return;
    }
    if (form.activity_type === 'Internal' && !form.employee_ids.length) {
      Alert.alert('Validation', 'Please select employee.');
      return;
    }
    if (form.activity_type === 'External' && !form.supplier_id) {
      Alert.alert('Validation', 'Please select supplier.');
      return;
    }

    const payload: ManualActivityPayload = {
      activity_date: form.activity_date,
      department_id: form.department_id,
      sub_location: form.sub_location || null,
      machine_id: form.machine_id || null,
      activity_type: form.activity_type,
      employee_id: form.activity_type === 'Internal' ? form.employee_ids : null,
      supplier_id: form.activity_type === 'External' ? form.supplier_id : null,
      actual_problem: form.actual_problem.trim(),
      issue_type: form.issue_type,
      work_description: form.work_description.trim(),
      material_usage: form.material_usage.trim() || null,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      duration: form.duration || null,
      remarks: form.remarks.trim() || null,
    };

    setSaving(true);
    try {
      const response =
        isEditMode && params.id
          ? await ManualActivityService.update(params.id, payload)
          : await ManualActivityService.create(payload);

      if (!response.success) {
        Alert.alert('Error', response.error || response.message || 'Failed to save activity');
        return;
      }

      Alert.alert(
        'Success',
        isEditMode ? 'Manual activity updated successfully.' : 'Manual activity created successfully.',
        [{
          text: 'OK',
          onPress: () => navigation.dispatch(StackActions.replace('ManualActivityList')),
        }],
      );
    } finally {
      setSaving(false);
    }
  };

  const renderOptionPicker = (
    title: string,
    options: ManualActivityOption[],
    value: string | string[],
    onSelect: (nextValue: string) => void,
    multi = false,
    enableSearch = false,
  ) => {
    if (!pickerType) {
      return null;
    }

    const selectedValues = Array.isArray(value) ? value : [value];
    const normalizedSearch = pickerSearch.trim().toLowerCase();
    const visibleOptions =
      enableSearch && normalizedSearch
        ? options.filter((option) => option.label.toLowerCase().includes(normalizedSearch))
        : options;

    return (
      <View style={styles.modalOverlay}>
        <Block
          padding={sizes.sm}
          style={{
            backgroundColor: '#173045',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.15)',
            maxHeight: '72%'
          }}>
          <Block flex={0} row justify="space-between" align="center" marginBottom={sizes.sm}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>{title}</Text>
            <Pressable
              onPress={() => {
                setPickerType('');
                setPickerSearch('');
              }}>
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </Pressable>
          </Block>

          {enableSearch ? (
            <Block
              flex={0}
              row
              align="center"
              paddingHorizontal={sizes.sm}
              marginBottom={sizes.sm}
              style={{
                backgroundColor: 'rgba(255,255,255,0.08)',
                borderRadius: 14,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.12)',
              }}>
              <Ionicons name="search" size={18} color="rgba(255,255,255,0.55)" />
              <TextInput
                value={pickerSearch}
                onChangeText={setPickerSearch}
                placeholder="Search machine"
                placeholderTextColor="rgba(255,255,255,0.45)"
                style={{
                  flex: 1,
                  color: '#FFFFFF',
                  paddingVertical: sizes.s,
                  paddingHorizontal: 10,
                }}
              />
              {pickerSearch ? (
                <Pressable onPress={() => setPickerSearch('')}>
                  <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.55)" />
                </Pressable>
              ) : null}
            </Block>
          ) : null}

          <ScrollView showsVerticalScrollIndicator={false}>
            {visibleOptions.map((option) => {
              const isSelected = selectedValues.includes(String(option.id));
              return (
                <Pressable
                  key={`${option.id}`}
                  onPress={() => {
                    onSelect(String(option.id));
                    if (!multi) {
                      setPickerType('');
                      setPickerSearch('');
                    }
                  }}
                  style={[
                    styles.optionRow,
                    {
                      borderBottomColor: 'rgba(255,255,255,0.08)',
                      backgroundColor: isSelected ? 'rgba(14,165,233,0.18)' : 'transparent',
                    },
                  ]}>
                  <Block row align="center" justify="space-between">
                    <Text semibold={isSelected} style={{color: '#FFFFFF'}}>{option.label}</Text>
                    {isSelected ? <Ionicons name="checkmark" size={18} color="#38BDF8" /> : null}
                  </Block>
                </Pressable>
              );
            })}
            {enableSearch && !visibleOptions.length ? (
              <Block flex={0} align="center" paddingVertical={sizes.l}>
                <Text style={{color: 'rgba(255,255,255,0.6)'}}>No machines found</Text>
              </Block>
            ) : null}
          </ScrollView>

          {multi ? (
            <Button
              color={colors.primary}
              marginTop={sizes.sm}
              onPress={() => {
                setPickerType('');
                setPickerSearch('');
              }}>
              <Text white semibold>Done</Text>
            </Button>
          ) : null}
        </Block>
      </View>
    );
  };

  if (loading) {
    return (
      <LinearGradient colors={['#0f766e', '#0f3d56', '#1f2937']} style={{flex: 1}}>
        <Block safe flex={1} align="center" justify="center">
          <ActivityIndicator size="large" color="#FFFFFF" />
        </Block>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#0f766e', '#0f3d56', '#1f2937']} style={{flex: 1}}>
    <KeyboardAvoidingView
      style={{flex: 1}}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <Block safe flex={1}>
      <Block
        flex={0}
        row
        align="center"
        paddingHorizontal={sizes.sm}
        style={[
          styles.header,
          {
            paddingTop: statusBarHeight + 10,
            paddingBottom: sizes.sm,
            borderBottomColor: 'rgba(255,255,255,0.2)',
            backgroundColor: 'rgba(255,255,255,0.1)',
          },
        ]}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
        <View style={styles.headerIcon}>
          <Ionicons name="build-outline" size={20} color="#FFFFFF" />
        </View>
        <Block flex={1} marginLeft={10}>
          <Text h5 semibold style={{color: '#FFFFFF'}}>
            {isEditMode ? 'Edit Manual Activity' : 'Create Manual Activity'}
          </Text>
          <Text size={11} style={{color: 'rgba(255,255,255,0.65)'}}>
            Maintenance manual activity
          </Text>
        </Block>
      </Block>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        contentContainerStyle={{
          paddingHorizontal: sizes.sm,
          paddingTop: sizes.sm,
          paddingBottom: bottomBarHeight + 96,
        }}>
        <Block marginBottom={sizes.sm}>
          <Text semibold marginBottom={sizes.xs} style={{color: 'rgba(255,255,255,0.82)'}}>Activity Date</Text>
          <Pressable
            onPress={() => setShowActivityDatePicker(true)}
            style={[
              styles.input,
              styles.glassInput,
              styles.pickerLikeField,
              {borderColor: 'rgba(255,255,255,0.2)'},
            ]}>
            <Text style={{color: form.activity_date ? '#FFFFFF' : 'rgba(255,255,255,0.45)'}}>
              {form.activity_date || 'Select activity date'}
            </Text>
            <Ionicons name="calendar-outline" size={18} color="rgba(255,255,255,0.6)" />
          </Pressable>
        </Block>

        <PickerField
          label="Department"
          value={currentDepartment?.label || ''}
          placeholder="Select department"
          onPress={() => setPickerType('department')}
        />

        <PickerField
          label="Sub Location"
          value={selectedSubLocationLabel}
          placeholder="Select sub location"
          onPress={() => setPickerType('sub_location')}
          disabled={!form.department_id}
        />

        <PickerField
          label="Machine Name"
          value={selectedMachineLabel}
          placeholder="Select machine (optional)"
          onPress={() => setPickerType('machine')}
        />

        <Block marginBottom={sizes.sm}>
          <Text semibold marginBottom={sizes.xs} style={{color: 'rgba(255,255,255,0.82)'}}>Actual Problem</Text>
          <TextInput
            value={form.actual_problem}
            onChangeText={(value) => updateField('actual_problem', value)}
            placeholder="Enter actual problem"
            placeholderTextColor={colors.gray}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            style={[styles.input, styles.textareaSmall, styles.glassInput, {borderColor: 'rgba(255,255,255,0.2)', color: '#FFFFFF'}]}
          />
        </Block>

        <PickerField
          label="Issue Type"
          value={form.issue_type}
          placeholder="Select issue type"
          onPress={() => setPickerType('issue_type')}
        />

        <PickerField
          label="Activity Type"
          value={form.activity_type}
          placeholder="Select activity type"
          onPress={() => setPickerType('activity_type')}
        />

        {form.activity_type === 'Internal' ? (
          <PickerField
            label="Employee Name"
            value={selectedEmployeeLabels}
            placeholder={form.department_id ? 'Select employees' : 'Select department first'}
            onPress={() => setPickerType('employee')}
            disabled={!form.department_id}
          />
        ) : null}

        {form.activity_type === 'External' ? (
          <PickerField
            label="Supplier Name"
            value={selectedSupplierLabel}
            placeholder="Select supplier"
            onPress={() => setPickerType('supplier')}
          />
        ) : null}

        <Block marginBottom={sizes.sm}>
          <Text semibold marginBottom={sizes.xs} style={{color: 'rgba(255,255,255,0.82)'}}>Work Description</Text>
          <TextInput
            value={form.work_description}
            onChangeText={(value) => updateField('work_description', value)}
            placeholder="Enter work description"
            placeholderTextColor={colors.gray}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            style={[styles.input, styles.textareaSmall, styles.glassInput, {borderColor: 'rgba(255,255,255,0.2)', color: '#FFFFFF'}]}
          />
        </Block>

        <Block marginBottom={sizes.sm}>
          <Text semibold marginBottom={sizes.xs} style={{color: 'rgba(255,255,255,0.82)'}}>Material Usage</Text>
          <TextInput
            value={form.material_usage}
            onChangeText={(value) => updateField('material_usage', value)}
            placeholder="Enter material usage"
            placeholderTextColor={colors.gray}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            style={[styles.input, styles.textareaSmall, styles.glassInput, {borderColor: 'rgba(255,255,255,0.2)', color: '#FFFFFF'}]}
          />
        </Block>

        <Block row justify="space-between">
          <Block style={{width: '48%'}}>
            <PickerField
              label="Start Time"
              value={form.start_time}
              placeholder="Select start time"
              onPress={() => setShowStartPicker(true)}
            />
          </Block>
          <Block style={{width: '48%'}}>
            <PickerField
              label="End Time"
              value={form.end_time}
              placeholder="Select end time"
              onPress={() => setShowEndPicker(true)}
            />
          </Block>
        </Block>

        <Block marginBottom={sizes.sm}>
          <Text semibold marginBottom={sizes.xs} style={{color: 'rgba(255,255,255,0.82)'}}>Duration</Text>
          <TextInput
            value={form.duration}
            editable={false}
            placeholder="Auto-calculated"
            placeholderTextColor={colors.gray}
            style={[
              styles.input,
              styles.glassInput,
              {
                borderColor: 'rgba(255,255,255,0.2)',
                color: '#FFFFFF',
                backgroundColor: 'rgba(255,255,255,0.08)',
              },
            ]}
          />
        </Block>

        <Block marginBottom={sizes.md}>
          <Text semibold marginBottom={sizes.xs} style={{color: 'rgba(255,255,255,0.82)'}}>Remarks</Text>
          <TextInput
            value={form.remarks}
            onChangeText={(value) => updateField('remarks', value)}
            placeholder="Enter remarks"
            placeholderTextColor={colors.gray}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            style={[styles.input, styles.textarea, styles.glassInput, {borderColor: 'rgba(255,255,255,0.2)', color: '#FFFFFF'}]}
          />
        </Block>

      </ScrollView>

      <Block
        flex={0}
        paddingHorizontal={sizes.sm}
        style={[
          styles.footer,
          {
            paddingTop: sizes.sm,
            paddingBottom: bottomBarHeight + sizes.sm,
            borderTopColor: 'rgba(255,255,255,0.2)',
            backgroundColor: 'rgba(255,255,255,0.1)',
          },
        ]}>
        <Button color={colors.primary} disabled={saving} onPress={handleSave}>
          <Text white semibold>{saving ? 'Saving...' : isEditMode ? 'Update Activity' : 'Create Activity'}</Text>
        </Button>
      </Block>

      {pickerType === 'department' &&
        renderOptionPicker('Select Department', departments, form.department_id, (value) =>
          updateField('department_id', value),
        )}
      {pickerType === 'sub_location' &&
        renderOptionPicker('Select Sub Location', subLocations, form.sub_location, (value) =>
          updateField('sub_location', value),
        )}
      {pickerType === 'machine' &&
        renderOptionPicker(
          'Select Machine',
          machines,
          form.machine_id,
          (value) => updateField('machine_id', value),
          false,
          true,
        )}
      {pickerType === 'issue_type' &&
        renderOptionPicker(
          'Select Issue Type',
          ISSUE_TYPES.map((item) => ({id: item, label: item})),
          form.issue_type,
          (value) => updateField('issue_type', value),
        )}
      {pickerType === 'activity_type' &&
        renderOptionPicker(
          'Select Activity Type',
          ACTIVITY_TYPES.map((item) => ({id: item, label: item})),
          form.activity_type,
          (value) => updateField('activity_type', value),
        )}
      {pickerType === 'employee' &&
        renderOptionPicker('Select Employee', employees, form.employee_ids, (value) => {
          const nextValues = form.employee_ids.includes(value)
            ? form.employee_ids.filter((item) => item !== value)
            : [...form.employee_ids, value];
          updateField('employee_ids', nextValues);
        }, true)}
      {pickerType === 'supplier' &&
        renderOptionPicker('Select Supplier', suppliers, form.supplier_id, (value) =>
          updateField('supplier_id', value),
        )}

      {showStartPicker && (
        <DateTimePicker
          value={new Date()}
          mode="time"
          is24Hour={true}
          display="default"
          onChange={(_event, date) => {
            setShowStartPicker(false);
            if (date) {
              updateField('start_time', formatTime(date));
            }
          }}
        />
      )}

      {showEndPicker && (
        <DateTimePicker
          value={new Date()}
          mode="time"
          is24Hour={true}
          display="default"
          onChange={(_event, date) => {
            setShowEndPicker(false);
            if (date) {
              updateField('end_time', formatTime(date));
            }
          }}
        />
      )}

      {showActivityDatePicker && (
        <DateTimePicker
          value={form.activity_date ? new Date(form.activity_date) : new Date()}
          mode="date"
          display="default"
          minimumDate={new Date(Date.now() - 6 * 24 * 60 * 60 * 1000)}
          maximumDate={new Date()}
          onChange={(_event, date) => {
            setShowActivityDatePicker(false);
            if (date) {
              updateField('activity_date', formatDate(date));
            }
          }}
        />
      )}
    </Block>
    </KeyboardAvoidingView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  textarea: {
    minHeight: 110,
  },
  textareaSmall: {
    minHeight: 84,
  },
  headerBack: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginRight: 10,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#0D9488',
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    borderBottomWidth: 1,
  },
  footer: {
    borderTopWidth: 1,
  },
  glassInput: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  pickerLikeField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  optionRow: {
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
  },
});

export default ManualActivityForm;
