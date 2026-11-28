import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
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
import DateTimePicker from '@react-native-community/datetimepicker';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {Text} from '../components';
import {useAppInsets} from '../hooks/useAppInsets';
import SchemesService, {
  SchemeFormLinePayload,
  SchemeLocation,
  SchemeMasterData,
  SchemeProduct,
  SchemeSavePayload,
  SchemeZone,
} from '../services/SchemesService';

type LineItem = {
  local_id: string;
  product_id: number | null;
  product_name: string;
  scheme_base: string;
  schemes_type: string;
  gift_product_id: number | null;
  gift_product_name: string;
  gift_product_qty: string;
  scheme_base_value_from: string;
  scheme_base_value_to: string;
  schemes_type_value: string;
  comments: string;
};

type PickerType = 'location' | 'zone' | 'product' | 'gift_product' | null;

const SCREEN_GRADIENT = ['#4a1d96', '#1e3a8a', '#312e81'] as const;
const GLASS_BG = 'rgba(255,255,255,0.08)';
const GLASS_BG_SOFT = 'rgba(255,255,255,0.06)';
const GLASS_BORDER = 'rgba(255,255,255,0.16)';
const TEXT_SECONDARY = 'rgba(255,255,255,0.65)';
const ACCENT = '#8B5CF6';
const SUCCESS = '#10B981';
const WARNING = '#F59E0B';

const createEmptyLine = (index: number): LineItem => ({
  local_id: `line-${Date.now()}-${index}`,
  product_id: null,
  product_name: '',
  scheme_base: '',
  schemes_type: '',
  gift_product_id: null,
  gift_product_name: '',
  gift_product_qty: '',
  scheme_base_value_from: '',
  scheme_base_value_to: '',
  schemes_type_value: '',
  comments: '',
});

const formatDateForInput = (value?: string | null) => {
  if (!value) {
    return new Date();
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
};

const formatApiDate = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDisplayDate = (date: Date) =>
  date.toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});

const SchemeCreate = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const mode = route.params?.mode === 'edit' ? 'edit' : 'create';
  const schemeId = Number(route.params?.schemeId || 0);
  const isEditMode = mode === 'edit' && schemeId > 0;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [masters, setMasters] = useState<SchemeMasterData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [schemesName, setSchemesName] = useState('');
  const [schemeType, setSchemeType] = useState<'product_based' | 'order_based'>('product_based');
  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());
  const [locationId, setLocationId] = useState<number | null>(null);
  const [locationName, setLocationName] = useState('');
  const [zoneId, setZoneId] = useState<number | null>(null);
  const [zoneName, setZoneName] = useState('');
  const [active, setActive] = useState<'Yes' | 'No'>('Yes');
  const [lines, setLines] = useState<LineItem[]>([createEmptyLine(1)]);

  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerType, setPickerType] = useState<PickerType>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [pickerItems, setPickerItems] = useState<Array<SchemeLocation | SchemeZone | SchemeProduct>>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerLoadingMore, setPickerLoadingMore] = useState(false);
  const [pickerPage, setPickerPage] = useState(1);
  const [pickerHasMore, setPickerHasMore] = useState(false);
  const skipNextPickerSearchEffect = useRef(false);

  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);

  const loadScreenData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const mastersData = await SchemesService.getMasters();
      setMasters(mastersData);

      if (isEditMode) {
        const detail = await SchemesService.getSchemeById(schemeId);

        setSchemesName(detail.header.schemes_name || '');
        setSchemeType((detail.header.scheme_type as 'product_based' | 'order_based') || 'product_based');
        setStartDate(formatDateForInput(detail.header.start_date));
        setEndDate(formatDateForInput(detail.header.end_date));
        setLocationId(detail.header.location ?? null);
        setLocationName(detail.header.location_name || '');
        setZoneId(detail.header.zone_id ?? null);
        setZoneName(detail.header.zone_name || '');
        setActive((detail.header.active as 'Yes' | 'No') || 'Yes');
        setLines(
          detail.lines.length > 0
            ? detail.lines.map((line, index) => ({
                local_id: `line-${detail.header.schemes_hdr_id}-${index + 1}`,
                product_id: line.product_id ?? null,
                product_name: line.product_name || '',
                scheme_base: line.scheme_base || '',
                schemes_type: line.schemes_type || '',
                gift_product_id: line.gift_product_id ?? null,
                gift_product_name: line.gift_product_name || '',
                gift_product_qty: line.gift_product_qty || '',
                scheme_base_value_from: line.scheme_base_value_from || '',
                scheme_base_value_to: line.scheme_base_value_to || '',
                schemes_type_value: line.schemes_type_value || '',
                comments: line.comments || '',
              }))
            : [createEmptyLine(1)],
        );
      } else {
        setLines([createEmptyLine(1)]);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load scheme form');
    } finally {
      setLoading(false);
    }
  }, [isEditMode, schemeId]);

  useEffect(() => {
    void loadScreenData();
  }, [loadScreenData]);

  const loadProductPickerItems = useCallback(
    async (
      type: 'product' | 'gift_product',
      page: number,
      search: string,
      append: boolean,
    ) => {
      if (append) {
        setPickerLoadingMore(true);
      } else {
        setPickerLoading(true);
      }

      try {
        const result = await SchemesService.getProducts({
          search,
          // Match the current web form behavior, where gift product pickers
          // also use the main product source in scheme creation.
          type: 'regular',
          page,
          per_page: 50,
        });

        setPickerItems(current => (append ? [...current, ...result.data] : result.data));
        setPickerPage(result.pagination.current_page);
        setPickerHasMore(result.pagination.has_more);
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to load products');
      } finally {
        setPickerLoading(false);
        setPickerLoadingMore(false);
      }
    },
    [],
  );

  const openPicker = useCallback(
    async (type: Exclude<PickerType, null>, lineId?: string | null) => {
      setPickerType(type);
      setActiveLineId(lineId || null);
      setPickerSearch('');
      setPickerVisible(true);
      setPickerPage(1);
      setPickerHasMore(false);
      skipNextPickerSearchEffect.current = true;

      if (type === 'location') {
        setPickerItems(masters?.locations || []);
        return;
      }

      if (type === 'zone') {
        setPickerItems(masters?.zones || []);
        return;
      }

      await loadProductPickerItems(type, 1, '', false);
    },
    [loadProductPickerItems, masters],
  );

  useEffect(() => {
    if (!pickerVisible || !pickerType || pickerType === 'location' || pickerType === 'zone') {
      return;
    }

    if (skipNextPickerSearchEffect.current) {
      skipNextPickerSearchEffect.current = false;
      return;
    }

    const timer = setTimeout(async () => {
      await loadProductPickerItems(pickerType, 1, pickerSearch.trim(), false);
    }, 300);

    return () => clearTimeout(timer);
  }, [loadProductPickerItems, pickerSearch, pickerType, pickerVisible]);

  const loadMorePickerItems = useCallback(() => {
    if (
      pickerLoading ||
      pickerLoadingMore ||
      !pickerHasMore ||
      !pickerType ||
      pickerType === 'location' ||
      pickerType === 'zone'
    ) {
      return;
    }

    void loadProductPickerItems(pickerType, pickerPage + 1, pickerSearch.trim(), true);
  }, [loadProductPickerItems, pickerHasMore, pickerLoading, pickerLoadingMore, pickerPage, pickerSearch, pickerType]);

  const filteredLocalPickerItems = useMemo(() => {
    const search = pickerSearch.trim().toLowerCase();
    if (!search) {
      return pickerItems;
    }

    if (pickerType === 'location') {
      return (pickerItems as SchemeLocation[]).filter(item =>
        item.location_name.toLowerCase().includes(search),
      );
    }

    if (pickerType === 'zone') {
      return (pickerItems as SchemeZone[]).filter(item =>
        item.zone_name.toLowerCase().includes(search),
      );
    }

    return pickerItems;
  }, [pickerItems, pickerSearch, pickerType]);

  const updateLine = useCallback((lineId: string, patch: Partial<LineItem>) => {
    setLines(current =>
      current.map(line => (line.local_id === lineId ? {...line, ...patch} : line)),
    );
  }, []);

  const addLine = useCallback(() => {
    setLines(current => [...current, createEmptyLine(current.length + 1)]);
  }, []);

  const removeLine = useCallback((lineId: string) => {
    setLines(current => {
      if (current.length === 1) {
        return current;
      }

      return current.filter(line => line.local_id !== lineId);
    });
  }, []);

  const handlePickerSelect = useCallback(
    (item: any) => {
      if (pickerType === 'location') {
        setLocationId(item.location_id);
        setLocationName(item.location_name);
      } else if (pickerType === 'zone') {
        setZoneId(item.zone_id);
        setZoneName(item.zone_name);
      } else if (pickerType === 'product' && activeLineId) {
        updateLine(activeLineId, {
          product_id: item.product_id,
          product_name: item.product_name,
        });
      } else if (pickerType === 'gift_product' && activeLineId) {
        updateLine(activeLineId, {
          gift_product_id: item.product_id,
          gift_product_name: item.product_name,
        });
      }

      setPickerVisible(false);
      setPickerType(null);
      setActiveLineId(null);
    },
    [activeLineId, pickerType, updateLine],
  );

  const validateForm = useCallback(() => {
    if (!schemesName.trim()) {
      Alert.alert('Validation', 'Scheme name is required');
      return false;
    }

    if (!lines.length) {
      Alert.alert('Validation', 'At least one line is required');
      return false;
    }

    for (const [index, line] of lines.entries()) {
      if (schemeType === 'product_based' && !line.product_id) {
        Alert.alert('Validation', `Line ${index + 1}: product is required`);
        return false;
      }

      if (schemeType === 'product_based' && !line.scheme_base) {
        Alert.alert('Validation', `Line ${index + 1}: scheme base is required`);
        return false;
      }

      if (!line.schemes_type) {
        Alert.alert('Validation', `Line ${index + 1}: schemes type is required`);
        return false;
      }

      if (line.schemes_type === 'Gift' && !line.gift_product_id) {
        Alert.alert('Validation', `Line ${index + 1}: gift product is required`);
        return false;
      }

      if (line.schemes_type === 'Gift' && !line.gift_product_qty.trim()) {
        Alert.alert('Validation', `Line ${index + 1}: gift quantity is required`);
        return false;
      }

      if (!line.scheme_base_value_from.trim() || !line.scheme_base_value_to.trim()) {
        Alert.alert('Validation', `Line ${index + 1}: base value range is required`);
        return false;
      }

      if (!line.schemes_type_value.trim()) {
        Alert.alert('Validation', `Line ${index + 1}: schemes type value is required`);
        return false;
      }
    }

    return true;
  }, [lines, schemeType, schemesName]);

  const buildPayload = useCallback((): SchemeSavePayload => {
    const normalizedLines: SchemeFormLinePayload[] = lines.map(line => ({
      product_id: schemeType === 'product_based' ? line.product_id : null,
      scheme_base: schemeType === 'product_based' ? line.scheme_base || null : null,
      schemes_type: line.schemes_type,
      gift_product_id: line.schemes_type === 'Gift' ? line.gift_product_id : null,
      gift_product_qty: line.schemes_type === 'Gift' ? line.gift_product_qty : null,
      scheme_base_value_from: line.scheme_base_value_from,
      scheme_base_value_to: line.scheme_base_value_to,
      schemes_type_value: line.schemes_type_value,
      comments: line.comments || null,
    }));

    return {
      schemes_name: schemesName.trim().toUpperCase(),
      scheme_type: schemeType,
      start_date: formatApiDate(startDate),
      end_date: formatApiDate(endDate),
      location: locationId,
      zone_id: zoneId,
      active,
      lines: normalizedLines,
    };
  }, [active, endDate, lines, locationId, schemeType, schemesName, startDate, zoneId]);

  const handleSave = useCallback(async () => {
    if (!validateForm()) {
      return;
    }

    setSaving(true);
    try {
      const payload = buildPayload();

      if (isEditMode) {
        await SchemesService.updateScheme(schemeId, payload);
        Alert.alert('Success', 'Scheme updated successfully');
      } else {
        await SchemesService.createScheme(payload);
        Alert.alert('Success', 'Scheme created successfully');
      }

      navigation.navigate('SchemesList');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save scheme');
    } finally {
      setSaving(false);
    }
  }, [buildPayload, isEditMode, navigation, schemeId, validateForm]);

  const renderPickerItem = ({item}: {item: any}) => {
    const title =
      pickerType === 'location'
        ? item.location_name
        : pickerType === 'zone'
          ? item.zone_name
          : item.product_name;

    const subtitle =
      pickerType === 'location'
        ? `Location ID: ${item.location_id}`
        : pickerType === 'zone'
          ? `Zone ID: ${item.zone_id}`
          : item.product_code || '';

    return (
      <Pressable onPress={() => handlePickerSelect(item)} style={styles.modalRow}>
        <Text size={13} semibold style={styles.modalRowTitle}>
          {title}
        </Text>
        {!!subtitle && (
          <Text size={11} style={styles.modalRowSubtitle}>
            {subtitle}
          </Text>
        )}
      </Pressable>
    );
  };

  const renderChipGroup = (
    options: Array<{id: string; name: string}>,
    selectedValue: string,
    onSelect: (value: string) => void,
  ) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipScrollContent}>
      {options.map(option => {
        const isSelected = selectedValue === option.id;
        return (
          <Pressable
            key={option.id}
            onPress={() => onSelect(option.id)}
            style={[styles.chip, isSelected && styles.chipActive]}>
            <Text size={11} semibold style={[styles.chipText, isSelected && styles.chipTextActive]}>
              {option.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  const renderFormField = (
    label: string,
    value: string,
    placeholder: string,
    onChangeText: (text: string) => void,
    props: Partial<React.ComponentProps<typeof TextInput>> = {},
  ) => (
    <View style={styles.fieldWrap}>
      <Text size={12} style={styles.fieldLabel}>
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="rgba(255,255,255,0.38)"
        style={[styles.input, props.multiline && styles.textarea]}
        {...props}
      />
    </View>
  );

  if (loading) {
    return (
      <LinearGradient colors={SCREEN_GRADIENT} style={styles.gradient}>
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="rgba(255,255,255,0.7)" />
          <Text size={13} style={styles.stateText}>
            Loading scheme form...
          </Text>
        </View>
      </LinearGradient>
    );
  }

  if (error) {
    return (
      <LinearGradient colors={SCREEN_GRADIENT} style={styles.gradient}>
        <View style={[styles.errorWrap, {paddingTop: statusBarHeight + 24}]}>
          <Text size={22} semibold style={styles.headerTitle}>
            {isEditMode ? 'Edit Scheme' : 'Create Scheme'}
          </Text>
          <View style={styles.glassCard}>
            <Text size={14} style={styles.errorText}>
              {error}
            </Text>
            <Pressable onPress={() => void loadScreenData()} style={styles.primaryButton}>
              <Text size={13} semibold style={styles.primaryButtonText}>
                Retry
              </Text>
            </Pressable>
          </View>
        </View>
      </LinearGradient>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{flex: 1}}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <LinearGradient colors={SCREEN_GRADIENT} style={styles.gradient}>
        <View style={[styles.header, {paddingTop: statusBarHeight + 10}]}>
          <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerMeta}>
            <Text size={20} semibold style={styles.headerTitle}>
              {isEditMode ? 'Edit Scheme' : 'Create Scheme'}
            </Text>
            <Text size={12} style={styles.headerSubtitle}>
              Configure header, zone, lines, and offer logic
            </Text>
          </View>
          <View style={[styles.headerIcon, {backgroundColor: WARNING}]}>
            <Ionicons name="pricetags-outline" size={20} color="#FFFFFF" />
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 14,
            paddingTop: 14,
            paddingBottom: 30 + bottomBarHeight,
          }}>
          <View style={styles.glassCard}>
            <View style={styles.sectionHeaderRow}>
              <Text size={15} semibold style={styles.sectionTitle}>
                Scheme Header
              </Text>
              <View style={styles.statusBadge}>
                <Text size={10} semibold style={styles.statusBadgeText}>
                  {isEditMode ? 'EDIT MODE' : 'NEW'}
                </Text>
              </View>
            </View>

            {renderFormField('Scheme Name', schemesName, 'Enter scheme name', value =>
              setSchemesName(value.toUpperCase()),
            )}

            <View style={styles.fieldWrap}>
              <Text size={12} style={styles.fieldLabel}>
                Scheme Type
              </Text>
              {renderChipGroup(
                [
                  {id: 'product_based', name: 'Product Based'},
                  {id: 'order_based', name: 'Order Based'},
                ],
                schemeType,
                value => setSchemeType(value as 'product_based' | 'order_based'),
              )}
            </View>

            <View style={styles.dateGrid}>
              <Pressable onPress={() => setShowStartDatePicker(true)} style={styles.dateCard}>
                <Text size={11} style={styles.fieldLabel}>
                  Start Date
                </Text>
                <Text size={13} semibold style={styles.dateValue}>
                  {formatDisplayDate(startDate)}
                </Text>
                <Ionicons name="calendar-outline" size={18} color="rgba(255,255,255,0.55)" />
              </Pressable>

              <Pressable onPress={() => setShowEndDatePicker(true)} style={styles.dateCard}>
                <Text size={11} style={styles.fieldLabel}>
                  End Date
                </Text>
                <Text size={13} semibold style={styles.dateValue}>
                  {formatDisplayDate(endDate)}
                </Text>
                <Ionicons name="calendar-outline" size={18} color="rgba(255,255,255,0.55)" />
              </Pressable>
            </View>

            <Pressable onPress={() => void openPicker('location')} style={styles.selectorCard}>
              <View style={{flex: 1}}>
                <Text size={12} style={styles.fieldLabel}>
                  Location
                </Text>
                <Text size={13} semibold style={locationName ? styles.selectorValue : styles.selectorPlaceholder}>
                  {locationName || 'Select location'}
                </Text>
              </View>
              <Ionicons name="chevron-down" size={18} color="rgba(255,255,255,0.55)" />
            </Pressable>

            <Pressable onPress={() => void openPicker('zone')} style={styles.selectorCard}>
              <View style={{flex: 1}}>
                <Text size={12} style={styles.fieldLabel}>
                  Zone
                </Text>
                <Text size={13} semibold style={zoneName ? styles.selectorValue : styles.selectorPlaceholder}>
                  {zoneName || 'Select zone'}
                </Text>
              </View>
              <Ionicons name="chevron-down" size={18} color="rgba(255,255,255,0.55)" />
            </Pressable>

            <View style={styles.fieldWrap}>
              <Text size={12} style={styles.fieldLabel}>
                Active Status
              </Text>
              {renderChipGroup(
                [
                  {id: 'Yes', name: 'Yes'},
                  {id: 'No', name: 'No'},
                ],
                active,
                value => setActive(value as 'Yes' | 'No'),
              )}
            </View>
          </View>

          <View style={styles.linesHeader}>
            <View>
              <Text size={16} semibold style={styles.sectionTitle}>
                Scheme Lines
              </Text>
              <Text size={11} style={styles.headerSubtitle}>
                Build one or more rule lines for the scheme
              </Text>
            </View>
            <Pressable onPress={addLine} style={styles.addLineBtn}>
              <Ionicons name="add" size={16} color="#FFFFFF" />
              <Text size={12} semibold style={styles.primaryButtonText}>
                Add Line
              </Text>
            </Pressable>
          </View>

          {lines.map((line, index) => (
            <View key={line.local_id} style={styles.glassCardSoft}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.lineTitleWrap}>
                  <View style={[styles.lineIndexDot, {backgroundColor: ACCENT}]}>
                    <Text size={11} semibold style={styles.lineIndexText}>
                      {index + 1}
                    </Text>
                  </View>
                  <Text size={14} semibold style={styles.sectionTitle}>
                    Line {index + 1}
                  </Text>
                </View>
                <Pressable
                  onPress={() => removeLine(line.local_id)}
                  disabled={lines.length === 1}
                  style={[styles.removeBtn, lines.length === 1 && styles.removeBtnDisabled]}>
                  <Ionicons name="trash-outline" size={18} color="#FFFFFF" />
                </Pressable>
              </View>

              {schemeType === 'product_based' && (
                <>
                  <Pressable onPress={() => void openPicker('product', line.local_id)} style={styles.selectorCard}>
                    <View style={{flex: 1}}>
                      <Text size={12} style={styles.fieldLabel}>
                        Product
                      </Text>
                      <Text
                        size={13}
                        semibold
                        style={line.product_name ? styles.selectorValue : styles.selectorPlaceholder}>
                        {line.product_name || 'Select product'}
                      </Text>
                    </View>
                    <Ionicons name="cube-outline" size={18} color="rgba(255,255,255,0.55)" />
                  </Pressable>

                  <View style={styles.fieldWrap}>
                    <Text size={12} style={styles.fieldLabel}>
                      Scheme Base
                    </Text>
                    {renderChipGroup(masters?.scheme_base_options || [], line.scheme_base, value =>
                      updateLine(line.local_id, {scheme_base: value}),
                    )}
                  </View>
                </>
              )}

              <View style={styles.fieldWrap}>
                <Text size={12} style={styles.fieldLabel}>
                  Schemes Type
                </Text>
                {renderChipGroup(masters?.line_scheme_type_options || [], line.schemes_type, value =>
                  updateLine(line.local_id, {
                    schemes_type: value,
                    gift_product_id: value === 'Gift' ? line.gift_product_id : null,
                    gift_product_name: value === 'Gift' ? line.gift_product_name : '',
                    gift_product_qty: value === 'Gift' ? line.gift_product_qty : '',
                  }),
                )}
              </View>

              <Pressable onPress={() => void openPicker('gift_product', line.local_id)} style={styles.selectorCard}>
                <View style={{flex: 1}}>
                  <Text size={12} style={styles.fieldLabel}>
                    Gift Product
                  </Text>
                  <Text
                    size={13}
                    semibold
                    style={line.gift_product_name ? styles.selectorValue : styles.selectorPlaceholder}>
                    {line.gift_product_name || 'Select gift product'}
                  </Text>
                </View>
                <Ionicons name="gift-outline" size={18} color="rgba(255,255,255,0.55)" />
              </Pressable>

              {line.schemes_type === 'Gift' &&
                renderFormField(
                  'Gift Quantity',
                  line.gift_product_qty,
                  'Enter gift quantity',
                  value => updateLine(line.local_id, {gift_product_qty: value}),
                  {keyboardType: 'numeric'},
                )}

              <View style={styles.twoColRow}>
                <View style={styles.twoColItem}>
                  {renderFormField(
                    'Base Value From',
                    line.scheme_base_value_from,
                    'From value',
                    value => updateLine(line.local_id, {scheme_base_value_from: value}),
                    {keyboardType: 'numeric'},
                  )}
                </View>
                <View style={styles.twoColItem}>
                  {renderFormField(
                    'Base Value To',
                    line.scheme_base_value_to,
                    'To value',
                    value => updateLine(line.local_id, {scheme_base_value_to: value}),
                    {keyboardType: 'numeric'},
                  )}
                </View>
              </View>

              {renderFormField(
                'Schemes Type Value',
                line.schemes_type_value,
                'Enter value',
                value => updateLine(line.local_id, {schemes_type_value: value}),
                {keyboardType: 'numeric'},
              )}

              {renderFormField(
                'Comments',
                line.comments,
                'Comments',
                value => updateLine(line.local_id, {comments: value}),
                {multiline: true},
              )}
            </View>
          ))}

          <Pressable onPress={() => void handleSave()} disabled={saving} style={[styles.saveBtn, saving && styles.saveBtnDisabled]}>
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons
                  name={isEditMode ? 'save-outline' : 'checkmark-circle-outline'}
                  size={18}
                  color="#FFFFFF"
                />
                <Text size={14} semibold style={[styles.primaryButtonText, {marginLeft: 8}]}>
                  {isEditMode ? 'Update Scheme' : 'Create Scheme'}
                </Text>
              </>
            )}
          </Pressable>
        </ScrollView>

        {showStartDatePicker && (
          <DateTimePicker
            value={startDate}
            mode="date"
            display="default"
            onChange={(_, selectedDate) => {
              setShowStartDatePicker(false);
              if (selectedDate) {
                setStartDate(selectedDate);
              }
            }}
          />
        )}

        {showEndDatePicker && (
          <DateTimePicker
            value={endDate}
            mode="date"
            display="default"
            onChange={(_, selectedDate) => {
              setShowEndDatePicker(false);
              if (selectedDate) {
                setEndDate(selectedDate);
              }
            }}
          />
        )}

        <Modal visible={pickerVisible} animationType="slide" transparent onRequestClose={() => setPickerVisible(false)}>
          <View style={styles.modalBackdrop}>
            <KeyboardAvoidingView
              style={styles.modalKeyboardWrap}
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <View style={[styles.modalSheet, {paddingBottom: 18 + bottomBarHeight}]}>
                <View style={styles.modalHeader}>
                  <View>
                    <Text size={16} semibold style={styles.headerTitle}>
                      Select {pickerType?.replace('_', ' ') || 'item'}
                    </Text>
                    <Text size={11} style={styles.headerSubtitle}>
                      Search and choose from available options
                    </Text>
                  </View>
                  <Pressable onPress={() => setPickerVisible(false)} style={styles.modalClose}>
                    <Ionicons name="close" size={20} color="rgba(255,255,255,0.75)" />
                  </Pressable>
                </View>

                <View style={styles.searchBar}>
                  <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" />
                  <TextInput
                    value={pickerSearch}
                    onChangeText={setPickerSearch}
                    placeholder="Search"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    style={styles.searchInput}
                    autoCorrect={false}
                  />
                </View>

                {pickerLoading ? (
                  <View style={styles.modalStateWrap}>
                    <ActivityIndicator size="large" color="rgba(255,255,255,0.75)" />
                  </View>
                ) : (
                  <FlatList
                    data={filteredLocalPickerItems}
                    keyExtractor={(item, index) =>
                      String(item.product_id || item.zone_id || item.location_id || index)
                    }
                    renderItem={renderPickerItem}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="none"
                    onEndReached={loadMorePickerItems}
                    onEndReachedThreshold={0.7}
                    ListFooterComponent={
                      <View style={styles.modalFooterWrap}>
                        {pickerLoadingMore ? (
                          <View style={styles.modalFooterLoader}>
                            <ActivityIndicator size="small" color="rgba(255,255,255,0.75)" />
                          </View>
                        ) : pickerHasMore && pickerType !== 'location' && pickerType !== 'zone' ? (
                          <Pressable onPress={loadMorePickerItems} style={styles.loadMoreBtn}>
                            <Text size={12} semibold style={styles.primaryButtonText}>
                              Load More Products
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    }
                    ListEmptyComponent={
                      <View style={styles.modalStateWrap}>
                        <Text size={12} style={styles.stateText}>
                          No items found
                        </Text>
                      </View>
                    }
                  />
                )}
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  gradient: {flex: 1},
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateText: {
    color: TEXT_SECONDARY,
    marginTop: 10,
  },
  errorWrap: {
    flex: 1,
    paddingHorizontal: 14,
  },
  errorText: {
    color: 'rgba(255,255,255,0.78)',
    marginBottom: 16,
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
  headerMeta: {
    flex: 1,
  },
  headerTitle: {
    color: '#FFFFFF',
  },
  headerSubtitle: {
    color: TEXT_SECONDARY,
    marginTop: 2,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  glassCard: {
    backgroundColor: GLASS_BG,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 22,
    padding: 16,
    marginBottom: 16,
  },
  glassCardSoft: {
    backgroundColor: GLASS_BG_SOFT,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 22,
    padding: 16,
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#FFFFFF',
  },
  statusBadge: {
    backgroundColor: 'rgba(139,92,246,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(139,92,246,0.35)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusBadgeText: {
    color: '#C4B5FD',
  },
  fieldWrap: {
    marginBottom: 14,
  },
  fieldLabel: {
    color: TEXT_SECONDARY,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    color: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  textarea: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  chipScrollContent: {
    paddingRight: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: 'rgba(139,92,246,0.28)',
    borderColor: 'rgba(139,92,246,0.55)',
  },
  chipText: {
    color: 'rgba(255,255,255,0.72)',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  dateGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  dateCard: {
    width: '48.5%',
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
    padding: 14,
  },
  dateValue: {
    color: '#FFFFFF',
    marginTop: 4,
    marginBottom: 8,
  },
  selectorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 14,
  },
  selectorValue: {
    color: '#FFFFFF',
    marginTop: 4,
  },
  selectorPlaceholder: {
    color: 'rgba(255,255,255,0.45)',
    marginTop: 4,
  },
  linesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  addLineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ACCENT,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  primaryButton: {
    backgroundColor: ACCENT,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  primaryButtonText: {
    color: '#FFFFFF',
  },
  lineTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lineIndexDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  lineIndexText: {
    color: '#FFFFFF',
  },
  removeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(239,68,68,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtnDisabled: {
    opacity: 0.4,
  },
  twoColRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  twoColItem: {
    width: '48.5%',
  },
  saveBtn: {
    marginTop: 6,
    backgroundColor: SUCCESS,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  saveBtnDisabled: {
    opacity: 0.7,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  modalKeyboardWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '82%',
    backgroundColor: '#1F1B44',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    paddingTop: 16,
    paddingHorizontal: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    paddingVertical: 12,
    marginLeft: 8,
  },
  modalRow: {
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 10,
  },
  modalRowTitle: {
    color: '#FFFFFF',
  },
  modalRowSubtitle: {
    color: TEXT_SECONDARY,
    marginTop: 3,
  },
  modalStateWrap: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFooterLoader: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFooterWrap: {
    paddingTop: 4,
    paddingBottom: 10,
  },
  loadMoreBtn: {
    alignSelf: 'center',
    backgroundColor: ACCENT,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
});

export default SchemeCreate;
