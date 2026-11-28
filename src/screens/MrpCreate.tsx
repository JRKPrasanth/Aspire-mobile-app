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
import {useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';

import {Text} from '../components';
import {useAppInsets} from '../hooks/useAppInsets';
import MrpService, {
  BomComponent,
  MrpWorkorderItem,
  WorkorderLineForMrp,
} from '../services/MrpService';

// â”€â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const formatDate = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const displayDate = (d: Date): string =>
  d.toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});

const SCREEN_GRADIENT = ['#4a1d96', '#1e3a8a', '#312e81'] as const;
const GLASS_BG = 'rgba(255,255,255,0.08)';
const GLASS_BG_SOFT = 'rgba(255,255,255,0.06)';
const GLASS_BORDER = 'rgba(255,255,255,0.16)';
const ACCENT = '#8B5CF6';
const TEXT_SECONDARY = 'rgba(255,255,255,0.65)';

// â”€â”€â”€ BOM tree renderer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const BomTree: React.FC<{components: BomComponent[]; depth?: number}> = ({
  components,
  depth = 0,
}) => {
  if (!components || components.length === 0) return null;

  return (
    <>
      {components.map((comp, idx) => (
        <View key={`${comp.product_id}-${idx}`}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              padding: 8,
              marginBottom: 2,
              borderRadius: 6,
              marginLeft: depth * 12,
              backgroundColor: depth === 0 ? 'rgba(139,92,246,0.22)' : 'rgba(255,255,255,0.08)',
              borderLeftWidth: 2,
              borderLeftColor: depth === 0 ? ACCENT : 'rgba(255,255,255,0.35)',
            }}>
            {depth > 0 && (
              <Text size={10} style={{marginRight: 4, color: TEXT_SECONDARY}}>{'\u21b3'}</Text>
            )}
            <View style={{flex: 1}}>
              <Text size={11} semibold style={{color: '#FFFFFF'}} numberOfLines={2}>
                {comp.concatenated_product || comp.product_code}
              </Text>
              <View style={{flexDirection: 'row', marginTop: 2}}>
                <Text size={10} style={{color: TEXT_SECONDARY}}>
                  {'Req: '}
                  <Text size={10} semibold style={{color: '#FFFFFF'}}>{comp.total_qty}</Text>
                  {' '}{comp.uom_code}
                </Text>
                {!!comp.process_name && (
                  <Text size={10} style={{marginLeft: 8, color: TEXT_SECONDARY}}>
                    {'['}{comp.process_name}{']'}
                  </Text>
                )}
              </View>
            </View>
            <View style={{backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 4}}>
              <Text size={9} style={{color: TEXT_SECONDARY}}>{comp.group_name?.replace(' GOODS', '')}</Text>
            </View>
          </View>
          {comp.sub_components && comp.sub_components.length > 0 && (
            <BomTree components={comp.sub_components} depth={depth + 1} />
          )}
        </View>
      ))}
    </>
  );
};
// â”€â”€â”€ Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const MrpCreate = () => {
  const navigation = useNavigation<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const [bomExpanded, setBomExpanded] = useState(false);

  // â”€â”€ Workorder selection â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [workorders, setWorkorders] = useState<MrpWorkorderItem[]>([]);
  const [woLoading, setWoLoading] = useState(false);
  const [woSearch, setWoSearch] = useState('');
  const [woType, setWoType] = useState<'' | 'production' | 'packing'>('');
  const [woSort, setWoSort] = useState<'date_desc' | 'date_asc' | 'wo_asc' | 'wo_desc' | 'name_asc' | 'name_desc'>('date_desc');
  const [showWoPicker, setShowWoPicker] = useState(false);
  const [selectedWo, setSelectedWo] = useState<MrpWorkorderItem | null>(null);

  // â”€â”€ Workorder lines â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [woLines, setWoLines] = useState<WorkorderLineForMrp[]>([]);
  const [linesLoading, setLinesLoading] = useState(false);
  const [selectedLine, setSelectedLine] = useState<WorkorderLineForMrp | null>(null);

  // â”€â”€ Form fields â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [planDate, setPlanDate] = useState<Date>(new Date());
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [endDate, setEndDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d;
  });
  const [remarks, setRemarks] = useState('');

  type DateField = 'plan' | 'start' | 'end';
  const [activeDateField, setActiveDateField] = useState<DateField>('plan');
  const [showDatePicker, setShowDatePicker] = useState(false);

  // â”€â”€ Save state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [saving, setSaving] = useState(false);

  // â”€â”€ Load workorders for MRP â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const loadWorkorders = useCallback(async (search = '') => {
    setWoLoading(true);
    try {
      const res: any = await MrpService.getWorkordersForMrp(1, 50, search);
      if (res?.data?.success) {
        setWorkorders(res.data.data ?? []);
      }
    } catch (_err) {
      Alert.alert('Error', 'Could not load workorders.');
    } finally {
      setWoLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkorders();
  }, [loadWorkorders]);

  // â”€â”€ Select workorder â†’ fetch its lines â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleSelectWo = useCallback(async (wo: MrpWorkorderItem) => {
    setSelectedWo(wo);
    setSelectedLine(null);
    setWoLines([]);
    setShowWoPicker(false);
    setLinesLoading(true);
    try {
      const res: any = await MrpService.getWorkorderLines(wo.workorder_hdr_id);
      if (res?.data?.success) {
        setWoLines(res.data.lines ?? []);
      }
    } catch (_err) {
      Alert.alert('Error', 'Could not load workorder lines.');
    } finally {
      setLinesLoading(false);
    }
  }, []);

  // â”€â”€ Date picker â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const openDatePicker = (field: DateField) => {
    setActiveDateField(field);
    setShowDatePicker(true);
  };

  const handleDateChange = (_: any, date?: Date) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (!date) return;
    if (activeDateField === 'plan') setPlanDate(date);
    else if (activeDateField === 'start') setStartDate(date);
    else setEndDate(date);
  };

  const getActiveDate = (): Date => {
    if (activeDateField === 'plan') return planDate;
    if (activeDateField === 'start') return startDate;
    return endDate;
  };

  // â”€â”€ Save MRP â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleSave = async () => {
    if (!selectedWo) {
      Alert.alert('Validation', 'Please select a work order.');
      return;
    }
    if (!selectedLine) {
      Alert.alert('Validation', 'Please select a product line.');
      return;
    }

    if (selectedLine.bom_components.length === 0) {
      Alert.alert(
        'No BOM Found',
        `No Bill of Materials is defined for "${selectedLine.concatenated_product}". Please define BOM first.`,
      );
      return;
    }

    setSaving(true);
    try {
      const res: any = await MrpService.createMrp({
        workorder_hdr_id:  selectedWo.workorder_hdr_id,
        workorder_line_id: selectedLine.workorder_line_id,
        product_id:        selectedLine.product_id,
        uom_code_id:       selectedLine.uom_code_id,
        production_qty:    Number(selectedLine.qty),
        plan_date:         formatDate(planDate),
        start_date:        formatDate(startDate),
        end_date:          formatDate(endDate),
        remarks,
      });

      if (res?.data?.success) {
        Alert.alert(
          'Success',
          `Production Plan "${res.data.plan_no}" created successfully!`,
          [
            {
              text: 'View List',
              onPress: () => (navigation as any).navigate('MrpList'),
            },
            {
              text: 'Create Another',
              onPress: () => {
                // Reset form
                setSelectedWo(null);
                setSelectedLine(null);
                setWoLines([]);
                setRemarks('');
                setPlanDate(new Date());
                setStartDate(new Date());
                const d = new Date();
                d.setDate(d.getDate() + 7);
                setEndDate(d);
                loadWorkorders();
              },
            },
          ],
        );
      } else {
        Alert.alert('Error', res?.data?.message || 'Failed to create production plan.');
      }
    } catch (_err) {
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // -- Workorder picker modal --
  const renderWoPicker = () => {
    const q = woSearch.toLowerCase();
    const isPack = (wo: MrpWorkorderItem) =>
      wo.product_groups?.includes('FINISHED GOODS') ?? false;

    // 1. text search
    let display = workorders.filter(wo =>
      wo.workorder_no?.toLowerCase().includes(q) ||
      wo.products?.toLowerCase().includes(q),
    );

    // 2. type filter (based on product_groups from API)
    if (woType === 'packing') {
      display = display.filter(isPack);
    } else if (woType === 'production') {
      display = display.filter(wo => !isPack(wo));
    }

    // 3. sort
    display = [...display].sort((a, b) => {
      switch (woSort) {
        case 'date_asc':   return (a.workorder_date ?? '').localeCompare(b.workorder_date ?? '');
        case 'date_desc':  return (b.workorder_date ?? '').localeCompare(a.workorder_date ?? '');
        case 'wo_asc':     return (a.workorder_no ?? '').localeCompare(b.workorder_no ?? '');
        case 'wo_desc':    return (b.workorder_no ?? '').localeCompare(a.workorder_no ?? '');
        case 'name_asc':   return (a.products ?? '').localeCompare(b.products ?? '');
        case 'name_desc':  return (b.products ?? '').localeCompare(a.products ?? '');
        default:           return 0;
      }
    });

    const packCount = workorders.filter(isPack).length;
    const prodCount = workorders.length - packCount;

    return (
      <Modal
        visible={showWoPicker}
        animationType="slide"
        transparent
        onRequestClose={() => setShowWoPicker(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.6)'}}>
          <View style={[s.pickerSheet, {marginTop: statusBarHeight + 60}]}>

            {/* Header */}
            <View style={s.pickerHeader}>
              <View style={{flex: 1}}>
                <Text semibold size={16} style={{color: '#FFFFFF'}}>Select Work Order</Text>
                <Text size={11} style={{color: TEXT_SECONDARY}}>
                  {display.length} of {workorders.length}{' work order'}{workorders.length !== 1 ? 's' : ''}
                </Text>
              </View>
              <Pressable onPress={() => setShowWoPicker(false)} style={s.pickerClose}>
                <Ionicons name="close" size={20} color="rgba(255,255,255,0.8)" />
              </Pressable>
            </View>

            {/* Search */}
            <View style={s.pickerSearch}>
              <Ionicons name="search" size={16} color="rgba(255,255,255,0.4)" />
              <TextInput
                placeholder="Search WO no, products..."
                value={woSearch}
                onChangeText={setWoSearch}
                style={s.pickerSearchInput}
                placeholderTextColor="rgba(255,255,255,0.4)"
              />
              {woSearch.length > 0 && (
                <Pressable onPress={() => setWoSearch('')}>
                  <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.4)" />
                </Pressable>
              )}
            </View>

            {/* Type tabs: ALL | Production | Packing */}
            <View style={{flexDirection: 'row', marginHorizontal: 12, marginBottom: 8, gap: 6}}>
              {([
                {t: '' as const,           label: 'ALL',        count: workorders.length, clr: ACCENT},
                {t: 'production' as const, label: 'Production', count: prodCount,          clr: ACCENT},
                {t: 'packing' as const,    label: 'Packing',    count: packCount,          clr: '#F59E0B'},
              ]).map(({t, label, count, clr}) => {
                const active = woType === t;
                return (
                  <Pressable
                    key={String(t)}
                    onPress={() => { setWoType(t); setWoSearch(''); }}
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
                    <Text size={9} style={{color: active ? clr : 'rgba(255,255,255,0.3)', marginTop: 1}}>{count}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Sort row — individual buttons like JobCardCreate */}
            <View style={{flexDirection: 'row', alignItems: 'center', marginHorizontal: 12, marginBottom: 8, gap: 5, flexWrap: 'wrap'}}>
              <Ionicons name="swap-vertical" size={13} color="rgba(255,255,255,0.4)" />
              <Text size={10} style={{color: 'rgba(255,255,255,0.4)', marginRight: 2}}>Sort:</Text>
              {([
                {key: 'date_desc' as const, label: 'Date \u2193'},
                {key: 'date_asc'  as const, label: 'Date \u2191'},
                {key: 'wo_asc'   as const,  label: 'WO \u2191'},
                {key: 'wo_desc'  as const,  label: 'WO \u2193'},
                {key: 'name_asc' as const,  label: 'Name \u2191'},
                {key: 'name_desc' as const, label: 'Name \u2193'},
              ]).map(opt => {
                const active = woSort === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => setWoSort(opt.key)}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 6,
                      backgroundColor: active ? 'rgba(139,92,246,0.3)' : 'rgba(255,255,255,0.05)',
                      borderWidth: 1,
                      borderColor: active ? ACCENT : 'rgba(255,255,255,0.1)',
                    }}>
                    <Text size={10} semibold style={{color: active ? '#C4B5FD' : 'rgba(255,255,255,0.4)'}}>{opt.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {woLoading ? (
              <View style={{flex: 1, justifyContent: 'center', alignItems: 'center'}}>
                <ActivityIndicator size="large" color={ACCENT} />
              </View>
            ) : (
              <FlatList
                data={display}
                keyExtractor={item => String(item.workorder_hdr_id)}
                contentContainerStyle={{padding: 12}}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={
                  <View style={{alignItems: 'center', padding: 24}}>
                    <Ionicons name="search-outline" size={36} color="rgba(255,255,255,0.2)" />
                    <Text size={13} style={{color: TEXT_SECONDARY, marginTop: 8}}>No work orders found.</Text>
                  </View>
                }
                renderItem={({item}) => {
                  const isPackingCard = isPack(item);
                  const cardClr = isPackingCard ? '#F59E0B' : ACCENT;
                  return (
                    <Pressable onPress={() => handleSelectWo(item)} style={[s.woCard, {borderLeftColor: cardClr}]}>
                      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4}}>
                        <Text semibold size={14} style={{color: '#FFFFFF', flex: 1}}>{item.workorder_no}</Text>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                          <View style={{backgroundColor: `${cardClr}25`, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5}}>
                            <Text size={9} semibold style={{color: cardClr}}>{isPackingCard ? 'PACKING' : 'PRODUCTION'}</Text>
                          </View>
                          <View style={s.lineBadge}>
                            <Text size={10} semibold style={{color: ACCENT}}>
                              {item.unplanned_lines}{' line'}{item.unplanned_lines !== 1 ? 's' : ''}
                            </Text>
                          </View>
                        </View>
                      </View>
                      <Text size={12} style={{color: TEXT_SECONDARY}} numberOfLines={2}>{item.products}</Text>
                      <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 4}}>
                        <Text size={11} style={{color: TEXT_SECONDARY}}>
                          {'Due: '}
                          <Text size={11} semibold style={{color: 'rgba(255,255,255,0.75)'}}>{item.due_date?.slice(0, 10) || '\u2014'}</Text>
                        </Text>
                        <Text size={11} style={{color: TEXT_SECONDARY}}>
                          {'WO Date: '}
                          <Text size={11} semibold style={{color: 'rgba(255,255,255,0.75)'}}>{item.workorder_date?.slice(0, 10) || '\u2014'}</Text>
                        </Text>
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
  };
  // â”€â”€ Main render â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const planColor = selectedLine?.group_name === 'FINISHED GOODS' ? '#F59E0B' : ACCENT;

  return (
    <LinearGradient colors={SCREEN_GRADIENT} style={{flex: 1}}>
      {/* â”€â”€ Header â”€â”€ */}
      <View style={[s.header, {paddingTop: statusBarHeight + 10, paddingBottom: 10}]}>
        <Pressable onPress={() => navigation.goBack()} style={s.headerBack}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <View style={{flex: 1, marginLeft: 10}}>
          <Text semibold size={17} style={{color: '#FFFFFF'}}>Create MRP Plan</Text>
          <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>Material Requirement Plan</Text>
        </View>
        {selectedLine && (
          <View style={{backgroundColor: `${planColor}25`, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8}}>
            <Text size={10} semibold style={{color: planColor}}>
              {selectedLine.group_name === 'FINISHED GOODS' ? 'PACKING' : 'PRODUCTION'}
            </Text>
          </View>
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{paddingHorizontal: 16, paddingTop: 12, paddingBottom: bottomBarHeight + 24}}>

        {/* â”€â”€ STEP 1: Workorder Selection â”€â”€ */}
        <View style={s.section}>
          <Text size={11} semibold style={{color: ACCENT, marginBottom: 8}}>STEP 1 â€” SELECT WORK ORDER</Text>
          <Pressable onPress={() => setShowWoPicker(true)} style={s.selectorRow}>
            {selectedWo ? (
              <View style={{flex: 1}}>
                <Text semibold size={13} style={{color: '#FFFFFF'}}>{selectedWo.workorder_no}</Text>
                <Text size={11} style={{color: TEXT_SECONDARY}} numberOfLines={1}>{selectedWo.products}</Text>
              </View>
            ) : (
              <Text size={13} style={{color: 'rgba(255,255,255,0.3)', flex: 1}}>Select a work orderâ€¦</Text>
            )}
            <Ionicons name="chevron-down" size={18} color="rgba(255,255,255,0.4)" style={{marginLeft: 8}} />
          </Pressable>
        </View>

        {/* â”€â”€ STEP 2: Select Product Line â”€â”€ */}
        {linesLoading ? (
          <View style={[s.section, {alignItems: 'center'}]}>
            <ActivityIndicator size="small" color={ACCENT} />
            <Text size={12} style={{color: TEXT_SECONDARY, marginTop: 8}}>Loading lines...</Text>
          </View>
        ) : selectedWo && woLines.length > 0 ? (
          <View style={s.section}>
            <Text size={11} semibold style={{color: ACCENT, marginBottom: 8}}>STEP 2 â€” SELECT PRODUCT LINE</Text>
            {woLines.map(line => {
              const isSel = selectedLine?.workorder_line_id === line.workorder_line_id;
              return (
                <Pressable key={line.workorder_line_id} onPress={() => setSelectedLine(line)}
                  style={[s.lineCard, isSel && s.lineCardSelected]}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2}}>
                    <Text semibold size={13} style={{color: '#FFFFFF', flex: 1}} numberOfLines={1}>{line.product_code}</Text>
                    {isSel && <Ionicons name="checkmark-circle" size={18} color={ACCENT} />}
                  </View>
                  <Text size={11} style={{color: TEXT_SECONDARY}} numberOfLines={2}>{line.concatenated_product}</Text>
                  <View style={{flexDirection: 'row', marginTop: 4}}>
                    <Text size={11} style={{color: TEXT_SECONDARY}}>
                      Qty: <Text size={11} semibold style={{color: '#FFFFFF'}}>{line.qty}</Text> {line.uom_code}
                    </Text>
                    <Text size={11} style={{color: TEXT_SECONDARY, marginLeft: 12}}>
                      Due: {line.due_date?.slice(0, 10) || 'â€”'}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : selectedWo && !linesLoading ? (
          <View style={[s.section, {alignItems: 'center'}]}>
            <Ionicons name="checkmark-circle-outline" size={32} color="rgba(255,255,255,0.5)" />
            <Text size={12} style={{color: TEXT_SECONDARY, marginTop: 8}}>All lines in this work order are already planned.</Text>
          </View>
        ) : null}

        {/* -- BOM Auto-Preview -- */}
        {selectedLine && (
          <View style={s.section}>
            <Pressable
              onPress={() => setBomExpanded(prev => !prev)}
              style={{flexDirection: 'row', alignItems: 'center', marginBottom: bomExpanded ? 10 : 0}}>
              <Text size={11} semibold style={{color: ACCENT, flex: 1}}>AUTO-FETCHED MATERIALS (BOM)</Text>
              <View style={{flexDirection: 'row', alignItems: 'center'}}>
                {selectedLine.bom_components.length > 0 && (
                  <Text size={10} style={{color: TEXT_SECONDARY, marginRight: 6}}>
                    {selectedLine.bom_components.length}{' item'}{selectedLine.bom_components.length !== 1 ? 's' : ''}
                  </Text>
                )}
                <Ionicons
                  name={bomExpanded ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={TEXT_SECONDARY}
                />
              </View>
            </Pressable>

            {bomExpanded && (
              selectedLine.bom_components.length === 0 ? (
                <View style={{alignItems: 'center', paddingVertical: 8}}>
                  <Ionicons name="alert-circle-outline" size={28} color="#F87171" />
                  <Text size={12} style={{color: '#F87171', textAlign: 'center', marginTop: 6}}>
                    {'No BOM defined for this product.\nPlease define BOM before creating MRP.'}
                  </Text>
                </View>
              ) : (
                <BomTree components={selectedLine.bom_components} />
              )
            )}

            {!bomExpanded && selectedLine.bom_components.length === 0 && (
              <Text size={11} style={{color: '#F87171', marginTop: 4}}>{'\u26a0 No BOM defined \u2014 tap to expand'}</Text>
            )}
          </View>
        )}

        {/* â”€â”€ STEP 3: Plan Details â”€â”€ */}
        {selectedLine && selectedLine.bom_components.length > 0 && (
          <View style={s.section}>
            <Text size={11} semibold style={{color: ACCENT, marginBottom: 8}}>STEP 3 â€” PLAN DETAILS</Text>

            {/* Plan No â€” read only */}
            <View style={s.fieldWrap}>
              <Text size={11} style={s.fieldLabel}>Plan No</Text>
              <View style={s.fieldRow}>
                <Ionicons name="document-text-outline" size={15} color="rgba(255,255,255,0.4)" style={{marginRight: 8}} />
                <Text size={13} style={{color: 'rgba(255,255,255,0.4)', flex: 1}}>Auto Generated</Text>
              </View>
            </View>

            {/* WO Reference */}
            <View style={s.fieldWrap}>
              <Text size={11} style={s.fieldLabel}>WO Reference No</Text>
              <View style={s.fieldRow}>
                <Ionicons name="link-outline" size={15} color="rgba(255,255,255,0.4)" style={{marginRight: 8}} />
                <Text size={13} style={{color: '#FFFFFF', flex: 1}}>{selectedWo?.workorder_no || 'â€”'}</Text>
              </View>
            </View>

            {/* Plan Date */}
            <View style={s.fieldWrap}>
              <Text size={11} style={s.fieldLabel}>
                <Text size={11} style={{color: '#F87171'}}>* </Text>Plan Date
              </Text>
              <Pressable onPress={() => openDatePicker('plan')} style={s.fieldRow}>
                <Ionicons name="calendar-outline" size={15} color="rgba(255,255,255,0.4)" style={{marginRight: 8}} />
                <Text size={13} style={{color: '#FFFFFF', flex: 1}}>{displayDate(planDate)}</Text>
                <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.3)" />
              </Pressable>
            </View>

            {/* Start Date */}
            <View style={s.fieldWrap}>
              <Text size={11} style={s.fieldLabel}>
                <Text size={11} style={{color: '#F87171'}}>* </Text>Start Date
              </Text>
              <Pressable onPress={() => openDatePicker('start')} style={s.fieldRow}>
                <Ionicons name="calendar-outline" size={15} color="rgba(255,255,255,0.4)" style={{marginRight: 8}} />
                <Text size={13} style={{color: '#FFFFFF', flex: 1}}>{displayDate(startDate)}</Text>
                <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.3)" />
              </Pressable>
            </View>

            {/* End Date */}
            <View style={s.fieldWrap}>
              <Text size={11} style={s.fieldLabel}>
                <Text size={11} style={{color: '#F87171'}}>* </Text>End Date
              </Text>
              <Pressable onPress={() => openDatePicker('end')} style={s.fieldRow}>
                <Ionicons name="calendar-outline" size={15} color="rgba(255,255,255,0.4)" style={{marginRight: 8}} />
                <Text size={13} style={{color: '#FFFFFF', flex: 1}}>{displayDate(endDate)}</Text>
                <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.3)" />
              </Pressable>
            </View>

            {/* Remarks */}
            <View style={s.fieldWrap}>
              <Text size={11} style={s.fieldLabel}>Remarks</Text>
              <TextInput
                value={remarks}
                onChangeText={setRemarks}
                placeholder="Optional remarks..."
                multiline
                numberOfLines={3}
                style={s.remarksInput}
                placeholderTextColor="rgba(255,255,255,0.3)"
              />
            </View>
          </View>
        )}

        {/* â”€â”€ Save Button â”€â”€ */}
        {selectedLine && selectedLine.bom_components.length > 0 && (
          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={[s.saveBtn, saving && {opacity: 0.6}]}>
            {saving ? (
              <View style={{flexDirection: 'row', alignItems: 'center'}}>
                <ActivityIndicator size="small" color="#fff" style={{marginRight: 8}} />
                <Text semibold size={15} style={{color: '#FFFFFF'}}>Creating MRP Plan...</Text>
              </View>
            ) : (
              <Text semibold size={15} style={{color: '#FFFFFF'}}>Create MRP Plan</Text>
            )}
          </Pressable>
        )}
      </ScrollView>

      {renderWoPicker()}

      {showDatePicker && (
        <DateTimePicker
          value={getActiveDate()}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={handleDateChange}
          onTouchCancel={() => setShowDatePicker(false)}
        />
      )}
    </LinearGradient>
  );
};

// â”€â”€â”€ Styles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 12,
  },
  lineCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 12,
    marginBottom: 8,
  },
  lineCardSelected: {
    borderColor: ACCENT,
    backgroundColor: 'rgba(139,92,246,0.1)',
  },
  fieldWrap: {
    marginBottom: 10,
  },
  fieldLabel: {
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 4,
    fontWeight: '600',
    fontSize: 11,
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
  remarksInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#FFFFFF',
    textAlignVertical: 'top',
    minHeight: 70,
  },
  saveBtn: {
    backgroundColor: ACCENT,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 8,
  },
  pickerSheet: {
    flex: 1,
    backgroundColor: '#1e1b4b',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  pickerClose: {
    width: 32, height: 32, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center',
  },
  pickerSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    marginHorizontal: 12,
    marginVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  pickerSearchInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 14,
    color: '#FFFFFF',
  },
  woCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderLeftWidth: 3,
    borderLeftColor: ACCENT,
    padding: 14,
    marginBottom: 8,
  },
  lineBadge: {
    backgroundColor: 'rgba(139,92,246,0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
});

export default MrpCreate;
