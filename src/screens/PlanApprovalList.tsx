/**
 * PlanApprovalList.tsx
 * Dedicated screen for Production Plan Approval.
 * Shows INITIATED plans split by Production / Packing tabs.
 * Approve or Reject directly from the card or detail modal.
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
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {Block, Text} from '../components';
import {useTheme} from '../hooks';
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

type TabKey = 'all' | 'production' | 'packing';

const TABS: {key: TabKey; label: string}[] = [
  {key: 'all', label: 'All Pending'},
  {key: 'production', label: 'Production'},
  {key: 'packing', label: 'Packing'},
];

const planTypeLabel = (groupName: string): string =>
  groupName === 'FINISHED GOODS' ? 'PACKING' : 'PRODUCTION';

const planTypeColor = (groupName: string, colors: any): string =>
  groupName === 'FINISHED GOODS' ? '#F59E0B' : '#8B5CF6';

const SCREEN_GRADIENT = ['#4a1d96', '#1e3a8a', '#312e81'] as const;
const GLASS_BG = 'rgba(255,255,255,0.08)';
const GLASS_BORDER = 'rgba(255,255,255,0.16)';
const ACCENT = '#8B5CF6';
const TEXT_SECONDARY = 'rgba(255,255,255,0.65)';

// ─────────────────────────────────────────────────────────────────────────────

const PlanApprovalList = () => {
  const {colors, sizes} = useTheme();
  const navigation = useNavigation<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const [activeTab, setActiveTab] = useState<TabKey>('all');

  // List state
  const [loading, setLoading]         = useState(false);
  const [refreshing, setRefreshing]   = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [plans, setPlans]             = useState<MrpListItem[]>([]);
  const [page, setPage]               = useState(1);
  const [hasMore, setHasMore]         = useState(true);
  const [searchText, setSearchText]   = useState('');
  const [debugInfo, setDebugInfo]     = useState('');
  const momentumEnded                 = useRef(false);
  const requestSeq                    = useRef(0);

  // Detail modal state
  const [detailLoading, setDetailLoading]     = useState(false);
  const [selectedDetail, setSelectedDetail]   = useState<MrpDetail | null>(null);
  const [showDetail, setShowDetail]           = useState(false);
  const [approving, setApproving]             = useState(false);

  // ── Fetch plans (always status=INITIATED, tab controls type) ─────────────
  const fetchPlans = useCallback(
    async (fetchPage = 1, append = false) => {
      const requestId = ++requestSeq.current;
      if (!append) setLoading(true);
      try {
        const typeParam = activeTab === 'all' ? '' : activeTab;
        const res: any = await MrpService.getMrpList(
          fetchPage,
          20,
          searchText,
          'INITIATED',   // only pending-approval plans
          typeParam,
        );
        const d = res?.data;
        const items: MrpListItem[] = Array.isArray(d?.data)
          ? d.data
          : Array.isArray(res?.data)
            ? res.data
            : [];
        const success = d?.success === true || Array.isArray(d?.data);
        if (requestSeq.current !== requestId) {
          return;
        }
        if (success) {
          setPlans(prev => (append ? [...prev, ...items] : items));
          const total: number    = d.total ?? 0;
          const perPage: number  = d.per_page ?? 20;
          setHasMore(fetchPage < Math.ceil(total / perPage));
          setDebugInfo(`tab=${activeTab} type=${typeParam || 'all'} items=${items.length} total=${total}`);
        } else {
          setPlans([]);
          setHasMore(false);
          setDebugInfo(`tab=${activeTab} type=${typeParam || 'all'} unexpected response`);
        }
      } catch (err: any) {
        console.log('[PlanApprovalList] fetchPlans error', err);
        if (requestSeq.current === requestId) {
          setPlans([]);
          setHasMore(false);
          setDebugInfo(`tab=${activeTab} error=${err?.message || 'unknown'}`);
        }
      } finally {
        if (requestSeq.current === requestId) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [searchText, activeTab],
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

  const switchTab = (tab: TabKey) => {
    if (tab === activeTab) return;
    requestSeq.current += 1;
    momentumEnded.current = false;
    setActiveTab(tab);
    setPlans([]);
    setPage(1);
    setHasMore(true);
  };

  const applySearch = () => {
    setPage(1);
    setHasMore(true);
    fetchPlans(1, false);
  };

  // ── Approve / Reject ─────────────────────────────────────────────────────
  const handleApprove = (action: 'APPROVED' | 'REJECTED', planId: number) => {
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
                // Remove the plan from pending list once actioned
                setPlans(prev => prev.filter(p => p.productionplan_hdr_id !== planId));
                if (showDetail) {
                  setShowDetail(false);
                  setSelectedDetail(null);
                }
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

  // ── Open detail modal ─────────────────────────────────────────────────────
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
      // show empty state
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // ── Render plan card ──────────────────────────────────────────────────────
  const renderCard = ({item}: {item: MrpListItem}) => (
    <Pressable
      onPress={() => openDetail(item.productionplan_hdr_id)}
      style={({pressed}) => [{opacity: pressed ? 0.75 : 1}]}>
      <Block
        padding={sizes.sm}
        marginBottom={sizes.sm}
        style={{
          backgroundColor: GLASS_BG,
          borderWidth: 1,
          borderColor: GLASS_BORDER,
          borderRadius: 14,
          borderLeftWidth: 4,
          borderLeftColor: planTypeColor(item.group_name, colors),
        }}>
        {/* Top row: plan_no + type badge */}
        <Block row justify="space-between" align="center" marginBottom={sizes.xs}>
          <Text size={15} semibold style={{flex: 1, color: '#FFFFFF'}} numberOfLines={1}>
            {item.plan_no}
          </Text>
          {!!item.group_name && (
            <Block
              flex={0}
              paddingHorizontal={6}
              paddingVertical={2}
              radius={6}
              style={{backgroundColor: `${planTypeColor(item.group_name, colors)}22`}}>
              <Text size={9} semibold style={{color: planTypeColor(item.group_name, colors)}}>
                {planTypeLabel(item.group_name)}
              </Text>
            </Block>
          )}
        </Block>

        {/* Product name */}
        <Text size={12} style={{color: TEXT_SECONDARY}} marginBottom={sizes.xs} numberOfLines={2}>
          {item.concatenated_product || item.product_code || '—'}
        </Text>

        {/* Meta row */}
        <Block row justify="space-between" marginBottom={sizes.xs}>
          <Text size={11} style={{color: TEXT_SECONDARY}}>
            {'WO Ref: '}
            <Text size={11} semibold style={{color: '#FFFFFF'}}>{item.reference_no || '—'}</Text>
          </Text>
          <Text size={11} style={{color: TEXT_SECONDARY}}>
            {'Qty: '}
            <Text size={11} semibold style={{color: '#FFFFFF'}}>{String(item.production_qty)} {item.uom_code}</Text>
          </Text>
        </Block>
        <Block row justify="space-between" marginBottom={sizes.sm}>
          <Text size={11} style={{color: TEXT_SECONDARY}}>
            {'Plan: '}
            <Text size={11} semibold style={{color: '#FFFFFF'}}>{fmtDate(item.plan_date)}</Text>
          </Text>
          <Text size={11} style={{color: TEXT_SECONDARY}}>
            {'Start: '}
            <Text size={11} semibold style={{color: '#FFFFFF'}}>{fmtDate(item.start_date)}</Text>
          </Text>
        </Block>

        {/* Inline Approve / Reject buttons */}
        <View style={{flexDirection: 'row', gap: 10}}>
          <Pressable
            style={[pal.approveBtn, approving && {opacity: 0.6}]}
            onPress={() => handleApprove('APPROVED', item.productionplan_hdr_id)}
            disabled={approving}>
            <Text size={13} semibold style={{color: '#FFFFFF'}}>✓ Approve</Text>
          </Pressable>
          <Pressable
            style={[pal.rejectBtn, approving && {opacity: 0.6}]}
            onPress={() => handleApprove('REJECTED', item.productionplan_hdr_id)}
            disabled={approving}>
            <Text size={13} semibold style={{color: '#FFFFFF'}}>✗ Reject</Text>
          </Pressable>
        </View>
      </Block>
    </Pressable>
  );

  // ── Detail modal ──────────────────────────────────────────────────────────
  const renderDetailModal = () => {
    const plan  = selectedDetail?.plan;
    const lines = selectedDetail?.lines ?? [];
    const planId = plan?.productionplan_hdr_id;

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
            <View
              style={{
                flex: 1,
                marginTop: statusBarHeight + 12,
                backgroundColor: '#1e1b4b',
                overflow: 'hidden',
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
              }}>

              {/* Modal header */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: 16,
                  backgroundColor: '#1e1b4b',
                  borderBottomWidth: 1,
                  borderBottomColor: 'rgba(255,255,255,0.12)',
                }}>
                <View style={{flex: 1}}>
                  <Text size={16} semibold style={{color: '#FFFFFF'}}>Plan Details</Text>
                  {plan?.group_name && (
                    <Text size={11} semibold style={{color: planTypeColor(plan.group_name, colors)}}>
                      {planTypeLabel(plan.group_name)} PLAN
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
                  <Text size={12} style={{color: TEXT_SECONDARY, marginTop: 10}}>Loading...</Text>
                </View>
              ) : !plan ? (
                <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
                  <Text size={12} style={{color: TEXT_SECONDARY}}>No detail available.</Text>
                </View>
              ) : (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{padding: 14, paddingBottom: 14 + bottomBarHeight}}>

                  {/* Plan header info card */}
                  <View
                    style={{
                      backgroundColor: GLASS_BG,
                      borderWidth: 1,
                      borderColor: GLASS_BORDER,
                      borderRadius: 16,
                      padding: 14,
                      marginBottom: 12,
                    }}>
                    <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10}}>
                      <Text size={15} semibold style={{color: '#FFFFFF'}}>{plan.plan_no}</Text>
                      <View style={{backgroundColor: '#FFA50020', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3}}>
                        <Text size={11} semibold style={{color: '#FFA500'}}>PENDING APPROVAL</Text>
                      </View>
                    </View>

                    {([
                      ['Product',    plan.concatenated_product],
                      ['WO Ref',     plan.reference_no],
                      ['Plan Date',  fmtDate(plan.plan_date)],
                      ['Start Date', fmtDate(plan.start_date)],
                      ['End Date',   fmtDate(plan.end_date)],
                      ['Prod Qty',   `${plan.production_qty} ${plan.uom_code}`],
                      ...(plan.batch_no ? [['Batch No', plan.batch_no]] : []),
                      ...(plan.remarks  ? [['Remarks',  plan.remarks]]  : []),
                    ] as [string, string][]).map(([label, value]) => (
                      <View
                        key={label}
                        style={{
                          flexDirection: 'row',
                          paddingVertical: 5,
                          borderBottomWidth: 1,
                          borderBottomColor: 'rgba(255,255,255,0.06)',
                        }}>
                        <Text size={12} style={{flex: 1, color: TEXT_SECONDARY}}>{label}</Text>
                        <Text size={12} semibold style={{flex: 2, color: '#FFFFFF'}} numberOfLines={2}>
                          {value || '—'}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* BOM / Material Lines */}
                  <View
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.05)',
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.10)',
                      padding: 14,
                      marginBottom: 12,
                    }}>
                    <Text size={14} semibold style={{color: '#FFFFFF', marginBottom: 10}}>
                      Material Lines ({lines.length})
                    </Text>
                    {lines.length === 0 ? (
                      <Text size={12} style={{color: TEXT_SECONDARY}}>No material lines found.</Text>
                    ) : (
                      lines.map((line: MrpPlanLine) => (
                        <View
                          key={line.productionplan_line_id}
                          style={{
                            backgroundColor: GLASS_BG,
                            borderWidth: 1,
                            borderColor: GLASS_BORDER,
                            borderLeftWidth: 3,
                            borderLeftColor:
                              (line.qoh ?? 0) >= (line.qty ?? 0) ? '#10B981' : '#DC2626',
                            borderRadius: 10,
                            padding: 10,
                            marginBottom: 8,
                          }}>
                          <View style={{flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6}}>
                            <Text size={12} semibold style={{flex: 1, color: '#FFFFFF'}} numberOfLines={1}>
                              {line.concatenated_product || line.product_code}
                            </Text>
                            <Text size={11} style={{color: TEXT_SECONDARY}}>{line.uom_code}</Text>
                          </View>
                          {!!line.parent_product_name && (
                            <Text size={11} style={{color: TEXT_SECONDARY, marginBottom: 4}} numberOfLines={1}>
                              {'Parent: '}{line.parent_product_name}
                            </Text>
                          )}
                          <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                            <Text size={11} style={{color: TEXT_SECONDARY}}>
                              {'Required: '}
                              <Text size={11} semibold style={{color: '#FFFFFF'}}>{line.qty}</Text>
                            </Text>
                            <Text size={11} style={{color: TEXT_SECONDARY}}>
                              {'QOH: '}
                              <Text
                                size={11}
                                semibold
                                style={{
                                  color:
                                    (line.qoh ?? 0) >= (line.qty ?? 0) ? '#10B981' : '#DC2626',
                                }}>
                                {line.qoh}
                              </Text>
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

                  {/* Approve / Reject action buttons */}
                  <View style={{flexDirection: 'row', gap: 10, marginTop: 4}}>
                    <Pressable
                      style={[pal.approveBtn, approving && {opacity: 0.6}]}
                      onPress={() => planId && handleApprove('APPROVED', planId)}
                      disabled={approving}>
                      {approving ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text size={14} semibold style={{color: '#FFFFFF'}}>✓ Approve Plan</Text>
                      )}
                    </Pressable>
                    <Pressable
                      style={[pal.rejectBtn, approving && {opacity: 0.6}]}
                      onPress={() => planId && handleApprove('REJECTED', planId)}
                      disabled={approving}>
                      <Text size={14} semibold style={{color: '#FFFFFF'}}>✗ Reject Plan</Text>
                    </Pressable>
                  </View>

                </ScrollView>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    );
  };

  // ── Loading skeleton ──────────────────────────────────────────────────────
  if (loading && plans.length === 0) {
    return (
      <LinearGradient colors={SCREEN_GRADIENT} style={{flex: 1}}>
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
          <ActivityIndicator size="large" color="rgba(255,255,255,0.7)" />
          <Text size={13} style={{color: TEXT_SECONDARY, marginTop: 10}}>Loading pending plans...</Text>
        </View>
      </LinearGradient>
    );
  }

  // ── Main render ───────────────────────────────────────────────────────────
  return (
    <LinearGradient colors={SCREEN_GRADIENT} style={{flex: 1}}>

      {/* Sticky header */}
      <View style={[pal.header, {paddingTop: statusBarHeight + 10}]}>
        <Pressable onPress={() => navigation.goBack()} style={pal.headerBack}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <View style={{flex: 1}}>
          <Text size={20} semibold style={{color: '#FFFFFF'}}>Plan Approval</Text>
          <Text size={12} style={{color: TEXT_SECONDARY}}>
            {plans.length > 0 ? `${plans.length} pending` : 'No pending plans'}
          </Text>
        </View>
      </View>

      {/* Content */}
      <FlatList
        data={plans}
        keyExtractor={item => String(item.productionplan_hdr_id)}
        renderItem={renderCard}
        contentContainerStyle={{paddingHorizontal: 14, paddingBottom: 20 + bottomBarHeight}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[ACCENT]}
            tintColor="rgba(255,255,255,0.65)"
          />
        }
        onEndReachedThreshold={0.4}
        onMomentumScrollBegin={() => {momentumEnded.current = false;}}
        onEndReached={() => {
          if (!momentumEnded.current) loadMore();
        }}
        ListHeaderComponent={
          <View>
            {/* Tab bar */}
            <View style={pal.tabBar}>
              {TABS.map(tab => (
                <Pressable
                  key={tab.key}
                  onPress={() => switchTab(tab.key)}
                  style={[pal.tab, activeTab === tab.key && pal.tabActive]}>
                  <Text
                    size={12}
                    semibold
                    style={{color: activeTab === tab.key ? '#FFFFFF' : 'rgba(255,255,255,0.65)'}}>
                    {tab.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Search bar */}
            <View style={pal.searchBar}>
              <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" />
              <TextInput
                placeholder="Search by plan no, product, WO ref..."
                value={searchText}
                onChangeText={setSearchText}
                onSubmitEditing={applySearch}
                returnKeyType="search"
                style={pal.searchInput}
                placeholderTextColor="rgba(255,255,255,0.4)"
              />
              {searchText.length > 0 && (
                <Pressable onPress={() => {setSearchText(''); applySearch();}}>
                  <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.5)" />
                </Pressable>
              )}
            </View>
            <View style={pal.debugBar}>
              <Text size={11} style={{color: 'rgba(255,255,255,0.7)'}}>
                {debugInfo || `tab=${activeTab}`}
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <View style={{alignItems: 'center', marginTop: 40}}>
              <Ionicons name="checkmark-done-circle-outline" size={64} color="rgba(255,255,255,0.35)" />
              <Text size={14} style={{color: 'rgba(255,255,255,0.8)', marginTop: 12}}>
                No pending plans for approval
              </Text>
              <Text size={12} style={{color: TEXT_SECONDARY, marginTop: 4}}>
                {activeTab !== 'all'
                  ? `No ${activeTab} plans pending`
                  : 'All plans have been reviewed'}
              </Text>
            </View>
          ) : null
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

const pal = StyleSheet.create({
  /* ── Page header ── */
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
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  /* ── Tabs ── */
  tabBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 12,
    padding: 4,
    gap: 4,
    marginTop: 14,
    marginBottom: 10,
  },
  tab: {
    flex: 1,
    alignItems: 'center' as const,
    paddingVertical: 7,
    borderRadius: 9,
  },
  tabActive: {
    backgroundColor: ACCENT,
  },
  /* ── Search ── */
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center' as const,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 14,
    color: '#FFFFFF',
  },
  /* ── Action buttons ── */
  debugBar: {
    backgroundColor: 'rgba(0,0,0,0.14)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  approveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default PlanApprovalList;
