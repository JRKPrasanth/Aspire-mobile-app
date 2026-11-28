import React, {useCallback, useState} from 'react';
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
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {Text} from '../components';
import {useAppInsets} from '../hooks/useAppInsets';
import MrpService, {
  MrpDetail,
  MrpListItem,
  MrpPlanLine,
} from '../services/MrpService';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fmtDate = (d: string): string => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return d;
  }
};

const statusColor = (status: string): string => {
  switch ((status || '').toUpperCase()) {
    case 'APPROVED':  return '#10B981';
    case 'INITIATED': return ACCENT;
    case 'REJECTED':  return '#DC2626';
    default:          return 'rgba(255,255,255,0.4)';
  }
};

const planTypeLabel = (groupName: string): string =>
  groupName === 'FINISHED GOODS' ? 'PACKING' : 'PRODUCTION';

const planTypeColor = (groupName: string): string =>
  groupName === 'FINISHED GOODS' ? '#F59E0B' : ACCENT;

const SCREEN_GRADIENT = ['#4a1d96', '#1e3a8a', '#312e81'] as const;
const GLASS_BG = 'rgba(255,255,255,0.08)';
const GLASS_BORDER = 'rgba(255,255,255,0.16)';
const ACCENT = '#8B5CF6';
const TEXT_SECONDARY = 'rgba(255,255,255,0.65)';

const MrpList = () => {
  const navigation = useNavigation<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  // ── List state ─────────────────────────────────────────────────────
  const [loading, setLoading]       = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [plans, setPlans]           = useState<MrpListItem[]>([]);
  const [page, setPage]             = useState(1);
  const [hasMore, setHasMore]       = useState(true);
  const [searchText, setSearchText] = useState('');
  const momentumEnded               = React.useRef(false);

  // ── Detail modal ────────────────────────────────────────────────────
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<MrpDetail | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [approving, setApproving]   = useState(false);

  // ── Fetch list ─────────────────────────────────────────────────────────────
  const fetchPlans = useCallback(
    async (fetchPage = 1, append = false) => {
      if (!append) setLoading(true);
      try {
        const res: any = await MrpService.getMrpList(fetchPage, 20, searchText);
        const d = res?.data;
        if (d?.success) {
          const items: MrpListItem[] = d.data ?? [];
          setPlans(prev => (append ? [...prev, ...items] : items));
          const total: number = d.total ?? 0;
          const perPage: number = d.per_page ?? 20;
          setHasMore(fetchPage < Math.ceil(total / perPage));
        }
      } catch (_err) {
        // silently fail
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
      fetchPlans(1, false);
    }, [fetchPlans]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    setPage(1);
    setHasMore(true);
    fetchPlans(1, false);
  };

  const loadMore = () => {
    if (!hasMore || loadingMore || loading) return;
    if (momentumEnded.current) return;
    momentumEnded.current = true;
    const next = page + 1;
    setPage(next);
    setLoadingMore(true);
    fetchPlans(next, true);
  };

  const applySearch = () => {
    setPage(1);
    setHasMore(true);
    fetchPlans(1, false);
  };

  // ── Approve / Reject ──────────────────────────────────────────────────
  const handleApprove = async (action: 'APPROVED' | 'REJECTED') => {
    const planId = selectedDetail?.plan?.productionplan_hdr_id;
    if (!planId) return;
    const label = action === 'APPROVED' ? 'Approve' : 'Reject';
    Alert.alert(
      `${label} Plan`,
      `Are you sure you want to ${label.toLowerCase()} this production plan?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: label,
          style: action === 'REJECTED' ? 'destructive' : 'default',
          onPress: async () => {
            setApproving(true);
            try {
              const res: any = await MrpService.approvePlan(planId, action);
              if (res?.data?.success) {
                Alert.alert('Success', res.data.message ?? 'Done');
                // Update local state
                setSelectedDetail(prev =>
                  prev ? {...prev, plan: {...prev.plan, plan_status: action}} : prev,
                );
                setPlans(prev =>
                  prev.map(p =>
                    p.productionplan_hdr_id === planId ? {...p, plan_status: action} : p,
                  ),
                );
              } else {
                Alert.alert('Error', res?.data?.message ?? 'Operation failed');
              }
            } catch (_e) {
              Alert.alert('Error', 'Could not process request.');
            } finally {
              setApproving(false);
            }
          },
        },
      ],
    );
  };

  // ── View detail ────────────────────────────────────────────────────────────
  const openDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    setShowDetail(true);
    setSelectedDetail(null);
    try {
      const res: any = await MrpService.getMrpById(id);
      if (res?.data?.success) {
        setSelectedDetail(res.data.data);
      }
    } catch (_err) {
      // modal shows empty state
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // ── Render card ────────────────────────────────────────────────────────────
  const renderCard = ({item}: {item: MrpListItem}) => (
    <Pressable
      onPress={() => openDetail(item.productionplan_hdr_id)}
      style={({pressed}) => [{opacity: pressed ? 0.75 : 1}]}>
      <View style={[m.card, {borderLeftColor: statusColor(item.plan_status)}]}>
        {/* Top row */}
        <View style={m.cardRow}>
          <Text size={14} semibold style={{color: '#FFFFFF', flex: 1}} numberOfLines={1}>
            {item.plan_no}
          </Text>
          {!!item.group_name && (
            <View style={[m.badge, {backgroundColor: `${planTypeColor(item.group_name)}20`, marginRight: 6}]}>
              <Text size={9} semibold style={{color: planTypeColor(item.group_name)}}>
                {planTypeLabel(item.group_name)}
              </Text>
            </View>
          )}
          <View style={[m.badge, {backgroundColor: `${statusColor(item.plan_status)}20`}]}>
            <Text size={10} semibold style={{color: statusColor(item.plan_status)}}>
              {item.plan_status}
            </Text>
          </View>
        </View>

        <Text size={12} style={{color: TEXT_SECONDARY, marginTop: 6, marginBottom: 8}} numberOfLines={2}>
          {item.concatenated_product || item.product_code || '—'}
        </Text>

        {/* Bottom row: Ref / Qty / Date */}
        <View style={m.cardRow}>
          <View style={m.cardCol}>
            <Text size={10} style={m.colLabel}>Ref</Text>
            <Text size={12} semibold style={{color: '#FFFFFF'}} numberOfLines={1}>{item.reference_no || '—'}</Text>
          </View>
          <View style={[m.cardCol, {alignItems: 'center'}]}>
            <Text size={10} style={m.colLabel}>Qty</Text>
            <Text size={12} semibold style={{color: '#FFFFFF'}}>{item.production_qty}</Text>
          </View>
          <View style={[m.cardCol, {alignItems: 'flex-end'}]}>
            <Text size={10} style={m.colLabel}>Date</Text>
            <Text size={12} semibold style={{color: '#FFFFFF'}}>{fmtDate(item.plan_date)}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );

  // ── Detail modal ───────────────────────────────────────────────────────────
  const renderDetailModal = () => {
    const plan  = selectedDetail?.plan;
    const lines = selectedDetail?.lines ?? [];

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
            <View style={[m.modalSheet, {marginTop: statusBarHeight + 12}]}>

              {/* Modal header */}
              <View style={m.modalHeader}>
                <View style={{flex: 1}}>
                  <Text size={16} semibold style={{color: '#FFFFFF'}}>Production Plan Detail</Text>
                  {selectedDetail?.plan?.group_name && (
                    <Text size={11} semibold style={{color: planTypeColor(selectedDetail.plan.group_name)}}>
                      {planTypeLabel(selectedDetail.plan.group_name)} PLAN
                    </Text>
                  )}
                </View>
                <Pressable onPress={() => setShowDetail(false)} style={{padding: 4}}>
                  <Ionicons name="close" size={22} color="rgba(255,255,255,0.75)" />
                </Pressable>
              </View>

              {detailLoading ? (
                <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
                  <ActivityIndicator size="large" color="rgba(255,255,255,0.7)" />
                  <Text size={13} style={{color: TEXT_SECONDARY, marginTop: 10}}>Loading...</Text>
                </View>
              ) : !plan ? (
                <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
                  <Text size={13} style={{color: TEXT_SECONDARY}}>No detail available.</Text>
                </View>
              ) : (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{padding: 14, paddingBottom: 14 + bottomBarHeight}}>

                  {/* Plan info */}
                  <View style={[m.section, {marginBottom: 12}]}>
                    <View style={[m.cardRow, {marginBottom: 10}]}>
                      <Text size={14} semibold style={{color: '#FFFFFF', flex: 1}}>{plan.plan_no}</Text>
                      <View style={[m.badge, {backgroundColor: `${statusColor(plan.plan_status)}20`}]}>
                        <Text size={11} semibold style={{color: statusColor(plan.plan_status)}}>
                          {plan.plan_status}
                        </Text>
                      </View>
                    </View>
                    {[
                      ['Product',     plan.concatenated_product || '—'],
                      ['WO Ref',      plan.reference_no || '—'],
                      ['Plan Date',   fmtDate(plan.plan_date)],
                      ['Start Date',  fmtDate(plan.start_date)],
                      ['End Date',    fmtDate(plan.end_date)],
                      ['Prod Qty',    `${plan.production_qty} ${plan.uom_code}`],
                      ['Pending Qty', String(plan.pending_qty)],
                    ].map(([label, value]) => (
                      <View key={label} style={m.fieldRow}>
                        <Text size={12} style={{color: TEXT_SECONDARY, flex: 1}}>{label}</Text>
                        <Text size={12} semibold style={{flex: 2, color: '#FFFFFF'}} numberOfLines={2}>
                          {value || '—'}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* BOM Lines */}
                  <View style={m.section}>
                    <Text size={14} semibold style={{color: '#FFFFFF', marginBottom: 10}}>
                      Material Lines ({lines.length})
                    </Text>
                    {lines.length === 0 ? (
                      <Text size={12} style={{color: TEXT_SECONDARY}}>No material lines found.</Text>
                    ) : (
                      lines.map((line: MrpPlanLine) => (
                        <View key={line.productionplan_line_id} style={[m.lineCard, {borderLeftColor: ACCENT}]}>
                          <View style={[m.cardRow, {marginBottom: 6}]}>
                            <Text size={12} semibold style={{flex: 1, color: '#FFFFFF'}} numberOfLines={1}>
                              {line.concatenated_product || line.product_code}
                            </Text>
                            <Text size={11} style={{color: TEXT_SECONDARY}}>{line.uom_code}</Text>
                          </View>
                          <Text size={11} style={{color: TEXT_SECONDARY, marginBottom: 6}} numberOfLines={1}>
                            {'Parent: '}{line.parent_product_name || '—'}
                          </Text>
                          <View style={m.cardRow}>
                            <Text size={11} style={{color: TEXT_SECONDARY}}>
                              {'Req: '}<Text size={11} semibold style={{color: '#FFFFFF'}}>{line.qty}</Text>
                            </Text>
                            <Text size={11} style={{color: TEXT_SECONDARY, marginHorizontal: 10}}>
                              {'QOH: '}<Text size={11} semibold style={{color: '#FFFFFF'}}>{line.qoh}</Text>
                            </Text>
                            <Text size={11} style={{color: TEXT_SECONDARY}}>
                              {'Pend: '}<Text size={11} semibold style={{color: '#FFFFFF'}}>{line.pending_qty}</Text>
                            </Text>
                          </View>
                          {!!line.process_name && (
                            <Text size={11} style={{color: TEXT_SECONDARY, marginTop: 4}}>
                              {'Process: '}{line.process_name}
                            </Text>
                          )}
                        </View>
                      ))
                    )}
                  </View>

                  {/* Approve / Reject for INITIATED */}
                  {plan.plan_status === 'INITIATED' && (
                    <View style={[m.cardRow, {gap: 10, marginTop: 14}]}>
                      <Pressable
                        style={[m.approveBtn, {flex: 1}]}
                        onPress={() => handleApprove('APPROVED')}
                        disabled={approving}>
                        {approving
                          ? <ActivityIndicator size="small" color="#fff" />
                          : <Text size={14} semibold style={{color: '#FFFFFF'}}>Approve</Text>}
                      </Pressable>
                      <Pressable
                        style={[m.rejectBtn, {flex: 1}]}
                        onPress={() => handleApprove('REJECTED')}
                        disabled={approving}>
                        <Text size={14} semibold style={{color: '#FFFFFF'}}>Reject</Text>
                      </Pressable>
                    </View>
                  )}

                  {/* Create Job Card: APPROVED, no job card yet */}
                  {plan.plan_status === 'APPROVED' && (plan.job_card_status ?? 0) === 0 && (
                    <Pressable
                      style={[m.approveBtn, {marginTop: 14, backgroundColor: '#10B981'}]}
                      onPress={() => {
                        setShowDetail(false);
                        navigation.navigate('JobCardCreate', {plan: selectedDetail?.plan});
                      }}>
                      <Text size={14} semibold style={{color: '#FFFFFF'}}>Create Job Card</Text>
                    </Pressable>
                  )}

                  {/* Job card already created banner */}
                  {plan.plan_status === 'APPROVED' && (plan.job_card_status ?? 0) === 1 && (
                    <View style={[m.cardRow, {justifyContent: 'center', marginTop: 14, backgroundColor: '#10B98120', borderRadius: 12, paddingVertical: 12}]}>
                      <Ionicons name="checkmark-circle" size={16} color="#10B981" style={{marginRight: 6}} />
                      <Text size={13} semibold style={{color: '#10B981'}}>Job Card Created</Text>
                    </View>
                  )}
                </ScrollView>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    );
  };

  // ── Loading skeleton ────────────────────────────────────────────────────────
  if (loading && plans.length === 0) {
    return (
      <LinearGradient colors={SCREEN_GRADIENT} style={{flex: 1}}>
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
          <ActivityIndicator size="large" color="rgba(255,255,255,0.7)" />
          <Text size={13} style={{color: TEXT_SECONDARY, marginTop: 10}}>Loading production plans...</Text>
        </View>
      </LinearGradient>
    );
  }

  // ── Main render ─────────────────────────────────────────────────────────────
  return (
    <LinearGradient colors={SCREEN_GRADIENT} style={{flex: 1}}>

      {/* Sticky header */}
      <View style={[m.header, {paddingTop: statusBarHeight + 10}]}>
        <Pressable onPress={() => navigation.goBack()} style={m.headerBack}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <View style={{flex: 1}}>
          <Text size={20} semibold style={{color: '#FFFFFF'}}>Production Plans</Text>
          {plans.length > 0 && (
            <Text size={12} style={{color: TEXT_SECONDARY}}>{plans.length} plans</Text>
          )}
        </View>
      </View>

      {/* Content */}
      <FlatList
        data={plans}
        keyExtractor={item => String(item.productionplan_hdr_id)}
        renderItem={renderCard}
        contentContainerStyle={{paddingHorizontal: 14, paddingBottom: 20 + bottomBarHeight}}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[ACCENT]} tintColor="rgba(255,255,255,0.65)" />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        onMomentumScrollBegin={() => { momentumEnded.current = false; }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={m.searchBar}>
            <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" />
            <TextInput
              placeholder="Search by plan no, product, WO ref..."
              value={searchText}
              onChangeText={setSearchText}
              onSubmitEditing={applySearch}
              returnKeyType="search"
              style={m.searchInput}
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
            <Ionicons name="document-text-outline" size={48} color="rgba(255,255,255,0.35)" />
            <Text size={13} style={{color: 'rgba(255,255,255,0.75)', marginTop: 12}}>No production plans found.</Text>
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

const m = StyleSheet.create({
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
  /* ── Action buttons ── */
  approveBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtn: {
    backgroundColor: '#DC2626',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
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

export default MrpList;
