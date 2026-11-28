import React, {useCallback, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {Block, Text} from '../components';
import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import MaterialService, {MaterialReceiveLine, MaterialJobCard} from '../services/MaterialService';
import PermissionService from '../services/permissionService';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmtDate = (d?: string | null): string => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});
  } catch { return d; }
};

const DetailRow = ({label, value}: {label: string; value?: string | number | null}) => (
  <View style={S.detailCell}>
    <Text size={10} style={{color: 'rgba(255,255,255,0.45)'}}>{label}</Text>
    <Text size={12} semibold style={{color: '#FFFFFF', marginTop: 2}} numberOfLines={2}>
      {value != null && value !== '' ? String(value) : '—'}
    </Text>
  </View>
);

// ─── Component ────────────────────────────────────────────────────────────────
const MaterialReceiveList = () => {
  const {sizes} = useTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const initType: 'production' | 'packing' = route.params?.type ?? 'production';
  const lockTab = !!route.params?.lockTab;
  const [activeTab, setActiveTab] = useState<'production' | 'packing'>(initType);
  const [allowedTabs, setAllowedTabs] = useState<Array<'production' | 'packing'>>([initType]);

  // ── List state ─────────────────────────────────────────────────────────────
  const [loading, setLoading]         = useState(false);
  const [refreshing, setRefreshing]   = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError]       = useState('');
  const [jobs, setJobs]               = useState<MaterialJobCard[]>([]);
  const [page, setPage]               = useState(1);
  const [hasMore, setHasMore]         = useState(true);
  const [total, setTotal]             = useState(0);
  const [searchText, setSearchText]   = useState('');
  const momentumEnded                 = useRef(false);
  const [receiving, setReceiving]     = useState<number | null>(null);

  // ── View modal state ───────────────────────────────────────────────────────
  const [showView, setShowView]         = useState(false);
  const [viewJob, setViewJob]           = useState<MaterialJobCard | null>(null);
  const [viewLines, setViewLines]       = useState<MaterialReceiveLine[]>([]);
  const [viewLoading, setViewLoading]   = useState(false);

  // ── Fetch list ─────────────────────────────────────────────────────────────
  const fetchJobs = useCallback(async (fetchPage = 1, append = false, tabOverride = activeTab) => {
    if (!append) setLoading(true);
    if (!append) setLoadError('');
    try {
      const res: any = await MaterialService.getMaterialReceiveList(tabOverride, fetchPage, searchText);
      const d = res?.data;
      if (d?.success) {
        const items: MaterialJobCard[] = d.data ?? [];
        const apiTotal: number = d.total ?? 0;
        setTotal(apiTotal);
        setJobs(prev => {
          if (append) {
            const seen = new Set(prev.map(j => j.w_jobs_hdr_id));
            return [...prev, ...items.filter(j => !seen.has(j.w_jobs_hdr_id))];
          }
          return items;
        });
        const loaded = append ? (jobs.length + items.length) : items.length;
        setHasMore(loaded < apiTotal);
        setPage(fetchPage);
      } else {
        setLoadError(d?.message ?? res?.error ?? 'Could not load material receipt job cards.');
        if (!append) setJobs([]);
      }
    } catch {
      setLoadError('Could not load material receipt job cards. Please retry.');
      if (!append) setJobs([]);
    } finally {
      setLoading(false); setLoadingMore(false); setRefreshing(false);
    }
  }, [activeTab, jobs.length, searchText]);

  useFocusEffect(useCallback(() => {
    const loadScreen = async () => {
      await PermissionService.loadEmployeeAccess();

      const canAccessProduction = PermissionService.canAccessReceiveProd();
      const canAccessPacking = PermissionService.canAccessReceivePack();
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
      fetchJobs(1, false, nextTab);
    };

    loadScreen();
  }, [fetchJobs, initType, lockTab]));

  const onRefresh = () => { setRefreshing(true); fetchJobs(1, false); };

  const onEndReached = () => {
    if (!momentumEnded.current || loadingMore || !hasMore) return;
    momentumEnded.current = false;
    setLoadingMore(true);
    fetchJobs(page + 1, true);
  };

  // ── Open view modal ────────────────────────────────────────────────────────
  const openView = async (job: MaterialJobCard) => {
    setViewJob(job);
    setViewLines([]);
    setShowView(true);
    setViewLoading(true);
    try {
      const res: any = await MaterialService.getMaterialReceiveLines(job.w_jobs_hdr_id);
      const d = res?.data;
      if (d?.success) {
        if (d.job) setViewJob(d.job);
        setViewLines(d.lines ?? []);
      }
    } catch { Alert.alert('Error', 'Failed to load issued products.'); }
    finally { setViewLoading(false); }
  };

  const closeView = () => {
    setShowView(false);
    setViewJob(null);
    setViewLines([]);
  };

  // ── Acknowledge ────────────────────────────────────────────────────────────
  const doAcknowledge = async (job: MaterialJobCard, fromModal = false) => {
    const doReceive = async () => {
      setReceiving(job.w_jobs_hdr_id);
      try {
        const res: any = await MaterialService.saveMaterialReceive(job.w_jobs_hdr_id);
        const d = res?.data;
        if (d?.success) {
          Alert.alert('Success', 'Materials acknowledged successfully.');
          if (fromModal) closeView();
          fetchJobs(1, false);
        } else {
          Alert.alert('Error', d?.message ?? 'Failed to acknowledge materials.');
        }
      } catch { Alert.alert('Error', 'Network error. Please try again.'); }
      finally { setReceiving(null); }
    };

    Alert.alert(
      'Acknowledge Materials',
      `Confirm material receipt for Job #${job.job_no}?\n\n${job.concatenated_product}\nQty: ${job.job_adjusted_qty}`,
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Acknowledge', style: 'default', onPress: doReceive},
      ],
    );
  };

  // ── Render list card ───────────────────────────────────────────────────────
  const renderJob = ({item}: {item: MaterialJobCard}) => {
    const isReceiving = receiving === item.w_jobs_hdr_id;
    const canReceive = item.job_status === 'MATERIAL ISSUED';
    return (
      <View style={S.card}>
        <View style={S.cardHeader}>
          <View style={S.jobBadge}>
            <Text size={11} semibold style={{color: '#C4B5FD'}}>{item.job_no}</Text>
          </View>
          <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>{fmtDate(item.job_date)}</Text>
        </View>

        <Text semibold size={14} style={{color: '#FFFFFF', marginTop: 4}} numberOfLines={1}>
          {item.concatenated_product}
        </Text>
        <Text size={12} style={{color: 'rgba(255,255,255,0.6)', marginTop: 2}}>
          {item.product_code}
        </Text>

        {/* Batch + Qty row */}
        <View style={S.cardMeta}>
          {!!item.batch_no && (
            <View style={S.batchBadge}>
              <Ionicons name="pricetag-outline" size={11} color="#FCD34D" />
              <Text size={11} style={{color: '#FCD34D', marginLeft: 4}}>
                Batch: {item.batch_no}
              </Text>
            </View>
          )}
          {!!item.plan_no && (
            <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>
              Plan: {item.plan_no}
            </Text>
          )}
          <View style={S.qtyBadge}>
            <Text size={11} semibold style={{color: '#FCD34D'}}>
              Qty: {item.job_adjusted_qty}
            </Text>
          </View>
        </View>

        {/* Status + action buttons */}
        <View style={S.statusRow}>
          <View style={S.issuedBadge}>
            <Ionicons name={canReceive ? 'arrow-down-circle-outline' : 'time-outline'} size={13} color={canReceive ? '#34D399' : '#FCD34D'} />
            <Text size={11} style={{color: canReceive ? '#34D399' : '#FCD34D', marginLeft: 4}}>
              {item.job_status}
            </Text>
          </View>

          <View style={S.actionBtns}>
            {/* View Details */}
            <Pressable onPress={() => openView(item)} style={S.viewBtn}>
              <Ionicons name="eye-outline" size={14} color="#A5F3FC" />
              <Text size={11} style={{color: '#A5F3FC', marginLeft: 3}}>View</Text>
            </Pressable>

            {/* Quick Acknowledge */}
            {canReceive && (
              <Pressable
                onPress={() => doAcknowledge(item, false)}
                disabled={isReceiving}
                style={[S.ackBtn, isReceiving && {opacity: 0.5}]}>
                {isReceiving
                  ? <ActivityIndicator color="#FFFFFF" size="small" style={{width: 60}} />
                  : <>
                      <Ionicons name="checkmark-done-outline" size={14} color="#FFFFFF" />
                      <Text size={11} semibold style={{color: '#FFFFFF', marginLeft: 3}}>Acknowledge</Text>
                    </>
                }
              </Pressable>
            )}
          </View>
        </View>
      </View>
    );
  };

  // ── Main render ────────────────────────────────────────────────────────────
  return (
    <LinearGradient colors={['#4a1d96', '#1e3a8a', '#312e81']} style={{flex: 1}}>
      {/* Header */}
      <Block flex={0} row align="center" paddingHorizontal={sizes.padding}
        style={[S.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
        <Pressable onPress={() => navigation.goBack()} style={S.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
        <View style={[S.headerIcon, {backgroundColor: '#10B981'}]}>
          <Ionicons name="archive-outline" size={20} color="#FFFFFF" />
        </View>
        <Block flex={1} marginLeft={10}>
          <Text h5 semibold style={{color: '#FFFFFF'}}>Material Receive</Text>
          <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>Acknowledge received materials</Text>
        </Block>
      </Block>

      {/* Tabs */}
      <View style={S.tabRow}>
        {allowedTabs.map(t => (
          <Pressable key={t} onPress={() => { setActiveTab(t); setPage(1); setHasMore(true); setTotal(0); fetchJobs(1, false, t); }}
            style={[S.tab, activeTab === t && S.tabActive]}>
            <Text size={13} semibold={activeTab === t}
              style={{color: activeTab === t ? '#FFFFFF' : 'rgba(255,255,255,0.5)'}}>
              {t === 'production' ? 'Production' : 'Packing'}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Total count bar */}
      {!loading && total > 0 && (
        <View style={S.totalBar}>
          <Ionicons name="layers-outline" size={13} color="rgba(255,255,255,0.55)" />
          <Text size={12} style={{color: 'rgba(255,255,255,0.7)', marginLeft: 6}}>
            {total} job card{total !== 1 ? 's' : ''} pending acknowledgement
          </Text>
        </View>
      )}

      {/* Search */}
      <View style={[S.searchRow, {marginHorizontal: sizes.padding}]}>
        <Ionicons name="search" size={16} color="rgba(255,255,255,0.5)" style={{marginRight: 8}} />
        <TextInput
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={() => fetchJobs(1, false)}
          returnKeyType="search"
          placeholder="Search job no / product…"
          placeholderTextColor="rgba(255,255,255,0.4)"
          style={S.searchInput}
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
        ListEmptyComponent={
          <View style={S.empty}>
            <Ionicons name="archive-outline" size={48} color="rgba(255,255,255,0.2)" />
            <Text style={{color: 'rgba(255,255,255,0.4)', marginTop: 12}}>
              {loading ? 'Loading…' : loadError || 'No job cards awaiting material receipt'}
            </Text>
            {!loading && !!loadError && (
              <Pressable onPress={() => fetchJobs(1, false)} style={S.viewBtn}>
                <Text size={12} semibold style={{color: '#A5F3FC'}}>Retry</Text>
              </Pressable>
            )}
          </View>
        }
        contentContainerStyle={{
          paddingHorizontal: sizes.padding, paddingTop: 12,
          paddingBottom: bottomBarHeight + 24, flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh}
            tintColor="rgba(255,255,255,0.5)" />
        }
        onEndReached={onEndReached}
        onEndReachedThreshold={0.3}
        onMomentumScrollBegin={() => { momentumEnded.current = true; }}
        ListFooterComponent={
          loadingMore
            ? <ActivityIndicator color="rgba(255,255,255,0.5)" style={{marginVertical: 12}} />
            : null
        }
      />

      {/* ══════════════════ VIEW DETAILS MODAL ══════════════════ */}
      <Modal visible={showView} animationType="slide" onRequestClose={closeView}>
        <LinearGradient colors={['#064e3b', '#065f46', '#0f172a']} style={{flex: 1}}>
          {/* Header */}
          <View style={[S.mHeader, {paddingTop: statusBarHeight + 10}]}>
            <Pressable onPress={closeView} style={S.backBtn}>
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </Pressable>
            <View style={{flex: 1, marginLeft: 10}}>
              <Text semibold size={15} style={{color: '#FFFFFF'}}>Products for Receipt</Text>
              <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}} numberOfLines={1}>
                {viewJob?.job_no}
              </Text>
            </View>
          </View>

          {viewLoading ? (
            <View style={{flex: 1, justifyContent: 'center', alignItems: 'center'}}>
              <ActivityIndicator color="rgba(255,255,255,0.6)" size="large" />
              <Text size={13} style={{color: 'rgba(255,255,255,0.5)', marginTop: 12}}>Loading…</Text>
            </View>
          ) : (
            <>
              <ScrollView style={{flex: 1}} showsVerticalScrollIndicator={false}
                contentContainerStyle={{padding: 16, paddingBottom: 8}}>

                {/* ── Job Details ── */}
                <View style={S.sectionCard}>
                  <Text size={12} semibold style={S.sectionTitle}>Job Card Details</Text>
                  <View style={S.detailGrid}>
                    <DetailRow label="Job No"          value={viewJob?.job_no} />
                    <DetailRow label="Job Date"        value={fmtDate(viewJob?.job_date)} />
                    <DetailRow label="Batch No"        value={viewJob?.batch_no} />
                    <DetailRow label="Status"          value={viewJob?.job_status} />
                    <DetailRow label="UOM"             value={viewJob?.uom_code} />
                    <DetailRow label="Job Qty"         value={viewJob?.job_qty} />
                    <DetailRow label="Adjusted Qty"    value={viewJob?.job_adjusted_qty} />
                  </View>
                  <View style={S.fullWidthField}>
                    <Text size={10} style={{color: 'rgba(255,255,255,0.45)'}}>Product</Text>
                    <Text size={12} semibold style={{color: '#FFFFFF', marginTop: 2}} numberOfLines={2}>
                      {viewJob?.concatenated_product ?? '—'}
                    </Text>
                  </View>
                </View>

                {/* ── Issue Lines ── */}
                <Text size={13} semibold style={{color: '#FFFFFF', marginBottom: 10}}>
                  Products Issued ({viewLines.length})
                </Text>

                {viewLines.length === 0 ? (
                  <View style={S.emptyLines}>
                    <Ionicons name="layers-outline" size={36} color="rgba(255,255,255,0.2)" />
                    <Text size={13} style={{color: 'rgba(255,255,255,0.4)', marginTop: 8}}>
                      {viewJob?.job_status === 'OPEN'
                        ? 'No materials issued yet. Receive becomes available after material issue.'
                        : 'No outstanding issued products found.'}
                    </Text>
                  </View>
                ) : viewLines.map((line, idx) => (
                  <View key={idx} style={S.lineCard}>
                    {/* Line badge */}
                    <View style={S.lineHead}>
                      <View style={S.lineNoBadge}>
                        <Text size={11} semibold style={{color: '#A5F3FC'}}>
                          Line {line.line_no ?? idx + 1}
                        </Text>
                      </View>
                      {!!line.uom_code && (
                        <View style={S.uomBadge}>
                          <Text size={11} style={{color: 'rgba(255,255,255,0.7)'}}>
                            {line.uom_code}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Product name */}
                    <Text size={13} semibold style={{color: '#FFFFFF', marginTop: 6}} numberOfLines={2}>
                      {line.concatenated_product}
                    </Text>
                    <Text size={11} style={{color: 'rgba(255,255,255,0.5)', marginTop: 1}}>
                      {line.product_code}
                    </Text>

                    {/* Batch No */}
                    {!!line.batchnumber && (
                      <View style={S.batchRow}>
                        <Ionicons name="pricetag-outline" size={12} color="#FCD34D" />
                        <Text size={12} style={{color: '#FCD34D', marginLeft: 5, flex: 1}} numberOfLines={2}>
                          Batch: {line.batchnumber}
                        </Text>
                      </View>
                    )}

                    {/* Issue lines store locator IDs, not display names. */}
                    {!!line.locator_id && (
                      <View style={S.batchRow}>
                        <Ionicons name="location-outline" size={12} color="#93C5FD" />
                        <Text size={12} style={{color: '#93C5FD', marginLeft: 5, flex: 1}} numberOfLines={2}>
                          Locator ID: {line.locator_id}
                        </Text>
                      </View>
                    )}

                    <View style={S.qtyGrid}>
                      <View style={S.qtyCell}>
                        <Text size={10} style={S.qtyLabel}>Issued Quantity</Text>
                        <Text size={13} semibold style={S.qtyVal}>{line.mtl_issue_qty} {line.uom_code ?? ''}</Text>
                      </View>
                    </View>

                    {/* Comments */}
                    {!!line.comments && (
                      <View style={S.commentsRow}>
                        <Ionicons name="chatbubble-outline" size={12} color="rgba(255,255,255,0.45)" />
                        <Text size={11} style={{color: 'rgba(255,255,255,0.55)', marginLeft: 5, flex: 1}}>
                          {line.comments}
                        </Text>
                      </View>
                    )}
                  </View>
                ))}
              </ScrollView>

              {viewJob?.job_status === 'MATERIAL ISSUED' && viewLines.length > 0 && (
                <View style={[S.submitRow, {paddingBottom: Math.max(bottomBarHeight, 12) + 4}]}>
                  <Pressable
                    onPress={() => viewJob && doAcknowledge(viewJob, true)}
                    disabled={receiving === viewJob?.w_jobs_hdr_id}
                    style={[S.ackFullBtn, receiving === viewJob?.w_jobs_hdr_id && {opacity: 0.6}]}>
                    {receiving === viewJob?.w_jobs_hdr_id ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <>
                        <Ionicons name="checkmark-done-circle-outline" size={22} color="#FFFFFF" />
                        <Text semibold size={15} style={{color: '#FFFFFF', marginLeft: 10}}>
                          Acknowledge Materials
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              )}
            </>
          )}
        </LinearGradient>
      </Modal>
    </LinearGradient>
  );
};

// ─── Styles ──────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  header: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  mHeader: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center', marginRight: 10,
  },
  headerIcon: {
    width: 40, height: 40, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginHorizontal: 16, marginTop: 12, marginBottom: 8,
    borderRadius: 12, padding: 4,
  },
  tab: {flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center'},
  tabActive: {backgroundColor: 'rgba(255,255,255,0.15)'},
  totalBar: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: 16, marginBottom: 6,
    paddingHorizontal: 12, paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  searchRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 8, marginBottom: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  searchInput: {flex: 1, color: '#FFFFFF', fontSize: 14, padding: 0},
  empty: {flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60},
  // ── Cards ──
  card: {
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
    padding: 14, marginBottom: 10,
  },
  cardHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  jobBadge: {
    backgroundColor: 'rgba(139,92,246,0.3)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
  },
  cardMeta: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap',
    gap: 6, marginTop: 8,
  },
  batchBadge: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(245,158,11,0.15)', borderRadius: 7,
    paddingHorizontal: 8, paddingVertical: 3,
    borderWidth: 1, borderColor: 'rgba(245,158,11,0.25)',
  },
  qtyBadge: {
    backgroundColor: 'rgba(245,158,11,0.2)', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 3,
    marginLeft: 'auto',
  },
  statusRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginTop: 10,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)', paddingTop: 10,
  },
  issuedBadge: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(52,211,153,0.1)', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 5,
    borderWidth: 1, borderColor: 'rgba(52,211,153,0.25)',
  },
  actionBtns: {flexDirection: 'row', alignItems: 'center', gap: 6},
  viewBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(14,165,233,0.2)', borderRadius: 9,
    paddingHorizontal: 9, paddingVertical: 6,
    borderWidth: 1, borderColor: 'rgba(14,165,233,0.35)',
  },
  ackBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#059669', borderRadius: 9,
    paddingHorizontal: 9, paddingVertical: 6,
  },
  // ── View modal ──
  sectionCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    padding: 14, marginBottom: 14,
  },
  sectionTitle: {
    color: '#6EE7B7', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.3,
  },
  detailGrid: {flexDirection: 'row', flexWrap: 'wrap'},
  detailCell: {width: '50%', paddingVertical: 5, paddingRight: 8},
  fullWidthField: {
    marginTop: 8, paddingTop: 8,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)',
  },
  emptyLines: {justifyContent: 'center', alignItems: 'center', paddingVertical: 40},
  lineCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    padding: 12, marginBottom: 12,
  },
  lineHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  lineNoBadge: {
    backgroundColor: 'rgba(14,165,233,0.25)', borderRadius: 7,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  uomBadge: {
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 7,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  batchRow: {
    flexDirection: 'row', alignItems: 'center', marginTop: 7,
  },
  commentsRow: {
    flexDirection: 'row', alignItems: 'flex-start',
    marginTop: 8, paddingTop: 8,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)',
  },
  qtyGrid: {flexDirection: 'row', flexWrap: 'wrap', marginTop: 10},
  qtyCell: {width: '33.33%', paddingVertical: 4, paddingRight: 4},
  qtyLabel: {color: 'rgba(255,255,255,0.45)', fontSize: 10},
  qtyVal: {color: '#FFFFFF', marginTop: 2},
  submitRow: {
    paddingHorizontal: 16, paddingTop: 10,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)',
  },
  ackFullBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#059669', borderRadius: 14, paddingVertical: 15,
  },
});

export default MaterialReceiveList;
