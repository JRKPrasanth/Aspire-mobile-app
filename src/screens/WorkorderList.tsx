import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {Text} from '../components';
import {useAppInsets} from '../hooks/useAppInsets';
import WorkorderService, {
  WorkorderDetail,
  WorkorderLine,
  WorkorderListItem,
} from '../services/WorkorderService';

// ─── Helpers ────────────────────────────────────────────────────────────────────

const fmtDate = (dateStr: string): string => {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

const SCREEN_GRADIENT = ['#4a1d96', '#1e3a8a', '#312e81'] as const;
const GLASS_BG = 'rgba(255,255,255,0.08)';
const GLASS_BORDER = 'rgba(255,255,255,0.16)';
const ACCENT = '#8B5CF6';
const TEXT_SECONDARY = 'rgba(255,255,255,0.65)';

// ─── Component ──────────────────────────────────────────────────────────────────

const WorkorderList = () => {
  const navigation = useNavigation<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  // ── List state ─────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [workorders, setWorkorders] = useState<WorkorderListItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [searchText, setSearchText] = useState('');
  const momentumEnded = React.useRef(false);

  // ── Detail modal ───────────────────────────────────────────────────────────
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<WorkorderDetail | null>(null);
  const [showDetail, setShowDetail] = useState(false);

  // ── Fetch list ─────────────────────────────────────────────────────────────
  const fetchWorkorders = useCallback(
    async (fetchPage: number = 1, append: boolean = false) => {
      if (!append) setLoading(true);

      try {
        const res: any = await WorkorderService.getWorkorders(fetchPage, 20, searchText);
        const data = res?.data;

        if (data?.success) {
          const items: WorkorderListItem[] = data.data ?? [];
          setWorkorders(prev => (append ? [...prev, ...items] : items));
          const lp = data.pagination?.last_page ?? 1;
          setHasMore(fetchPage < lp);
        }
      } catch (_err) {
        // silently fail – list shows empty state
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [searchText],
  );

  useFocusEffect(
    useCallback(() => {
      setPage(1);
      setHasMore(true);
      fetchWorkorders(1, false);
    }, [fetchWorkorders]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    setPage(1);
    setHasMore(true);
    fetchWorkorders(1, false);
  };

  const loadMore = () => {
    if (!hasMore || loadingMore || loading) return;
    if (momentumEnded.current) return;
    momentumEnded.current = true;
    const next = page + 1;
    setPage(next);
    setLoadingMore(true);
    fetchWorkorders(next, true);
  };

  const handleSearch = (text: string) => {
    setSearchText(text);
  };

  const applySearch = () => {
    setPage(1);
    setHasMore(true);
    fetchWorkorders(1, false);
  };

  // ── View detail ────────────────────────────────────────────────────────────
  const openDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    setShowDetail(true);
    setSelectedDetail(null);
    try {
      const res: any = await WorkorderService.getWorkorderById(id);
      if (res?.data?.success) {
        setSelectedDetail(res.data.data);
      }
    } catch (_err) {
      // modal will show empty state
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // ── Render item ───────────────────────────────────────────────────────────

  const renderWorkorderCard = ({item}: {item: WorkorderListItem}) => (
    <Pressable
      onPress={() => openDetail(item.workorder_hdr_id)}
      style={({pressed}) => [{opacity: pressed ? 0.75 : 1}]}>
      <View style={w.card}>
        {/* Top row: WO number + source badge */}
        <View style={w.cardRow}>
          <Text size={14} semibold style={{color: '#FFFFFF', flex: 1}} numberOfLines={1}>
            {item.workorder_no}
          </Text>
          <View style={[w.badge, {backgroundColor: `${ACCENT}20`}]}>
            <Text size={10} semibold style={{color: ACCENT}}>{item.source}</Text>
          </View>
        </View>

        {/* Info rows */}
        <View style={[w.cardRow, {marginTop: 8}]}>
          <View style={w.cardCol}>
            <Text size={10} style={w.colLabel}>WO Date</Text>
            <Text size={12} semibold style={{color: '#FFFFFF'}}>{fmtDate(item.workorder_date)}</Text>
          </View>
          <View style={[w.cardCol, {alignItems: 'center'}]}>
            <Text size={10} style={w.colLabel}>Shift</Text>
            <Text size={12} semibold style={{color: '#FFFFFF'}}>{item.shift || '—'}</Text>
          </View>
          <View style={[w.cardCol, {alignItems: 'flex-end'}]}>
            <Text size={10} style={w.colLabel}>Created By</Text>
            <Text size={12} semibold style={{color: '#FFFFFF'}} numberOfLines={1}>{item.created_by_name || '—'}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );

  // ── Detail Modal ───────────────────────────────────────────────────────────

  const renderDetailModal = () => {
    const wo = selectedDetail?.workorder;
    const lines: WorkorderLine[] = selectedDetail?.lines ?? [];

    return (
      <Modal
        visible={showDetail}
        animationType="slide"
        transparent
        onRequestClose={() => setShowDetail(false)}>
        <KeyboardAvoidingView
          style={{flex: 1}}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.55)'}}>
            <View style={[w.modalSheet, {marginTop: statusBarHeight + 12}]}>

              {/* Modal Header */}
              <View style={w.modalHeader}>
                <Text size={16} semibold style={{color: '#FFFFFF', flex: 1}}>Work Order Details</Text>
                <Pressable onPress={() => setShowDetail(false)} style={{padding: 4}}>
                  <Ionicons name="close" size={22} color="rgba(255,255,255,0.75)" />
                </Pressable>
              </View>

              {detailLoading ? (
                <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
                  <ActivityIndicator size="large" color="rgba(255,255,255,0.7)" />
                </View>
              ) : !wo ? (
                <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
                  <Text size={13} style={{color: TEXT_SECONDARY}}>Could not load details.</Text>
                </View>
              ) : (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  nestedScrollEnabled
                  contentContainerStyle={{padding: 14, paddingBottom: 14 + bottomBarHeight}}>

                  {/* WO Info */}
                  <View style={[w.section, {marginBottom: 12}]}>
                    <Text size={14} semibold style={{color: '#FFFFFF', marginBottom: 10}}>Work Order Info</Text>
                    {[
                      ['WO Number',   wo.workorder_no],
                      ['Date',        fmtDate(wo.workorder_date)],
                      ['Source',      wo.source],
                      ['Shift',       wo.shift || '—'],
                      ['SO Ref No',   wo.so_reference_number || '—'],
                      ['Remarks',     wo.remarks || '—'],
                      ['Created By',  wo.created_by_name || '—'],
                    ].map(([label, value]) => (
                      <View key={label} style={w.fieldRow}>
                        <Text size={12} style={{color: TEXT_SECONDARY, flex: 1}}>{label}</Text>
                        <Text size={12} semibold style={{flex: 2, color: '#FFFFFF'}} numberOfLines={2}>
                          {value || '—'}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Product Lines */}
                  <View style={w.section}>
                    <Text size={14} semibold style={{color: '#FFFFFF', marginBottom: 10}}>
                      Product Lines ({lines.length})
                    </Text>
                    {lines.length === 0 ? (
                      <Text size={12} style={{color: TEXT_SECONDARY}}>No line items found.</Text>
                    ) : (
                      lines.map((line: WorkorderLine) => (
                        <View key={line.workorder_line_id} style={[w.lineCard, {borderLeftColor: ACCENT}]}>
                          <View style={[w.cardRow, {marginBottom: 6}]}>
                            <Text size={12} semibold style={{flex: 1, color: '#FFFFFF'}} numberOfLines={1}>
                              {line.product_code}
                            </Text>
                            <Text size={11} style={{color: TEXT_SECONDARY}}>Line #{line.line_no}</Text>
                          </View>
                          <Text size={11} style={{color: TEXT_SECONDARY, marginBottom: 6}} numberOfLines={2}>
                            {line.concatenated_product}
                          </Text>
                          <View style={w.cardRow}>
                            <Text size={11} style={{color: TEXT_SECONDARY}}>
                              {'Qty: '}
                              <Text size={11} semibold style={{color: '#FFFFFF'}}>{line.qty}</Text>
                            </Text>
                            <Text size={11} style={{color: TEXT_SECONDARY, marginHorizontal: 12}}>
                              {'UOM: '}
                              <Text size={11} semibold style={{color: '#FFFFFF'}}>{line.uom_code}</Text>
                            </Text>
                            <Text size={11} style={{color: TEXT_SECONDARY}}>
                              {'Due: '}
                              <Text size={11} semibold style={{color: '#FFFFFF'}}>{fmtDate(line.due_date)}</Text>
                            </Text>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                </ScrollView>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    );
  };

  // ─── Render ────────────────────────────────────────────────────────────────

  if (loading && workorders.length === 0) {
    return (
      <LinearGradient colors={SCREEN_GRADIENT} style={{flex: 1}}>
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
          <ActivityIndicator size="large" color="rgba(255,255,255,0.7)" />
          <Text size={13} style={{color: TEXT_SECONDARY, marginTop: 10}}>Loading work orders...</Text>
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={SCREEN_GRADIENT} style={{flex: 1}}>

      {/* Sticky header */}
      <View style={[w.header, {paddingTop: statusBarHeight + 10}]}>
        <Pressable onPress={() => navigation.goBack()} style={w.headerBack}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <View style={{flex: 1}}>
          <Text size={20} semibold style={{color: '#FFFFFF'}}>Work Orders</Text>
          {workorders.length > 0 && (
            <Text size={12} style={{color: TEXT_SECONDARY}}>
              {workorders.length} work orders
            </Text>
          )}
        </View>
        <Pressable
          onPress={() => navigation.navigate('WorkorderCreate')}
          style={w.addBtn}>
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text size={12} semibold style={{color: '#FFFFFF', marginLeft: 4}}>New</Text>
        </Pressable>
      </View>

      {/* Content */}
      <FlatList
        data={workorders}
        renderItem={renderWorkorderCard}
        keyExtractor={item => String(item.workorder_hdr_id)}
        contentContainerStyle={{paddingHorizontal: 14, paddingBottom: 20 + bottomBarHeight}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[ACCENT]}
            tintColor="rgba(255,255,255,0.65)"
          />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.1}
        onMomentumScrollBegin={() => { momentumEnded.current = false; }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={w.searchBar}>
            <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" />
            <TextInput
              placeholder="Search by WO number, shift..."
              value={searchText}
              onChangeText={setSearchText}
              onSubmitEditing={applySearch}
              returnKeyType="search"
              style={w.searchInput}
              placeholderTextColor="rgba(255,255,255,0.4)"
            />
            {searchText.length > 0 && (
              <Pressable onPress={() => { setSearchText(''); applySearch(); }}>
                <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.5)" />
              </Pressable>
            )}
          </View>
        }
        ListEmptyComponent={
          <View style={{alignItems: 'center', marginTop: 40}}>
            <Ionicons name="construct-outline" size={64} color="rgba(255,255,255,0.35)" />
            <Text size={13} style={{color: 'rgba(255,255,255,0.75)', marginTop: 12}}>No work orders found</Text>
          </View>
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{alignItems: 'center', padding: 12}}>
              <ActivityIndicator size="small" color="rgba(255,255,255,0.65)" />
            </View>
          ) : null
        }
      />

      {renderDetailModal()}
    </LinearGradient>
  );
};

const w = StyleSheet.create({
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ACCENT,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  /* ── Search ── */
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    marginTop: 14,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 14,
    color: '#FFFFFF',
  },
  /* ── Card ── */
  card: {
    backgroundColor: GLASS_BG,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderLeftWidth: 4,
    borderLeftColor: ACCENT,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardCol: {
    flex: 1,
  },
  colLabel: {
    color: TEXT_SECONDARY,
    marginBottom: 2,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  /* ── Section (modal) ── */
  section: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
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
  lineCard: {
    backgroundColor: GLASS_BG,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderLeftWidth: 3,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  /* ── Modal ── */
  modalSheet: {
    backgroundColor: '#1e1b4b',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    flex: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#1e1b4b',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
});

export default WorkorderList;
