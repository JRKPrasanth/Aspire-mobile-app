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
import TokenService from '../services/tokenService';
import WorkorderService, {MappedProduct} from '../services/WorkorderService';

// ─── Helpers ───────────────────────────────────────────────────────────────────

const formatDate = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const displayDate = (d: Date): string => {
  return d.toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});
};

const SCREEN_GRADIENT = ['#4a1d96', '#1e3a8a', '#312e81'] as const;
const GLASS_BG = 'rgba(255,255,255,0.08)';
const GLASS_BG_SOFT = 'rgba(255,255,255,0.06)';
const GLASS_BORDER = 'rgba(255,255,255,0.16)';
const ACCENT = '#8B5CF6';
const TEXT_SECONDARY = 'rgba(255,255,255,0.65)';

const SHIFT_OPTIONS = ['MORNING', 'AFTERNOON', 'EVENING', 'NIGHT'];

// ─── Selected product line in the form ─────────────────────────────────────────
interface SelectedLine {
  product_id: number;
  product_code: string;
  concatenated_product: string;
  uom_code: string;
  uom_code_id: number;
  qty: string;
}

// ─── Component ─────────────────────────────────────────────────────────────────

const WorkorderCreate = () => {
  const navigation = useNavigation<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  // ── User info ──────────────────────────────────────────────────────────────
  const [createdByName, setCreatedByName] = useState('');
  useEffect(() => {
    TokenService.getUser().then(u => {
      if (u?.first_name) setCreatedByName(u.first_name);
    });
  }, []);

  // ── Form fields (user input) ──────────────────────────────────────────────
  const [shift, setShift] = useState('');
  const [remarks, setRemarks] = useState('');
  const [dueDate, setDueDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d;
  });
  const [showDatePicker, setShowDatePicker] = useState(false);

  // ── Products ───────────────────────────────────────────────────────────────
  const [allProducts, setAllProducts] = useState<MappedProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [showProductModal, setShowProductModal] = useState(false);
  const noProductAccessMessage = 'No products are assigned for your login in this process.';

  // ── Selected product lines ─────────────────────────────────────────────────
  const [selectedLines, setSelectedLines] = useState<SelectedLine[]>([]);

  // ── Save state ─────────────────────────────────────────────────────────────
  const [saving, setSaving] = useState(false);

  // ── Load products on mount ─────────────────────────────────────────────────
  useEffect(() => {
    setProductsLoading(true);
    WorkorderService.getMyProducts()
      .then((res: any) => {
        if (res?.data?.success) {
          setAllProducts(res.data.data ?? []);
        }
      })
      .catch(_err => {
        Alert.alert('Warning', 'Could not load mapped products.');
      })
      .finally(() => setProductsLoading(false));
  }, []);

  // ── Filtered products for search ───────────────────────────────────────────
  const filteredProducts = allProducts.filter(p => {
    const q = productSearch.toLowerCase();
    return (
      p.product_code?.toLowerCase().includes(q) ||
      p.concatenated_product?.toLowerCase().includes(q)
    );
  });

  // ── Open product picker ──────────────────────────────────────────────────
  const openProductModal = useCallback(() => {
    setProductSearch('');
    setShowProductModal(true);
  }, []);

  // Tap a product row → immediately select it and close the modal
  const selectProduct = useCallback((item: MappedProduct) => {
    const existing = selectedLines[0];
    setSelectedLines([{
      product_id: Number(item.product_id),
      product_code: item.product_code,
      concatenated_product: item.concatenated_product,
      uom_code: item.uom_code,
      uom_code_id: Number(item.uom_code_id),
      qty: existing?.product_id === Number(item.product_id) ? existing.qty : '1',
    }]);
    setShowProductModal(false);
  }, [selectedLines]);

  const updateQty = useCallback((product_id: number, value: string) => {
    setSelectedLines(prev =>
      prev.map(l => (l.product_id === product_id ? {...l, qty: value} : l)),
    );
  }, []);

  const removeProduct = useCallback((product_id: number) => {
    setSelectedLines(prev => prev.filter(l => l.product_id !== product_id));
  }, []);

  const isSaveDisabled = saving || selectedLines.length === 0;

  // ── Save workorder ─────────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    if (selectedLines.length === 0) {
      Alert.alert('Validation', 'Please select at least one product.');
      return;
    }
    if (!dueDate || Number.isNaN(dueDate.getTime())) {
      Alert.alert('Validation', 'Please select a valid due date.');
      return;
    }
    for (const line of selectedLines) {
      const q = parseFloat(line.qty);
      if (!line.qty || isNaN(q) || q <= 0) {
        Alert.alert('Validation', `Enter a valid quantity for ${line.product_code}.`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        shift: shift || '',
        remarks,
        lines: selectedLines.map(l => ({
          product_id: l.product_id,
          qty: parseFloat(l.qty),
          uom_code_id: l.uom_code_id,
          due_date: formatDate(dueDate),
        })),
      };

      const res: any = await WorkorderService.createWorkorder(payload);
      if (res?.data?.success) {
        Alert.alert('Success', `Workorder ${res.data.workorder_no} created successfully!`, [
          {text: 'OK', onPress: () => navigation.goBack()},
        ]);
      } else {
        const msg =
          typeof res?.data?.message === 'object'
            ? JSON.stringify(res.data.message)
            : res?.data?.message || 'Could not create workorder.';
        Alert.alert('Error', msg);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'An error occurred.');
    } finally {
      setSaving(false);
    }
  }, [shift, remarks, dueDate, selectedLines, navigation]);

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <KeyboardAvoidingView
      style={{flex: 1}}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <LinearGradient colors={SCREEN_GRADIENT} style={{flex: 1}}>

      {/* Sticky header */}
      <View style={[s.header, {paddingTop: statusBarHeight + 10}]}>
        <Pressable onPress={() => navigation.goBack()} style={s.headerBack}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <Text size={20} semibold style={{color: '#FFFFFF', flex: 1}}>Create Work Order</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{paddingHorizontal: 14, paddingTop: 14, paddingBottom: 40 + bottomBarHeight}}>

          {/* ── Work Order Info ── */}
          <View style={[s.section, {marginBottom: 12}]}>
            <Text size={14} semibold style={{color: '#FFFFFF', marginBottom: 10}}>Work Order Info</Text>
            {([
              ['WO Number', 'AUTO (on save)'],
              ['Source', 'STANDARD'],
              ['WO Date', displayDate(new Date())],
              ['Created By', createdByName || '—'],
            ] as [string, string][]).map(([label, value]) => (
              <View key={label} style={s.fieldRow}>
                <Text size={12} style={{color: TEXT_SECONDARY, flex: 1}}>{label}</Text>
                <Text size={12} semibold style={{color: '#FFFFFF', flex: 2}}>{value}</Text>
              </View>
            ))}
          </View>

          {/* ── Details ── */}
          <View style={[s.section, {marginBottom: 12}]}>
            <Text size={14} semibold style={{color: '#FFFFFF', marginBottom: 10}}>Details</Text>

            {/* Shift chips */}
            <Text size={12} style={{color: TEXT_SECONDARY, marginBottom: 6}}>Shift</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.shiftScrollContent}
              style={{marginBottom: 14}}>
              {SHIFT_OPTIONS.map(opt => (
                <Pressable
                  key={opt}
                  onPress={() => setShift(opt)}
                  style={[s.chip, shift === opt && s.chipActive]}>
                  <Text size={10} semibold style={{color: shift === opt ? '#FFFFFF' : 'rgba(255,255,255,0.7)'}}>
                    {opt}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Remarks */}
            <Text size={12} style={{color: TEXT_SECONDARY, marginBottom: 6}}>Remarks</Text>
            <TextInput
              value={remarks}
              onChangeText={setRemarks}
              placeholder="Enter remarks..."
              placeholderTextColor="rgba(255,255,255,0.4)"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              style={s.textarea}
            />

            {/* Due Date */}
            <Text size={12} style={{color: TEXT_SECONDARY, marginBottom: 6}}>
              {'Due Date '}<Text size={12} style={{color: '#EF4444'}}>*</Text>
            </Text>
            <Pressable onPress={() => setShowDatePicker(true)} style={s.dateRow}>
              <Text size={13} style={{color: '#FFFFFF', flex: 1}}>{displayDate(dueDate)}</Text>
              <Ionicons name="calendar-outline" size={18} color="rgba(255,255,255,0.6)" />
            </Pressable>

            {showDatePicker && (
              <DateTimePicker
                value={dueDate}
                mode="date"
                minimumDate={new Date()}
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={(_e, selected) => {
                  setShowDatePicker(Platform.OS === 'ios');
                  if (selected) setDueDate(selected);
                }}
              />
            )}
          </View>

          {/* ── Products ── */}
          <View style={[s.section, {marginBottom: 12}]}>
            <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 12}}>
              <Text size={14} semibold style={{color: '#FFFFFF', flex: 1}}>Products</Text>
              <Pressable onPress={openProductModal} style={s.addProductBtn}>
                {productsLoading
                  ? <ActivityIndicator color="#fff" size={14} />
                  : <>
                      <Ionicons name="add" size={16} color="#FFFFFF" />
                      <Text size={12} semibold style={{color: '#FFFFFF', marginLeft: 4}}>Select</Text>
                    </>}
              </Pressable>
            </View>

            {selectedLines.length === 0 ? (
              <Text size={12} style={{color: TEXT_SECONDARY}}>
                {allProducts.length === 0 && !productsLoading
                  ? noProductAccessMessage
                  : 'No products selected. Tap "Select" to add.'}
              </Text>
            ) : (
              selectedLines.map(line => (
                <View key={line.product_id} style={s.productCard}>
                  <View style={{flex: 1}}>
                    <Text size={13} semibold style={{color: '#FFFFFF'}}>{line.product_code}</Text>
                    <Text size={11} semibold style={{color: '#FFFFFF', marginTop: 2}} numberOfLines={1}>
                      {line.concatenated_product}
                    </Text>
                    <Text size={11} style={{color: TEXT_SECONDARY}}>{'UOM: '}{line.uom_code}</Text>
                  </View>
                  <View style={{flexDirection: 'row', alignItems: 'center', marginLeft: 10}}>
                    <View>
                      <Text size={10} style={{color: TEXT_SECONDARY, marginBottom: 3}}>Qty</Text>
                      <TextInput
                        value={line.qty}
                        onChangeText={v => updateQty(line.product_id, v)}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        style={s.qtyInput}
                      />
                    </View>
                    <Pressable onPress={() => removeProduct(line.product_id)} style={{marginLeft: 8, padding: 4}}>
                      <Ionicons name="close-circle" size={22} color="#EF4444" />
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>

          {/* Save button */}
          <Pressable
            onPress={handleSave}
            disabled={isSaveDisabled}
            style={[s.saveBtn, isSaveDisabled && {opacity: 0.6}]}>
            {saving
              ? <ActivityIndicator color="#fff" />
              : <Text size={15} semibold style={{color: '#FFFFFF'}}>SAVE WORKORDER</Text>}
          </Pressable>
        </ScrollView>

      {/* Product Multi-Select Modal */}
      <Modal
        visible={showProductModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowProductModal(false)}>
        <KeyboardAvoidingView
          style={{flex: 1}}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end'}}>
            <View style={s.modalSheet}>

              {/* Modal header */}
              <View style={s.modalHeader}>
                <Text size={16} semibold style={{color: '#FFFFFF', flex: 1}}>Select Products</Text>
                <Pressable onPress={() => setShowProductModal(false)} style={{padding: 4}}>
                  <Ionicons name="close" size={22} color="rgba(255,255,255,0.75)" />
                </Pressable>
              </View>

              {/* Search */}
              <View style={s.searchBar}>
                <Ionicons name="search" size={16} color="rgba(255,255,255,0.5)" />
                <TextInput
                  value={productSearch}
                  onChangeText={setProductSearch}
                  placeholder="Search products..."
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  style={s.searchInput}
                />
              </View>

              {/* List */}
              <FlatList
                data={filteredProducts}
                extraData={selectedLines}
                keyExtractor={item => String(item.product_id)}
                style={{flexGrow: 0, maxHeight: 420}}
                contentContainerStyle={{paddingHorizontal: 14, paddingTop: 4, paddingBottom: 14}}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                ListEmptyComponent={
                  <View style={{alignItems: 'center', padding: 16}}>
                    <Text size={12} style={{color: TEXT_SECONDARY}}>
                      {productsLoading
                        ? 'Loading...'
                        : productSearch.trim()
                          ? 'No products found for your search.'
                          : noProductAccessMessage}
                    </Text>
                  </View>
                }
                renderItem={({item}) => {
                  const isSelected = selectedLines.length > 0 &&
                    selectedLines[0].product_id === Number(item.product_id);
                  return (
                    <Pressable
                      onPress={() => selectProduct(item)}
                      style={[s.pickerItem, isSelected && s.pickerItemActive]}>
                      <View style={[s.radioCircle, isSelected && s.radioCircleActive]}>
                        {isSelected && <View style={s.radioDot} />}
                      </View>
                      <View style={{flex: 1}}>
                        <Text size={12} semibold style={{color: '#FFFFFF'}}>{item.product_code}</Text>
                        <Text size={11} semibold style={{color: '#FFFFFF'}} numberOfLines={1}>
                          {item.concatenated_product}
                        </Text>
                        <Text size={10} style={{color: TEXT_SECONDARY}}>{'UOM: '}{item.uom_code}</Text>
                      </View>
                    </Pressable>
                  );
                }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </LinearGradient>
    </KeyboardAvoidingView>
  );
};

const s = StyleSheet.create({
  /* ── Header ── */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.14)',
  },
  headerBack: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center',
    marginRight: 10,
  },
  /* ── Section card ── */
  section: {
    backgroundColor: GLASS_BG,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 16,
    padding: 14,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  /* ── Shift chips ── */
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    marginRight: 8,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  shiftScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: ACCENT,
    borderColor: ACCENT,
  },
  /* ── Inputs ── */
  textarea: {
    backgroundColor: GLASS_BG_SOFT,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 10,
    padding: 10,
    color: '#FFFFFF',
    fontSize: 13,
    minHeight: 70,
    marginBottom: 14,
    textAlignVertical: 'top',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: GLASS_BG_SOFT,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  /* ── Product section ── */
  addProductBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ACCENT,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: GLASS_BG_SOFT,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderLeftWidth: 3,
    borderLeftColor: ACCENT,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  qtyInput: {
    width: 54,
    padding: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
    color: '#FFFFFF',
    textAlign: 'center',
    fontSize: 13,
  },
  /* ── Save button ── */
  saveBtn: {
    backgroundColor: ACCENT,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  /* ── Modal ── */
  modalSheet: {
    backgroundColor: '#1e1b4b',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    margin: 14,
    marginBottom: 6,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    fontSize: 13,
    color: '#FFFFFF',
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 6,
    borderRadius: 10,
    backgroundColor: GLASS_BG_SOFT,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  pickerItemActive: {
    backgroundColor: `${ACCENT}18`,
    borderColor: ACCENT,
  },
  radioCircle: {
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'transparent',
    alignItems: 'center', justifyContent: 'center',
    marginRight: 10,
  },
  radioCircleActive: {
    borderColor: ACCENT,
    backgroundColor: 'transparent',
  },
  radioDot: {
    width: 10, height: 10, borderRadius: 5,
    backgroundColor: ACCENT,
  },
  confirmBtn: {
    backgroundColor: ACCENT,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
});

export default WorkorderCreate;
